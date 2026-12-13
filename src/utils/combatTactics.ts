import { BALANCE_CONFIG } from '../data/balanceConfig.ts';
import { MAX_MOVE_LVL, ULTIMATE_COST } from '../data/constants.ts';
import { computeBossPhase } from './turnFlow.ts';

export type FireTactic = 'kindle' | 'breach' | 'detonate' | 'finisher';
const FIRE_TACTICS: readonly FireTactic[] = ['kindle', 'breach', 'detonate', 'finisher'];
const TACTICS = BALANCE_CONFIG.tactics;

function boundedStacks(value: number, max: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0;
}

/** Charge belongs to an answer. Elemental resources belong to a landed hit. */
export function nextCharge(charge: number, ultimate: boolean, opener: boolean): number {
  if (ultimate) return 0;
  const before = boundedStacks(charge, ULTIMATE_COST);
  return Math.min(ULTIMATE_COST, before + (opener && !before ? 2 : 1));
}

export type ResponseKind = keyof typeof TACTICS.response;
export type TacticState = Readonly<{
  roots: number;
  seal: boolean;
  stance: boolean;
  response: ResponseKind | null;
}>;

export const EMPTY_TACTICS: TacticState = Object.freeze({ roots: 0, seal: false, stance: false, response: null });

/** Grass and tiger reuse the existing party opening and enemy frost mark. */
export function planNatureTactic(id: string | undefined, mode: string | undefined, index: number,
  level = 1, exposed = false, shattered = false) {
  if (mode === 'pvp' || (id !== 'grass' && id !== 'tiger') || !Number.isInteger(index) || index < 0 || index > 3) return null;
  const grass = id === 'grass';
  const healScale = index === 0 ? TACTICS.grass.leafHealScale : index === 3 ? TACTICS.grass.finisherHealScale
    : index === 2 && exposed ? TACTICS.grass.openingHealScale : 1;
  return {
    kind: id,
    heal: grass ? BALANCE_CONFIG.traits.player.grassHealPerMoveLevel * Math.max(1, boundedStacks(level, MAX_MOVE_LVL)) * healScale : 0,
    powerScale: grass && index === 0 ? TACTICS.grass.leafDamageScale : 1,
    nextExposed: grass && index === 1,
    // Crystal sets a mark, Mirror trades it for control, Claw trades it for damage.
    nextShattered: !grass && index === 0,
    shatterScale: grass ? 1 : index < 2 ? 0 : index === 2 ? TACTICS.tiger.clawShatterScale : 1,
    guaranteedFreeze: !grass && shattered && (index === 1 || index === 3),
    allowFreezeRoll: !grass && index === 3 && !shattered,
    wardBreak: !grass && index === 2 && shattered ? 2 : 1,
    ready: grass ? index === 2 && exposed : shattered && index > 0,
  };
}

/** Preview and resolution share the same landed-hit plan; no RNG or state writes. */
export function planElementTactic(id: string | undefined, mode: string | undefined, index: number,
  tide = 0, charge = 0) {
  if (mode === 'pvp' || (id !== 'water' && id !== 'electric') || !Number.isInteger(index) || index < 0 || index > 3) return null;
  const water = id === 'water';
  const max = water ? TACTICS.water.maxTide : BALANCE_CONFIG.traits.player.staticMaxStacks;
  const before = boundedStacks(water ? tide : charge, max);
  const spent = water ? (index >= 2 ? before : 0) : index === 1 ? Math.min(1, before) : index === 3 ? before : 0;
  const added = water ? (index === 0 ? 1 : index === 1 ? TACTICS.water.surgeStacks : 0)
    : index === 0 ? 1 : index === 2 ? TACTICS.electric.stormStacks : 0;
  const stored = Math.min(max, before - spent + added);
  const discharge = !water && added > 0 && stored >= max;
  const bonusDamage = water ? spent * (index === 2 ? TACTICS.water.tsunamiPerStack : TACTICS.water.vortexPerStack)
    : spent * (index === 1 ? TACTICS.electric.pulseBonus : TACTICS.electric.finisherPerStack);
  return {
    kind: id, max, before, spent, added, next: discharge ? 0 : stored, bonusDamage,
    powerScale: water && index === 1 ? TACTICS.water.surgeDamageScale : 1,
    guaranteedFreeze: water && index === 3 && before === max,
    dischargeDamage: discharge ? BALANCE_CONFIG.traits.player.staticDischargeDamage : 0,
    wardBreak: (water ? index === 2 && before === max : index === 3 && spent >= TACTICS.electric.finisherWardAt) ? 2 : 1,
  };
}

export function getFireTactic(starterId: string | undefined, mode: string | undefined, index: number): FireTactic | null {
  return starterId === 'fire' && mode !== 'pvp' ? FIRE_TACTICS[index] ?? null : null;
}

/** A landed, selected attack consumes an opening; misses and passive support do not. */
export function planFireTactic(tactic: FireTactic | null, burn: number, exposed = false) {
  const stacks = Math.max(0, Math.min(BALANCE_CONFIG.traits.player.burnMaxStacks, Math.floor(burn || 0)));
  const consumesBurn = tactic === 'detonate' || tactic === 'finisher';
  const bonusPerStack = tactic === 'finisher' ? TACTICS.fire.finisherPerStack : TACTICS.fire.detonatePerStack;
  const added = tactic === 'kindle' ? TACTICS.fire.kindleStacks : tactic === 'breach' ? TACTICS.fire.rushStacks : 0;
  return {
    damageScale: exposed ? TACTICS.exposedScale : 1,
    bonusDamage: consumesBurn ? stacks * bonusPerStack : 0,
    nextBurn: consumesBurn ? 0 : Math.min(BALANCE_CONFIG.traits.player.burnMaxStacks, stacks + added),
    nextExposed: tactic === 'breach',
    wardBreak: tactic === 'breach' ? 2 : 1,
    consumedStacks: consumesBurn ? stacks : 0,
  };
}

type MoveContext = {
  battleMode?: string;
  burnStack?: number;
  tideStack?: number;
  staticStack?: number;
  enemyExposed?: boolean;
  shattered?: boolean;
  tactics?: TacticState;
};

/** The same snapshot drives both the move card and the selected party attack. */
export function planMoveTactics(id: string | undefined, index: number, level: number, state: MoveContext) {
  const { battleMode: mode, enemyExposed, tactics: current = EMPTY_TACTICS } = state;
  const fireTactic = getFireTactic(id, mode, index);
  const fire = planFireTactic(fireTactic, state.burnStack ?? 0, enemyExposed);
  const element = planElementTactic(id, mode, index, state.tideStack, state.staticStack);
  const nature = planNatureTactic(id, mode, index, level, enemyExposed, state.shattered);
  const pve = mode !== 'pvp' && Number.isInteger(index) && index >= 0 && index <= 3;
  const lion = pve && id === 'lion';
  const wolf = pve && id === 'wolf';
  const spendMark = index > 0 && (lion ? current.seal : wolf && current.stance);
  const mark = lion ? TACTICS.lion : TACTICS.wolf;
  const markBonus = !spendMark ? 0 : index === 3 ? mark.finisher : index === 2 ? mark.strike : 0;
  const cleanse = lion && (index === 1 || index === 3);
  const wave = element?.kind === 'water' && index === 2;
  const tideHeal = wave ? element.spent * TACTICS.water.healPerStack : 0;
  const roots = pve ? boundedStacks(current.roots, TACTICS.roots.hits) : 0;
  const plant = nature?.kind === 'grass' && index === 1;
  const harvest = nature?.kind === 'grass' && index === 3 && roots > 0;
  const rootDamage = harvest ? roots * TACTICS.roots.harvest : roots > 0 ? TACTICS.roots.tick : 0;
  const quickCharge = (index === 2 && Boolean(element?.dischargeDamage))
    || (index === 1 && Boolean(nature?.guaranteedFreeze));

  // Only one reaction can be readied; a new one replaces rather than stacks with it.
  let response: ResponseKind | null = null;
  if (fireTactic === 'detonate' && fire.consumedStacks) response = 'scorch';
  if (wave && element.spent === element.max) response = 'tide';
  if (spendMark && (index === 1 || index === 3)) response = lion ? 'aegis' : 'riposte';
  const next: TacticState = {
    roots: plant ? TACTICS.roots.hits : harvest ? 0 : Math.max(0, roots - 1),
    seal: lion ? index === 0 : current.seal,
    stance: wolf ? index === 0 : current.stance,
    response: response ?? current.response,
  };
  return {
    fireTactic, fire, element, nature, next, spendMark, cleanse, markBonus, tideHeal, rootDamage, harvest, response, quickCharge,
    bonusDamage: fire.bonusDamage + (element?.bonusDamage ?? 0) + markBonus,
    wardBreak: wolf && index === 2 && spendMark ? 2 : element?.wardBreak ?? nature?.wardBreak ?? fire.wardBreak,
  };
}

export function getShadowWardMax(hp: number, maxHp: number): number {
  return computeBossPhase(hp, maxHp) >= 2 ? TACTICS.shadowWard.enragedLayers : TACTICS.shadowWard.layers;
}

export function getShadowWard(enemyId: string | undefined, mode: string | undefined,
  remaining: number | undefined, hp: number, maxHp: number) {
  if (enemyId !== 'boss' || mode === 'pvp' || hp <= 0) return null;
  const max = getShadowWardMax(hp, maxHp);
  // Old between-battle saves reset this field; malformed legacy values start guarded.
  const layers = Number.isFinite(remaining) && remaining! >= 0
    ? Math.min(TACTICS.shadowWard.enragedLayers, Math.floor(remaining!)) : max;
  return {
    layers, max: Math.max(max, layers), open: layers === 0,
    damageScale: layers === 0 ? TACTICS.shadowWard.openingScale : TACTICS.shadowWard.guardedScale,
  };
}

export function hitShadowWard(ward: NonNullable<ReturnType<typeof getShadowWard>>, breakPower = 1) {
  return ward.open ? ward.max : Math.max(0, ward.layers - Math.max(1, Math.floor(breakPower)));
}

/** The lowest-difficulty move remains available against the teaching boss. */
export function getBossSealPool(enemyId: string | undefined): readonly number[] {
  return enemyId === 'boss' ? [1, 2] : BALANCE_CONFIG.traits.boss.sealMovePool;
}
