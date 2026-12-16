import { TABLE } from './constants';
import type { Ball } from './types';

// Local coordinates: the leather tip touches x=0 and the butt extends left.
// A full length cue moves over the rail and is cropped by the canvas edge.
const length = 760;
const width = 18;
const scale = 3;
const cue = document.createElement('canvas');
cue.width = length * scale;
cue.height = width * scale;
const brush = cue.getContext('2d')!;
brush.scale(scale, scale);
brush.translate(0, width / 2);

function band(start: number, end: number, colors: string[]) {
  const r = 8 - (start + end) * 2.5 / length;
  const gradient = brush.createLinearGradient(0, -r, 0, r);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  brush.fillStyle = gradient;
  brush.fillRect(start, -width / 2, end - start, width);
}

const brass = ['#533415', '#fbe8ae', '#c09750', '#f9e7b6', '#805026', '#39220e'];
const ebony = ['#0b0907', '#53402d', '#241b15', '#171313', '#080706'];
const maple = ['#623e23', '#e1b77b', '#ffe9bd', '#d4a669', '#87562d'];
brush.beginPath();
brush.moveTo(0, -8);
brush.lineTo(length - 1, -3);
brush.quadraticCurveTo(length + 1, 0, length - 1, 3);
brush.lineTo(0, 8);
brush.closePath();
brush.clip();
band(0, length, ebony);
band(245, 748, maple);
for (const x of [6, 10, 173, 177, 229, 239, 244, 747]) band(x, x + 2, brass);
band(180, 228, ['#331a0f','#974b26','#562b18','#21110b']);
for (const side of [-1, 1]) {
  brush.beginPath();
  brush.moveTo(245, 0);
  brush.lineTo(341, side * 6);
  brush.lineTo(245, side * 7);
  brush.fillStyle = '#402015';
  brush.fill();
}
band(736, 737, ebony);
band(738, 739, brass);
band(749, 757, ['#887762', '#fff8e1', '#f5ebd5', '#a99375']);
band(757, 760, ['#153039', '#8ab8ba', '#376976', '#132431']);

const maskedCue = document.createElement('canvas');
maskedCue.width = cue.width;
maskedCue.height = cue.height;

export function drawCue(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, balls: Ball[]) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = 'rgba(0,0,0,.65)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 4;
  // Let numbers show through only where the shaft crosses a ball.
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const occluded: number[] = [];
  for (const ball of balls) {
    if (!ball.active || ball.id === 0) continue;
    const dx = x - ball.x, dy = y - ball.y;
    const along = dx * cos + dy * sin;
    if (along > -TABLE.ballRadius && along < length + TABLE.ballRadius
      && Math.abs(dx * sin - dy * cos) < TABLE.ballRadius + width / 2) {
      occluded.push(along);
    }
  }
  if (occluded.length) {
    // Apply a soft, local cutout without touching the playing surface.
    const mask = maskedCue.getContext('2d')!;
    mask.save();
    mask.globalCompositeOperation = 'copy';
    mask.drawImage(cue, 0, 0);
    mask.globalCompositeOperation = 'destination-out';
    mask.scale(scale, scale);
    const span = TABLE.ballRadius * 2;
    for (const along of occluded) {
      const center = length - along;
      const fade = mask.createLinearGradient(center - span, 0, center + span, 0);
      fade.addColorStop(0, 'transparent');
      fade.addColorStop(.25, '#000d');
      fade.addColorStop(.75, '#000d');
      fade.addColorStop(1, 'transparent');
      mask.fillStyle = fade;
      mask.fillRect(center - span, 0, 2 * span, width);
    }
    mask.restore();
  }
  ctx.drawImage(occluded.length ? maskedCue : cue, -length, -width / 2, length, width);
  ctx.restore();
}
