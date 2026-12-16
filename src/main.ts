import './styles.css';
import { ballSpriteStyle } from './game/ball-assets';
import { PHYSICS, TABLE } from './game/constants';
import { poolAudio } from './game/audio';
import { PoolPhysics, createRack, type PhysicsEvent } from './game/physics';
import { drawTable, type AimState, type PocketDropEffect } from './game/render';
import { createGameState, remainingFor, resolveShot } from './game/rules';
import { canvasViewToClientPoint, canvasViewToTablePoint, clientToLocalPoint, tablePointToCanvasView } from './game/input-coordinates';
import type { Ball, CueContact, GameMode, GameState, PlayerInfo, Snapshot, Vec2 } from './game/types';

const PROTOCOL_VERSION = 10;
const NICKNAME_PREFIXES = ['清风', '星河', '赤焰', '青竹', '飞鱼', '月影', '闪电', '云雀'];
const NICKNAME_SUFFIXES = ['球手', '猎手', '大师', '小将', '先锋', '玩家', '神杆', '新星'];

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Missing app root');

app.innerHTML = `
  <main class="app-shell">
    <section class="game-card" aria-label="中八台球游戏">
      <header class="scoreboard">
        <button class="icon-button" id="back-button" aria-label="返回大厅" title="返回大厅">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 7V3H3v18h11v-4M8 12h14m-4-4 4 4-4 4"/></svg>
        </button>
        <div class="match">
          ${[0, 1].map(index => `
            <div class="player" data-player="${index}">
              <span class="avatar" role="img"></span>
              <span class="player-copy">
                <strong id="player-${index}-name"></strong>
                <span class="target-balls" id="player-${index}-targets"></span>
              </span>
              <span class="remaining"><span id="player-${index}-group"></span><b id="player-${index}-left"></b></span>
            </div>
          `).join('')}
          <div class="turn" id="turn-label" role="status"></div>
        </div>
        <div class="utility-actions">
          <button class="icon-button" id="sound-button" aria-label="关闭击球音效" title="击球音效">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3Z"/><path class="waves" d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/><path class="slash" d="m17 10 5 5m0-5-5 5"/></svg>
          </button>
          <button class="icon-button" id="music-button" aria-label="背景音乐">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 17.5V6l12-3v12M8 10l12-3"/><ellipse cx="5" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/><path class="slash" d="M3 3l18 18"/></svg>
          </button>
          <button class="icon-button" id="rules-button" aria-label="查看规则" title="中八规则">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18"/></svg>
          </button>
        </div>
      </header>

      <aside class="precision-controls" aria-label="击球精细控制">
        <button class="spin-entry" id="spin-entry" aria-haspopup="dialog" aria-controls="spin-modal" aria-expanded="false" title="调整母球击点">
          <span class="spin-preview" aria-hidden="true"><i id="spin-preview-marker"></i></span>
          <span class="sr-only">母球击点</span><span id="spin-label">中心球</span>
        </button>
        <div class="aim-nudge">
          <button id="aim-right" aria-label="向右微调"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M12 4v16"/></svg></button>
          <span>微调</span>
          <button id="aim-left" aria-label="向左微调"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16"/></svg></button>
        </div>
      </aside>

      <div class="table-stage" id="table-stage">
        <canvas id="table" width="1160" height="640" aria-label="横向台球桌"></canvas>
        <div class="shot-banner" id="shot-banner" aria-live="polite"><strong id="shot-banner-title"></strong><small id="shot-banner-copy"></small></div>
      </div>

      <aside class="right-rail" aria-label="击球控制">
        <strong id="power-value">0%</strong>
        <div class="power-meter" id="power-meter" role="slider" tabindex="0" aria-orientation="vertical" aria-label="击球力度，按住向下拉动，松手击球" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <i id="power-fill"></i><b id="power-handle"></b>
        </div>
        <span>下拉击球</span>
      </aside>

      <footer class="control-bar">
        <div class="shot-copy" role="status">
          <strong id="status-title"></strong><span id="status-message"></span>
          <span class="ball-in-hand" id="ball-in-hand">点击台面放置白球</span>
        </div>
        <div class="pocket-rack" id="pocket-rack" aria-label="已落袋目标球"></div>
      </footer>
    </section>
  </main>

  <section class="overlay spin-overlay hidden" id="spin-modal" role="dialog" aria-modal="true" aria-labelledby="spin-modal-title">
    <div class="spin-dialog">
      <div class="spin-picker-panel">
        <button class="spin-picker" id="spin-picker" aria-label="拖动选择母球击点"><i id="spin-picker-marker"></i></button>
        <span class="spin-axis spin-axis-horizontal" aria-hidden="true"></span>
        <span class="spin-axis spin-axis-vertical" aria-hidden="true"></span>
      </div>
      <div class="spin-dialog-copy">
        <h2 id="spin-modal-title">选择母球击点</h2>
        <strong class="spin-readout" id="spin-modal-label">中心球</strong>
        <div class="spin-legend" aria-hidden="true"><span>高杆</span><span>左塞</span><span>中心</span><span>右塞</span><span>低杆</span></div>
        <p>在母球上拖动红点，位置会实时应用到下一杆。</p>
        <div class="spin-actions"><button class="secondary" id="spin-reset">复位中心</button><button class="primary-button" id="spin-confirm">完成</button></div>
      </div>
    </div>
  </section>

  <section class="overlay lobby" id="lobby">
    <div class="lobby-card">
      <div class="brand-mark"><i></i><span>8</span></div>
      <p class="eyebrow">TOP-DOWN BILLIARDS</p>
      <h1>中八台球</h1>
      <p class="lead">一张球桌，三种玩法。角度、力度与母球击点独立控制，支持触屏与鼠标。</p>
      <div class="identity-card">
        <span class="identity-avatar" aria-hidden="true"></span>
        <label class="field identity-field"><span>你的用户名 <small>最多 8 个字符</small></span><span class="nickname-entry"><input id="nickname" maxlength="8" autocomplete="nickname" /><button id="random-nickname" type="button">换一个</button></span></label>
      </div>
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
    <div class="dialog compact"><span class="loader"></span><h2>等待对手加入</h2><p>房间码</p><button class="room-code" id="room-code-display" title="点击复制房间号"></button><small>分享链接后，对手打开即可自动带入房间号</small><div class="room-share-actions"><button class="primary-button" id="share-room">分享房间</button><button class="secondary" id="copy-room-link">复制链接</button></div><p class="room-share-status" id="room-share-status" aria-live="polite"></p><button class="secondary" id="cancel-wait">取消</button></div>
  </section>

  <section class="overlay hidden" id="rules-modal">
    <div class="dialog rules-dialog"><button class="close" data-close="rules-modal">关闭</button><p class="eyebrow">QUICK RULES</p><h2>中八规则</h2><ol><li>开球需有球落袋，或至少四颗目标球碰库；否则犯规。</li><li>开球后球局保持开放，首次合法进球确定全色球与花色球。</li><li>先碰错组、白球落袋、未碰球，或碰球后无球落袋且无球碰库，均为犯规。</li><li>犯规后交换球权，对手可在台面任意合法位置摆放白球。</li><li>清完本组球后可击打黑八；无需指定袋口。提前或犯规打进黑八判负。</li></ol><p>操作：拖动台面调整方向；母球击点控制高低杆与左右塞；下拉右侧力度条蓄力，松手立即击球。</p></div>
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
  ballInHand: byId('ball-in-hand'), powerMeter: byId('power-meter'), power: byId('power-fill'), powerHandle: byId('power-handle'),
  powerValue: byId('power-value'),
  spinEntry: byId('spin-entry') as HTMLButtonElement, spinModal: byId('spin-modal'), spinPicker: byId('spin-picker'),
  spinPreviewMarker: byId('spin-preview-marker'), spinPickerMarker: byId('spin-picker-marker'), spinLabel: byId('spin-label'), spinModalLabel: byId('spin-modal-label'), lobbyStatus: byId('lobby-status'),
  tableStage: byId('table-stage'), pocketRack: byId('pocket-rack'), shotBanner: byId('shot-banner'), shotBannerTitle: byId('shot-banner-title'), shotBannerCopy: byId('shot-banner-copy'), roomShareStatus: byId('room-share-status'),
};

let mode: GameMode | null = null;
let game: GameState = createGameState('local');
let players: PlayerInfo[] = defaultPlayers();
let localPlayerIndex = 0;
let physics = new PoolPhysics(createRack());
let aim: AimState = { point: null, power: 0, enabled: false };
let pointerActive = false;
let powerPointerActive = false;
let powerPointerStart = 0;
let spinPointerActive = false;
let cueContact: CueContact = { x: 0, y: 0 };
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
let pocketedObjectCount = 0;
let pocketDrops: Array<PocketDropEffect & { collected: boolean }> = [];
const pocketFlightNodes = new Set<HTMLElement>();
const pocketRackPending = new Set<number>();
const pocketRackSlots = new Map<number, number>();
const POCKET_RACK_SLOT_COUNT = 15;
const portraitOrientation = window.matchMedia('(orientation: portrait)');
let immersiveAttempted = false;

physics.onSettled(handleSettled);
physics.onEvent(handlePhysicsEvent);

function byId(id: string) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

function usesForcedLandscapeRotation() {
  return document.body.classList.contains('landscape-game') && portraitOrientation.matches;
}

function fitCanvasToStage() {
  const availableWidth = elements.tableStage.clientWidth;
  const availableHeight = elements.tableStage.clientHeight;
  if (!availableWidth || !availableHeight) return;
  const landscapeRatio = TABLE.height / TABLE.width;
  const width = Math.min(availableWidth, availableHeight * landscapeRatio);
  const height = width / landscapeRatio;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  // Logical coordinates stay fixed. Limit the backing store on high-DPI devices.
  const scale = Math.min(2, Math.max(1, width * window.devicePixelRatio / TABLE.height));
  const pixels = Math.round(TABLE.height * scale);
  if (canvas.width !== pixels) {
    canvas.width = pixels;
    canvas.height = Math.round(TABLE.width * scale);
  }
}

function localPointFromClient(element: HTMLElement, clientX: number, clientY: number) {
  const rect = element.getBoundingClientRect();
  return clientToLocalPoint(rect, clientX, clientY, usesForcedLandscapeRotation());
}

type WebkitFullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type WebkitFullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void>; unlock?: () => void };

async function enterImmersiveMode() {
  if (immersiveAttempted) return;
  immersiveAttempted = true;
  const fullscreenDocument = document as WebkitFullscreenDocument;
  const fullscreenElement = document.documentElement as WebkitFullscreenElement;
  try {
    if (!document.fullscreenElement && !fullscreenDocument.webkitFullscreenElement) {
      if (fullscreenElement.requestFullscreen) await fullscreenElement.requestFullscreen();
      else if (fullscreenElement.webkitRequestFullscreen) await fullscreenElement.webkitRequestFullscreen();
    }
  } catch { /* CSS rotation remains the fallback when fullscreen is unavailable. */ }
  try {
    const orientation = screen.orientation as LockableOrientation;
    if (orientation && orientation.lock) await orientation.lock('landscape');
  } catch { /* Direction lock is optional and unsupported on iOS Safari. */ }
}

async function leaveImmersiveMode() {
  immersiveAttempted = false;
  try { (screen.orientation as LockableOrientation).unlock?.(); } catch { /* noop */ }
  const fullscreenDocument = document as WebkitFullscreenDocument;
  try {
    if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();
    else if (fullscreenDocument.webkitFullscreenElement && fullscreenDocument.webkitExitFullscreen) await fullscreenDocument.webkitExitFullscreen();
  } catch { /* noop */ }
}

function normalizeNickname(value: string) {
  return Array.from(value.trim()).slice(0, 8).join('');
}

function randomNickname() {
  const prefix = NICKNAME_PREFIXES[Math.floor(Math.random() * NICKNAME_PREFIXES.length)];
  const suffix = NICKNAME_SUFFIXES[Math.floor(Math.random() * NICKNAME_SUFFIXES.length)];
  return `${prefix}${suffix}`;
}

function currentNickname() {
  const input = byId('nickname') as HTMLInputElement;
  const nickname = normalizeNickname(input.value);
  if (nickname) {
    input.value = nickname;
    return nickname;
  }
  const generated = randomNickname();
  input.value = generated;
  return generated;
}

function defaultPlayers(): PlayerInfo[] {
  return [
    { nickname: '玩家 1', color: '#55d6ff', index: 0 },
    { nickname: '玩家 2', color: '#ff6e7f', index: 1 },
  ];
}

function cloneBalls(balls: Ball[]) { return balls.map((ball) => ({ ...ball })); }

function activeCueBall() {
  return physics.balls.find((ball) => ball.id === 0 && ball.active) || null;
}

function setAimAngle(angle: number) {
  const cue = activeCueBall();
  if (!cue) return;
  const distance = Math.max(TABLE.width, TABLE.height);
  aim = {
    point: { x: cue.x + Math.cos(angle) * distance, y: cue.y + Math.sin(angle) * distance },
    power: aim.power,
    enabled: true,
  };
}

function ensureAim() {
  if (aim.enabled && aim.point) return;
  setAimAngle(Math.PI / 2);
}

function resetShotControls(resetContact = true) {
  pointerActive = false;
  powerPointerActive = false;
  elements.powerMeter.classList.remove('pulling');
  spinPointerActive = false;
  elements.spinModal.classList.add('hidden');
  elements.spinEntry.setAttribute('aria-expanded', 'false');
  aim = { point: null, power: 0, enabled: false };
  setPower(0);
  if (resetContact) setCueContact({ x: 0, y: 0 }, false);
}

function beginGame(nextMode: GameMode) {
  clearPendingShot();
  clearPocketFeedback(true);
  mode = nextMode;
  syncMusic();
  game = createGameState(nextMode);
  players = defaultPlayers();
  const nickname = currentNickname();
  players[0].nickname = nickname;
  if (nextMode === 'practice') players[1].nickname = '练习记录';
  physics.setBalls(createRack());
  bindPhysics();
  resetShotControls();
  ensureAim();
  document.body.classList.add('landscape-game');
  elements.lobby.classList.add('hidden');
  elements.waiting.classList.add('hidden');
  elements.result.classList.add('hidden');
  requestAnimationFrame(fitCanvasToStage);
  updateHud();
}

function bindPhysics() {
  physics.onSettled(handleSettled);
  physics.onEvent(handlePhysicsEvent);
}

function handlePhysicsEvent(event: PhysicsEvent) {
  if (event.type === 'ball-collision') poolAudio.play('balls', event.intensity);
  if (event.type === 'rail-collision') poolAudio.play('rail', event.intensity * 0.8);
  if (event.type === 'pocket') {
    poolAudio.play('pocket', event.intensity);
    pocketDrops.push({
      ball: { ...event.ball },
      pocket: { ...event.pocket },
      startedAt: performance.now(),
      duration: PHYSICS.pocketDropDuration * 1000,
      collected: false,
    });
    if (event.ballId !== 0) {
      pocketRackPending.add(event.ballId);
      assignPocketRackSlot(event.ballId);
    }
    showPocketBanner(event.ballId);
    navigator.vibrate?.(event.ballId === 0 ? 16 : 9);
  }
}

function showPocketBanner(ballId: number) {
  elements.shotBanner.classList.remove('show', 'foul');
  if (ballId === 0) {
    elements.shotBannerTitle.textContent = '白球落袋';
    elements.shotBannerCopy.textContent = 'FOUL';
    elements.shotBanner.classList.add('foul');
  } else if (ballId === 8) {
    pocketedObjectCount += 1;
    elements.shotBannerTitle.textContent = '黑八落袋';
    elements.shotBannerCopy.textContent = 'BLACK 8';
  } else {
    pocketedObjectCount += 1;
    elements.shotBannerTitle.textContent = pocketedObjectCount > 1 ? `连进 ×${pocketedObjectCount}!` : '漂亮进球!';
    elements.shotBannerCopy.textContent = pocketedObjectCount > 1 ? 'COMBO' : 'NICE SHOT';
  }
  void elements.shotBanner.offsetWidth;
  elements.shotBanner.classList.add('show');
}

function clearPocketFeedback(resetRack = false) {
  pocketDrops = [];
  pocketedObjectCount = 0;
  pocketRackPending.clear();
  elements.shotBanner.classList.remove('show', 'foul');
  pocketFlightNodes.forEach((node) => node.remove());
  pocketFlightNodes.clear();
  if (resetRack) {
    pocketRackSlots.clear();
    renderPocketRack(true);
  } else renderPocketRack();
}

function canvasPointToClient(point: Vec2) {
  const rect = canvas.getBoundingClientRect();
  const view = tablePointToCanvasView(point, TABLE.width, TABLE.height);
  return canvasViewToClientPoint(rect, view.x, view.y, usesForcedLandscapeRotation());
}

function assignPocketRackSlot(ballId: number) {
  const existingSlot = pocketRackSlots.get(ballId);
  if (existingSlot !== undefined) return existingSlot;
  const occupiedSlots = new Set(pocketRackSlots.values());
  for (let slotIndex = 0; slotIndex < POCKET_RACK_SLOT_COUNT; slotIndex += 1) {
    if (!occupiedSlots.has(slotIndex)) {
      pocketRackSlots.set(ballId, slotIndex);
      return slotIndex;
    }
  }
  return -1;
}

function renderPocketRack(forceEmpty = false) {
  const inactiveBallIds = forceEmpty
    ? []
    : physics.balls.filter((ball) => ball.id !== 0 && !ball.active).map((ball) => ball.id);
  const inactiveBallIdSet = new Set(inactiveBallIds);
  for (const ballId of pocketRackSlots.keys()) {
    if (!inactiveBallIdSet.has(ballId)) pocketRackSlots.delete(ballId);
  }
  inactiveBallIds.forEach(assignPocketRackSlot);
  const ballIdBySlot = new Map(Array.from(pocketRackSlots, ([ballId, slotIndex]) => [slotIndex, ballId]));
  const icons = new Array(POCKET_RACK_SLOT_COUNT).fill(0).map((_, slotIndex) => {
    const icon = document.createElement('span');
    icon.className = 'target-ball pocket-slot';
    icon.dataset.slot = String(slotIndex);
    const ballId = ballIdBySlot.get(slotIndex);
    if (ballId === undefined || pocketRackPending.has(ballId)) {
      icon.classList.add('reserved');
      icon.setAttribute('aria-hidden', 'true');
    } else {
      icon.setAttribute('style', ballSpriteStyle(ballId));
      icon.title = `${ballId} 号球已落袋`;
    }
    return icon;
  });
  elements.pocketRack.replaceChildren(...icons);
  const displayedCount = inactiveBallIds.filter((ballId) => !pocketRackPending.has(ballId)).length;
  elements.pocketRack.setAttribute('aria-label', displayedCount ? `已落袋 ${displayedCount} 颗目标球` : '暂无目标球落袋');
}

function launchBallToRack(effect: PocketDropEffect) {
  if (effect.ball.id === 0) return;
  const slotIndex = assignPocketRackSlot(effect.ball.id);
  renderPocketRack();
  const targetNode = elements.pocketRack.querySelector<HTMLElement>(`[data-slot="${slotIndex}"]`);
  const targetRect = targetNode?.getBoundingClientRect() ?? elements.pocketRack.getBoundingClientRect();
  if (!targetRect.width || !targetRect.height || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pocketRackPending.delete(effect.ball.id);
    renderPocketRack();
    return;
  }
  const start = canvasPointToClient(effect.pocket);
  const end = { x: targetRect.left + targetRect.width / 2, y: targetRect.top + targetRect.height / 2 };
  const node = document.createElement('span');
  node.className = 'target-ball pocket-flight';
  node.setAttribute('style', `${ballSpriteStyle(effect.ball.id)};left:${start.x}px;top:${start.y}px`);
  document.body.append(node);
  pocketFlightNodes.add(node);
  const animation = node.animate([
    { left: `${start.x}px`, top: `${start.y}px`, opacity: 0.15, transform: 'translate(-50%, -50%) scale(.55)' },
    { offset: 0.18, opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
    { left: `${end.x}px`, top: `${end.y}px`, opacity: 0.9, transform: 'translate(-50%, -50%) scale(.48)' },
  ], { duration: 560, easing: 'cubic-bezier(.2,.78,.24,1)', fill: 'forwards' });
  animation.finished.then(() => {
    pocketRackPending.delete(effect.ball.id);
    renderPocketRack();
    node.remove();
    pocketFlightNodes.delete(node);
  }).catch(() => {
    pocketRackPending.delete(effect.ball.id);
    renderPocketRack();
    node.remove();
    pocketFlightNodes.delete(node);
  });
}

function updatePocketFeedback(now: number) {
  for (const effect of pocketDrops) {
    if (!effect.collected && now - effect.startedAt >= effect.duration) {
      effect.collected = true;
      launchBallToRack(effect);
    }
  }
  pocketDrops = pocketDrops.filter((effect) => now - effect.startedAt < effect.duration);
}

function resetGame() {
  if (!mode) return;
  clearPendingShot();
  clearPocketFeedback(true);
  game = createGameState(mode);
  physics.setBalls(createRack());
  bindPhysics();
  resetShotControls();
  ensureAim();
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
  if (resolution.respotCue) physics.placeCue({ x: TABLE.centerX, y: 310 });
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
  resetShotControls();
  pocketDrops = [];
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

function startShot(velocity: Vec2, contact: CueContact, fromNetwork = false, shotId = '', shooterIndex = game.turnIndex, snapshot: Snapshot | null = null) {
  if (!fromNetwork) {
    if (!canShoot()) return;
    if (mode === 'online') {
      pendingRollbackSnapshot = getSnapshot();
      pendingShotId = createShotId();
      send({ type: 'shot', shotId: pendingShotId, timestamp: Date.now(), velocity, contact });
      pendingShotTimer = window.setTimeout(() => {
        if (!pendingShotId) return;
        const rollback = pendingRollbackSnapshot;
        clearPendingShot();
        if (rollback) applySnapshot(rollback);
        flashStatus('击球同步超时，球桌未执行本杆');
      }, 5000);
      resetShotControls();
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
  if (!physics.shoot(velocity, contact)) {
    if (mode === 'online') flashStatus('本地球桌状态异常，等待最终状态同步');
    return;
  }
  clearPocketFeedback();
  poolAudio.play('strike', Math.hypot(velocity.x, velocity.y) / PHYSICS.maxShotSpeed);
  resetShotControls();
  updateHud();
}

function clearPendingShot() {
  pendingShotId = '';
  if (pendingShotTimer) window.clearTimeout(pendingShotTimer);
  pendingShotTimer = 0;
  pendingRollbackSnapshot = null;
}

function pointFromEvent(event: PointerEvent): Vec2 {
  const point = localPointFromClient(canvas, event.clientX, event.clientY);
  const viewX = point.width ? point.x / point.width : 0;
  const viewY = point.height ? point.y / point.height : 0;
  return canvasViewToTablePoint(viewX, viewY, TABLE.width, TABLE.height);
}

function setPower(power: number) {
  const normalized = Math.min(1, Math.max(0, power));
  elements.power.style.setProperty('--power-percent', `${normalized * 100}%`);
  elements.powerHandle.style.setProperty('--power-percent', `${normalized * 100}%`);
  elements.powerValue.textContent = `${Math.round(normalized * 100)}%`;
  elements.powerMeter.setAttribute('aria-valuenow', String(Math.round(normalized * 100)));
}

function setCueContact(contact: CueContact, shouldSync = true) {
  const length = Math.hypot(contact.x, contact.y);
  const scale = length > PHYSICS.maxCueOffset ? PHYSICS.maxCueOffset / length : 1;
  cueContact = { x: contact.x * scale, y: contact.y * scale };
  const previewRange = 27 / PHYSICS.maxCueOffset;
  const pickerRange = 38 / PHYSICS.maxCueOffset;
  elements.spinPreviewMarker.style.left = `${50 + cueContact.x * previewRange}%`;
  elements.spinPreviewMarker.style.top = `${50 - cueContact.y * previewRange}%`;
  elements.spinPickerMarker.style.left = `${50 + cueContact.x * pickerRange}%`;
  elements.spinPickerMarker.style.top = `${50 - cueContact.y * pickerRange}%`;
  const vertical = cueContact.y > 0.18 ? '高杆' : cueContact.y < -0.18 ? '低杆' : '';
  const horizontal = cueContact.x > 0.18 ? '右塞' : cueContact.x < -0.18 ? '左塞' : '';
  const label = [vertical, horizontal].filter(Boolean).join(' · ') || '中心球';
  elements.spinLabel.textContent = label.replace(' · ', '');
  elements.spinModalLabel.textContent = label;
  if (shouldSync) syncAim(true);
}

function updateAimFromPoint(point: Vec2) {
  const cue = activeCueBall();
  if (!cue) return;
  const dx = point.x - cue.x;
  const dy = point.y - cue.y;
  const length = Math.hypot(dx, dy);
  if (length < TABLE.ballRadius * 1.2) return;
  const distance = Math.max(TABLE.width, TABLE.height);
  aim = {
    point: { x: cue.x + dx / length * distance, y: cue.y + dy / length * distance },
    power: aim.power,
    enabled: true,
  };
  elements.statusTitle.textContent = '正在调整角度';
  elements.statusMessage.textContent = '松手锁定方向，再到右侧设置力度';
}

function nudgeAim(delta: number) {
  if (!canShoot() || powerPointerActive) return;
  ensureAim();
  const cue = activeCueBall();
  if (!cue || !aim.point) return;
  const angle = Math.atan2(aim.point.y - cue.y, aim.point.x - cue.x) + delta;
  setAimAngle(angle);
  elements.statusTitle.textContent = '瞄准微调';
  elements.statusMessage.textContent = `已${delta < 0 ? '向左' : '向右'}微调 0.35°`;
  syncAim(true);
}

function commitShot(power: number) {
  const cue = activeCueBall();
  if (!cue || !aim.point || power < 0.04) {
    aim = { ...aim, power: 0 };
    setPower(0);
    updateHud();
    return;
  }
  const dx = aim.point.x - cue.x;
  const dy = aim.point.y - cue.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return;
  const contactPowerLoss = 1 - 0.075 * (cueContact.x * cueContact.x + cueContact.y * cueContact.y);
  const shotSpeed = PHYSICS.maxShotSpeed * power * contactPowerLoss;
  navigator.vibrate?.(Math.round(6 + power * 10));
  startShot({ x: dx / length * shotSpeed, y: dy / length * shotSpeed }, { ...cueContact });
}

function syncAim(force = false) {
  if (mode !== 'online' || localPlayerIndex !== game.turnIndex) return;
  const now = performance.now();
  if (!force && now - lastAimSync < 50) return;
  lastAimSync = now;
  if (aim.enabled && aim.point) send({ type: 'aiming', active: true, point: aim.point, power: aim.power, contact: cueContact });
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
  if (!canShoot() || powerPointerActive) return;
  pointerActive = true;
  canvas.setPointerCapture(event.pointerId);
  updateAimFromPoint(point);
  syncAim(true);
});

canvas.addEventListener('pointermove', (event) => {
  if (!pointerActive) return;
  updateAimFromPoint(pointFromEvent(event));
  syncAim();
});

const releaseAimPointer = () => {
  if (!pointerActive) return;
  pointerActive = false;
  elements.statusTitle.textContent = '角度已锁定';
  elements.statusMessage.textContent = '可继续微调，或在右侧设置力度后击球';
  syncAim(true);
};
canvas.addEventListener('pointerup', releaseAimPointer);
canvas.addEventListener('pointercancel', releaseAimPointer);

elements.powerMeter.addEventListener('pointerdown', (event) => {
  if (!canShoot() || powerPointerActive || pointerActive) return;
  ensureAim();
  powerPointerActive = true;
  powerPointerStart = localPointFromClient(elements.powerMeter, event.clientX, event.clientY).y;
  aim = { ...aim, power: 0 };
  setPower(0);
  elements.powerMeter.setPointerCapture(event.pointerId);
  elements.powerMeter.classList.add('pulling');
  elements.statusTitle.textContent = '正在蓄力';
  elements.statusMessage.textContent = '继续向下拉增加力度，松手立即击球';
  event.preventDefault();
});

elements.powerMeter.addEventListener('pointermove', (event) => {
  if (!powerPointerActive || !elements.powerMeter.hasPointerCapture(event.pointerId)) return;
  const point = localPointFromClient(elements.powerMeter, event.clientX, event.clientY);
  const power = Math.min(1, Math.max(0, (point.y - powerPointerStart) / Math.max(80, point.height * 0.72)));
  aim = { ...aim, power };
  setPower(power);
  elements.statusTitle.textContent = `击球力度 ${Math.round(power * 100)}%`;
  syncAim();
});

const releasePowerPointer = (event: PointerEvent) => {
  if (!powerPointerActive || !elements.powerMeter.hasPointerCapture(event.pointerId)) return;
  powerPointerActive = false;
  elements.powerMeter.classList.remove('pulling');
  const power = aim.power;
  syncAim(true);
  commitShot(power);
};
elements.powerMeter.addEventListener('pointerup', releasePowerPointer);
const cancelPowerPointer = () => {
  if (!powerPointerActive) return;
  powerPointerActive = false;
  elements.powerMeter.classList.remove('pulling');
  aim = { ...aim, power: 0 };
  setPower(0);
  syncAim(true);
  updateHud();
};
elements.powerMeter.addEventListener('pointercancel', cancelPowerPointer);
elements.powerMeter.addEventListener('lostpointercapture', cancelPowerPointer);
window.addEventListener('blur', cancelPowerPointer);

elements.powerMeter.addEventListener('keydown', (event) => {
  if (!canShoot() || powerPointerActive) return;
  ensureAim();
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const delta = event.key === 'ArrowDown' ? 0.05 : -0.05;
    const power = Math.min(1, Math.max(0, aim.power + delta));
    aim = { ...aim, power };
    setPower(power);
    syncAim(true);
    event.preventDefault();
  } else if (event.key === 'Enter' || event.key === ' ') {
    commitShot(aim.power);
    event.preventDefault();
  }
});

function openSpinModal() {
  if (!canShoot() || powerPointerActive) return;
  spinPointerActive = false;
  elements.spinModal.classList.remove('hidden');
  elements.spinEntry.setAttribute('aria-expanded', 'true');
  elements.statusTitle.textContent = '选择母球击点';
  elements.statusMessage.textContent = '拖动弹窗中的红点，可精确设置高低杆与左右塞';
  requestAnimationFrame(() => elements.spinPicker.focus());
}

function closeSpinModal() {
  spinPointerActive = false;
  elements.spinModal.classList.add('hidden');
  elements.spinEntry.setAttribute('aria-expanded', 'false');
  elements.statusTitle.textContent = '击点已设置';
  elements.statusMessage.textContent = `${elements.spinModalLabel.textContent || '中心球'}，可继续瞄准或设置力度`;
  syncAim(true);
  if (!elements.spinEntry.disabled) elements.spinEntry.focus();
}

const updateSpinFromPointer = (event: PointerEvent) => {
  const point = localPointFromClient(elements.spinPicker, event.clientX, event.clientY);
  const radius = Math.min(point.width, point.height) * 0.38;
  setCueContact({
    x: (point.x - point.width / 2) / radius * PHYSICS.maxCueOffset,
    y: (point.height / 2 - point.y) / radius * PHYSICS.maxCueOffset,
  }, false);
  syncAim();
};

elements.spinEntry.addEventListener('click', openSpinModal);
elements.spinPicker.addEventListener('pointerdown', (event) => {
  if (!canShoot() || powerPointerActive) return;
  spinPointerActive = true;
  elements.spinPicker.setPointerCapture(event.pointerId);
  updateSpinFromPointer(event);
  event.preventDefault();
});
elements.spinPicker.addEventListener('pointermove', (event) => {
  if (spinPointerActive) updateSpinFromPointer(event);
});
elements.spinPicker.addEventListener('pointerup', () => { spinPointerActive = false; syncAim(true); });
elements.spinPicker.addEventListener('pointercancel', () => { spinPointerActive = false; });
byId('spin-reset').addEventListener('click', () => { if (canShoot()) setCueContact({ x: 0, y: 0 }); });
byId('spin-confirm').addEventListener('click', closeSpinModal);
elements.spinModal.addEventListener('pointerdown', (event) => { if (event.target === elements.spinModal) closeSpinModal(); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements.spinModal.classList.contains('hidden')) closeSpinModal();
});
byId('aim-left').addEventListener('click', () => nudgeAim(-0.006108652));
byId('aim-right').addEventListener('click', () => nudgeAim(0.006108652));

function updateHud() {
  const readyToControl = canShoot();
  if (readyToControl) ensureAim();
  elements.powerMeter.classList.toggle('locked', !readyToControl);
  elements.powerMeter.setAttribute('aria-disabled', String(!readyToControl));
  elements.spinEntry.disabled = !readyToControl;
  elements.spinPicker.classList.toggle('locked', !readyToControl);
  byId('aim-left').toggleAttribute('disabled', !readyToControl);
  byId('aim-right').toggleAttribute('disabled', !readyToControl);
  byId('spin-reset').toggleAttribute('disabled', !readyToControl);
  if (!readyToControl) {
    elements.spinModal.classList.add('hidden');
    elements.spinEntry.setAttribute('aria-expanded', 'false');
  }
  players.forEach((player, index) => {
    byId(`player-${index}-name`).textContent = player.nickname;
    const group = game.groups[index];
    byId(`player-${index}-group`).textContent = group === 'solid' ? '全色球' : group === 'stripe' ? '花色球' : '未分组';
    const remaining = remainingFor(physics.balls, group) ?? 7;
    const counter = byId(`player-${index}-left`);
    counter.textContent = String(remaining);
    counter.title = group ? `剩余 ${remaining} 颗` : '全色球、花色球均可击打';
    renderTargets(index, group);
    const node = document.querySelector<HTMLElement>(`[data-player="${index}"]`);
    node?.classList.toggle('grouped', Boolean(group));
    node?.classList.toggle('active', game.winner === null && game.turnIndex === index);
    node?.querySelector<HTMLElement>('.avatar')?.setAttribute('aria-label', `${player.nickname}头像`);
  });
  renderPocketRack();
  const current = players[game.turnIndex] || players[0];
  const phase = mode === 'practice' ? '练习模式' : game.groups[0] ? '对局中' : '未分组';
  elements.turn.textContent = phase;
  elements.turn.setAttribute('aria-label', `${phase}，轮到 ${current.nickname}`);
  elements.turn.title = phase === '未分组' ? '全色球、花色球均可击打' : phase;
  elements.ballInHand.classList.toggle('visible', game.ballInHand && (mode !== 'online' || localPlayerIndex === game.turnIndex));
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
    elements.statusTitle.textContent = '自由球';
  } else {
    elements.statusTitle.textContent = '';
  }
  elements.statusMessage.textContent = game.message;
}

function renderTargets(playerIndex: number, group: GameState['groups'][number]) {
  const container = byId(`player-${playerIndex}-targets`);
  if (!group) {
    container.replaceChildren();
    return;
  }
  const ids = group === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  const active = new Set(physics.balls.filter((ball) => ball.active).map((ball) => ball.id));
  container.innerHTML = ids.map((id) => active.has(id)
    ? `<span class="target-ball ${group}" style="${ballSpriteStyle(id)}" title="${id} 号球"></span>`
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
  const nickname = currentNickname();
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
    if (message.active === false) {
      aim = { point: null, power: 0, enabled: false };
      setPower(0);
      setCueContact({ x: 0, y: 0 }, false);
    } else {
      const contact = message.contact as Partial<CueContact> | undefined;
      aim = { point: message.point as Vec2, power: Number(message.power), enabled: true };
      setPower(aim.power);
      setCueContact({ x: Number(contact?.x || 0), y: Number(contact?.y || 0) }, false);
    }
    return;
  }
  if (message.type === 'shot') {
    const shotId = String(message.shotId);
    const contact = message.contact as Partial<CueContact> | undefined;
    startShot(
      message.velocity as Vec2,
      { x: Number(contact?.x || 0), y: Number(contact?.y || 0) },
      true,
      shotId,
      Number(message.playerIndex),
      (message.snapshot as Snapshot | null) || null,
    );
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
    clearPocketFeedback(true);
    game = createGameState('online'); physics.setBalls(createRack()); bindPhysics(); resetShotControls(); elements.result.classList.add('hidden'); updateHud();
  }
}

interface RoomPayload { code: string; ready: boolean; protocolVersion: number; turnIndex: number; players: PlayerInfo[]; snapshot: Snapshot | null }

function roomInviteUrl(code = roomCode) {
  const url = new URL(location.href);
  url.searchParams.set('roomCode', code);
  return url.toString();
}

function syncRoomCodeToUrl(code: string) {
  const url = new URL(location.href);
  url.searchParams.set('roomCode', code);
  history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function setRoomShareStatus(message: string) {
  elements.roomShareStatus.textContent = message;
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('复制失败');
}

async function copyRoomInvite() {
  if (!roomCode) return;
  try {
    await copyText(roomInviteUrl());
    setRoomShareStatus('邀请链接已复制，发送给好友即可加入');
  } catch {
    setRoomShareStatus('复制失败，请手动复制地址栏链接');
  }
}

async function shareRoomInvite() {
  if (!roomCode) return;
  const url = roomInviteUrl();
  if (!navigator.share) {
    await copyRoomInvite();
    return;
  }
  try {
    await navigator.share({ title: '中八台球房间', text: `邀请你加入中八台球房间 ${roomCode}`, url });
    setRoomShareStatus('已打开系统分享');
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    setRoomShareStatus('无法打开系统分享，可使用“复制链接”发送邀请');
  }
}

function applyRoom(room: RoomPayload) {
  if (room.protocolVersion !== PROTOCOL_VERSION) {
    location.reload();
    return;
  }
  connectionLost = false;
  roomCode = room.code;
  players = room.players;
  (byId('room-code') as HTMLInputElement).value = room.code;
  syncRoomCodeToUrl(room.code);
  byId('room-code-display').textContent = room.code;
  setRoomShareStatus('');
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
  closeSocket(); mode = null; connectionLost = false; resetShotControls(); clearPocketFeedback(true);
  syncMusic();
  document.body.classList.remove('landscape-game');
  void leaveImmersiveMode();
  elements.waiting.classList.add('hidden'); elements.rules.classList.add('hidden'); elements.result.classList.add('hidden'); elements.lobby.classList.remove('hidden');
}

const nicknameInput = byId('nickname') as HTMLInputElement;
const roomCodeInput = byId('room-code') as HTMLInputElement;
let nicknameComposing = false;
nicknameInput.value = randomNickname();
const roomCodeFromUrl = new URLSearchParams(location.search).get('roomCode')?.trim().toUpperCase() || '';
if (/^[A-F0-9]{6}$/.test(roomCodeFromUrl)) {
  roomCodeInput.value = roomCodeFromUrl;
  elements.lobbyStatus.textContent = `已识别房间 ${roomCodeFromUrl}，输入昵称后点击加入`;
}
nicknameInput.addEventListener('compositionstart', () => { nicknameComposing = true; });
nicknameInput.addEventListener('compositionend', () => { nicknameComposing = false; nicknameInput.value = normalizeNickname(nicknameInput.value); });
nicknameInput.addEventListener('input', () => { if (!nicknameComposing) nicknameInput.value = normalizeNickname(nicknameInput.value); });
nicknameInput.addEventListener('blur', () => { if (!normalizeNickname(nicknameInput.value)) nicknameInput.value = randomNickname(); });
byId('random-nickname').addEventListener('click', () => { nicknameInput.value = randomNickname(); nicknameInput.focus(); nicknameInput.select(); });
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => button.addEventListener('click', () => {
  void enterImmersiveMode();
  beginGame(button.dataset.mode as GameMode);
}));
byId('create-room').addEventListener('click', () => { void enterImmersiveMode(); void connect('create'); });
byId('join-room').addEventListener('click', () => { void enterImmersiveMode(); void connect('join'); });
byId('rules-button').addEventListener('click', () => elements.rules.classList.remove('hidden'));
// The track is mastered quieter than the effects, including on mobile
// browsers that ignore HTMLMediaElement.volume.
const music = new Audio();
music.loop = true;
music.preload = 'none';
music.src = '/assets/sounds/after-hours.m4a';
const musicButton = byId('music-button');
let musicEnabled = poolAudio.isEnabled();
try {
  const saved = localStorage.getItem('zhongba-music');
  if (saved !== null) musicEnabled = saved === 'on';
} catch { /* Private browsing can disable storage. */ }

function syncMusic() {
  const label = musicEnabled ? '关闭背景音乐' : '开启背景音乐';
  musicButton.title = label;
  musicButton.setAttribute('aria-label', label);
  musicButton.setAttribute('aria-pressed', String(musicEnabled));
  if (!musicEnabled || !mode || document.hidden) {
    music.pause();
    return;
  }
  if (music.paused) void music.play().catch((error) => {
    if (error.name === 'AbortError' || !mode || document.hidden || !musicEnabled) return;
    // Online joins may finish after the initial gesture has expired.
    musicEnabled = false;
    syncMusic();
    if (error.name !== 'NotAllowedError') flashStatus('背景音乐未能播放，请稍后重试');
  });
}
musicButton.addEventListener('click', () => {
  musicEnabled = !musicEnabled;
  try { localStorage.setItem('zhongba-music', musicEnabled ? 'on' : 'off'); } catch { /* session only */ }
  syncMusic();
});
document.addEventListener('visibilitychange', syncMusic);
syncMusic();

const soundButton = byId('sound-button');
const updateSoundButton = (enabled: boolean) => {
  soundButton.classList.toggle('muted', !enabled);
  soundButton.setAttribute('aria-label', enabled ? '关闭击球音效' : '开启击球音效');
  soundButton.setAttribute('aria-pressed', String(enabled));
};
updateSoundButton(poolAudio.isEnabled());
byId('sound-button').addEventListener('click', () => {
  updateSoundButton(poolAudio.toggle());
});
byId('back-button').addEventListener('click', returnToLobby);
byId('cancel-wait').addEventListener('click', returnToLobby);
byId('result-exit').addEventListener('click', returnToLobby);
byId('play-again').addEventListener('click', resetGame);
byId('room-code-display').addEventListener('click', async () => {
  try {
    await copyText(roomCode);
    setRoomShareStatus('房间号已复制');
  } catch {
    setRoomShareStatus('复制失败，请手动选择房间号');
  }
});
byId('share-room').addEventListener('click', () => { void shareRoomInvite(); });
byId('copy-room-link').addEventListener('click', () => { void copyRoomInvite(); });
document.querySelectorAll<HTMLElement>('[data-close]').forEach((button) => button.addEventListener('click', () => byId(button.dataset.close || '').classList.add('hidden')));
document.addEventListener('contextmenu', (event) => {
  if (event.target instanceof HTMLInputElement) return;
  event.preventDefault();
});
document.addEventListener('dragstart', (event) => event.preventDefault());

if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fitCanvasToStage).observe(elements.tableStage);
window.addEventListener('resize', fitCanvasToStage);
portraitOrientation.addEventListener?.('change', fitCanvasToStage);

function frame(now: number) {
  physics.update((now - lastFrame) / 1000);
  lastFrame = now;
  updatePocketFeedback(now);
  context.setTransform(0, -canvas.height / TABLE.width, canvas.width / TABLE.height, 0, 0, canvas.height);
  drawTable(context, physics.balls, aim, pocketDrops, now);
  context.setTransform(1, 0, 0, 1, 0, 0);
  requestAnimationFrame(frame);
}
fitCanvasToStage();
updateHud();
requestAnimationFrame(frame);
