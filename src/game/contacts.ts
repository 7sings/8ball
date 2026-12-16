import { PHYSICS, TABLE } from './constants';
import type { Ball } from './types';

const diameter = TABLE.ballRadius * 2;
const tolerance = 1e-7;

interface Contact {
  a: Ball;
  b: Ball;
  nx: number;
  ny: number;
  speed: number;
  normal: number;
  friction: number;
}

// Time of impact of two spheres during the current straight segment.
// Evaluate the normal at contact, before a fast, thin cut can overlap.
function firstImpact(balls: Ball[], limit: number) {
  let first = Infinity;
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (!a.active) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (!b.active) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const vx = a.vx - b.vx, vy = a.vy - b.vy;
      const approach = dx * vx + dy * vy;
      if (approach <= tolerance * diameter) continue;
      const gap = dx * dx + dy * dy - diameter * diameter;
      if (gap <= tolerance) return 0;
      if (gap > 2 * approach * Math.min(first, limit)) continue;
      const discriminant = approach * approach - gap * (vx * vx + vy * vy);
      if (discriminant <= (tolerance * diameter) ** 2) continue;
      first = Math.min(first, gap / (approach + Math.sqrt(discriminant)));
    }
  }
  return first;
}

// Save the incoming speeds of *all* closing contacts before changing any
// velocity. This lets both shoulders of a tight rack load the apex together.
function closingContacts(balls: Ball[]) {
  const contacts: Contact[] = [];
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (!a.active) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (!b.active) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (dx * dx + dy * dy > diameter * diameter + tolerance) continue;
      const distance = Math.hypot(dx, dy);
      const nx = distance ? dx / distance : 1, ny = distance ? dy / distance : 0;
      const speed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (speed > tolerance) contacts.push({ a, b, nx, ny, speed, normal: 0, friction: 0 });
    }
  }
  return contacts;
}

// Unit masses, I = 2/5 m r². Solve the coupled restitution and tangential
// constraints using accumulated impulses. A single pair needs just one pass.
function resolve(contacts: Contact[]) {
  const r = TABLE.ballRadius;
  for (let pass = 0; pass < 20; pass++) {
    let change = 0;
    for (const c of contacts) {
      const { a, b, nx, ny } = c;
      const relative = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      const normal = Math.max(0, c.normal + (relative + c.speed * PHYSICS.ballRestitution) / 2);
      const slip = (a.vy - b.vy) * nx - (a.vx - b.vx) * ny + r * (a.wz + b.wz);
      const bound = normal * PHYSICS.ballFriction;
      const friction = Math.max(-bound, Math.min(bound, c.friction - slip / 7));
      const dn = normal - c.normal, df = friction - c.friction;
      const x = nx * dn + ny * df, y = ny * dn - nx * df;
      a.vx -= x;
      a.vy -= y;
      b.vx += x;
      b.vy += y;
      a.wz += 2.5 * df / r;
      b.wz += 2.5 * df / r;
      c.normal = normal;
      c.friction = friction;
      change = Math.max(change, Math.abs(dn), Math.abs(df));
    }
    if (contacts.length === 1 || change < tolerance) break;
  }
}

function advance(balls: Ball[], time: number) {
  for (const ball of balls) {
    if (!ball.active) continue;
    ball.x += ball.vx * time;
    ball.y += ball.vy * time;
  }
}

// Rail projections and imported positions can leave overlapping balls.
// Separate them without adding any speed or counting a new hit.
function separateOverlaps(balls: Ball[]) {
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (!a.active) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (!b.active) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (dx * dx + dy * dy >= diameter * diameter - tolerance) continue;
      const distance = Math.hypot(dx, dy);
      const half = (diameter - distance) / 2;
      const x = half * (distance ? dx / distance : a.id < b.id ? 1 : -1);
      const y = distance ? half * dy / distance : 0;
      a.x -= x;
      a.y -= y;
      b.x += x;
      b.y += y;
    }
  }
}

export function advanceBalls(balls: Ball[], dt: number, onHit: (a: Ball, b: Ball, speed: number) => void) {
  separateOverlaps(balls);
  let remaining = dt;
  // Each wave can start another at the very same instant (Newton's cradle).
  // Bound work in case of a jam against a rail or a malformed snapshot.
  for (let wave = 0; wave < 32; wave++) {
    const time = firstImpact(balls, remaining);
    if (time > remaining) break;
    advance(balls, time);
    remaining -= time;
    const contacts = closingContacts(balls);
    if (!contacts.length) break;
    resolve(contacts);
    for (const c of contacts) if (c.normal > 0) onHit(c.a, c.b, c.speed);
  }
  advance(balls, remaining);
}
