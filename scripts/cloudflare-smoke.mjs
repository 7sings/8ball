import WebSocket from 'ws';

const baseUrl = (process.argv[2] || 'http://127.0.0.1:8787').replace(/\/$/, '');
const wsBaseUrl = baseUrl.replace(/^http/, 'ws');
const protocolVersion = 11;

const roomResponse = await fetch(`${baseUrl}/api/rooms`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ protocolVersion }),
});
const roomPayload = await roomResponse.json();
if (!roomResponse.ok || !roomPayload.code) throw new Error(`Create room failed: ${JSON.stringify(roomPayload)}`);
const code = roomPayload.code;

const createClient = async (nickname) => {
  const socket = new WebSocket(`${wsBaseUrl}/ws/${code}?nickname=${encodeURIComponent(nickname)}&protocolVersion=${protocolVersion}`);
  const queue = [];
  const waiters = [];
  socket.on('message', (raw) => {
    const text = String(raw);
    if (text === 'pong') return;
    const message = JSON.parse(text);
    const waiterIndex = waiters.findIndex((waiter) => waiter.predicate(message));
    if (waiterIndex >= 0) {
      const [waiter] = waiters.splice(waiterIndex, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(message);
    } else queue.push(message);
  });
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  const next = (predicate, timeoutMs = 5000) => {
    const queuedIndex = queue.findIndex(predicate);
    if (queuedIndex >= 0) return Promise.resolve(queue.splice(queuedIndex, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate,
        resolve,
        timer: setTimeout(() => {
          const index = waiters.indexOf(waiter);
          if (index >= 0) waiters.splice(index, 1);
          reject(new Error(`Timed out waiting for ${nickname}`));
        }, timeoutMs),
      };
      waiters.push(waiter);
    });
  };
  return { socket, next };
};

const first = await createClient('Cloud A');
const firstJoined = await first.next((message) => message.type === 'joined');
const second = await createClient('Cloud B');
const secondJoined = await second.next((message) => message.type === 'joined');
await first.next((message) => message.type === 'room' && message.room.ready === true);

second.socket.send(JSON.stringify({
  type: 'shot',
  shotId: 'wrong-turn',
  timestamp: Date.now(),
  velocity: { x: 0, y: 300 },
  contact: { x: 0.25, y: -0.35 },
}));
const rejection = await second.next((message) => message.type === 'shot-rejected');

const legalShotId = `smoke-${Date.now()}`;
first.socket.send(JSON.stringify({
  type: 'shot',
  shotId: legalShotId,
  timestamp: Date.now(),
  velocity: { x: 0, y: 300 },
  contact: { x: 0.25, y: -0.35 },
}));
const [firstShot, secondShot] = await Promise.all([
  first.next((message) => message.type === 'shot' && message.shotId === legalShotId),
  second.next((message) => message.type === 'shot' && message.shotId === legalShotId),
]);

const snapshot = {
  balls: Array.from({ length: 16 }, (_, id) => ({
    id,
    x: 120 + (id % 4) * 80,
    y: 160 + Math.floor(id / 4) * 120,
    vx: 0,
    vy: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    active: true,
  })),
  game: {
    mode: 'online',
    turnIndex: 1,
    groups: [null, null],
    ballInHand: false,
    isBreak: false,
    winner: null,
    message: '烟测结算完成',
    foul: null,
  },
};
first.socket.send(JSON.stringify({ type: 'resolve', shotId: legalShotId, snapshot }));
await Promise.all([
  first.next((message) => message.type === 'snapshot' && message.snapshot.game.turnIndex === 1),
  second.next((message) => message.type === 'snapshot' && message.snapshot.game.turnIndex === 1),
]);

first.socket.close();
second.socket.close();
console.log(JSON.stringify({
  ok: true,
  code,
  ready: secondJoined.room.ready,
  playerIndexes: [firstJoined.playerIndex, secondJoined.playerIndex],
  wrongTurnRejected: rejection.message,
  shotBroadcastToBoth: firstShot.shotId === secondShot.shotId,
  cueContactSynced: firstShot.contact.x === 0.25 && secondShot.contact.y === -0.35,
}));
