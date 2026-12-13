import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPostHitResolutionPlan, runPlayerAnswer } from './playerFlow.ts';
import { getAttackEffectHitDelay, getPlayerSkillMotion, getSignatureCastAnimation } from '../../utils/effectTiming.ts';
import { resolvePlayerStrike } from './turnResolver.ts';
import { applyBossDamageReduction } from '../../utils/bossDamage.ts';
import { BALANCE_CONFIG } from '../../data/balanceConfig.ts';
import { withRandomSource } from '../../utils/prng.ts';
import { STARTERS } from '../../data/starters.ts';
import { EMPTY_TACTICS } from '../../utils/combatTactics.ts';
import { createEnemyBehaviorState } from '../../data/enemyPersonalities.ts';
import { getLevelMaxHp } from '../../utils/playerHp.ts';

function fieldStrike({ id = 'algebra_knight', turn = 3, type = 'fire', type2, index = 2, slot = 'main', correct = true, phantom = false, state = {} } = {}) {
  const ctx = createTestContext({ starter: { name: 'Tester', type: 'steel' },
    allySub: { name: 'Partner', type: 'steel', selectedStageIdx: 0 },
    pHp: 50, pHpSub: 40, selIdx: index, battleMode: 'coop', bossTurn: turn,
    enemy: { id, trait: phantom ? 'phantom' : '', maxHp: 500, mType: 'steel' },
    enemySkillState: { main: { turn, disrupted: false }, sub: { turn: 0, disrupted: false } },
    ...state });
  const clock = createClock();
  withRandomSource(() => .5, () => {
    runPlayerAnswer({ ...ctx.deps, safeTo: clock.schedule, correct, chance: () => phantom,
      attackerSlot: slot, starter: ctx.state.starter, move: { name: 'Test strike', type, type2, basePower: 40, growth: 0 } });
    clock.advance(5000);
  });
  return ctx;
}

test('dual-type secondary elements reach battlefield contact resolution', () => {
  const calm = fieldStrike({ id: 'boss', type: 'dark', type2: 'fire', turn: 2 });
  const active = fieldStrike({ id: 'boss', type: 'dark', type2: 'fire' });
  assert.ok(calm.state.eHp - active.state.eHp > 0);
  assert.equal(fieldStrike({ id: 'limit_knight', type: 'dark', type2: 'grass' }).state.pHp, 52);
});

test('battlefield changes only the selected landed hit, including shatter without amplifying the field', () => {
  for (const slot of ['main', 'sub']) {
    for (const type of ['light', 'fire']) {
      for (const shattered of [false, true]) {
        const calm = fieldStrike({ slot, type, turn: 2, state: { shattered } });
        const active = fieldStrike({ slot, type, state: { shattered } });
        const extraDamage = calm.counters.eHp.getValue() - active.counters.eHp.getValue();
        assert.ok(type === 'light' ? extraDamage > 0 && extraDamage <= 3 : extraDamage < 0 && extraDamage >= -3);
        assert.equal(active.state.pHp, 50);
        assert.equal(active.state.pHpSub, 40);
      }
    }
  }
});
test('basic shelter and sealed-basic fallback do not apply field penalties', () => {
  for (const [index, sealedMove] of [[0, -1], [1, 0]]) {
    const active = fieldStrike({ index, state: { sealedMove } });
    const calm = fieldStrike({ index, turn: 2, state: { sealedMove } });
    assert.equal(active.state.eHp, calm.state.eHp);
  }
});
test('field healing follows the physical co-op attacker, respects HP ceiling and never heals a miss/wrong answer', () => {
  for (const slot of ['main', 'sub']) {
    const healed = fieldStrike({ id: 'limit_knight', type: 'light', slot });
    assert.equal(healed.state.pHp, slot === 'main' ? 52 : 50);
    assert.equal(healed.state.pHpSub, slot === 'sub' ? 42 : 40);
    const capped = fieldStrike({ id: 'limit_knight', type: 'light', slot,
      state: { pHp: getLevelMaxHp() - 1, pHpSub: getLevelMaxHp() - 1 } });
    assert.equal(capped.state[slot === 'main' ? 'pHp' : 'pHpSub'], getLevelMaxHp());
    for (const options of [{ correct: false }, { phantom: true }, { turn: 2 }]) {
      const ctx = fieldStrike({ id: 'limit_knight', type: 'light', slot, ...options });
      assert.equal(ctx.state.pHp, 50);
      assert.equal(ctx.state.pHpSub, 40);
    }
  }
});
test('field and grass healing settle together before boss retaliation', () => {
  const calm = fieldStrike({ id: 'boss_hydra', type: 'grass', turn: 2,
    state: { starter: { type: 'grass' }, bossCharging: true } });
  const active = fieldStrike({ id: 'boss_hydra', type: 'grass',
    state: { starter: { type: 'grass' }, bossCharging: true } });
  assert.equal(active.state.pHp - calm.state.pHp, 2);
  const capped = fieldStrike({ id: 'limit_knight', type: 'grass',
    state: { starter: { type: 'grass' }, pHp: getLevelMaxHp() - 1 } });
  assert.equal(capped.state.pHp, getLevelMaxHp());
});

test('all ten encounters apply their declared benefit at contact, never from a reserve enemy', () => {
  for (const [id, type, heal] of [
    ['boss', 'light', false], ['boss_hydra', 'water', true], ['boss_crazy_dragon', 'electric', false],
    ['boss_sword_god', 'steel', false], ['limit_knight', 'light', true], ['topology_knight', 'electric', false],
    ['algebra_knight', 'dark', false], ['divergence_demon', 'water', false], ['manifold_demon', 'light', true], ['nullity_demon', 'steel', false],
  ]) {
    const calm = fieldStrike({ id, type, turn: 2 });
    const active = fieldStrike({ id, type });
    if (heal) assert.equal(active.state.pHp - calm.state.pHp, 2, id);
    else assert.ok(calm.state.eHp - active.state.eHp > 0 && calm.state.eHp - active.state.eHp <= 3, id);
  }
  const ordinary = fieldStrike({ id: 'slime', type: 'light', state: { enemySub: { id: 'limit_knight' } } });
  assert.equal(ordinary.state.pHp, 50);
  assert.equal(ordinary.state.eHp, fieldStrike({ id: 'slime', type: 'light', turn: 2 }).state.eHp);
});

test('field healing is included when a batched HP setter leaves the battle ref stale', () => {
  for (const slot of ['main', 'sub']) {
    const ctx = createTestContext({ starter: { type: 'grass' }, allySub: { type: 'grass', selectedStageIdx: 0 },
      pHp: 30, pHpSub: 30, bossTurn: 3, bossCharging: true,
      enemy: { id: 'boss_hydra', maxHp: 500, mType: 'grass' } });
    let hp = 30;
    const history = [];
    runPlayerAnswer({ ...ctx.deps, correct: true, attackerSlot: slot, starter: ctx.state.starter,
      move: { name: 'Test heal', type: 'grass', basePower: 40, growth: 0 },
      [slot === 'main' ? 'setPHp' : 'setPHpSub']: update => {
        hp = typeof update === 'function' ? update(hp) : update;
        history.push(hp);
      } });
    const counter = ctx.calls.damage.find(d => d.value.startsWith('⚠️-'));
    assert.equal(history[0], 30 + 2 + BALANCE_CONFIG.traits.player.grassHealPerMoveLevel);
    assert.equal(hp, history[0] - Number(counter.value.split('-')[1]));
  }
});

test('reflection uses post-heal HP even before React updates the ref and lethal reflection ends the turn', () => {
  for (const initialHp of [1, 30]) {
    const ctx = createTestContext({ starter: { type: 'grass' }, pHp: initialHp,
      enemy: { trait: 'counter', maxHp: 500, mType: 'grass' } });
    const history = [];
    runPlayerAnswer({ ...ctx.deps, correct: true, starter: ctx.state.starter,
      move: { name: 'Heal', type: 'grass', basePower: 40, growth: 0 },
      setPHp: hp => history.push(hp) });
    const reflected = ctx.calls.damage.find(d => d.value.startsWith('🛡️-'));
    const remaining = Math.max(0, history[0] - Number(reflected.value.split('-')[1]));
    assert.equal(history[1], remaining);
    assert.equal(remaining === 0, initialHp === 1);
    assert.equal(ctx.calls.doEnemyTurn, remaining ? 1 : 0);
  }
});

function createClock() {
  let now = 0;
  const queue = [];
  return {
    schedule: (fn, ms) => queue.push({ fn, at: now + ms }),
    advance: (target) => {
      queue.sort((a, b) => a.at - b.at);
      while (queue[0]?.at <= target) {
        const task = queue.shift();
        now = task.at;
        task.fn();
        queue.sort((a, b) => a.at - b.at);
      }
      now = target;
    },
  };
}

function prepareBossStrike({ tactic, slot = 'main', state: overrides = {}, chance = () => false, correct = true } = {}) {
  const sourceClock = createClock();
  const clock = {
    schedule: sourceClock.schedule,
    advance: (target) => withRandomSource(() => 0.5, () => sourceClock.advance(target)),
  };
  const ctx = createTestContext({
    battleMode: slot === 'sub' ? 'coop' : 'single',
    starter: { name: 'Turtle', type: 'water' },
    allySub: { name: 'Partner', type: 'water', selectedStageIdx: 0 },
    enemy: { id: 'boss', maxHp: 500, mType: 'water' },
    bossCharging: true,
    q: { answer: 10, bossTactic: tactic },
    ...overrides,
  });
  const move = { name: 'Strike', basePower: 24, growth: 0, type: 'water' };
  const rawDamage = withRandomSource(() => 0.5, () => resolvePlayerStrike({
    move, enemy: ctx.state.enemy, moveIdx: 0, moveLvl: 1, streak: 1, stageBonus: 0, cursed: false,
    starterType: 'water', playerHp: slot === 'sub' ? 30 : 100, bossPhase: 0,
    chance: () => false,
  }).dmg);
  runPlayerAnswer({ ...ctx.deps, safeTo: clock.schedule, correct, chance, rand: () => 0.5,
    attackerSlot: slot, move, starter: ctx.state.starter });
  return { ...ctx, clock, rawDamage };
}

for (const slot of ['main', 'sub']) {
  for (const tactic of ['guarded', 'force', undefined]) {
    test(`${slot} ${tactic ?? 'legacy'} charge break applies configured damage and retaliation to the correct actor`, () => {
      const { state, clock, rawDamage, calls, counters } = prepareBossStrike({ tactic, slot });
      const guarded = tactic === 'guarded';
      const raw = guarded ? Math.round(rawDamage * BALANCE_CONFIG.traits.boss.guardedBreakDamageScale) : rawDamage;
      const damage = applyBossDamageReduction(Math.round(raw * BALANCE_CONFIG.tactics.shadowWard.guardedScale), 'boss');
      const retaliation = guarded ? 0 : Math.max(1, Math.round(damage * BALANCE_CONFIG.traits.boss.chargeCounterRatio));
      clock.advance(579);
      assert.equal(state.bossCharging, true);
      clock.advance(5000);
      assert.equal(state.bossCharging, false);
      assert.equal(counters.eHp.getValue(), 500 - damage);
      assert.equal(counters.pHp.getValue(), 100 - (slot === 'main' ? retaliation : 0));
      assert.equal(counters.pHpSub.getValue(), 30 - (slot === 'sub' ? retaliation : 0));
      assert.equal(calls.doEnemyTurn, 1, 'a guarded break does not skip the enemy turn');
    });
  }
}

for (const tactic of ['guarded', 'force']) {
  test(`${tactic} interrupts through a ward and always makes shield progress`, () => {
    const { clock, state, counters, calls } = prepareBossStrike({ tactic });
    clock.advance(5000);
    assert.equal(state.bossCharging, false);
    assert.ok(counters.eHp.getValue() < 500);
    assert.equal(state.shadowShieldCD, 1);
    assert.ok(calls.atkEffect.some((fx) => fx?.impact?.outcome === 'hit'));
    assert.equal(counters.pHp.getValue() === 100, tactic === 'guarded');
    assert.equal(calls.doEnemyTurn, 1);
  });
}

for (const [enemyId, blockCall, scale] of [
  ['boss', 3, BALANCE_CONFIG.tactics.shadowWard.guardedScale],
  ['boss_sword_god', 2, BALANCE_CONFIG.traits.boss.swordParryScale],
]) {
  test(`guarded damage stacks with ${enemyId} shield/parry reduction`, () => {
    let chanceCalls = 0;
    const { clock, counters, rawDamage } = prepareBossStrike({ tactic: 'guarded',
      state: { enemy: { id: enemyId, maxHp: 500, mType: 'water' } },
      chance: () => ++chanceCalls === blockCall });
    clock.advance(5000);
    const guarded = Math.round(rawDamage * BALANCE_CONFIG.traits.boss.guardedBreakDamageScale);
    assert.equal(counters.eHp.getValue(), 500 - applyBossDamageReduction(Math.round(guarded * scale), enemyId));
    assert.equal(counters.pHp.getValue(), 100);
  });
}

test('a captured tactic is not replaced by a later question during attack travel', () => {
  const { clock, state, counters } = prepareBossStrike({ tactic: 'guarded' });
  clock.advance(580);
  state.q = { answer: 20, bossTactic: 'force' };
  clock.advance(5000);
  assert.equal(counters.pHp.getValue(), 100);
});

for (const stateOverride of [{ bossCharging: false }, { enemy: { id: 'slime', maxHp: 500, mType: 'water' } }]) {
  test(`guarded metadata does not penalize an ineligible target: ${JSON.stringify(stateOverride)}`, () => {
    const guarded = prepareBossStrike({ tactic: 'guarded' });
    const force = prepareBossStrike({ tactic: 'force' });
    for (const ctx of [guarded, force]) {
      ctx.clock.advance(580);
      Object.assign(ctx.state, stateOverride);
      ctx.clock.advance(5000);
      assert.equal(ctx.counters.pHp.getValue(), 100);
    }
    assert.equal(guarded.counters.eHp.getValue(), force.counters.eHp.getValue());
  });
}

test('a wrong guarded answer cannot interrupt or skip the enemy turn', () => {
  const { clock, state, calls, counters, runPendingTextAdvanceAction } = prepareBossStrike({ tactic: 'guarded', correct: false });
  clock.advance(5000);
  assert.equal(state.bossCharging, true);
  assert.equal(counters.eHp.getValue(), 500);
  assert.equal(runPendingTextAdvanceAction(), true);
  assert.equal(calls.doEnemyTurn, 1);
});

test('leaving battle during guarded attack travel does not cancel the boss charge', () => {
  const { clock, state, counters } = prepareBossStrike({ tactic: 'guarded' });
  clock.advance(580);
  state.screen = 'title';
  clock.advance(5000);
  assert.equal(state.bossCharging, true);
  assert.equal(counters.eHp.getValue(), 500);
});

for (const slot of ['main', 'sub']) {
  test(`${slot} guarded choice can avoid lethal charge retaliation without granting a free enemy turn skip`, () => {
    const hp = slot === 'main' ? { pHp: 1 } : { pHpSub: 1 };
    const guarded = prepareBossStrike({ tactic: 'guarded', slot, state: hp });
    const force = prepareBossStrike({ tactic: 'force', slot, state: hp });
    guarded.clock.advance(5000);
    force.clock.advance(5000);
    assert.equal(guarded.calls.ko.length, 0);
    assert.equal(guarded.calls.doEnemyTurn, 1);
    assert.equal(force.calls.ko.length, 1);
    assert.equal(force.calls.ko[0].target, slot);
    assert.equal(force.calls.doEnemyTurn, 0);
  });
}

for (const slot of ['main', 'sub']) {
  test(`solo/coop ${slot} impact, recoil and HP settle together, never during travel`, () => {
    const clock = createClock();
    const { state, deps, calls, counters } = createTestContext({
      battleMode: slot === 'sub' ? 'coop' : 'single',
      allySub: slot === 'sub' ? { name: 'Partner', type: 'fire' } : null,
    });
    runPlayerAnswer({ ...deps, safeTo: clock.schedule, attackerSlot: slot, correct: true,
      move: { name: 'Strike', basePower: 12, growth: 2, type: 'fire' }, starter: state.starter });
    clock.advance(579);
    assert.equal(calls.atkEffect.length, 0);
    clock.advance(580);
    const launched = calls.atkEffect.at(-1);
    assert.equal(launched.type, 'fire');
    assert.equal(launched.impact, undefined);
    clock.advance(580 + getAttackEffectHitDelay('fire') - 1);
    assert.equal(counters.eHp.getValue(), 500);
    assert.equal(calls.eAnim.length, 0);
    clock.advance(580 + getAttackEffectHitDelay('fire'));
    assert.ok(counters.eHp.getValue() < 500);
    assert.ok(['hit', 'critical'].includes(calls.atkEffect.at(-1).impact.outcome));
    assert.ok(calls.eAnim.at(-1).includes('Hit'));
    assert.ok(calls.sfx.includes('hit') || calls.sfx.includes('crit'));
  });
}

for (const [enemy, outcome] of [[{ trait: 'phantom' }, 'miss']]) {
  test(`${outcome} signals no damaging contact, preserves HP and suppresses hit audio`, () => {
    const clock = createClock();
    const { state, deps, calls, counters } = createTestContext({ enemy: { maxHp: 500, mType: 'grass', ...enemy } });
    runPlayerAnswer({ ...deps, safeTo: clock.schedule, chance: () => true, correct: true,
      move: { name: 'Strike', basePower: 12, growth: 2, type: 'fire' }, starter: state.starter });
    clock.advance(880);
    assert.equal(calls.atkEffect.at(-1).impact.outcome, outcome);
    assert.equal(counters.eHp.getValue(), 500);
    assert.ok(!calls.sfx.includes('hit') && !calls.sfx.includes('crit'));
  });
}

test('a level-up uses the new power once and no strike roll depends on the animation clock', () => {
  const { deps, state, counters, calls } = createTestContext({
    starter: { type: 'steel' }, mHits: [1, 0, 0], enemy: { id: 'slime', mType: 'grass', maxHp: 500 },
  });
  const move = { name: 'Strike', basePower: 14, growth: 5, type: 'grass' };
  const expected = resolvePlayerStrike({ move, moveIdx: 0, moveLvl: 2, streak: 1, stageBonus: 0,
    enemy: state.enemy, random: () => 0.5, chance: () => false, bossPhase: 0, playerHp: 100 });
  const clock = createClock();
  let rolls = 0;
  runPlayerAnswer({ ...deps, correct: true, move, starter: state.starter, safeTo: clock.schedule,
    rand: () => { rolls++; return 0.5; }, chance: () => { rolls++; return false; } });
  assert.equal(rolls, 2);
  assert.equal(state.mLvls[0], 2);
  assert.equal(state.mHits[0], 0);
  assert.equal(state.eHp, 500);
  state.mLvls[0] = 6;
  state.pStg = 2;
  clock.advance(5000);
  assert.equal(rolls, 2);
  assert.equal(calls.atkEffect.find(Boolean).lvl, 2);
  assert.equal(counters.eHp.getValue(), 500 - expected.dmg);
});

test('leaving battle during projectile travel cancels HP and impact feedback', () => {
  const clock = createClock();
  const { state, deps, calls, counters } = createTestContext();
  runPlayerAnswer({ ...deps, safeTo: clock.schedule, correct: true,
    move: { name: 'Strike', basePower: 12, growth: 2, type: 'fire' }, starter: state.starter });
  clock.advance(580);
  state.screen = 'title';
  clock.advance(5000);
  assert.equal(counters.eHp.getValue(), 500);
  assert.ok(calls.atkEffect.every((fx) => !fx?.impact));
});

function createNumberSetter(initialValue = 0, onChange = null) {
  let value = initialValue;
  const calls = [];
  const setter = (next) => {
    value = typeof next === 'function' ? next(value) : next;
    calls.push(value);
    if (onChange) onChange(value);
  };
  return { setter, calls, getValue: () => value };
}

function createArraySetter(initialValue = [], onChange = null) {
  let value = initialValue;
  const calls = [];
  const setter = (next) => {
    value = typeof next === 'function' ? next(value) : next;
    calls.push(value);
    if (onChange) onChange(value);
  };
  return { setter, calls, getValue: () => value };
}

function createTestContext(stateOverrides = {}) {
  const state = {
    allySub: null,
    starter: { name: '火狐', type: 'fire' },
    pHpSub: 30,
    pHp: 100,
    streak: 0,
    maxStreak: 0,
    passiveCount: 0,
    specDef: false,
    mHits: [0, 0, 0],
    mLvls: [1, 1, 1],
    selIdx: 0,
    pStg: 0,
    enemy: { trait: '', maxHp: 500, mType: 'grass' },
    cursed: false,
    bossPhase: 0,
    bossCharging: false,
    shadowShieldCD: 2,
    enemyExposed: false,
    tideStack: 0,
    shattered: false,
    eHp: 500,
    burnStack: 0,
    staticStack: 0,
    q: { answer: 10, steps: ['5+5'] },
    phase: 'question',
    screen: 'battle',
    ...stateOverrides,
  };

  const calls = {
    fb: [],
    phase: [],
    pAnim: [],
    eAnim: [],
    atkEffect: [],
    effMsg: [],
    bText: [],
    sfx: [],
    damage: [],
    doEnemyTurn: 0,
    handleVictory: [],
    handleFreeze: 0,
    tryUnlock: [],
    ko: [],
    endSession: [],
    screen: [],
    pendingTextActionSet: 0,
  };
  let pendingTextAdvanceAction = null;

  const tc = createNumberSetter(0);
  const tw = createNumberSetter(0);
  const streak = createNumberSetter(state.streak, (value) => { state.streak = value; });
  const passive = createNumberSetter(state.passiveCount, (value) => { state.passiveCount = value; });
  const charge = createNumberSetter(state.charge ?? 0, value => { state.charge = value; });
  const maxStreak = createNumberSetter(state.maxStreak, (value) => { state.maxStreak = value; });
  const pHp = createNumberSetter(state.pHp, (value) => { state.pHp = value; });
  const pHpSub = createNumberSetter(state.pHpSub, (value) => { state.pHpSub = value; });
  const eHp = createNumberSetter(state.eHp, (value) => { state.eHp = value; });
  const burn = createNumberSetter(state.burnStack, (value) => { state.burnStack = value; });
  const frozen = createNumberSetter(0);
  const staticStack = createNumberSetter(state.staticStack, (value) => { state.staticStack = value; });
  const mHits = createArraySetter(state.mHits, (value) => { state.mHits = value; });
  const mLvls = createArraySetter(state.mLvls, (value) => { state.mLvls = value; });
  const mlvlUp = createNumberSetter(null);

  const deps = {
    sr: { current: state },
    safeTo: (fn) => fn(),
    chance: () => false,
    sfx: { play: (name) => { calls.sfx.push(name); } },
    setFb: (value) => { calls.fb.push(value); },
    setTC: tc.setter,
    setTW: tw.setter,
    setStreak: streak.setter,
    setPassiveCount: passive.setter,
    setCharge: charge.setter,
    setMaxStreak: maxStreak.setter,
    setSpecDef: () => {},
    tryUnlock: (id) => { calls.tryUnlock.push(id); },
    setMLvls: mLvls.setter,
    setMLvlUp: mlvlUp.setter,
    setMHits: mHits.setter,
    setPhase: (value) => { calls.phase.push(value); },
    setPAnim: (value) => { calls.pAnim.push(value); },
    setAtkEffect: (value) => { calls.atkEffect.push(value); },
    setEAnim: (value) => { calls.eAnim.push(value); },
    setEffMsg: (value) => { calls.effMsg.push(value); },
    setBossCharging: (value) => { state.bossCharging = value; },
    setShadowShieldCD: (value) => { state.shadowShieldCD = value; },
    setBurnStack: burn.setter,
    setTideStack: (value) => { state.tideStack = value; },
    setTactics: value => { state.tactics = value; },
    setEnemyExposed: (value) => { state.enemyExposed = value; },
    setEnemyBehavior: (value) => { state.enemyBehavior = value; },
    setEnemySkillState: (value) => { state.enemySkillState = value; },
    setPHp: pHp.setter,
    setPHpSub: pHpSub.setter,
    setFrozen: frozen.setter,
    setShattered: (value) => { state.shattered = value; },
    frozenR: { current: false },
    setStaticStack: staticStack.setter,
    setEHp: eHp.setter,
    addD: (value, x, y, color) => { calls.damage.push({ value, x, y, color }); },
    doEnemyTurn: () => { calls.doEnemyTurn += 1; },
    handleVictory: (reason) => { calls.handleVictory.push(reason || null); },
    handleFreeze: () => { calls.handleFreeze += 1; },
    setCursed: value => { state.cursed = value; },
    _endSession: (completed, reason) => { calls.endSession.push({ completed, reason }); },
    setScreen: (value) => { calls.screen.push(value); },
    setBText: (value) => { calls.bText.push(value); },
    setPendingTextAdvanceAction: (action) => {
      pendingTextAdvanceAction = action;
      calls.pendingTextActionSet += 1;
    },
    handlePlayerPartyKo: (args) => { calls.ko.push(args); return 'handled'; },
    setConsecutiveWrong: () => {},
  };

  return {
    state,
    calls,
    deps,
    runPendingTextAdvanceAction: () => {
      if (typeof pendingTextAdvanceAction !== 'function') return false;
      const fn = pendingTextAdvanceAction;
      pendingTextAdvanceAction = null;
      fn();
      return true;
    },
    hasPendingTextAdvanceAction: () => typeof pendingTextAdvanceAction === 'function',
    counters: { tc, tw, streak, passive, charge, maxStreak, pHp, pHpSub, eHp, burn, frozen, staticStack, mHits, mLvls, mlvlUp },
  };
}

for (const attackerSlot of ['main', 'sub']) {
  test(`player lunge stays on ${attackerSlot} after a co-op slot change`, () => {
    const queue = [];
    const animations = [];
    const { deps, state } = createTestContext({
      battleMode: 'coop', coopActiveSlot: attackerSlot,
      allySub: { name: 'Partner', type: 'water' },
    });
    runPlayerAnswer({
      ...deps, attackerSlot, correct: true,
      move: { name: 'Strike', basePower: 12, growth: 2, type: 'fire' },
      starter: state.starter,
      safeTo: (fn) => queue.push(fn),
      setPAnim: (value, slot = 'main') => animations.push({ value, slot }),
    });
    state.coopActiveSlot = attackerSlot === 'sub' ? 'main' : 'sub';
    queue.shift()();
    assert.deepEqual(animations, [{ value: 'attackLunge 0.4s ease', slot: attackerSlot }]);
    queue.shift()();
    assert.deepEqual(animations.at(-1), { value: '', slot: attackerSlot });
  });
}

test('named player strike captures the acting partner, slot and skill before a UI selection change', () => {
  const clock = createClock();
  const partner = { id: 'wolf', name: 'Translated wolf', type: 'steel' };
  const { deps, calls, state } = createTestContext({
    battleMode: 'coop', allySub: partner, selIdx: 2, coopActiveSlot: 'sub',
  });
  runPlayerAnswer({ ...deps, correct: true, starter: partner, attackerSlot: 'sub', safeTo: clock.schedule,
    move: { name: 'Localized cross cut', type: 'steel', basePower: 12, growth: 2 } });
  state.coopActiveSlot = 'main';
  state.selIdx = 0;
  state.allySub = { id: 'water', name: 'Other', type: 'water' };
  clock.advance(2000);
  const effects = calls.atkEffect.filter(Boolean);
  assert.ok(effects.length >= 2);
  for (const effect of effects) {
    assert.equal(effect.skillId, 'wolf:2');
    assert.equal(effect.sourceSlot, 'sub');
  }
});

test('sub attacker risky self-damage animates the same partner that loses HP', () => {
  const animations = [];
  const { deps, state, counters } = createTestContext({
    battleMode: 'coop', allySub: { name: 'Partner', type: 'water' },
  });
  runPlayerAnswer({
    ...deps, attackerSlot: 'sub', correct: false,
    move: { name: 'Risky', basePower: 50, growth: 2, type: 'fire', risky: true },
    starter: state.starter,
    setPAnim: (value, slot = 'main') => animations.push({ value, slot }),
  });
  assert.equal(counters.pHp.calls.length, 0);
  assert.ok(counters.pHpSub.calls.length > 0);
  assert.ok(animations.some((event) => event.slot === 'sub' && event.value.startsWith('playerHit')));
});

test('buildPostHitResolutionPlan returns victory plan and one-hit unlock on lethal full damage', () => {
  const plan = buildPostHitResolutionPlan({
    enemyHpAfterHit: 0,
    enemyMaxHp: 120,
    appliedHitDmg: 120,
    nextDelayMs: 1100,
    willFreeze: false,
    hasAllySupportRunner: true,
    streak: 0,
    isCoopMode: false,
  });

  assert.equal(plan.kind, 'victory');
  assert.equal(plan.unlockOneHit, true);
  assert.equal(plan.tryAllySupport, false);
  assert.equal(plan.continueRoute, null);
});

test('buildPostHitResolutionPlan keeps continue route and ally-support intent when enemy survives', () => {
  const plan = buildPostHitResolutionPlan({
    enemyHpAfterHit: 40,
    enemyMaxHp: 120,
    appliedHitDmg: 60,
    nextDelayMs: 900,
    willFreeze: true,
    hasAllySupportRunner: true,
    streak: 0,
    isCoopMode: false,
  });

  assert.equal(plan.kind, 'continue');
  assert.equal(plan.unlockOneHit, false);
  assert.equal(plan.tryAllySupport, true);
  assert.equal(plan.continueRoute, 'freeze');
});

test('buildPostHitResolutionPlan does not request ally support when no support runner exists', () => {
  const plan = buildPostHitResolutionPlan({
    enemyHpAfterHit: 50,
    enemyMaxHp: 120,
    appliedHitDmg: 50,
    nextDelayMs: 700,
    willFreeze: false,
    hasAllySupportRunner: false,
    streak: 0,
    isCoopMode: false,
  });

  assert.equal(plan.kind, 'continue');
  assert.equal(plan.tryAllySupport, false);
  assert.equal(plan.continueRoute, 'enemy');
});

test('runPlayerAnswer returns early when starter or move is missing', () => {
  const { calls, deps } = createTestContext();
  runPlayerAnswer({
    correct: true,
    move: null,
    starter: null,
    ...deps,
  });
  assert.equal(calls.fb.length, 0);
  assert.equal(calls.phase.length, 0);
  assert.equal(calls.doEnemyTurn, 0);
});

test('runPlayerAnswer correct path performs attack and continues enemy turn', () => {
  const { calls, deps, counters } = createTestContext();
  runPlayerAnswer({
    correct: true,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire' },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  assert.deepEqual(calls.fb[0], { correct: true });
  assert.equal(counters.tc.getValue(), 1);
  assert.equal(counters.streak.getValue(), 1);
  assert.equal(counters.charge.getValue(), 2);
  assert.equal(calls.phase.includes('playerAtk'), true);
  assert.equal(calls.sfx.includes('hit'), true);
  assert.equal(calls.sfx.includes('fire'), true);
  assert.equal(counters.eHp.getValue() < 500, true);
  assert.equal(counters.burn.getValue(), 1);
  assert.equal(calls.handleVictory.length, 0);
  assert.equal(calls.doEnemyTurn, 1);
});

test('runPlayerAnswer wrong non-risky path resets streak and calls enemy turn', () => {
  const { calls, deps, counters, hasPendingTextAdvanceAction, runPendingTextAdvanceAction } = createTestContext({
    streak: 4,
    passiveCount: 3,
    burnStack: 0,
  });
  runPlayerAnswer({
    correct: false,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire', risky: false },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  assert.equal(counters.tw.getValue(), 1);
  assert.equal(counters.streak.getValue(), 0);
  assert.equal(counters.passive.getValue(), 0);
  assert.equal(counters.charge.getValue(), 0);
  assert.equal(calls.sfx.includes('wrong'), true);
  assert.equal(calls.bText.includes('Attack missed!'), true);
  // The explanation stays on screen (review phase) until the player taps.
  assert.equal(calls.phase.includes('review'), true);
  assert.equal(calls.phase.includes('text'), false);
  assert.equal(calls.doEnemyTurn, 0);
  assert.equal(hasPendingTextAdvanceAction(), true);
  assert.equal(runPendingTextAdvanceAction(), true);
  assert.equal(calls.doEnemyTurn, 1);
});

test('runPlayerAnswer wrong risky sub attack can trigger sub ko handling', () => {
  const { calls, deps, counters, hasPendingTextAdvanceAction, runPendingTextAdvanceAction } = createTestContext({
    allySub: { name: '雷喵', selectedStageIdx: 0 },
    pHpSub: 5,
    starter: { name: '火狐', type: 'fire' },
  });
  runPlayerAnswer({
    correct: false,
    attackerSlot: 'sub',
    move: { name: '暗影爆裂', basePower: 50, growth: 0, type: 'dark', risky: true },
    starter: { name: '雷喵', type: 'dark' },
    ...deps,
  });

  assert.equal(counters.pHpSub.getValue(), 0);
  assert.equal(calls.bText.some((text) => text.includes('went out of control')), true);
  assert.equal(calls.ko.length, 0);
  assert.equal(hasPendingTextAdvanceAction(), true);
  assert.equal(runPendingTextAdvanceAction(), true);
  assert.equal(calls.ko.length, 1);
  assert.equal(calls.ko[0].target, 'sub');
  assert.equal(calls.doEnemyTurn, 0);
});

test('runPlayerAnswer wrong path tolerates missing question payload', () => {
  const { calls, deps, counters, hasPendingTextAdvanceAction, runPendingTextAdvanceAction } = createTestContext({
    q: null,
    streak: 2,
    passiveCount: 1,
  });

  runPlayerAnswer({
    correct: false,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire', risky: false },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  assert.deepEqual(calls.fb[0], { correct: false, answer: undefined, steps: [] });
  assert.equal(counters.tw.getValue(), 1);
  assert.equal(calls.phase.includes('review'), true);
  assert.equal(calls.doEnemyTurn, 0);
  assert.equal(hasPendingTextAdvanceAction(), true);
  assert.equal(runPendingTextAdvanceAction(), true);
  assert.equal(calls.doEnemyTurn, 1);
});

test('runPlayerAnswer wrong path ignores stale delayed callback after battle ended', () => {
  const queue = [];
  const { state, calls, deps, counters, hasPendingTextAdvanceAction, runPendingTextAdvanceAction } = createTestContext({
    phase: 'question',
    screen: 'battle',
  });
  deps.safeTo = (fn) => { queue.push(fn); };

  runPlayerAnswer({
    correct: false,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire', risky: false },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  assert.equal(counters.tw.getValue(), 1);
  assert.equal(queue.length > 0, true);

  state.phase = 'ko';
  state.screen = 'gameover';
  while (queue.length > 0) {
    const fn = queue.shift();
    fn();
  }

  assert.equal(calls.doEnemyTurn, 0);
  assert.equal(calls.phase.includes('text'), false);
  assert.equal(calls.phase.includes('review'), false);
  assert.equal(calls.bText.length, 0);
  assert.equal(hasPendingTextAdvanceAction(), false);
  assert.equal(runPendingTextAdvanceAction(), false);
});

test('runPlayerAnswer correct path ignores stale strike callback after battle ended', () => {
  const queue = [];
  const { state, calls, deps, counters } = createTestContext({
    phase: 'question',
    screen: 'battle',
  });
  deps.safeTo = (fn) => { queue.push(fn); };

  runPlayerAnswer({
    correct: true,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire' },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  assert.equal(queue.length > 0, true);
  state.phase = 'ko';
  state.screen = 'gameover';
  while (queue.length > 0) {
    const fn = queue.shift();
    fn();
  }

  assert.equal(counters.eHp.getValue(), 500);
  assert.equal(calls.doEnemyTurn, 0);
  assert.equal(calls.handleVictory.length, 0);
});

test('runPlayerAnswer wrong path increments consecutiveWrong', () => {
  let cwValue = 0;
  const { deps } = createTestContext({
    streak: 1,
    passiveCount: 0,
    burnStack: 0,
    consecutiveWrong: 2,
  });
  deps.setConsecutiveWrong = (fn) => { cwValue = typeof fn === 'function' ? fn(2) : fn; };

  runPlayerAnswer({
    correct: false,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire', risky: false },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  assert.equal(cwValue, 3);
});

test('runPlayerAnswer correct path resets consecutiveWrong to 0', () => {
  let cwValue = 5;
  const { deps } = createTestContext({
    streak: 0,
    consecutiveWrong: 5,
  });
  deps.setConsecutiveWrong = (fn) => { cwValue = typeof fn === 'function' ? fn(5) : fn; };

  runPlayerAnswer({
    correct: true,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire' },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  assert.equal(cwValue, 0);
});

test('runPlayerAnswer wrong non-risky path shows encouragement when consecutiveWrong >= 3', () => {
  const { calls, deps } = createTestContext({
    streak: 0,
    burnStack: 0,
    consecutiveWrong: 3,
  });

  runPlayerAnswer({
    correct: false,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire', risky: false },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  const hasEncourageText = calls.bText.some((text) => text.includes('Keep going'));
  assert.equal(hasEncourageText, true);
});

test('runPlayerAnswer wrong non-risky path omits encouragement when consecutiveWrong < 3', () => {
  const { calls, deps } = createTestContext({
    streak: 0,
    burnStack: 0,
    consecutiveWrong: 1,
  });

  runPlayerAnswer({
    correct: false,
    move: { name: '炎牙', basePower: 12, growth: 2, type: 'fire', risky: false },
    starter: { name: '火狐', type: 'fire' },
    ...deps,
  });

  const hasEncourageText = calls.bText.some((text) => text.includes('Keep going'));
  assert.equal(hasEncourageText, false);
});

function fireStrike(index, overrides = {}, { correct = true, slot = 'main', chance = () => false } = {}) {
  const actor = { id: 'fire', name: 'Fire', type: 'fire' };
  const ctx = createTestContext({ starter: actor, battleMode: slot === 'sub' ? 'coop' : 'single',
    mHits: [0, 0, 0, 0], mLvls: [1, 1, 1, 1], selIdx: index,
    enemy: { id: 'slime', mType: 'fire', maxHp: 2000 }, eHp: 2000, ...overrides });
  withRandomSource(() => .5, () => runPlayerAnswer({ ...ctx.deps, correct, chance, attackerSlot: slot,
    starter: actor, move: { name: 'Fire', type: 'fire', basePower: 20, growth: 0, risky: index === 3 } }));
  return ctx;
}

test('selected fire moves build, expose and spend burn at contact, including the physical sub slot', () => {
  for (const slot of ['main', 'sub']) {
    const kindle = fireStrike(0, {}, { slot });
    assert.equal(kindle.state.burnStack, 2);
    const rush = fireStrike(1, { burnStack: 2 }, { slot });
    assert.equal(rush.state.burnStack, 3);
    assert.equal(rush.state.enemyExposed, true);
    for (const [index, bonus] of [[2, 18], [3, 27]]) {
      const baseline = fireStrike(index, {}, { slot });
      const charged = fireStrike(index, { burnStack: 3 }, { slot });
      assert.equal(baseline.state.eHp - charged.state.eHp, bonus);
      assert.equal(charged.state.burnStack, 0);
      assert.equal(charged.state.enemyExposed, false);
      assert.ok(charged.calls.atkEffect.some(fx => fx?.impact?.outcome === 'hit'));
    }
  }
});

test('wrong answers and phantom misses do not consume tactical resources', () => {
  for (const correct of [false, true]) {
    const ctx = fireStrike(2, { burnStack: 3, enemyExposed: true,
      enemy: { id: 'ghost', trait: 'phantom', mType: 'ghost', maxHp: 2000 } }, { correct, chance: () => true });
    assert.equal(ctx.state.burnStack, 3);
    assert.equal(ctx.state.enemyExposed, true);
  }
});

test('opening is shared with the next chosen ally and then consumed', () => {
  const run = (exposed) => {
    const ctx = createTestContext({ enemyExposed: exposed, battleMode: 'coop',
      starter: { id: 'water', type: 'water' }, enemy: { id: 'slime', mType: 'water', maxHp: 500 } });
    withRandomSource(() => .5, () => runPlayerAnswer({ ...ctx.deps, correct: true, starter: ctx.state.starter,
      attackerSlot: 'sub', move: { name: 'Water', type: 'water', basePower: 24, growth: 0 } }));
    return ctx;
  };
  const normal = run(false), empowered = run(true);
  assert.ok(empowered.state.eHp < normal.state.eHp);
  assert.equal(empowered.state.enemyExposed, false);
  assert.equal(empowered.counters.pHp.getValue(), normal.counters.pHp.getValue());
});

test('ward and burn spending resolve at the same contact, not during windup', () => {
  const clock = createClock();
  const ctx = createTestContext({ starter: { id: 'fire', type: 'fire' }, selIdx: 1,
    enemy: { id: 'boss', mType: 'dark', maxHp: 500 }, shadowShieldCD: 2, burnStack: 2 });
  runPlayerAnswer({ ...ctx.deps, safeTo: clock.schedule, correct: true, starter: ctx.state.starter,
    move: { name: 'Rush', type: 'fire', basePower: 20, growth: 0 } });
  const motion = getPlayerSkillMotion('fire:1', 'single');
  const hitAt = 180 + motion.releaseMs + motion.flightMs;
  clock.advance(hitAt - 1);
  assert.equal(ctx.state.shadowShieldCD, 2);
  assert.equal(ctx.state.burnStack, 2);
  clock.advance(hitAt);
  assert.equal(ctx.state.shadowShieldCD, 0);
  assert.equal(ctx.state.burnStack, 3);
  assert.equal(ctx.state.enemyExposed, true);
  assert.equal(ctx.calls.pAnim.at(-1), 'signatureSweep 0.9s ease');
  assert.equal(ctx.calls.atkEffect.at(-1).flightMs, motion.flightMs);
  clock.advance(180 + motion.durationMs);
  assert.equal(ctx.calls.pAnim.at(-1), '');
});

test('leaving battle after an early fire release cancels damage, resources and animation callbacks', () => {
  const clock = createClock();
  const ctx = createTestContext({ starter: { id: 'fire', type: 'fire' }, selIdx: 2,
    enemy: { id: 'boss', maxHp: 500, mType: 'dark' }, shadowShieldCD: 0, burnStack: 3, enemyExposed: true });
  runPlayerAnswer({ ...ctx.deps, safeTo: clock.schedule, correct: true, starter: ctx.state.starter,
    move: { name: 'Burst', type: 'fire', basePower: 20, growth: 0 } });
  clock.advance(180 + getPlayerSkillMotion('fire:2').releaseMs);
  assert.equal(ctx.calls.atkEffect.at(-1).skillId, 'fire:2');
  const animations = ctx.calls.pAnim.length;
  ctx.state.screen = 'title';
  clock.advance(5000);
  assert.equal(ctx.calls.pAnim.length, animations);
  assert.equal(ctx.state.eHp, 500);
  assert.equal(ctx.state.burnStack, 3);
  assert.equal(ctx.state.enemyExposed, true);
  assert.equal(ctx.state.shadowShieldCD, 0);
  assert.ok(ctx.calls.atkEffect.every(fx => !fx?.impact));
  assert.equal(ctx.calls.doEnemyTurn, 0);
});

test('signature fire/wolf casts retain the physical actor through windup, contact and recovery', () => {
  for (const [id, idx, type] of [['fire', 2, 'fire'], ['wolf', 0, 'steel'], ['wolf', 1, 'steel'], ['wolf', 2, 'steel']]) {
    const clock = createClock();
    const animations = [];
    const ctx = createTestContext({ battleMode: 'coop', starter: { id, type }, selIdx: idx,
      enemy: { id: 'slime', mType: 'grass', maxHp: 500 }, eHp: 500, shadowShieldCD: 0 });
    runPlayerAnswer({ ...ctx.deps, safeTo: clock.schedule, correct: true, starter: ctx.state.starter,
      attackerSlot: 'sub', setPAnim: (value, slot) => animations.push({ value, slot }),
      move: { name: 'Signature', type, basePower: 20, growth: 0 } });
    const motion = getPlayerSkillMotion(`${id}:${idx}`);
    ctx.state.coopActiveSlot = 'main';
    const hitAt = 180 + motion.releaseMs + motion.flightMs;
    clock.advance(hitAt - 1);
    assert.equal(ctx.state.eHp, 500);
    assert.equal(ctx.calls.atkEffect.at(-1).sourceSlot, 'sub');
    assert.equal(animations.at(-1).slot, 'sub');
    assert.match(animations.at(-1).value, id === 'fire' ? /signatureEruption/ : /signatureWolf/);
    clock.advance(hitAt);
    assert.ok(ctx.state.eHp < 500);
    assert.ok(ctx.calls.atkEffect.at(-1).impact);
    clock.advance(180 + motion.durationMs);
    assert.deepEqual(animations.at(-1), { value: '', slot: 'sub' });
  }
});

test('basic moves open the boss ward on schedule and never randomly lose all damage', () => {
  for (const layers of [2, 1, 0]) {
    const { state, clock, counters } = prepareBossStrike({ state: { shadowShieldCD: layers, bossCharging: false } });
    clock.advance(5000);
    assert.ok(counters.eHp.getValue() < 500);
    assert.equal(state.shadowShieldCD, layers > 0 ? layers - 1 : 2);
  }
});

test('an opening hit crossing into phase two reforms the stronger ward immediately', () => {
  const { state, clock } = prepareBossStrike({ state: { shadowShieldCD: 0, bossCharging: false, eHp: 305 } });
  clock.advance(5000);
  assert.ok(state.eHp <= 300);
  assert.equal(state.shadowShieldCD, 3);
});

test('all seven starters can build, finish and recharge, never farming energy from an ultimate', () => {
  for (const { id } of STARTERS) {
    const setup = elementStrike(id, 0, { charge: 0 });
    assert.equal(setup.state.charge, 2);
    const full = elementStrike(id, 1, { charge: setup.state.charge });
    assert.equal(full.state.charge, 3);
    const cast = elementStrike(id, 3, { charge: full.state.charge, streak: 5 }, { slot: 'sub' });
    assert.equal(cast.state.charge, 0);
    assert.equal(cast.state.streak, 6);
    assert.equal(elementStrike(id, 2, { charge: cast.state.charge }).state.charge, 1);
  }
});

test('missed casts spend energy but not a mark or roots; wrong answers never create a guard', () => {
  const tactics = { ...EMPTY_TACTICS, seal: true, roots: 2 };
  for (const correct of [true, false]) {
    const ctx = elementStrike('lion', 3, { charge: 3, tactics, cursed: true,
      enemy: { id: 'ghost', trait: 'phantom', maxHp: 2000 } }, { correct, chance: () => true });
    assert.equal(ctx.state.charge, 0);
    assert.equal(ctx.state.cursed, true);
    assert.deepEqual(ctx.state.tactics, tactics);
  }
});

test('light purifies before damage, steel pierces only while prepared, partners retain their marks', () => {
  const seal = elementStrike('lion', 0).state.tactics;
  const both = elementStrike('wolf', 0, { tactics: seal }, { slot: 'sub' }).state.tactics;
  assert.ok(both.seal && both.stance);
  for (const [id, key, other, response, power] of [
    ['wolf', 'stance', 'seal', 'riposte', 20], ['lion', 'seal', 'stance', 'aegis', 18],
  ]) {
    for (const slot of ['main', 'sub']) for (const index of [1, 2, 3]) {
      const state = { charge: 3, tactics: both };
      const ctx = elementStrike(id, index, state, { slot });
      const bare = elementStrike(id, index, { charge: 3 }, { slot });
      assert.equal(ctx.state.tactics[other], true);
      assert.equal(ctx.state.tactics[key], false);
      assert.equal(ctx.state.tactics.response, index === 2 ? null : response);
      assert.equal(bare.state.eHp - ctx.state.eHp, [0, 0, 14, power][index]);
      const cursed = elementStrike(id, index, { ...state, cursed: true }, { slot });
      assert.equal(cursed.state.eHp === ctx.state.eHp, id === 'lion' && index !== 2);
      assert.equal(cursed.state.cursed, false);
    }
  }
  const boss = { id: 'boss', mType: 'dark', maxHp: 2000 };
  assert.equal(elementStrike('wolf', 2, { tactics: both, enemy: boss }).state.shadowShieldCD, 0);
  assert.equal(elementStrike('wolf', 2, { enemy: boss }).state.shadowShieldCD, 1);
});

test('roots reward chosen party hits, can be refreshed or harvested but cannot double tick', () => {
  const plant = elementStrike('grass', 1).state.tactics;
  assert.equal(plant.roots, 3);
  const partner = elementStrike('fire', 0, { tactics: plant }, { slot: 'sub' });
  assert.equal(partner.state.tactics.roots, 2);
  assert.equal(elementStrike('fire', 0).state.eHp - partner.state.eHp, 3);
  const tactics = partner.state.tactics;
  assert.equal(elementStrike('grass', 1, { tactics }).state.tactics.roots, 3);
  const harvest = elementStrike('grass', 3, { tactics, charge: 3 });
  assert.equal(harvest.state.tactics.roots, 0);
  assert.equal(harvest.calls.atkEffect.find(fx => fx?.impact).tactical.target, 'harvest');
  const last = elementStrike('grass', 0, { tactics: { ...tactics, roots: 1 } });
  assert.equal(last.calls.atkEffect.find(fx => fx?.impact).tactical.target, 'shed');
  assert.equal(elementStrike('grass', 3, { charge: 3 }).state.eHp - harvest.state.eHp, 12);
});

test('tactical accents follow a landed setup or spend, never a cast prediction', () => {
  for (const [id, setup, expected] of [
    ['fire', { burnStack: 2 }, 'detonate'], ['electric', { staticStack: 1 }, 'overload'],
    ['water', { tideStack: 3 }, 'surge'], ['tiger', { shattered: true }, 'shatter'],
    ['wolf', { tactics: { ...EMPTY_TACTICS, stance: true } }, 'pierce'],
    ['lion', { tactics: { ...EMPTY_TACTICS, seal: true } }, 'radiance'],
  ]) {
    const ctx = elementStrike(id, 2, setup, { slot: 'sub' });
    const [launch, hit] = ctx.calls.atkEffect.filter(Boolean);
    assert.equal(launch.tactical, undefined);
    assert.equal(hit.sourceSlot, 'sub');
    assert.equal(hit.tactical?.target, expected, id);
  }
  const miss = elementStrike('grass', 3, { charge: 3, tactics: { ...EMPTY_TACTICS, roots: 2 },
    enemy: { id: 'ghost', trait: 'phantom', mType: 'dark', maxHp: 2000 } }, { chance: () => true });
  assert.ok(miss.calls.atkEffect.every(fx => !fx?.tactical));
  assert.equal(miss.state.tactics.roots, 2);
});

test('burst, tide, overload and mirror bonuses require a landed setup and obey resource caps', () => {
  assert.equal(elementStrike('fire', 2, { burnStack: 1 }).state.tactics.response, 'scorch');
  assert.equal(elementStrike('fire', 2, { tactics: EMPTY_TACTICS }).state.tactics.response, null);
  const wave = elementStrike('water', 2, { tideStack: 3, pHp: 40, pHpSub: 101 }, { slot: 'sub' });
  assert.equal(wave.state.pHpSub, 105);
  assert.equal(wave.state.pHp, 40);
  assert.equal(wave.state.tactics.response, 'tide');
  for (const [id, index, setup] of [['electric', 2, { staticStack: 1 }], ['tiger', 1, { shattered: true }]]) {
    assert.equal(elementStrike(id, index, { charge: 0, ...setup }).state.charge, 2);
    assert.equal(elementStrike(id, index, { charge: 2, ...setup }).state.charge, 3);
    assert.equal(elementStrike(id, index, { charge: 0 }).state.charge, 1);
  }
});

function elementStrike(id, index, overrides = {}, options = {}) {
  const actor = STARTERS.find(s => s.id === id);
  const slot = options.slot ?? 'main';
  const ctx = createTestContext({ starter: actor, allySub: slot === 'sub' ? actor : null,
    battleMode: slot === 'sub' ? 'coop' : 'single', coopActiveSlot: slot,
    mHits: [0, 0, 0, 0], mLvls: [1, 1, 1, 1], selIdx: index,
    enemy: { id: 'slime', mType: id, maxHp: 2000 }, eHp: 2000, ...overrides });
  const deps = { ...ctx.deps, correct: true, starter: actor, move: actor.moves[index],
    attackerSlot: slot, ...options };
  withRandomSource(() => .5, () => runPlayerAnswer(deps));
  return ctx;
}

for (const slot of ['main', 'sub']) {
  test(`water builds, bursts and guarantees full-tide control from ${slot}`, () => {
    assert.equal(elementStrike('water', 0, {}, { slot }).state.tideStack, 1);
    assert.equal(elementStrike('water', 1, { tideStack: 1 }, { slot }).state.tideStack, 3);
    for (const [idx, bonus] of [[2, 24], [3, 15]]) {
      const empty = elementStrike('water', idx, {}, { slot });
      const full = elementStrike('water', idx, { tideStack: 3 }, { slot });
      assert.equal(empty.state.eHp - full.state.eHp, bonus);
      assert.equal(full.state.tideStack, 0);
      assert.equal(full.calls.handleFreeze, idx === 3 ? 1 : 0);
      assert.equal(full.calls.doEnemyTurn, idx === 3 ? 0 : 1);
      assert.equal(empty.calls.handleFreeze, 0);
      assert.equal(full.state.shattered, empty.state.shattered, 'water control must not grant ice shatter');
    }
  });

  test(`electric automatic discharge and selected spending are mutually exclusive for ${slot}`, () => {
    for (const [idx, before] of [[0, 2], [2, 1]]) {
      const empty = elementStrike('electric', idx, {}, { slot });
      const charged = elementStrike('electric', idx, { staticStack: before }, { slot });
      assert.equal(empty.state.eHp - charged.state.eHp, 12);
      assert.equal(charged.state.staticStack, 0);
      assert.equal(charged.calls.sfx.filter(s => s === 'staticDischarge').length, 1);
    }
    for (const [idx, bonus, remaining] of [[1, 10, 1], [3, 24, 0]]) {
      const empty = elementStrike('electric', idx, {}, { slot });
      const charged = elementStrike('electric', idx, { staticStack: 2 }, { slot });
      assert.equal(empty.state.eHp - charged.state.eHp, bonus);
      assert.equal(charged.state.staticStack, remaining);
      assert.ok(!charged.calls.sfx.includes('staticDischarge'));
    }
  });
}

test('water and electric spenders only break extra ward layers when their requirements are met', () => {
  for (const [id, idx, field, full] of [['water', 2, 'tideStack', 3], ['electric', 3, 'staticStack', 2]]) {
    for (const [resource, expected] of [[0, 1], [full - 1, 1], [full, 0]]) {
      const ctx = elementStrike(id, idx, { [field]: resource, shadowShieldCD: 2,
        enemy: { id: 'boss', mType: id, maxHp: 2000 } });
      assert.equal(ctx.state.shadowShieldCD, expected);
      assert.equal(ctx.state[field], 0);
    }
  }
});

test('faster tide building really trades 15 percent direct damage instead of granting free resources', () => {
  const legacy = elementStrike('water', 1, {}, { starter: { type: 'water' } });
  const surge = elementStrike('water', 1);
  assert.equal(2000 - surge.state.eHp, Math.round((2000 - legacy.state.eHp) * .85));
  assert.equal(surge.state.tideStack, 2);
});

test('wrong answers, misses and non-element partners preserve tide and electric resources', () => {
  for (const id of ['water', 'electric']) {
    for (const missed of [false, true]) {
      const ctx = elementStrike(id, 3, { tideStack: 3, staticStack: 2, enemyExposed: true, shadowShieldCD: 2,
        enemy: { id: 'ghost', trait: 'phantom', mType: id, maxHp: 2000 } },
      { correct: missed, chance: () => missed });
      assert.equal(ctx.state.tideStack, 3);
      assert.equal(ctx.state.staticStack, 2);
      assert.equal(ctx.state.shadowShieldCD, 2);
      assert.equal(ctx.state.enemyExposed, true);
      assert.equal(ctx.calls.handleFreeze, 0);
    }
  }
  const other = elementStrike('grass', 0, { tideStack: 3, staticStack: 2 });
  assert.equal(other.state.tideStack, 3);
  assert.equal(other.state.staticStack, 2);
});

test('new element contact uses the captured physical sub actor and never spends resources during travel', () => {
  for (const [id, idx, field, before] of [['water', 3, 'tideStack', 3], ['electric', 3, 'staticStack', 2]]) {
    const clock = createClock();
    const animations = [];
    const ctx = elementStrike(id, idx, { [field]: before }, { slot: 'sub', safeTo: clock.schedule,
      setPAnim: (value, slot) => animations.push({ value, slot }) });
    const motion = getPlayerSkillMotion(`${id}:${idx}`);
    const contact = 180 + motion.releaseMs + motion.flightMs;
    ctx.state.coopActiveSlot = 'main';
    clock.advance(contact - 1);
    assert.equal(ctx.state[field], before);
    assert.equal(ctx.state.eHp, 2000);
    assert.equal(ctx.calls.atkEffect.at(-1).sourceSlot, 'sub');
    assert.equal(ctx.calls.atkEffect.at(-1).skillId, `${id}:${idx}`);
    clock.advance(contact);
    assert.equal(ctx.state[field], 0);
    assert.ok(ctx.state.eHp < 2000);
    assert.equal(animations.at(-1).slot, 'sub');
    assert.equal(animations.at(-1).value, `${getSignatureCastAnimation(`${id}:${idx}`)} ${motion.durationMs / 1000}s ease`);
  }
});

test('leaving during new element travel cancels resources, control and damage', () => {
  for (const id of ['water', 'electric']) {
    const clock = createClock();
    const ctx = elementStrike(id, 3, { tideStack: 3, staticStack: 2 }, { safeTo: clock.schedule });
    clock.advance(180 + getPlayerSkillMotion(`${id}:3`).releaseMs);
    ctx.state.screen = 'title';
    clock.advance(5000);
    assert.equal(ctx.state.tideStack, 3);
    assert.equal(ctx.state.staticStack, 2);
    assert.equal(ctx.state.eHp, 2000);
    assert.equal(ctx.calls.handleFreeze, 0);
    assert.equal(ctx.calls.doEnemyTurn, 0);
    assert.ok(ctx.calls.atkEffect.every(fx => !fx?.impact));
  }
});

for (const slot of ['main', 'sub']) {
  test(`grass healing belongs to the physical ${slot}, grows with mastery, and exploits openings once`, () => {
    for (const level of [1, 3, 6]) for (const [idx, opening, expected] of [[0, false, 4], [1, false, 2], [2, false, 2], [2, true, 6], [3, false, 8]]) {
      const ctx = elementStrike('grass', idx, { pHp: 30, pHpSub: 30, mLvls: Array(4).fill(level), enemyExposed: opening }, { slot });
      assert.equal(ctx.state[slot === 'main' ? 'pHp' : 'pHpSub'], 30 + expected * level);
      assert.equal(ctx.state[slot === 'main' ? 'pHpSub' : 'pHp'], 30);
      assert.equal(ctx.state.enemyExposed, idx === 1);
    }
  });

  test(`grass heals actual missing HP for ${slot}, including before batched boss retaliation`, () => {
    const capped = elementStrike('grass', 3, { pHp: 104, pHpSub: 104 }, { slot });
    assert.equal(capped.state[slot === 'main' ? 'pHp' : 'pHpSub'], 105);
    assert.ok(capped.calls.damage.some(d => d.value === '+1'));
    assert.ok(!capped.calls.damage.some(d => d.value === '+8'));
    const full = elementStrike('grass', 3, { pHp: 105, pHpSub: 105 }, { slot });
    assert.ok(!full.calls.sfx.includes('heal'));
    let hp = 30;
    const history = [];
    const ctx = elementStrike('grass', 3, { pHp: 30, pHpSub: 30, bossCharging: true,
      enemy: { id: 'boss', mType: 'grass', maxHp: 2000 } }, {
      slot, [slot === 'main' ? 'setPHp' : 'setPHpSub']: (value) => {
        hp = typeof value === 'function' ? value(hp) : value;
        history.push(hp);
      },
    });
    const counter = ctx.calls.damage.find(d => d.value.startsWith('⚠️-'));
    assert.equal(history[0], 38);
    assert.equal(hp, 38 - Number(counter.value.split('-')[1]));
  });

  test(`tiger ${slot} converts frost into one freeze or enhanced shatter, never both on Mirror`, () => {
    const setup = elementStrike('tiger', 0, {}, { slot });
    assert.equal(setup.state.shattered, true);
    assert.equal(setup.calls.handleFreeze, 0);
    assert.equal(setup.calls.doEnemyTurn, 1);
    const repeat = elementStrike('tiger', 0, { shattered: true }, { slot });
    assert.equal(repeat.state.eHp, setup.state.eHp);
    assert.equal(repeat.state.shattered, true);
    for (const idx of [1, 2, 3]) {
      const empty = elementStrike('tiger', idx, {}, { slot });
      const marked = elementStrike('tiger', idx, { shattered: true }, { slot });
      const bonus = idx === 1 ? 0 : Math.min(Math.round((2000 - empty.state.eHp) * .25 * (idx === 2 ? 1.5 : 1)), idx === 2 ? 24 : 16);
      assert.equal(empty.state.eHp - marked.state.eHp, bonus);
      assert.equal(marked.state.shattered, false);
      assert.equal(marked.calls.handleFreeze, idx === 2 ? 0 : 1);
      assert.equal(marked.calls.doEnemyTurn, idx === 2 ? 1 : 0);
      assert.equal(empty.calls.handleFreeze, 0);
    }
  });
}

test('grass recovery basic trades damage; vine opening can be exploited by a different party member', () => {
  const legacy = elementStrike('grass', 0, {}, { starter: { type: 'grass' } });
  const leaf = elementStrike('grass', 0);
  assert.equal(2000 - leaf.state.eHp, Math.round((2000 - legacy.state.eHp) * .85));
  const vine = elementStrike('grass', 1);
  const followup = elementStrike('tiger', 2, { enemyExposed: vine.state.enemyExposed });
  const baseline = elementStrike('tiger', 2);
  assert.ok(followup.state.eHp < baseline.state.eHp);
  assert.equal(followup.state.enemyExposed, false);
});

test('tiger claw breaks two ward layers only with frost; defeated enemies cannot receive new control/marks', () => {
  for (const marked of [false, true]) {
    const ctx = elementStrike('tiger', 2, { shattered: marked, enemy: { id: 'boss', mType: 'ice', maxHp: 2000 } });
    assert.equal(ctx.state.shadowShieldCD, marked ? 0 : 1);
    assert.equal(ctx.state.shattered, false);
  }
  for (const idx of [0, 1, 3]) {
    const dead = elementStrike('tiger', idx, { eHp: 1, shattered: true });
    assert.equal(dead.calls.handleVictory.length, 1);
    assert.equal(dead.calls.handleFreeze, 0);
    assert.equal(dead.state.shattered, false);
  }
});

test('frost can be shattered by another chosen actor; tiger finishers do not recreate frost on random freeze', () => {
  const normal = elementStrike('grass', 1);
  const frosted = elementStrike('grass', 1, { shattered: true });
  assert.ok(frosted.state.eHp < normal.state.eHp);
  assert.equal(frosted.state.shattered, false);
  const freeze = elementStrike('tiger', 3, {}, { chance: () => true });
  assert.equal(freeze.calls.handleFreeze, 1);
  assert.equal(freeze.state.shattered, false);
});

test('wrong answers and misses preserve frost/openings and never heal or freeze', () => {
  for (const id of ['grass', 'tiger']) for (const missed of [false, true]) {
    const ctx = elementStrike(id, 1, { pHp: 30, shattered: true, enemyExposed: true,
      enemy: { id: 'ghost', trait: 'phantom', maxHp: 2000 } }, { correct: missed, chance: () => missed });
    assert.equal(ctx.state.pHp, 30);
    assert.equal(ctx.state.shattered, true);
    assert.equal(ctx.state.enemyExposed, true);
    assert.equal(ctx.state.eHp, 2000);
    assert.equal(ctx.calls.handleFreeze, 0);
  }
});

test('nature contact captures sub actor; leaving during travel prevents all tactical changes', () => {
  for (const id of ['grass', 'tiger']) for (const exit of [false, true]) {
    const clock = createClock();
    const animations = [];
    const ctx = elementStrike(id, 1, { shattered: true, pHpSub: 30 }, {
      slot: 'sub', safeTo: clock.schedule, setPAnim: (value, slot) => animations.push({ value, slot }),
    });
    const motion = getPlayerSkillMotion(`${id}:1`);
    const contact = 180 + motion.releaseMs + motion.flightMs;
    ctx.state.coopActiveSlot = 'main';
    clock.advance(contact - 1);
    assert.equal(ctx.state.shattered, true);
    assert.equal(ctx.state.pHpSub, 30);
    if (exit) ctx.state.screen = 'title';
    clock.advance(5000);
    assert.ok(animations.every(a => a.slot === 'sub'));
    assert.equal(ctx.state.shattered, exit);
    assert.equal(ctx.state.pHpSub, !exit && id === 'grass' ? 32 : 30);
    assert.equal(ctx.state.enemyExposed, !exit && id === 'grass');
    assert.equal(ctx.calls.handleFreeze, !exit && id === 'tiger' ? 1 : 0);
    assert.equal(ctx.calls.atkEffect.some(fx => fx?.impact), !exit);
  }
});

function personalityStrike({ id, behavior = createEnemyBehaviorState(), idx = 0, slot = 'main', correct = true,
  phantom = false, oneMove = false, hp = 500 } = {}) {
  const ctx = createTestContext({ battleMode: slot === 'sub' ? 'coop' : 'single',
    enemy: { id: 'slime', maxHp: 1000, mType: 'steel', trait: phantom ? 'phantom' : '', personality: { id } },
    enemyBehavior: behavior, eHp: hp, selIdx: idx,
    starter: { id: 'wolf', type: 'steel', moves: oneMove ? [{}] : [{}, {}, {}] },
    allySub: slot === 'sub' ? { id: 'water', type: 'water', selectedStageIdx: 0 } : null,
  });
  const actor = { id: slot === 'sub' ? 'water' : 'wolf', type: 'steel', moves: oneMove ? [{}] : [{}, {}, {}] };
  const clock = createClock();
  withRandomSource(() => 0.5, () => {
    runPlayerAnswer({ ...ctx.deps, safeTo: clock.schedule, chance: () => phantom, correct, attackerSlot: slot,
      starter: actor, move: { name: `Move ${idx}`, basePower: 20, growth: 0, type: 'steel' } });
    clock.advance(5000);
  });
  return { ...ctx, damage: hp - ctx.counters.eHp.getValue() };
}

for (const slot of ['main', 'sub']) {
  test(`${slot}: personality hit modifiers and feedback apply at actual contact`, () => {
    const plain = personalityStrike({ slot });
    const opening = createEnemyBehaviorState();
    opening.main.opening = true;
    const exploit = personalityStrike({ slot, id: 'irritable', behavior: opening });
    assert.equal(exploit.damage, Math.round(plain.damage * 1.25));
    assert.equal(exploit.state.enemyBehavior.main.opening, false);
    assert.ok(exploit.calls.damage.some(d => d.value === 'exploit'));
    assert.equal(opening.main.opening, true, 'plans must not mutate prior state');

    const guard = personalityStrike({ slot, id: 'timid', hp: 350 });
    assert.equal(guard.damage, Math.round(plain.damage * 0.65));
    assert.equal(guard.state.enemyBehavior.main.guardSpent, true);
    assert.ok(guard.calls.damage.some(d => d.value === 'guardBreak'));

    const watched = createEnemyBehaviorState();
    watched.main.watchedMoveKey = `${slot === 'sub' ? 'water' : 'wolf'}:0`;
    const parry = personalityStrike({ slot, id: 'crafty', behavior: watched });
    assert.equal(parry.damage, Math.round(plain.damage * 0.65));
    const outwit = personalityStrike({ slot, id: 'crafty', behavior: watched, idx: 1 });
    const plainSecond = personalityStrike({ slot, idx: 1 });
    assert.equal(outwit.damage, Math.round(plainSecond.damage * 1.1));
    assert.equal(personalityStrike({ slot, id: 'crafty', behavior: watched, oneMove: true }).damage, plain.damage);
  });
}

test('wrong answers and phantom misses do not consume personality tactics or learn a move', () => {
  for (const id of ['timid', 'crafty', 'irritable']) {
    for (const options of [{ correct: false }, { phantom: true }]) {
      const behavior = createEnemyBehaviorState();
      behavior.main.opening = id === 'irritable';
      const result = personalityStrike({ id, behavior, hp: 350, ...options });
      assert.deepEqual(result.state.enemyBehavior, behavior);
    }
  }
});

test('co-op partner using a different character is not punished for the same slot index', () => {
  const behavior = createEnemyBehaviorState();
  behavior.main.watchedMoveKey = 'wolf:0';
  const plain = personalityStrike({ slot: 'sub' });
  const changed = personalityStrike({ slot: 'sub', id: 'crafty', behavior });
  assert.equal(changed.damage, Math.round(plain.damage * 1.1));
  assert.equal(changed.state.enemyBehavior.main.watchedMoveKey, 'water:0');
});

test('prepared skills are disrupted only by landed selected basic/effective hits, including the co-op partner', () => {
  for (const slot of ['main', 'sub']) for (const outcome of ['hit', 'wrong', 'dodge']) {
    const skillState = { main: { turn: 1, disrupted: false }, sub: { turn: 3, disrupted: false } };
    const ctx = createTestContext({ selIdx: 0, enemySkillState: skillState,
      enemy: { id: 'ghost', mType: 'dark', maxHp: 1000, trait: outcome === 'dodge' ? 'phantom' : '' }, eHp: 1000 });
    const clock = createClock();
    runPlayerAnswer({ ...ctx.deps, safeTo: clock.schedule, correct: outcome !== 'wrong', chance: () => outcome === 'dodge',
      attackerSlot: slot, starter: { id: 'water', type: 'water' },
      move: { name: 'Bubble', type: 'water', basePower: 20, growth: 0 } });
    assert.equal(ctx.state.enemySkillState.main.disrupted, false, 'never at windup');
    clock.advance(5000);
    assert.equal(ctx.state.enemySkillState.main.disrupted, outcome === 'hit');
    assert.deepEqual(ctx.state.enemySkillState.sub, skillState.sub, 'not the reserve enemy');
    assert.equal(skillState.main.disrupted, false, 'immutable previous state');
  }
});
