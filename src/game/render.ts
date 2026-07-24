import { BALL_COLORS, POCKETS, TABLE } from './constants';
import type { Ball, Vec2 } from './types';

export interface AimState {
  point: Vec2 | null;
  power: number;
  enabled: boolean;
}

const roundedRect = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
};

export const drawTable = (ctx: CanvasRenderingContext2D, balls: Ball[], aim: AimState) => {
  ctx.clearRect(0, 0, TABLE.width, TABLE.height);
  const wood = ctx.createLinearGradient(0, 0, TABLE.width, TABLE.height);
  wood.addColorStop(0, '#4a1d10'); wood.addColorStop(0.5, '#a65223'); wood.addColorStop(1, '#35120d');
  roundedRect(ctx, 4, 4, TABLE.width - 8, TABLE.height - 8, 38);
  ctx.fillStyle = wood; ctx.fill();
  ctx.strokeStyle = '#d89d63'; ctx.lineWidth = 4; ctx.stroke();

  roundedRect(ctx, 34, 34, TABLE.width - 68, TABLE.height - 68, 28);
  const cloth = ctx.createRadialGradient(TABLE.centerX, TABLE.centerY, 50, TABLE.centerX, TABLE.centerY, 600);
  cloth.addColorStop(0, '#0ca45a'); cloth.addColorStop(1, '#056a3d');
  ctx.fillStyle = cloth; ctx.fill();
  ctx.strokeStyle = '#0c3828'; ctx.lineWidth = 18; ctx.stroke();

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
};

const drawAim = (ctx: CanvasRenderingContext2D, balls: Ball[], aim: AimState) => {
  const cue = balls.find((ball) => ball.id === 0 && ball.active);
  if (!cue || !aim.point) return;
  const dx = aim.point.x - cue.x;
  const dy = aim.point.y - cue.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = dx / length, ny = dy / length;
  ctx.save();
  ctx.setLineDash([10, 9]); ctx.strokeStyle = 'rgba(255,255,255,.82)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cue.x + nx * 18, cue.y + ny * 18); ctx.lineTo(cue.x + nx * 480, cue.y + ny * 480); ctx.stroke();
  ctx.setLineDash([]);
  const pull = 32 + aim.power * 78;
  ctx.strokeStyle = '#d8b48b'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cue.x - nx * pull, cue.y - ny * pull); ctx.lineTo(cue.x - nx * (pull + 125), cue.y - ny * (pull + 125)); ctx.stroke();
  ctx.strokeStyle = '#49301d'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cue.x - nx * (pull + 90), cue.y - ny * (pull + 90)); ctx.lineTo(cue.x - nx * (pull + 125), cue.y - ny * (pull + 125)); ctx.stroke();
  ctx.restore();
};

const drawBall = (ctx: CanvasRenderingContext2D, ball: Ball) => {
  const r = TABLE.ballRadius;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.48)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  ctx.beginPath(); ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
  ctx.fillStyle = BALL_COLORS[ball.id]; ctx.fill();
  ctx.shadowColor = 'transparent';
  if (ball.id >= 9) {
    ctx.save(); ctx.translate(ball.x, ball.y); ctx.rotate(ball.rotation); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#f6f0df'; ctx.fillRect(-r, -r, r * 2, r * .68); ctx.fillRect(-r, r * .32, r * 2, r * .68); ctx.restore();
  }
  const shineX = ball.x + Math.cos(ball.rotation) * r * .28;
  const shineY = ball.y + Math.sin(ball.rotation) * r * .28 - r * .18;
  const shine = ctx.createRadialGradient(shineX, shineY, 1, ball.x, ball.y, r);
  shine.addColorStop(0, 'rgba(255,255,255,.75)'); shine.addColorStop(.45, 'rgba(255,255,255,.08)'); shine.addColorStop(1, 'rgba(0,0,0,.24)');
  ctx.beginPath(); ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2); ctx.fillStyle = shine; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1; ctx.stroke();
  if (ball.id !== 0) {
    const labelX = ball.x + Math.cos(ball.rotation) * r * .2;
    const labelY = ball.y + Math.sin(ball.rotation) * r * .2;
    ctx.beginPath(); ctx.arc(labelX, labelY, 7.3, 0, Math.PI * 2); ctx.fillStyle = '#fffdf5'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = .7; ctx.stroke();
    ctx.fillStyle = '#121012'; ctx.font = '900 8.4px Arial, system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(ball.id), labelX, labelY + .3);
  }
  ctx.restore();
};
