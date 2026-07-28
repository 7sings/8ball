export type GameMode = 'practice' | 'local' | 'online';
export type BallGroup = 'solid' | 'stripe';

export interface Vec2 { x: number; y: number }

export interface CueContact {
  x: number;
  y: number;
}

export interface Ball extends Vec2 {
  id: number;
  vx: number;
  vy: number;
  wx: number;
  wy: number;
  wz: number;
  active: boolean;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

export interface ShotRecord {
  firstHit: number | null;
  pocketed: number[];
  railHits: number[];
}

export interface GameState {
  mode: GameMode;
  turnIndex: number;
  groups: [BallGroup | null, BallGroup | null];
  ballInHand: boolean;
  isBreak: boolean;
  winner: number | null;
  message: string;
  foul: string | null;
}

export interface Snapshot {
  balls: Ball[];
  game: GameState;
}

export interface PlayerInfo {
  nickname: string;
  color: string;
  index: number;
}

export const ballGroup = (id: number): BallGroup | null => {
  if (id >= 1 && id <= 7) return 'solid';
  if (id >= 9 && id <= 15) return 'stripe';
  return null;
};
