import { BALL_COLORS, POCKETS, TABLE } from './constants';
import { ballAtlas, BALL_SPRITE_FRAMES } from './ball-assets';
import { drawBallSurface } from './ball-surface';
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
  const wood = ctx.createLinearGradient(0, 0, TABLE.width, TABLE.height);
  wood.addColorStop(0, '#4a1d10'); wood.addColorStop(0.5, '#a65223'); wood.addColorStop(1, '#35120d');
  roundedRect(ctx, 4, 4, TABLE.width - 8, TABLE.height - 8, 38);
  ctx.fillStyle = wood; ctx.fill();
  ctx.strokeStyle = '#d89d63'; ctx.lineWidth = 4; ctx.stroke();
  ctx.save();
  roundedRect(ctx, 8, 8, TABLE.width - 16, TABLE.height - 16, 34);
  ctx.clip();
  ctx.globalAlpha = .13;
  ctx.strokeStyle = '#f7c38d';
  ctx.lineWidth = 1;
  for (let offset = -TABLE.height; offset < TABLE.width + TABLE.height; offset += 28) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.bezierCurveTo(offset + 26, TABLE.height * .28, offset - 18, TABLE.height * .68, offset + 12, TABLE.height);
    ctx.stroke();
  }
  ctx.restore();

  roundedRect(ctx, 34, 34, TABLE.width - 68, TABLE.height - 68, 28);
  const cloth = ctx.createRadialGradient(TABLE.centerX, TABLE.centerY, 50, TABLE.centerX, TABLE.centerY, 600);
  cloth.addColorStop(0, '#0ca45a'); cloth.addColorStop(1, '#056a3d');
  ctx.fillStyle = cloth; ctx.fill();
  ctx.strokeStyle = '#0c3828'; ctx.lineWidth = 18; ctx.stroke();
  ctx.save();
  roundedRect(ctx, 43, 43, TABLE.width - 86, TABLE.height - 86, 19);
  ctx.strokeStyle = 'rgba(90,255,164,.34)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalAlpha = .055;
  ctx.strokeStyle = '#d9fff0';
  ctx.lineWidth = 1;
  for (let x = TABLE.left; x <= TABLE.right; x += 22) {
    ctx.beginPath(); ctx.moveTo(x, TABLE.top); ctx.lineTo(x + 80, TABLE.bottom); ctx.stroke();
  }
  ctx.restore();

  drawRailSights(ctx);

  POCKETS.forEach((pocket) => {
    const shade = ctx.createRadialGradient(pocket.x - 5, pocket.y - 5, 2, pocket.x, pocket.y, TABLE.pocketRadius + 3);
    shade.addColorStop(0, '#030303'); shade.addColorStop(0.7, '#08090a'); shade.addColorStop(1, '#35160e');
    ctx.beginPath(); ctx.arc(pocket.x, pocket.y, TABLE.pocketRadius + 2, 0, Math.PI * 2); ctx.fillStyle = shade; ctx.fill();
  });

  ctx.globalAlpha = 0.14;
  ctx.strokeStyle = '#d2ffe7'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(TABLE.left + 12, 275); ctx.lineTo(TABLE.right - 12, 275); ctx.stroke();
  ctx.beginPath(); ctx.arc(TABLE.centerX, 275, 70, Math.PI, 0); ctx.stroke();
  ctx.globalAlpha = 1;

  if (aim.enabled && aim.point) drawAim(ctx, balls, aim);
  balls.filter((ball) => ball.active).sort((a, b) => a.id === 0 ? 1 : b.id === 0 ? -1 : 0).forEach((ball) => drawBall(ctx, ball));
  drawPocketDrops(ctx, pocketDrops, now);
  drawPocketForeground(ctx, pocketDrops, now);
};

const drawRailSights = (ctx: CanvasRenderingContext2D) => {
  const horizontal = [TABLE.left + 105, TABLE.centerX, TABLE.right - 105];
  const vertical = [TABLE.top + 150, TABLE.centerY - 150, TABLE.centerY + 150, TABLE.bottom - 150];
  ctx.save();
  ctx.fillStyle = '#d7d3cb';
  ctx.strokeStyle = '#5b3a28';
  ctx.lineWidth = 1.2;
  const sight = (x: number, y: number) => {
    ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x - 1.2, y - 1.3, 1.1, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.fillStyle = '#d7d3cb';
  };
  horizontal.forEach((x) => { sight(x, 19); sight(x, TABLE.height - 19); });
  vertical.forEach((y) => { sight(19, y); sight(TABLE.width - 19, y); });
  ctx.restore();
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
    const projectionLength = 80 + aim.power * 130;
    ctx.setLineDash([8, 7]);
    ctx.strokeStyle = 'rgba(255,211,88,.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(prediction.ball.x + hitNx * (TABLE.ballRadius + 3), prediction.ball.y + hitNy * (TABLE.ballRadius + 3));
    ctx.lineTo(prediction.ball.x + hitNx * projectionLength, prediction.ball.y + hitNy * projectionLength);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(prediction.ball.x, prediction.ball.y, TABLE.ballRadius + 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,211,88,.72)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const pull = 32 + aim.power * 78;
  ctx.strokeStyle = 'rgba(0,0,0,.38)'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cue.x - nx * pull, cue.y - ny * pull); ctx.lineTo(cue.x - nx * (pull + 150), cue.y - ny * (pull + 150)); ctx.stroke();
  const cueGradient = ctx.createLinearGradient(cue.x - nx * pull, cue.y - ny * pull, cue.x - nx * (pull + 150), cue.y - ny * (pull + 150));
  cueGradient.addColorStop(0, '#f0ddbd'); cueGradient.addColorStop(.7, '#b66a32'); cueGradient.addColorStop(1, '#392318');
  ctx.strokeStyle = cueGradient; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(cue.x - nx * pull, cue.y - ny * pull); ctx.lineTo(cue.x - nx * (pull + 125), cue.y - ny * (pull + 125)); ctx.stroke();
  ctx.strokeStyle = '#49301d'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cue.x - nx * (pull + 90), cue.y - ny * (pull + 90)); ctx.lineTo(cue.x - nx * (pull + 125), cue.y - ny * (pull + 125)); ctx.stroke();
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

  const minX = TABLE.left + TABLE.ballRadius;
  const maxX = TABLE.right - TABLE.ballRadius;
  const minY = TABLE.top + TABLE.ballRadius;
  const maxY = TABLE.bottom - TABLE.ballRadius;
  const railDistances = [
    direction.x > 0 ? (maxX - cue.x) / direction.x : Number.POSITIVE_INFINITY,
    direction.x < 0 ? (minX - cue.x) / direction.x : Number.POSITIVE_INFINITY,
    direction.y > 0 ? (maxY - cue.y) / direction.y : Number.POSITIVE_INFINITY,
    direction.y < 0 ? (minY - cue.y) / direction.y : Number.POSITIVE_INFINITY,
  ].filter((value) => value > 0);
  const railDistance = Math.min(...railDistances);
  if (railDistance < distance) {
    distance = railDistance;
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
  for (const pocket of POCKETS) {
    const shade = ctx.createRadialGradient(pocket.x, pocket.y, 1, pocket.x, pocket.y, TABLE.pocketRadius + 7);
    shade.addColorStop(0, 'rgba(0,0,0,.62)');
    shade.addColorStop(0.58, 'rgba(0,0,0,.2)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, TABLE.pocketRadius + 7, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();
    drawPocketLip(ctx, pocket);
  }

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

const drawPocketLip = (ctx: CanvasRenderingContext2D, pocket: Vec2) => {
  const isTop = pocket.y === TABLE.top;
  const isBottom = pocket.y === TABLE.bottom;
  const isLeft = pocket.x <= TABLE.left;
  const isRight = pocket.x >= TABLE.right;
  const arcs: Array<[number, number]> = [];
  if (isTop) arcs.push([Math.PI, Math.PI * 2]);
  if (isBottom) arcs.push([0, Math.PI]);
  if (isLeft) arcs.push([Math.PI / 2, Math.PI * 1.5]);
  if (isRight) arcs.push([-Math.PI / 2, Math.PI / 2]);

  ctx.save();
  ctx.lineCap = 'round';
  for (const [start, end] of arcs) {
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, TABLE.pocketRadius + 2, start, end);
    ctx.strokeStyle = 'rgba(35,12,10,.92)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, TABLE.pocketRadius + 4, start, end);
    ctx.strokeStyle = 'rgba(205,126,70,.58)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
};
