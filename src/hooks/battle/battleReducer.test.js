import assert from 'node:assert/strict';
import test from 'node:test';
import { battleReducer, createInitialBattleState } from './battleReducer.ts';

test('a new target clears all tactic links without losing earned energy between rounds', () => {
  const state = { ...createInitialBattleState(), enemySub: { id: 'slime', maxHp: 80 }, charge: 2,
    tactics: { roots: 3, stance: true, seal: true, response: 'aegis' } };
  for (const type of ['start_battle', 'promote_enemy_sub', 'reset_run']) {
    const next = battleReducer(state, { type });
    assert.deepEqual(next.tactics, createInitialBattleState().tactics);
    assert.equal(next.charge, type === 'reset_run' ? 0 : 2);
  }
});

test('skill cycles reset per encounter and a promoted reserve keeps its own action index', () => {
  const state = createInitialBattleState();
  state.enemySkillState.main = { turn: 3, disrupted: true };
  state.enemySkillState.sub = { turn: 1, disrupted: false };
  state.enemySub = { id: 'fire', maxHp: 80 };
  const promoted = battleReducer(state, { type: 'promote_enemy_sub' });
  assert.deepEqual(promoted.enemySkillState.main, { turn: 1, disrupted: false });
  assert.notEqual(promoted.enemySkillState.main, state.enemySkillState.sub);
  assert.deepEqual(promoted.enemySkillState.sub, { turn: 0, disrupted: false });
  for (const type of ['start_battle', 'reset_run']) {
    assert.deepEqual(battleReducer(state, { type }).enemySkillState, createInitialBattleState().enemySkillState);
  }
});

test('personality tactics are per enemy, reset for a new battle, and promote with the reserve', () => {
  const state = createInitialBattleState();
  const other = createInitialBattleState();
  assert.notEqual(state.enemyBehavior.main, state.enemyBehavior.sub);
  assert.notEqual(state.enemyBehavior.main, other.enemyBehavior.main);
  state.enemyBehavior.main.anger = 2;
  state.enemyBehavior.sub.guardSpent = true;
  state.enemySub = { id: 'slime', maxHp: 80 };
  const promoted = battleReducer(state, { type: 'promote_enemy_sub' });
  assert.equal(promoted.enemyBehavior.main.anger, 0);
  assert.equal(promoted.enemyBehavior.main.guardSpent, true);
  assert.equal(promoted.enemyBehavior.sub.guardSpent, false);
  assert.notEqual(promoted.enemyBehavior.main, state.enemyBehavior.sub);
  for (const type of ['start_battle', 'reset_run']) {
    const reset = battleReducer(state, { type });
    assert.deepEqual(reset.enemyBehavior, other.enemyBehavior);
  }
});

test('battleReducer set_field supports value and updater function', () => {
  let state = createInitialBattleState();
  state = battleReducer(state, { type: "set_field", key: "pHp", value: 88 });
  assert.equal(state.pHp, 88);

  state = battleReducer(state, { type: "set_field", key: "pHp", value: (prev) => prev - 13 });
  assert.equal(state.pHp, 75);
});

test('battleReducer reset_run restores run defaults', () => {
  let state = createInitialBattleState();
  state = battleReducer(state, { type: "set_field", key: "pLvl", value: 5 });
  state = battleReducer(state, { type: "set_field", key: "defeated", value: 4 });
  state = battleReducer(state, { type: "set_field", key: "bossCharging", value: true });

  state = battleReducer(state, { type: "reset_run", patch: { diffLevel: 3 } });
  assert.equal(state.pLvl, 1);
  assert.equal(state.defeated, 0);
  assert.equal(state.bossCharging, false);
  assert.equal(state.diffLevel, 3);
});

test('battleReducer start_battle initializes per-battle status and boss phase', () => {
  const boss = { id: "boss", maxHp: 180 };
  const normal = { id: "slime", maxHp: 40 };
  const partner = { id: "ghost", maxHp: 66 };
  let state = createInitialBattleState();

  state = battleReducer(state, { type: "start_battle", enemy: normal, enemySub: partner, round: 2 });
  assert.equal(state.enemy, normal);
  assert.equal(state.eHp, 40);
  assert.equal(state.enemySub, partner);
  assert.equal(state.eHpSub, 66);
  assert.equal(state.round, 2);
  assert.equal(state.bossPhase, 0);

  state = battleReducer(state, { type: "start_battle", enemy: boss, round: 9 });
  assert.equal(state.enemy, boss);
  assert.equal(state.eHp, 180);
  assert.equal(state.round, 9);
  assert.equal(state.bossPhase, 1);
});

test('battleReducer promote_enemy_sub moves sub enemy to active slot', () => {
  const main = { id: "slime", maxHp: 50 };
  const sub = { id: "boss", maxHp: 200 };
  let state = createInitialBattleState();

  state = battleReducer(state, {
    type: "start_battle",
    enemy: main,
    enemySub: sub,
    round: 4,
  });
  state = battleReducer(state, { type: "promote_enemy_sub" });

  assert.equal(state.enemy, sub);
  assert.equal(state.eHp, 200);
  assert.equal(state.enemySub, null);
  assert.equal(state.eHpSub, 0);
  assert.equal(state.round, 5);
  assert.equal(state.bossPhase, 1);
});

test('battleReducer patch applies partial state updates', () => {
  let state = createInitialBattleState();
  state = battleReducer(state, { type: "patch", patch: { pHp: 42, streak: 5 } });
  assert.equal(state.pHp, 42);
  assert.equal(state.streak, 5);
});

test('battleReducer patch returns same ref when no changes', () => {
  const state = createInitialBattleState();
  const next = battleReducer(state, { type: "patch", patch: null });
  assert.equal(next, state);
});

test('battleReducer promote_enemy_sub is no-op without sub', () => {
  let state = createInitialBattleState();
  state = battleReducer(state, { type: "start_battle", enemy: { id: "slime", maxHp: 40 }, round: 1 });
  const before = state;
  state = battleReducer(state, { type: "promote_enemy_sub" });
  assert.equal(state, before);
});

test('start_battle resets consecutiveWrong to 0', () => {
  const state = { ...createInitialBattleState(), consecutiveWrong: 5 };
  const result = battleReducer(state, { type: 'start_battle', enemy: { id: 'e1', maxHp: 50 } });
  assert.equal(result.consecutiveWrong, 0);
});

test('promote_enemy_sub resets consecutiveWrong to 0', () => {
  const state = {
    ...createInitialBattleState(),
    consecutiveWrong: 3,
    enemySub: { id: 'e2', maxHp: 30 },
    eHpSub: 30,
  };
  const result = battleReducer(state, { type: 'promote_enemy_sub' });
  assert.equal(result.consecutiveWrong, 0);
});

test('new encounters, enemy promotion and run reset clear openings and initialise wards', () => {
  const state = { ...createInitialBattleState(), enemyExposed: true, shadowShieldCD: 0, tideStack: 3,
    enemySub: { id: 'boss', maxHp: 200 }, eHpSub: 200 };
  for (const action of [{ type: 'start_battle', enemy: state.enemySub }, { type: 'promote_enemy_sub' }]) {
    const next = battleReducer(state, action);
    assert.equal(next.enemyExposed, false);
    assert.equal(next.tideStack, 0);
    assert.equal(next.shadowShieldCD, 2);
  }
  assert.equal(battleReducer(state, { type: 'reset_run' }).enemyExposed, false);
  assert.equal(battleReducer(state, { type: 'reset_run' }).tideStack, 0);
});
