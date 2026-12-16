// Scale the clear opening between the rounded noses, not the distance
// between their centres. 85 / 88 mm is a table choice, not a universal rule.
const ballRadius = 15;
const jawRadius = 10;
const unitsPerMm = 2 * ballRadius / 57.15;
const cornerRadius = 85 * unitsPerMm / 2;
const sideRadius = 88 * unitsPerMm / 2;

export const TABLE = {
  width: 640,
  height: 1160,
  left: 70,
  right: 570,
  top: 70,
  bottom: 1090,
  centerX: 320,
  centerY: 580,
  ballRadius, jawRadius, cornerRadius, sideRadius,
  cornerMouthOffset: (cornerRadius + jawRadius) * Math.SQRT2 - jawRadius,
  sideMouthHalfWidth: sideRadius + jawRadius,
  sidePocketInset: 48,
  cornerPocketInset: 58,
} as const;

const c = TABLE.cornerPocketInset;
const m = TABLE.sidePocketInset;
export const POCKETS = [
  { x: c, y: c, radius: cornerRadius },
  { x: TABLE.width - c, y: c, radius: cornerRadius },
  { x: m, y: TABLE.centerY, radius: sideRadius },
  { x: TABLE.width - m, y: TABLE.centerY, radius: sideRadius },
  { x: c, y: TABLE.height - c, radius: cornerRadius },
  { x: TABLE.width - c, y: TABLE.height - c, radius: cornerRadius },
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
  // Tangent to the playing edge, so a ball rolling along a rail does
  // not hit a protruding jaw before the actual end of the cushion.
  const dx = segment.normalX * jawRadius, dy = segment.normalY * jawRadius;
  const candidates = [{ x: segment.x1 - dx, y: segment.y1 - dy }, { x: segment.x2 - dx, y: segment.y2 - dy }];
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
  // The ball centre must pass the jaws before the drop animation starts.
  cornerCaptureRadius: 19,
  sideCaptureRadius: 14,
  pocketAttractionRadius: 33,
  pocketAttractionStrength: 900,
  pocketFunnelDragPerSecond: 0.34,
  pocketDropDuration: 0.35,
} as const;

export const BALL_COLORS: Record<number, string> = {
  0: '#f7f1df', 1: '#f1c40f', 2: '#2879d0', 3: '#d83636', 4: '#7c4db5',
  5: '#ef7b25', 6: '#218d55', 7: '#71261d', 8: '#151518', 9: '#f1c40f',
  10: '#2879d0', 11: '#d83636', 12: '#7c4db5', 13: '#ef7b25', 14: '#218d55', 15: '#71261d',
};
