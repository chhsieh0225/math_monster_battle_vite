import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { advanceBattleEffectClock, getBattleTidalLayout, getBattleTidalTime, getEffectLighting, getPaintedFrame, getReturnStroke, getTidalFrame, hasPaintedEffect, isNewEffectCast, isTidalEffect, TIDAL_TIMING } from './skillEffectModel.ts';
import { BattleSkillEffect } from './BattleSkillEffect.tsx';
import { getSkillActorKeys } from '../../utils/skillPresentation.ts';
import { getSkillRecipe, SKILL_RECIPE_IDS } from './skillRecipes.ts';
import { paintedPalette } from './paintedSkillArt.ts';
import { SKILL_COLUMNS, SKILL_ROWS, scheduleSkillWarmup, skillCell } from './skillArtwork.ts';

test('warm one distinct move per idle turn; keep elemental variants and cancel stale work on cast', () => {
  for (const idle of [true, false]) {
    const tasks = new Map();
    const prepared = [];
    let ticket = 0;
    const schedule = fn => { tasks.set(++ticket, fn); return ticket; };
    const cancel = id => tasks.delete(id);
    const host = idle ? { requestIdleCallback: schedule, cancelIdleCallback: cancel }
      : { setTimeout: schedule, clearTimeout: cancel };
    const tick = () => {
      assert.equal(tasks.size, 1);
      const [id, fn] = tasks.entries().next().value;
      tasks.delete(id);
      fn();
    };
    const stop = scheduleSkillWarmup([
      ['enemy:basic', 'fire'], [undefined, 'water'], ['enemy:basic', 'fire'], ['enemy:basic', 'ice'],
      ['boss_sword_god:3', 'steel'],
    ], (...args) => prepared.push(args), host);
    assert.deepEqual(prepared, []);
    tick();
    assert.deepEqual(prepared, [['enemy:basic', 'fire']]);
    tick();
    assert.deepEqual(prepared[1], ['enemy:basic', 'ice']);
    const late = tasks.get(ticket);
    stop();
    assert.equal(tasks.size, 0);
    late();
    assert.equal(prepared.length, 2);
  }
});

test('all skill IDs select an in-bounds illustration and each playable family has four distinct readings', () => {
  const used = new Set();
  for (const id of SKILL_RECIPE_IDS) {
    const cell = skillCell(id);
    assert.ok(Number.isInteger(cell) && cell >= 0 && cell < SKILL_COLUMNS * SKILL_ROWS, id);
    used.add(cell);
    if (id.endsWith(':3')) {
      assert.equal(new Set([0, 1, 2, 3].map(i => skillCell(id.slice(0, -1) + i))).size, 4, id);
    }
  }
  assert.equal(used.size, SKILL_COLUMNS * SKILL_ROWS);
  assert.equal(skillCell('missing:1'), undefined);
});

const launch = (props = {}) => ({ type: 'water', idx: 2, lvl: 5, skillId: 'water:2', flightMs: 320, ...props });
const hit = (effect, at, outcome = 'hit') => ({ ...effect, impact: { outcome, at } });
const source = { cx: 60, cy: 300, size: 110, top: '300px', right: '260px', flyRight: 81, flyTop: 60 };
const target = { ...source, cx: 245, cy: 140, size: 160 };

test('production begins at release, never assumes contact, and respects alternate flight delays', () => {
  for (const flightMs of [320, 500, undefined]) {
    const effect = launch({ flightMs });
    let clock = advanceBattleEffectClock(null, effect, 100, false);
    assert.equal(getBattleTidalTime(clock), TIDAL_TIMING.release);
    clock = advanceBattleEffectClock(clock, effect, 200, false);
    assert.ok(getBattleTidalTime(clock) > TIDAL_TIMING.release);
    assert.ok(getBattleTidalTime(clock) < TIDAL_TIMING.hit);
    clock = advanceBattleEffectClock(clock, effect, 10000, false);
    assert.equal(getTidalFrame(getBattleTidalTime(clock)).contact, false);
    clock = advanceBattleEffectClock(clock, hit(effect, 10005), 10005, false);
    assert.equal(getBattleTidalTime(clock), TIDAL_TIMING.hit);
  }
});

test('impact is authoritative, including immediate support hits and late React commits', () => {
  const effect = hit(launch({ sourceSlot: 'sub' }), 200);
  const clock = advanceBattleEffectClock(null, effect, 225, false);
  assert.equal(getBattleTidalTime(clock), TIDAL_TIMING.hit + 25);
  advanceBattleEffectClock(clock, effect, 3000, false);
  assert.equal(getBattleTidalTime(clock), TIDAL_TIMING.end);
});

test('pause freezes flight and contact while hidden-tab time catches up rather than replaying', () => {
  const effect = launch();
  let clock = advanceBattleEffectClock(null, effect, 0, false);
  advanceBattleEffectClock(clock, effect, 100, true);
  const paused = getBattleTidalTime(clock);
  advanceBattleEffectClock(clock, effect, 1100, true);
  assert.equal(getBattleTidalTime(clock), paused);
  advanceBattleEffectClock(clock, effect, 2100, false);
  assert.equal(getBattleTidalTime(clock), paused);
  const contact = hit(effect, 2200);
  clock = advanceBattleEffectClock(clock, contact, 2200, false);
  advanceBattleEffectClock(clock, contact, 2250, true);
  advanceBattleEffectClock(clock, contact, 3250, false);
  assert.equal(getBattleTidalTime(clock), TIDAL_TIMING.hit + 50);
  advanceBattleEffectClock(clock, contact, 6000, false);
  assert.equal(getBattleTidalTime(clock), TIDAL_TIMING.end);
});

test('miss/block cannot produce water contact and a copied impact does not restart the cast', () => {
  const effect = launch();
  assert.equal(isNewEffectCast(effect, hit(effect, 300)), false);
  assert.equal(isNewEffectCast(effect, launch()), true);
  assert.equal(isNewEffectCast(effect, null), true);
  const first = hit(effect, 300);
  assert.equal(isNewEffectCast(first, hit(effect, 600)), true);
  for (const outcome of ['miss', 'blocked']) {
    const clock = advanceBattleEffectClock(null, hit(effect, 300, outcome), 300, false);
    assert.equal(getBattleTidalTime(clock), 0);
  }
});

test('Tidal Impact keeps its own water model; actor ownership is unchanged for co-op and reverse PvP', () => {
  assert.equal(isTidalEffect(launch()), true);
  for (const skillId of [undefined, 'water:0', 'water:1', 'water:3', 'monster:slime_pressure']) {
    assert.equal(isTidalEffect(launch({ skillId })), false);
  }
  assert.deepEqual(getSkillActorKeys(launch({ sourceSlot: 'sub' })), { source: 'playerSub', target: 'enemyMain' });
  assert.deepEqual(getSkillActorKeys(launch({ targetSide: 'player', targetSlot: 'sub' })), { source: 'enemyMain', target: 'playerSub' });
});

test('return strokes follow only actual counter hits, from the defender back to the attacker', () => {
  const layout = getBattleTidalLayout(target, source, { width: 390, height: 450 });
  for (const counter of ['water', 'steel']) {
    const fx = launch({ targetSide: 'player', targetSlot: 'sub', tactical: { counter } });
    const sample = (age, effect = hit(fx, 0)) => getReturnStroke(advanceBattleEffectClock(null, effect, age, false), layout);
    for (const age of [0, 71, 460, 800]) assert.equal(sample(age), null);
    for (const invalid of [fx, hit(fx, 0, 'blocked'), hit(fx, 0, 'miss'), hit(launch(), 0)]) assert.equal(sample(180, invalid), null);
    assert.equal(sample(72).x, source.cx);
    assert.equal(sample(278).x, target.cx);
    assert.equal(sample(278).kind, counter);
    const contact = hit(fx, 0);
    const stopped = advanceBattleEffectClock(null, contact, 170, true);
    const before = getReturnStroke(stopped, layout);
    assert.deepEqual(getReturnStroke(advanceBattleEffectClock(stopped, contact, 2170, false), layout), before);
  }
});

test('battle layout preserves measured diagonal anchors and bounds mobile wave size', () => {
  for (const width of [320, 390, 430, 768]) {
    const arena = { width, height: 400 };
    const layout = getBattleTidalLayout(source, target, arena);
    assert.deepEqual(layout.source, source);
    assert.deepEqual(layout.target, target);
    assert.ok(layout.waveSize <= target.size && layout.waveSize <= arena.height * .42);
    const reverse = getBattleTidalLayout(target, source, arena);
    assert.equal(reverse.direction, -1);
    assert.equal(reverse.target.cy, source.cy);
  }
});

test('SSR and GPU-not-ready use the original effect without blocking battle or requiring WebGL', () => {
  const props = { source, target, arena: { width: 320, height: 400 }, warmSkillId: 'water:2', paused: false, lowPerf: false };
  const render = (effect) => renderToStaticMarkup(createElement(BattleSkillEffect, { ...props, effect }));
  assert.match(render(null), /data-painted-status="warming"/);
  assert.match(render(launch()), /class="skill-fx/);
  assert.match(render(launch({ skillId: 'water:1' })), /class="skill-fx/);
  assert.ok(!render(launch({ skillId: 'unknown:0' })).includes('class="skill-fx'));
  assert.ok(!render(hit(launch(), 0, 'miss')).includes('class="skill-fx'));
});

test('every existing recipe has painted support and a valid mineral palette', () => {
  assert.equal(new Set(SKILL_RECIPE_IDS).size, SKILL_RECIPE_IDS.length);
  for (const skillId of SKILL_RECIPE_IDS) {
    assert.equal(hasPaintedEffect(launch({ skillId })), true, skillId);
    for (const color of Object.values(paintedPalette(getSkillRecipe(skillId), 'water'))) {
      assert.match(color, /^#[0-9a-f]{6}$/i, skillId);
    }
  }
  assert.equal(hasPaintedEffect(null), false);
  assert.equal(hasPaintedEffect(launch({ skillId: 'missing' })), false);
});

test('all painted skills wait for authoritative impact, stop on miss/block, and finish contact', () => {
  for (const skillId of SKILL_RECIPE_IDS) {
    const effect = launch({ skillId });
    const clock = advanceBattleEffectClock(null, effect, 100, false);
    advanceBattleEffectClock(clock, effect, 10000, false);
    assert.equal(getPaintedFrame(clock).contact, false, skillId);
    for (const outcome of ['miss', 'blocked', 'hit']) {
      const contact = advanceBattleEffectClock(null, hit(effect, 10000, outcome), 10000, false);
      assert.equal(getPaintedFrame(contact).visible, outcome === 'hit', skillId);
      advanceBattleEffectClock(contact, contact.effect, 11000, false);
      assert.equal(getPaintedFrame(contact).done, true, skillId);
    }
  }
});

test('lighting follows the scene and impact retains a readable peak before fading', () => {
  assert.equal(getEffectLighting('rock'), 'sunlit');
  assert.equal(getEffectLighting('dark'), 'night');
  assert.equal(getEffectLighting('unknown'), 'neutral');
  const effect = hit(launch({ skillId: 'fire:2' }), 0);
  const clock = advanceBattleEffectClock(null, effect, 100, false);
  assert.equal(getPaintedFrame(clock).fade, 1);
  advanceBattleEffectClock(clock, effect, 400, false);
  assert.ok(getPaintedFrame(clock).fade > 0 && getPaintedFrame(clock).fade < 1);
  advanceBattleEffectClock(clock, effect, 1000, false);
  assert.equal(getPaintedFrame(clock).fade, 0);
});
