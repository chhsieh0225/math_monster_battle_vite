import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BattleSkillEffect } from '../effects/BattleSkillEffect.tsx';
import type { CSSProperties, KeyboardEvent } from 'react';
import { useSpriteTargets } from '../../hooks/useSpriteTargets';
import { useBattleParallax } from '../../hooks/useBattleParallax';
import { useBattleArenaScale } from '../../hooks/useBattleArenaScale.ts';
import { SCENES } from '../../data/scenes';
import { getBattleBackground } from '../../utils/scenePreload.ts';
import { getPersonalityCue } from '../../data/enemyPersonalities.ts';
import { getEnemySkill } from '../../data/enemySkills.ts';
import { getBattlefieldState } from '../../data/battlefields.ts';
import { BattlefieldLayer } from './battle/BattlefieldLayer.tsx';
import { PVP_BALANCE } from '../../data/pvpBalance';
import { BOSS_IDS } from '../../data/monsterConfigs.ts';
import { BALANCE_CONFIG } from '../../data/balanceConfig.ts';
import { getCompensation } from '../../data/spriteProfiles.ts';
import { getSpriteMouthAnchor } from '../../data/spriteAnimationAssets.ts';
import { getLearningHintSteps, getLearningHintCost } from '../../utils/learningProgress.ts';
import { getAttackImpactProfile } from '../../utils/effectTiming.ts';
import { getCharacterSkillId, getSkillActorKeys } from '../../utils/skillPresentation.ts';
import { getBossIntent } from '../../utils/turnFlow.ts';
import { getShadowWard } from '../../utils/combatTactics.ts';
import TextBox from '../ui/TextBox';
import type {
  ScreenName,
  UseBattleActions,
  UseBattleState,
  UseBattleView,
  UseMobileExperienceApi,
} from '../../types/battle';
import { buildBattleRuntimeCore, createBattleStaticCoreSelector } from './battle/buildBattleCore.ts';
import { useAttackImpactPhase } from './battle/useAttackImpactPhase.ts';
import { BattleMoveMenu } from './battle/BattleMoveMenu.tsx';
import { BattleQuestionPanel } from './battle/BattleQuestionPanel.tsx';
import { BattleEnemyInfoPanel, BattlePlayerInfoPanel } from './battle/BattleInfoPanels.tsx';
import { BattleStatusOverlay } from './battle/BattleStatusOverlay.tsx';
import { BattleFxLayer } from './battle/BattleFxLayer.tsx';
import { BattleArenaSprites } from './battle/BattleArenaSprites.tsx';
import { getActorLights } from './battle/battleSpriteMotion.ts';
import { getEffectLighting } from '../effects/skillEffectModel.ts';
import { BattleSceneLayers } from './battle/BattleSceneLayers.tsx';
import { BattleWeatherLayer } from './battle/BattleWeatherLayer.tsx';
import { BossIntroOverlay } from './battle/BossIntroOverlay.tsx';
import { BossVictoryOverlay } from './battle/BossVictoryOverlay.tsx';
import { updateBattleFxTargets, resetBattleFxTargets } from '../../hooks/battle/battleFxTargets';
import type { BattleFxTargets } from '../../types/battleFx';
import { DEFAULT_FX_TARGETS } from '../../types/battleFx';
import { BOSS_DEFEAT_MS, resolveBattleSpriteAnimations, resolveEnemyDefeat } from '../../utils/battleAnimations.ts';
import {
  BATTLE_ARENA_HEIGHT_SHARE,
  getBossFrameRequest,
  getEnemyFrameRequest,
  resolveBattleSpritePlacement,
  resolveBattleFormation,
  resolveBattleLaneSnapshot,
} from '../../utils/battleLayout.ts';
import type { BattleArenaGeometry, BattleSpriteTarget } from '../../utils/battleLayout.ts';
import './BattleScreen.css';
import '../effects/SkillStrikeEffect.css';
type BattleCssVars = CSSProperties & Record<`--${string}`, string | number | undefined>;

type TranslatorParams = Record<string, string | number>;
type Translator = (key: string, fallback?: string, params?: TranslatorParams) => string;

function normalizeBossVisualId(id?: string | null): string {
  if (!id) return '';
  return id.startsWith('pvp_') ? id.slice(4) : id;
}

type BattleScreenProps = {
  state: UseBattleState;
  actions: UseBattleActions;
  view: UseBattleView;
  mobile: UseMobileExperienceApi;
  onOpenSettings: (fromScreen: ScreenName) => void;
  t: Translator;
};

const BATTLE_STATE_RENDER_KEYS = [
  'screen',
  'phase',
  'starter',
  'enemy',
  'enemySub',
  'battleMode',
  'round',
  'pLvl',
  'pStg',
  'pHp',
  'pHpSub',
  'pExp',
  'expNext',
  'eHp',
  'eHpSub',
  'streak',
  'passiveCount',
  'charge',
  'chargeReady',
  'selIdx',
  'q',
  'fb',
  'answered',
  'bText',
  'dmgs',
  'parts',
  'eAnim',
  'pAnim',
  'eSubAnim',
  'pSubAnim',
  'enemyFinisherType',
  'playerGrade',
  'atkEffect',
  'effMsg',
  'burnStack',
  'tideStack',
  'tactics',
  'enemyExposed',
  'enemyBehavior',
  'enemySkillState',
  'shattered',
  'frozen',
  'staticStack',
  'specDef',
  'cursed',
  'bossPhase',
  'bossTurn',
  'shadowShieldCD',
  'bossCharging',
  'sealedMove',
  'sealedTurns',
  'diffLevel',
  'gamePaused',
  'questionTimerSec',
  'timedMode',
  'mHits',
  'mLvls',
  'mLvlUp',
  'inventory',
  'achPopup',
  'collectionPopup',
  'allySub',
  'coopActiveSlot',
  'pvpStarter2',
  'pvpState',
  'defAnim',
] as const satisfies ReadonlyArray<keyof UseBattleState>;

const BATTLE_ACTION_RENDER_KEYS = [
  'advance',
  'dismissAch',
  'dismissCollectionPopup',
  'onAns',
  'quitGame',
  'rmD',
  'rmP',
  'selectMove',
  'toggleCoopActive',
  'togglePause',
  'useItem',
] as const satisfies ReadonlyArray<keyof UseBattleActions>;

const BATTLE_VIEW_RENDER_KEYS = [
  'timerSubscribe',
  'getTimerLeft',
] as const satisfies ReadonlyArray<keyof UseBattleView>;

function arePickedKeysEqual<T extends object, K extends readonly (keyof T)[]>(
  prevObj: T,
  nextObj: T,
  keys: K,
): boolean {
  for (const key of keys) {
    if (prevObj[key] !== nextObj[key]) return false;
  }
  return true;
}

function areBattleScreenPropsEqual(
  prev: BattleScreenProps,
  next: BattleScreenProps,
): boolean {
  if (prev.t !== next.t) return false;
  if (prev.onOpenSettings !== next.onOpenSettings) return false;

  if (
    prev.mobile.compactUI !== next.mobile.compactUI
    || prev.mobile.lowPerfMode !== next.mobile.lowPerfMode
    || prev.mobile.autoLowEnd !== next.mobile.autoLowEnd
  ) {
    return false;
  }

  if (!arePickedKeysEqual(prev.actions, next.actions, BATTLE_ACTION_RENDER_KEYS)) return false;
  if (!arePickedKeysEqual(prev.view, next.view, BATTLE_VIEW_RENDER_KEYS)) return false;
  if (!arePickedKeysEqual(prev.state, next.state, BATTLE_STATE_RENDER_KEYS)) return false;

  return true;
}

function BattleScreenComponent({
  state,
  actions,
  view,
  mobile: UX,
  onOpenSettings,
  t,
}: BattleScreenProps) {
  const S = state;
  const A = actions;
  const V = view;

  const showHeavyFx = !UX.lowPerfMode;
  const impactPhase = useAttackImpactPhase({
    atkEffect: S.atkEffect,
    enabled: showHeavyFx && !S.gamePaused,
  });
  const impactStyle = useMemo(() => {
    const profile = getAttackImpactProfile(S.atkEffect?.idx, S.atkEffect?.impact?.outcome);
    return {
      '--battle-arena-height': `${BATTLE_ARENA_HEIGHT_SHARE * 100}%`,
      '--battle-impact-x': `${profile.shakePx}px`,
      '--battle-impact-y': `${profile.shakePx * 0.4}px`,
      '--battle-impact-scale': profile.scale,
      '--battle-impact-shake-ms': `${profile.shakeMs}ms`,
      '--battle-impact-settle-ms': `${profile.settleMs}ms`,
    } as BattleCssVars;
  }, [S.atkEffect?.idx, S.atkEffect?.impact?.outcome]);
  const battleRootRef = useRef<HTMLDivElement | null>(null);
  const battleArenaRef = useRef<HTMLDivElement | null>(null);
  const battlePanelRef = useRef<HTMLDivElement | null>(null);
  const enemySpriteRef = useRef<HTMLDivElement | null>(null);
  const playerSpriteRef = useRef<HTMLDivElement | null>(null);
  const playerSubSpriteRef = useRef<HTMLDivElement | null>(null);
  const enemyInfoRef = useRef<HTMLDivElement | null>(null);
  const playerInfoRef = useRef<HTMLDivElement | null>(null);
  const [arenaGeometry, setArenaGeometry] = useState<BattleArenaGeometry>({
    width: 390, height: 464, rootHeight: 844,
    enemyHudRight: 220, enemyHudBottom: 70, playerHudLeft: 164, playerHudInset: 70,
  });
  const arenaWidth = arenaGeometry.width;
  useLayoutEffect(() => {
    if (battlePanelRef.current) battlePanelRef.current.scrollTop = 0;
  }, [S.screen, S.phase]);
  const arenaScale = useBattleArenaScale({
    arenaRef: battleArenaRef,
    enabled: S.screen === 'battle',
  });
  const arenaScaleStyle = useMemo(() => ({
    '--battle-device-scale': arenaScale.toFixed(3),
  }) as BattleCssVars, [arenaScale]);
  useBattleParallax({
    hostRef: battleArenaRef,
    // Disable on compact/mobile layout to reduce input/render jitter on lower-end devices.
    enabled: showHeavyFx && !S.gamePaused && !UX.compactUI,
  });
  useLayoutEffect(() => {
    if (S.screen !== 'battle') return;
    const arena = battleArenaRef.current;
    if (!arena) return;
    let enemyHudBottom = 0;
    let playerHudInset = 0;
    let measuredWidth = 0;
    let measuredHeight = 0;

    const sync = () => {
      const enemyHud = enemyInfoRef.current;
      const playerHud = playerInfoRef.current;
      const root = battleRootRef.current;
      if (!enemyHud || !playerHud || !root || arena.clientWidth <= 0 || arena.clientHeight <= 0) return;
      if (measuredWidth !== arena.clientWidth || measuredHeight !== arena.clientHeight) {
        enemyHudBottom = 0;
        playerHudInset = 0;
        measuredWidth = arena.clientWidth;
        measuredHeight = arena.clientHeight;
      }
      // Hold the largest HUD insets for this encounter: badges disappearing
      // must not make a boss grow back immediately after a hit.
      enemyHudBottom = Math.max(enemyHudBottom, enemyHud.offsetTop + enemyHud.offsetHeight);
      playerHudInset = Math.max(playerHudInset, arena.clientHeight - playerHud.offsetTop);
      const next = {
        width: arena.clientWidth, height: arena.clientHeight, rootHeight: root.clientHeight,
        enemyHudRight: enemyHud.offsetLeft + enemyHud.offsetWidth,
        enemyHudBottom, playerHudLeft: playerHud.offsetLeft, playerHudInset,
      };
      setArenaGeometry((prev) => Object.keys(next).some((key) => Math.abs(prev[key as keyof BattleArenaGeometry] - next[key as keyof BattleArenaGeometry]) > 1) ? next : prev);
    };
    sync();

    let rafId = 0;
    const scheduleSync = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(sync);
    };

    window.addEventListener('resize', scheduleSync);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleSync);
      observer.observe(arena);
      if (enemyInfoRef.current) observer.observe(enemyInfoRef.current);
      if (playerInfoRef.current) observer.observe(playerInfoRef.current);
    }
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleSync);
      if (observer) observer.disconnect();
    };
  }, [S.screen, S.enemy?.id, S.enemySub?.id, S.starter?.id, S.allySub?.id]);
  const pvpTurn = S.pvpState.turn;

  const {
    starter: stateStarter,
    enemy: stateEnemy,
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
    pvpStarter2,
  } = S;

  const selectStaticCore = useMemo(() => createBattleStaticCoreSelector(), []);
  const coreStatic = selectStaticCore({
    state: {
      starter: stateStarter,
      enemy: stateEnemy,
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
    },
    compactUI: UX.compactUI,
    scenes: SCENES,
  });

  const memoSceneStyles = useMemo(() => {
    if (!coreStatic) return null;
    const { scene, layout } = coreStatic;
    const resolvedBg = getBattleBackground(coreStatic.enemy, UX.lowPerfMode);
    const bgStyle: CSSProperties | undefined = resolvedBg
      ? { backgroundImage: `url(${resolvedBg})` }
      : undefined;
    return {
      sceneBgStyle: bgStyle,
      sceneSkyStyle: { "--scene-sky": scene.sky } as BattleCssVars,
      sceneGroundStyle: { "--scene-ground": scene.ground } as BattleCssVars,
      enemyInfoStyle: { "--battle-enemy-info-right": layout.enemyInfoRight } as BattleCssVars,
      playerInfoStyle: { "--battle-player-info-left": layout.playerInfoLeft } as BattleCssVars,
    };
  }, [coreStatic, UX.lowPerfMode]);

  const memoLaneSnapshot = useMemo(() => {
    if (!coreStatic) return null;
    const {
      isCoopBattle,
      hasDualUnits,
      coopUsingSub,
      showAllySub,
      showEnemySub,
      allyMainRoleSize,
      starterSubRoleSize,
      layout: {
        compactDual,
        enemyMainRightPct,
        enemySubRightPct,
        enemySubTopPct,
        playerMainLeftPct: rawMainLeftPct,
        playerMainBottomPct: rawMainBottomPct,
        playerSubLeftPct: rawSubLeftPct,
        playerSubBottomPct: rawSubBottomPct,
        mainPlayerSize: rawMainSize,
        subPlayerSize: rawSubSize,
        enemySize,
        enemyTopPct,
        playerComp,
        enemyComp,
        subComp,
      },
    } = coreStatic;
    const enemySubId = S.enemySub?.id ?? '';
    const enemySubIsEvolved = Boolean(S.enemySub?.isEvolved);
    const enemySubIsBossVisual = BOSS_IDS.has(normalizeBossVisualId(enemySubId));
    const isBossEnemy = BOSS_IDS.has(normalizeBossVisualId(coreStatic.enemy?.id));
    const snapshot = resolveBattleLaneSnapshot({
      arenaWidthPx: arenaWidth,
      compactDual,
      hasDualUnits,
      isCoopBattle,
      showAllySub,
      showEnemySub,
      coopUsingSub,
      playerComp,
      subComp,
      enemyComp,
      rawMainLeftPct,
      rawMainBottomPct,
      rawSubLeftPct,
      rawSubBottomPct,
      rawMainSize,
      rawSubSize,
      starterSubRoleSize,
      allyMainRoleSize,
      enemyMainRightPct,
      enemySubRightPct,
      enemyTopPct,
      enemySubTopPct,
      enemySize,
      enemySubId,
      enemySubIsBossVisual,
      enemySubIsEvolved,
      isBossEnemy,
    });
    const mainDim = showAllySub && coopUsingSub ? (playerComp > 1.3 ? (compactDual ? 0.58 : 0.68) : 0.84) : 1;
    const subDim = showAllySub && !coopUsingSub ? (subComp > 1.3 ? (compactDual ? 0.82 : 0.88) : 0.88) : 1;
    type OccupiedBounds = Array<ReturnType<typeof resolveBattleSpritePlacement>['bounds']>;
    const placementInput = (side: 'player' | 'enemy', frameWidth: number, compensation: number, xPct: number, yPct: number, avoid?: OccupiedBounds, minFrameWidth?: number) => ({
      arena: arenaGeometry, side, frameWidth, minFrameWidth, compensation,
      desiredCenterX: side === 'enemy' ? arenaWidth * (1 - xPct / 100) - frameWidth / 2 : arenaWidth * xPct / 100 + frameWidth / 2,
      desiredCenterY: side === 'enemy' ? arenaGeometry.height * yPct / 100 + frameWidth * 100 / 120 / 2 : arenaGeometry.height * (1 - yPct / 100) - frameWidth * 100 / 120 / 2,
      avoid,
    });
    const enemyInput = placementInput('enemy', snapshot.enemyMainWidthPx * arenaScale, enemyComp, snapshot.enemyMainRightPct, snapshot.enemyTopPct, undefined,
      isBossEnemy ? getBossFrameRequest(arenaWidth, false, hasDualUnits)
        : getEnemyFrameRequest(coreStatic.enemy.id, snapshot.enemyMainWidthPx * arenaScale));
    // The old horizontal lane budget can make the reserve tiny even when vertical room remains.
    const reserveWidth = (comp: number) => Math.min(arenaWidth * 0.34, 76 * Math.max(1, comp));
    const mainInput = placementInput('player', snapshot.playerMainWidthPx * arenaScale * mainDim, playerComp, snapshot.playerMainLeftPct, snapshot.playerMainBottomPct, undefined,
      showAllySub && coopUsingSub ? reserveWidth(playerComp) : undefined);
    const subInput = placementInput('player', snapshot.playerSubWidthPx * arenaScale * subDim, subComp, snapshot.playerSubLeftPct, snapshot.playerSubBottomPct, undefined,
      showAllySub && !coopUsingSub ? reserveWidth(subComp) : undefined);
    const subIsActive = coopUsingSub && showAllySub;
    const enemySubInput = placementInput('enemy', snapshot.enemySubWidthPx * arenaScale, getCompensation(coreStatic.spriteProfiles.enemySub ?? ''), snapshot.enemySubRightPct, snapshot.enemySubTopPct, undefined,
      enemySubIsBossVisual ? getBossFrameRequest(arenaWidth, true, hasDualUnits)
        : getEnemyFrameRequest(enemySubId, snapshot.enemySubWidthPx * arenaScale));
    const formation = resolveBattleFormation(enemyInput, subIsActive ? subInput : mainInput, {
      enemy: showEnemySub ? enemySubInput : undefined,
      player: showAllySub ? (subIsActive ? mainInput : subInput) : undefined,
    });
    const enemyMain = formation.enemy;
    const enemySub = formation.enemySub ?? resolveBattleSpritePlacement(enemySubInput);
    const playerMain = subIsActive ? formation.playerSub! : formation.player;
    const playerSub = subIsActive ? formation.player : formation.playerSub ?? resolveBattleSpritePlacement(subInput);
    return {
      ...snapshot,
      safe: { enemyMain, enemySub, playerMain, playerSub },
    };
  }, [coreStatic, arenaWidth, arenaGeometry, arenaScale, S.enemySub?.id, S.enemySub?.isEvolved]);

  const { measuredEnemyTarget, measuredPlayerTarget, measuredPlayerSubTarget } = useSpriteTargets({
    layoutSignal: memoLaneSnapshot,
    screen: S.screen,
    phase: S.phase,
    enemyId: S.enemy?.id,
    enemyIsEvolved: S.enemy?.isEvolved,
    enemySceneMType: S.enemy?.sceneMType,
    enemyMType: S.enemy?.mType,
    playerStageIdx: S.pStg,
    battleMode: S.battleMode,
    pvpTurn,
    battleRootRef,
    enemySpriteRef,
    playerSpriteRef,
    playerSubSpriteRef,
  });
  const memoFallbackTargets = useMemo(() => {
    if (!memoLaneSnapshot) return null;
    const target = ({ cx, cy }: { cx: number; cy: number }): BattleSpriteTarget => ({
      cx, cy, right: `${arenaWidth - cx}px`, top: `${cy}px`,
      flyRight: (arenaWidth - cx) / arenaWidth * 100, flyTop: cy / arenaGeometry.rootHeight * 100,
    });
    return { enemyMain: target(memoLaneSnapshot.safe.enemyMain), enemySub: target(memoLaneSnapshot.safe.enemySub), playerMain: target(memoLaneSnapshot.safe.playerMain), playerSub: target(memoLaneSnapshot.safe.playerSub) };
  }, [memoLaneSnapshot, arenaWidth, arenaGeometry.rootHeight]);

  const memoEffectRoute = useMemo(() => {
    if (!memoFallbackTargets) return null;
    const targets = { ...memoFallbackTargets,
      enemyMain: measuredEnemyTarget || memoFallbackTargets.enemyMain,
      playerMain: measuredPlayerTarget || memoFallbackTargets.playerMain,
      playerSub: measuredPlayerSubTarget || memoFallbackTargets.playerSub,
    };
    const keys = getSkillActorKeys(S.atkEffect || { type: '', idx: 0, lvl: 1 });
    const bounds = memoLaneSnapshot!.safe[keys.target].bounds;
    const emission = S.atkEffect?.skillId === 'boss:2' ? getSpriteMouthAnchor(coreStatic?.spriteProfiles[keys.source],
      { ...memoLaneSnapshot!.safe[keys.source], ...targets[keys.source] }, keys.source.startsWith('player')) : undefined;
    return { source: { ...targets[keys.source], ...(emission ? { emission } : {}) }, target: {
      ...targets[keys.target], size: Math.min(bounds.right - bounds.left, bounds.bottom - bounds.top),
    } };
  }, [memoFallbackTargets, memoLaneSnapshot, measuredEnemyTarget, measuredPlayerTarget, measuredPlayerSubTarget, S.atkEffect, coreStatic]);

  // ── Compute BattleFxTargets for particle/damage popup positioning ──
  const memoFxTargets = useMemo<BattleFxTargets>(() => {
    if (!memoFallbackTargets) return DEFAULT_FX_TARGETS;
    const pTarget = measuredPlayerTarget ?? memoFallbackTargets.playerMain;
    const subTarget = measuredPlayerSubTarget ?? memoFallbackTargets.playerSub;
    const eTarget = measuredEnemyTarget ?? memoFallbackTargets.enemyMain;
    const pCx = pTarget.cx ?? DEFAULT_FX_TARGETS.playerMain.x;
    const pCy = pTarget.cy ?? DEFAULT_FX_TARGETS.playerMain.y;
    const subCx = subTarget.cx ?? DEFAULT_FX_TARGETS.playerSub.x;
    const subCy = subTarget.cy ?? DEFAULT_FX_TARGETS.playerSub.y;
    const eCx = eTarget.cx ?? DEFAULT_FX_TARGETS.enemyMain.x;
    const eCy = eTarget.cy ?? DEFAULT_FX_TARGETS.enemyMain.y;

    return {
      playerMain: { x: Math.round(pCx), y: Math.round(pCy) },
      playerSub: { x: Math.round(subCx), y: Math.round(subCy) },
      enemyMain: { x: Math.round(eCx), y: Math.round(eCy) },
      enemyAbove: { x: Math.round(eCx), y: Math.round(eCy - 25) },
      playerAbove: { x: Math.round(pCx), y: Math.round(pCy - 30) },
    };
  }, [memoFallbackTargets, measuredEnemyTarget, measuredPlayerTarget, measuredPlayerSubTarget]);

  // Push FX targets to the module-level singleton for flow functions.
  useEffect(() => {
    updateBattleFxTargets(memoFxTargets);
    return () => resetBattleFxTargets();
  }, [memoFxTargets]);

  // ── Sprite animation styles (isolated memo to prevent animation restarts) ──
  // Animation CSS variables are separated from layout styles so that frequent
  // state changes (eHp, phase) don't cause the browser to re-assign identical
  // animation strings, which would restart running CSS animations mid-cycle.
  const enemyDefeatedFlag = S.eHp === 0 && (S.phase === "ko" || S.phase === "victory" || S.phase === "bossVictory");
  const enemyIsBossFlag = Boolean(coreStatic && BOSS_IDS.has(normalizeBossVisualId(coreStatic.enemy.id)));
  const enemyShatter = enemyDefeatedFlag
    && resolveEnemyDefeat({ isBoss: enemyIsBossFlag, finisherType: S.enemyFinisherType, lowPerfMode: UX.lowPerfMode }).shatter;
  // A defeated boss first flashes and shatters on the battlefield; the victory cinematic follows.
  const bossVictoryKey = S.phase === 'bossVictory' ? `${S.round}:${coreStatic?.enemy.id ?? ''}` : '';
  const [bossCinematicKey, setBossCinematicKey] = useState('');
  useEffect(() => {
    if (!bossVictoryKey) return;
    const delay = enemyShatter ? BOSS_DEFEAT_MS - 300 : 700;
    const id = window.setTimeout(() => setBossCinematicKey(bossVictoryKey), delay);
    return () => window.clearTimeout(id);
  }, [bossVictoryKey, enemyShatter]);
  const showBossCinematic = Boolean(bossVictoryKey) && bossCinematicKey === bossVictoryKey;
  const enemyLowHpFlag = Boolean(
    coreStatic && coreStatic.enemy.maxHp > 0 && S.eHp > 0 && S.eHp / coreStatic.enemy.maxHp < 0.25,
  );
  const { phase, selIdx, pHp, burnStack, tideStack, staticStack, tactics, frozen, shattered, enemyExposed,
    shadowShieldCD, bossCharging, chargeReady, atkEffect } = S;
  const subActive = Boolean(coreStatic?.coopUsingSub);
  const lights = useMemo(() => getActorLights({
    battleMode, phase, selIdx, starter: stateStarter, allySub, enemy: stateEnemy, pHp, pHpSub, eHp,
    burnStack, tideStack, staticStack, tactics, frozen, shattered, enemyExposed,
    shadowShieldCD, bossCharging, chargeReady, atkEffect,
  }, subActive), [battleMode, phase, selIdx, stateStarter, allySub, stateEnemy, pHp, pHpSub, eHp, burnStack, tideStack,
    staticStack, tactics, frozen, shattered, enemyExposed, shadowShieldCD, bossCharging, chargeReady, atkEffect, subActive]);
  const memoSpriteAnims = useMemo(() => {
    if (!coreStatic) return null;
    return resolveBattleSpriteAnimations({
      eAnim: S.eAnim,
      pAnim: S.pAnim,
      eSubAnim: S.eSubAnim,
      pSubAnim: S.pSubAnim,
      attackEffect: S.atkEffect,
      battleMode: S.battleMode,
      enemyIsBoss: enemyIsBossFlag,
      enemyDefeated: enemyDefeatedFlag,
      enemyLowHp: enemyLowHpFlag,
      enemyFinisherType: S.enemyFinisherType,
      lowPerfMode: UX.lowPerfMode,
    });
  }, [coreStatic, S.eAnim, S.pAnim, S.eSubAnim, S.pSubAnim, S.atkEffect, S.battleMode, enemyDefeatedFlag, UX.lowPerfMode, enemyLowHpFlag, enemyIsBossFlag, S.enemyFinisherType]);

  // ── Sprite layout styles (position, size, filter — no animation strings) ──
  const memoSpriteStyles = useMemo(() => {
    if (!coreStatic || !memoSpriteAnims || !memoLaneSnapshot) return null;
    const {
      isCoopBattle,
      coopUsingSub,
      showAllySub,
      layout: {
        compactDual,
        playerComp,
        subComp,
      },
    } = coreStatic;

    const hasSelectableCoopPair = isCoopBattle && showAllySub;
    const mainIsActive = !hasSelectableCoopPair || !coopUsingSub;
    const subIsActive = hasSelectableCoopPair && coopUsingSub;
    const mainFilter = !hasSelectableCoopPair
      ? "none"
      : mainIsActive
        ? "saturate(1) brightness(1) drop-shadow(0 0 12px rgba(99,102,241,0.7))"
        : "saturate(0.82) brightness(0.94)";
    const subFilter = !hasSelectableCoopPair
      ? "none"
      : subIsActive
        ? "saturate(1) brightness(1) drop-shadow(0 0 12px rgba(34,197,94,0.75))"
        : "saturate(0.82) brightness(0.94)";

    const {
      enemySubScale,
      enemySubSize,
      lanePlayerMainScale: resolvedPlayerMainScale,
      lanePlayerSubScale: resolvedPlayerSubScale,
      laneEnemyMainScale: resolvedEnemyMainScale,
      laneEnemySubScale: resolvedEnemySubScale,
      safe,
    } = memoLaneSnapshot;

    const anchorStyle = (placement: ReturnType<typeof resolveBattleSpritePlacement>, rawSize: number, z: number): BattleCssVars => ({
      left: placement.left, top: placement.top, width: placement.width, height: placement.height, zIndex: z,
      '--sprite-raw-width': `${rawSize}px`,
      '--battle-sprite-fit-scale': placement.scale,
      '--battle-lunge-x': `${placement.lungeX}px`,
      '--battle-lunge-y': `${placement.lungeY}px`,
      '--battle-dodge-x': `${placement.dodgeX}px`,
      '--battle-dodge-y': `${placement.dodgeY}px`,
    });
    return {
      enemySubSize,
      lanePlayerMainScale: resolvedPlayerMainScale,
      laneEnemyMainScale: resolvedEnemyMainScale,
      enemyMainSpriteStyle: {
        ...anchorStyle(safe.enemyMain, coreStatic.layout.enemySize, 6),
        "--battle-enemy-main-scale": resolvedEnemyMainScale.toFixed(3),
        "--enemy-main-anim": memoSpriteAnims.enemyMain,
      } as BattleCssVars,
      enemySubSpriteStyle: {
        ...anchorStyle(safe.enemySub, enemySubSize, 4),
        "--enemy-sub-scale": enemySubScale,
        "--battle-enemy-sub-scale": resolvedEnemySubScale.toFixed(3),
        "--enemy-sub-anim": memoSpriteAnims.enemySub,
      } as BattleCssVars,
      playerMainSpriteStyle: {
        ...anchorStyle(safe.playerMain, memoLaneSnapshot.mainPlayerSize, coopUsingSub ? 4 : 6),
        "--player-main-filter": mainFilter,
        "--battle-player-main-scale": resolvedPlayerMainScale.toFixed(3),
        "--player-main-z": coopUsingSub ? "4" : "6",
        "--player-main-opacity": mainIsActive ? "1" : ".82",
        "--battle-player-main-dim-scale": mainIsActive
          ? "1"
          : ((playerComp || 1) > 1.3 ? (compactDual ? ".58" : ".68") : ".84"),
        "--player-main-anim": memoSpriteAnims.playerMain,
      } as BattleCssVars,
      playerSubSpriteStyle: {
        ...anchorStyle(safe.playerSub, memoLaneSnapshot.subPlayerSize, coopUsingSub ? 6 : 4),
        "--player-sub-filter": subFilter,
        "--battle-player-sub-scale": resolvedPlayerSubScale.toFixed(3),
        "--player-sub-z": coopUsingSub ? "6" : "4",
        "--player-sub-opacity": subIsActive ? "1" : ".82",
        "--battle-player-sub-dim-scale": subIsActive
          ? "1"
          : ((subComp || 1) > 1.3 ? (compactDual ? ".82" : ".88") : ".88"),
        "--player-sub-anim": memoSpriteAnims.playerSub,
      } as BattleCssVars,
    };
  }, [coreStatic, memoSpriteAnims, memoLaneSnapshot]);

  // ─── Battle screen locals ───
  const coreRuntime = useMemo(() => buildBattleRuntimeCore({
    state: {
      battleMode,
      starter: stateStarter,
      pvpStarter2,
      enemy: stateEnemy,
      pvpState: S.pvpState,
      charge: S.charge,
      chargeReady: S.chargeReady,
      sealedMove: S.sealedMove,
      mLvls: S.mLvls,
      mHits: S.mHits,
    },
    activeStarter: coreStatic?.activeStarter || null,
  }), [
    battleMode,
    stateEnemy,
    stateStarter,
    pvpStarter2,
    S.pvpState,
    S.charge,
    S.chargeReady,
    S.sealedMove,
    S.mLvls,
    S.mHits,
    coreStatic?.activeStarter,
  ]);

  const isAnswerReview = S.phase === "review";
  // While the boss shatters, taps wait; the cinematic itself can be skipped.
  const canTapAdvance = S.phase === "text" || isAnswerReview || S.phase === "victory" || (S.phase === "bossVictory" && showBossCinematic);
  const handleAdvance = A.advance;
  const handleAdvanceKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>) => {
    if (!canTapAdvance) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleAdvance();
    }
  }, [canTapAdvance, handleAdvance]);
  const handleOpenBattleSettings = useCallback(() => {
    onOpenSettings('battle');
  }, [onOpenSettings]);
  const handlePauseOverlayKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      A.togglePause();
    }
  }, [A]);
  const question = S.q;
  const enemySkillTurn = S.enemySkillState?.main.turn ?? 0;
  const battlefield = useMemo(() => S.eHp > 0 ? getBattlefieldState(S.enemy?.id, S.battleMode,
    S.bossTurn, enemySkillTurn, S.bossPhase) : null,
  [S.enemy?.id, S.battleMode, S.bossTurn, enemySkillTurn, S.bossPhase, S.eHp]);
  const bossIntent = useMemo(() => getBossIntent({
    battleMode: S.battleMode,
    enemyId: S.enemy?.id,
    hp: S.eHp,
    maxHp: S.enemy?.maxHp ?? 0,
    bossTurn: S.bossTurn,
    bossCharging: S.bossCharging,
    sealedMove: S.sealedMove,
    frozen: S.frozen,
  }), [S.battleMode, S.enemy?.id, S.enemy?.maxHp, S.eHp, S.bossTurn, S.bossCharging, S.sealedMove, S.frozen]);
  const feedback = S.fb;
  const questionTypeLabel = useMemo(() => (!question
    ? ""
    : question.op === "×" ? t("battle.qtype.mul")
    : question.op === "÷" ? t("battle.qtype.div")
    : question.op === "+" ? t("battle.qtype.add")
    : question.op === "-" ? t("battle.qtype.sub")
    : question.op === "mixed2" ? t("battle.qtype.mixed2")
    : question.op === "mixed3" ? t("battle.qtype.mixed3")
    : question.op === "mixed4" ? t("battle.qtype.mixed4")
    : question.op === "unknown1" ? t("battle.qtype.unknown1")
    : question.op === "unknown2" ? t("battle.qtype.unknown2")
    : question.op === "unknown3" ? t("battle.qtype.unknown3")
    : question.op === "unknown4" ? t("battle.qtype.unknown4")
    : question.op === "frac_cmp" ? t("battle.qtype.fracCmp")
    : question.op === "frac_same" ? t("battle.qtype.fracSame")
    : question.op === "frac_diff" ? t("battle.qtype.fracDiff")
    : question.op === "frac_muldiv" ? t("battle.qtype.fracMulDiv")
    : question.op === "dec_add" ? t("battle.qtype.decAdd")
    : question.op === "dec_frac" ? t("battle.qtype.decFrac")
    : question.op === "dec_mul" ? t("battle.qtype.decMul")
    : question.op === "dec_div" ? t("battle.qtype.decDiv")
    : t("battle.qtype.mixed")), [question, t]);
  const impactPhaseClass = showHeavyFx ? `battle-impact-${impactPhase}` : "battle-impact-idle";
  const battleRootClassName = useMemo(() => (
    `battle-root ${UX.compactUI ? "compact-ui" : ""} ${UX.lowPerfMode ? "low-perf" : ""} ${canTapAdvance ? "battle-root-advance" : ""} ${S.phase === "bossIntro" ? "boss-intro-active" : ""} ${S.phase === "bossVictory" ? "boss-victory-active" : ""} ${impactPhaseClass}`
  ), [UX.compactUI, UX.lowPerfMode, canTapAdvance, impactPhaseClass, S.phase]);
  const battlePanelClassName = useMemo(
    () => `battle-panel ${S.phase === "question" || S.phase === "review" ? "is-question" : "is-normal"}`,
    [S.phase],
  );

  if (!coreStatic) return (
    <div className="battle-loading-wrap">
      <div className="battle-loading-icon">⚔️</div>
      <div className="battle-loading-text">{t("app.loading.battle")}</div>
    </div>
  );

  const {
    starter,
    enemy,
    st,
    isCoopBattle,
    showEnemySub,
    showAllySub,
    coopCanSwitch,
    coopUsingSub,
    activeStarter,
    eSvg,
    eSubSvg,
    pSubSvg,
    pSvg,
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
  } = coreStatic;

  const {
    pvpActiveCharge,
    pvpActiveCombo,
    pvpActiveSpecDefReady,
    chargeDisplay,
    chargeReadyDisplay,
    moveRuntime,
    pvpEnemyBurn,
    pvpEnemyFreeze,
    pvpEnemyParalyze,
    pvpEnemyStatic,
    pvpEnemyCombo,
    pvpEnemySpecDef,
    pvpPlayerBurn,
    pvpPlayerFreeze,
    pvpPlayerParalyze,
    pvpPlayerStatic,
    pvpPlayerCombo,
    pvpPlayerSpecDef,
  } = coreRuntime;

  const personalityContext = { enemy: S.enemy, hp: S.eHp, state: S.enemyBehavior?.main, battleMode: S.battleMode };

  const pvpComboTrigger = PVP_BALANCE.passive.specDefComboTrigger || 4;
  const {
    mainPlayerSize: rawMainSize,
    subPlayerSize: rawSubSize,
    enemySize: eSize,
    playerComp,
    enemyComp,
  } = layout;
  // Co-op role swap: when sub is active, render it at its own "main-role" size,
  // and render main starter at its own "sub-role" size for clearer turn ownership.
  const mainPlayerSize = coopUsingSub ? starterSubRoleSize : rawMainSize;
  const subPlayerSize = coopUsingSub ? allyMainRoleSize : rawSubSize;
  const playerMainVisualScale = Math.max(0.45, Math.min(1.1, 1 / (playerComp || 1)));
  const enemyMainVisualScale = Math.max(0.45, Math.min(1.1, 1 / (enemyComp || 1)));

  const effectTarget = memoEffectRoute!.target;
  const selectedMove = activeStarter && S.selIdx != null
    ? activeStarter.moves[S.selIdx]
    : null;
  const specDefReadyLabel = starter.type === "fire"
    ? t("battle.specDef.fire")
    : starter.type === "water"
      ? t("battle.specDef.water")
      : starter.type === "ice"
        ? t("battle.specDef.ice")
      : starter.type === "electric"
        ? t("battle.specDef.electric")
        : starter.type === "steel"
          ? t("battle.specDef.steel")
        : starter.type === "light"
          ? t("battle.specDef.light")
          : t("battle.specDef.grass");
  const specDefToneClass = starter.type === "fire"
    ? "battle-pill-specdef-fire"
    : starter.type === "water"
      ? "battle-pill-specdef-water"
      : starter.type === "ice"
        ? "battle-pill-specdef-water"
      : starter.type === "electric"
        ? "battle-pill-specdef-electric"
        : starter.type === "light"
          ? "battle-pill-specdef-light"
          : "battle-pill-specdef-grass";
  const {
    sceneBgStyle,
    sceneSkyStyle,
    sceneGroundStyle,
    enemyInfoStyle,
    playerInfoStyle,
  } = memoSceneStyles!;
  const enemyId = enemy.id;
  const weatherSeed = `${sceneKey}-${enemyId}-${S.round}-${S.battleMode}`;
  const {
    enemyMainSpriteStyle,
    enemySubSpriteStyle,
    playerMainSpriteStyle,
    playerSubSpriteStyle,
    enemySubSize,
    lanePlayerMainScale,
    laneEnemyMainScale,
  } = memoSpriteStyles!;
  const coOpBossSubIntro = isCoopBattle
    && showEnemySub
    && Boolean(S.enemySub?.name)
    && Boolean(eSubSvg);

  return (
    <div
      id="main-content"
      ref={battleRootRef}
      className={battleRootClassName}
      data-paused={S.gamePaused}
      style={impactStyle}
      role={canTapAdvance ? "button" : undefined}
      tabIndex={canTapAdvance ? 0 : -1}
      aria-label={canTapAdvance ? t("a11y.battle.advance") : undefined}
      onKeyDown={handleAdvanceKeyDown}
      onClick={canTapAdvance ? handleAdvance : undefined}
    >
      {/* Boss intro cinematic overlay */}
      {S.phase === 'bossIntro' && (
        <BossIntroOverlay
          key={`${S.round}:${enemy.id}:${S.enemySub?.id || ''}`}
          paused={S.gamePaused}
          enemyName={enemy.name}
          enemySvg={eSvg}
          enemyProfileKey={coreStatic.spriteProfiles.enemyMain}
          enemySize={eSize}
          enemySubName={coOpBossSubIntro ? S.enemySub?.name : undefined}
          enemySubSvg={coOpBossSubIntro ? (eSubSvg ?? undefined) : undefined}
          enemySubProfileKey={coOpBossSubIntro ? coreStatic.spriteProfiles.enemySub : undefined}
          enemySubSize={coOpBossSubIntro ? enemySubSize : undefined}
          onComplete={handleAdvance}
        />
      )}

      {/* Boss victory cinematic overlay */}
      {S.phase === 'bossVictory' && showBossCinematic && (
        <BossVictoryOverlay
          key={`${S.round}:${enemy.id}`}
          paused={S.gamePaused}
          enemyName={enemy.name}
          onComplete={handleAdvance}
        />
      )}

      {/* Pause overlay */}
      {S.gamePaused && <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="battle-pause-title"
        tabIndex={0}
        className={`battle-pause-overlay ${UX.lowPerfMode ? "low-perf" : ""}`}
        onKeyDown={handlePauseOverlayKeyDown}
        onClick={A.togglePause}
      >
        <div className="battle-pause-icon">⏸️</div>
        <div id="battle-pause-title" className="battle-pause-title">{t("app.pause.title")}</div>
        <div className="battle-pause-hint">{t("app.pause.hint")}</div>
      </div>}

      <BattleFxLayer
        t={t}
        showHeavyFx={showHeavyFx}
        lowPerfMode={UX.lowPerfMode}
        impactPhase={impactPhase}
        sceneType={sceneKey}
        atkEffect={S.atkEffect}
        effectTarget={effectTarget}
        effectSource={memoEffectRoute!.source}
        arenaSize={arenaGeometry}
        dmgs={S.dmgs}
        parts={S.parts}
        battleMode={S.battleMode}
        moveLevelUpIdx={S.mLvlUp}
        starter={activeStarter || starter}
        moveLvls={S.mLvls}
        achPopup={S.achPopup}
        collectionPopup={S.collectionPopup}
        phase={S.phase}
        enemyDrops={enemy.drops}
        defAnim={S.defAnim}
        effMsg={S.effMsg}
        onRemoveDamage={A.rmD}
        onRemoveParticle={A.rmP}
        onDismissAchievement={A.dismissAch}
        onDismissCollectionPopup={A.dismissCollectionPopup}
      />

      {/* ═══ Battle arena ═══ */}
      <div className="battle-arena" ref={battleArenaRef} style={arenaScaleStyle} data-lighting={getEffectLighting(sceneKey)}>
        <BattleSceneLayers
          showHeavyFx={showHeavyFx}
          bgStyle={sceneBgStyle}
          skyStyle={sceneSkyStyle}
          groundStyle={sceneGroundStyle}
          Deco={scene.Deco}
        />
        {battlefield ? <BattlefieldLayer field={battlefield} paused={S.gamePaused} lowPerf={!showHeavyFx || UX.lowPerfMode} /> : <BattleWeatherLayer
          sceneType={sceneKey}
          seed={weatherSeed}
          enabled={showHeavyFx && !S.gamePaused}
          reduced={UX.compactUI || UX.autoLowEnd}
        />}

        <BattleSkillEffect
          effect={S.atkEffect}
          source={memoEffectRoute!.source}
          target={effectTarget}
          arena={arenaGeometry}
          scene={sceneKey}
          paused={S.gamePaused}
          lowPerf={!showHeavyFx || UX.lowPerfMode}
          warmSkillId={getCharacterSkillId((activeStarter || starter).id, S.selIdx ?? 0)}
          warmType={moveRuntime[S.selIdx ?? 0]?.effectType ?? starter.type}
          warmEnemySkillId={S.battleMode === 'pvp' || S.eHp <= 0 ? undefined : getEnemySkill(enemy,
            enemySkillTurn, bossIntent?.charging || bossIntent?.event === 'start_charge').skillId}
          warmEnemyType={enemy.id === 'boss_sword_god' ? 'steel' : enemy.mType}
          warmSubSkillId={isCoopBattle && showEnemySub && S.enemySub && (S.eHpSub ?? 0) > 0
            ? getEnemySkill(S.enemySub, S.enemySkillState?.sub.turn).skillId : undefined}
          warmSubType={S.enemySub?.id === 'boss_sword_god' ? 'steel' : S.enemySub?.mType}
        />

        {/* Enemy info */}
        <BattleEnemyInfoPanel
          panelRef={enemyInfoRef}
          t={t}
          style={enemyInfoStyle}
          enemy={enemy}
          enemyHp={S.eHp}
          showEnemySub={showEnemySub}
          enemySub={S.enemySub}
          enemySubHp={S.eHpSub}
          battleMode={S.battleMode}
          pvpEnemyBarActive={pvpEnemyBarActive}
          pvpComboTrigger={pvpComboTrigger}
          pvpEnemyBurn={pvpEnemyBurn}
          pvpEnemyFreeze={pvpEnemyFreeze}
          pvpEnemyParalyze={pvpEnemyParalyze}
          pvpEnemyStatic={pvpEnemyStatic}
          pvpEnemyCombo={pvpEnemyCombo}
          pvpEnemySpecDef={pvpEnemySpecDef}
          burnStack={S.burnStack}
          frozen={S.frozen}
          staticStack={S.staticStack}
          bossPhase={S.bossPhase}
          bossCharging={S.bossCharging}
          enemyBehavior={S.enemyBehavior}
          enemySkillState={S.enemySkillState}
          canVaryMoves={moveRuntime.filter((move) => !move.locked).length > 1}
        />

        <BattleArenaSprites
          showHeavyFx={showHeavyFx}
          spriteProfiles={coreStatic.spriteProfiles}
          spriteAnimations={memoSpriteAnims!}
          enemy={enemy}
          starterType={starter.type}
          showEnemySub={showEnemySub}
          showAllySub={showAllySub}
          eSvg={eSvg}
          pSvg={pSvg}
          eSubSvg={eSubSvg}
          pSubSvg={pSubSvg}
          eSize={eSize}
          enemySubSize={enemySubSize}
          mainPlayerSize={mainPlayerSize}
          subPlayerSize={subPlayerSize}
          playerMainVisualScale={playerMainVisualScale * lanePlayerMainScale}
          enemyMainVisualScale={enemyMainVisualScale * laneEnemyMainScale}
          enemySpriteRef={enemySpriteRef}
          playerSpriteRef={playerSpriteRef}
          playerSubSpriteRef={playerSubSpriteRef}
          enemyMainSpriteStyle={enemyMainSpriteStyle}
          enemySubSpriteStyle={enemySubSpriteStyle}
          lights={lights}
          playerMainSpriteStyle={playerMainSpriteStyle}
          playerSubSpriteStyle={playerSubSpriteStyle}
          enemyShatter={enemyShatter}
          enemyPersonalityPose={!S.eAnim && !S.gamePaused && !enemyDefeatedFlag ? getPersonalityCue(personalityContext) : null}
        />

        {/* Player info */}
        <BattlePlayerInfoPanel
          panelRef={playerInfoRef}
          t={t}
          style={playerInfoStyle}
          battleMode={S.battleMode}
          pLvl={S.pLvl}
          pHp={S.pHp}
          pHpSub={S.pHpSub}
          pExp={S.pExp}
          expNext={S.expNext}
          mainMaxHp={mainMaxHp}
          subMaxHp={subMaxHp}
          stName={st.name}
          isCoopBattle={isCoopBattle}
          coopUsingSub={coopUsingSub}
          showAllySub={showAllySub}
          allySub={S.allySub}
          mainBarActive={mainBarActive}
          subBarActive={subBarActive}
          pvpComboTrigger={pvpComboTrigger}
          pvpPlayerBurn={pvpPlayerBurn}
          pvpPlayerFreeze={pvpPlayerFreeze}
          pvpPlayerParalyze={pvpPlayerParalyze}
          pvpPlayerStatic={pvpPlayerStatic}
          pvpPlayerCombo={pvpPlayerCombo}
          pvpPlayerSpecDef={pvpPlayerSpecDef}
          cursed={S.cursed}
          poisoned={S.effMsg?.color === '#7c3aed'}
        />

      </div>

      {/* Stable stage above; all transient status notices stay in the control panel. */}
      <div ref={battlePanelRef} className={battlePanelClassName}>
        <BattleStatusOverlay
          t={t}
          lowPerfMode={UX.lowPerfMode}
          streak={S.streak}
          passiveCount={S.passiveCount}
          specDef={S.specDef}
          timedMode={S.timedMode}
          diffLevel={S.diffLevel}
          chargeDisplay={chargeDisplay}
          chargeReadyDisplay={chargeReadyDisplay}
          bossPhase={S.bossPhase}
          specDefToneClass={specDefToneClass}
          specDefReadyLabel={specDefReadyLabel}
          bossCharging={S.bossCharging && S.phase !== 'menu' && S.phase !== 'question' && S.phase !== 'review' && S.phase !== 'playerAtk'}
        />
        {/* Move menu */}
        {S.phase === 'menu' && activeStarter && (
          <BattleMoveMenu
            t={t}
            activeStarter={activeStarter}
            isCoopBattle={isCoopBattle}
            coopUsingSub={coopUsingSub}
            coopCanSwitch={coopCanSwitch}
            battleMode={S.battleMode}
            pvpTurn={pvpTurn}
            pvpActiveCharge={pvpActiveCharge}
            pvpActiveCombo={pvpActiveCombo}
            pvpActiveSpecDefReady={pvpActiveSpecDefReady}
            pvpComboTrigger={pvpComboTrigger}
            chargeDisplay={chargeDisplay}
            sealedTurns={S.sealedTurns}
            moveRuntime={moveRuntime}
            playerGrade={S.playerGrade}
            inventory={S.inventory}
            bossIntent={bossIntent}
            battlefield={battlefield}
            personalityContext={personalityContext}
            enemySkillContext={{ enemy, state: S.enemySkillState?.main ?? { turn: 0, disrupted: false } }}
            shadowWard={getShadowWard(S.enemy?.id, S.battleMode, S.shadowShieldCD, S.eHp, S.enemy?.maxHp ?? 0)}
            burnStack={S.burnStack}
            tideStack={S.tideStack}
            tactics={S.tactics}
            cursed={S.cursed}
            staticStack={S.staticStack}
            enemyExposed={S.enemyExposed}
            shattered={S.shattered}
            onSelectMove={A.selectMove}
            onUseItem={A.useItem}
            onToggleCoopActive={A.toggleCoopActive}
            onTogglePause={A.togglePause}
            onOpenSettings={handleOpenBattleSettings}
            onQuitGame={A.quitGame}
          />
        )}

        {/* Question panel */}
        {(S.phase === 'question' || isAnswerReview) && question && activeStarter && selectedMove && (
          <BattleQuestionPanel
            t={t}
            question={question}
            feedback={feedback}
            reviewMessage={isAnswerReview ? S.bText : undefined}
            activeStarter={activeStarter}
            selectedMove={selectedMove}
            skillId={getCharacterSkillId(activeStarter.id, S.selIdx ?? -1)}
            questionTypeLabel={questionTypeLabel}
            timedMode={S.timedMode}
            answered={S.answered}
            questionTimerSec={S.questionTimerSec}
            timerSubscribe={V.timerSubscribe}
            getTimerSnapshot={V.getTimerLeft}
            onAnswer={A.onAns}
            hintsRevealed={S.hintsRevealed}
            hintSteps={getLearningHintSteps(question, t)}
            hintCost={getLearningHintCost(question, S.hintsRevealed, BALANCE_CONFIG.hint.costPerStep)}
            currentXp={S.pExp}
            onRequestHint={A.requestHint}
          />
        )}

        {/* Text box */}
        {(S.phase === "text" || S.phase === "playerAtk" || S.phase === "enemyAtk" || S.phase === "victory" || S.phase === "ko"
          || (isAnswerReview && !(question && activeStarter && selectedMove)))
          && <TextBox text={S.bText} onClick={canTapAdvance ? handleAdvance : undefined} />}
      </div>
    </div>
  );
}

export default memo(BattleScreenComponent, areBattleScreenPropsEqual);
