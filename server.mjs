import express from 'express';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ noServer: true });
const configuredPort = process.env.PORT || process.env.APP_PORT || '8088';
const port = Number.parseInt(configuredPort, 10);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid server port: ${configuredPort}`);
}
const rooms = new Map();
const palette = ['#55d6ff', '#ff6e7f'];
const protocolVersion = 4;

server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url || '/', 'http://localhost').pathname;
  if (pathname !== '/ws') return;
  wss.handleUpgrade(request, socket, head, (webSocket) => {
    wss.emit('connection', webSocket, request);
  });
});

const send = (socket, payload) => {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
};

const publicRoom = (room) => ({
  code: room.code,
  ready: room.players.length === 2,
  moving: room.moving,
  protocolVersion,
  turnIndex: room.snapshot?.game?.turnIndex ?? 0,
  players: room.players.map(({ nickname, color }, index) => ({ nickname, color, index })),
  snapshot: room.snapshot,
});

const rejectShot = (socket, room, message) => {
  send(socket, { type: 'shot-rejected', message, room: publicRoom(room) });
};

const clearPendingRoomShot = (room) => {
  if (room.pendingShot?.timer) clearTimeout(room.pendingShot.timer);
  room.pendingShot = null;
};

const broadcast = (room, payload) => {
  room.players.forEach((player) => send(player.socket, payload));
};

const broadcastExcept = (room, excludedSocket, payload) => {
  room.players.forEach((player) => {
    if (player.socket !== excludedSocket) send(player.socket, payload);
  });
};

const normalizeBalls = (balls) => {
  if (!Array.isArray(balls) || balls.length !== 16) return null;
  const ids = new Set();
  const normalized = [];
  for (const ball of balls) {
    const id = Number(ball?.id);
    const x = Number(ball?.x);
    const y = Number(ball?.y);
    const vx = Number(ball?.vx);
    const vy = Number(ball?.vy);
    const rotation = Number(ball?.rotation || 0);
    if (!Number.isInteger(id) || id < 0 || id > 15 || ids.has(id)) return null;
    if (![x, y, vx, vy, rotation].every(Number.isFinite)) return null;
    if (x < -100 || x > 740 || y < -100 || y > 1100 || Math.abs(vx) > 2000 || Math.abs(vy) > 2000) return null;
    ids.add(id);
    normalized.push({ id, x, y, vx, vy, rotation, active: Boolean(ball.active) });
  }
  return normalized;
};

const normalizeSnapshot = (snapshot) => {
  const balls = normalizeBalls(snapshot?.balls);
  const source = snapshot?.game;
  if (!balls || !source || source.mode !== 'online') return null;
  const turnIndex = Number(source.turnIndex);
  const winner = source.winner === null ? null : Number(source.winner);
  const groups = Array.isArray(source.groups) ? source.groups : [];
  const validGroup = (group) => group === null || group === 'solid' || group === 'stripe';
  if ((turnIndex !== 0 && turnIndex !== 1) || (winner !== null && winner !== 0 && winner !== 1)) return null;
  if (groups.length !== 2 || !groups.every(validGroup)) return null;
  return {
    balls,
    game: {
      mode: 'online',
      turnIndex,
      groups: [groups[0], groups[1]],
      ballInHand: Boolean(source.ballInHand),
      isBreak: Boolean(source.isBreak),
      winner,
      message: String(source.message || '').slice(0, 160),
      foul: source.foul === null ? null : String(source.foul || '').slice(0, 80),
    },
  };
};

const roomCode = () => {
  let code = '';
  do code = randomBytes(3).toString('hex').toUpperCase(); while (rooms.has(code));
  return code;
};

const joinRoom = (socket, code, nickname) => {
  const room = rooms.get(code);
  if (!room) return send(socket, { type: 'error', message: '房间不存在或已失效' });
  if (room.players.length >= 2) return send(socket, { type: 'error', message: '房间已满' });
  const player = { socket, nickname, color: palette[room.players.length] };
  room.players.push(player);
  socket.roomCode = code;
  socket.playerIndex = room.players.length - 1;
  send(socket, { type: 'joined', playerIndex: socket.playerIndex, room: publicRoom(room) });
  broadcast(room, { type: 'room', room: publicRoom(room) });
};

wss.on('connection', (socket) => {
  socket.isAlive = true;
  socket.on('pong', () => { socket.isAlive = true; });

  socket.on('message', (raw) => {
    let message;
    try { message = JSON.parse(String(raw)); } catch { return; }
    const nickname = String(message.nickname || '').trim().slice(0, 12) || '球友';

    if (message.type === 'create') {
      if (Number(message.protocolVersion) !== protocolVersion) {
        send(socket, { type: 'error', message: '游戏版本已更新，请刷新页面后重新进入' });
        return;
      }
      const code = roomCode();
      rooms.set(code, { code, players: [], moving: false, snapshot: null, activeShotId: null, shotPlayerIndex: null, pendingShot: null, updatedAt: Date.now() });
      joinRoom(socket, code, nickname);
      return;
    }
    if (message.type === 'join') {
      if (Number(message.protocolVersion) !== protocolVersion) {
        send(socket, { type: 'error', message: '游戏版本已更新，请刷新页面后重新进入' });
        return;
      }
      joinRoom(socket, String(message.code || '').trim().toUpperCase(), nickname);
      return;
    }

    const room = rooms.get(socket.roomCode);
    if (!room || !room.players[socket.playerIndex]) return;
    room.updatedAt = Date.now();

    if (message.type === 'aiming') {
      const turnIndex = room.snapshot?.game?.turnIndex ?? 0;
      if (room.players.length !== 2 || room.moving || room.pendingShot || socket.playerIndex !== turnIndex) return;
      if (message.active === false) {
        broadcastExcept(room, socket, { type: 'aiming', active: false, playerIndex: socket.playerIndex });
        return;
      }
      const x = Number(message.point?.x);
      const y = Number(message.point?.y);
      const power = Number(message.power);
      if (![x, y, power].every(Number.isFinite)) return;
      if (x < -100 || x > 740 || y < -100 || y > 1100 || power < 0 || power > 1) return;
      broadcastExcept(room, socket, { type: 'aiming', active: true, point: { x, y }, power, playerIndex: socket.playerIndex });
      return;
    }

    if (message.type === 'shot') {
      const turnIndex = room.snapshot?.game?.turnIndex ?? 0;
      if (room.players.length !== 2) return rejectShot(socket, room, '对手尚未进入房间');
      if (room.players.some((player) => player.socket.readyState !== WebSocket.OPEN)) return rejectShot(socket, room, '对手连接已断开');
      if (room.moving) return rejectShot(socket, room, '上一杆尚未结算');
      if (room.pendingShot) return rejectShot(socket, room, '击球正在等待双方确认');
      if (socket.playerIndex !== turnIndex) return rejectShot(socket, room, '当前不是你的回合');
      const vx = Number(message.velocity?.x);
      const vy = Number(message.velocity?.y);
      const speed = Math.hypot(vx, vy);
      if (!Number.isFinite(vx) || !Number.isFinite(vy) || speed < 1 || speed > 1400) {
        return rejectShot(socket, room, '击球数据无效，请重新瞄准');
      }
      const shotId = String(message.shotId || '');
      if (!shotId || shotId.length > 80) return rejectShot(socket, room, '击球编号无效');
      const pendingShot = {
        shotId,
        timestamp: Number.isFinite(Number(message.timestamp)) ? Number(message.timestamp) : Date.now(),
        velocity: { x: vx, y: vy },
        playerIndex: socket.playerIndex,
        snapshot: room.snapshot,
        shooterSocket: socket,
        readySockets: new Set(),
        timer: null,
      };
      room.pendingShot = pendingShot;
      pendingShot.timer = setTimeout(() => {
        if (room.pendingShot !== pendingShot) return;
        clearPendingRoomShot(room);
        rejectShot(pendingShot.shooterSocket, room, '对手未确认本杆，请检查双方网络后重试');
      }, 4000);
      pendingShot.timer.unref();
      broadcast(room, {
        type: 'shot-prepare',
        shotId: pendingShot.shotId,
        timestamp: pendingShot.timestamp,
        velocity: pendingShot.velocity,
        playerIndex: pendingShot.playerIndex,
        snapshot: pendingShot.snapshot,
      });
      return;
    }
    if (message.type === 'shot-ready') {
      const pendingShot = room.pendingShot;
      if (!pendingShot || message.shotId !== pendingShot.shotId) return;
      pendingShot.readySockets.add(socket);
      if (!room.players.every((player) => pendingShot.readySockets.has(player.socket))) return;
      clearPendingRoomShot(room);
      room.moving = true;
      room.activeShotId = pendingShot.shotId;
      room.shotPlayerIndex = pendingShot.playerIndex;
      broadcast(room, {
        type: 'shot',
        shotId: pendingShot.shotId,
        timestamp: pendingShot.timestamp,
        velocity: pendingShot.velocity,
        playerIndex: pendingShot.playerIndex,
        snapshot: pendingShot.snapshot,
      });
      return;
    }
    if (message.type === 'resolve' && room.moving && socket.playerIndex === room.shotPlayerIndex && message.shotId === room.activeShotId) {
      const snapshot = normalizeSnapshot(message.snapshot);
      if (!snapshot) {
        send(socket, { type: 'sync-error', message: '结算状态无效，请重新进入房间' });
        return;
      }
      room.moving = false;
      room.snapshot = snapshot;
      room.activeShotId = null;
      room.shotPlayerIndex = null;
      broadcast(room, { type: 'snapshot', snapshot: room.snapshot });
    }
    if (message.type === 'place' && !room.moving && !room.pendingShot) {
      const turnIndex = room.snapshot?.game?.turnIndex ?? 0;
      if (socket.playerIndex !== turnIndex) return;
      const snapshot = normalizeSnapshot(message.snapshot);
      if (!snapshot || snapshot.game.turnIndex !== turnIndex) return;
      room.snapshot = snapshot;
      broadcast(room, { type: 'snapshot', snapshot: room.snapshot });
    }
    if (message.type === 'reset' && socket.playerIndex === 0) {
      clearPendingRoomShot(room);
      room.moving = false;
      room.snapshot = null;
      room.activeShotId = null;
      room.shotPlayerIndex = null;
      broadcast(room, { type: 'reset' });
    }
  });

  socket.on('close', () => {
    const room = rooms.get(socket.roomCode);
    if (!room) return;
    clearPendingRoomShot(room);
    room.players = room.players.filter((player) => player.socket !== socket);
    room.players.forEach((player, index) => {
      player.color = palette[index];
      player.socket.playerIndex = index;
    });
    room.moving = false;
    room.activeShotId = null;
    room.shotPlayerIndex = null;
    if (room.players.length === 0) rooms.delete(room.code);
    else room.players.forEach((player, index) => send(player.socket, { type: 'peer-left', playerIndex: index, room: publicRoom(room) }));
  });
});

const heartbeatTimer = setInterval(() => {
  wss.clients.forEach((socket) => {
    if (socket.isAlive === false) {
      socket.terminate();
      return;
    }
    socket.isAlive = false;
    socket.ping();
  });
}, 15000);
heartbeatTimer.unref();

setInterval(() => {
  const expiry = Date.now() - 6 * 60 * 60 * 1000;
  rooms.forEach((room, code) => {
    if (room.updatedAt < expiry && room.players.length === 0) rooms.delete(code);
  });
}, 30 * 60 * 1000).unref();

app.get('/healthz', (_request, response) => response.json({ ok: true, rooms: rooms.size }));

if (process.env.NODE_ENV === 'production') {
  app.use(express.static('dist', {
    maxAge: '1h',
    setHeaders(response, filePath) {
      if (filePath.endsWith('index.html')) response.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    },
  }));
  app.get('*path', (_request, response) => {
    response.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    response.sendFile(new URL('./dist/index.html', import.meta.url).pathname);
  });
} else {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: { server },
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

server.listen(port, '0.0.0.0', () => {
  console.log(`Zhongba Pool listening on http://0.0.0.0:${port}`);
});
