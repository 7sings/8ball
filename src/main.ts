import './styles.css';
import { BALL_COLORS, PHYSICS, TABLE } from './game/constants';
import { poolAudio } from './game/audio';
import { PoolPhysics, createRack, type PhysicsEvent } from './game/physics';
import { drawTable, type AimState } from './game/render';
import { createGameState, remainingFor, resolveShot } from './game/rules';
import type { Ball, GameMode, GameState, PlayerInfo, Snapshot, Vec2 } from './game/types';

const PROTOCOL_VERSION = 5;

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Missing app root');

app.innerHTML = `
  <main class="app-shell">
    <section class="game-card" aria-label="中八台球游戏">
      <header class="scoreboard">
        <div class="player player-one" data-player="0">
          <span class="avatar">P1</span>
          <span class="player-copy"><strong id="player-0-name">玩家 1</strong><small id="player-0-group">未分组</small><span class="target-balls" id="player-0-targets"></span></span>
          <b id="player-0-left">7</b>
        </div>
        <div class="game-title"><span>CHINESE</span><strong>8-BALL</strong><small id="turn-label">准备开始</small></div>
        <div class="player player-two" data-player="1">
          <b id="player-1-left">7</b>
          <span class="player-copy"><strong id="player-1-name">玩家 2</strong><small id="player-1-group">未分组</small><span class="target-balls" id="player-1-targets"></span></span>
          <span class="avatar">P2</span>
        </div>
      </header>

      <div class="table-wrap">
        <div class="table-stage"><canvas id="table" width="640" height="1000" aria-label="台球桌"></canvas></div>
        <div class="power-meter" aria-hidden="true"><i id="power-fill"></i><span>力度</span><strong id="power-value">0%</strong></div>
        <div class="ball-in-hand" id="ball-in-hand">自由球：点击台面放置白球</div>
      </div>

      <footer class="control-bar">
        <button class="icon-button" id="back-button" aria-label="返回大厅">退出</button>
        <div class="shot-copy"><strong id="status-title">瞄准并击球</strong><small id="status-message">拖动指向目标，松开球杆</small></div>
        <button class="icon-button sound-button" id="sound-button" aria-label="切换声音">声音开</button>
        <button class="icon-button" id="rules-button" aria-label="查看规则">规则</button>
      </footer>
    </section>
  </main>

  <section class="overlay lobby" id="lobby">
    <div class="lobby-card">
      <div class="brand-mark"><i></i><span>8</span></div>
      <p class="eyebrow">TOP-DOWN BILLIARDS</p>
      <h1>中八台球</h1>
      <p class="lead">一张球桌，三种玩法。支持触屏与鼠标，打开浏览器即可开局。</p>
      <label class="field"><span>你的昵称</span><input id="nickname" maxlength="12" autocomplete="nickname" value="球友" /></label>
      <div class="mode-grid">
        <button class="mode-card primary" data-mode="local"><b>本地双人</b><span>同一设备轮流击球</span></button>
        <button class="mode-card" data-mode="practice"><b>练习模式</b><span>不换回合，自由练球</span></button>
      </div>
      <div class="online-box">
        <div><b>联网对战</b><span>房间仅保存在当前服务器内存中</span></div>
        <div class="online-actions">
          <button id="create-room">创建房间</button>
          <input id="room-code" maxlength="6" placeholder="输入 6 位房间码" />
          <button id="join-room">加入</button>
        </div>
      </div>
      <p class="lobby-status" id="lobby-status"></p>
    </div>
  </section>

  <section class="overlay waiting hidden" id="waiting">
    <div class="dialog compact"><span class="loader"></span><h2>等待对手加入</h2><p>房间码</p><button class="room-code" id="room-code-display" title="点击复制"></button><small>房间运行在 Cloudflare 边缘网络，分享房间码即可加入</small><button class="secondary" id="cancel-wait">取消</button></div>
  </section>

  <section class="overlay hidden" id="rules-modal">
    <div class="dialog rules-dialog"><button class="close" data-close="rules-modal">关闭</button><p class="eyebrow">QUICK RULES</p><h2>中八规则</h2><ol><li>开球需有球落袋，或至少四颗目标球碰库；否则犯规。</li><li>开球后球局保持开放，首次合法进球确定全色球与花色球。</li><li>先碰错组、白球落袋、未碰球，或碰球后无球落袋且无球碰库，均为犯规。</li><li>犯规后交换球权，对手可在台面任意合法位置摆放白球。</li><li>清完本组球后可击打黑八；无需指定袋口。提前或犯规打进黑八判负。</li></ol><p>操作：在白球附近按下，朝目标方向拖动；拖得越远力度越大，松开完成击球。</p></div>
  </section>

  <section class="overlay hidden" id="result-modal">
    <div class="dialog result-dialog"><p class="eyebrow">GAME OVER</p><h2 id="result-title">本局结束</h2><p id="result-copy"></p><div class="dialog-actions"><button class="primary-button" id="play-again">再来一局</button><button class="secondary" id="result-exit">返回大厅</button></div></div>
  </section>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#table') as HTMLCanvasElement;
const maybeContext = canvas.getContext('2d');
if (!maybeContext) throw new Error('Canvas is unavailable');
const context: CanvasRenderingContext2D = maybeContext;

const elements = {
  lobby: byId('lobby'), waiting: byId('waiting'), rules: byId('rules-modal'), result: byId('result-modal'),
  statusTitle: byId('status-title'), statusMessage: byId('status-message'), turn: byId('turn-label'),
  ballInHand: byId('ball-in-hand'), power: byId('power-fill'), powerValue: byId('power-value'), lobbyStatus: byId('lobby-status'),
};

let mode: GameMode | null = null;
let game: GameState = createGameState('local');
let players: PlayerInfo[] = defaultPlayers();
let localPlayerIndex = 0;
let physics = new PoolPhysics(createRack());
let aim: AimState = { point: null, power: 0, enabled: false };
let pointerActive = false;
let beforeShot: Ball[] = [];
let authoritativeShot = true;
let socket: WebSocket | null = null;
let connectionTimer = 0;
let socketHeartbeatTimer = 0;
let roomCode = '';
let lastShotId = '';
let pendingShotId = '';
let pendingShotTimer = 0;
let pendingRollbackSnapshot: Snapshot | null = null;
let lastFrame = performance.now();
let lastAimSync = 0;
let connectionLost = false;
let shotSequence = 0;

physics.onSettled(handleSettled);
physics.onEvent(handlePhysicsEvent);

function byId(id: string) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

function defaultPlayers(): PlayerInfo[] {
  return [
    { nickname: '玩家 1', color: '#55d6ff', index: 0 },
    { nickname: '玩家 2', color: '#ff6e7f', index: 1 },
  ];
}

function cloneBalls(balls: Ball[]) { return balls.map((ball) => ({ ...ball })); }

function beginGame(nextMode: GameMode) {
  clearPendingShot();
  mode = nextMode;
  game = createGameState(nextMode);
  players = defaultPlayers();
  const nickname = (byId('nickname') as HTMLInputElement).value.trim() || '球友';
  players[0].nickname = nickname;
  if (nextMode === 'practice') players[1].nickname = '练习记录';
  physics.setBalls(createRack());
  bindPhysics();
  elements.lobby.classList.add('hidden');
  elements.waiting.classList.add('hidden');
  elements.result.classList.add('hidden');
  updateHud();
}

function bindPhysics() {
  physics.onSettled(handleSettled);
  physics.onEvent(handlePhysicsEvent);
}

function handlePhysicsEvent(event: PhysicsEvent) {
  if (event.type === 'ball-collision') poolAudio.play('balls', event.intensity);
  if (event.type === 'rail-collision') poolAudio.play('rail', event.intensity * 0.8);
  if (event.type === 'pocket') poolAudio.play('pocket', event.intensity);
}

function resetGame() {
  if (!mode) return;
  clearPendingShot();
  game = createGameState(mode);
  physics.setBalls(createRack());
  bindPhysics();
  elements.result.classList.add('hidden');
  if (mode === 'online') send({ type: 'reset' });
  updateHud();
}

function handleSettled(shot: Parameters<typeof resolveShot>[1]) {
  if (mode === 'online' && !authoritativeShot) {
    elements.statusMessage.textContent = '等待对手同步回合结果';
    return;
  }
  const resolution = resolveShot(game, shot, beforeShot);
  game = resolution.state;
  if (resolution.respotEight) physics.respotBall(8);
  if (resolution.respotCue) physics.placeCue({ x: TABLE.centerX, y: 270 });
  if (mode === 'practice') game.ballInHand = false;
  authoritativeShot = true;
  updateHud();
  if (mode === 'online') send({ type: 'resolve', shotId: lastShotId, snapshot: getSnapshot() });
  if (game.winner !== null) showResult();
}

function getSnapshot(): Snapshot { return { balls: cloneBalls(physics.balls), game: { ...game, groups: [...game.groups] } }; }

function applySnapshot(snapshot: Snapshot) {
  clearPendingShot();
  authoritativeShot = true;
  aim = { point: null, power: 0, enabled: false };
  game = { ...snapshot.game, groups: [...snapshot.game.groups] };
  physics.setBalls(snapshot.balls);
  bindPhysics();
  updateHud();
  if (game.winner !== null) showResult();
}

function canShoot() {
  if (!mode || game.winner !== null || game.ballInHand || physics.isMoving() || pendingShotId) return false;
  if (mode === 'online' && (players.length < 2 || localPlayerIndex !== game.turnIndex || socket?.readyState !== WebSocket.OPEN)) return false;
  return true;
}

function createShotId() {
  shotSequence += 1;
  const prefix = `${Date.now().toString(36)}-${shotSequence.toString(36)}`;
  const cryptoApi = window.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    try { return cryptoApi.randomUUID(); } catch { /* fall through for insecure LAN origins */ }
  }
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    try {
      const words = new Uint32Array(3);
      cryptoApi.getRandomValues(words);
      let suffix = '';
      for (let index = 0; index < words.length; index++) suffix += `-${words[index].toString(36)}`;
      return prefix + suffix;
    } catch { /* fall through to Math.random */ }
  }
  return `${prefix}-${Math.floor(Math.random() * 0x100000000).toString(36)}`;
}

function startShot(velocity: Vec2, fromNetwork = false, shotId = '', shooterIndex = game.turnIndex, snapshot: Snapshot | null = null) {
  if (!fromNetwork) {
    if (!canShoot()) return;
    if (mode === 'online') {
      pendingRollbackSnapshot = getSnapshot();
      pendingShotId = createShotId();
      send({ type: 'shot', shotId: pendingShotId, timestamp: Date.now(), velocity });
      pendingShotTimer = window.setTimeout(() => {
        if (!pendingShotId) return;
        const rollback = pendingRollbackSnapshot;
        clearPendingShot();
        if (rollback) applySnapshot(rollback);
        flashStatus('击球同步超时，球桌未执行本杆');
      }, 5000);
      aim = { point: null, power: 0, enabled: false };
      updateHud();
      return;
    }
  }
  if (fromNetwork && shotId === lastShotId) return;
  if (fromNetwork) {
    clearPendingShot();
    lastShotId = shotId;
    if (snapshot) applySnapshot(snapshot);
  }
  beforeShot = cloneBalls(physics.balls);
  authoritativeShot = mode !== 'online' || !fromNetwork || localPlayerIndex === shooterIndex;
  if (!physics.shoot(velocity)) {
    if (mode === 'online') flashStatus('本地球桌状态异常，等待最终状态同步');
    return;
  }
  poolAudio.play('strike', Math.hypot(velocity.x, velocity.y) / PHYSICS.maxShotSpeed);
  aim = { point: null, power: 0, enabled: false };
  updateHud();
}

function clearPendingShot() {
  pendingShotId = '';
  if (pendingShotTimer) window.clearTimeout(pendingShotTimer);
  pendingShotTimer = 0;
  pendingRollbackSnapshot = null;
}

function pointFromEvent(event: PointerEvent): Vec2 {
  const rect = canvas.getBoundingClientRect();
  const viewX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  const viewY = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
  if (window.matchMedia('(min-width: 900px) and (orientation: landscape)').matches) {
    return { x: (1 - viewY) * TABLE.width, y: viewX * TABLE.height };
  }
  return { x: viewX * TABLE.width, y: viewY * TABLE.height };
}

function setPower(power: number) {
  const normalized = Math.min(1, Math.max(0, power));
  elements.power.style.setProperty('--power', String(normalized));
  elements.powerValue.textContent = `${Math.round(normalized * 100)}%`;
}

function syncAim(force = false) {
  if (mode !== 'online' || localPlayerIndex !== game.turnIndex) return;
  const now = performance.now();
  if (!force && now - lastAimSync < 50) return;
  lastAimSync = now;
  if (aim.enabled && aim.point) send({ type: 'aiming', active: true, point: aim.point, power: aim.power });
  else send({ type: 'aiming', active: false });
}

canvas.addEventListener('pointerdown', (event) => {
  const point = pointFromEvent(event);
  if (game.ballInHand && !physics.isMoving() && (mode !== 'online' || localPlayerIndex === game.turnIndex)) {
    if (physics.placeCue(point)) {
      game.ballInHand = false;
      game.foul = null;
      game.message = '自由球已放置，请瞄准击球';
      if (mode === 'online') send({ type: 'place', snapshot: getSnapshot() });
      updateHud();
    } else flashStatus('该位置无法放置白球');
    return;
  }
  if (!canShoot()) return;
  pointerActive = true;
  canvas.setPointerCapture(event.pointerId);
  aim = { point, power: 0.15, enabled: true };
  syncAim(true);
});

canvas.addEventListener('pointermove', (event) => {
  if (!pointerActive) return;
  const point = pointFromEvent(event);
  const cue = physics.balls.find((ball) => ball.id === 0 && ball.active);
  if (!cue) return;
  const distance = Math.hypot(point.x - cue.x, point.y - cue.y);
  aim = { point, power: Math.min(1, Math.max(.08, distance / 560)), enabled: true };
  setPower(aim.power);
  elements.statusTitle.textContent = `击球力度 ${Math.round(aim.power * 100)}%`;
  elements.statusMessage.textContent = '松开击球 · 移回白球可取消';
  syncAim();
});

const releasePointer = (event: PointerEvent) => {
  if (!pointerActive) return;
  pointerActive = false;
  const point = pointFromEvent(event);
  const cue = physics.balls.find((ball) => ball.id === 0 && ball.active);
  if (!cue) return;
  const dx = point.x - cue.x, dy = point.y - cue.y;
  const length = Math.hypot(dx, dy);
  const power = aim.power;
  aim = { point: null, power: 0, enabled: false };
  setPower(0);
  syncAim(true);
  if (length > 14) {
    const shotSpeed = PHYSICS.maxShotSpeed * (0.06 + 0.94 * Math.pow(power, 1.35));
    navigator.vibrate?.(Math.round(6 + power * 10));
    startShot({ x: dx / length * shotSpeed, y: dy / length * shotSpeed });
  } else updateHud();
};
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', () => {
  pointerActive = false;
  aim = { point: null, power: 0, enabled: false };
  setPower(0);
  syncAim(true);
  updateHud();
});

function updateHud() {
  players.forEach((player, index) => {
    byId(`player-${index}-name`).textContent = player.nickname;
    const group = game.groups[index];
    byId(`player-${index}-group`).textContent = group === 'solid' ? '全色球' : group === 'stripe' ? '花色球' : '未分组';
    byId(`player-${index}-left`).textContent = String(remainingFor(physics.balls, group) ?? 7);
    renderTargets(index, group);
    const node = document.querySelector<HTMLElement>(`[data-player="${index}"]`);
    node?.style.setProperty('--player-color', player.color);
    node?.classList.toggle('active', game.winner === null && game.turnIndex === index);
  });
  const current = players[game.turnIndex] || players[0];
  elements.turn.textContent = mode === 'practice' ? '练习模式' : `轮到 ${current.nickname}`;
  elements.ballInHand.classList.toggle('visible', game.ballInHand);
  if (game.winner !== null) {
    elements.statusTitle.textContent = `${players[game.winner]?.nickname || `玩家 ${game.winner + 1}`} 获胜`;
  } else if (mode === 'online' && connectionLost) {
    elements.statusTitle.textContent = '网络连接已断开';
  } else if (pendingShotId) {
    elements.statusTitle.textContent = '正在同步击球';
  } else if (physics.isMoving()) {
    elements.statusTitle.textContent = '球正在运动';
  } else if (mode === 'online' && localPlayerIndex !== game.turnIndex) {
    elements.statusTitle.textContent = '等待对手击球';
  } else if (game.ballInHand) {
    elements.statusTitle.textContent = '请放置白球';
  } else {
    elements.statusTitle.textContent = '瞄准并击球';
  }
  elements.statusMessage.textContent = game.message;
}

function renderTargets(playerIndex: number, group: GameState['groups'][number]) {
  const container = byId(`player-${playerIndex}-targets`);
  if (!group) {
    container.innerHTML = `<span class="target-ball open solid-preview" title="开放球局：可击打全色球"></span><span class="target-ball open stripe-preview" title="开放球局：可击打花色球"></span><em>均可</em>`;
    return;
  }
  const ids = group === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  const active = new Set(physics.balls.filter((ball) => ball.active).map((ball) => ball.id));
  container.innerHTML = ids.map((id) => active.has(id)
    ? `<span class="target-ball ${group}" style="--target-color:${BALL_COLORS[id]}" title="${id} 号球">${id}</span>`
    : `<span class="target-ball pocketed" title="${id} 号球已进袋"></span>`).join('');
}

function flashStatus(message: string) {
  elements.statusMessage.textContent = message;
  window.setTimeout(() => { elements.statusMessage.textContent = game.message; }, 1600);
}

function showResult() {
  if (game.winner === null) return;
  byId('result-title').textContent = `${players[game.winner]?.nickname || `玩家 ${game.winner + 1}`} 获胜`;
  byId('result-copy').textContent = game.message;
  elements.result.classList.remove('hidden');
  (byId('play-again') as HTMLButtonElement).disabled = mode === 'online' && localPlayerIndex !== 0;
}

async function connect(action: 'create' | 'join') {
  closeSocket();
  setConnecting(true);
  connectionLost = false;
  elements.lobbyStatus.textContent = action === 'create' ? '正在创建边缘房间…' : '正在连接边缘房间…';
  const nickname = (byId('nickname') as HTMLInputElement).value.trim() || '球友';
  let code = (byId('room-code') as HTMLInputElement).value.trim().toUpperCase();

  try {
    if (action === 'create') {
      const response = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION }),
      });
      const payload = await response.json() as { code?: string; message?: string };
      if (!response.ok || !payload.code) throw new Error(payload.message || '创建房间失败');
      code = payload.code;
    } else if (!/^[A-F0-9]{6}$/.test(code)) {
      throw new Error('请输入有效的 6 位房间码');
    }

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const endpoint = `${protocol}//${location.host}/ws/${code}?nickname=${encodeURIComponent(nickname)}&protocolVersion=${PROTOCOL_VERSION}`;
    const nextSocket = new WebSocket(endpoint);
    socket = nextSocket;
    connectionTimer = window.setTimeout(() => {
      if (socket !== nextSocket || nextSocket.readyState === WebSocket.OPEN) return;
      closeSocket();
      elements.lobbyStatus.textContent = '连接房间超时，请检查网络后重试';
    }, 8000);
    nextSocket.addEventListener('open', () => {
      if (socket !== nextSocket) return;
      clearConnectionTimer();
      connectionLost = false;
      socketHeartbeatTimer = window.setInterval(() => {
        if (socket === nextSocket && nextSocket.readyState === WebSocket.OPEN) nextSocket.send('ping');
      }, 20000);
    });
    nextSocket.addEventListener('message', (event) => {
      const raw = String(event.data);
      if (raw === 'pong') return;
      try { handleNetworkMessage(JSON.parse(raw) as Record<string, unknown>); } catch { /* ignore malformed room messages */ }
    });
    nextSocket.addEventListener('close', () => {
      if (socket !== nextSocket) return;
      socket = null;
      clearConnectionTimer();
      clearSocketHeartbeat();
      setConnecting(false);
      if (mode === 'online') {
        connectionLost = true;
        updateHud();
        flashStatus('网络连接已断开，请返回大厅重新进入房间');
      }
    });
    nextSocket.addEventListener('error', () => {
      if (socket !== nextSocket) return;
      elements.lobbyStatus.textContent = '连接失败，请稍后重试';
      setConnecting(false);
    });
  } catch (error) {
    setConnecting(false);
    elements.lobbyStatus.textContent = error instanceof Error ? error.message : '连接失败，请稍后重试';
  }
}

function handleNetworkMessage(message: Record<string, unknown>) {
  if (message.type === 'error') { elements.lobbyStatus.textContent = String(message.message); setConnecting(false); closeSocket(); return; }
  if (message.type === 'joined') {
    setConnecting(false);
    localPlayerIndex = Number(message.playerIndex);
    applyRoom(message.room as RoomPayload);
    beginGame('online');
    applyRoom(message.room as RoomPayload);
    return;
  }
  if (message.type === 'room') { applyRoom(message.room as RoomPayload); return; }
  if (message.type === 'peer-left') {
    localPlayerIndex = Number(message.playerIndex ?? localPlayerIndex);
    applyRoom(message.room as RoomPayload);
    elements.waiting.classList.remove('hidden');
    flashStatus('对手已离开，等待新玩家加入');
    return;
  }
  if (message.type === 'aiming') {
    const shooterIndex = Number(message.playerIndex);
    if (shooterIndex === localPlayerIndex || shooterIndex !== game.turnIndex || physics.isMoving()) return;
    if (message.active === false) aim = { point: null, power: 0, enabled: false };
    else aim = { point: message.point as Vec2, power: Number(message.power), enabled: true };
    return;
  }
  if (message.type === 'shot') {
    const shotId = String(message.shotId);
    startShot(message.velocity as Vec2, true, shotId, Number(message.playerIndex), (message.snapshot as Snapshot | null) || null);
    return;
  }
  if (message.type === 'shot-rejected') {
    const rollback = pendingRollbackSnapshot;
    clearPendingShot();
    const rejectedRoom = message.room as RoomPayload | undefined;
    if (rejectedRoom?.snapshot) applyRoom(rejectedRoom);
    else {
      if (rollback) applySnapshot(rollback);
      if (rejectedRoom) applyRoom(rejectedRoom);
    }
    flashStatus(String(message.message || '击球未被房间服务器接受'));
    return;
  }
  if (message.type === 'snapshot') { applySnapshot(message.snapshot as Snapshot); return; }
  if (message.type === 'sync-error') { flashStatus(String(message.message || '球局状态同步失败')); return; }
  if (message.type === 'reset') {
    clearPendingShot();
    game = createGameState('online'); physics.setBalls(createRack()); bindPhysics(); elements.result.classList.add('hidden'); updateHud();
  }
}

interface RoomPayload { code: string; ready: boolean; protocolVersion: number; turnIndex: number; players: PlayerInfo[]; snapshot: Snapshot | null }

function applyRoom(room: RoomPayload) {
  if (room.protocolVersion !== PROTOCOL_VERSION) {
    location.reload();
    return;
  }
  connectionLost = false;
  roomCode = room.code;
  players = room.players;
  byId('room-code-display').textContent = room.code;
  elements.waiting.classList.toggle('hidden', room.ready);
  if (room.snapshot) applySnapshot(room.snapshot);
  else {
    game.turnIndex = Number.isInteger(room.turnIndex) ? room.turnIndex : 0;
    updateHud();
  }
}

function send(payload: Record<string, unknown>) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function clearConnectionTimer() {
  if (connectionTimer) window.clearTimeout(connectionTimer);
  connectionTimer = 0;
}

function clearSocketHeartbeat() {
  if (socketHeartbeatTimer) window.clearInterval(socketHeartbeatTimer);
  socketHeartbeatTimer = 0;
}

function setConnecting(value: boolean) {
  (byId('create-room') as HTMLButtonElement).disabled = value;
  (byId('join-room') as HTMLButtonElement).disabled = value;
}

function closeSocket() {
  clearPendingShot();
  clearConnectionTimer();
  clearSocketHeartbeat();
  setConnecting(false);
  const activeSocket = socket;
  socket = null;
  activeSocket?.close();
}

function returnToLobby() {
  closeSocket(); mode = null; connectionLost = false; pointerActive = false; aim = { point: null, power: 0, enabled: false };
  elements.waiting.classList.add('hidden'); elements.rules.classList.add('hidden'); elements.result.classList.add('hidden'); elements.lobby.classList.remove('hidden');
}

document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => button.addEventListener('click', () => beginGame(button.dataset.mode as GameMode)));
byId('create-room').addEventListener('click', () => { void connect('create'); });
byId('join-room').addEventListener('click', () => { void connect('join'); });
byId('rules-button').addEventListener('click', () => elements.rules.classList.remove('hidden'));
byId('sound-button').textContent = poolAudio.isEnabled() ? '声音开' : '声音关';
byId('sound-button').addEventListener('click', () => {
  byId('sound-button').textContent = poolAudio.toggle() ? '声音开' : '声音关';
});
byId('back-button').addEventListener('click', returnToLobby);
byId('cancel-wait').addEventListener('click', returnToLobby);
byId('result-exit').addEventListener('click', returnToLobby);
byId('play-again').addEventListener('click', resetGame);
byId('room-code-display').addEventListener('click', async () => { await navigator.clipboard?.writeText(roomCode); flashStatus('房间码已复制'); });
document.querySelectorAll<HTMLElement>('[data-close]').forEach((button) => button.addEventListener('click', () => byId(button.dataset.close || '').classList.add('hidden')));

function frame(now: number) {
  physics.update((now - lastFrame) / 1000);
  lastFrame = now;
  drawTable(context, physics.balls, aim);
  requestAnimationFrame(frame);
}
updateHud();
requestAnimationFrame(frame);
