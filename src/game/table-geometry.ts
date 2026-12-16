import { CUSHION_JAWS, CUSHION_SEGMENTS, PHYSICS, POCKETS, TABLE } from './constants';
import type { Ball, Vec2 } from './types';

export const isPocketApproach = (point: Vec2, pocket: Vec2) => {
  const toTableX = TABLE.centerX - pocket.x;
  const toTableY = TABLE.centerY - pocket.y;
  return (point.x - pocket.x) * toTableX + (point.y - pocket.y) * toTableY > 0;
};

const captureRadius = (pocket: Vec2) =>
  pocket.y === TABLE.centerY ? PHYSICS.sideCaptureRadius : PHYSICS.cornerCaptureRadius;

export const findCapturingPocket = (point: Vec2) => POCKETS.find((pocket) =>
  isPocketApproach(point, pocket)
  && Math.hypot(point.x - pocket.x, point.y - pocket.y) < captureRadius(pocket));

const rayCircleDistance = (origin: Vec2, direction: Vec2, center: Vec2, radius: number) => {
  const offsetX = origin.x - center.x;
  const offsetY = origin.y - center.y;
  const halfB = offsetX * direction.x + offsetY * direction.y;
  const c = offsetX * offsetX + offsetY * offsetY - radius * radius;
  if (c <= .001 && halfB < 0) return 0;
  const discriminant = halfB * halfB - c;
  if (discriminant < 0) return Number.POSITIVE_INFINITY;
  const root = Math.sqrt(discriminant);
  const first = -halfB - root;
  if (first > 0.001) return first;
  const second = -halfB + root;
  return second > 0.001 ? second : Number.POSITIVE_INFINITY;
};

export const raycastTable = (origin: Vec2, direction: Vec2) => {
  let distance = Number.POSITIVE_INFINITY;
  let pocket: Vec2 | null = null;

  for (const target of POCKETS) {
    const next = rayCircleDistance(origin, direction, target, captureRadius(target));
    if (next >= distance) continue;
    const point = { x: origin.x + direction.x * (next + 0.01), y: origin.y + direction.y * (next + 0.01) };
    if (isPocketApproach(point, target)) {
      distance = next;
      pocket = target;
    }
  }

  for (const segment of CUSHION_SEGMENTS) {
    const denominator = direction.x * segment.normalX + direction.y * segment.normalY;
    if (denominator >= -0.000001) continue;
    const targetX = segment.x1 + segment.normalX * TABLE.ballRadius;
    const targetY = segment.y1 + segment.normalY * TABLE.ballRadius;
    const next = ((targetX - origin.x) * segment.normalX + (targetY - origin.y) * segment.normalY) / denominator;
    if (next < -.001 || next >= distance) continue;
    const hitX = origin.x + direction.x * next;
    const hitY = origin.y + direction.y * next;
    const segmentX = segment.x2 - segment.x1;
    const segmentY = segment.y2 - segment.y1;
    const lengthSquared = segmentX * segmentX + segmentY * segmentY;
    const projection = ((hitX - segment.x1) * segmentX + (hitY - segment.y1) * segmentY) / lengthSquared;
    if (projection >= 0 && projection <= 1) {
      distance = next;
      pocket = null;
    }
  }

  const jawCollisionRadius = TABLE.ballRadius + TABLE.jawRadius;
  for (const jaw of CUSHION_JAWS) {
    const next = rayCircleDistance(origin, direction, jaw, jawCollisionRadius);
    if (next < distance) {
      distance = next;
      pocket = null;
    }
  }

  return { distance: Math.max(0, distance), pocket };
};

// Both guides end at first contact. A touching ball in front is an
// immediate collision, not a reason to draw straight through the rack.
export function traceShot(origin: Vec2, direction: Vec2, balls: readonly Ball[], skip: number[]) {
  const table = raycastTable(origin, direction);
  let distance = table.distance;
  let ball: Ball | null = null;
  const diameter = TABLE.ballRadius * 2;
  for (const other of balls) {
    if (!other.active || skip.includes(other.id)) continue;
    const x = other.x - origin.x, y = other.y - origin.y;
    const forward = x * direction.x + y * direction.y;
    if (forward <= 0) continue;
    const cross = x * direction.y - y * direction.x;
    if (Math.abs(cross) > diameter) continue;
    const entry = Math.max(0, forward - Math.sqrt(diameter * diameter - cross * cross));
    if (entry >= distance) continue;
    distance = entry;
    ball = other;
  }
  return { distance, ball, pocket: ball ? null : table.pocket };
}
