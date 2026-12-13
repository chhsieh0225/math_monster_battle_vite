import { enemySkillNameKey, type EnemySkillState } from '../../data/enemySkills.ts';
import { MAX_MOVE_LVL } from '../../data/constants.ts';
import { EMPTY_TACTICS, nextCharge, type TacticState } from '../../utils/combatTactics.ts';
import { BALANCE_CONFIG } from '../../data/balanceConfig.ts';
import type { EnemyBehaviorState } from '../../data/enemyPersonalities.ts';
import { getLevelMaxHp, getStarterLevelMaxHp, getStarterStageIdx } from '../../utils/playerHp.ts';
import {
  createAttackImpact,
  getAttackEffectClearDelay,
  getAttackEffectHitDelay,
  getAttackEffectNextStepDelay,
  getPlayerSkillMotion,
  getSignatureCastAnimation,
} from '../../utils/effectTiming.ts';
import type { AchievementId } from '../../types/game';
import type { AttackEffectVm, BattleAnimationSetter, BossTactic } from '../../types/battle';
import { effectOrchestrator } from './effectOrchestrator.ts';
import { fxt } from './battleFxTargets.ts';
import { isBattleActiveState, scheduleIfBattleActive } from './menuResetGuard.ts';
import { planPlayerImpact, resolveRiskySelfDamage } from './turnResolver.ts';
import { TYPE_EMOJI } from '../../data/elementEmoji.ts';
import { isCoopBattleMode } from './coopFlow.ts';
import { getCharacterSkillId } from '../../utils/skillPresentation.ts';

const ENCOURAGE_THRESHOLD = 3;

type TranslatorParams = Record<string, string | number>;
type Translator = (key: string, fallback?: string, params?: TranslatorParams) => string;

type BattleMove = {
  name: string;
  basePower: number;
  growth: number;
  type: string;
  type2?: string;
  risky?: boolean;
};

type BattleStarter = {
  id?: string;
  name?: string;
  type: string;
  moves?: { risky?: boolean }[];
};

type BattleAlly = {
  name?: string;
  selectedStageIdx?: number;
};

type BattleEnemy = {
  id?: string;
  lvl?: number;
  isEvolved?: boolean;
  trait?: string;
  maxHp: number;
  mType?: string;
  mType2?: string;
  personality?: {
    id?: string;
    incomingDamageScale?: number;
    critChanceBonus?: number;
    critDamageBonus?: number;
    [k: string]: unknown;
  };
};

type BattleQuestion = {
  bossTactic?: BossTactic;
  answer?: number;
  steps?: string[];
};

type BattleRuntimeState = {
  allySub: BattleAlly | null;
  starter: BattleStarter | null;
  pHpSub: number;
  pHp: number;
  streak: number;
  maxStreak: number;
  passiveCount: number;
  specDef: boolean;
  mHits: number[];
  mLvls: number[];
  selIdx: number | null;
  pStg: number;
  pLvl?: number;
  enemy: BattleEnemy | null;
  cursed: boolean;
  bossPhase: number;
  bossTurn?: number;
  bossCharging: boolean;
  shadowShieldCD: number;
  furyRegenUsed: boolean;
  battleMode?: string;
  consecutiveWrong?: number;
  eHp: number;
  burnStack: number;
  tideStack?: number;
  tactics?: TacticState;
  enemyExposed?: boolean;
  enemyBehavior?: EnemyBehaviorState;
  enemySkillState?: EnemySkillState;
  charge?: number;
  sealedMove?: number;
  shattered: boolean;
  staticStack: number;
  q: BattleQuestion | null;
  phase?: string;
  screen?: string;
};

type StateRef = {
  current: BattleRuntimeState;
};

type NumberSetter = (value: number | ((prev: number) => number)) => void;
type NumberArraySetter = (value: number[] | ((prev: number[]) => number[])) => void;
type BoolSetter = (value: boolean | ((prev: boolean) => boolean)) => void;
type TextSetter = (value: string) => void;
type NullableNumberSetter = (value: number | null) => void;
type PhaseSetter = (value: string) => void;

type FeedbackValue = {
  correct: boolean;
  answer?: number;
  steps?: string[];
};

type AttackEffectValue = AttackEffectVm;

type EffectMessage = {
  text: string;
  color: string;
};

type SafeTo = (fn: () => void, ms: number) => void;
type ChanceFn = (probability: number) => boolean;
type PendingTextAdvanceSetter = (action: (() => void) | null) => void;

type KoTarget = 'main' | 'sub';

type PlayerPartyKoHandler = (args: { target: KoTarget; reason: string }) => unknown;

type AllySupportTurnRunner = (args: { delayMs: number; onDone: () => void; linkActive?: boolean }) => boolean;

type RunPlayerAnswerArgs = {
  correct: boolean;
  move: BattleMove | null;
  starter: BattleStarter | null;
  attackerSlot?: KoTarget;
  sr: StateRef;
  safeTo: SafeTo;
  chance: ChanceFn;
  rand: () => number;
  sfx: {
    play: (name: string) => void;
    playMove?: (type: string, idx?: number) => void;
  };
  setFb: (value: FeedbackValue) => void;
  setTC: NumberSetter;
  setTW: NumberSetter;
  setStreak: NumberSetter;
  setPassiveCount: NumberSetter;
  setCharge: NumberSetter;
  setMaxStreak: NumberSetter;
  setSpecDef: BoolSetter;
  tryUnlock: (id: AchievementId) => void;
  setMLvls: NumberArraySetter;
  setMLvlUp: NullableNumberSetter;
  setMHits: NumberArraySetter;
  setPhase: PhaseSetter;
  setPAnim: BattleAnimationSetter;
  setAtkEffect: (value: AttackEffectValue | null) => void;
  setEAnim: TextSetter;
  setEffMsg: (value: EffectMessage | null) => void;
  setBossCharging: BoolSetter;
  setBurnStack: NumberSetter;
  setTideStack: NumberSetter;
  setTactics: (value: TacticState) => void;
  setEnemyExposed: BoolSetter;
  setEnemyBehavior: (value: EnemyBehaviorState) => void;
  setEnemySkillState: (value: EnemySkillState) => void;
  setPHp: NumberSetter;
  setPHpSub?: NumberSetter;
  setFrozen: BoolSetter;
  setShattered: BoolSetter;
  frozenR: { current: boolean };
  setStaticStack: NumberSetter;
  setEHp: NumberSetter;
  addD: (value: string, x: number, y: number, color: string) => void;
  doEnemyTurn: () => void;
  handleVictory: (verb?: string) => void;
  handleFreeze: () => void;
  setCursed: BoolSetter;
  setShadowShieldCD: NumberSetter;
  setFuryRegenUsed: BoolSetter;
  setConsecutiveWrong?: NumberSetter;
  _endSession: (completed: boolean, reasonOverride?: string | null) => void;
  setScreen: (screen: string) => void;
  setBText: TextSetter;
  handlePlayerPartyKo?: PlayerPartyKoHandler;
  runAllySupportTurn?: AllySupportTurnRunner;
  getCollectionDamageScale?: (attackType: string) => number;
  challengeDamageMult?: number;
  challengeComboMult?: number;
  setPendingTextAdvanceAction?: PendingTextAdvanceSetter;
  t?: Translator;
};

type ApplyDamageArgs = {
  baseHp: number;
  damage: number;
  popupText?: string | null;
  color?: string;
};

type PostHitContinueRoute = 'freeze' | 'enemy';

export type PostHitResolutionPlan = {
  kind: 'victory' | 'continue';
  nextDelayMs: number;
  unlockOneHit: boolean;
  continueRoute: PostHitContinueRoute | null;
  tryAllySupport: boolean;
  linkActive: boolean;
};

type BuildPostHitResolutionPlanArgs = {
  enemyHpAfterHit: number;
  enemyMaxHp: number;
  appliedHitDmg: number;
  nextDelayMs: number;
  willFreeze: boolean;
  hasAllySupportRunner: boolean;
  streak: number;
  isCoopMode: boolean;
};

type ApplyPostHitResolutionPlanArgs = {
  plan: PostHitResolutionPlan;
  tryUnlock: (id: AchievementId) => void;
  safeToIfBattleActive: (fn: () => void, ms: number) => void;
  handleVictory: (verb?: string) => void;
  runAllySupportTurn?: AllySupportTurnRunner;
  handleFreeze: () => void;
  doEnemyTurn: () => void;
};

const TRAIT_BALANCE = BALANCE_CONFIG.traits;

const HIT_ANIMS: Record<string, string> = {
  fire: 'enemyFireHit 0.6s ease',
  electric: 'enemyElecHit 0.6s ease',
  water: 'enemyWaterHit 0.7s ease',
  ice: 'enemyWaterHit 0.7s ease',
  grass: 'enemyGrassHit 0.6s ease',
  dark: 'enemyDarkHit 0.8s ease',
  light: 'enemyFireHit 0.6s ease',
};

const HIT_COLORS: Record<string, string> = {
  fire: '#ef4444',
  electric: '#fbbf24',
  water: '#3b82f6',
  ice: '#67e8f9',
  grass: '#22c55e',
  dark: '#a855f7',
  light: '#f59e0b',
};

function formatFallback(template: string, params?: TranslatorParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_m: string, key: string) => String(params[key] ?? ''));
}

function tr(
  t: Translator | undefined,
  key: string,
  fallback: string,
  params?: TranslatorParams,
): string {
  if (typeof t === 'function') return t(key, fallback, params);
  return formatFallback(fallback, params);
}

export function buildPostHitResolutionPlan({
  enemyHpAfterHit,
  enemyMaxHp,
  appliedHitDmg,
  nextDelayMs,
  willFreeze,
  hasAllySupportRunner,
  streak,
  isCoopMode,
}: BuildPostHitResolutionPlanArgs): PostHitResolutionPlan {
  const isEnemyDefeated = enemyHpAfterHit <= 0;
  return {
    kind: isEnemyDefeated ? 'victory' : 'continue',
    nextDelayMs,
    unlockOneHit: isEnemyDefeated && appliedHitDmg >= enemyMaxHp,
    continueRoute: isEnemyDefeated ? null : (willFreeze ? 'freeze' : 'enemy'),
    tryAllySupport: !isEnemyDefeated && hasAllySupportRunner,
    linkActive: isCoopMode && streak >= BALANCE_CONFIG.coop.linkStreak,
  };
}

function applyPostHitResolutionPlan({
  plan,
  tryUnlock,
  safeToIfBattleActive,
  handleVictory,
  runAllySupportTurn,
  handleFreeze,
  doEnemyTurn,
}: ApplyPostHitResolutionPlanArgs): void {
  if (plan.unlockOneHit) tryUnlock('one_hit');

  if (plan.kind === 'victory') {
    safeToIfBattleActive(() => handleVictory(), plan.nextDelayMs);
    return;
  }

  const continueAfterTurn = () => {
    if (plan.continueRoute === 'freeze') handleFreeze();
    else doEnemyTurn();
  };

  if (
    plan.tryAllySupport
    && runAllySupportTurn
    && runAllySupportTurn({
      delayMs: plan.nextDelayMs,
      onDone: continueAfterTurn,
      linkActive: plan.linkActive,
    })
  ) {
    return;
  }
  safeToIfBattleActive(continueAfterTurn, plan.nextDelayMs);
}

export function runPlayerAnswer({
  correct,
  move,
  starter,
  attackerSlot = 'main',
  sr,
  safeTo,
  rand,
  chance,
  sfx,
  setFb,
  setTC,
  setTW,
  setStreak,
  setPassiveCount,
  setCharge,
  setMaxStreak,
  setSpecDef,
  tryUnlock,
  setMLvls,
  setMLvlUp,
  setMHits,
  setPhase,
  setPAnim: setPlayerAnimation,
  setAtkEffect,
  setEAnim,
  setEffMsg,
  setBossCharging,
  setBurnStack,
  setTideStack,
  setTactics,
  setEnemyExposed,
  setEnemyBehavior,
  setEnemySkillState,
  setPHp,
  setPHpSub,
  setFrozen,
  setShattered,
  frozenR,
  setStaticStack,
  setEHp,
  addD,
  doEnemyTurn,
  handleVictory,
  handleFreeze,
  setCursed,
  setShadowShieldCD,
  setFuryRegenUsed,
  setConsecutiveWrong,
  _endSession,
  setScreen,
  setBText,
  handlePlayerPartyKo,
  runAllySupportTurn,
  getCollectionDamageScale,
  challengeDamageMult,
  challengeComboMult,
  setPendingTextAdvanceAction,
  t,
}: RunPlayerAnswerArgs): void {
  try {
  const s = sr.current;
  if (!s || !move || !starter) return;
  if (!isBattleActiveState(s)) return;
  if (s.selIdx == null || !s.enemy) return;
  const moveIdx = s.selIdx;
  const enemy = s.enemy;
  const bossTactic = s.q?.bossTactic;
  const skillId = getCharacterSkillId(starter.id, moveIdx);
  const motion = getPlayerSkillMotion(skillId, s.battleMode);
  // Capture the actor once; delayed callbacks must not follow active-slot changes.
  const setPAnim = (animation: string): void => setPlayerAnimation(animation, attackerSlot);

  const isBattleActive = (): boolean => isBattleActiveState(sr.current);
  const safeToIfBattleActive = (fn: () => void, ms: number): void => (
    scheduleIfBattleActive(safeTo, () => sr.current, fn, ms)
  );

  const loseToGameOver = (message = tr(t, 'battle.ally.ko', 'Your partner has fallen...')): void => {
    _endSession(false);
    setPhase('ko');
    setBText(message);
    setScreen('gameover');
  };

  const resolveMainKo = (message = tr(t, 'battle.ally.ko', 'Your partner has fallen...')): unknown => {
    if (handlePlayerPartyKo) {
      return handlePlayerPartyKo({ target: 'main', reason: message });
    }
    loseToGameOver(message);
    return 'gameover';
  };

  const isSubAttacker = attackerSlot === 'sub';
  const attackerName = isSubAttacker
    ? (s.allySub?.name || tr(t, 'battle.role.sub', 'Sub'))
    : (s.starter?.name || tr(t, 'battle.role.main', 'Main'));

  const getAttackerHp = (state: BattleRuntimeState): number => (
    isSubAttacker ? (state.pHpSub || 0) : (state.pHp || 0)
  );

  const getAttackerMaxHp = (state: BattleRuntimeState): number => (
    isSubAttacker
      ? getStarterLevelMaxHp(state.allySub, state.pLvl || 1, state.pStg || 0)
      : getLevelMaxHp(state.pLvl || 1, state.pStg || 0)
  );

  const applyDamageToAttacker = ({ baseHp, damage, popupText = null, color = '#ef4444' }: ApplyDamageArgs): number => {
    const nextHp = Math.max(0, baseHp - damage);
    if (isSubAttacker && typeof setPHpSub === 'function') {
      setPHpSub(nextHp);
    } else {
      setPHp(nextHp);
    }
    setPAnim('playerHit 0.5s ease');
    safeToIfBattleActive(() => setPAnim(''), 500);
    addD(
      popupText || `-${damage}`,
      isSubAttacker ? fxt().playerSub.x : fxt().playerMain.x,
      isSubAttacker ? fxt().playerSub.y : fxt().playerMain.y,
      color,
    );
    return nextHp;
  };

  const resolveActiveKo = (message = tr(t, 'battle.ally.ko', 'Your partner has fallen...')): unknown => {
    if (!isSubAttacker) return resolveMainKo(message);
    if (handlePlayerPartyKo) {
      return handlePlayerPartyKo({ target: 'sub', reason: message });
    }
    loseToGameOver(message);
    return 'gameover';
  };
  setPendingTextAdvanceAction?.(null);

  if (correct) {
    setFb({ correct: true });
    setTC((c) => c + 1);
    const ns = s.streak + 1;
    sfx.play('correct');
    setStreak(ns);
    const answerCharge = nextCharge(s.charge ?? 0, Boolean(move.risky), moveIdx === 0);
    setCharge(answerCharge);
    if (ns > s.maxStreak) setMaxStreak(ns);

    if (typeof setConsecutiveWrong === 'function') {
      setConsecutiveWrong(0);
    }

    const np = s.passiveCount + 1;
    if (np >= TRAIT_BALANCE.player.specDefComboTrigger) {
      setPassiveCount(0);
      if (!s.specDef) {
        setSpecDef(true);
        tryUnlock('spec_def');
        sfx.play('specDef');
      }
    } else {
      setPassiveCount(np);
    }

    if (ns >= TRAIT_BALANCE.player.streaks.unlock5) tryUnlock('streak_5');
    if (ns >= TRAIT_BALANCE.player.streaks.unlock10) tryUnlock('streak_10');

    const attackerHp = getAttackerHp(s);
    const attackerMaxHp = getAttackerMaxHp(s);
    const plan = planPlayerImpact({
      move, starter, enemy, state: s, moveIdx, moveLvl: s.mLvls[moveIdx], hits: s.mHits[moveIdx],
      streak: ns, stageBonus: isSubAttacker ? getStarterStageIdx(s.allySub) : s.pStg,
      cursed: s.cursed, starterType: starter.type, playerHp: attackerHp, attackerMaxHp,
      bossPhase: s.bossPhase, getCollectionDamageScale, challengeDamageMult, challengeComboMult,
      chance, random: rand,
    });
    const { strike } = plan;
    const { eff, isFortress, wasCursed, isCrit, preview } = strike;
    const vfxType = move.risky && move.type2 ? move.type2 : preview.attackType;
    const nh = [...s.mHits];
    nh[moveIdx] = preview.nextHits;
    if (preview.levelsUp) {
      const nl = [...s.mLvls];
      nl[moveIdx] = preview.hitLevel;
      setMLvls(nl);
      setMLvlUp(moveIdx);
      safeToIfBattleActive(() => setMLvlUp(null), 2000);
      sfx.play('levelUp');
      if (preview.hitLevel >= MAX_MOVE_LVL) tryUnlock('move_max');
      if (nl.every((v) => v >= MAX_MOVE_LVL)) tryUnlock('all_moves_max');
    }
    setMHits(nh);

    setPhase('playerAtk');
    effectOrchestrator.runPlayerLunge({
      safeTo: safeToIfBattleActive,
      setPAnim,
      animation: getSignatureCastAnimation(skillId),
      settleDelay: motion?.durationMs,
      releaseDelay: motion?.releaseMs,
      onReady: () => {
        if (!isBattleActive()) return;
        const effectMeta = { idx: moveIdx, lvl: preview.hitLevel };
        const effectTimeline = {
          hitDelay: motion?.flightMs ?? getAttackEffectHitDelay(vfxType),
          clearDelay: getAttackEffectClearDelay(effectMeta),
          nextDelay: getAttackEffectNextStepDelay(effectMeta),
        };
        const attackEffect: AttackEffectVm = {
          type: vfxType, idx: effectMeta.idx, lvl: effectMeta.lvl, sourceSlot: attackerSlot,
          skillId,
          ...(motion ? { flightMs: motion.flightMs } : {}),
        };
        setAtkEffect(attackEffect);
        if (typeof sfx.playMove === 'function') sfx.playMove(vfxType, effectMeta.idx);
        else sfx.play(vfxType);

        const onHit = () => {
          if (sr.current.enemy !== enemy) {
            setAtkEffect(null);
            return;
          }
          if (plan.outcome === 'miss') {
            setAtkEffect({ ...attackEffect, impact: createAttackImpact('miss') });
            setEAnim('dodgeSlide 0.9s ease');
            setEffMsg({ text: tr(t, 'battle.effect.phantomDodge', '👻 Phantom Dodge!'), color: '#c084fc' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
            addD('MISS!', fxt().enemyMain.x, fxt().enemyMain.y, '#c084fc');
            safeToIfBattleActive(() => {
              setEAnim('');
              setAtkEffect(null);
            }, effectTimeline.clearDelay);
            safeToIfBattleActive(() => doEnemyTurn(), effectTimeline.nextDelay);
            return;
          }

          if (s.cursed) setCursed(false);

          let impactSound = 'hit';
          if (isCrit) {
            impactSound = 'crit';
            setEffMsg({ text: tr(t, 'battle.effect.crit', '💥 Critical!'), color: '#ff6b00' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
          } else if (wasCursed) {
            setEffMsg({ text: tr(t, 'battle.effect.curseWeak', '💀 Curse weakened the attack...'), color: '#a855f7' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
          } else if (isFortress) {
            setEffMsg({ text: tr(t, 'battle.effect.fortressGuard', '🛡️ Fortress reduced damage!'), color: '#94a3b8' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
          } else if (starter.type === 'light' && attackerHp < attackerMaxHp * TRAIT_BALANCE.player.lightCourageHpThreshold) {
            setEffMsg({ text: tr(t, 'battle.effect.lightCourage', '🦁 Courage Heart! ATK↑'), color: '#f59e0b' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
          } else if (eff > 1) {
            impactSound = 'effective';
            setEffMsg({ text: tr(t, 'battle.effect.super', 'Super effective!'), color: '#22c55e' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
          } else if (eff < 1) {
            impactSound = 'resist';
            setEffMsg({ text: tr(t, 'battle.effect.notVery', 'Not very effective...'), color: '#94a3b8' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
          }

          const {
            wasBossCharging, counterDmg, reflectDmg, link, rootDmg, hadOpening,
            ward, nextWard, parried, personalityHit, behavior, field, fieldHit, fieldHeal, innateHeal,
            prepared, skillState, shatterDmg, burn, burnDmg, staticDmg, nextStatic,
            willFreeze, markFrost, furyHeal, afterHp,
          } = (sr.current.bossCharging && plan.charged) || plan.normal;
          const { fireTactic, fire: tactics, element: elementTactic, nature } = link;
          const previous = s.tactics ?? EMPTY_TACTICS;
          const next = afterHp > 0 ? link.next : EMPTY_TACTICS;
          if (previous.roots !== next.roots || previous.seal !== next.seal
            || previous.stance !== next.stance || previous.response !== next.response) {
            sr.current = { ...sr.current, tactics: next };
            setTactics(next);
          }
          if (link.quickCharge) setCharge(nextCharge(answerCharge, false, false));
          if (rootDmg) safeToIfBattleActive(() => addD(`🌱-${rootDmg}`, fxt().enemyMain.x, fxt().enemyMain.y, '#86efac'), 370);
          if (link.cleanse && s.cursed) {
            const actor = isSubAttacker ? fxt().playerSub : fxt().playerMain;
            addD(tr(t, 'battle.tactics.cleanse', 'Cleansed'), actor.x, actor.y, '#fef08a');
          }
          const appliedHitDmg = fieldHit.damage;
          const healedAtContact = fieldHeal + innateHeal;
          if (wasBossCharging) {
            setBossCharging(false);
            const interruptText = bossTactic === 'guarded'
              ? tr(t, 'battle.tag.guardedBreak', 'Guarded Break!')
              : tr(t, 'battle.tag.chargeInterrupted', '💥Charge Interrupted!');
            safeToIfBattleActive(() => addD(interruptText, fxt().enemyAbove.x, fxt().enemyAbove.y, '#fbbf24'), 400);
          }

          const runChargeCounter = (): boolean => {
            if (!counterDmg) return false;
            // React batches the heal and counter; the ref can still hold pre-heal HP.
            const nextAttackerHp = applyDamageToAttacker({
              baseHp: attackerHp + healedAtContact,
              damage: counterDmg,
              popupText: `⚠️-${counterDmg}`,
              color: '#fb923c',
            });
            sfx.play('specDef');
            setEffMsg({ text: tr(t, 'battle.effect.chargeCounter', '⚠️ Charge Counter!'), color: '#fb923c' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
            if (nextAttackerHp <= 0) {
              safeToIfBattleActive(() => {
                sfx.play('ko');
                resolveActiveKo(tr(t, 'battle.ko.chargeCounter', '{name} was knocked out by charge retaliation...', { name: attackerName }));
              }, 800);
              return true;
            }
            return false;
          };

          if (ward && nextWard !== null) {
            setShadowShieldCD(nextWard);
            sfx.play(ward.open || nextWard === 0 ? 'effective' : 'specDef');
            setEffMsg({ text: tr(t, ward.open ? 'battle.ward.strike' : nextWard === 0 ? 'battle.ward.break' : 'battle.ward.chip',
              ward.open ? 'Opening exploited!' : nextWard === 0 ? 'Ward broken! Next answer attack is empowered.' : 'Ward cracked: {layers} left',
              { layers: nextWard }), color: ward.open || nextWard === 0 ? '#fbbf24' : '#a78bfa' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
          }

          if (parried) {
            sfx.play('specDef');
            setEffMsg({ text: tr(t, 'battle.effect.swordParry', '⚔️ Sword Parry! Damage halved!'), color: '#94a3b8' });
            safeToIfBattleActive(() => setEffMsg(null), 1500);
            addD(tr(t, 'battle.tag.parry', '⚔️PARRY'), fxt().enemyAbove.x, fxt().enemyAbove.y, '#94a3b8');
          }

          if (personalityHit) {
            const next = { ...behavior, main: personalityHit.next };
            sr.current = { ...sr.current, enemyBehavior: next };
            setEnemyBehavior(next);
            if (personalityHit.feedback) {
              const feedback = personalityHit.feedback;
              safeToIfBattleActive(() => addD(tr(t, `battle.personality.feedback.${feedback}`, feedback),
                fxt().enemyAbove.x, fxt().enemyAbove.y, personalityHit.damageScale < 1 ? '#93c5fd' : '#fbbf24'), 280);
            }
          }

          if (field && (fieldHit.delta !== 0 || fieldHeal > 0 || fieldHit.response === 'shelter')) {
            const point = isSubAttacker ? fxt().playerSub : fxt().playerMain;
            const key = fieldHeal > 0 ? 'heal' : fieldHit.response;
            const text = tr(t, `battle.field.feedback.${key}`, key, { amount: fieldHeal || Math.abs(fieldHit.delta) });
            safeToIfBattleActive(() => addD(text, point.x, point.y - 24, field.accent), 180);
          }
          if (prepared) {
            const next = { ...skillState, main: { ...skillState.main, disrupted: true } };
            sr.current = { ...sr.current, enemySkillState: next };
            setEnemySkillState(next);
            safeToIfBattleActive(() => addD(tr(t, 'battle.enemySkill.disrupted', '{move} disrupted!', {
              move: tr(t, enemySkillNameKey(prepared), prepared.name),
            }), fxt().enemyAbove.x, fxt().enemyAbove.y, '#67e8f9'), 340);
          }

          if (shatterDmg > 0) {
            safeToIfBattleActive(() => addD(tr(t, 'battle.tag.shatter', '💎Shatter'), fxt().enemyAbove.x, fxt().enemyAbove.y, '#22d3ee'), 400);
          }
          if (s.shattered || nature?.kind === 'tiger' || markFrost) setShattered(markFrost);
          if (nature?.nextShattered && afterHp > 0) safeToIfBattleActive(() => addD(tr(t, 'battle.tactics.frost', 'Frost marked'),
            fxt().enemyAbove.x, fxt().enemyAbove.y, '#67e8f9'), 220);

          setEnemyExposed(tactics.nextExposed || Boolean(nature?.nextExposed));
          if (fireTactic === 'kindle' || fireTactic === 'breach' || nature?.nextExposed || tactics.consumedStacks > 0 || hadOpening) {
            const event = tactics.consumedStacks > 0 ? 'detonate' : fireTactic === 'breach' || nature?.nextExposed ? 'breach'
              : hadOpening ? 'exploit' : 'kindle';
            safeToIfBattleActive(() => addD(tr(t, `battle.tactics.feedback.${event}`, event,
              { stacks: tactics.consumedStacks || tactics.nextBurn }), fxt().enemyAbove.x, fxt().enemyAbove.y,
              event === 'breach' || event === 'exploit' ? '#fbbf24' : '#fb923c'), 220);
          }
          if (elementTactic) {
            const { kind, next, spent, added, dischargeDamage } = elementTactic;
            if (kind === 'water') setTideStack(next);
            if (added > 0 || spent > 0) safeToIfBattleActive(() => addD(tr(t, `battle.tactics.${kind}.${dischargeDamage > 0 ? 'discharge' : spent > 0 ? 'spent' : 'built'}`,
              spent > 0 ? 'Spent {stacks}' : 'Stored {stacks}', { stacks: spent || next }),
              fxt().enemyAbove.x, fxt().enemyAbove.y, kind === 'water' ? '#38bdf8' : '#facc15'), 220);
          }
          if (burn !== null) setBurnStack(burn);
          if (burnDmg > 0) safeToIfBattleActive(() => addD(`🔥-${burnDmg}`, fxt().enemyMain.x, fxt().enemyMain.y, '#f97316'), 500);
          if (healedAtContact > 0) {
            const setHp = isSubAttacker && setPHpSub ? setPHpSub : setPHp;
            setHp(attackerHp + healedAtContact);
          }
          if (innateHeal > 0) {
            sfx.play('heal');
            safeToIfBattleActive(() => addD(`+${innateHeal}`, isSubAttacker ? fxt().playerSub.x : fxt().playerMain.x - 10, isSubAttacker ? fxt().playerSub.y : fxt().playerMain.y - 5, '#22c55e'), 500);
          }
          if (willFreeze) {
            setFrozen(true);
            frozenR.current = true;
            sfx.play('freeze');
            safeToIfBattleActive(() => addD(tr(t, 'battle.tag.freeze', '❄️Frozen'), fxt().enemyMain.x, fxt().enemyMain.y, '#38bdf8'), 600);
          }
          if (nextStatic !== null) setStaticStack(nextStatic);
          if (staticDmg > 0) {
            sfx.play('staticDischarge');
            safeToIfBattleActive(() => addD(`⚡-${staticDmg}`, fxt().enemyMain.x, fxt().enemyMain.y, '#fbbf24'), 500);
          }
          if (furyHeal > 0) {
            setFuryRegenUsed(true);
            sfx.play('heal');
            safeToIfBattleActive(() => {
              addD(`+${furyHeal}`, fxt().enemyAbove.x, fxt().enemyAbove.y, '#ef4444');
              setEffMsg({ text: tr(t, 'battle.effect.furyRegen', '🐉 Fury Regen! The dragon recovers!'), color: '#dc2626' });
              safeToIfBattleActive(() => setEffMsg(null), 1500);
            }, 600);
          }

          setEHp(afterHp);
          setAtkEffect({ ...attackEffect, impact: createAttackImpact(plan.outcome) });
          sfx.play(impactSound);
          if (impactSound === 'effective' || impactSound === 'resist') sfx.play('hit');
          setEAnim(HIT_ANIMS[vfxType] || 'enemyHit 0.5s ease');
          const dmgColor = HIT_COLORS[vfxType] || '#ef4444';
          addD(isCrit ? `💥-${appliedHitDmg}` : `-${appliedHitDmg}`, fxt().enemyMain.x, fxt().enemyMain.y, isCrit ? '#ff6b00' : dmgColor);
          if (strike.masteryBoost) {
            const { damageType, bonusPct } = strike.masteryBoost;
            const emoji = TYPE_EMOJI[damageType] || '⭐';
            const masteryLabel = tr(t, 'battle.mastery.boost', '{emoji}精通 +{pct}%', { emoji, pct: String(bonusPct) });
            safeToIfBattleActive(
              () => addD(masteryLabel, fxt().enemyMain.x + 10, fxt().enemyMain.y + 30, '#fbbf24'),
              250,
            );
          }
          safeToIfBattleActive(() => {
            setEAnim('');
            setAtkEffect(null);
          }, effectTimeline.clearDelay);

          if (runChargeCounter()) return;

          if (reflectDmg > 0) {
            const baseHp = attackerHp + healedAtContact - counterDmg;
            safeToIfBattleActive(() => {
              const remainingHp = applyDamageToAttacker({
                baseHp,
                damage: reflectDmg,
                popupText: `🛡️-${reflectDmg}`,
                color: '#60a5fa',
              });
              setEffMsg({ text: tr(t, 'battle.effect.counterArmor', '🛡️ Counter Armor!'), color: '#60a5fa' });
              safeToIfBattleActive(() => setEffMsg(null), 1500);
              if (remainingHp <= 0) {
                safeToIfBattleActive(() => {
                  sfx.play('ko');
                  resolveActiveKo(tr(t, 'battle.ko.counter', '{name} was knocked out by counter damage...', { name: attackerName }));
                }, 800);
              }
            }, 600);
            if (baseHp <= reflectDmg) return;
          }

          const postHitPlan = buildPostHitResolutionPlan({
            enemyHpAfterHit: afterHp,
            enemyMaxHp: enemy.maxHp,
            appliedHitDmg,
            nextDelayMs: effectTimeline.nextDelay,
            willFreeze,
            hasAllySupportRunner: Boolean(runAllySupportTurn),
            streak: ns,
            isCoopMode: isCoopBattleMode(s.battleMode),
          });
          applyPostHitResolutionPlan({
            plan: postHitPlan,
            tryUnlock,
            safeToIfBattleActive,
            handleVictory,
            runAllySupportTurn,
            handleFreeze,
            doEnemyTurn,
          });
        };
        effectOrchestrator.runAttackEffectTimeline({ safeTo: safeToIfBattleActive, ...effectTimeline, onHit });
      },
    });
    return;
  }

  setFb({ correct: false, answer: s.q?.answer, steps: s.q?.steps || [] });
  sfx.play('wrong');
  setTW((w) => w + 1);
  setStreak(0);
  setPassiveCount(0);
  setCharge(0);

  if (typeof setConsecutiveWrong === 'function') {
    setConsecutiveWrong((cw) => cw + 1);
  }

  // Keep the explanation panel on screen until the player taps ('review').
  // Without a tap-advance hook, fall back to the plain text phase.
  const reviewPhase = setPendingTextAdvanceAction ? 'review' : 'text';

  safeToIfBattleActive(() => {
    const s2 = sr.current;
    if (move.risky) {
      const sd = resolveRiskySelfDamage({
        move,
        moveLvl: s.mLvls[moveIdx],
        moveIdx,
      });
      const nh2 = applyDamageToAttacker({
        baseHp: getAttackerHp(s2),
        damage: sd,
      });
      const cwNow = sr.current.consecutiveWrong ?? 0;
      const riskyEncourage = cwNow >= ENCOURAGE_THRESHOLD
        ? tr(t, 'battle.encourage.keepGoing', '💪 Keep going! Learning takes practice!') + '\n'
        : '';
      setBText(riskyEncourage + tr(t, 'battle.risky.backfire', '{move} went out of control! {name} took {damage} damage!', {
        move: move.name,
        name: attackerName,
        damage: sd,
      }));
      setPhase(reviewPhase);
      setPendingTextAdvanceAction?.(() => {
        if (!isBattleActive()) return;
        if (nh2 <= 0) resolveActiveKo(tr(t, 'battle.ko.fallen', '{name} has fallen...', { name: attackerName }));
        else if (frozenR.current) handleFreeze();
        else doEnemyTurn();
      });
    } else {
      const cwNow = sr.current.consecutiveWrong ?? 0;
      const encourageMsg = cwNow >= ENCOURAGE_THRESHOLD
        ? tr(t, 'battle.encourage.keepGoing', '💪 Keep going! Learning takes practice!') + '\n'
        : '';
      let mt = encourageMsg + tr(t, 'battle.attack.miss', 'Attack missed!');
      if (s2.burnStack > 0) {
        const bd = s2.burnStack * TRAIT_BALANCE.player.burnPerStackDamage;
        const nh3 = Math.max(0, s2.eHp - bd);
        setEHp(nh3);
        addD(`🔥-${bd}`, fxt().enemyMain.x, fxt().enemyMain.y, '#f97316');
        mt += tr(t, 'battle.burn.tickShort', ' Burn -{damage}!', { damage: bd });
        if (nh3 <= 0) {
          setBText(mt);
          setPhase(reviewPhase);
          setPendingTextAdvanceAction?.(() => {
            if (!isBattleActive()) return;
            handleVictory(tr(t, 'battle.victory.verb.burned', 'was burned down'));
          });
          return;
        }
      }
      setBText(mt);
      setPhase(reviewPhase);
      setPendingTextAdvanceAction?.(() => {
        if (!isBattleActive()) return;
        if (frozenR.current) handleFreeze();
        else doEnemyTurn();
      });
    }
  }, 2500);
  } catch (err) {
    console.error('[playerFlow] runPlayerAnswer crashed:', err);
    try { setScreen('title'); setPhase('idle'); } catch { /* last resort */ }
  }
}
