import { createEnemySkillState, getEnemySkill, enemySkillNameKey, resolveEnemySkillImpact, type EnemySkill, type EnemySkillState } from '../../data/enemySkills.ts';
import { BALANCE_CONFIG } from '../../data/balanceConfig.ts';
import { getBossSealPool, type ResponseKind, type TacticState } from '../../utils/combatTactics.ts';
import type { AttackEffectVm, BattleAnimationSetter } from '../../types/battle';
import { createAttackImpact, getSignatureCastAnimation } from '../../utils/effectTiming.ts';
import { getEnemySkillEffect } from '../../utils/skillPresentation.ts';
import { getSkillRecipe } from '../../components/effects/skillRecipes.ts';
import { BOSS_IDS } from '../../data/monsterConfigs.ts';
import { createEnemyBehaviorState, getPersonalityCue, planPersonalityAttack, type EnemyBehaviorState } from '../../data/enemyPersonalities.ts';
import { getEff } from '../../data/typeEffectiveness.ts';
import { applyBossDamageReduction } from '../../utils/bossDamage.ts';
import { calcEnemyDamage } from '../../utils/damageCalc.ts';
import { computeBossPhase } from '../../utils/turnFlow.ts';
import { effectOrchestrator } from './effectOrchestrator.ts';
import { fxt } from './battleFxTargets.ts';
import { isBattleActiveState, scheduleIfBattleActive, tryReturnToMenu } from './menuResetGuard.ts';
import {
  resolveBossTurnState,
  resolveEnemyAssistStrike,
  planEnemyImpact,
  resolveResponse,
} from './turnResolver.ts';

type TranslatorParams = Record<string, string | number>;
type Translator = (key: string, fallback?: string, params?: TranslatorParams) => string;

type TargetSlot = 'main' | 'sub';

type BattleMove = {
  name?: string;
};

type BattleStarter = {
  name?: string;
  type?: string;
  moves?: BattleMove[];
};

type BattleAlly = {
  name?: string;
  type?: string;
};

type BattleEnemy = {
  id?: string;
  lvl?: number;
  isEvolved?: boolean;
  name?: string;
  atk?: number;
  maxHp?: number;
  mType?: string;
  mType2?: string;
  trait?: string;
  personality?: { id?: string; critChanceBonus?: number; critDamageBonus?: number };
};

type BattleRuntimeState = {
  pHp: number;
  pHpSub: number;
  allySub: BattleAlly | null;
  starter: BattleStarter | null;
  enemy: BattleEnemy | null;
  enemySub: BattleEnemy | null;
  eHp: number;
  eHpSub?: number;
  specDef: boolean;
  tactics?: TacticState;
  bossTurn: number;
  bossCharging: boolean;
  sealedMove: number;
  sealedTurns: number;
  bossPhase: number;
  cursed: boolean;
  phase?: string;
  battleMode?: string;
  enemyBehavior?: EnemyBehaviorState;
  enemySkillState?: EnemySkillState;
  screen?: string;
};

type StateRef = {
  current: BattleRuntimeState;
};

type SafeTo = (fn: () => void, ms: number) => void;
type RandomFn = () => number;
type RandomIntFn = (min: number, max: number) => number;
type ChanceFn = (probability: number) => boolean;

type NumberSetter = (value: number | ((prev: number) => number)) => void;
type BoolSetter = (value: boolean | ((prev: boolean) => boolean)) => void;
type TextSetter = (value: string) => void;
type NullableTextSetter = (value: string | null) => void;
type PhaseSetter = (value: string) => void;
type DefAnimSetter = (value: string | null) => void;

type EffectMessage = {
  text: string;
  color: string;
};

type EffectMessageSetter = (value: EffectMessage | null) => void;

type DamagePopupAdder = (value: string, x: number, y: number, color: string) => void;
type ParticleAdder = (emoji: string, x: number, y: number, count?: number) => void;

type PlayerPartyKoHandler = (args: { target: TargetSlot; reason: string }) => unknown;

type SfxApi = {
  play: (name: string) => void;
};

type RunEnemyTurnArgs = {
  sr: StateRef;
  pendingTextAdvanceActionRef: { current: (() => void) | null };
  isGamePaused: () => boolean;
  safeTo: SafeTo;
  rand: RandomFn;
  randInt: RandomIntFn;
  chance: ChanceFn;
  sfx: SfxApi;
  setSealedTurns: NumberSetter;
  setSealedMove: NumberSetter;
  setBossPhase: NumberSetter;
  setBossTurn: NumberSetter;
  setBossCharging: BoolSetter;
  setBText: TextSetter;
  setPhase: PhaseSetter;
  setEAnim: BattleAnimationSetter;
  setPAnim: BattleAnimationSetter;
  setAtkEffect: (value: AttackEffectVm | null | ((prev: AttackEffectVm | null) => AttackEffectVm | null)) => void;
  setPHp: NumberSetter;
  setPHpSub: NumberSetter;
  setSpecDef: BoolSetter;
  setTactics: (value: TacticState) => void;
  setDefAnim: DefAnimSetter;
  setEHp: NumberSetter;
  setEHpSub: NumberSetter;
  setEnemyBehavior: (value: EnemyBehaviorState) => void;
  setEnemySkillState: (value: EnemySkillState) => void;
  setEffMsg: EffectMessageSetter;
  setCursed: BoolSetter;
  addD: DamagePopupAdder;
  addP: ParticleAdder;
  _endSession: (completed: boolean, reasonOverride?: string | null) => void;
  setScreen: (screen: string) => void;
  handleVictory: (verb?: string) => void;
  handlePlayerPartyKo?: PlayerPartyKoHandler;
  t?: Translator;
};

type ApplyDamageArgs = {
  s: BattleRuntimeState;
  target: TargetSlot;
  dmg: number;
  label?: string | null;
  color?: string;
  attacker?: BattleEnemy;
  sourceSlot?: TargetSlot;
  ultimate?: boolean;
  critical?: boolean;
  response?: ResponseKind | null;
  counter?: number;
  action?: EnemySkill;
};

const TRAIT_BALANCE = BALANCE_CONFIG.traits;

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

export function runEnemyTurn({
  sr,
  pendingTextAdvanceActionRef,
  isGamePaused,
  safeTo,
  rand,
  randInt,
  chance,
  sfx,
  setSealedTurns,
  setSealedMove,
  setBossPhase,
  setBossTurn,
  setBossCharging,
  setBText,
  setPhase: commitPhase,
  setEAnim,
  setPAnim,
  setAtkEffect,
  setPHp,
  setPHpSub,
  setSpecDef,
  setTactics,
  setDefAnim,
  setEHp,
  setEHpSub,
  setEnemyBehavior,
  setEnemySkillState,
  setEffMsg,
  setCursed,
  addD,
  addP,
  _endSession,
  setScreen,
  handleVictory,
  handlePlayerPartyKo,
  t,
}: RunEnemyTurnArgs): void {
  try {
  const setPhase: PhaseSetter = (phase) => {
    // A second input can arrive before React commits the new phase.
    sr.current = { ...sr.current, phase };
    commitPhase(phase);
  };
  const loseToGameOver = (message = tr(t, 'battle.ally.ko', 'Your partner has fallen...')): void => {
    _endSession(false);
    setPhase('ko');
    setBText(message);
    setScreen('gameover');
  };

  const tryReturnToBattleMenu = (): void => {
    tryReturnToMenu(() => sr.current, setPhase, setBText);
  };
  const isBattleActive = (): boolean => isBattleActiveState(sr.current);
  const safeToIfBattleActive = (fn: () => void, ms: number): void => (
    scheduleIfBattleActive(safeTo, () => sr.current, fn, ms)
  );

  const continueAfterText = (delayMs: number, next: () => void): void => {
    let completed = false;
    const resume = () => {
      if (completed) return;
      completed = true;
      if (!isBattleActive() || sr.current.phase !== 'text') return;
      setPhase('enemyAtk');
      next();
    };
    pendingTextAdvanceActionRef.current = resume;
    setPhase('text');
    safeTo(() => {
      // A click, replacement prompt, or battle reset invalidates this timer's ownership.
      if (pendingTextAdvanceActionRef.current !== resume || isGamePaused()) return;
      pendingTextAdvanceActionRef.current = null;
      resume();
    }, delayMs);
  };

  const resolvePlayerTarget = (s: BattleRuntimeState): TargetSlot => {
    const targets: TargetSlot[] = [];
    if ((s.pHp || 0) > 0) targets.push('main');
    if (s.allySub && (s.pHpSub || 0) > 0) targets.push('sub');
    if (targets.length <= 0) return 'main';
    return targets[randInt(0, targets.length - 1)];
  };

  const preparedSkill = (slot: TargetSlot) => {
    const s = sr.current;
    const state = (s.enemySkillState ?? createEnemySkillState())[slot];
    return { action: getEnemySkill((slot === 'main' ? s.enemy : s.enemySub) ?? {}, state.turn), disrupted: state.disrupted };
  };
  const skillName = (action: EnemySkill): string => tr(t, enemySkillNameKey(action), action.name);
  const consumeSkill = (slot: TargetSlot): void => {
    const state = sr.current.enemySkillState ?? createEnemySkillState();
    const next = { ...state, [slot]: { turn: state[slot].turn + 1, disrupted: false } };
    sr.current = { ...sr.current, enemySkillState: next };
    setEnemySkillState(next);
  };
  const launchSkill = (attacker: BattleEnemy, action: EnemySkill, sourceSlot: TargetSlot, targetSlot: TargetSlot, phase: number, flightMs: number) => {
    setAtkEffect({ ...getEnemySkillEffect(attacker, phase, action.idx === 3 && BOSS_IDS.has(attacker.id ?? ''), 0, action), targetSide: 'player', sourceSlot, targetSlot, flightMs });
    if (action.kind !== 'basic') sfx.play(attacker.mType || 'dark');
  };
  const recoverSkillHp = (slot: TargetSlot, heal: number): void => {
    if (heal <= 0) return;
    const hp = slot === 'main' ? sr.current.eHp : sr.current.eHpSub ?? 0;
    if (hp <= 0) return;
    if (slot === 'main') {
      sr.current = { ...sr.current, eHp: hp + heal };
      setEHp(hp + heal);
      addD(`+${heal}`, fxt().enemyAbove.x, fxt().enemyAbove.y, '#4ade80');
    } else {
      sr.current = { ...sr.current, eHpSub: hp + heal };
      setEHpSub(hp + heal);
      setBText(tr(t, 'battle.enemySkill.recovery', '{enemy} recovered {hp} HP', { enemy: sr.current.enemySub?.name || 'Enemy', hp: heal }));
    }
  };
  const attackMotion = (action: EnemySkill): string => {
    const signature = getSignatureCastAnimation(action.skillId, 'late');
    if (signature) return signature;
    const motion = getSkillRecipe(action.skillId)?.motion;
    return !motion || motion === 'rush' || motion === 'slash' ? 'enemyAttackLunge' : 'enemySkillCast';
  };

  const planPersonality = (slot: TargetSlot) => {
    const s = sr.current;
    return planPersonalityAttack({ enemy: slot === 'main' ? s.enemy : s.enemySub,
      hp: slot === 'main' ? s.eHp : s.eHpSub ?? 0, state: s.enemyBehavior?.[slot], battleMode: s.battleMode });
  };
  const consumePersonalityStrike = (slot: TargetSlot, plan: ReturnType<typeof planPersonality>): void => {
    if (!plan) return;
    const s = sr.current;
    const behavior = s.enemyBehavior ?? createEnemyBehaviorState();
    const next = { ...behavior, [slot]: plan.next };
    sr.current = { ...sr.current, enemyBehavior: next };
    setEnemyBehavior(next);
    const feedback = tr(t, 'battle.personality.feedback.rageStrike', 'Rage strike! Opening exposed');
    if (slot === 'main') {
      const point = fxt().enemyAbove;
      addD(feedback, point.x, point.y, '#fbbf24');
    } else {
      setBText(`${s.enemySub?.name ?? ''}: ${feedback}`);
    }
  };

  const applyDamageToTarget = ({ s, target, dmg, label = null, color = '#ef4444', attacker = s.enemy || {},
    sourceSlot = 'main', ultimate = false, critical = false, response, counter, action = getEnemySkill(attacker, 0, ultimate) }: ApplyDamageArgs): number => {
    const isSub = target === 'sub';
    const prevHp = isSub ? (s.pHpSub || 0) : (s.pHp || 0);
    const nextHp = Math.max(0, prevHp - dmg);
    sr.current = { ...sr.current, [isSub ? 'pHpSub' : 'pHp']: nextHp };
    if (isSub) {
      setPHpSub(nextHp);
    } else {
      setPHp(nextHp);
    }
    setPAnim('playerHit 0.5s ease', target);
    safeToIfBattleActive(() => setPAnim('', target), 500);
    addD(label || `-${dmg}`, isSub ? fxt().playerSub.x : fxt().playerMain.x, isSub ? fxt().playerSub.y : fxt().playerMain.y, color);
    const effect: AttackEffectVm = {
      ...getEnemySkillEffect(attacker, computeBossPhase(sourceSlot === 'sub' ? s.eHpSub ?? attacker.maxHp : s.eHp, attacker.maxHp), ultimate, 0, action),
      targetSide: 'player', sourceSlot, targetSlot: target,
      impact: createAttackImpact(critical ? 'critical' : 'hit'),
      ...(response || counter ? { tactical: {
        response: response ?? undefined,
        counter: counter ? response === 'tide' ? 'water' : 'steel' : undefined,
      } } : {}),
    };
    setAtkEffect(effect);
    // A delayed clear may not erase a newer strike or a newly started battle's FX.
    safeToIfBattleActive(() => setAtkEffect((current) => current === effect ? null : current), 540);
    return nextHp;
  };

  const maybeEnemyAssistAttack = (delayMs = 850): boolean => {
    const s = sr.current;
    if (!s.enemySub || !s.starter) return false;
    if (!chance(TRAIT_BALANCE.enemy.assistAttackChance)) return false;

    safeToIfBattleActive(() => {
      if (!isBattleActive()) return;
      const s2 = sr.current;
      if (!s2.enemySub || !s2.starter) {
        tryReturnToBattleMenu();
        return;
      }
      const { action, disrupted } = preparedSkill('sub');
      const target = resolvePlayerTarget(s2);
      const defenderType = target === 'sub' ? (s2.allySub?.type || s2.starter.type) : s2.starter.type;
      const personality = planPersonality('sub');
      const { dmg } = resolveEnemyAssistStrike({ enemySub: s2.enemySub, starterType: defenderType, random: rand });
      const impactPlan = resolveEnemySkillImpact(action, disrupted, dmg * (personality?.damageScale ?? 1),
        target === 'sub' ? s2.pHpSub : s2.pHp, s2.eHpSub ?? 0, s2.enemySub.maxHp ?? 0);
      const assistText = tr(t, 'battle.enemy.assistAttack', '⚔️ {enemy} launched an assist attack!', { enemy: s2.enemySub.name || 'Enemy' });
      setBText(`${assistText} ${skillName(action)}`);
      setPhase('enemyAtk');
      launchSkill(s2.enemySub, action, 'sub', target, 1, 380);
      effectOrchestrator.runEnemyLunge({
        safeTo: safeToIfBattleActive,
        setEAnim: (animation) => setEAnim(animation, 'sub'),
        animation: attackMotion(action),
        strikeDelay: 380,
        onStrike: () => {
          if (!isBattleActive()) return;
          const s3 = sr.current;
          if (!s3.enemySub || !s3.starter) {
            tryReturnToBattleMenu();
            return;
          }
          if (s3.enemySub !== s2.enemySub) return;
          consumeSkill('sub');
          consumePersonalityStrike('sub', personality);
          const targetName = target === 'sub' ? (s3.allySub?.name || tr(t, 'battle.role.sub', 'Sub')) : (s3.starter.name || tr(t, 'battle.role.main', 'Main'));
          const assistDmg = impactPlan.damage;
          const nh = applyDamageToTarget({
            s: s3,
            target,
            dmg: assistDmg,
            label: `✶-${assistDmg}`,
            color: '#f97316',
            attacker: s3.enemySub,
            sourceSlot: 'sub',
            action,
          });
          recoverSkillHp('sub', impactPlan.heal);
          sfx.play('playerHit');
          const impact = target === 'sub' ? fxt().playerSub : fxt().playerMain;
          addP('enemy', impact.x + 24, impact.y + 16, 3);
          if (nh <= 0) {
            safeToIfBattleActive(() => {
              sfx.play('ko');
              if (handlePlayerPartyKo) {
                handlePlayerPartyKo({
                  target,
                  reason: tr(t, 'battle.ko.doubleFocus', '{name} was knocked out by a double focus attack...', { name: targetName }),
                });
              } else {
                loseToGameOver(tr(t, 'battle.ko.doubleFocus.generic', 'Your partner was knocked out by a double focus attack...'));
              }
            }, 650);
            return;
          }
          safeToIfBattleActive(() => {
            tryReturnToBattleMenu();
          }, 650);
        },
      });
    }, delayMs);

    return true;
  };

  // A response belongs to the party and triggers once, on a primary hit (not poison or assists).
  function settleResponse(response: ResponseKind | null, counter: number): boolean {
    const { tactics } = sr.current;
    if (response && tactics) {
      const next = { ...tactics, response: null };
      sr.current = { ...sr.current, tactics: next };
      setTactics(next);
    }
    if (!counter) return false;
    const remaining = Math.max(0, sr.current.eHp - counter);
    sr.current = { ...sr.current, eHp: remaining };
    setEHp(remaining);
    const tide = response === 'tide';
    addD(`${tide ? '🌊' : '⚙️'}-${counter}`, fxt().enemyMain.x, fxt().enemyMain.y, tide ? '#7dd3fc' : '#cbd5e1');
    sfx.play('specDef');
    if (!response) {
      setEffMsg({ text: tr(t, 'battle.effect.steelCounter', 'Steel Counter!'), color: '#94a3b8' });
      safeToIfBattleActive(() => setEffMsg(null), 1500);
    }
    if (remaining > 0) return false;
    safeToIfBattleActive(() => handleVictory(tr(t, 'battle.victory.verb.riposte', 'was defeated by a counter')), 800);
    return true;
  }

  function doEnemyAttack(bp: number): void {
    const s = sr.current;
    if (!s.enemy || !s.starter) return;
    const { action, disrupted } = preparedSkill('main');
    const target = resolvePlayerTarget(s);
    const defenderType = target === 'sub' ? (s.allySub?.type || s.starter.type) : s.starter.type;
    const personality = planPersonality('main');
    const blocked = target === 'main' && s.specDef;
    const impactPlan = blocked ? null : planEnemyImpact({
      response: s.tactics?.response,
      enemy: s.enemy, enemyHp: s.eHp, starterType: defenderType, bossPhase: bp, random: rand, chance,
      action, disrupted, targetHp: target === 'sub' ? s.pHpSub : s.pHp, personalityScale: personality?.damageScale ?? 1,
    });
    const reflected = blocked && (defenderType ?? 'grass') === 'grass'
      ? applyBossDamageReduction(calcEnemyDamage(s.enemy.atk || 0, TRAIT_BALANCE.specDef.grassReflectScale, rand), s.enemy.id) : 0;
    const attackText = `${s.enemy.name || 'Enemy'} · ${skillName(action)}`;
    setBText(disrupted ? `${attackText} · ${tr(t, 'battle.enemySkill.weakened', 'Disrupted: damage reduced')}` : attackText);
    if (getPersonalityCue({ enemy: s.enemy, hp: s.eHp, state: s.enemyBehavior?.main, battleMode: s.battleMode }) === 'rage') {
      setBText(`${attackText} · ${tr(t, 'battle.personality.rageAttack', '{enemy} unleashes rage, leaving an opening!', { enemy: s.enemy.name || 'Enemy' })}`);
    }
    setPhase('enemyAtk');
    launchSkill(s.enemy, action, 'main', target, bp, 500);
    effectOrchestrator.runEnemyLunge({
      safeTo: safeToIfBattleActive,
      setEAnim,
      animation: attackMotion(action),
      onStrike: () => {
        if (!isBattleActive()) return;
        const s2 = sr.current;
        if (s2.enemy !== s.enemy) return;
        consumeSkill('main');
        const targetName = target === 'sub' ? (s2.allySub?.name || tr(t, 'battle.role.sub', 'Sub')) : (s2.starter?.name || tr(t, 'battle.role.main', 'Main'));
        consumePersonalityStrike('main', personality);
        if (!impactPlan) {
          setAtkEffect(null);
          const st = defenderType || 'grass';
          setSpecDef(false);
          setDefAnim(st);
          if (st === 'fire') {
            setBText(tr(t, 'battle.specdef.fire.block', '🛡️ Barrier blocked the attack!'));
            addD('🛡️BLOCK', fxt().playerMain.x, fxt().playerMain.y, '#fbbf24');
            addP('starter', fxt().playerMain.x - 10, fxt().playerMain.y, 6);
            safeToIfBattleActive(() => {
              setDefAnim(null);
              tryReturnToBattleMenu();
            }, 1800);
          } else if (st === 'water' || st === 'ice') {
            setPAnim('dodgeSlide 0.9s ease');
            setBText(
              st === 'ice'
                ? tr(t, 'battle.specdef.ice.shift', '🧊 Ice Shift!')
                : tr(t, 'battle.specdef.water.dodge', '💨 Perfect dodge!'),
            );
            addD('MISS!', fxt().playerMain.x, fxt().playerMain.y, '#38bdf8');
            safeToIfBattleActive(() => {
              setPAnim('');
              setDefAnim(null);
              tryReturnToBattleMenu();
            }, 1800);
          } else if (st === 'electric') {
            setBText(tr(t, 'battle.specdef.electric.stun', '⚡ Electric stun! Enemy cannot move!'));
            addD(tr(t, 'battle.pvp.tag.paralyze', '⚡Paralyzed'), fxt().playerMain.x, fxt().playerMain.y, '#fbbf24');
            setEAnim('enemyElecHit 0.6s ease');
            addP('electric', fxt().enemyMain.x, fxt().enemyMain.y + 25, 5);
            safeToIfBattleActive(() => {
              setEAnim('');
              setDefAnim(null);
              setBText(tr(t, 'battle.enemy.paralyzedSkip', '⚡ {enemy} is paralyzed and cannot attack!', { enemy: sr.current.enemy?.name || 'Enemy' }));
              continueAfterText(1500, tryReturnToBattleMenu);
            }, 1800);
          } else if (st === 'steel') {
            const steelCounterRaw = Math.max(1, Math.round(TRAIT_BALANCE.specDef.steelCounterDamage));
            const steelCounterDmg = applyBossDamageReduction(steelCounterRaw, sr.current.enemy?.id);
            const nh = Math.max(0, sr.current.eHp - steelCounterDmg);
            setEHp(nh);
            setBText(tr(t, 'battle.specdef.steel.counter', '⚙️ Iron Guard! Blocked and countered!'));
            addD('🛡️BLOCK', fxt().playerMain.x, fxt().playerMain.y, '#94a3b8');
            addP('starter', fxt().playerMain.x - 10, fxt().playerMain.y, 5);
            sfx.play('specDef');
            safeToIfBattleActive(() => {
              addD(`⚙️-${steelCounterDmg}`, fxt().enemyMain.x, fxt().enemyMain.y, '#94a3b8');
              setEAnim('enemyHit 0.55s ease');
            }, 500);
            safeToIfBattleActive(() => {
              setEAnim('');
              setDefAnim(null);
              if (nh <= 0) safeToIfBattleActive(() => handleVictory(tr(t, 'battle.victory.verb.steelCounter', 'was defeated by steel counter')), 500);
              else {
                tryReturnToBattleMenu();
              }
            }, 1800);
          } else if (st === 'light') {
            const roarDmg = applyBossDamageReduction(TRAIT_BALANCE.specDef.lightCounterDamage, sr.current.enemy?.id);
            const nh = Math.max(0, sr.current.eHp - roarDmg);
            setEHp(nh);
            setBText(tr(t, 'battle.specdef.light.roarCounter', "✨ Lion's roar! Blocked and countered!"));
            addD('🛡️BLOCK', fxt().playerMain.x, fxt().playerMain.y, '#f59e0b');
            addP('starter', fxt().playerMain.x - 10, fxt().playerMain.y, 6);
            sfx.play('light');
            safeToIfBattleActive(() => {
              addD(`-${roarDmg}`, fxt().enemyMain.x, fxt().enemyMain.y, '#f59e0b');
              setEAnim('enemyFireHit 0.6s ease');
              addP('starter', fxt().enemyMain.x, fxt().enemyMain.y + 25, 5);
            }, 500);
            safeToIfBattleActive(() => {
              setEAnim('');
              setDefAnim(null);
              if (nh <= 0) safeToIfBattleActive(() => handleVictory(tr(t, 'battle.victory.verb.lionRoar', "was defeated by lion's roar")), 500);
              else {
                tryReturnToBattleMenu();
              }
            }, 1800);
          } else {
            const refDmg = reflected;
            const nh = Math.max(0, sr.current.eHp - refDmg);
            setEHp(nh);
            setBText(tr(t, 'battle.specdef.grass.reflect', '🌿 Reflected attack!'));
            addD('🛡️BLOCK', fxt().playerMain.x, fxt().playerMain.y, '#22c55e');
            safeToIfBattleActive(() => {
              addD(`-${refDmg}`, fxt().enemyMain.x, fxt().enemyMain.y, '#22c55e');
              setEAnim('enemyGrassHit 0.6s ease');
              addP('starter', fxt().enemyMain.x, fxt().enemyMain.y + 25, 5);
            }, 500);
            safeToIfBattleActive(() => {
              setEAnim('');
              setDefAnim(null);
              if (nh <= 0) safeToIfBattleActive(() => handleVictory(tr(t, 'battle.victory.verb.reflected', 'was defeated by reflected damage')), 500);
              else {
                tryReturnToBattleMenu();
              }
            }, 1800);
          }
          return;
        }

        const { trait, scaledAtk, isBlaze, isCrit, defEff, damage: finalDmg, counter: counterDmg } = impactPlan;
        if (impactPlan.steelWall) {
          setEffMsg({ text: tr(t, 'battle.effect.steelWall', '🛡️ Steel Wall reduced damage!'), color: '#94a3b8' });
          safeToIfBattleActive(() => setEffMsg(null), 1500);
        }
        const nh = applyDamageToTarget({
          s: s2,
          target,
          dmg: finalDmg,
          response: impactPlan.response,
          counter: counterDmg,
          label: isCrit ? `💥-${finalDmg}` : `-${finalDmg}`,
          color: isCrit ? '#ff6b00' : '#ef4444',
          critical: isCrit,
          action,
        });
        recoverSkillHp('main', impactPlan.heal);
        sfx.play('playerHit');
        const impact = target === 'sub' ? fxt().playerSub : fxt().playerMain;
        addP('enemy', impact.x + 20, impact.y + 20, 4);
        if (settleResponse(impactPlan.response, counterDmg)) return;
        if (isCrit) {
          setEffMsg({ text: tr(t, 'battle.enemy.effect.crit', '🔥 Critical!'), color: '#ff6b00' });
          safeToIfBattleActive(() => setEffMsg(null), 1500);
        } else if (isBlaze) {
          setEffMsg({ text: tr(t, 'battle.enemy.effect.blazeAwaken', '🔥 Blaze awakened! ATK↑'), color: '#ef4444' });
          safeToIfBattleActive(() => setEffMsg(null), 1500);
        } else if (defEff > 1) {
          sfx.play('effective');
          setEffMsg({ text: tr(t, 'battle.enemy.effect.super', 'Enemy move is super effective!'), color: '#ef4444' });
          safeToIfBattleActive(() => setEffMsg(null), 1500);
        } else if (defEff < 1) {
          sfx.play('resist');
          setEffMsg({ text: tr(t, 'battle.enemy.effect.notVery', 'Enemy move is not very effective'), color: '#64748b' });
          safeToIfBattleActive(() => setEffMsg(null), 1500);
        }

        if (nh <= 0) {
          safeToIfBattleActive(() => {
            sfx.play('ko');
            if (handlePlayerPartyKo) {
              handlePlayerPartyKo({ target, reason: tr(t, 'battle.ko.fallen', '{name} has fallen...', { name: targetName }) });
            } else {
              loseToGameOver();
            }
          }, 800);
          return;
        }

        if (trait === 'tenacity' && action.kind !== 'mend' && action.kind !== 'drain') {
          const heal = Math.round((s2.enemy?.maxHp || 0) * TRAIT_BALANCE.enemy.tenacityHealRatio);
          const newEHp = Math.min(sr.current.eHp + heal, s2.enemy?.maxHp || sr.current.eHp + heal);
          safeToIfBattleActive(() => {
            setEHp(newEHp);
            addD(`+${heal}`, fxt().enemyMain.x, fxt().enemyMain.y, '#3b82f6');
            setBText(tr(t, 'battle.enemy.tenacityHeal', '💧 {enemy} recovered HP!', { enemy: s2.enemy?.name || 'Enemy' }));
          }, 600);
        }

        if (impactPlan.curse) {
          setCursed(true);
          safeToIfBattleActive(() => {
            addD(tr(t, 'battle.tag.curse', '💀Curse'), fxt().playerAbove.x, fxt().playerAbove.y, '#a855f7');
            setBText(tr(t, 'battle.enemy.curseApplied', "💀 {enemy}'s curse weakens your next attack!", { enemy: s2.enemy?.name || 'Enemy' }));
          }, 600);
        }

        if (impactPlan.swift) {
          safeToIfBattleActive(() => {
            if (!isBattleActive()) return;
            const extra = getEnemySkill({}, 0);
            const followUp = sr.current;
            const target2 = resolvePlayerTarget(followUp);
            const type = target2 === 'sub' ? (followUp.allySub?.type || followUp.starter?.type) : followUp.starter?.type;
            const first = getEff(followUp.enemy?.mType, type);
            const second = followUp.enemy?.mType2 ? getEff(followUp.enemy.mType2, type) : first;
            const dmg2 = calcEnemyDamage(scaledAtk, Math.max(first, second), rand);
            setBText(`${tr(t, 'battle.enemy.swiftExtra', '⚡ {enemy} attacks again!', { enemy: s2.enemy?.name || 'Enemy' })} · ${skillName(extra)}`);
            launchSkill(s2.enemy ?? {}, extra, 'main', target2, bp, 500);
            effectOrchestrator.runEnemyLunge({
              safeTo: safeToIfBattleActive,
              setEAnim,
              onStrike: () => {
                if (!isBattleActive()) return;
                const s3 = sr.current;
                const target2Name = target2 === 'sub' ? (s3.allySub?.name || tr(t, 'battle.role.sub', 'Sub')) : (s3.starter?.name || tr(t, 'battle.role.main', 'Main'));
                if (s3.enemy !== followUp.enemy) return;
                const nh2 = applyDamageToTarget({
                  s: s3,
                  target: target2,
                  dmg: dmg2,
                  label: `⚡-${dmg2}`,
                  color: '#eab308',
                  action: extra,
                });
                sfx.play('playerHit');
                const impact2 = target2 === 'sub' ? fxt().playerSub : fxt().playerMain;
                addP('enemy', impact2.x + 20, impact2.y + 20, 3);
                if (nh2 <= 0) {
                  safeToIfBattleActive(() => {
                    sfx.play('ko');
                    if (handlePlayerPartyKo) {
                      handlePlayerPartyKo({ target: target2, reason: tr(t, 'battle.ko.comboDown', '{name} was knocked out by combo hits...', { name: target2Name }) });
                    } else {
                      loseToGameOver();
                    }
                  }, 800);
                } else {
                  if (maybeEnemyAssistAttack(500)) return;
                  safeToIfBattleActive(() => {
                    tryReturnToBattleMenu();
                  }, 800);
                }
              },
            });
          }, 1000);
          return;
        }

        if (maybeEnemyAssistAttack(900)) return;
        safeToIfBattleActive(() => {
          tryReturnToBattleMenu();
        }, 800);
      },
    });
  }

  function applyVenomDot(bossPhaseVal: number): boolean {
    const s = sr.current;
    if (!s.enemy || s.enemy.trait !== 'venom') return false;
    const dotBase = TRAIT_BALANCE.enemy.venomDotDamage;
    const dotDmg = bossPhaseVal >= 3
      ? TRAIT_BALANCE.enemy.venomDotPhase3Damage
      : bossPhaseVal >= 2
        ? TRAIT_BALANCE.enemy.venomDotPhase2Damage
        : dotBase;
    const target = resolvePlayerTarget(s);
    const prevHp = target === 'sub' ? (s.pHpSub || 0) : (s.pHp || 0);
    const nextHp = Math.max(0, prevHp - dotDmg);
    if (target === 'sub') {
      setPHpSub(nextHp);
    } else {
      setPHp(nextHp);
    }
    const tx = target === 'sub' ? fxt().playerSub.x : fxt().playerMain.x;
    const ty = target === 'sub' ? fxt().playerSub.y : fxt().playerMain.y;
    addD(`☠️-${dotDmg}`, tx, ty, '#7c3aed');
    // Enhanced venom VFX: toxic cloud particles — three waves for dramatic effect
    addP('enemy', tx, ty, 6);
    addP('enemy', tx - 25, ty - 15, 4);
    addP('enemy', tx + 25, ty + 15, 4);
    addP('enemy', tx - 10, ty + 20, 3);
    addP('enemy', tx + 10, ty - 20, 3);
    sfx.play('dark');
    // Signal HP bar venom flicker (auto-clears after 1.5s)
    setEffMsg({ text: tr(t, 'battle.effect.venomDot', '☠️ Venom corrodes!'), color: '#7c3aed' });
    safeToIfBattleActive(() => setEffMsg(null), 1500);
    setBText(tr(t, 'battle.enemy.venomDot', '☠️ Toxic fog corrodes {name}!', {
      name: target === 'sub' ? (s.allySub?.name || tr(t, 'battle.role.sub', 'Sub')) : (s.starter?.name || tr(t, 'battle.role.main', 'Main')),
    }));
    if (nextHp <= 0) {
      setPhase('enemyAtk');
      safeToIfBattleActive(() => {
        sfx.play('ko');
        const targetName = target === 'sub' ? (sr.current.allySub?.name || tr(t, 'battle.role.sub', 'Sub')) : (sr.current.starter?.name || tr(t, 'battle.role.main', 'Main'));
        if (handlePlayerPartyKo) {
          handlePlayerPartyKo({ target, reason: tr(t, 'battle.ko.venomDot', '{name} succumbed to the toxic fog...', { name: targetName }) });
        } else {
          loseToGameOver(tr(t, 'battle.ko.venomDot.generic', 'Succumbed to the toxic fog...'));
        }
      }, 800);
      return true;
    }
    return false;
  }

  function doEnemyTurnInner(): void {
    if (!isBattleActive()) return;
    const s = sr.current;
    if (!s.enemy || !s.starter) return;
    const bossState = resolveBossTurnState({
      enemy: s.enemy,
      eHp: s.eHp,
      bossTurn: s.bossTurn,
      bossCharging: s.bossCharging,
      sealedMove: s.sealedMove,
    });
    const { isBoss, phase: bp, nextBossTurn, bossEvent } = bossState;
    if (isBoss) setBossTurn(nextBossTurn);

    if (bossEvent === 'release') {
      setBossCharging(false);
      const bossName = s.enemy?.name || tr(t, 'battle.word.boss', 'Boss');
      const action = getEnemySkill(s.enemy, 0, true);
      const move = skillName(action);
      const releaseScale = s.enemy.id === 'boss_sword_god'
        ? TRAIT_BALANCE.boss.swordGodReleaseScale : TRAIT_BALANCE.boss.releaseAttackScale;
      const target = resolvePlayerTarget(s);
      const { damage: bigDmg, response, counter } = resolveResponse(s.tactics?.response,
        Math.round((s.enemy.atk || 0) * releaseScale), target === 'sub' ? s.pHpSub : s.pHp, s.enemy.id);
      setBText(tr(t, 'battle.boss.release', '{name} unleashes {move}!', { name: bossName, move }));
      sfx.play('bossBoom');
      setPhase('enemyAtk');
      launchSkill(s.enemy, action, 'main', target, bp, 500);
      effectOrchestrator.runEnemyLunge({
        safeTo: safeToIfBattleActive,
        setEAnim,
        animation: attackMotion(action),
        onStrike: () => {
          if (!isBattleActive()) return;
          const s2 = sr.current;
          const targetName = target === 'sub' ? (s2.allySub?.name || tr(t, 'battle.role.sub', 'Sub')) : (s2.starter?.name || tr(t, 'battle.role.main', 'Main'));
          if (s2.enemy !== s.enemy) return;
          const nh = applyDamageToTarget({
            s: s2,
            target,
            dmg: bigDmg,
            response, counter,
            label: `💀-${bigDmg}`,
            color: '#a855f7',
            ultimate: true,
            action,
          });
          const impact = target === 'sub' ? fxt().playerSub : fxt().playerMain;
          addP('enemy', impact.x + 20, impact.y + 20, 6);
          if (settleResponse(response, counter)) return;
          if (nh <= 0) {
            safeToIfBattleActive(() => {
              if (handlePlayerPartyKo) {
                handlePlayerPartyKo({ target, reason: tr(t, 'battle.ko.bossBreath', '{name} was knocked out by {move}...', { name: targetName, move }) });
              } else {
                loseToGameOver(tr(t, 'battle.ko.bossBreath', '{name} was knocked out by {move}...', { name: targetName, move }));
              }
            }, 800);
          } else {
            safeToIfBattleActive(() => {
              tryReturnToBattleMenu();
            }, 800);
          }
        },
      });
      return;
    }

    if (bossEvent === 'start_charge') {
      setBossCharging(true);
      sfx.play('bossCharge');
      const bossName = s.enemy?.name || tr(t, 'battle.word.boss', 'Boss');
      setBText(tr(t, 'battle.boss.charge', '{name} is preparing {move} for next turn!', { name: bossName, move: skillName(getEnemySkill(s.enemy, 0, true)) }));
      setEAnim('bossShake 0.5s ease infinite');
      continueAfterText(2000, () => {
        tryReturnToBattleMenu();
        setEAnim('');
      });
      return;
    }

    if (bossEvent === 'seal_move') {
      const sealPool = getBossSealPool(s.enemy?.id);
      const fallbackPool: readonly number[] = [0, 1, 2];
      const effectivePool: readonly number[] = sealPool.length > 0 ? sealPool : fallbackPool;
      const sealIdx = effectivePool[randInt(0, effectivePool.length - 1)] ?? 0;
      setSealedMove(sealIdx);
      sfx.play('seal');
      const sealTurns = TRAIT_BALANCE.boss.sealDurationTurns;
      setSealedTurns(sealTurns);
      const moveName = s.starter.moves?.[sealIdx]?.name || '???';
      const bossName = s.enemy?.name || tr(t, 'battle.word.boss', 'Boss');
      setBText(tr(t, 'battle.boss.sealMove', '💀 {name} sealed your "{move}"! ({turns} turns)', {
        name: bossName,
        move: moveName,
        turns: sealTurns,
      }));
      continueAfterText(1500, () => doEnemyAttack(bp));
      return;
    }

    doEnemyAttack(bp);
  }

  const s = sr.current;
  if (!s.enemy || !s.starter) return;
  if (!isBattleActive()) return;
  const isBoss = BOSS_IDS.has(s.enemy.id ?? '');

  if (isBoss && s.sealedTurns > 0) {
    const nt = s.sealedTurns - 1;
    setSealedTurns(nt);
    if (nt <= 0) setSealedMove(-1);
  }

  if (isBoss) {
    const newPhase = computeBossPhase(s.eHp, s.enemy.maxHp || 1);
    if (newPhase !== s.bossPhase) {
      setBossPhase(newPhase);
      const bossName = s.enemy?.name || tr(t, 'battle.word.boss', 'Boss');
      const phaseMsg = newPhase === 2 ? tr(t, 'battle.boss.phase2', '💀 {name} entered rage state! ATK increased!', { name: bossName })
        : newPhase === 3 ? tr(t, 'battle.boss.phase3', '💀 {name} awakened! Final stand!', { name: bossName })
          : '';
      if (phaseMsg) {
        setBText(phaseMsg);
        setEAnim('bossShake 0.5s ease');
        continueAfterText(1500, () => {
          setEAnim('');
          doEnemyTurnInner();
        });
        return;
      }
    }
  }

  // Hydra passive: regenerate 10% max HP every enemy turn.
  if (
    s.enemy.id === 'boss_hydra'
    && (s.enemy.maxHp || 0) > 0
    && (s.eHp || 0) > 0
    && (s.eHp || 0) < (s.enemy.maxHp || 0)
  ) {
    const regenRatio = Math.max(0, TRAIT_BALANCE.boss.hydraTurnRegenRatio);
    if (regenRatio > 0) {
      const regenRaw = Math.max(1, Math.round((s.enemy.maxHp || 0) * regenRatio));
      const regenApplied = Math.max(0, Math.min((s.enemy.maxHp || 0), (s.eHp || 0) + regenRaw) - (s.eHp || 0));
      if (regenApplied > 0) {
        const maxHp = s.enemy.maxHp || 0;
        setEHp((current) => Math.min(maxHp, (current || 0) + regenApplied));
        addD(`+${regenApplied}`, fxt().enemyAbove.x, fxt().enemyAbove.y, '#22c55e');
        sfx.play('heal');
        setEffMsg({ text: tr(t, 'battle.effect.hydraRegen', '☠️ Hydra Regeneration!'), color: '#22c55e' });
        safeToIfBattleActive(() => setEffMsg(null), 1500);
      }
    }
  }

  // Venom DOT: apply poison damage at the start of the enemy turn
  if (s.enemy.trait === 'venom') {
    const currentBossPhase = isBoss ? computeBossPhase(s.eHp, s.enemy.maxHp || 1) : 0;
    // Resolve a lethal tick before allowing input, without waiting for React's HP commit.
    if (applyVenomDot(currentBossPhase)) return;
    continueAfterText(1000, doEnemyTurnInner);
    return;
  }

  doEnemyTurnInner();
  } catch (err) {
    console.error('[enemyFlow] runEnemyTurn crashed:', err);
    try { setScreen('title'); commitPhase('idle'); } catch { /* last resort */ }
  }
}
