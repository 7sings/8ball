export interface BallSpriteFrame {
  x: number;
  y: number;
  size: number;
}

const ATLAS_WIDTH = 591;
const ATLAS_HEIGHT = 139;
const FRAME_SIZE = 64;
const FIRST_ROW_Y = 0;
const SECOND_ROW_Y = 75;
const COLUMN_X = [0, 75, 151, 226, 301, 376, 452, 527];

export const BALL_ATLAS_URL = new URL('../../assets/ball-atlas.png', import.meta.url).href;

export const BALL_SPRITE_FRAMES: Record<number, BallSpriteFrame> = new Array(16).fill(0).reduce<Record<number, BallSpriteFrame>>((frames, _, id) => {
  frames[id] = {
    x: COLUMN_X[id % 8],
    y: id < 8 ? FIRST_ROW_Y : SECOND_ROW_Y,
    size: FRAME_SIZE,
  };
  return frames;
}, {});

export const ballSpriteStyle = (id: number) => {
  const frame = BALL_SPRITE_FRAMES[id];
  if (!frame) return '';
  const positionX = frame.x / (ATLAS_WIDTH - frame.size) * 100;
  const positionY = frame.y / (ATLAS_HEIGHT - frame.size) * 100;
  return `--ball-sprite-x:${positionX}%;--ball-sprite-y:${positionY}%`;
};

export const ballAtlas = new Image();
ballAtlas.decoding = 'async';
ballAtlas.src = BALL_ATLAS_URL;
