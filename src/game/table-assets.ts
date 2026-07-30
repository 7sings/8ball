export const TABLE_FRAME_URL = new URL('../../assets/table-frame.png', import.meta.url).href;

export const tableFrameImage = new Image();
tableFrameImage.decoding = 'async';
tableFrameImage.src = TABLE_FRAME_URL;

let cleanedTableFrame: HTMLCanvasElement | null = null;

const fadePocketJaw = (
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  gradient: CanvasGradient,
) => {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = gradient;
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fill();
  ctx.restore();
};

export const getTableFrameSource = (): CanvasImageSource | null => {
  if (!tableFrameImage.complete || tableFrameImage.naturalWidth <= 0) return null;
  if (cleanedTableFrame) return cleanedTableFrame;

  cleanedTableFrame = document.createElement('canvas');
  cleanedTableFrame.width = tableFrameImage.naturalWidth;
  cleanedTableFrame.height = tableFrameImage.naturalHeight;
  const ctx = cleanedTableFrame.getContext('2d');
  if (!ctx) {
    cleanedTableFrame = null;
    return tableFrameImage;
  }
  ctx.drawImage(tableFrameImage, 0, 0);

  const leftFade = ctx.createLinearGradient(76, 0, 108, 0);
  leftFade.addColorStop(0, 'rgba(0,0,0,.18)');
  leftFade.addColorStop(0.55, 'rgba(0,0,0,.72)');
  leftFade.addColorStop(1, 'rgba(0,0,0,.96)');
  fadePocketJaw(ctx, [{ x: 76, y: 535 }, { x: 108, y: 565 }, { x: 108, y: 579 }, { x: 87, y: 565 }], leftFade);
  fadePocketJaw(ctx, [{ x: 87, y: 595 }, { x: 108, y: 581 }, { x: 108, y: 595 }, { x: 76, y: 625 }], leftFade);

  const rightFade = ctx.createLinearGradient(564, 0, 532, 0);
  rightFade.addColorStop(0, 'rgba(0,0,0,.18)');
  rightFade.addColorStop(0.55, 'rgba(0,0,0,.72)');
  rightFade.addColorStop(1, 'rgba(0,0,0,.96)');
  fadePocketJaw(ctx, [{ x: 564, y: 535 }, { x: 532, y: 565 }, { x: 532, y: 579 }, { x: 553, y: 565 }], rightFade);
  fadePocketJaw(ctx, [{ x: 553, y: 595 }, { x: 532, y: 581 }, { x: 532, y: 595 }, { x: 564, y: 625 }], rightFade);

  return cleanedTableFrame;
};
