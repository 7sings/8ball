import type { Vec2 } from './types';

export interface RectLike {
  left: number;
  top: number;
  right: number;
  width: number;
  height: number;
}

const clamp = (value: number, maximum: number) => Math.min(maximum, Math.max(0, value));

export const clientToLocalPoint = (rect: RectLike, clientX: number, clientY: number, rotated: boolean) => {
  if (rotated) {
    return {
      x: clamp(clientY - rect.top, rect.height),
      y: clamp(rect.right - clientX, rect.width),
      width: rect.height,
      height: rect.width,
    };
  }
  return {
    x: clamp(clientX - rect.left, rect.width),
    y: clamp(clientY - rect.top, rect.height),
    width: rect.width,
    height: rect.height,
  };
};

export const tablePointToCanvasView = (point: Vec2, tableWidth: number, tableHeight: number) => ({
  x: point.y / tableHeight,
  y: 1 - point.x / tableWidth,
});

export const canvasViewToTablePoint = (viewX: number, viewY: number, tableWidth: number, tableHeight: number): Vec2 => ({
  x: (1 - viewY) * tableWidth,
  y: viewX * tableHeight,
});

export const canvasViewToClientPoint = (rect: RectLike, viewX: number, viewY: number, rotated: boolean) => rotated
  ? { x: rect.right - viewY * rect.width, y: rect.top + viewX * rect.height }
  : { x: rect.left + viewX * rect.width, y: rect.top + viewY * rect.height };
