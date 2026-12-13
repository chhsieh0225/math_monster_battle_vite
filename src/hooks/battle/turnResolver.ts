import { PLAYER_MAX_HP, ULTIMATE_COST } from '../../data/constants.ts';
import { BOSS_IDS } from '../../data/monsterConfigs.ts';
import { BALANCE_CONFIG } from '../../data/balanceConfig.ts';
import { PVP_BALANCE } from '../../data/pvpBalance.ts';
import { getEff } from '../../data/typeEffectiveness.ts';
import {
  bestEffectiveness,
  calcAttackDamage,
  calcEnemyDamage,
  movePower,
  previewMove,
  freezeChance,
} from '../../utils/damageCalc.ts';
import type { BossTactic } from '../../types/battle';
import { applyBossDamageReduction } from '../../utils/bossDamage.ts';
import { planMoveTactics, getShadowWard, getShadowWardMax, hitShadowWard, type TacticState, type ResponseKind } from '../../utils/combatTactics.ts';
import { canVaryPersonalityMoves, createEnemyBehaviorState, personalityMoveKey, planPersonalityHit, type EnemyBehaviorState } from '../../data/enemyPersonalities.ts';
import { createEnemySkillState, getEnemySkill, canDisruptEnemySkill, resolveEnemySkillImpact, enemySkillHealing, type EnemySkill, type EnemySkillState } from '../../data/enemySkills.ts';
import { canChooseBossTactic, getBossTacticProfile, computeBossPhase, decideBossTurnEvent } from '../../utils/turnFlow.ts';
import { random as prngRandom } from '../../utils/prng.ts';
import { getBattlefieldState, battlefieldSafeMove, battlefieldResponse, type BattlefieldState } from '../../data/battlefields.ts';

/** Only selected landed hits resonate. No extra hit, damage-over-time or new random roll. */
export function resolveBattlefieldStrike(field: BattlefieldState | null, damage: number, type: string, index: number, safeIndex = 0, type2?: string) {
  const response = battlefieldResponse(field, type, index, safeIndex, type2);
  const base = Number.isFinite(damage) ? Math.max(0, Math.round(damage)) : 0;
  if (base <= 0) return { damage: base, delta: 0, heal: 0, response: 'calm' as const };
  const amount = Math.min(3, Math.round(base * .06));
  const delta = response === 'power' ? amount : response === 'dampened' ? -Math.min(base - 1, amount) : 0;
  return { damage: base + delta, delta, heal: response === 'heal' ? 2 : 0, response };
}

type ChanceFn = (probability: number) => boolean;
type RandomFn = () => number;

type EntityLike = {
  id?: string;
  maxHp?: number;
  atk?: number;
  mType?: string;
  mType2?: string;
  trait?: string;
  personality?: { id?: string; incomingDamageScale?: number; critChanceBonus?: number; critDamageBonus?: number };
};

type MoveLike = {
  basePower: number;
  growth: number;
  type: string;
  type2?: string;
  risky?: boolean;
};

type CritProfile = {
  critChanceBonus?: number;
  critDamageBonus?: number;
  antiCritRate?: number;
  antiCritDamage?: number;
};

type CritTuningConfig = {
  chance?: number;
  riskyBonus?: number;
  minChance?: number;
  maxChance?: number;
  multiplier?: number;
  maxAntiCritDamage?: number;
  byType?: Readonly<Record<string, CritProfile>>;
};

type BossTurnParams = {
  enemy?: EntityLike | null;
  eHp: number;
  bossTurn: number;
  bossCharging: boolean;
  sealedMove: number;
};

type BossTurnState = {
  isBoss: boolean;
  phase: number;
  nextBossTurn: number;
  bossEvent: string;
};

type EnemyPrimaryStrikeParams = {
  random?: RandomFn;
  enemy?: EntityLike | null;
  enemyHp: number;
  starterType?: string;
  bossPhase: number;
  chance: ChanceFn;
};

type EnemyPrimaryStrikeResult = {
  trait: string | null;
  scaledAtk: number;
  isBlaze: boolean;
  isCrit: boolean;
  critChance: number;
  critMultiplier: number;
  antiCritRate: number;
  antiCritDamage: number;
  defEff: number;
  dmg: number;
};

type EnemyAssistStrikeParams = {
  random?: RandomFn;
  enemySub?: EntityLike | null;
  starterType?: string;
  atkScale?: number;
  damageCap?: number;
};

type EnemyAssistStrikeResult = {
  scaledAtk: number;
  defEff: number;
  dmg: number;
};

type PlayerStrikeParams = {
  move: MoveLike;
  enemy?: EntityLike | null;
  moveIdx: number;
  moveLvl: number;
  hits?: number;
  random?: RandomFn;
  streak: number;
  stageBonus: number;
  cursed: boolean;
  starterType?: string;
  playerHp: number;
  attackerMaxHp?: number;
  bossPhase: number;
  collectionDamageScale?: number;
  getCollectionDamageScale?: (attackType: string) => number;
  challengeDamageMult?: number;
  challengeComboMult?: number;
  chance?: ChanceFn | null;
};

type PlayerStrikeResult = {
  preview: ReturnType<typeof previewMove>;
  pow: number;
  eff: number;
  dmg: number;
  isFortress: boolean;
  wasCursed: boolean;
  braveActive: boolean;
  isCrit: boolean;
  critChance: number;
  critMultiplier: number;
  antiCritRate: number;
  antiCritDamage: number;
  masteryBoost?: { damageType: string; bonusPct: number };
};

type RiskySelfDamageParams = {
  move: MoveLike;
  moveLvl: number;
  moveIdx: number;
};

type PvpStrikeParams = {
  move?: MoveLike | null;
  moveIdx?: number | null;
  attackerType?: string;
  defenderType?: string | null;
  attackerHp?: number;
  attackerMaxHp?: number;
  firstStrike?: boolean;
  random?: RandomFn;
  critRandom?: RandomFn | null;
};

type PvpStrikeResult = {
  basePow: number;
  eff: number;
  dmg: number;
  variance: number;
  heal: number;
  isCrit: boolean;
  critChance: number;
  critMultiplier: number;
  antiCritRate: number;
  antiCritDamage: number;
  passiveLabel: string;
  passiveLabelKey: string;
  passiveLabelFallback: string;
};

type ResolveCritOutcomeParams = {
  attackerType?: string | null;
  defenderType?: string | null;
  isRisky?: boolean;
  baseConfig?: CritTuningConfig | null;
  byType?: Readonly<Record<string, CritProfile>> | null;
  random?: RandomFn | null;
  chanceFn?: ChanceFn | null;
  chanceFloor?: number;
  multiplierFloor?: number;
  chanceBonus?: number;
  damageBonus?: number;
};

type CritOutcome = {
  isCrit: boolean;
  critChance: number;
  critMultiplier: number;
  antiCritRate: number;
  antiCritDamage: number;
  critScale: number;
};

const PVP = PVP_BALANCE;
const TRAIT_BALANCE = BALANCE_CONFIG.traits;
const GLOBAL_CRIT = BALANCE_CONFIG.crit;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hasOwnKey<T extends object>(obj: T, key: string): key is Extract<keyof T, string> {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function normalizeLegacyTypeKey(typeKey: string): string {
  // Backward compatibility: historical "sweet" was renamed to "dream".
  return typeKey === 'sweet' ? 'dream' : typeKey;
}

function getPvpTypeScale(typeKey: string): number {
  return hasOwnKey(PVP.typeScale, typeKey) ? PVP.typeScale[typeKey] : 1;
}

function getPvpSkillScale(typeKey: string, moveSlot: number): number {
  if (!hasOwnKey(PVP.skillScaleByType, typeKey)) return 1;
  return PVP.skillScaleByType[typeKey][moveSlot] ?? 1;
}

function getPvpPassiveScale(typeKey: string): number {
  return hasOwnKey(PVP.passiveScaleByType, typeKey) ? PVP.passiveScaleByType[typeKey] : 1;
}

function resolveCritOutcome({
  attackerType,
  defenderType,
  isRisky = false,
  baseConfig,
  byType,
  random = prngRandom,
  chanceFn = null,
  chanceFloor = 0,
  multiplierFloor = 1,
  chanceBonus = 0,
  damageBonus = 0,
}: ResolveCritOutcomeParams): CritOutcome {
  const attackerTypeKey = normalizeLegacyTypeKey(attackerType ?? '');
  const defenderTypeKey = normalizeLegacyTypeKey(defenderType ?? '');
  const attackerCritProfile = byType?.[attackerTypeKey] || {};
  const defenderCritProfile = byType?.[defenderTypeKey] || {};

  const baseCritChance = baseConfig?.chance ?? 0;
  const riskyCritBonus = isRisky ? (baseConfig?.riskyBonus ?? 0) : 0;
  const typeCritChanceBonus = attackerCritProfile.critChanceBonus ?? 0;
  const antiCritRate = defenderCritProfile.antiCritRate ?? 0;
  const minCritChance = baseConfig?.minChance ?? 0;
  const maxCritChance = baseConfig?.maxChance ?? 1;
  const cappedCritChance = Math.min(
    maxCritChance,
    Math.max(minCritChance, baseCritChance + riskyCritBonus + typeCritChanceBonus + chanceBonus - antiCritRate),
  );
  const critChance = clamp(Math.max(cappedCritChance, chanceFloor), 0, 1);
  const isCrit = typeof chanceFn === 'function'
    ? chanceFn(critChance)
    : clamp(random?.() ?? prngRandom(), 0, 1) < critChance;

  const maxAntiCritDamage = clamp(baseConfig?.maxAntiCritDamage ?? 0.95, 0, 0.95);
  const antiCritDamage = clamp(defenderCritProfile.antiCritDamage ?? 0, 0, maxAntiCritDamage);
  const typeCritDamageBonus = attackerCritProfile.critDamageBonus ?? 0;
  const rawCritMultiplier = (baseConfig?.multiplier ?? 1) + typeCritDamageBonus + damageBonus;
  const critMultiplier = Math.max(multiplierFloor, rawCritMultiplier * (1 - antiCritDamage));

  return {
    isCrit,
    critChance,
    critMultiplier,
    antiCritRate,
    antiCritDamage,
    critScale: isCrit ? critMultiplier : 1,
  };
}

export function resolveBossTurnState({
  enemy,
  eHp,
  bossTurn,
  bossCharging,
  sealedMove,
}: BossTurnParams): BossTurnState {
  const isBoss = enemy != null && BOSS_IDS.has(enemy.id ?? '');
  if (!isBoss || !enemy) {
    return {
      isBoss: false,
      phase: 0,
      nextBossTurn: bossTurn,
      bossEvent: 'attack',
    };
  }

  const phase = computeBossPhase(eHp, enemy.maxHp);
  const nextBossTurn = bossTurn + 1;
  const bossEvent = decideBossTurnEvent({
    isBoss: true,
    bossCharging,
    turnCount: nextBossTurn,
    bossPhase: phase,
    sealedMove,
    enemyId: enemy.id,
  });

  return {
    isBoss: true,
    phase,
    nextBossTurn,
    bossEvent,
  };
}

export function resolveEnemyPrimaryStrike({
  enemy,
  enemyHp,
  starterType,
  bossPhase,
  chance,
  random,
}: EnemyPrimaryStrikeParams): EnemyPrimaryStrikeResult {
  const trait = enemy?.trait || null;
  const atkMult = bossPhase >= 3
    ? TRAIT_BALANCE.boss.phase3AttackMultiplier
    : bossPhase >= 2
      ? TRAIT_BALANCE.boss.phase2AttackMultiplier
      : 1.0;
  let scaledAtk = Math.round((enemy?.atk || 0) * atkMult);

  const isBlaze = trait === 'blaze'
    && enemyHp <= (enemy?.maxHp || 0) * TRAIT_BALANCE.enemy.blazeHpThreshold;
  if (isBlaze) scaledAtk = Math.round(scaledAtk * TRAIT_BALANCE.enemy.blazeAttackMultiplier);

  const berserkChanceFloor = trait === 'berserk'
    ? TRAIT_BALANCE.enemy.berserkCritChanceFloor
    : 0;
  const berserkMultiplierFloor = trait === 'berserk'
    ? TRAIT_BALANCE.enemy.berserkCritMultiplierFloor
    : 1;
  const crit = resolveCritOutcome({
    attackerType: enemy?.mType,
    defenderType: starterType,
    baseConfig: GLOBAL_CRIT.pve?.enemy,
    byType: GLOBAL_CRIT.byType,
    chanceFn: chance,
    chanceFloor: berserkChanceFloor,
    multiplierFloor: berserkMultiplierFloor,
    chanceBonus: enemy?.personality?.critChanceBonus ?? 0,
    damageBonus: enemy?.personality?.critDamageBonus ?? 0,
  });
  // For dual-type attackers, use the type with better effectiveness
  const eff1 = getEff(enemy?.mType, starterType);
  const eff2 = enemy?.mType2 ? getEff(enemy.mType2, starterType) : 0;
  const defEff = Math.max(eff1, eff2 || eff1);
  const base = calcEnemyDamage(scaledAtk, defEff, random);
  const dmg = Math.max(0, Math.round(base * crit.critScale));

  return {
    trait,
    scaledAtk,
    isBlaze,
    isCrit: crit.isCrit,
    critChance: crit.critChance,
    critMultiplier: crit.critMultiplier,
    antiCritRate: crit.antiCritRate,
    antiCritDamage: crit.antiCritDamage,
    defEff,
    dmg,
  };
}

export function resolveEnemyAssistStrike({
  enemySub,
  random,
  starterType,
  atkScale = TRAIT_BALANCE.enemy.assistAttackScale,
  damageCap = TRAIT_BALANCE.enemy.assistAttackCap,
}: EnemyAssistStrikeParams): EnemyAssistStrikeResult {
  const scaledAtk = Math.max(1, Math.round((enemySub?.atk || 0) * atkScale));
  const defEff = getEff(enemySub?.mType, starterType);
  let dmg = calcEnemyDamage(scaledAtk, defEff, random);
  if (Number.isFinite(damageCap)) dmg = Math.min(dmg, damageCap);

  return {
    scaledAtk,
    defEff,
    dmg,
  };
}

export function resolveResponse(response: ResponseKind | null | undefined, damage: number, hp: number, enemyId?: string) {
  if (!response || damage <= 0) return { damage, counter: 0, response: null };
  const rule = BALANCE_CONFIG.tactics.response[response];
  const reduced = Math.max(1, Math.round(damage * (1 - rule.reduction)));
  const counter = hp > reduced ? applyBossDamageReduction(rule.counter, enemyId) : 0;
  return { damage: reduced, counter, response };
}

export function planEnemyImpact(input: EnemyPrimaryStrikeParams & {
  response?: ResponseKind | null;
  enemy: EntityLike; action: EnemySkill; disrupted: boolean; targetHp: number; personalityScale: number;
}) {
  const { enemy, action, disrupted, enemyHp, targetHp, starterType, chance, personalityScale } = input;
  const strike = resolveEnemyPrimaryStrike(input);
  const { player, enemy: traits } = TRAIT_BALANCE;
  const raw = Math.max(0, Math.round(strike.dmg * personalityScale));
  const wall = starterType === 'steel' && raw > 0 ? Math.max(1, Math.round(raw * player.steelWallDamageScale)) : raw;
  const boss = BOSS_IDS.has(enemy.id ?? '');
  const impact = boss ? { damage: wall, heal: 0 }
    : resolveEnemySkillImpact(action, disrupted, wall, targetHp, enemyHp, enemy.maxHp ?? 0);
  const { damage, response, counter: guaranteed } = resolveResponse(input.response, impact.damage, targetHp, enemy.id);
  const heal = !boss && damage < impact.damage
    ? enemySkillHealing(action, disrupted, damage, targetHp, enemyHp, enemy.maxHp ?? 0) : impact.heal;
  const alive = targetHp > damage;
  // A readied riposte replaces the passive roll, never a second counter.
  const counter = !guaranteed && alive && starterType === 'steel' && chance(player.steelCounterChance)
    ? applyBossDamageReduction(Math.min(Math.round(damage * player.steelCounterScale),
      Math.round(player.steelCounterCap) || Infinity), enemy.id) : guaranteed;
  const survives = alive && enemyHp + heal > counter;
  return {
    ...strike, damage, heal, response, steelWall: wall < raw, counter,
    curse: survives && strike.trait === 'curse' && chance(traits.curseApplyChance),
    swift: survives && strike.trait === 'swift' && chance(traits.swiftExtraAttackChance),
  };
}

export function resolvePlayerStrike({
  move,
  enemy,
  moveIdx,
  moveLvl,
  hits,
  random,
  streak,
  stageBonus,
  cursed,
  starterType,
  playerHp,
  attackerMaxHp = PLAYER_MAX_HP,
  bossPhase,
  collectionDamageScale: scale = 1,
  getCollectionDamageScale,
  challengeDamageMult = 1,
  challengeComboMult = 1,
  chance = null,
}: PlayerStrikeParams, preview = previewMove(move, enemy ?? null, moveIdx, moveLvl, hits)): PlayerStrikeResult {
  const { pow, eff, attackType } = preview;

  let dmg = calcAttackDamage({
    basePow: pow,
    random,
    streak,
    stageBonus,
    effMult: eff,
    comboScaleMult: challengeComboMult,
  });

  const isFortress = enemy?.trait === 'fortress';
  if (isFortress) dmg = Math.round(dmg * TRAIT_BALANCE.player.fortressDamageScale);

  const isFortify = enemy?.trait === 'fortify';
  if (isFortify) dmg = Math.round(dmg * TRAIT_BALANCE.player.fortifyDamageScale);

  const wasCursed = !!cursed;
  if (wasCursed) dmg = Math.round(dmg * TRAIT_BALANCE.player.cursedDamageScale);

  const maxHpForBrave = Math.max(1, attackerMaxHp);
  const braveActive = starterType === 'light' && playerHp < maxHpForBrave;
  if (braveActive) {
    const braveMult = 1 + ((maxHpForBrave - playerHp) / maxHpForBrave) * TRAIT_BALANCE.player.braveMaxBonus;
    dmg = Math.round(dmg * braveMult);
  }
  const collectionDamageScale = getCollectionDamageScale ? Math.max(1, getCollectionDamageScale(attackType)) : scale;
  const clampedCollectionScale = Number.isFinite(collectionDamageScale) && collectionDamageScale > 0
    ? collectionDamageScale
    : 1;
  if (clampedCollectionScale !== 1) {
    dmg = Math.round(dmg * clampedCollectionScale);
  }

  const clampedChallengeMult = Number.isFinite(challengeDamageMult) && challengeDamageMult > 0
    ? challengeDamageMult
    : 1;
  if (clampedChallengeMult !== 1) {
    dmg = Math.round(dmg * clampedChallengeMult);
  }

  if (bossPhase >= 3) dmg = Math.round(dmg * TRAIT_BALANCE.player.bossPhase3DamageScale);
  const crit = resolveCritOutcome({
    attackerType: attackType,
    random,
    defenderType: enemy?.mType,
    isRisky: !!move.risky,
    baseConfig: GLOBAL_CRIT.pve?.player,
    byType: GLOBAL_CRIT.byType,
    chanceFn: chance,
  });
  dmg = Math.max(0, Math.round(dmg * crit.critScale));

  const masteryBoost = clampedCollectionScale > 1
    ? { damageType: attackType, bonusPct: Math.round((clampedCollectionScale - 1) * 100) }
    : undefined;

  return {
    preview,
    pow,
    eff,
    dmg,
    isFortress,
    wasCursed,
    braveActive,
    isCrit: crit.isCrit,
    critChance: crit.critChance,
    critMultiplier: crit.critMultiplier,
    antiCritRate: crit.antiCritRate,
    antiCritDamage: crit.antiCritDamage,
    masteryBoost,
  };
}

type PlayerImpactInput = PlayerStrikeParams & {
  enemy: EntityLike & { maxHp: number; lvl?: number; isEvolved?: boolean };
  move: MoveLike & { name: string };
  starter: { id?: string; type: string; moves?: { risky?: boolean }[] };
  chance: ChanceFn;
  attackerMaxHp: number;
  state: {
    battleMode?: string; eHp: number; bossTurn?: number; bossCharging: boolean;
    shadowShieldCD: number; furyRegenUsed: boolean; burnStack: number; tideStack?: number;
    staticStack: number; shattered: boolean; enemyExposed?: boolean; sealedMove?: number; charge?: number;
    enemyBehavior?: EnemyBehaviorState; enemySkillState?: EnemySkillState;
    tactics?: TacticState;
    q: { bossTactic?: BossTactic } | null;
  };
};

/** Compute once, before windup. No timers, UI writes, sound or mutation of the battle snapshot. */
export function planPlayerImpact(input: PlayerImpactInput) {
  const { state: s, move, enemy, starter, chance } = input;
  const preview = previewMove(move, enemy, input.moveIdx, input.moveLvl, input.hits);
  const link = planMoveTactics(starter.id, input.moveIdx, preview.hitLevel, s);
  const strike = resolvePlayerStrike(link.cleanse ? { ...input, cursed: false } : input, preview);
  const { hitLevel } = strike.preview;
  const { player, boss } = TRAIT_BALANCE;
  if (enemy.trait === 'phantom' && chance(player.phantomDodgeChance)) {
    return { strike, outcome: 'miss' as const };
  }

  const parried = enemy.id === 'boss_sword_god' && chance(boss.swordParryChance);
  const mode = s.battleMode;
  const wasBossCharging = canChooseBossTactic({ battleMode: mode, enemyId: enemy.id, bossCharging: s.bossCharging });
  // A charge may be cancelled mid-flight. Both variants share the same rolls.
  let freezeResult: boolean | undefined;
  const freezeRoll = () => freezeResult ??= chance(freezeChance(hitLevel, starter.type === 'ice' && move.risky));
  const normal = resolvePlayerContact(input, strike, link, parried, false, freezeRoll);
  return { strike, normal, charged: wasBossCharging ? resolvePlayerContact(input, strike, link, parried, true, freezeRoll) : null,
    outcome: strike.isCrit ? 'critical' as const : 'hit' as const };
}

function resolvePlayerContact(input: PlayerImpactInput, strike: PlayerStrikeResult, link: ReturnType<typeof planMoveTactics>, parried: boolean,
  wasBossCharging: boolean, freezeRoll: () => boolean) {
  const { state: s, move, enemy, starter, moveIdx, playerHp, attackerMaxHp } = input;
  const { hitLevel } = strike.preview;
  const { player, boss } = TRAIT_BALANCE;
  const mode = s.battleMode;
  const profile = getBossTacticProfile(wasBossCharging ? s.q?.bossTactic : undefined);
  const hadOpening = Boolean(s.enemyExposed);
  const { fireTactic, fire: tactics, element: elementTactic, nature } = link;
  const scaled = strike.dmg * tactics.damageScale * (elementTactic?.powerScale ?? nature?.powerScale ?? 1);
  let damage = Math.max(1, Math.round((scaled + link.bonusDamage) * profile.damageScale));

  const ward = getShadowWard(enemy.id, mode, s.shadowShieldCD, s.eHp, enemy.maxHp);
  if (ward) damage = Math.max(1, Math.round(damage * ward.damageScale));
  if (parried) damage = Math.max(1, Math.round(damage * boss.swordParryScale));
  damage = Math.max(1, Math.round(damage * (enemy.personality?.incomingDamageScale ?? 1)));
  const behavior = s.enemyBehavior ?? createEnemyBehaviorState();
  const personalityHit = planPersonalityHit({
    enemy, hp: s.eHp, state: behavior.main, battleMode: mode,
    moveKey: personalityMoveKey(starter, moveIdx), moveName: move.name,
    canVary: canVaryPersonalityMoves(starter.moves, s.sealedMove, (s.charge ?? 0) >= ULTIMATE_COST),
  });
  if (personalityHit) damage = Math.max(1, Math.round(damage * personalityHit.damageScale));

  const skillState = s.enemySkillState ?? createEnemySkillState();
  const field = getBattlefieldState(enemy.id, mode, s.bossTurn, skillState.main.turn, input.bossPhase);
  const base = applyBossDamageReduction(damage, enemy.id);
  const fieldHit = resolveBattlefieldStrike(field, base, move.type, moveIdx, battlefieldSafeMove(s.sealedMove), move.type2);
  const disrupted = fieldHit.damage > 0 && canDisruptEnemySkill(enemy, skillState.main, moveIdx, strike.eff, mode);
  const prepared = disrupted ? getEnemySkill(enemy, skillState.main.turn) : null;

  // Secondary effects never amplify the battlefield bonus.
  const shatterScale = nature?.shatterScale ?? 1;
  const shatterDmg = s.shattered && shatterScale > 0 ? applyBossDamageReduction(Math.min(
    Math.round(base * player.iceShatterBonusRatio * shatterScale),
    Math.round(player.iceShatterBonusCap * shatterScale),
  ), enemy.id) : 0;
  let afterHp = Math.max(0, s.eHp - fieldHit.damage - shatterDmg);
  const burn = fireTactic ? tactics.nextBurn : starter.type === 'fire' && afterHp > 0
    ? Math.min(s.burnStack + 1, player.burnMaxStacks) : null;
  const burnDmg = starter.type === 'fire' && afterHp > 0 && burn
    ? applyBossDamageReduction(burn * player.burnPerStackDamage, enemy.id) : 0;
  afterHp = Math.max(0, afterHp - burnDmg);
  const rootDmg = afterHp > 0 ? applyBossDamageReduction(link.rootDamage, enemy.id) : 0;
  afterHp = Math.max(0, afterHp - rootDmg);

  const missing = playerHp > 0 ? Math.max(0, attackerMaxHp - playerHp) : 0;
  const fieldHeal = Math.min(missing, fieldHit.heal);
  const innateHeal = Math.min(missing - fieldHeal, starter.type === 'grass'
    ? nature?.heal ?? player.grassHealPerMoveLevel * hitLevel : link.tideHeal);
  const ice = starter.type === 'ice';
  const willFreeze = afterHp > 0 && (ice || starter.type === 'water') && Boolean(
    elementTactic?.guaranteedFreeze || nature?.guaranteedFreeze
    || ((nature?.allowFreezeRoll ?? true) && freezeRoll()),
  );
  const staticStack = elementTactic?.kind === 'electric' ? elementTactic.next
    : starter.type === 'electric' && afterHp > 0 ? Math.min(s.staticStack + 1, player.staticMaxStacks) : null;
  const discharge = elementTactic?.dischargeDamage
    ?? (staticStack === player.staticMaxStacks ? player.staticDischargeDamage : 0);
  const staticDmg = afterHp > 0 && staticStack !== null ? applyBossDamageReduction(discharge, enemy.id) : 0;
  afterHp = Math.max(0, afterHp - staticDmg);

  const furyHeal = enemy.id === 'boss_crazy_dragon' && !s.furyRegenUsed
    && afterHp > 0 && afterHp < enemy.maxHp * boss.furyRegenThreshold
    ? Math.min(enemy.maxHp - afterHp, Math.round(enemy.maxHp * boss.furyRegenHealRatio)) : 0;
  afterHp += furyHeal;
  const nextWard = ward?.open ? getShadowWardMax(afterHp, enemy.maxHp)
    : ward ? hitShadowWard(ward, link.wardBreak) : null;
  const counterDmg = wasBossCharging && profile.counterRatio > 0 && fieldHit.damage > 0
    ? Math.max(1, Math.round(fieldHit.damage * profile.counterRatio)) : 0;
  const reflectDmg = enemy.trait === 'counter' && afterHp > 0 ? Math.round(strike.dmg * player.counterReflectRatio) : 0;

  return {
    wasBossCharging, counterDmg, reflectDmg, link, rootDmg, hadOpening,
    ward, nextWard, parried, personalityHit, behavior, field, fieldHit, fieldHeal, innateHeal,
    prepared, skillState, shatterDmg, burn, burnDmg, staticDmg, nextStatic: staticDmg > 0 ? 0 : staticStack,
    willFreeze, markFrost: afterHp > 0 && Boolean(nature?.nextShattered || (willFreeze && ice && nature?.kind !== 'tiger')),
    furyHeal, afterHp,
  };
}

export function resolveRiskySelfDamage({ move, moveLvl, moveIdx }: RiskySelfDamageParams): number {
  return Math.round(movePower(move, moveLvl, moveIdx) * TRAIT_BALANCE.player.riskySelfDamageScale);
}

export function resolvePvpStrike({
  move,
  moveIdx,
  attackerType,
  defenderType,
  attackerHp = PLAYER_MAX_HP,
  attackerMaxHp = PLAYER_MAX_HP,
  firstStrike = false,
  random = Math.random,
  critRandom = null,
}: PvpStrikeParams): PvpStrikeResult {
  if (!move || moveIdx == null) {
    return {
      basePow: 0,
      eff: 1,
      dmg: 0,
      variance: 1,
      heal: 0,
      isCrit: false,
      critChance: 0,
      critMultiplier: 1,
      antiCritRate: 0,
      antiCritDamage: 0,
      passiveLabel: '',
      passiveLabelKey: '',
      passiveLabelFallback: '',
    };
  }

  const moveSlot = moveIdx;
  const attackerTypeKey = attackerType ?? '';
  const defenderTypeKey = defenderType ?? '';

  const basePow = movePower(move, 1, moveSlot);
  const eff = bestEffectiveness(move, defenderType ? { mType: defenderType } : null);
  const effectScale = eff > 1
    ? PVP.effectScale.strong
    : eff < 1
      ? PVP.effectScale.weak
      : PVP.effectScale.neutral;

  const rand01 = Math.max(0, Math.min(1, random()));
  const variance = PVP.varianceMin
    + rand01 * (PVP.varianceMax - PVP.varianceMin);
  const slotScale = PVP.moveSlotScale[moveSlot] ?? 1;
  const typeScale = getPvpTypeScale(attackerTypeKey);
  const skillScale = getPvpSkillScale(attackerTypeKey, moveSlot);
  const passiveScale = getPvpPassiveScale(attackerTypeKey);
  const riskyScale = move.risky ? PVP.riskyScale : 1;
  const hpRatio = attackerMaxHp > 0
    ? Math.max(0, Math.min(1, attackerHp / attackerMaxHp))
    : 1;
  const lightComebackBonus = attackerTypeKey === 'light'
    ? (1 - hpRatio) * (PVP.lightComeback?.maxBonus ?? 0)
    : 0;
  const comebackScale = 1 + lightComebackBonus;
  const firstStrikeScale = firstStrike ? (PVP.firstStrikeScale ?? 1) : 1;
  const critRoller = typeof critRandom === 'function' ? critRandom : random;
  const crit = resolveCritOutcome({
    attackerType: attackerTypeKey,
    defenderType: defenderTypeKey,
    isRisky: !!move.risky,
    baseConfig: PVP.crit,
    byType: PVP.crit?.byType || GLOBAL_CRIT.byType,
    random: critRoller,
  });

  const rawDamage = basePow
    * PVP.baseScale
    * variance
    * slotScale
    * typeScale
    * skillScale
    * passiveScale
    * comebackScale
    * firstStrikeScale
    * effectScale
    * riskyScale
    * crit.critScale;
  const dmg = Math.max(
    PVP.minDamage,
    Math.min(PVP.maxDamage, Math.round(rawDamage)),
  );

  const heal = attackerTypeKey === 'grass'
    ? Math.min(
      PVP.grassSustain.healCap,
      Math.max(0, Math.round(dmg * PVP.grassSustain.healRatio)),
    )
    : 0;
  const passiveLabelKey = attackerTypeKey === 'light' && lightComebackBonus >= 0.06
    ? 'battle.pvp.note.lightCourage'
    : attackerTypeKey === 'grass' && heal > 0
      ? 'battle.pvp.note.grassSustain'
      : '';
  const passiveLabelFallback = passiveLabelKey === 'battle.pvp.note.lightCourage'
    ? '🦁 Courage Heart'
    : passiveLabelKey === 'battle.pvp.note.grassSustain'
      ? '🌿 Life Sustain'
      : '';

  return {
    basePow,
    eff,
    dmg,
    variance,
    heal,
    isCrit: crit.isCrit,
    critChance: crit.critChance,
    critMultiplier: crit.critMultiplier,
    antiCritRate: crit.antiCritRate,
    antiCritDamage: crit.antiCritDamage,
    passiveLabel: passiveLabelFallback,
    passiveLabelKey,
    passiveLabelFallback,
  };
}
