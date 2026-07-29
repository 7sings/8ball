export const TABLE = {
  width: 640,
  height: 1160,
  left: 70,
  right: 570,
  top: 70,
  bottom: 1090,
  centerX: 320,
  centerY: 580,
  ballRadius: 15,
  pocketRadius: 30,
  jawRadius: 10,
  cornerMouthOffset: 44,
  sideMouthHalfWidth: 46,
} as const;

export const POCKETS = [
  { x: 58, y: 58 },
  { x: 582, y: 58 },
  { x: 58, y: TABLE.centerY },
  { x: 582, y: TABLE.centerY },
  { x: 58, y: 1102 },
  { x: 582, y: 1102 },
] as const;

export interface CushionSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  normalX: number;
  normalY: number;
}

const corner = TABLE.cornerMouthOffset;
const side = TABLE.sideMouthHalfWidth;

export const CUSHION_SEGMENTS: CushionSegment[] = [
  { x1: TABLE.left + corner, y1: TABLE.top, x2: TABLE.right - corner, y2: TABLE.top, normalX: 0, normalY: 1 },
  { x1: TABLE.left + corner, y1: TABLE.bottom, x2: TABLE.right - corner, y2: TABLE.bottom, normalX: 0, normalY: -1 },
  { x1: TABLE.left, y1: TABLE.top + corner, x2: TABLE.left, y2: TABLE.centerY - side, normalX: 1, normalY: 0 },
  { x1: TABLE.left, y1: TABLE.centerY + side, x2: TABLE.left, y2: TABLE.bottom - corner, normalX: 1, normalY: 0 },
  { x1: TABLE.right, y1: TABLE.top + corner, x2: TABLE.right, y2: TABLE.centerY - side, normalX: -1, normalY: 0 },
  { x1: TABLE.right, y1: TABLE.centerY + side, x2: TABLE.right, y2: TABLE.bottom - corner, normalX: -1, normalY: 0 },
];

export const CUSHION_JAWS = CUSHION_SEGMENTS.reduce<Array<{ x: number; y: number }>>((points, segment) => {
  const candidates = [{ x: segment.x1, y: segment.y1 }, { x: segment.x2, y: segment.y2 }];
  for (const candidate of candidates) {
    if (!points.some((point) => point.x === candidate.x && point.y === candidate.y)) points.push(candidate);
  }
  return points;
}, []);

export const PHYSICS = {
  fixedStep: 1 / 120,
  maxFrame: 0.04,
  maxSubSteps: 6,
  maxTravelPerSubStep: 5.5,
  slidingFriction: 570,
  rollingResistance: 18,
  spinDecayPerSecond: 0.3,
  slipThreshold: 7,
  angularStopSpeed: 1,
  ballRestitution: 0.965,
  ballFriction: 0.055,
  railRestitution: 0.86,
  railFriction: 0.18,
  stopSpeed: 5,
  maxShotSpeed: 2400,
  maxCueOffset: 0.82,
  followSpinScale: 2.65,
  sideSpinScale: 2.15,
  settleFrames: 18,
  pocketCaptureRadius: 34,
  pocketAttractionRadius: 62,
  pocketAttractionStrength: 2450,
  pocketFunnelDragPerSecond: 0.34,
  pocketDropDuration: 0.35,
} as const;

export const BALL_COLORS: Record<number, string> = {
  0: '#f7f1df', 1: '#f1c40f', 2: '#2879d0', 3: '#d83636', 4: '#7c4db5',
  5: '#ef7b25', 6: '#218d55', 7: '#71261d', 8: '#151518', 9: '#f1c40f',
  10: '#2879d0', 11: '#d83636', 12: '#7c4db5', 13: '#ef7b25', 14: '#218d55', 15: '#71261d',
};
