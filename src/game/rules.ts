import { ballGroup, type Ball, type BallGroup, type GameMode, type GameState, type ShotRecord } from './types';

export const createGameState = (mode: GameMode): GameState => ({
  mode,
  turnIndex: 0,
  groups: [null, null],
  ballInHand: false,
  isBreak: true,
  winner: null,
  message: mode === 'practice' ? '练习模式：自由击球' : '开球局',
  foul: null,
});

export interface RuleResolution {
  state: GameState;
  respotEight: boolean;
  respotCue: boolean;
}

const groupName = (group: BallGroup | null) => group === 'solid' ? '全色球' : group === 'stripe' ? '花色球' : '未分组';

export const resolveShot = (current: GameState, shot: ShotRecord, ballsBefore: Ball[]): RuleResolution => {
  const shooter = current.turnIndex;
  const opponent = shooter === 0 ? 1 : 0;
  const pocketedObjects = shot.pocketed.filter((id) => id !== 0 && id !== 8);
  const cuePocketed = shot.pocketed.includes(0);
  const eightPocketed = shot.pocketed.includes(8);
  const shooterGroup = current.groups[shooter];
  const ownBefore = shooterGroup ? ballsBefore.filter((ball) => ball.active && ballGroup(ball.id) === shooterGroup).length : 0;
  let foul: string | null = null;
  let groups: GameState['groups'] = [...current.groups];
  let respotEight = false;

  if (current.mode === 'practice') {
    const count = pocketedObjects.length;
    return {
      state: {
        ...current,
        turnIndex: 0,
        ballInHand: false,
        isBreak: false,
        winner: null,
        foul: null,
        message: count > 0 ? `本杆打进 ${count} 颗目标球` : cuePocketed ? '白球已复位，可继续练习' : '继续调整角度、击点和力度',
      },
      respotEight: eightPocketed,
      respotCue: cuePocketed,
    };
  }

  if (cuePocketed) foul = '白球落袋';
  else if (shot.firstHit === null) foul = '未碰到任何目标球';
  else if (current.isBreak && pocketedObjects.length === 0 && new Set(shot.railHits.filter((id) => id !== 0)).size < 4) foul = '开球未满足四球碰库或有球落袋';
  else if (!current.isBreak) {
    const firstGroup = ballGroup(shot.firstHit);
    if (shooterGroup && ownBefore > 0 && firstGroup !== shooterGroup) foul = `应先击打${groupName(shooterGroup)}`;
    else if (shooterGroup && ownBefore === 0 && shot.firstHit !== 8) foul = '应先击打黑八';
    else if (!shooterGroup && shot.firstHit === 8) foul = '开放球局不能先击打黑八';
    else if (pocketedObjects.length === 0 && !eightPocketed && shot.railHits.length === 0) foul = '碰球后无球碰库或落袋';
  }

  if (eightPocketed) {
    if (current.isBreak) {
      respotEight = true;
    } else if (!foul && shooterGroup && ownBefore === 0) {
      return {
        state: { ...current, winner: shooter, ballInHand: false, isBreak: false, message: `玩家 ${shooter + 1} 合法打进黑八，赢得本局`, foul: null },
        respotEight: false,
        respotCue: cuePocketed,
      };
    } else {
      return {
        state: { ...current, winner: opponent, ballInHand: false, isBreak: false, message: `玩家 ${shooter + 1} 提前或犯规打进黑八，判负`, foul: foul || '黑八提前落袋' },
        respotEight: false,
        respotCue: cuePocketed,
      };
    }
  }

  if (!foul && !current.isBreak && !shooterGroup) {
    const assigned = pocketedObjects.map(ballGroup).find((group): group is BallGroup => group !== null);
    if (assigned) {
      groups = shooter === 0 ? [assigned, assigned === 'solid' ? 'stripe' : 'solid'] : [assigned === 'solid' ? 'stripe' : 'solid', assigned];
    }
  }

  const effectiveGroup = groups[shooter];
  const ownPotted = effectiveGroup ? pocketedObjects.some((id) => ballGroup(id) === effectiveGroup) : pocketedObjects.length > 0;
  const nextTurn = foul || !ownPotted ? opponent : shooter;
  const message = foul
    ? `${foul}，对方获得自由球`
    : current.isBreak
      ? pocketedObjects.length ? '开球有球落袋，继续击球（球局仍开放）' : '开球完成，交换球权'
      : groups[shooter] !== current.groups[shooter]
        ? `分组确定：玩家 ${shooter + 1} 为${groupName(groups[shooter])}`
        : ownPotted ? '合法进球，继续击球' : '未进目标球，交换球权';

  return {
    state: {
      ...current,
      groups,
      turnIndex: nextTurn,
      ballInHand: Boolean(foul),
      isBreak: false,
      foul,
      message,
    },
    respotEight,
    respotCue: cuePocketed,
  };
};

export const remainingFor = (balls: Ball[], group: BallGroup | null) => group
  ? balls.filter((ball) => ball.active && ballGroup(ball.id) === group).length
  : null;
