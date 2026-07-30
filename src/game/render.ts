import { BALL_COLORS, TABLE } from './constants';
import { ballAtlas, BALL_SPRITE_FRAMES } from './ball-assets';
import { drawBallSurface } from './ball-surface';
import { cueImage } from './cue-assets';
import { getTableFrameSource } from './table-assets';
import { raycastTable } from './table-geometry';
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

const roundedRect = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
};

export const drawTable = (
  ctx: CanvasRenderingContext2D,
  balls: Ball[],
  aim: AimState,
  pocketDrops: PocketDropEffect[] = [],
  now = performance.now(),
) => {
  ctx.clearRect(0, 0, TABLE.width, TABLE.height);
  drawTableSurface(ctx);

  if (aim.enabled && aim.point) drawAim(ctx, balls, aim);
  balls.filter((ball) => ball.active).sort((a, b) => a.id === 0 ? 1 : b.id === 0 ? -1 : 0).forEach((ball) => drawBall(ctx, ball));
  drawPocketDrops(ctx, pocketDrops, now);

  const tableFrameSource = getTableFrameSource();
  if (tableFrameSource) {
    ctx.drawImage(tableFrameSource, 0, 0, TABLE.width, TABLE.height);
  } else {
    drawFallbackFrame(ctx);
  }
  drawPocketForeground(ctx, pocketDrops, now);
};

const drawTableSurface = (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = '#070609';
  ctx.fillRect(0, 0, TABLE.width, TABLE.height);
  roundedRect(ctx, TABLE.left, TABLE.top, TABLE.right - TABLE.left, TABLE.bottom - TABLE.top, 20);
  const cloth = ctx.createRadialGradient(TABLE.centerX, TABLE.centerY, 70, TABLE.centerX, TABLE.centerY, 690);
  cloth.addColorStop(0, '#0db369');
  cloth.addColorStop(0.58, '#078e52');
  cloth.addColorStop(1, '#04643d');
  ctx.fillStyle = cloth;
  ctx.fill();

  ctx.save();
  roundedRect(ctx, TABLE.left, TABLE.top, TABLE.right - TABLE.left, TABLE.bottom - TABLE.top, 20);
  ctx.clip();
  ctx.globalAlpha = .045;
  ctx.strokeStyle = '#d9fff0';
  ctx.lineWidth = 1;
  for (let x = TABLE.left - TABLE.height; x < TABLE.right + TABLE.height; x += 27) {
    ctx.beginPath(); ctx.moveTo(x, TABLE.top); ctx.lineTo(x + 92, TABLE.bottom); ctx.stroke();
  }
  ctx.restore();

  ctx.globalAlpha = 0.17;
  ctx.strokeStyle = '#d2ffe7'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(TABLE.left + 10, 330); ctx.lineTo(TABLE.right - 10, 330); ctx.stroke();
  ctx.beginPath(); ctx.arc(TABLE.centerX, 330, 74, Math.PI, 0); ctx.stroke();
  ctx.globalAlpha = 1;
};

const drawFallbackFrame = (ctx: CanvasRenderingContext2D) => {
  roundedRect(ctx, 8, 8, TABLE.width - 16, TABLE.height - 16, 38);
  ctx.strokeStyle = '#8b451f';
  ctx.lineWidth = 34;
  ctx.stroke();
};

const drawAim = (ctx: CanvasRenderingContext2D, balls: Ball[], aim: AimState) => {
  const cue = balls.find((ball) => ball.id === 0 && ball.active);
  if (!cue || !aim.point) return;
  const dx = aim.point.x - cue.x;
  const dy = aim.point.y - cue.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = dx / length, ny = dy / length;
  const prediction = predictAim(cue, balls, { x: nx, y: ny });
  ctx.save();
  const guide = ctx.createLinearGradient(cue.x, cue.y, prediction.point.x, prediction.point.y);
  guide.addColorStop(0, 'rgba(255,255,255,.95)');
  guide.addColorStop(.72, 'rgba(115,230,255,.86)');
  guide.addColorStop(1, 'rgba(115,230,255,.2)');
  ctx.setLineDash([11, 8]); ctx.strokeStyle = guide; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(cue.x + nx * (TABLE.ballRadius + 5), cue.y + ny * (TABLE.ballRadius + 5)); ctx.lineTo(prediction.point.x, prediction.point.y); ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(prediction.point.x, prediction.point.y, TABLE.ballRadius + 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(99,224,255,.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(153,241,255,.85)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (prediction.ball) {
    const hitDx = prediction.ball.x - prediction.point.x;
    const hitDy = prediction.ball.y - prediction.point.y;
    const hitLength = Math.hypot(hitDx, hitDy) || 1;
    const hitNx = hitDx / hitLength;
    const hitNy = hitDy / hitLength;
    const objectBallPath = raycastTable(prediction.ball, { x: hitNx, y: hitNy });
    const projectionLength = Number.isFinite(objectBallPath.distance)
      ? Math.max(TABLE.ballRadius + 6, objectBallPath.distance)
      : Math.max(TABLE.width, TABLE.height);
    const projectionEndX = prediction.ball.x + hitNx * projectionLength;
    const projectionEndY = prediction.ball.y + hitNy * projectionLength;
    ctx.setLineDash([8, 7]);
    ctx.strokeStyle = 'rgba(255,211,88,.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(prediction.ball.x + hitNx * (TABLE.ballRadius + 3), prediction.ball.y + hitNy * (TABLE.ballRadius + 3));
    ctx.lineTo(projectionEndX, projectionEndY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(projectionEndX, projectionEndY, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,211,88,.82)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(prediction.ball.x, prediction.ball.y, TABLE.ballRadius + 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,211,88,.72)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const pull = 32 + aim.power * 78;
  const cueTipX = cue.x - nx * pull;
  const cueTipY = cue.y - ny * pull;
  if (cueImage.complete && cueImage.naturalWidth > 0) {
    const cueWidth = 225;
    const cueHeight = 17;
    ctx.save();
    ctx.translate(cueTipX, cueTipY);
    ctx.rotate(Math.atan2(ny, nx));
    ctx.shadowColor = 'rgba(0,0,0,.5)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(cueImage, -cueWidth, -cueHeight / 2, cueWidth, cueHeight);
    ctx.restore();
  } else {
    const cueGradient = ctx.createLinearGradient(cueTipX, cueTipY, cue.x - nx * (pull + 150), cue.y - ny * (pull + 150));
    cueGradient.addColorStop(0, '#f0ddbd'); cueGradient.addColorStop(.7, '#b66a32'); cueGradient.addColorStop(1, '#392318');
    ctx.strokeStyle = cueGradient; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cueTipX, cueTipY); ctx.lineTo(cue.x - nx * (pull + 150), cue.y - ny * (pull + 150)); ctx.stroke();
  }
  ctx.restore();
};

const predictAim = (cue: Ball, balls: Ball[], direction: Vec2) => {
  const radius = TABLE.ballRadius * 2;
  let distance = Number.POSITIVE_INFINITY;
  let hitBall: Ball | null = null;

  for (const ball of balls) {
    if (!ball.active || ball.id === 0) continue;
    const offsetX = ball.x - cue.x;
    const offsetY = ball.y - cue.y;
    const projection = offsetX * direction.x + offsetY * direction.y;
    if (projection <= 0) continue;
    const perpendicularSquared = offsetX * offsetX + offsetY * offsetY - projection * projection;
    if (perpendicularSquared > radius * radius) continue;
    const entry = projection - Math.sqrt(Math.max(0, radius * radius - perpendicularSquared));
    if (entry > 0 && entry < distance) {
      distance = entry;
      hitBall = ball;
    }
  }

  const tableHit = raycastTable(cue, direction);
  if (tableHit.distance < distance) {
    distance = tableHit.distance;
    hitBall = null;
  }
  if (!Number.isFinite(distance)) distance = 520;
  return {
    point: { x: cue.x + direction.x * distance, y: cue.y + direction.y * distance },
    ball: hitBall,
  };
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
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(effect.pocket.x, effect.pocket.y, TABLE.pocketRadius + 4 + pulse * 2.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
};
