import { useCallback } from 'react';
import type { Dispatch, MutableRefObject } from 'react';
import type { BattleMode, EnemyVm, SaveSlot, ScreenName, StarterVm } from '../../types/battle';
import type { BattleAction, BattleState } from './battleReducer.ts';
import { buildSaveSnapshot, loadSave, saveSlot, writeSave, type Checkpoint, type LoadedSave } from '../../utils/savegame.ts';
import { useBattleStateRef, useStableCallback } from '../useBattleRuntime.ts';
import { expeditionRoster, type ExpeditionRun } from '../../utils/expeditionRun.ts';

type SaveRuntimeState = {
  allySub?: StarterVm | null;
};

type UseBattleSaveFlowArgs = {
  checkpoint: MutableRefObject<Checkpoint | null>;
  battleMode: BattleMode;
  hasChallengeRun: boolean;
  starter: StarterVm | null;
  timedMode: boolean;
  battle: BattleState;
  coopActiveSlot: 'main' | 'sub';
  enemies: EnemyVm[];
  sr: { current: SaveRuntimeState };
  setBattleMode: (mode: BattleMode) => void;
  setTimedMode: (next: boolean) => void;
  setEnemies: (next: EnemyVm[]) => void;
  setStarter: (next: StarterVm | null) => void;
  setCoopActiveSlot: (slot: 'main' | 'sub') => void;
  dispatchBattle: Dispatch<BattleAction>;
  invalidateAsyncWork: () => void;
  beginRun: () => void;
  clearTimer: () => void;
  resetRunRuntimeState: () => void;
  initSession: (starter: StarterVm, timedMode: boolean) => void;
  setScreen: (screen: ScreenName) => void;
  startBattle: (idx: number, roster?: EnemyVm[], restored?: LoadedSave) => void;
  getExpeditionRun: () => ExpeditionRun | null;
  setExpeditionRun: (run: ExpeditionRun | null) => void;
};

type UseBattleSaveFlowResult = {
  startBattleWithSave: (idx: number, roster?: EnemyVm[]) => void;
  /** Persist the run so it can resume at `nextRound` (a battle, or the map when the expedition is there). */
  saveMidRun: (nextRound: number, roster?: EnemyVm[]) => boolean;
  resumeFromSave: (slot?: SaveSlot) => void;
};

export function useBattleSaveFlow(args: UseBattleSaveFlowArgs): UseBattleSaveFlowResult {
  const saveMidRunContextRef = useBattleStateRef({
    checkpoint: args.checkpoint,
    battleMode: args.battleMode,
    hasChallengeRun: args.hasChallengeRun,
    starter: args.starter,
    timedMode: args.timedMode,
    battle: args.battle,
    coopActiveSlot: args.coopActiveSlot,
    enemies: args.enemies,
    sr: args.sr,
    getExpeditionRun: args.getExpeditionRun,
  });
  const saveMidRunImpl = useCallback((nextRound: number, roster?: EnemyVm[]) => {
    const ctx = saveMidRunContextRef.current;
    const slot = saveSlot(ctx.battleMode, ctx.timedMode, ctx.hasChallengeRun);
    if (!slot || !ctx.starter) return false;
    const snapshot = buildSaveSnapshot({
      battleMode: ctx.battleMode,
      timedMode: ctx.timedMode,
      nextRound,
      starter: ctx.starter,
      allySub: ctx.sr.current.allySub ?? null,
      coopActiveSlot: ctx.coopActiveSlot,
      battle: ctx.battle,
      enemies: roster ?? ctx.enemies,
      expedition: ctx.battleMode === 'single' ? ctx.getExpeditionRun() : null,
    });
    if (!writeSave(snapshot)) return false;
    ctx.checkpoint.current = { slot, id: snapshot.saveId ?? snapshot.ts };
    return true;
  }, [saveMidRunContextRef]);
  const saveMidRun = useStableCallback(saveMidRunImpl);

  const startBattleWithSave = useStableCallback((idx: number, roster?: EnemyVm[]) => {
    if (idx > 0) saveMidRun(idx, roster);
    args.startBattle(idx, roster);
  });

  const resumeFromSaveContextRef = useBattleStateRef({
    checkpoint: args.checkpoint,
    setBattleMode: args.setBattleMode,
    setTimedMode: args.setTimedMode,
    setEnemies: args.setEnemies,
    setStarter: args.setStarter,
    setCoopActiveSlot: args.setCoopActiveSlot,
    dispatchBattle: args.dispatchBattle,
    invalidateAsyncWork: args.invalidateAsyncWork,
    beginRun: args.beginRun,
    clearTimer: args.clearTimer,
    resetRunRuntimeState: args.resetRunRuntimeState,
    initSession: args.initSession,
    setScreen: args.setScreen,
    startBattle: args.startBattle,
    setExpeditionRun: args.setExpeditionRun,
  });
  const resumeFromSaveImpl = useCallback((slot?: SaveSlot) => {
    const saved = loadSave(slot);
    if (!saved) return;
    const ctx = resumeFromSaveContextRef.current;

    const expedition = saved.battleMode === 'single' ? saved.expedition : null;
    const enemies = expedition ? expeditionRoster(expedition) : saved.enemies;
    ctx.setBattleMode(saved.battleMode);
    ctx.setTimedMode(saved.timedMode);
    ctx.setExpeditionRun(expedition);
    ctx.setEnemies(enemies);
    ctx.setStarter(saved.starter);
    ctx.setCoopActiveSlot(saved.coopActiveSlot);

    const partnerSub = saved.allySub;
    ctx.dispatchBattle({
      type: 'reset_run',
      patch: {
        diffLevel: saved.battle.diffLevel,
        allySub: partnerSub,
        pHpSub: saved.battle.pHpSub,
        pHp: saved.battle.pHp,
        pStg: saved.battle.pStg,
      },
    });
    ctx.dispatchBattle({
      type: 'patch',
      patch: {
        pExp: saved.battle.pExp,
        pLvl: saved.battle.pLvl,
        streak: saved.battle.streak,
        passiveCount: saved.battle.passiveCount,
        charge: saved.battle.charge,
        tC: saved.battle.tC,
        tW: saved.battle.tW,
        defeated: saved.battle.defeated,
        maxStreak: saved.battle.maxStreak,
        mHits: saved.battle.mHits,
        mLvls: saved.battle.mLvls,
      },
    });

    ctx.invalidateAsyncWork();
    ctx.beginRun();
    ctx.checkpoint.current = saved.checkpoint;
    ctx.clearTimer();
    ctx.resetRunRuntimeState();
    ctx.initSession(saved.starter, saved.timedMode);
    if (expedition?.atMap) {
      // Saved while choosing a route: return to the map, not into a battle.
      ctx.setScreen('worldmap');
      return;
    }
    ctx.setScreen('battle');
    ctx.startBattle(saved.nextRound, enemies, saved);
  }, [resumeFromSaveContextRef]);
  const resumeFromSave = useStableCallback(resumeFromSaveImpl);

  return {
    startBattleWithSave,
    saveMidRun,
    resumeFromSave,
  };
}
