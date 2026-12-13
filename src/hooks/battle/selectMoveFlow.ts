import type { BossTactic, MoveVm, QuestionVm, StarterVm } from '../../types/battle';
import { canChooseBossTactic } from '../../utils/turnFlow.ts';
import { PVP_TIMER_SEC, ULTIMATE_COST } from '../../data/constants.ts';
import { getResolvedPvpCombatant, getResolvedPvpTurn } from './pvpStateSelectors.ts';

const WRONG_STREAK_DIFF_DEBUFF = 0.85;
const ENCOURAGE_THRESHOLD = 3;

type BattleStarter = StarterVm | null;
type BattleQuestion = QuestionVm;

type BattleState = {
  phase: string;
  charge?: number;
  battleMode: string;
  enemy?: { id?: string } | null;
  bossCharging?: boolean;
  pvpTurn?: 'p1' | 'p2';
  pvpState?: {
    p1?: {
      charge?: number;
      burn?: number;
      freeze?: boolean;
      static?: number;
      paralyze?: boolean;
      combo?: number;
      specDef?: boolean;
    };
    p2?: {
      charge?: number;
      burn?: number;
      freeze?: boolean;
      static?: number;
      paralyze?: boolean;
      combo?: number;
      specDef?: boolean;
    };
    turn?: 'p1' | 'p2';
  } | null;
  pvpChargeP1?: number;
  pvpChargeP2?: number;
  sealedMove: number | null;
};

type SafeState = BattleState & Record<string, unknown>;

type MoveDiffLevelResolver = (move: MoveVm | undefined) => number;
type GenQuestion = (
  move: MoveVm | undefined,
  diffMod: number,
  options?: {
    t?: (key: string, fallback?: string, params?: Record<string, string | number>) => string;
    allowedOps?: string[];
  },
) => BattleQuestion | null;

type RunSelectMoveFlowArgs = {
  index: number;
  bossTactic?: BossTactic;
  state: SafeState;
  timedMode: boolean;
  questionTimeLimitSec?: number | null;
  questionAllowedOps?: string[] | null;
  diffMods: readonly number[];
  t?: (key: string, fallback?: string, params?: Record<string, string | number>) => string;
  getActingStarter: (state: SafeState) => BattleStarter;
  getMoveDiffLevel: MoveDiffLevelResolver;
  genQuestion: GenQuestion;
  startTimer: (durationSec?: number) => void;
  markQStart: () => void;
  sfx: { play: (name: string) => void };
  setSelIdx: (value: number) => void;
  setDiffLevel: (value: number) => void;
  setQ: (value: BattleQuestion | null) => void;
  setFb: (value: null) => void;
  setAnswered: (value: boolean) => void;
  setHintsRevealed: (value: number) => void;
  setPhase: (value: string) => void;
};

function isFn(value: unknown): value is (...args: unknown[]) => unknown {
  return typeof value === 'function';
}

export function runSelectMoveFlow({
  index,
  bossTactic,
  state,
  timedMode,
  questionTimeLimitSec,
  questionAllowedOps,
  diffMods,
  t,
  getActingStarter,
  getMoveDiffLevel,
  genQuestion,
  startTimer,
  markQStart,
  sfx,
  setSelIdx,
  setDiffLevel,
  setQ,
  setFb,
  setAnswered,
  setHintsRevealed,
  setPhase,
}: RunSelectMoveFlowArgs): boolean {
  if (state.phase !== 'menu') return false;

  const activeStarter = getActingStarter(state);
  if (!activeStarter) return false;
  const move = activeStarter.moves[index];
  if (!move) return false;

  if (!isFn(setSelIdx) || !isFn(setDiffLevel) || !isFn(setQ) || !isFn(setFb) || !isFn(setAnswered) || !isFn(setHintsRevealed) || !isFn(setPhase)) {
    return false;
  }
  if (move.risky) {
    const charge = state.battleMode === 'pvp'
      ? getResolvedPvpCombatant(state, getResolvedPvpTurn(state)).charge
      : state.charge ?? 0;
    if (!(charge >= ULTIMATE_COST)) return false;
  }

  if (state.battleMode !== 'pvp' && state.sealedMove === index) return false;

  sfx.play('select');
  setSelIdx(index);

  const lv = getMoveDiffLevel(move);
  const diffMod = diffMods[lv] ?? diffMods[2];
  const consecutiveWrong = (state as { consecutiveWrong?: number }).consecutiveWrong ?? 0;
  const adjustedDiffMod = consecutiveWrong >= ENCOURAGE_THRESHOLD
    ? diffMod * WRONG_STREAK_DIFF_DEBUFF
    : diffMod;
  const allowedOps = Array.isArray(questionAllowedOps) && questionAllowedOps.length > 0
    ? questionAllowedOps
    : undefined;
  const question = genQuestion(move, adjustedDiffMod, { t, allowedOps });
  if (!question) return false;
  setDiffLevel(question.learning?.level ?? lv);
  // Lock the choice to this question; later UI changes cannot alter the strike.
  const selectedQuestion = { ...question };
  delete selectedQuestion.bossTactic;
  if (canChooseBossTactic({ battleMode: state.battleMode, bossCharging: state.bossCharging, enemyId: state.enemy?.id })) {
    selectedQuestion.bossTactic = bossTactic === 'force' ? 'force' : 'guarded';
  }
  setQ(selectedQuestion);
  setFb(null);
  setAnswered(false);
  setHintsRevealed(0);
  setPhase('question');
  markQStart();

  if (state.battleMode === 'pvp') {
    startTimer(PVP_TIMER_SEC);
  } else if (timedMode) {
    startTimer(questionTimeLimitSec ?? undefined);
  }
  return true;
}
