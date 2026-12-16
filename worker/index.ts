import { DurableObject } from 'cloudflare:workers';

const PROTOCOL_VERSION = 11;
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CUE_OFFSET = 0.82;
const ROOM_STORAGE_KEY = 'room';
const PLAYER_TAG = 'player';
const PALETTE = ['#55d6ff', '#ff6e7f'] as const;

type BallGroup = 'solid' | 'stripe';

interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wx: number;
  wy: number;
  wz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  active: boolean;
}

interface GameState {
  mode: 'online';
  turnIndex: number;
  groups: [BallGroup | null, BallGroup | null];
  ballInHand: boolean;
  isBreak: boolean;
  winner: number | null;
  message: string;
  foul: string | null;
}

interface Snapshot {
  balls: Ball[];
  game: GameState;
}

interface StoredRoom {
  code: string;
  snapshot: Snapshot | null;
  moving: boolean;
  activeShotId: string | null;
  shotPlayerId: string | null;
  updatedAt: number;
}

interface PlayerAttachment {
  playerId: string;
  nickname: string;
  color: string;
  index: number;
}

interface ConnectedPlayer extends PlayerAttachment {
  socket: WebSocket;
}

interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<PoolRoom>;
}

const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  },
});

const generateRoomCode = () => {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('').toUpperCase();
};

const normalizeNickname = (value: string | null) => {
  const nickname = Array.from((value || '').trim()).slice(0, 8).join('');
  return nickname || '球友';
};

const createRoom = async (request: Request, env: Env) => {
  let body: Record<string, unknown> = {};
  try { body = await request.json<Record<string, unknown>>(); } catch { /* handled by version validation */ }
  if (Number(body.protocolVersion) !== PROTOCOL_VERSION) {
    return json({ message: '游戏版本已更新，请刷新页面后重试' }, 409);
  }

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = generateRoomCode();
    const room = env.ROOMS.getByName(code);
    const response = await room.fetch('https://room.internal/initialize', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (response.status === 201) return json({ code }, 201);
    if (response.status !== 409) break;
  }
  return json({ message: '暂时无法创建房间，请稍后重试' }, 503);
};

const routeWebSocket = (request: Request, env: Env, url: URL) => {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return json({ message: '该地址仅接受 WebSocket 连接' }, 426);
  }
  const match = url.pathname.match(/^\/ws\/([A-F0-9]{6})$/i);
  if (!match) return json({ message: '房间码格式无效' }, 400);
  const code = match[1].toUpperCase();
  const target = new URL('https://room.internal/connect');
  target.searchParams.set('nickname', url.searchParams.get('nickname') || '球友');
  target.searchParams.set('protocolVersion', url.searchParams.get('protocolVersion') || '');
  return env.ROOMS.getByName(code).fetch(new Request(target, request));
};

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/api/rooms') return createRoom(request, env);
    if (url.pathname.startsWith('/ws/')) return routeWebSocket(request, env, url);
    if (request.method === 'GET' && url.pathname === '/healthz') {
      return json({ ok: true, runtime: 'cloudflare-workers', protocolVersion: PROTOCOL_VERSION });
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

export class PoolRoom extends DurableObject<Env> {
  private room: StoredRoom | null = null;
  private readonly disconnecting = new Set<string>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.room = await ctx.storage.get<StoredRoom>(ROOM_STORAGE_KEY) ?? null;
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/initialize') {
      if (this.room) return json({ message: '房间码已被占用' }, 409);
      const payload = await request.json<{ code?: unknown }>();
      const code = String(payload.code || '').toUpperCase();
      if (!/^[A-F0-9]{6}$/.test(code)) return json({ message: '房间码格式无效' }, 400);
      this.room = {
        code,
        snapshot: null,
        moving: false,
        activeShotId: null,
        shotPlayerId: null,
        updatedAt: Date.now(),
      };
      await this.persist();
      return json({ code }, 201);
    }
    if (request.method === 'GET' && url.pathname === '/connect') return this.acceptPlayer(url);
    return json({ message: 'Not found' }, 404);
  }

  async webSocketMessage(socket: WebSocket, raw: ArrayBuffer | string): Promise<void> {
    if (!this.room) return;
    const player = this.playerFor(socket);
    if (!player) return;

    let message: Record<string, unknown>;
    try {
      const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
      message = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return;
    }

    if (message.type === 'aiming') {
      const players = this.players();
      const turnIndex = this.room.snapshot?.game.turnIndex ?? 0;
      if (players.length !== 2 || this.room.moving || player.index !== turnIndex) return;
      if (message.active === false) {
        this.broadcastExcept(socket, { type: 'aiming', active: false, playerIndex: player.index });
        return;
      }
      const x = Number((message.point as { x?: unknown } | undefined)?.x);
      const y = Number((message.point as { y?: unknown } | undefined)?.y);
      const power = Number(message.power);
      const contact = message.contact as { x?: unknown; y?: unknown } | undefined;
      const contactX = Number(contact?.x || 0);
      const contactY = Number(contact?.y || 0);
      if (![x, y, power, contactX, contactY].every(Number.isFinite)) return;
      if (x < -100 || x > 740 || y < -100 || y > 1100 || power < 0 || power > 1) return;
      if (Math.hypot(contactX, contactY) > MAX_CUE_OFFSET + 0.001) return;
      this.broadcastExcept(socket, { type: 'aiming', active: true, point: { x, y }, power, contact: { x: contactX, y: contactY }, playerIndex: player.index });
      return;
    }

    if (message.type === 'shot') {
      const players = this.players();
      const turnIndex = this.room.snapshot?.game.turnIndex ?? 0;
      if (players.length !== 2) return this.rejectShot(socket, '对手尚未进入房间');
      if (players.some((item) => item.socket.readyState !== 1)) return this.rejectShot(socket, '对手连接已断开');
      if (this.room.moving) return this.rejectShot(socket, '上一杆尚未结算');
      if (player.index !== turnIndex) return this.rejectShot(socket, '当前不是你的回合');

      const velocity = message.velocity as { x?: unknown; y?: unknown } | undefined;
      const vx = Number(velocity?.x);
      const vy = Number(velocity?.y);
      const speed = Math.hypot(vx, vy);
      if (!Number.isFinite(vx) || !Number.isFinite(vy) || speed < 1 || speed > 2600) {
        return this.rejectShot(socket, '击球数据无效，请重新瞄准');
      }
      const shotId = String(message.shotId || '');
      if (!shotId || shotId.length > 80) return this.rejectShot(socket, '击球编号无效');
      const contact = message.contact as { x?: unknown; y?: unknown } | undefined;
      const contactX = Number(contact?.x || 0);
      const contactY = Number(contact?.y || 0);
      if (![contactX, contactY].every(Number.isFinite) || Math.hypot(contactX, contactY) > MAX_CUE_OFFSET + 0.001) {
        return this.rejectShot(socket, '母球击点数据无效，请重新选择');
      }

      this.room.moving = true;
      this.room.activeShotId = shotId;
      this.room.shotPlayerId = player.playerId;
      this.room.updatedAt = Date.now();
      const payload = {
        type: 'shot',
        shotId,
        timestamp: Number.isFinite(Number(message.timestamp)) ? Number(message.timestamp) : Date.now(),
        velocity: { x: vx, y: vy },
        contact: { x: contactX, y: contactY },
        playerIndex: player.index,
        snapshot: this.room.snapshot,
      };
      this.broadcast(payload);
      this.ctx.waitUntil(this.persist());
      return;
    }

    if (message.type === 'resolve' && this.room.moving && player.playerId === this.room.shotPlayerId && message.shotId === this.room.activeShotId) {
      const snapshot = normalizeSnapshot(message.snapshot);
      if (!snapshot) {
        this.send(socket, { type: 'sync-error', message: '结算状态无效，请重新进入房间' });
        return;
      }
      this.room.moving = false;
      this.room.snapshot = snapshot;
      this.room.activeShotId = null;
      this.room.shotPlayerId = null;
      this.room.updatedAt = Date.now();
      this.broadcast({ type: 'snapshot', snapshot });
      this.ctx.waitUntil(this.persist());
      return;
    }

    if (message.type === 'place' && !this.room.moving) {
      const turnIndex = this.room.snapshot?.game.turnIndex ?? 0;
      if (player.index !== turnIndex) return;
      const snapshot = normalizeSnapshot(message.snapshot);
      if (!snapshot || snapshot.game.turnIndex !== turnIndex) return;
      this.room.snapshot = snapshot;
      this.room.updatedAt = Date.now();
      this.broadcast({ type: 'snapshot', snapshot });
      this.ctx.waitUntil(this.persist());
      return;
    }

    if (message.type === 'reset' && player.index === 0) {
      this.room.moving = false;
      this.room.snapshot = null;
      this.room.activeShotId = null;
      this.room.shotPlayerId = null;
      this.room.updatedAt = Date.now();
      this.broadcast({ type: 'reset' });
      this.ctx.waitUntil(this.persist());
    }
  }

  async webSocketClose(socket: WebSocket): Promise<void> {
    await this.handleDisconnect(socket);
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    await this.handleDisconnect(socket);
  }

  async alarm(): Promise<void> {
    if (!this.room) return;
    if (this.players().length > 0) {
      this.room.updatedAt = Date.now();
      await this.persist();
      return;
    }
    const expiresAt = this.room.updatedAt + ROOM_TTL_MS;
    if (Date.now() >= expiresAt) {
      await this.ctx.storage.deleteAll();
      this.room = null;
      return;
    }
    await this.ctx.storage.setAlarm(expiresAt);
  }

  private acceptPlayer(url: URL): Response {
    if (!this.room) return this.rejectedUpgrade('房间不存在或已失效');
    if (Number(url.searchParams.get('protocolVersion')) !== PROTOCOL_VERSION) {
      return this.rejectedUpgrade('游戏版本已更新，请刷新页面后重新进入');
    }
    const players = this.players();
    if (players.length >= 2) return this.rejectedUpgrade('房间已满');

    const [client, server] = Object.values(new WebSocketPair());
    const index = players.length;
    const attachment: PlayerAttachment = {
      playerId: crypto.randomUUID(),
      nickname: normalizeNickname(url.searchParams.get('nickname')),
      color: PALETTE[index],
      index,
    };
    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server, [PLAYER_TAG]);
    this.room.updatedAt = Date.now();
    this.send(server, { type: 'joined', playerIndex: index, room: this.publicRoom() });
    this.broadcast({ type: 'room', room: this.publicRoom() });
    this.ctx.waitUntil(this.persist());
    return new Response(null, { status: 101, webSocket: client });
  }

  private rejectedUpgrade(message: string): Response {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    this.send(server, { type: 'error', message });
    server.close(1008, message.slice(0, 120));
    return new Response(null, { status: 101, webSocket: client });
  }

  private players(excluded?: WebSocket): ConnectedPlayer[] {
    return this.ctx.getWebSockets(PLAYER_TAG)
      .filter((socket) => socket !== excluded && socket.readyState === 1)
      .map((socket) => {
        const attachment = socket.deserializeAttachment() as PlayerAttachment | null;
        return attachment ? { ...attachment, socket } : null;
      })
      .filter((player): player is ConnectedPlayer => player !== null)
      .sort((a, b) => a.index - b.index);
  }

  private playerFor(socket: WebSocket) {
    return this.players().find((player) => player.socket === socket) ?? null;
  }

  private publicRoom() {
    const players = this.players();
    return {
      code: this.room?.code ?? '',
      ready: players.length === 2,
      moving: this.room?.moving ?? false,
      protocolVersion: PROTOCOL_VERSION,
      turnIndex: this.room?.snapshot?.game.turnIndex ?? 0,
      players: players.map(({ nickname, color, index }) => ({ nickname, color, index })),
      snapshot: this.room?.snapshot ?? null,
    };
  }

  private send(socket: WebSocket, payload: unknown) {
    if (socket.readyState !== 1) return;
    try { socket.send(JSON.stringify(payload)); } catch { /* close callback handles cleanup */ }
  }

  private broadcast(payload: unknown) {
    this.players().forEach((player) => this.send(player.socket, payload));
  }

  private broadcastExcept(excluded: WebSocket, payload: unknown) {
    this.players(excluded).forEach((player) => this.send(player.socket, payload));
  }

  private rejectShot(socket: WebSocket, message: string) {
    this.send(socket, { type: 'shot-rejected', message, room: this.publicRoom() });
  }

  private async handleDisconnect(socket: WebSocket) {
    const attachment = socket.deserializeAttachment() as PlayerAttachment | null;
    if (!attachment || this.disconnecting.has(attachment.playerId) || !this.room) return;
    this.disconnecting.add(attachment.playerId);
    try {
      const players = this.players(socket);
      players.forEach((player, index) => {
        const next: PlayerAttachment = {
          playerId: player.playerId,
          nickname: player.nickname,
          index,
          color: PALETTE[index],
        };
        player.socket.serializeAttachment(next);
      });
      this.room.moving = false;
      this.room.activeShotId = null;
      this.room.shotPlayerId = null;
      this.room.updatedAt = Date.now();
      await this.persist();
      const publicRoom = this.publicRoom();
      this.players().forEach((player) => {
        this.send(player.socket, { type: 'peer-left', playerIndex: player.index, room: publicRoom });
      });
    } finally {
      this.disconnecting.delete(attachment.playerId);
    }
  }

  private async persist() {
    if (!this.room) return;
    await this.ctx.storage.put(ROOM_STORAGE_KEY, this.room);
    await this.ctx.storage.setAlarm(this.room.updatedAt + ROOM_TTL_MS);
  }
}

const normalizeBalls = (balls: unknown): Ball[] | null => {
  if (!Array.isArray(balls) || balls.length !== 16) return null;
  const ids = new Set<number>();
  const normalized: Ball[] = [];
  for (const source of balls) {
    const ball = source as Partial<Ball> | null;
    const id = Number(ball?.id);
    const x = Number(ball?.x);
    const y = Number(ball?.y);
    const vx = Number(ball?.vx);
    const vy = Number(ball?.vy);
    const wx = Number(ball?.wx || 0);
    const wy = Number(ball?.wy || 0);
    const wz = Number(ball?.wz || 0);
    const qx = Number(ball?.qx || 0);
    const qy = Number(ball?.qy || 0);
    const qz = Number(ball?.qz || 0);
    const qw = Number(ball?.qw ?? 1);
    if (!Number.isInteger(id) || id < 0 || id > 15 || ids.has(id)) return null;
    if (![x, y, vx, vy, wx, wy, wz, qx, qy, qz, qw].every(Number.isFinite)) return null;
    if (x < -100 || x > 740 || y < -100 || y > 1260 || Math.abs(vx) > 2000 || Math.abs(vy) > 2000) return null;
    if (Math.abs(wx) > 1000 || Math.abs(wy) > 1000 || Math.abs(wz) > 1000) return null;
    const quaternionLength = Math.hypot(qx, qy, qz, qw) || 1;
    ids.add(id);
    normalized.push({
      id, x, y, vx, vy, wx, wy, wz,
      qx: qx / quaternionLength,
      qy: qy / quaternionLength,
      qz: qz / quaternionLength,
      qw: qw / quaternionLength,
      active: Boolean(ball?.active),
    });
  }
  return normalized;
};

const normalizeSnapshot = (snapshot: unknown): Snapshot | null => {
  const source = snapshot as { balls?: unknown; game?: Partial<GameState> } | null;
  const balls = normalizeBalls(source?.balls);
  const game = source?.game;
  if (!balls || !game || game.mode !== 'online') return null;
  const turnIndex = Number(game.turnIndex);
  const winner = game.winner === null ? null : Number(game.winner);
  const groups = Array.isArray(game.groups) ? game.groups : [];
  const validGroup = (group: unknown): group is BallGroup | null => group === null || group === 'solid' || group === 'stripe';
  if ((turnIndex !== 0 && turnIndex !== 1) || (winner !== null && winner !== 0 && winner !== 1)) return null;
  if (groups.length !== 2 || !groups.every(validGroup)) return null;
  return {
    balls,
    game: {
      mode: 'online',
      turnIndex,
      groups: [groups[0], groups[1]],
      ballInHand: Boolean(game.ballInHand),
      isBreak: Boolean(game.isBreak),
      winner,
      message: String(game.message || '').slice(0, 160),
      foul: game.foul === null ? null : String(game.foul || '').slice(0, 80),
    },
  };
};
