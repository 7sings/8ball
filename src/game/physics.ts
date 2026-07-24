import { PHYSICS, POCKETS, TABLE } from './constants';
import type { Ball, ShotRecord, Vec2 } from './types';

export type PhysicsEvent =
  | { type: 'ball-collision'; intensity: number }
  | { type: 'rail-collision'; intensity: number }
  | { type: 'pocket'; intensity: number; ballId: number };

const cloneBalls = (balls: Ball[]) => balls.map((ball) => ({ ...ball }));

export const createRack = (): Ball[] => {
  const balls: Ball[] = [{ id: 0, x: TABLE.centerX, y: 270, vx: 0, vy: 0, active: true, rotation: 0 }];
  const rows = [[1], [9, 2], [3, 8, 10], [11, 4, 12, 5], [6, 13, 7, 14, 15]];
  const spacing = TABLE.ballRadius * 2 + 0.6;
  const startY = 690;
  rows.forEach((row, rowIndex) => {
    row.forEach((id, column) => {
      balls.push({
        id,
        x: TABLE.centerX + (column - rowIndex / 2) * spacing,
        y: startY + rowIndex * spacing * 0.87,
        vx: 0,
        vy: 0,
        active: true,
        rotation: 0,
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
  private settledCallback: ((shot: ShotRecord) => void) | null = null;
  private eventCallback: ((event: PhysicsEvent) => void) | null = null;

  constructor(balls = createRack()) {
    this.balls = cloneBalls(balls);
  }

  setBalls(balls: Ball[]) {
    this.balls = balls.map((ball) => ({ ...ball, rotation: ball.rotation ?? 0 }));
    this.accumulator = 0;
    this.stillFrames = 0;
    this.shot = null;
  }

  onSettled(callback: (shot: ShotRecord) => void) {
    this.settledCallback = callback;
  }

  onEvent(callback: (event: PhysicsEvent) => void) {
    this.eventCallback = callback;
  }

  isMoving() {
    return this.balls.some((ball) => ball.active && Math.hypot(ball.vx, ball.vy) >= PHYSICS.stopSpeed);
  }

  shoot(velocity: Vec2) {
    const cue = this.balls.find((ball) => ball.id === 0);
    if (!cue?.active || this.isMoving() || this.shot) return false;
    cue.vx = velocity.x;
    cue.vy = velocity.y;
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
    Object.assign(cue, { x: point.x, y: point.y, vx: 0, vy: 0, active: true });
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
    const candidates = new Array(20).fill(0).map((_, i) => ({ x: TABLE.centerX, y: 690 + i * 25 }));
    const point = candidates.find((candidate) => !this.balls.some((other) => other.active && other.id !== id && Math.hypot(other.x - candidate.x, other.y - candidate.y) < TABLE.ballRadius * 2.05));
    Object.assign(ball, { ...(point || { x: TABLE.centerX, y: 690 }), vx: 0, vy: 0, active: true });
  }

  private step(dt: number) {
    const active = this.balls.filter((ball) => ball.active);
    const maxSpeed = active.reduce((speed, ball) => Math.max(speed, Math.hypot(ball.vx, ball.vy)), 0);
    const subSteps = Math.min(PHYSICS.maxSubSteps, Math.max(1, Math.ceil(maxSpeed * dt / PHYSICS.maxTravelPerSubStep)));
    const subDt = dt / subSteps;

    for (let subStep = 0; subStep < subSteps; subStep++) {
      if (this.shot) {
        for (const ball of active) if (ball.active) this.applyPocketAttraction(ball, subDt);
      }
      for (const ball of active) {
        if (!ball.active) continue;
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;
        const direction = Math.abs(ball.vx) >= Math.abs(ball.vy) ? Math.sign(ball.vx) : Math.sign(ball.vy);
        ball.rotation += Math.hypot(ball.vx, ball.vy) * subDt / TABLE.ballRadius * (direction || 1);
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
    }

    for (const ball of active) {
      if (!ball.active) continue;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed <= PHYSICS.stopSpeed) {
        ball.vx = ball.vy = 0;
        continue;
      }
      const retainedSpeed = speed * Math.pow(PHYSICS.velocityRetentionPerSecond, dt);
      const nextSpeed = Math.max(0, retainedSpeed - PHYSICS.rollingResistance * dt);
      const scale = nextSpeed / speed;
      ball.vx *= scale;
      ball.vy *= scale;
    }
  }

  private handlePocketOrRail(ball: Ball) {
    const pocket = POCKETS.find((item) => Math.hypot(ball.x - item.x, ball.y - item.y) < PHYSICS.pocketCaptureRadius);
    if (pocket) {
      const pocketSpeed = Math.hypot(ball.vx, ball.vy);
      ball.active = false;
      ball.vx = ball.vy = 0;
      if (this.shot && !this.shot.pocketed.includes(ball.id)) this.shot.pocketed.push(ball.id);
      this.eventCallback?.({ type: 'pocket', intensity: this.normalizeImpact(pocketSpeed, 720, 0.3), ballId: ball.id });
      return;
    }

    const r = TABLE.ballRadius;
    const mouthHalfWidth = TABLE.pocketRadius + r;
    const inHorizontalMouth = POCKETS.some((pocketItem) =>
      (pocketItem.y === TABLE.top || pocketItem.y === TABLE.bottom) && Math.abs(ball.x - pocketItem.x) < mouthHalfWidth);
    const inVerticalMouth = POCKETS.some((pocketItem) =>
      Math.abs(pocketItem.x - TABLE.left) <= 4 || Math.abs(pocketItem.x - TABLE.right) <= 4
        ? Math.abs(ball.y - pocketItem.y) < mouthHalfWidth
        : false);
    let rail = false;
    let impactSpeed = 0;
    if (!inVerticalMouth && ball.x - r < TABLE.left) { impactSpeed = Math.max(impactSpeed, Math.abs(ball.vx)); ball.x = TABLE.left + r; ball.vx = Math.abs(ball.vx) * PHYSICS.railRestitution; ball.vy *= PHYSICS.railTangentRetention; rail = true; }
    if (!inVerticalMouth && ball.x + r > TABLE.right) { impactSpeed = Math.max(impactSpeed, Math.abs(ball.vx)); ball.x = TABLE.right - r; ball.vx = -Math.abs(ball.vx) * PHYSICS.railRestitution; ball.vy *= PHYSICS.railTangentRetention; rail = true; }
    if (!inHorizontalMouth && ball.y - r < TABLE.top) { impactSpeed = Math.max(impactSpeed, Math.abs(ball.vy)); ball.y = TABLE.top + r; ball.vy = Math.abs(ball.vy) * PHYSICS.railRestitution; ball.vx *= PHYSICS.railTangentRetention; rail = true; }
    if (!inHorizontalMouth && ball.y + r > TABLE.bottom) { impactSpeed = Math.max(impactSpeed, Math.abs(ball.vy)); ball.y = TABLE.bottom - r; ball.vy = -Math.abs(ball.vy) * PHYSICS.railRestitution; ball.vx *= PHYSICS.railTangentRetention; rail = true; }
    if (rail && this.shot?.firstHit !== null && !this.shot?.railHits.includes(ball.id)) this.shot?.railHits.push(ball.id);
    if (rail && impactSpeed > 18) this.eventCallback?.({ type: 'rail-collision', intensity: this.normalizeImpact(impactSpeed, 850, 0.06) });
  }

  private applyPocketAttraction(ball: Ball, dt: number) {
    let nearest: Vec2 = POCKETS[0];
    let distance = Number.POSITIVE_INFINITY;
    for (const pocket of POCKETS) {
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
