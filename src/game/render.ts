import { BALL_COLORS, TABLE } from './constants';
import { ballAtlas, BALL_SPRITE_FRAMES } from './ball-assets';
import { drawBallSurface } from './ball-surface';
import { drawCue } from './cue-assets';
import { tableBed, tableSurround } from './table-assets';
import { traceShot } from './table-geometry';
import type { Ball, Vec2 } from './types';

export interface AimState {
  point: Vec2 | null;
  power: number;
  enabled: boolean;
}

export interface PocketDropEffect {
  ball: Ball;
  pocket: Vec2;
  startedAt: number;
  duration: number;
}

export const drawTable = (
  ctx: CanvasRenderingContext2D,
  balls: Ball[],
  aim: AimState,
  pocketDrops: PocketDropEffect[] = [],
  now = performance.now(),
) => {
  ctx.clearRect(0, 0, TABLE.width, TABLE.height);
  ctx.drawImage(tableBed, 0, 0, TABLE.width, TABLE.height);

  balls.filter((ball) => ball.active).sort((a, b) => a.id === 0 ? 1 : b.id === 0 ? -1 : 0).forEach((ball) => drawBall(ctx, ball));
  drawPocketDrops(ctx, pocketDrops, now);

  ctx.drawImage(tableSurround, 0, 0, TABLE.width, TABLE.height);
  drawPocketForeground(ctx, pocketDrops, now);
  if (aim.enabled && aim.point) drawAim(ctx, balls, aim);
};

const drawAim = (ctx: CanvasRenderingContext2D, balls: Ball[], aim: AimState) => {
  const cue = balls.find((ball) => ball.id === 0 && ball.active);
  if (!cue || !aim.point) return;
  const angle = Math.atan2(aim.point.y - cue.y, aim.point.x - cue.x);
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  const r = TABLE.ballRadius;
  const hit = traceShot(cue, direction, balls, [cue.id]);
  if (!Number.isFinite(hit.distance)) return;
  const ghost = { x: cue.x + direction.x * hit.distance, y: cue.y + direction.y * hit.distance };
  const ivory = '#fff9e6';
  const gold = '#ffda87';

  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = '#001f18aa';
  ctx.shadowBlur = 2;
  const line = (from: Vec2, to: Vec2, color: string, opacity: number) => {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const dot = (point: Vec2, radius: number, color: string) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  if (hit.distance > r * 2 + 7) {
    line({ x: cue.x + direction.x * (r + 4), y: cue.y + direction.y * (r + 4) },
      { x: ghost.x - direction.x * r, y: ghost.y - direction.y * r }, ivory, .69);
  }
  // At very close range suppress overlapping circles, keeping the point of contact.
  if (hit.distance >= 2 * r) {
    dot(ghost, r, '#f1fff415');
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = '#f5fff6b8';
    ctx.stroke();
    dot(ghost, 1.6, ivory);
  }

  if (hit.ball) {
    const target = hit.ball;
    const normal = Math.atan2(target.y - ghost.y, target.x - ghost.x);
    const axis = { x: Math.cos(normal), y: Math.sin(normal) };
    const path = traceShot(target, axis, balls, [cue.id, target.id]);
    const contact = { x: target.x - axis.x * r, y: target.y - axis.y * r };
    dot(contact, 2.5, gold);
    if (Number.isFinite(path.distance)) {
      // Continue to the surface of a blocking ball or cushion, never through it.
      const end = path.distance + (path.pocket ? 0 : r);
      if (end > r + 6) {
        const stop = { x: target.x + axis.x * end, y: target.y + axis.y * end };
        line({ x: target.x + axis.x * (r + 2), y: target.y + axis.y * (r + 2) }, stop, gold, .92);
        dot(stop, 2.4, gold);
      }
    }
  }
  ctx.restore();

  // Preserve the power curve but compress the visual backswing at a rail.
  const rearX = direction.x > 0 ? cue.x : TABLE.width - cue.x;
  const rearY = direction.y > 0 ? cue.y : TABLE.height - cue.y;
  const room = Math.min(rearX / Math.abs(direction.x), rearY / Math.abs(direction.y));
  const pull = r + 5 + aim.power * Math.min(67, Math.max(0, room - r - 40));
  drawCue(ctx, cue.x - direction.x * pull, cue.y - direction.y * pull, angle, balls);
};

const drawBall = (
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  options: { scale?: number; alpha?: number; tint?: number } = {},
) => {
  const scale = options.scale ?? 1;
  const alpha = options.alpha ?? 1;
  const tint = options.tint ?? 0;
  const r = TABLE.ballRadius * scale;
  const frame = BALL_SPRITE_FRAMES[ball.id];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = 'rgba(0,0,0,.48)'; ctx.shadowBlur = 8 * scale; ctx.shadowOffsetY = 4 * scale;
  ctx.beginPath(); ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
  ctx.fillStyle = BALL_COLORS[ball.id]; ctx.fill();
  ctx.shadowColor = 'transparent';
  const surfaceDrawn = drawBallSurface(ctx, ball, r);
  if (!surfaceDrawn && frame && ballAtlas.complete && ballAtlas.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(ballAtlas, frame.x, frame.y, frame.size, frame.size, ball.x - r, ball.y - r, r * 2, r * 2);
    ctx.restore();
  }
  if (tint > 0) {
    ctx.beginPath(); ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.82, tint)})`;
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = .8; ctx.stroke();
  ctx.restore();
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const drawPocketDrops = (ctx: CanvasRenderingContext2D, effects: PocketDropEffect[], now: number) => {
  for (const effect of effects) {
    const progress = clamp01((now - effect.startedAt) / effect.duration);
    const eased = progress * progress;
    const ball = {
      ...effect.ball,
      x: effect.ball.x + (effect.pocket.x - effect.ball.x) * eased,
      y: effect.ball.y + (effect.pocket.y - effect.ball.y) * eased,
    };
    drawPocketParticles(ctx, effect, progress);
    drawBall(ctx, ball, {
      scale: 1 - eased * 0.8,
      alpha: 1 - Math.pow(progress, 1.7),
      tint: eased * 0.72,
    });
  }
};

const drawPocketParticles = (ctx: CanvasRenderingContext2D, effect: PocketDropEffect, progress: number) => {
  if (progress >= 0.82) return;
  const burst = Math.sin(clamp01(progress / 0.62) * Math.PI);
  ctx.save();
  for (let index = 0; index < 7; index += 1) {
    const angle = effect.ball.id * 0.91 + index * 2.399;
    const distance = (8 + index * 2.7) * progress;
    const x = effect.pocket.x + Math.cos(angle) * distance;
    const y = effect.pocket.y + Math.sin(angle) * distance;
    const radius = 0.9 + (index % 3) * 0.45;
    ctx.globalAlpha = burst * (0.7 - index * 0.055);
    ctx.fillStyle = index % 2 ? '#f6d58d' : '#fff4c7';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

const drawPocketForeground = (ctx: CanvasRenderingContext2D, effects: PocketDropEffect[], now: number) => {
  for (const effect of effects) {
    const progress = clamp01((now - effect.startedAt) / effect.duration);
    if (progress > 0.48) continue;
    const pulse = Math.sin(progress / 0.48 * Math.PI * 2) * (1 - progress / 0.48);
    ctx.save();
    ctx.globalAlpha = 0.5 * (1 - progress / 0.48);
    ctx.strokeStyle = '#e3a65b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(effect.pocket.x, effect.pocket.y, (effect.pocket.y === TABLE.centerY ? TABLE.sideRadius : TABLE.cornerRadius) + pulse * 2.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
};
