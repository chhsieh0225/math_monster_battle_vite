import type { BattleAnimationSetter } from '../../types/battle';

type SafeTo = (fn: () => void, ms: number) => void;
type TextSetter = (value: string) => void;

type BattleIntroArgs = {
  safeTo: SafeTo;
  setEAnim: BattleAnimationSetter;
  setPAnim: BattleAnimationSetter;
};

type EnemyLungeArgs = {
  safeTo: SafeTo;
  setEAnim: TextSetter;
  onStrike?: () => void;
  strikeDelay?: number;
  animation?: string;
};

type PlayerLungeArgs = {
  safeTo: SafeTo;
  setPAnim: TextSetter;
  onReady?: () => void;
  startDelay?: number;
  settleDelay?: number;
  releaseDelay?: number;
  animation?: string;
};

type AttackEffectTimelineArgs = {
  safeTo: SafeTo;
  onHit?: () => void;
  onClear?: () => void;
  onNext?: () => void;
  hitDelay: number;
  clearDelay: number;
  nextDelay: number;
};

export const effectOrchestrator = {
  playBattleIntro({ safeTo, setEAnim, setPAnim }: BattleIntroArgs): void {
    // A prior KO can invalidate scheduled clears. Reset both secondary slots.
    setEAnim('', 'sub');
    setPAnim('', 'sub');
    setEAnim('slideInBattle 0.6s ease');
    setPAnim('slideInPlayer 0.6s ease');
    safeTo(() => {
      setEAnim('');
      setPAnim('');
    }, 700);
  },

  runEnemyLunge({ safeTo, setEAnim, onStrike, strikeDelay = 500, animation = 'enemyAttackLunge' }: EnemyLungeArgs): void {
    // Finish the visual recovery before the flow clears this slot's animation.
    setEAnim(`${animation} ${strikeDelay / 1000}s ease`);
    let settled = false;
    safeTo(() => {
      if (settled) return;
      settled = true;
      setEAnim('');
      if (onStrike) onStrike();
    }, strikeDelay);
  },

  runPlayerLunge({
    safeTo,
    setPAnim,
    onReady,
    startDelay = 180,
    settleDelay = 400,
    releaseDelay,
    animation = 'attackLunge',
  }: PlayerLungeArgs): void {
    safeTo(() => {
      setPAnim(`${animation} ${settleDelay / 1000}s ease`);
      safeTo(() => {
        setPAnim('');
        if (releaseDelay === undefined && onReady) onReady();
      }, settleDelay);
      if (releaseDelay !== undefined && onReady) safeTo(onReady, releaseDelay);
    }, startDelay);
  },

  runAttackEffectTimeline({
    safeTo,
    onHit,
    onClear,
    onNext,
    hitDelay,
    clearDelay,
    nextDelay,
  }: AttackEffectTimelineArgs): void {
    if (onHit) {
      let settled = false;
      safeTo(() => {
        if (settled) return;
        settled = true;
        onHit();
      }, hitDelay);
    }
    if (onClear) safeTo(onClear, clearDelay);
    if (onNext) safeTo(onNext, nextDelay);
  },
};
