import { POCKETS, TABLE } from './constants';

// The world is portrait. Paint each static layer once in landscape, then
// composite in world space so pockets, rail noses and shots use the same units.
type Brush = CanvasRenderingContext2D;
const { height: width, width: height, top: edge, cornerMouthOffset, sideMouthHalfWidth } = TABLE;
const timber = 43;
const jaw = edge + cornerMouthOffset;

function layer(paint: (ctx: Brush) => void) {
  const image = document.createElement('canvas');
  image.width = height * 2;
  image.height = width * 2;
  const ctx = image.getContext('2d')!;
  ctx.setTransform(0, 2, -2, 0, height * 2, 0);
  paint(ctx);
  return image;
}

function ramp(ctx: Brush, x: number, y: number, colors: string[]) {
  const gradient = ctx.createLinearGradient(0, 0, x, y);
  colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
  return gradient;
}

function fabric(ctx: Brush) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 192;
  const brush = tile.getContext('2d')!;
  const pixels = brush.createImageData(192, 192);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = Math.random() > .5 ? 255 : 0;
    pixels.data.set([value, value, value, Math.random() * (value ? 14 : 39)], i);
  }
  brush.putImageData(pixels, 0, 0);
  return ctx.createPattern(tile, 'repeat')!;
}

function bed(ctx: Brush) {
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(1.8, 1);
  const felt = ctx.createRadialGradient(0, -18, 0, 0, 0, 420);
  felt.addColorStop(0, '#08744c');
  felt.addColorStop(.62, '#005136');
  felt.addColorStop(1, '#00291e');
  ctx.fillStyle = felt;
  ctx.fillRect(-310, -290, 620, 580);
  ctx.restore();
  ctx.save();
  ctx.scale(.6, .6);
  ctx.fillStyle = fabric(ctx);
  ctx.fillRect(35 / .6, 35 / .6, (width - 70) / .6, (height - 70) / .6);
  ctx.restore();
  ctx.strokeStyle = '#c8f7da40';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(330, edge);
  ctx.lineTo(330, height - edge);
  ctx.moveTo(330, height / 2 + 74);
  ctx.arc(330, height / 2, 74, Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();

  for (const pocket of POCKETS) {
    const x = pocket.y, y = height - pocket.x;
    const radius = pocket.radius;
    const well = ctx.createRadialGradient(x, y, radius * .72, x, y, radius + 2);
    well.addColorStop(0, '#030302');
    well.addColorStop(.74, '#0c0805');
    well.addColorStop(1, '#00000000');
    ctx.fillStyle = well;
    ctx.fillRect(x - 40, y - 40, 80, 80);
  }
}

// Draw rails in their local frame, running clockwise with the felt below.
function rail(ctx: Brush, length: number, nap: CanvasPattern) {
  const long = length === width;
  ctx.save();
  ctx.beginPath();
  ctx.rect(42, 1, length - 84, timber);
  ctx.clip();
  ctx.fillStyle = ramp(ctx, 0, timber, ['#291406','#62321c','#4a2414','#542915','#261008']);
  ctx.fillRect(0, 0, length, timber + 1);
  for (let i = 0; i < 760; i++) {
    const x = Math.random() * (length + 200) - 200;
    const y = Math.random() * timber;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 95, y - 3, x + 132, y + 4, x + 290, y - 1);
    ctx.lineWidth = Math.random() * 1.6;
    ctx.strokeStyle = i % 3 ? '#18070032' : '#e9954c24';
    ctx.stroke();
  }
  ctx.fillStyle = '#ecbe894d';
  ctx.fillRect(0, 2, length, 1.4);
  ctx.fillRect(0, timber - 4, length, .8);
  ctx.fillStyle = '#0e0806';
  ctx.fillRect(0, timber - 1, length, 2);
  ctx.restore();

  for (let i = 1; i < (long ? 8 : 4); i++) {
    if (i === 4) continue;
    ctx.save();
    ctx.translate(edge + i * (length - 2 * edge) / (long ? 8 : 4), timber / 2);
    ctx.scale(.73, 1);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#1c0b00';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.translate(-5, -5);
    ctx.fillStyle = ramp(ctx, 8, 4, ['#c19250','#fff4cf','#ad7032']);
    ctx.fillRect(0, 0, 10, 10);
    ctx.restore();
  }

  const cushion = (start: number, end: number) => {
    const r = TABLE.jawRadius;
    const cy = edge - r;
    const startAngle = start === jaw ? Math.PI * .75 : Math.PI;
    const endAngle = end === length - jaw ? Math.PI * .25 : 0;
    const bevel = r * Math.SQRT2 + cy - timber;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(start - (start === jaw ? bevel : r), timber);
    ctx.lineTo(end + (end === length - jaw ? bevel : r), timber);
    ctx.arc(end, cy, r, endAngle, Math.PI / 2);
    ctx.arc(start, cy, r, Math.PI / 2, startAngle);
    ctx.closePath();
    ctx.shadowColor = '#000b'; ctx.shadowBlur = 16;
    const transform = ctx.getTransform();
    ctx.shadowOffsetX = 3 * transform.c;
    ctx.shadowOffsetY = 3 * transform.d;
    ctx.fillStyle = '#00180e';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    ctx.translate(0, timber);
    ctx.fillStyle = ramp(ctx, 0, bevel, ['#002419','#006339','#007342','#00673b','#005033','#001810']);
    ctx.fillRect(0, 0, length, bevel);
    ctx.fillStyle = nap;
    ctx.fillRect(0, 0, length, bevel);
    ctx.strokeStyle = '#32a77288'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#97ecaf35'; ctx.fillRect(0, 2, length, 1);
    ctx.restore();
  };
  if (long) {
    cushion(jaw, length / 2 - sideMouthHalfWidth);
    cushion(length / 2 + sideMouthHalfWidth, length - jaw);
  } else {
    cushion(jaw, length - jaw);
  }
}

function cap(ctx: Brush, middle: boolean) {
  const gold = ['#513019', '#d3ab6f', '#fff1c4', '#aa7a3e', '#654224', '#d9b57c'];
  ctx.beginPath();
  if (middle) {
    ctx.rect(-39, 1, 78, timber);
  } else {
    ctx.moveTo(1, 89); ctx.lineTo(1, 58);
    ctx.arcTo(1, 1, 58, 1, 57);
    ctx.lineTo(89, 1); ctx.lineTo(89, 44); ctx.lineTo(44, 44); ctx.lineTo(44, 89);
    ctx.closePath();
  }
  ctx.save();
  if (middle) ctx.translate(-39, 0);
  ctx.fillStyle = ramp(ctx, 95, 30, gold);
  ctx.fill();
  ctx.strokeStyle = '#231508'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#ffe8b3'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
  // Leather pocket liner above the brass, open on the playing side.
  const x = middle ? 0 : TABLE.cornerPocketInset;
  const y = middle ? TABLE.sidePocketInset : TABLE.cornerPocketInset;
  const radius = middle ? TABLE.sideRadius : TABLE.cornerRadius;
  ctx.beginPath();
  ctx.arc(x, y, radius, middle ? Math.PI : Math.PI / 2, 2 * Math.PI);
  ctx.strokeStyle = '#f7cf90'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = '#332317'; ctx.lineWidth = 2.5; ctx.stroke();
  const lining = ctx.createRadialGradient(x, y, radius * .55, x, y, radius);
  lining.addColorStop(0, '#030302');
  lining.addColorStop(.7, '#0a0705');
  lining.addColorStop(1, '#3d2615');
  ctx.fillStyle = lining; ctx.fill();
}

function surround(ctx: Brush) {
  const nap = fabric(ctx);
  for (const length of [width, height, width, height]) {
    rail(ctx, length, nap);
    ctx.translate(length, 0);
    ctx.rotate(Math.PI / 2);
  }
  for (const length of [width, height, width, height]) {
    cap(ctx, false);
    if (length === width) {
      ctx.save();
      ctx.translate(length / 2, 0);
      cap(ctx, true);
      ctx.restore();
    }
    ctx.translate(length, 0);
    ctx.rotate(Math.PI / 2);
  }
}

export const tableBed = layer(bed);
export const tableSurround = layer(surround);
