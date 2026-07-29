export const TABLE = {
  width: 640,
  height: 1000,
  left: 55,
  right: 585,
  top: 55,
  bottom: 945,
  centerX: 320,
  centerY: 500,
  ballRadius: 15,
  pocketRadius: 24,
} as const;

export const POCKETS = [
  { x: TABLE.left, y: TABLE.top },
  { x: TABLE.right, y: TABLE.top },
  { x: TABLE.left - 3, y: TABLE.centerY },
  { x: TABLE.right + 3, y: TABLE.centerY },
  { x: TABLE.left, y: TABLE.bottom },
  { x: TABLE.right, y: TABLE.bottom },
] as const;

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
  pocketCaptureRadius: 29,
  pocketAttractionRadius: 57,
  pocketAttractionStrength: 2450,
  pocketFunnelDragPerSecond: 0.34,
  pocketDropDuration: 0.35,
} as const;

export const BALL_COLORS: Record<number, string> = {
  0: '#f7f1df', 1: '#f1c40f', 2: '#2879d0', 3: '#d83636', 4: '#7c4db5',
  5: '#ef7b25', 6: '#218d55', 7: '#71261d', 8: '#151518', 9: '#f1c40f',
  10: '#2879d0', 11: '#d83636', 12: '#7c4db5', 13: '#ef7b25', 14: '#218d55', 15: '#71261d',
};
