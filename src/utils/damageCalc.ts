/**
 * Pure damage calculation functions.
 * Extracted from App.jsx for testability and clarity.
 */
import { HITS_PER_LVL, MAX_MOVE_LVL, POWER_CAPS } from '../data/constants.ts';
import { BALANCE_CONFIG } from '../data/balanceConfig.ts';
import { PVP_BALANCE } from '../data/pvpBalance.ts';
import { getDualEff } from '../data/typeEffectiveness.ts';
import { randomFloat, type RandomSource } from './prng.ts';

type MoveLite = {
  basePower: number;
  growth: number;
  type: string;
  type2?: string;
};

type EnemyLite = {
  mType?: string;
  mType2?: string;
};

const DAMAGE_BALANCE = BALANCE_CONFIG.damage;

/**
 * Compute effective power of a move at its current level.
 */
export function movePower(move: MoveLite, lvl: number, idx: number): number {
  return Math.min(move.basePower + (lvl - 1) * move.growth, POWER_CAPS[idx]);
}

/** Resolve ties in favour of the primary element, including against dual-type enemies. */
function matchup(move: MoveLite, enemy: EnemyLite | null) {
  const primary = getDualEff(move.type, enemy?.mType, enemy?.mType2);
  if (move.type2 && enemy) {
    const secondary = getDualEff(move.type2, enemy.mType, enemy.mType2);
    if (secondary > primary) return { attackType: move.type2, eff: secondary };
  }
  return { attackType: move.type, eff: primary };
}

export function bestAttackType(move: MoveLite, enemy: EnemyLite | null): string {
  return matchup(move, enemy).attackType;
}

export function bestEffectiveness(move: MoveLite, enemy: EnemyLite | null): number {
  return matchup(move, enemy).eff;
}

/** PvP uses level-one power and a smaller matchup bonus than adventure. */
export function previewPvpMove(move: MoveLite, idx: number, defenderType?: string | null) {
  const eff = bestEffectiveness(move, defenderType ? { mType: defenderType } : null);
  const scale = PVP_BALANCE.effectScale;
  return { basePow: movePower(move, 1, idx), eff,
    effectScale: eff > 1 ? scale.strong : eff < 1 ? scale.weak : scale.neutral };
}

/** Power on the next correct answer, including exactly one possible level-up. No dice rolls. */
export function previewMove(move: MoveLite, enemy: EnemyLite | null, idx: number, level: number, hits = 0) {
  const atCap = level >= MAX_MOVE_LVL || move.basePower + level * move.growth > POWER_CAPS[idx];
  const threshold = HITS_PER_LVL * level;
  const levelsUp = !atCap && hits + 1 >= threshold;
  const hitLevel = level + Number(levelsUp);
  return {
    ...matchup(move, enemy), atCap, levelsUp, hitLevel,
    pow: movePower(move, hitLevel, idx),
    nextHits: levelsUp ? 0 : hits + 1,
    progressPct: threshold > 0 ? (hits % threshold) / threshold * 100 : 0,
  };
}

type AttackDamageParams = {
  basePow: number;
  random?: RandomSource;
  streak: number;
  stageBonus: number;
  effMult: number;
  /** Challenge modifier 的 combo 加成倍率（>1 讓連擊更有利） */
  comboScaleMult?: number;
};

/**
 * Calculate raw damage for a correct-answer attack.
 */
export function calcAttackDamage({ basePow, streak, stageBonus, effMult, comboScaleMult = 1, random }: AttackDamageParams): number {
  let dmg = Math.round(basePow * randomFloat(
    DAMAGE_BALANCE.playerAttackVariance.min,
    DAMAGE_BALANCE.playerAttackVariance.max, random,
  ));
  // Streak bonus (scaled by challenge modifier)
  if (streak >= DAMAGE_BALANCE.streak.high.threshold) {
    const highMult = 1 + (DAMAGE_BALANCE.streak.high.multiplier - 1) * comboScaleMult;
    dmg = Math.round(dmg * highMult);
  } else if (streak >= DAMAGE_BALANCE.streak.medium.threshold) {
    const medMult = 1 + (DAMAGE_BALANCE.streak.medium.multiplier - 1) * comboScaleMult;
    dmg = Math.round(dmg * medMult);
  }
  // Evolution stage bonus
  dmg = Math.round(dmg * (1 + stageBonus * DAMAGE_BALANCE.stageBonusPerStage));
  // Type effectiveness
  dmg = Math.round(dmg * effMult);
  return dmg;
}

/**
 * Calculate enemy attack damage against the player.
 */
export function calcEnemyDamage(atkStat: number, defEff: number, random?: RandomSource): number {
  const raw = Math.round(atkStat * randomFloat(
    DAMAGE_BALANCE.enemyAttackVariance.min,
    DAMAGE_BALANCE.enemyAttackVariance.max, random,
  ));
  return Math.round(raw * defEff);
}

/**
 * Calculate freeze chance for water/ice-type player.
 * Risky moves get a flat bonus (rewards ice-tiger for not having dark coverage).
 */
export function freezeChance(moveLvl: number, risky?: boolean): number {
  const base = DAMAGE_BALANCE.freezeChance.base + moveLvl * DAMAGE_BALANCE.freezeChance.perMoveLevel;
  return risky ? base + DAMAGE_BALANCE.freezeChance.riskyBonus : base;
}
