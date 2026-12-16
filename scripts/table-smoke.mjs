import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, server: { middlewareMode: true, ws: false, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
after(() => server.close());
const { TABLE, CUSHION_JAWS, POCKETS, PHYSICS } = await server.ssrLoadModule('/src/game/constants.ts');
const { PoolPhysics, createRack } = await server.ssrLoadModule('/src/game/physics.ts');
const { traceShot, raycastTable } = await server.ssrLoadModule('/src/game/table-geometry.ts');

test('clear mouth between tangent jaws matches 85 / 88 mm per 57.15 mm ball', () => {
  for (const pocket of POCKETS) {
    const distance = jaw => Math.hypot(jaw.x - pocket.x, jaw.y - pocket.y);
    const [a, b] = [...CUSHION_JAWS].sort((a, b) => distance(a) - distance(b));
    const opening = Math.hypot(a.x - b.x, a.y - b.y) - 2 * TABLE.jawRadius;
    const mm = opening / (2 * TABLE.ballRadius) * 57.15;
    assert.ok(Math.abs(mm - (pocket.y === TABLE.centerY ? 88 : 85)) < 1e-6);
  }
});

function firstEvent(point, direction, speed) {
  const physics = new PoolPhysics([{ ...createRack()[0], ...point }]);
  let event;
  physics.onEvent(value => { event ??= value; });
  assert.ok(physics.shoot({ x: direction.x * speed, y: direction.y * speed }));
  for (let frame = 0; frame < 240 && !event; frame++) physics.update(1 / 120);
  return event;
}

test('six straight pots and six off-centre jaw hits agree with aim at two speeds', () => {
  for (const pocket of POCKETS) {
    const magnitude = pocket.y === TABLE.centerY ? 1 : Math.SQRT1_2;
    const dx = Math.sign(pocket.x - TABLE.centerX) * magnitude;
    const dy = Math.sign(pocket.y - TABLE.centerY) * magnitude;
    const direction = { x: dx, y: dy };
    for (const offset of [0, 16, -16]) {
      const point = { x: pocket.x - 152 * dx + offset * dy, y: pocket.y - 152 * dy - offset * dx };
      assert.equal(raycastTable(point, direction).pocket, offset ? null : pocket);
      for (const speed of [480, PHYSICS.maxShotSpeed]) {
        const event = firstEvent(point, direction, speed);
        assert.equal(event?.type, offset ? 'rail-collision' : 'pocket', JSON.stringify({ pocket, speed, offset }));
      }
    }
  }
});

test('a ball travelling parallel to the rail is not sucked into the side pocket', () => {
  const point = { x: TABLE.left + TABLE.ballRadius, y: TABLE.centerY - 110 };
  const direction = { x: 0, y: 1 };
  assert.equal(raycastTable(point, direction).pocket, null);
  assert.notEqual(firstEvent(point, direction, 360)?.type, 'pocket');
});

test('the second guide stops at a blocker and handles frozen contacts', () => {
  const balls = createRack().slice(0, 3);
  balls.forEach((ball, index) => Object.assign(ball, { x: 320, y: 240 + index * 80 }));
  const dir = { x: 0, y: 1 };
  const hit = traceShot(balls[1], dir, balls, [0, 1]);
  assert.equal(hit.ball, balls[2]);
  assert.equal(hit.distance, 50);
  balls[2].y = balls[1].y + TABLE.ballRadius * 2;
  assert.equal(traceShot(balls[1], dir, balls, [0, 1]).distance, 0);
  balls[2].active = false;
  assert.equal(traceShot(balls[1], dir, balls, [0, 1]).ball, null);
});

test('aiming into a frozen cushion stops immediately', () => {
  const point = { x: TABLE.left + TABLE.ballRadius, y: 310 };
  assert.equal(raycastTable(point, { x: -1, y: 0 }).distance, 0);
  assert.ok(raycastTable(point, { x: 1, y: 0 }).distance > 400);
});

function sampleBreak({ power = 0.85, spin = 0, angle = 0, fps = 120, balls = createRack(), seconds = 0.8 } = {}) {
  const physics = new PoolPhysics(balls);
  const cue = physics.balls.find(ball => ball.id === 0);
  const contactY = balls.find(ball => ball.id === 1).y - TABLE.ballRadius * 2;
  const speed = PHYSICS.maxShotSpeed * power * (1 - 0.075 * spin ** 2);
  assert.ok(physics.shoot({ x: Math.sin(angle) * speed, y: Math.cos(angle) * speed }, { x: 0, y: spin }));
  for (let frame = 0; frame < Math.round(fps * seconds); frame++) physics.update(1 / fps);
  assert.ok(cue.active);
  return { dx: cue.x - TABLE.centerX, retreat: contactY - cue.y, vy: cue.vy };
}

test('a firm square break rebounds straight, regardless of render rate or ball order', () => {
  const shot = sampleBreak();
  assert.ok(shot.retreat > 2 * TABLE.ballRadius && shot.vy < 0);
  assert.ok(Math.abs(shot.dx) < 0.01);
  assert.ok(sampleBreak({ power: 1 }).retreat > shot.retreat);
  for (const fps of [30, 60]) assert.deepEqual(sampleBreak({ fps }), shot);
  const reversed = sampleBreak({ balls: createRack().reverse() });
  assert.ok(Math.abs(reversed.dx) < 0.01 && Math.abs(reversed.retreat - shot.retreat) < 0.01);
});

test('draw extends the rebound, follow brakes it, and a single ball does not act like a rack', () => {
  const center = sampleBreak();
  const follow = sampleBreak({ spin: 0.24 });
  assert.ok(sampleBreak({ spin: -0.32 }).retreat > center.retreat);
  assert.ok(follow.retreat < center.retreat && follow.vy > 0);
  // Sample before the object ball can return from the end cushion.
  const single = sampleBreak({ balls: createRack().slice(0, 2), seconds: 0.35 });
  assert.ok(single.retreat <= 0 && single.vy >= 0);
});

test('equal cuts on opposite sides of the apex produce mirrored cue paths', () => {
  const left = sampleBreak({ angle: -0.012 });
  const right = sampleBreak({ angle: 0.012 });
  assert.ok(right.dx > TABLE.ballRadius);
  assert.ok(Math.abs(left.dx + right.dx) < 0.01);
  assert.ok(Math.abs(left.retreat - right.retreat) < 0.01);
});

test('a frozen cluster transfers momentum without creating energy, even on a step boundary', async () => {
  const { advanceBalls } = await server.ssrLoadModule('/src/game/contacts.ts');
  const balls = createRack();
  const speed = PHYSICS.maxShotSpeed;
  const cue = balls[0];
  cue.vy = speed;
  cue.y = balls[1].y - 2 * TABLE.ballRadius - speed * PHYSICS.fixedStep;
  let first;
  advanceBalls(balls, PHYSICS.fixedStep, (a, b) => { first ??= [a.id, b.id]; });
  assert.deepEqual(first, [0, 1]);
  assert.ok(cue.vy < 0);
  assert.ok(Math.abs(balls.reduce((sum, b) => sum + b.vy, 0) - speed) < 1e-6);
  assert.ok(Math.abs(balls.reduce((sum, b) => sum + b.vx, 0)) < 1e-6);
  const energy = balls.reduce((sum, b) => sum + b.vx ** 2 + b.vy ** 2 + 0.4 * (TABLE.ballRadius * b.wz) ** 2, 0);
  assert.ok(energy <= speed ** 2);
});
