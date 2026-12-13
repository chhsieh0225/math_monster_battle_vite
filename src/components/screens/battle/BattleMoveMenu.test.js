import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BattleMoveMenu } from './BattleMoveMenu.tsx';
import { STARTERS } from '../../../data/starters.ts';
import { MONSTER_CONFIGS } from '../../../data/monsterConfigs.ts';
import { resolvePlayerStrike, resolvePvpStrike } from '../../../hooks/battle/turnResolver.ts';
import { buildBattleRuntimeCore } from './buildBattleCore.ts';
import { getShadowWard } from '../../../utils/combatTactics.ts';
import zh from '../../../i18n/locales/zh-TW.ts';
import en from '../../../i18n/locales/en-US.ts';
import { readFileSync } from 'node:fs';
import { getBattlefieldState } from '../../../data/battlefields.ts';

test('dual-element finishers show their secondary-element field benefit', () => {
  const html = renderMenu({ battlefield: getBattlefieldState('boss', 'single', 3) });
  assert.equal((html.match(/class="move-field-hint is-power"/g) ?? []).length, 4);
});

test('field UI describes the same countdown and safe/counter moves as combat', () => {
  for (const strings of [zh, en]) {
    const field = getBattlefieldState('algebra_knight', 'single', 0, 3);
    const html = renderMenu({ battlefield: field }, strings);
    assert.match(html, /data-active="true"/);
    assert.match(html, /is-shelter/);
    assert.match(html, /is-dampened/);
    const calm = renderMenu({ battlefield: getBattlefieldState('algebra_knight', 'single', 0, 2) }, strings);
    assert.match(calm, /data-active="false"/);
    assert.doesNotMatch(calm, /move-field-hint/);
    assert.doesNotMatch(html + calm, /undefined|NaN|battle\.field\.|type\.light/);
    const light = renderMenu({ battlefield: field, activeStarter: STARTERS.find(s => s.id === 'lion') }, strings);
    assert.match(light, /is-power/);
  }
});

test('battle UI literal translation keys exist in both dictionaries without inline duplicates', () => {
  for (const path of ['./BattleMoveMenu.tsx', '../BattleScreen.tsx']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    for (const [, key] of source.matchAll(/\bt\(['"]([^'"]+)['"]/g)) {
      assert.ok(zh[key], `Missing zh-TW: ${key}`);
      assert.ok(en[key], `Missing en-US: ${key}`);
    }
  }
});

function renderMenu(overrides = {}, strings = zh) {
  const starter = overrides.activeStarter ?? STARTERS.find(s => s.id === 'fire');
  const noop = () => {};
  return renderToStaticMarkup(createElement(BattleMoveMenu, {
    activeStarter: starter, battleMode: 'single', isCoopBattle: false,
    coopUsingSub: false, coopCanSwitch: false, pvpTurn: 'p1', pvpActiveCharge: 0,
    pvpActiveCombo: 0, pvpActiveSpecDefReady: false, pvpComboTrigger: 3,
    chargeDisplay: 3, sealedTurns: 0,
    inventory: { potion: 0, candy: 0, shield: 0 },
    moveRuntime: starter.moves.map((m, i) => ({ m, i, sealed: false, locked: false,
      lv: 1, pw: m.basePower, atCap: false, eff: 1, moveProgressPct: 0 })),
    t: (key, fallback, params = {}) => (strings[key] ?? fallback).replace(/\{(\w+)\}/g, (_, p) => String(params[p])),
    onSelectMove: noop, onUseItem: noop, onToggleCoopActive: noop,
    onTogglePause: noop, onOpenSettings: noop, onQuitGame: noop,
    ...overrides,
  }));
}

test('the move card and help show actual dual-type boss multipliers, including a co-op level-up', () => {
  for (const [id, actor, multiplier] of [
    ['boss', 'water', '0.9'], ['boss_crazy_dragon', 'water', '1.8'],
    ['boss_hydra', 'lion', '1.8'], ['boss_sword_god', 'lion', '0.36'],
  ]) {
    const enemy = MONSTER_CONFIGS.find(m => m.id === id);
    const activeStarter = STARTERS.find(s => s.id === actor);
    const state = { battleMode: 'coop', enemy, starter: STARTERS.find(s => s.id === 'fire'),
      pvpState: { p1: {}, p2: {} }, mHits: [1, 0, 0, 0], mLvls: [1, 1, 1, 1], chargeReady: true };
    const { moveRuntime } = buildBattleRuntimeCore({ state, activeStarter });
    const move = activeStarter.moves[0];
    const strike = resolvePlayerStrike({ move, enemy, moveIdx: 0, moveLvl: 1, hits: 1,
      playerHp: 100, stageBonus: 0, streak: 1, bossPhase: 1, random: () => 0.5 });
    assert.equal(strike.pow, move.basePower + move.growth);
    assert.equal(moveRuntime[0].pw, strike.pow);
    assert.equal(moveRuntime[0].eff, strike.eff);
    assert.equal(moveRuntime[3].pw, activeStarter.moves[3].basePower);
    const html = renderMenu({ moveRuntime: [moveRuntime[0]], activeStarter });
    assert.equal(html.split('×' + multiplier).length - 1, 2, id);
    assert.doesNotMatch(html, /9999999/);
  }
});

test('PvP cards use the current defender and the duel scale, not the adventure multiplier', () => {
  const starter = STARTERS.find(s => s.id === 'fire');
  const pvpStarter2 = STARTERS.find(s => s.id === 'grass');
  for (const [turn, activeStarter, defender, expected] of [
    ['p1', starter, pvpStarter2, 1.18], ['p2', pvpStarter2, starter, 0.86],
  ]) {
    const state = { battleMode: 'pvp', starter, pvpStarter2, enemy: { mType: 'water' },
      pvpState: { p1: {}, p2: {}, turn }, mHits: [1], mLvls: [5] };
    const { moveRuntime } = buildBattleRuntimeCore({ state, activeStarter });
    const strike = resolvePvpStrike({ move: activeStarter.moves[0], moveIdx: 0, attackerType: activeStarter.type,
      defenderType: defender.type, random: () => 0.5 });
    assert.equal(moveRuntime[0].pw, strike.basePow);
    assert.equal(moveRuntime[0].eff, expected);
    assert.equal(Math.sign(strike.eff - 1), Math.sign(expected - 1));
    const html = renderMenu({ battleMode: 'pvp', pvpTurn: turn, activeStarter, moveRuntime: [moveRuntime[0]] });
    assert.ok(html.includes('×' + expected));
  }
});

test('all five dual-element ultimates warm the release art even if the dark matchup wins', () => {
  const dual = STARTERS.filter(s => s.moves[3].type2);
  assert.equal(dual.length, 5);
  for (const activeStarter of dual) {
    for (const battleMode of ['single', 'coop', 'pvp']) {
      const state = { battleMode, starter: activeStarter, enemy: { mType: 'ghost' },
        pvpState: { p1: {}, p2: {}, turn: 'p1' }, mHits: [0, 0, 0, 0], mLvls: [1, 1, 1, 1] };
      const { moveRuntime } = buildBattleRuntimeCore({ state, activeStarter });
      assert.equal(moveRuntime[3].effectType, activeStarter.moves[3].type2);
      assert.equal(moveRuntime[0].effectType, activeStarter.moves[0].type);
    }
  }
});

test('move cards keep attacks and help separate, and hide secondary descriptions by default', () => {
  const starter = STARTERS.find(s => s.id === 'fire');
  const html = renderMenu({ activeStarter: starter });
  assert.equal((html.match(/class="battle-move-card"/g) ?? []).length, 4);
  assert.equal((html.match(/info-hint-trigger move-help/g) ?? []).length, 4);
  assert.doesNotMatch(html, /<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/);
  const attacks = [...html.matchAll(/<button\b[\s\S]*?<\/button>/g)]
    .map(match => match[0]).filter(button => button.includes('battle-menu-btn'));
  assert.equal(attacks.length, 4);
  for (const button of attacks) {
    assert.doesNotMatch(button, /class="move-tactic"/);
    assert.match(button, /move-power/);
  }
  assert.match(html, /data-help-content="true"/);
});

test('fire menu describes the actual stacked burst and shared opening in both languages', () => {
  const options = { burnStack: 3, enemyExposed: true };
  const chinese = renderMenu(options);
  assert.match(chinese, /燃燒 3\/5/);
  assert.match(chinese, /下次作答攻擊 \+20%/);
  assert.match(chinese, /引爆威力 \+18/);
  assert.match(chinese, /終結威力 \+27/);
  const english = renderMenu(options, en);
  assert.match(english, /Burn 3\/5/);
  assert.match(english, /Burst power \+18/);
  assert.doesNotMatch(chinese + english, /undefined|NaN/);
});

test('ward counters and the post-break bonus match the shared combat rules', () => {
  for (const layers of [3, 2, 1, 0]) {
    const html = renderMenu({ bossIntent: { charging: false, event: 'attack' },
      shadowWard: getShadowWard('boss', 'single', layers, 50, 100) });
    if (layers) assert.ok(html.includes(`剩 ${layers} 層`));
    else assert.match(html, /護盾已破：下次作答攻擊 \+35%/);
  }
});

test('all seven move cards describe their links, costs and locked states without leaking PvE tactics into PvP', () => {
  const tactics = { roots: 2, stance: true, seal: true, response: 'aegis' };
  for (const strings of [zh, en]) for (const activeStarter of STARTERS) {
    const props = { activeStarter, tactics, tideStack: 3, burnStack: 2, staticStack: 2, shattered: true };
    const html = renderMenu(props, strings);
    assert.doesNotMatch(html, /undefined|NaN|battle\.tactics\.|\{\w+\}/);
    assert.match(html, /move-link/);
    assert.match(html, /⚡−3/);
    const locked = renderMenu({ ...props, chargeDisplay: 0, moveRuntime: activeStarter.moves.map((m, i) =>
      ({ m, i, lv: 1, hitLevel: 1, pw: m.basePower, eff: 1, locked: m.risky })) }, strings);
    assert.match(locked, /🔒 0\/3/);
    assert.match(locked, /⚡\+2/);
    const pvp = renderMenu({ ...props, battleMode: 'pvp' }, strings);
    assert.doesNotMatch(pvp, /move-link|move-tactic|battle-tactic-state|⚡\+2/);
  }
});

test('PvP hides PvE tactics and other starters keep their mastery descriptions', () => {
  const pvp = renderMenu({ battleMode: 'pvp', burnStack: 3, enemyExposed: true });
  assert.doesNotMatch(pvp, /燃燒 3\/5|引爆威力|battle-tactic-state/);
  const wolf = renderMenu({ activeStarter: STARTERS.find(s => s.id === 'wolf') });
  assert.match(wolf, /move-mastery/);
  assert.doesNotMatch(wolf, /引爆威力/);
});

test('water previews distinguish fast build, burst and full-tide control in both locales', () => {
  const activeStarter = STARTERS.find(s => s.id === 'water');
  const full = renderMenu({ activeStarter, tideStack: 3 });
  assert.match(full, /潮汐 3\/3/);
  assert.match(full, /潮汐 \+2 · 直接傷害 85%/);
  assert.match(full, /耗 3 潮汐 · 威力 \+24 · 破兩層盾/);
  assert.match(full, /耗 3 潮汐 · 威力 \+15 · 必定冰凍/);
  const empty = renderMenu({ activeStarter }, en);
  assert.match(empty, /Tide 0\/3/);
  assert.match(empty, /Full tide: guaranteed freeze/);
  assert.doesNotMatch(empty + full, /undefined|NaN/);
});

test('electric previews predict auto-discharge versus spending and stay hidden in PvP', () => {
  const activeStarter = STARTERS.find(s => s.id === 'electric');
  const full = renderMenu({ activeStarter, staticStack: 2 });
  assert.match(full, /電荷 2\/3/);
  assert.match(full, /精準釋電威力 \+10/);
  assert.match(full, /獄鏈威力 \+24 · 破兩層盾/);
  assert.match(full, /放電威力 \+12/);
  assert.match(renderMenu({ activeStarter, staticStack: 2 }, en), /Pulse power \+10/);
  for (const id of ['water', 'electric']) {
    const html = renderMenu({ activeStarter: STARTERS.find(s => s.id === id), battleMode: 'pvp', tideStack: 3, staticStack: 2 });
    assert.doesNotMatch(html, /battle-tactic-state|class="move-tactic"/);
  }
});

test('nature previews share mastery healing, frost readiness and PvP exclusions in both locales', () => {
  for (const strings of [zh, en]) {
    const starter = STARTERS.find(s => s.id === 'grass');
    const grass = renderMenu({ activeStarter: starter, enemyExposed: true,
      moveRuntime: starter.moves.map((m, i) => ({ m, i, lv: 3, pw: m.basePower, eff: 1, moveProgressPct: 0 })) }, strings);
    for (const heal of [12, 6, 18, 24]) assert.ok(grass.includes(`${heal} HP`));
    assert.match(grass, /85%/);
    assert.match(grass, /data-ready="true"/);
    const tiger = STARTERS.find(s => s.id === 'tiger');
    const frosted = renderMenu({ activeStarter: tiger, shattered: true }, strings);
    assert.equal((frosted.match(/data-ready="true"/g) || []).length, 3);
    assert.match(frosted, /\+50%/);
    assert.doesNotMatch(grass + frosted, /undefined|NaN/);
    const empty = renderMenu({ activeStarter: tiger }, strings);
    assert.doesNotMatch(empty, /data-ready="true"/);
    for (const activeStarter of [starter, tiger]) {
      const pvp = renderMenu({ activeStarter, battleMode: 'pvp', shattered: true, enemyExposed: true }, strings);
      assert.doesNotMatch(pvp, /battle-tactic-state|class="move-tactic"/);
    }
  }
});

test('ordinary skill telegraphs and counter buttons use the actual prepared action in both languages', () => {
  const context = { enemy: { id: 'ghost', mType: 'dark' }, state: { turn: 1, disrupted: false } };
  const chinese = renderMenu({ enemySkillContext: context });
  const english = renderMenu({ enemySkillContext: context }, en);
  assert.match(chinese, /下一招：幽魂汲取/);
  assert.match(chinese, /傷害 ×0.85/);
  assert.match(english, /Next: Soul Siphon/);
  assert.equal((chinese.match(/可打亂技能/g) || []).length, 1);
  assert.doesNotMatch(chinese + english, /undefined|NaN|\{power\}/);
  const disrupted = renderMenu({ enemySkillContext: { ...context, state: { turn: 1, disrupted: true } } });
  assert.match(disrupted, /已打亂：技能減傷 35%/);
  assert.doesNotMatch(disrupted, /可打亂技能/);
  assert.doesNotMatch(renderMenu({ enemySkillContext: context, battleMode: 'pvp' }), /battle-enemy-skill-intent|可打亂技能/);
});
