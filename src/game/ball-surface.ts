import { BALL_SPRITE_FRAMES, ballAtlas } from './ball-assets';
import { BALL_COLORS } from './constants';
import type { Ball } from './types';

const RENDER_SIZE = 40;
const RENDER_RADIUS = RENDER_SIZE / 2;
const STRIPE_HALF_WIDTH = 0.38;
const LABEL_RADIUS_SQUARED = 0.47 * 0.47;
const CUE_DOT_RADIUS_SQUARED = 0.23 * 0.23;

interface SurfacePixel {
  offset: number;
  x: number;
  y: number;
  z: number;
  shade: number;
  specular: number;
  alpha: number;
}

interface BallRaster {
  canvas: HTMLCanvasElement;
  image: ImageData;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

const hexToRgb = (hex: string): [number, number, number] => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const BALL_RGB = Object.keys(BALL_COLORS).reduce<Record<number, [number, number, number]>>((colors, key) => {
  const id = Number(key);
  colors[id] = hexToRgb(BALL_COLORS[id]);
  return colors;
}, {});

const createSurfacePixels = () => {
  const pixels: SurfacePixel[] = [];
  const lightLength = Math.hypot(-0.42, -0.5, 0.76);
  const lightX = 0.42 / lightLength;
  const lightY = -0.5 / lightLength;
  const lightZ = 0.76 / lightLength;
  const halfLength = Math.hypot(lightX, lightY, lightZ + 1);
  const halfX = lightX / halfLength;
  const halfY = lightY / halfLength;
  const halfZ = (lightZ + 1) / halfLength;

  for (let y = 0; y < RENDER_SIZE; y += 1) {
    for (let x = 0; x < RENDER_SIZE; x += 1) {
      const sphereX = (x + 0.5 - RENDER_RADIUS) / RENDER_RADIUS;
      const sphereY = (y + 0.5 - RENDER_RADIUS) / RENDER_RADIUS;
      const radiusSquared = sphereX * sphereX + sphereY * sphereY;
      if (radiusSquared >= 1) continue;
      const sphereZ = Math.sqrt(1 - radiusSquared);
      const diffuse = Math.max(0, sphereX * lightX + sphereY * lightY + sphereZ * lightZ);
      const edgeShade = 0.73 + sphereZ * 0.27;
      const shade = (0.5 + diffuse * 0.54) * edgeShade;
      const specularBase = Math.max(0, sphereX * halfX + sphereY * halfY + sphereZ * halfZ);
      const specular = Math.pow(specularBase, 34) * 0.62;
      const alpha = Math.min(1, Math.max(0, (1 - Math.sqrt(radiusSquared)) * RENDER_RADIUS));
      pixels.push({ offset: (y * RENDER_SIZE + x) * 4, x: sphereX, y: sphereY, z: sphereZ, shade, specular, alpha });
    }
  }
  return pixels;
};

const SURFACE_PIXELS = createSurfacePixels();
const rasters: Record<number, BallRaster | undefined> = {};
let atlasData: ImageData | null = null;

const prepareAtlas = () => {
  if (atlasData || !ballAtlas.complete || ballAtlas.naturalWidth === 0) return;
  const canvas = document.createElement('canvas');
  canvas.width = ballAtlas.naturalWidth;
  canvas.height = ballAtlas.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return;
  context.drawImage(ballAtlas, 0, 0);
  try {
    atlasData = context.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    atlasData = null;
  }
};

ballAtlas.addEventListener('load', prepareAtlas, { once: true });
if (ballAtlas.complete) prepareAtlas();

const createRaster = (): BallRaster | null => {
  const canvas = document.createElement('canvas');
  canvas.width = RENDER_SIZE;
  canvas.height = RENDER_SIZE;
  const context = canvas.getContext('2d');
  if (!context) return null;
  return {
    canvas,
    image: context.createImageData(RENDER_SIZE, RENDER_SIZE),
    qx: Number.NaN,
    qy: Number.NaN,
    qz: Number.NaN,
    qw: Number.NaN,
  };
};

const renderSurface = (ball: Ball) => {
  prepareAtlas();
  const frame = BALL_SPRITE_FRAMES[ball.id];
  if (!atlasData || !frame) return null;
  let raster = rasters[ball.id];
  if (!raster) {
    raster = createRaster() || undefined;
    rasters[ball.id] = raster;
  }
  if (!raster) return null;
  if (Math.abs(raster.qx - ball.qx) < 0.00001 && Math.abs(raster.qy - ball.qy) < 0.00001
    && Math.abs(raster.qz - ball.qz) < 0.00001 && Math.abs(raster.qw - ball.qw) < 0.00001) return raster.canvas;

  const qx = ball.qx;
  const qy = ball.qy;
  const qz = ball.qz;
  const qw = ball.qw;
  const r00 = 1 - 2 * (qy * qy + qz * qz);
  const r01 = 2 * (qx * qy - qz * qw);
  const r02 = 2 * (qx * qz + qy * qw);
  const r10 = 2 * (qx * qy + qz * qw);
  const r11 = 1 - 2 * (qx * qx + qz * qz);
  const r12 = 2 * (qy * qz - qx * qw);
  const r20 = 2 * (qx * qz - qy * qw);
  const r21 = 2 * (qy * qz + qx * qw);
  const r22 = 1 - 2 * (qx * qx + qy * qy);
  const output = raster.image.data;
  const source = atlasData.data;
  const sourceWidth = atlasData.width;
  const base = BALL_RGB[ball.id];

  for (const pixel of SURFACE_PIXELS) {
    const localX = r00 * pixel.x + r10 * pixel.y + r20 * pixel.z;
    const localY = r01 * pixel.x + r11 * pixel.y + r21 * pixel.z;
    const localZ = r02 * pixel.x + r12 * pixel.y + r22 * pixel.z;
    // Counter the quarter-turn of the landscape canvas in the initial rack.
    const textureX = localZ < 0 ? -localY : localY;
    const textureY = -localX;
    const textureRadiusSquared = textureX * textureX + textureY * textureY;
    let red: number;
    let green: number;
    let blue: number;
    const useSourceLabel = ball.id === 0
      ? textureRadiusSquared <= CUE_DOT_RADIUS_SQUARED
      : textureRadiusSquared <= LABEL_RADIUS_SQUARED;

    if (useSourceLabel) {
      const sourceX = Math.min(frame.x + frame.size - 1, Math.max(frame.x, Math.round(frame.x + (textureX * 0.5 + 0.5) * (frame.size - 1))));
      const sourceY = Math.min(frame.y + frame.size - 1, Math.max(frame.y, Math.round(frame.y + (textureY * 0.5 + 0.5) * (frame.size - 1))));
      const sourceOffset = (sourceY * sourceWidth + sourceX) * 4;
      red = source[sourceOffset];
      green = source[sourceOffset + 1];
      blue = source[sourceOffset + 2];
    } else if (ball.id === 0) {
      red = 239; green = 237; blue = 227;
    } else if (ball.id >= 9 && Math.abs(textureY) > STRIPE_HALF_WIDTH) {
      red = 242; green = 237; blue = 226;
    } else {
      red = base[0]; green = base[1]; blue = base[2];
    }

    const specular = pixel.specular * 255;
    output[pixel.offset] = Math.min(255, red * pixel.shade + specular);
    output[pixel.offset + 1] = Math.min(255, green * pixel.shade + specular);
    output[pixel.offset + 2] = Math.min(255, blue * pixel.shade + specular);
    output[pixel.offset + 3] = Math.round(pixel.alpha * 255);
  }

  const context = raster.canvas.getContext('2d');
  if (!context) return null;
  context.putImageData(raster.image, 0, 0);
  raster.qx = ball.qx;
  raster.qy = ball.qy;
  raster.qz = ball.qz;
  raster.qw = ball.qw;
  return raster.canvas;
};

export const drawBallSurface = (ctx: CanvasRenderingContext2D, ball: Ball, radius: number) => {
  const surface = renderSurface(ball);
  if (!surface) return false;
  ctx.drawImage(surface, ball.x - radius, ball.y - radius, radius * 2, radius * 2);
  return true;
};
