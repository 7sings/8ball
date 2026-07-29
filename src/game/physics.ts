import { CUSHION_JAWS, CUSHION_SEGMENTS, PHYSICS, POCKETS, TABLE } from './constants';
import { findCapturingPocket, isPocketApproach } from './table-geometry';
import type { Ball, CueContact, ShotRecord, Vec2 } from './types';

export type PhysicsEvent =
  | { type: 'ball-collision'; intensity: number }
  | { type: 'rail-collision'; intensity: number }
  | { type: 'pocket'; intensity: number; ballId: number; ball: Ball; pocket: Vec2 };

const cloneBalls = (balls: Ball[]) => balls.map((ball) => ({ ...ball }));

const orientBall = (ball: Ball, dt: number) => {
  const angularSpeed = Math.hypot(ball.wx, ball.wy, ball.wz);
  if (angularSpeed < 0.000001) return;
  const halfAngle = angularSpeed * dt * 0.5;
  const sinHalf = Math.sin(halfAngle);
  const axisX = ball.wx / angularSpeed;
  const axisY = ball.wy / angularSpeed;
  const axisZ = ball.wz / angularSpeed;
  const dx = axisX * sinHalf;
  const dy = axisY * sinHalf;
  const dz = axisZ * sinHalf;
  const dw = Math.cos(halfAngle);
  const qx = dw * ball.qx + dx * ball.qw + dy * ball.qz - dz * ball.qy;
  const qy = dw * ball.qy - dx * ball.qz + dy * ball.qw + dz * ball.qx;
  const qz = dw * ball.qz + dx * ball.qy - dy * ball.qx + dz * ball.qw;
  const qw = dw * ball.qw - dx * ball.qx - dy * ball.qy - dz * ball.qz;
  const length = Math.hypot(qx, qy, qz, qw) || 1;
  ball.qx = qx / length;
  ball.qy = qy / length;
  ball.qz = qz / length;
  ball.qw = qw / length;
};

export const createRack = (): Ball[] => {
  const balls: Ball[] = [{ id: 0, x: TABLE.centerX, y: 310, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, active: true, qx: 0, qy: 0, qz: 0, qw: 1 }];
  const rows = [[1], [9, 2], [3, 8, 10], [11, 4, 12, 5], [6, 13, 7, 14, 15]];
  const spacing = TABLE.ballRadius * 2 + 0.6;
  const startY = 810;
  rows.forEach((row, rowIndex) => {
    row.forEach((id, column) => {
      balls.push({
        id,
        x: TABLE.centerX + (column - rowIndex / 2) * spacing,
        y: startY + rowIndex * spacing * 0.87,
        vx: 0,
        vy: 0,
        wx: 0,
        wy: 0,
        wz: 0,
        active: true,
        qx: 0,
        qy: 0,
        qz: 0,
        qw: 1,
      });
    });
  });
  return balls;
};

export class PoolPhysics {
  balls: Ball[];
  private accumulator = 0;
  private stillFrames = 0;
  private shot: ShotRecord | null = null;
  private readonly pocketDrops = new Map<number, number>();
  private settledCallback: ((shot: ShotRecord) => void) | null = null;
  private eventCallback: ((event: PhysicsEvent) => void) | null = null;

  constructor(balls = createRack()) {
    this.balls = cloneBalls(balls);
  }

  setBalls(balls: Ball[]) {
    this.balls = balls.map((ball) => {
      const qx = Number.isFinite(ball.qx) ? ball.qx : 0;
      const qy = Number.isFinite(ball.qy) ? ball.qy : 0;
      const qz = Number.isFinite(ball.qz) ? ball.qz : 0;
      const qw = Number.isFinite(ball.qw) ? ball.qw : 1;
      const wx = Number.isFinite(ball.wx) ? ball.wx : 0;
      const wy = Number.isFinite(ball.wy) ? ball.wy : 0;
      const wz = Number.isFinite(ball.wz) ? ball.wz : 0;
      const length = Math.hypot(qx, qy, qz, qw) || 1;
      return { ...ball, wx, wy, wz, qx: qx / length, qy: qy / length, qz: qz / length, qw: qw / length };
    });
    this.accumulator = 0;
    this.stillFrames = 0;
    this.shot = null;
    this.pocketDrops.clear();
  }

  onSettled(callback: (shot: ShotRecord) => void) {
    this.settledCallback = callback;
  }

  onEvent(callback: (event: PhysicsEvent) => void) {
    this.eventCallback = callback;
  }

  isMoving() {
    return this.pocketDrops.size > 0 || this.balls.some((ball) => ball.active && (
      Math.hypot(ball.vx, ball.vy) >= PHYSICS.stopSpeed
      || Math.hypot(ball.wx, ball.wy) * TABLE.ballRadius >= PHYSICS.stopSpeed
      || Math.abs(ball.wz) >= PHYSICS.angularStopSpeed
    ));
  }

  shoot(velocity: Vec2, contact: CueContact = { x: 0, y: 0 }) {
    const cue = this.balls.find((ball) => ball.id === 0);
    if (!cue?.active || this.isMoving() || this.shot) return false;
    const speed = Math.hypot(velocity.x, velocity.y);
    if (speed < 0.001) return false;
    const contactLength = Math.hypot(contact.x, contact.y);
    const contactScale = contactLength > PHYSICS.maxCueOffset ? PHYSICS.maxCueOffset / contactLength : 1;
    const contactX = contact.x * contactScale;
    const contactY = contact.y * contactScale;
    const directionX = velocity.x / speed;
    const directionY = velocity.y / speed;
    const tangentX = -directionY;
    const tangentY = directionX;
    const rollingRate = speed / TABLE.ballRadius;
    cue.vx = velocity.x;
    cue.vy = velocity.y;
    cue.wx = tangentX * contactY * rollingRate * PHYSICS.followSpinScale;
    cue.wy = tangentY * contactY * rollingRate * PHYSICS.followSpinScale;
    cue.wz = -contactX * rollingRate * PHYSICS.sideSpinScale;
    this.shot = { firstHit: null, pocketed: [], railHits: [] };
    this.stillFrames = 0;
    return true;
  }

  update(frameSeconds: number) {
    this.accumulator += Math.min(frameSeconds, PHYSICS.maxFrame);
    while (this.accumulator >= PHYSICS.fixedStep) {
      this.step(PHYSICS.fixedStep);
      this.accumulator -= PHYSICS.fixedStep;
    }
    if (!this.shot) return;
    if (this.isMoving()) this.stillFrames = 0;
    else if (++this.stillFrames >= PHYSICS.settleFrames) {
      const completed = this.shot;
      this.shot = null;
      this.stillFrames = 0;
      this.settledCallback?.(completed);
    }
  }

  placeCue(point: Vec2) {
    const cue = this.balls.find((ball) => ball.id === 0);
    if (!cue || !this.canPlaceCue(point)) return false;
    Object.assign(cue, { x: point.x, y: point.y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, active: true });
    this.pocketDrops.delete(cue.id);
    return true;
  }

  canPlaceCue(point: Vec2) {
    const r = TABLE.ballRadius;
    if (point.x < TABLE.left + r || point.x > TABLE.right - r || point.y < TABLE.top + r || point.y > TABLE.bottom - r) return false;
    return !this.balls.some((ball) => ball.active && ball.id !== 0 && Math.hypot(ball.x - point.x, ball.y - point.y) < r * 2.05);
  }

  respotBall(id: number) {
    const ball = this.balls.find((item) => item.id === id);
    if (!ball) return;
    const candidates = new Array(20).fill(0).map((_, i) => ({
      x: TABLE.centerX,
      y: 810 + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 25,
    }));
    const point = candidates.find((candidate) => !this.balls.some((other) => other.active && other.id !== id && Math.hypot(other.x - candidate.x, other.y - candidate.y) < TABLE.ballRadius * 2.05));
    Object.assign(ball, { ...(point || { x: TABLE.centerX, y: 810 }), vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, active: true });
    this.pocketDrops.delete(id);
  }

  private step(dt: number) {
    this.advancePocketDrops(dt);
    const active = this.balls.filter((ball) => ball.active);
    const maxSpeed = active.reduce((speed, ball) => Math.max(speed, Math.hypot(ball.vx, ball.vy)), 0);
    const subSteps = Math.min(PHYSICS.maxSubSteps, Math.max(1, Math.ceil(maxSpeed * dt / PHYSICS.maxTravelPerSubStep)));
    const subDt = dt / subSteps;

    for (let subStep = 0; subStep < subSteps; subStep++) {
      const previousPositions = new Map<number, Vec2>();
      for (const ball of active) if (ball.active) previousPositions.set(ball.id, { x: ball.x, y: ball.y });
      if (this.shot) {
        for (const ball of active) if (ball.active) this.applyPocketAttraction(ball, subDt);
      }
      for (const ball of active) {
        if (!ball.active) continue;
        const travelX = ball.vx * subDt;
        const travelY = ball.vy * subDt;
        ball.x += travelX;
        ball.y += travelY;
        orientBall(ball, subDt);
      }

      for (const ball of active) if (ball.active) this.handlePocketOrRail(ball);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < active.length; i++) {
          if (!active[i].active) continue;
          for (let j = i + 1; j < active.length; j++) {
            if (active[j].active) this.handleBallCollision(active[i], active[j]);
          }
        }
      }
      for (const ball of active) if (ball.active) this.handlePocketOrRail(ball);
      for (const ball of active) {
        if (!ball.active) continue;
        const previous = previousPositions.get(ball.id);
        if (previous) this.recoverEscapedBall(ball, previous);
      }
      for (const ball of active) if (ball.active) this.applyTableFriction(ball, subDt);
    }
  }

  private applyTableFriction(ball: Ball, dt: number) {
    const radius = TABLE.ballRadius;
    const slipX = ball.vx - radius * ball.wy;
    const slipY = ball.vy + radius * ball.wx;
    const slipSpeed = Math.hypot(slipX, slipY);

    if (slipSpeed > PHYSICS.slipThreshold) {
      const deceleration = Math.min(PHYSICS.slidingFriction, slipSpeed / (3.5 * dt));
      const accelerationX = -slipX / slipSpeed * deceleration;
      const accelerationY = -slipY / slipSpeed * deceleration;
      ball.vx += accelerationX * dt;
      ball.vy += accelerationY * dt;
      ball.wx += 2.5 * accelerationY / radius * dt;
      ball.wy -= 2.5 * accelerationX / radius * dt;
    } else {
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 0) {
        const nextSpeed = Math.max(0, speed - PHYSICS.rollingResistance * dt);
        const scale = nextSpeed / speed;
        ball.vx *= scale;
        ball.vy *= scale;
        ball.wx = -ball.vy / radius;
        ball.wy = ball.vx / radius;
      } else {
        ball.wx = 0;
        ball.wy = 0;
      }
    }

    ball.wz *= Math.pow(PHYSICS.spinDecayPerSecond, dt);
    if (Math.hypot(ball.vx, ball.vy) < PHYSICS.stopSpeed && Math.hypot(ball.wx, ball.wy) * radius < PHYSICS.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
      ball.wx = 0;
      ball.wy = 0;
    }
    if (Math.abs(ball.wz) < PHYSICS.angularStopSpeed) ball.wz = 0;
  }

  private handlePocketOrRail(ball: Ball) {
    const pocket = findCapturingPocket(ball);
    if (pocket) {
      const pocketSpeed = Math.hypot(ball.vx, ball.vy);
      const capturedBall = { ...ball };
      ball.active = false;
      ball.vx = ball.vy = 0;
      ball.wx = ball.wy = ball.wz = 0;
      this.pocketDrops.set(ball.id, PHYSICS.pocketDropDuration);
      if (this.shot && !this.shot.pocketed.includes(ball.id)) this.shot.pocketed.push(ball.id);
      this.eventCallback?.({
        type: 'pocket',
        intensity: this.normalizeImpact(pocketSpeed, 720, 0.3),
        ballId: ball.id,
        ball: capturedBall,
        pocket: { x: pocket.x, y: pocket.y },
      });
      return;
    }

    let rail = false;
    let impactSpeed = 0;

    for (const segment of CUSHION_SEGMENTS) {
      const segmentX = segment.x2 - segment.x1;
      const segmentY = segment.y2 - segment.y1;
      const lengthSquared = segmentX * segmentX + segmentY * segmentY;
      const projection = ((ball.x - segment.x1) * segmentX + (ball.y - segment.y1) * segmentY) / lengthSquared;
      if (projection < 0 || projection > 1) continue;
      const signedDistance = (ball.x - segment.x1) * segment.normalX + (ball.y - segment.y1) * segment.normalY;
      if (signedDistance >= TABLE.ballRadius) continue;
      const correction = TABLE.ballRadius - signedDistance;
      ball.x += segment.normalX * correction;
      ball.y += segment.normalY * correction;
      impactSpeed = Math.max(impactSpeed, this.bounceRail(ball, segment.normalX, segment.normalY));
      rail = true;
    }

    const jawCollisionRadius = TABLE.ballRadius + TABLE.jawRadius;
    for (const jaw of CUSHION_JAWS) {
      const dx = ball.x - jaw.x;
      const dy = ball.y - jaw.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= jawCollisionRadius) continue;
      const fallbackX = TABLE.centerX - jaw.x;
      const fallbackY = TABLE.centerY - jaw.y;
      const fallbackLength = Math.hypot(fallbackX, fallbackY) || 1;
      const normalX = distance > 0.0001 ? dx / distance : fallbackX / fallbackLength;
      const normalY = distance > 0.0001 ? dy / distance : fallbackY / fallbackLength;
      ball.x = jaw.x + normalX * jawCollisionRadius;
      ball.y = jaw.y + normalY * jawCollisionRadius;
      impactSpeed = Math.max(impactSpeed, this.bounceRail(ball, normalX, normalY));
      rail = true;
    }

    if (rail && this.shot?.firstHit !== null && !this.shot?.railHits.includes(ball.id)) this.shot?.railHits.push(ball.id);
    if (rail && impactSpeed > 18) this.eventCallback?.({ type: 'rail-collision', intensity: this.normalizeImpact(impactSpeed, 850, 0.06) });
  }

  private recoverEscapedBall(ball: Ball, previous: Vec2) {
    const margin = TABLE.ballRadius;
    const escaped = ball.x < TABLE.left - margin || ball.x > TABLE.right + margin
      || ball.y < TABLE.top - margin || ball.y > TABLE.bottom + margin;
    if (!escaped) return;
    const attempted = { x: ball.x, y: ball.y };
    ball.x = previous.x;
    ball.y = previous.y;
    if (attempted.x < TABLE.left - margin) this.bounceRail(ball, 1, 0);
    else if (attempted.x > TABLE.right + margin) this.bounceRail(ball, -1, 0);
    if (attempted.y < TABLE.top - margin) this.bounceRail(ball, 0, 1);
    else if (attempted.y > TABLE.bottom + margin) this.bounceRail(ball, 0, -1);
  }

  private bounceRail(ball: Ball, normalX: number, normalY: number) {
    const normalVelocity = ball.vx * normalX + ball.vy * normalY;
    if (normalVelocity >= 0) return 0;
    const impactSpeed = -normalVelocity;
    const normalImpulse = -(1 + PHYSICS.railRestitution) * normalVelocity;
    ball.vx += normalImpulse * normalX;
    ball.vy += normalImpulse * normalY;

    const tangentX = -normalY;
    const tangentY = normalX;
    const contactSlip = ball.vx * tangentX + ball.vy * tangentY - TABLE.ballRadius * ball.wz;
    const maximumFrictionImpulse = PHYSICS.railFriction * normalImpulse;
    const frictionImpulse = Math.max(-maximumFrictionImpulse, Math.min(maximumFrictionImpulse, -contactSlip / 3.5));
    ball.vx += frictionImpulse * tangentX;
    ball.vy += frictionImpulse * tangentY;
    ball.wz -= 2.5 * frictionImpulse / TABLE.ballRadius;
    return impactSpeed;
  }

  private applyPocketAttraction(ball: Ball, dt: number) {
    let nearest: Vec2 = POCKETS[0];
    let distance = Number.POSITIVE_INFINITY;
    for (const pocket of POCKETS) {
      if (!isPocketApproach(ball, pocket)) continue;
      const nextDistance = Math.hypot(ball.x - pocket.x, ball.y - pocket.y);
      if (nextDistance < distance) { distance = nextDistance; nearest = pocket; }
    }
    const attractionRadius = PHYSICS.pocketAttractionRadius;
    if (distance >= attractionRadius || distance < 0.001) return;
    const closeness = 1 - distance / attractionRadius;
    const speed = Math.hypot(ball.vx, ball.vy);
    const speedFactor = Math.max(0.28, 1 - speed / 1200);
    const acceleration = (280 + PHYSICS.pocketAttractionStrength * closeness * closeness) * speedFactor;
    ball.vx += (nearest.x - ball.x) / distance * acceleration * dt;
    ball.vy += (nearest.y - ball.y) / distance * acceleration * dt;
    const damping = Math.pow(PHYSICS.pocketFunnelDragPerSecond, closeness * closeness * dt);
    ball.vx *= damping;
    ball.vy *= damping;
  }

  private advancePocketDrops(dt: number) {
    for (const [ballId, remaining] of this.pocketDrops) {
      const next = remaining - dt;
      if (next <= 0) this.pocketDrops.delete(ballId);
      else this.pocketDrops.set(ballId, next);
    }
  }

  private handleBallCollision(a: Ball, b: Ball) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minDistance = TABLE.ballRadius * 2;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared >= minDistance * minDistance) return;
    const distance = Math.sqrt(distanceSquared);
    const nx = distance > 0.0001 ? dx / distance : (a.id < b.id ? 1 : -1);
    const ny = distance > 0.0001 ? dy / distance : 0;
    const overlap = minDistance - distance;
    const correction = Math.max(0, overlap - 0.01) * 0.51;
    a.x -= nx * correction;
    a.y -= ny * correction;
    b.x += nx * correction;
    b.y += ny * correction;

    const closingSpeed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closingSpeed > 0) {
      const impulse = closingSpeed * (1 + PHYSICS.ballRestitution) * 0.5;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;

      const tangentX = -ny;
      const tangentY = nx;
      const tangentialContactSpeed = (a.vx - b.vx) * tangentX + (a.vy - b.vy) * tangentY
        + TABLE.ballRadius * (a.wz + b.wz);
      const maximumFrictionImpulse = PHYSICS.ballFriction * impulse;
      const frictionImpulse = Math.max(-maximumFrictionImpulse, Math.min(maximumFrictionImpulse, -tangentialContactSpeed / 7));
      a.vx += frictionImpulse * tangentX;
      a.vy += frictionImpulse * tangentY;
      b.vx -= frictionImpulse * tangentX;
      b.vy -= frictionImpulse * tangentY;
      const angularImpulse = 2.5 * frictionImpulse / TABLE.ballRadius;
      a.wz += angularImpulse;
      b.wz += angularImpulse;
      if (closingSpeed > 12) this.eventCallback?.({ type: 'ball-collision', intensity: this.normalizeImpact(closingSpeed, 900, 0.05) });
    }
    if (this.shot?.firstHit === null) {
      if (a.id === 0 && b.id !== 0) this.shot.firstHit = b.id;
      if (b.id === 0 && a.id !== 0) this.shot.firstHit = a.id;
    }
  }

  private normalizeImpact(value: number, expectedMax: number, minimum: number) {
    return Math.min(1, Math.max(minimum, value / expectedMax));
  }
}
