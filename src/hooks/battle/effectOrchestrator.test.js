import assert from 'node:assert/strict';
import test from 'node:test';
import { effectOrchestrator } from './effectOrchestrator.ts';

test('playBattleIntro sets intro anims and schedules clear', () => {
  const enemyAnim = [];
  const playerAnim = [];
  const delays = [];

  effectOrchestrator.playBattleIntro({
    safeTo: (fn, ms) => {
      delays.push(ms);
      fn();
    },
    setEAnim: (value, slot = 'main') => { enemyAnim.push({ value, slot }); },
    setPAnim: (value, slot = 'main') => { playerAnim.push({ value, slot }); },
  });

  assert.deepEqual(enemyAnim, [
    { value: '', slot: 'sub' }, { value: 'slideInBattle 0.6s ease', slot: 'main' }, { value: '', slot: 'main' },
  ]);
  assert.deepEqual(playerAnim, [
    { value: '', slot: 'sub' }, { value: 'slideInPlayer 0.6s ease', slot: 'main' }, { value: '', slot: 'main' },
  ]);
  assert.deepEqual(delays, [700]);
});

test('runEnemyLunge uses default strike delay and invokes onStrike', () => {
  const enemyAnim = [];
  const delays = [];
  let strikeCalls = 0;

  effectOrchestrator.runEnemyLunge({
    safeTo: (fn, ms) => {
      delays.push(ms);
      fn();
    },
    setEAnim: (value) => { enemyAnim.push(value); },
    onStrike: () => { strikeCalls += 1; },
  });

  assert.deepEqual(enemyAnim, ['enemyAttackLunge 0.5s ease', '']);
  assert.deepEqual(delays, [500]);
  assert.equal(strikeCalls, 1);
});

test('runPlayerLunge schedules start and settle with custom delays', () => {
  const playerAnim = [];
  const delays = [];
  let readyCalls = 0;

  effectOrchestrator.runPlayerLunge({
    safeTo: (fn, ms) => {
      delays.push(ms);
      fn();
    },
    setPAnim: (value) => { playerAnim.push(value); },
    onReady: () => { readyCalls += 1; },
    startDelay: 120,
    settleDelay: 280,
  });

  assert.deepEqual(delays, [120, 280]);
  assert.deepEqual(playerAnim, ['attackLunge 0.28s ease', '']);
  assert.equal(readyCalls, 1);
});

test('a repeated contact callback cannot spend the same attack twice', () => {
  const queue = [];
  let hits = 0;
  effectOrchestrator.runAttackEffectTimeline({
    safeTo: fn => queue.push(fn), onHit: () => hits++, hitDelay: 200, clearDelay: 500, nextDelay: 950,
  });
  queue[0]();
  queue[0]();
  assert.equal(hits, 1);
});

test('runAttackEffectTimeline only schedules provided callbacks', () => {
  const calls = [];
  const delays = [];

  effectOrchestrator.runAttackEffectTimeline({
    safeTo: (fn, ms) => {
      delays.push(ms);
      fn();
    },
    onHit: () => { calls.push('hit'); },
    onClear: undefined,
    onNext: () => { calls.push('next'); },
    hitDelay: 100,
    clearDelay: 200,
    nextDelay: 300,
  });

  assert.deepEqual(calls, ['hit', 'next']);
  assert.deepEqual(delays, [100, 300]);
});

test('player releases a projectile during the lunge without firing twice on recovery', () => {
  const queue = [];
  const events = [];
  effectOrchestrator.runPlayerLunge({
    safeTo: (fn, ms) => queue.push({ fn, ms }),
    setPAnim: (value) => events.push(value),
    onReady: () => events.push('release'),
    settleDelay: 900, releaseDelay: 204,
  });
  assert.equal(queue[0].ms, 180);
  queue.shift().fn();
  queue.sort((a, b) => a.ms - b.ms);
  assert.deepEqual(queue.map(task => task.ms), [204, 900]);
  queue.shift().fn();
  assert.deepEqual(events, ['attackLunge 0.9s ease', 'release']);
  queue.shift().fn();
  assert.deepEqual(events, ['attackLunge 0.9s ease', 'release', '']);
});
