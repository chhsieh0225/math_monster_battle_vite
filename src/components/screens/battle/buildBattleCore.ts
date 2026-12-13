import { ULTIMATE_COST } from '../../../data/constants.ts';
import { previewMove, previewPvpMove } from '../../../utils/damageCalc.ts';
import { playerEffectType } from '../../../utils/skillPresentation.ts';
import { bossDarkPhase2SVG, getSpriteProfileKey } from '../../../data/sprites.ts';
import { getLevelMaxHp, getStarterLevelMaxHp } from '../../../utils/playerHp.ts';
import { resolveBattleLayout, type BattleLayoutConfig } from '../../../utils/battleLayout.ts';
import { getCachedSpriteSvg } from '../../../utils/spriteSvgCache.ts';
import { computeBossPhase } from '../../../utils/turnFlow.ts';
import type { ComponentType } from 'react';
import type {
  MoveVm,
  StarterVm,
  UseBattleState,
} from '../../../types/battle';

type BattleCoreStaticState = Pick<
  UseBattleState,
  | 'starter'
  | 'enemy'
  | 'pLvl'
  | 'pStg'
  | 'battleMode'
  | 'enemySub'
  | 'eHp'
  | 'eHpSub'
  | 'bossPhase'
  | 'allySub'
  | 'pHpSub'
  | 'coopActiveSlot'
  | 'pvpStarter2'
> & {
  pvpTurn: 'p1' | 'p2';
};

type BattleCoreRuntimeState = Pick<
  UseBattleState,
  | 'battleMode'
  | 'starter'
  | 'pvpStarter2'
  | 'enemy'
  | 'pvpState'
  | 'charge'
  | 'chargeReady'
  | 'sealedMove'
  | 'mLvls'
  | 'mHits'
>;

type BattleCoreState = BattleCoreStaticState & BattleCoreRuntimeState;

type BuildBattleCoreArgs = {
  state: BattleCoreState;
  compactUI: boolean;
  scenes: Record<string, SceneLike>;
};

export type BuildBattleStaticCoreArgs = {
  state: BattleCoreStaticState;
  compactUI: boolean;
  scenes: Record<string, SceneLike>;
};

export type BuildBattleRuntimeCoreArgs = {
  state: BattleCoreRuntimeState;
  activeStarter: StarterVm | null;
};

export type MoveRuntime = {
  m: MoveVm;
  effectType: string;
  i: number;
  sealed: boolean;
  locked: boolean;
  lv: number;
  hitLevel: number;
  pw: number;
  atCap: boolean;
  eff: number;
  moveProgressPct: number;
};

export type SceneLike = {
  bgImg?: string;
  sky: string;
  ground: string;
  platform1: string;
  platform2: string;
  Deco?: ComponentType;
};
type SceneConfig = SceneLike;
type StarterStage = StarterVm['stages'][number];

export type BattleCore = {
  starter: StarterVm;
  enemy: NonNullable<UseBattleState['enemy']>;
  st: StarterStage;
  isCoopBattle: boolean;
  showEnemySub: boolean;
  showAllySub: boolean;
  hasDualUnits: boolean;
  coopCanSwitch: boolean;
  coopUsingSub: boolean;
  activeStarter: StarterVm | null;
  pvpActiveCharge: number;
  pvpActiveCombo: number;
  pvpActiveSpecDefReady: boolean;
  chargeDisplay: number;
  chargeReadyDisplay: boolean;
  eSvg: string;
  eSubSvg: string | null;
  pSubSvg: string | null;
  pSvg: string;
  spriteProfiles: {
    playerMain: string;
    playerSub?: string;
    enemyMain: string;
    enemySub?: string;
  };
  mainMaxHp: number;
  subMaxHp: number;
  sceneKey: string;
  scene: SceneConfig;
  layout: BattleLayoutConfig;
  /** Size for ally sub if promoted to the active main role in co-op. */
  allyMainRoleSize: number;
  /** Size for main starter when demoted to sub role in co-op. */
  starterSubRoleSize: number;
  pvpEnemyBarActive: boolean;
  mainBarActive: boolean;
  subBarActive: boolean;
  moveRuntime: MoveRuntime[];
  pvpEnemyBurn: number;
  pvpEnemyFreeze: boolean;
  pvpEnemyParalyze: boolean;
  pvpEnemyStatic: number;
  pvpEnemyCombo: number;
  pvpEnemySpecDef: boolean;
  pvpPlayerBurn: number;
  pvpPlayerFreeze: boolean;
  pvpPlayerParalyze: boolean;
  pvpPlayerStatic: number;
  pvpPlayerCombo: number;
  pvpPlayerSpecDef: boolean;
};

type BattleCoreRuntimeKey =
  | 'pvpActiveCharge'
  | 'pvpActiveCombo'
  | 'pvpActiveSpecDefReady'
  | 'chargeDisplay'
  | 'chargeReadyDisplay'
  | 'moveRuntime'
  | 'pvpEnemyBurn'
  | 'pvpEnemyFreeze'
  | 'pvpEnemyParalyze'
  | 'pvpEnemyStatic'
  | 'pvpEnemyCombo'
  | 'pvpEnemySpecDef'
  | 'pvpPlayerBurn'
  | 'pvpPlayerFreeze'
  | 'pvpPlayerParalyze'
  | 'pvpPlayerStatic'
  | 'pvpPlayerCombo'
  | 'pvpPlayerSpecDef';

export type BattleCoreRuntime = Pick<BattleCore, BattleCoreRuntimeKey>;
export type BattleCoreStatic = Omit<BattleCore, BattleCoreRuntimeKey>;

const DARK_DRAGON_BOSS_ID = 'boss';
const DARK_DRAGON_PHASE2_SPRITE_KEY = 'bossDarkPhase2SVG';

function normalizeEnemyVisualId(enemyId: string | undefined): string {
  if (!enemyId) return '';
  return enemyId.startsWith('pvp_') ? enemyId.slice(4) : enemyId;
}

type EnemySpriteResolveInput = {
  battleMode: string;
  enemy: NonNullable<UseBattleState['enemy']>;
  currentHp?: number;
  fallbackBossPhase?: number;
};

function resolveEnemyVisualPhase({ battleMode, enemy, currentHp, fallbackBossPhase = 1 }: EnemySpriteResolveInput): number {
  if (battleMode === 'pvp' || normalizeEnemyVisualId(enemy.id) !== DARK_DRAGON_BOSS_ID) return 1;
  const maxHp = Math.max(1, Number(enemy.maxHp) || 1);
  const hp = Number.isFinite(currentHp) ? Math.max(0, Number(currentHp)) : maxHp;
  return Math.max(computeBossPhase(hp, maxHp), fallbackBossPhase || 1) >= 2 ? 2 : 1;
}

/** One entry per mounted battlefield; HP changes only invalidate visual transitions. */
export function createBattleStaticCoreSelector() {
  let previous: {
    key: Record<keyof BattleCoreStaticState, unknown>;
    compactUI: boolean;
    scenes: BuildBattleStaticCoreArgs['scenes'];
    result: BattleCoreStatic | null;
  } | undefined;
  return (args: BuildBattleStaticCoreArgs): BattleCoreStatic | null => {
    const s = args.state;
    const key: Record<keyof BattleCoreStaticState, unknown> = {
      starter: s.starter, enemy: s.enemy, pLvl: s.pLvl, pStg: s.pStg,
      battleMode: s.battleMode, enemySub: s.enemySub, allySub: s.allySub,
      coopActiveSlot: s.coopActiveSlot, pvpTurn: s.pvpTurn, pvpStarter2: s.pvpStarter2,
      eHp: s.enemy ? resolveEnemyVisualPhase({ battleMode: s.battleMode, enemy: s.enemy, currentHp: s.eHp, fallbackBossPhase: s.bossPhase }) : 1,
      eHpSub: s.enemySub ? resolveEnemyVisualPhase({ battleMode: s.battleMode, enemy: s.enemySub, currentHp: s.eHpSub }) : 1,
      pHpSub: s.pHpSub > 0,
      bossPhase: 1, // Already incorporated into the main enemy's visual phase.
    };
    const cached = previous;
    if (cached && cached.compactUI === args.compactUI && cached.scenes === args.scenes
      && (Object.keys(key) as (keyof BattleCoreStaticState)[]).every((field) => Object.is(cached.key[field], key[field]))) {
      return cached.result;
    }
    const result = buildBattleStaticCore(args);
    previous = { key, compactUI: args.compactUI, scenes: args.scenes, result };
    return result;
  };
}

function resolveSpriteCacheKey(prefix: string, fallbackId: string, spriteKey?: string): string {
  const safeKey = spriteKey && spriteKey.length > 0 ? spriteKey : fallbackId;
  return `${prefix}:${safeKey}`;
}

function resolveEnemySpriteForBattle({
  battleMode,
  enemy,
  currentHp,
  fallbackBossPhase = 1,
}: EnemySpriteResolveInput): { svg: string; spriteKey: string } {
  const defaultSpriteKey = (enemy as { activeSpriteKey?: string }).activeSpriteKey
    || enemy.spriteKey || getSpriteProfileKey(enemy.svgFn) || '';
  const enemyId = normalizeEnemyVisualId(enemy.id);
  if (battleMode === 'pvp' || enemyId !== DARK_DRAGON_BOSS_ID) {
    const cacheKey = resolveSpriteCacheKey('battle-enemy', enemy.id || enemy.name || 'enemy', defaultSpriteKey);
    return {
      svg: getCachedSpriteSvg(cacheKey, () => enemy.svgFn()),
      spriteKey: defaultSpriteKey,
    };
  }

  const resolvedPhase = resolveEnemyVisualPhase({ battleMode, enemy, currentHp, fallbackBossPhase });
  if (resolvedPhase >= 2) {
    return {
      svg: getCachedSpriteSvg('battle-enemy:bossDarkPhase2SVG', () => bossDarkPhase2SVG()),
      spriteKey: DARK_DRAGON_PHASE2_SPRITE_KEY,
    };
  }
  const phase1CacheKey = resolveSpriteCacheKey('battle-enemy', enemy.id || enemy.name || 'enemy', defaultSpriteKey);
  return {
    svg: getCachedSpriteSvg(phase1CacheKey, () => enemy.svgFn()),
    spriteKey: defaultSpriteKey,
  };
}

export function buildBattleStaticCore({
  state,
  compactUI,
  scenes,
}: BuildBattleStaticCoreArgs): BattleCoreStatic | null {
  const {
    starter,
    enemy,
    pLvl,
    pStg,
    battleMode,
    enemySub,
    eHp,
    eHpSub,
    bossPhase,
    allySub,
    pHpSub,
    coopActiveSlot,
    pvpTurn,
    pvpStarter2,
  } = state;

  if (!starter || !enemy) return null;
  const st = starter.stages[pStg] || starter.stages[0];
  if (!st) return null;

  const isCoopBattle = battleMode === 'coop' || battleMode === 'double';
  const showEnemySub = isCoopBattle && Boolean(enemySub);
  const showAllySub = isCoopBattle && Boolean(allySub);
  const hasDualUnits = showEnemySub || showAllySub;
  const coopCanSwitch = showAllySub && pHpSub > 0;
  const coopUsingSub = coopCanSwitch && coopActiveSlot === 'sub';
  const activeStarter = battleMode === 'pvp'
    ? (pvpTurn === 'p1' ? starter : pvpStarter2)
    : (coopUsingSub ? allySub : starter);

  const resolvedEnemySprite = resolveEnemySpriteForBattle({
    battleMode,
    enemy,
    currentHp: eHp,
    fallbackBossPhase: bossPhase,
  });
  const eSvg = resolvedEnemySprite.svg;
  const resolvedEnemySubSprite = showEnemySub && enemySub
    ? resolveEnemySpriteForBattle({
      battleMode,
      enemy: enemySub,
      currentHp: eHpSub,
      fallbackBossPhase: 1,
    })
    : null;
  const eSubSvg = resolvedEnemySubSprite?.svg ?? null;
  const allyStage = showAllySub && allySub
    ? (allySub.stages[allySub.selectedStageIdx || 0] || allySub.stages[0])
    : null;
  const pSubSvg = allyStage
    ? getCachedSpriteSvg(
      `battle-player-sub:${allySub?.id || 'ally'}:${allySub?.selectedStageIdx ?? 0}`,
      () => allyStage.svgFn(),
    )
    : null;
  const pSvg = getCachedSpriteSvg(
    `battle-player-main:${starter.id || 'starter'}:${pStg}`,
    () => st.svgFn(),
  );

  const mainMaxHp = getLevelMaxHp(pLvl, pStg);
  const subMaxHp = showAllySub && allySub ? getStarterLevelMaxHp(allySub, pLvl, pStg) : getLevelMaxHp(1, 0);
  const requestedSceneKey = enemy.sceneMType || enemy.mType || 'grass';
  const fallbackSceneKey = Object.keys(scenes)[0] || 'grass';
  const sceneKey = scenes[requestedSceneKey]
    ? requestedSceneKey
    : scenes.grass
      ? 'grass'
      : fallbackSceneKey;
  const scene = scenes[sceneKey] || scenes.grass || Object.values(scenes)[0];
  if (!scene) return null;

  // Factory identity also supports PvP bosses and clamped/fallback stages.
  const playerSpriteKey = getSpriteProfileKey(st.svgFn) || `player${starter.id}${pStg}SVG`;
  // Enemy carries activeSpriteKey from roster builder. For dark dragon phase 2,
  // override with the dedicated phase sprite key for proper size compensation.
  const enemySpriteKey = resolvedEnemySprite.spriteKey;
  // Sub ally sprite key (same convention as player).
  const subStageIdx = allySub?.selectedStageIdx ?? 0;
  const subSpriteKey = allyStage && allySub
    ? getSpriteProfileKey(allyStage.svgFn) || `player${allySub.id}${subStageIdx}SVG`
    : undefined;

  const layout = resolveBattleLayout({
    battleMode,
    hasDualUnits,
    compactUI,
    playerStageIdx: pStg,
    playerStarterId: starter.id,
    enemyId: enemy.id,
    enemySceneType: enemy.sceneMType || enemy.mType,
    enemyIsEvolved: enemy.isEvolved,
    playerSpriteKey,
    enemySpriteKey,
    subStarterId: allySub?.id,
    subSpriteKey,
  });
  let allyMainRoleSize = layout.subPlayerSize;
  let starterSubRoleSize = layout.mainPlayerSize;
  if (showAllySub && allySub) {
    const allyAsMainLayout = resolveBattleLayout({
      battleMode,
      hasDualUnits,
      compactUI,
      playerStageIdx: subStageIdx,
      playerStarterId: allySub.id,
      enemyId: enemy.id,
      enemySceneType: enemy.sceneMType || enemy.mType,
      enemyIsEvolved: enemy.isEvolved,
      playerSpriteKey: subSpriteKey,
      enemySpriteKey,
      subStarterId: starter.id,
      subSpriteKey: playerSpriteKey,
    });
    allyMainRoleSize = allyAsMainLayout.mainPlayerSize;

    const starterAsSubLayout = resolveBattleLayout({
      battleMode,
      hasDualUnits,
      compactUI,
      playerStageIdx: pStg,
      playerStarterId: starter.id,
      enemyId: enemy.id,
      enemySceneType: enemy.sceneMType || enemy.mType,
      enemyIsEvolved: enemy.isEvolved,
      playerSpriteKey,
      enemySpriteKey,
      subStarterId: starter.id,
      subSpriteKey: playerSpriteKey,
    });
    starterSubRoleSize = starterAsSubLayout.subPlayerSize;
  }

  const pvpEnemyBarActive = battleMode !== 'pvp' || pvpTurn === 'p2';
  const mainBarActive = battleMode === 'pvp'
    ? pvpTurn === 'p1'
    : (isCoopBattle ? !coopUsingSub : true);
  const subBarActive = showAllySub && coopUsingSub;

  return {
    starter,
    enemy,
    st,
    isCoopBattle,
    showEnemySub,
    showAllySub,
    hasDualUnits,
    coopCanSwitch,
    coopUsingSub,
    activeStarter,
    eSvg,
    eSubSvg,
    pSubSvg,
    pSvg,
    spriteProfiles: {
      playerMain: playerSpriteKey,
      playerSub: subSpriteKey,
      enemyMain: enemySpriteKey,
      enemySub: resolvedEnemySubSprite?.spriteKey,
    },
    mainMaxHp,
    subMaxHp,
    sceneKey,
    scene,
    layout,
    allyMainRoleSize,
    starterSubRoleSize,
    pvpEnemyBarActive,
    mainBarActive,
    subBarActive,
  };
}

export function buildBattleRuntimeCore({
  state,
  activeStarter,
}: BuildBattleRuntimeCoreArgs): BattleCoreRuntime {
  const {
    battleMode,
    pvpState,
    charge,
    chargeReady,
    sealedMove,
    mLvls,
    mHits,
  } = state;
  const pvpP1 = pvpState.p1;
  const pvpP2 = pvpState.p2;
  const pvpTurnResolved = pvpState.turn;

  const pvpActiveCharge = battleMode === 'pvp'
    ? (pvpTurnResolved === 'p1'
      ? pvpP1.charge
      : pvpP2.charge)
    : 0;
  const pvpActiveCombo = battleMode === 'pvp'
    ? (pvpTurnResolved === 'p1'
      ? pvpP1.combo
      : pvpP2.combo)
    : 0;
  const pvpActiveSpecDefReady = battleMode === 'pvp'
    ? (pvpTurnResolved === 'p1'
      ? pvpP1.specDef
      : pvpP2.specDef)
    : false;
  const chargeDisplay = battleMode === 'pvp' ? pvpActiveCharge : charge;
  const chargeReadyDisplay = battleMode === 'pvp' ? pvpActiveCharge >= ULTIMATE_COST : chargeReady;
  const moveRuntime = (activeStarter?.moves || []).map((m, i) => {
    const sealed = battleMode === 'pvp' ? false : sealedMove === i;
    const locked = sealed || (Boolean(m.risky) && !chargeReadyDisplay);
    if (battleMode === 'pvp') {
      const defender = pvpTurnResolved === 'p1' ? state.pvpStarter2 : state.starter;
      const { basePow, effectScale } = previewPvpMove(m, i, defender?.type);
      return { m, i, sealed, locked, lv: 1, hitLevel: 1, pw: basePow, atCap: false,
        eff: effectScale, moveProgressPct: 0, effectType: playerEffectType(m) };
    }
    const lv = mLvls[i];
    const preview = previewMove(m, state.enemy, i, lv, mHits[i]);
    const { pow: pw, atCap, eff, progressPct: moveProgressPct } = preview;
    return { m, i, sealed, locked, lv, hitLevel: preview.hitLevel, pw, atCap, eff, moveProgressPct,
      effectType: playerEffectType(m, preview.attackType) };
  });

  return {
    pvpActiveCharge,
    pvpActiveCombo,
    pvpActiveSpecDefReady,
    chargeDisplay,
    chargeReadyDisplay,
    moveRuntime,
    pvpEnemyBurn: pvpP2.burn,
    pvpEnemyFreeze: pvpP2.freeze,
    pvpEnemyParalyze: pvpP2.paralyze,
    pvpEnemyStatic: pvpP2.static,
    pvpEnemyCombo: pvpP2.combo,
    pvpEnemySpecDef: pvpP2.specDef,
    pvpPlayerBurn: pvpP1.burn,
    pvpPlayerFreeze: pvpP1.freeze,
    pvpPlayerParalyze: pvpP1.paralyze,
    pvpPlayerStatic: pvpP1.static,
    pvpPlayerCombo: pvpP1.combo,
    pvpPlayerSpecDef: pvpP1.specDef,
  };
}

export function buildBattleCore({
  state,
  compactUI,
  scenes,
}: BuildBattleCoreArgs): BattleCore | null {
  const staticCore = buildBattleStaticCore({
    state,
    compactUI,
    scenes,
  });
  if (!staticCore) return null;

  const runtimeCore = buildBattleRuntimeCore({
    state,
    activeStarter: staticCore.activeStarter,
  });

  return {
    ...staticCore,
    ...runtimeCore,
  };
}
