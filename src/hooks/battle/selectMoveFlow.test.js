import assert from 'node:assert/strict';
import test from 'node:test';
import { runSelectMoveFlow } from './selectMoveFlow.ts';

const DIFF_MODS = [0.7, 0.85, 1.0, 1.15, 1.3];

for (const bossTactic of ['guarded', 'force', undefined]) {
  test(`charging boss choice ${bossTactic} is captured without changing the question or difficulty`, () => {
    const generated = Object.freeze({ display: '5+5', answer: 10, choices: [9, 10], learning: { level: 3 } });
    const { args, calls } = createDeps({ bossTactic, genQuestion: (_move, mod) => {
      assert.equal(mod, DIFF_MODS[2]);
      return generated;
    } });
    Object.assign(args.state, { enemy: { id: 'boss' }, bossCharging: true });
    assert.equal(runSelectMoveFlow(args), true);
    assert.deepEqual(calls.setQ, [{ ...generated, bossTactic: bossTactic ?? 'guarded' }]);
    assert.equal(generated.bossTactic, undefined);
    assert.deepEqual(calls.setDiffLevel, [3]);
  });
}

for (const override of [{ enemy: { id: 'slime' } }, { bossCharging: false }, { battleMode: 'pvp' }]) {
  test(`ineligible selection drops tactic metadata: ${JSON.stringify(override)}`, () => {
    const { args, calls } = createDeps({ bossTactic: 'guarded', genQuestion: () => ({ bossTactic: 'guarded', answer: 10 }) });
    Object.assign(args.state, { enemy: { id: 'boss' }, bossCharging: true }, override);
    assert.equal(runSelectMoveFlow(args), true);
    assert.deepEqual(calls.setQ, [{ answer: 10 }]);
  });
}

test('a tactic does not bypass a sealed move', () => {
  const { args, calls } = createDeps({ bossTactic: 'guarded' });
  Object.assign(args.state, { enemy: { id: 'boss' }, bossCharging: true, sealedMove: 1 });
  assert.equal(runSelectMoveFlow(args), false);
  assert.deepEqual(calls.setQ, []);
});

test('move selection reports the level used by persistent question generation', () => {
  const q = { learning: { level: 4 } };
  const { calls, args } = createDeps({ genQuestion: () => q });
  assert.equal(runSelectMoveFlow(args), true);
  assert.deepEqual(calls.setDiffLevel, [4]);
  assert.deepEqual(calls.setQ, [q]);
  assert.deepEqual(calls.setHintsRevealed, [0]);
});

test('failed generation does not enter an empty question screen or start a timer', () => {
  const { calls, args } = createDeps({ genQuestion: () => null, timedMode: true });
  assert.equal(runSelectMoveFlow(args), false);
  assert.deepEqual(calls.setPhase, []);
  assert.equal(calls.startTimer, 0);
});

function createDeps(overrides = {}) {
  const calls = {
    sfx: [],
    setSelIdx: [],
    setDiffLevel: [],
    setQ: [],
    setFb: [],
    setAnswered: [],
    setHintsRevealed: [],
    setPhase: [],
    markQStart: 0,
    startTimer: 0,
    startTimerArgs: [],
  };
  return {
    calls,
    args: {
      index: 1,
      state: {
        phase: 'menu',
        battleMode: 'single',
        pvpState: {
          p1: { charge: 0 },
          p2: { charge: 0 },
          turn: 'p1',
        },
        sealedMove: null,
      },
      timedMode: false,
      diffMods: DIFF_MODS,
      getActingStarter: () => ({ moves: [{}, { risky: false }, {}] }),
      getMoveDiffLevel: () => 2,
      genQuestion: (_move, mod) => ({ mod }),
      startTimer: (durationSec) => {
        calls.startTimer += 1;
        calls.startTimerArgs.push(durationSec);
      },
      markQStart: () => { calls.markQStart += 1; },
      sfx: { play: (name) => { calls.sfx.push(name); } },
      setSelIdx: (value) => { calls.setSelIdx.push(value); },
      setDiffLevel: (value) => { calls.setDiffLevel.push(value); },
      setQ: (value) => { calls.setQ.push(value); },
      setFb: (value) => { calls.setFb.push(value); },
      setAnswered: (value) => { calls.setAnswered.push(value); },
      setHintsRevealed: (value) => { calls.setHintsRevealed.push(value); },
      setPhase: (value) => { calls.setPhase.push(value); },
      ...overrides,
    },
  };
}

test('runSelectMoveFlow blocks selection when phase is not menu', () => {
  const { calls, args } = createDeps({
    state: {
      phase: 'text',
      battleMode: 'single',
      pvpState: {
        p1: { charge: 0 },
        p2: { charge: 0 },
        turn: 'p1',
      },
      sealedMove: null,
    },
  });
  const out = runSelectMoveFlow(args);
  assert.equal(out, false);
  assert.equal(calls.setSelIdx.length, 0);
  assert.equal(calls.sfx.length, 0);
});

test('an ultimate cannot start a question until the acting party has full energy', () => {
  for (const battleMode of ['single', 'coop', 'double', 'pvp']) {
    for (const charge of [undefined, 0, 1, 2, 3]) {
      const { calls, args } = createDeps({
        index: 3,
        state: { phase: 'menu', battleMode, sealedMove: -1, charge: battleMode === 'pvp' ? 3 : charge,
          pvpState: { turn: 'p2', p1: { charge: 3 }, p2: { charge } } },
        getActingStarter: () => ({ moves: [{}, {}, {}, { risky: true }] }),
      });
      assert.equal(runSelectMoveFlow(args), charge === 3, battleMode);
      assert.equal(calls.setQ.length, charge === 3 ? 1 : 0);
      assert.equal(calls.sfx.length, calls.setQ.length);
    }
  }
});

test('runSelectMoveFlow blocks risky pvp move without enough charge', () => {
  const { calls, args } = createDeps({
    state: {
      phase: 'menu',
      battleMode: 'pvp',
      pvpState: {
        p1: { charge: 2 },
        p2: { charge: 0 },
        turn: 'p1',
      },
      sealedMove: null,
    },
    getActingStarter: () => ({ moves: [{}, { risky: true }, {}] }),
  });
  const out = runSelectMoveFlow(args);
  assert.equal(out, false);
  assert.equal(calls.setSelIdx.length, 0);
  assert.equal(calls.sfx.length, 0);
});

test('runSelectMoveFlow enters question phase and starts timer in timed mode', () => {
  const { calls, args } = createDeps({ timedMode: true });
  const out = runSelectMoveFlow(args);
  assert.equal(out, true);
  assert.deepEqual(calls.sfx, ['select']);
  assert.deepEqual(calls.setSelIdx, [1]);
  assert.deepEqual(calls.setDiffLevel, [2]);
  assert.equal(calls.setQ.length, 1);
  assert.equal(calls.setQ[0].mod, DIFF_MODS[2]);
  assert.deepEqual(calls.setFb, [null]);
  assert.deepEqual(calls.setAnswered, [false]);
  assert.deepEqual(calls.setPhase, ['question']);
  assert.equal(calls.markQStart, 1);
  assert.equal(calls.startTimer, 1);
  assert.deepEqual(calls.startTimerArgs, [undefined]);
});

test('runSelectMoveFlow starts timer with explicit question time limit', () => {
  const { calls, args } = createDeps({
    timedMode: true,
    questionTimeLimitSec: 5,
  });
  const out = runSelectMoveFlow(args);
  assert.equal(out, true);
  assert.equal(calls.startTimer, 1);
  assert.deepEqual(calls.startTimerArgs, [5]);
});

test('runSelectMoveFlow uses fixed 15s timer in pvp mode', () => {
  const { calls, args } = createDeps({
    state: {
      phase: 'menu',
      battleMode: 'pvp',
      pvpState: {
        p1: { charge: 0 },
        p2: { charge: 0 },
        turn: 'p1',
      },
      sealedMove: null,
    },
    timedMode: false,
    questionTimeLimitSec: 4,
  });
  const out = runSelectMoveFlow(args);
  assert.equal(out, true);
  assert.equal(calls.startTimer, 1);
  assert.deepEqual(calls.startTimerArgs, [15]);
});

test('runSelectMoveFlow blocks sealed move in non-pvp mode', () => {
  const { calls, args } = createDeps({
    state: {
      phase: 'menu',
      battleMode: 'single',
      pvpState: {
        p1: { charge: 0 },
        p2: { charge: 0 },
        turn: 'p1',
      },
      sealedMove: 1,
    },
  });
  const out = runSelectMoveFlow(args);
  assert.equal(out, false);
  assert.equal(calls.setSelIdx.length, 0);
  assert.equal(calls.markQStart, 0);
});

test('runSelectMoveFlow returns false when selected move is missing', () => {
  const { calls, args } = createDeps({
    index: 99,
  });
  const out = runSelectMoveFlow(args);
  assert.equal(out, false);
  assert.equal(calls.sfx.length, 0);
  assert.equal(calls.setSelIdx.length, 0);
  assert.equal(calls.startTimer, 0);
});

test('runSelectMoveFlow returns false when required setter is missing', () => {
  const { calls, args } = createDeps({
    setDiffLevel: undefined,
  });
  const out = runSelectMoveFlow(args);
  assert.equal(out, false);
  assert.equal(calls.sfx.length, 0);
  assert.equal(calls.setSelIdx.length, 0);
  assert.equal(calls.markQStart, 0);
});

test('runSelectMoveFlow applies 15% difficulty debuff when consecutiveWrong >= 3', () => {
  let receivedDiffMod = null;
  const result = runSelectMoveFlow({
    index: 0,
    state: {
      phase: 'menu',
      battleMode: 'single',
      sealedMove: -1,
      consecutiveWrong: 3,
    },
    timedMode: false,
    diffMods: [0.5, 0.75, 1.0, 1.25, 1.5],
    getActingStarter: () => ({
      id: 's1', name: 'Hero', type: 'fire',
      moves: [{ name: 'Slash', basePower: 10, growth: 1, type: 'fire', range: [1, 10], ops: ['+'] }],
    }),
    getMoveDiffLevel: () => 2,
    genQuestion: (_move, diffMod) => { receivedDiffMod = diffMod; return { display: '1+1', answer: 2, choices: [1,2,3,4] }; },
    startTimer: () => {},
    markQStart: () => {},
    sfx: { play: () => {} },
    setSelIdx: () => {},
    setDiffLevel: () => {},
    setQ: () => {},
    setFb: () => {},
    setAnswered: () => {},
    setHintsRevealed: () => {},
    setPhase: () => {},
  });
  assert.equal(result, true);
  assert.ok(Math.abs(receivedDiffMod - 0.85) < 0.001, `expected ~0.85, got ${receivedDiffMod}`);
});

test('runSelectMoveFlow does not debuff when consecutiveWrong < 3', () => {
  let receivedDiffMod = null;
  runSelectMoveFlow({
    index: 0,
    state: {
      phase: 'menu',
      battleMode: 'single',
      sealedMove: -1,
      consecutiveWrong: 2,
    },
    timedMode: false,
    diffMods: [0.5, 0.75, 1.0, 1.25, 1.5],
    getActingStarter: () => ({
      id: 's1', name: 'Hero', type: 'fire',
      moves: [{ name: 'Slash', basePower: 10, growth: 1, type: 'fire', range: [1, 10], ops: ['+'] }],
    }),
    getMoveDiffLevel: () => 2,
    genQuestion: (_move, diffMod) => { receivedDiffMod = diffMod; return { display: '1+1', answer: 2, choices: [1,2,3,4] }; },
    startTimer: () => {},
    markQStart: () => {},
    sfx: { play: () => {} },
    setSelIdx: () => {},
    setDiffLevel: () => {},
    setQ: () => {},
    setFb: () => {},
    setAnswered: () => {},
    setHintsRevealed: () => {},
    setPhase: () => {},
  });
  assert.equal(receivedDiffMod, 1.0, 'should use base diffMod without debuff');
});
