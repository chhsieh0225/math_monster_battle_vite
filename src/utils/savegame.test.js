import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { buildSaveSnapshot, writeSave, loadSave, hasSave, clearSave, listSaveSlots, saveSlot } from './savegame.ts';
import { buildRoster } from './rosterBuilder.ts';
import { STARTERS } from '../data/starters.ts';
import { MONSTERS, SLIME_VARIANTS, EVOLVED_SLIME_VARIANTS } from '../data/monsters.ts';
import { ENEMY_PERSONALITIES, applyEnemyPersonality } from '../data/enemyPersonalities.ts';
import { createInitialBattleState } from '../hooks/battle/battleReducer.ts';

let previousStorage;
beforeEach(() => {
  previousStorage = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
});
afterEach(() => {
  if (previousStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = previousStorage;
});

function snapshot(enemies = buildRoster(() => 0, 'double'), overrides = {}) {
  return buildSaveSnapshot({
    battleMode: 'double', timedMode: false, nextRound: 0,
    starter: STARTERS[0], allySub: STARTERS[1], coopActiveSlot: 'sub',
    battle: createInitialBattleState(), enemies, ...overrides,
  });
}

test('only a run owning the latest checkpoint may clear that mode', () => {
  const normal = snapshot(undefined, { battleMode: 'single', allySub: null });
  const timed = snapshot(undefined, { battleMode: 'single', timedMode: true, allySub: null });
  const coop = snapshot(undefined, { battleMode: 'coop' });
  [normal, timed, coop].forEach((save, i) => assert.ok(writeSave({ ...save, ts: i + 1 })));
  assert.deepEqual(listSaveSlots(), ['coop', 'timed', 'normal']);
  assert.equal(saveSlot('pvp', true), null);
  assert.equal(saveSlot('single', true, true), null);
  assert.equal(saveSlot('single', false, true), null);
  assert.equal(clearSave(null), false);
  const old = loadSave('normal').checkpoint;
  const replacement = snapshot(undefined, { battleMode: 'single', allySub: null });
  assert.ok(writeSave({ ...replacement, ts: 1 }));
  assert.equal(clearSave(old), false);
  assert.ok(clearSave(loadSave('coop').checkpoint));
  assert.deepEqual(listSaveSlots(), ['timed', 'normal']);
  assert.equal(loadSave('normal').checkpoint.id, replacement.saveId);
  assert.equal(loadSave('timed').checkpoint.id, timed.saveId);
});

test('legacy progress survives unrelated writes, a failed migration and an unrelated exit', () => {
  const legacy = snapshot(undefined, { battleMode: 'single', allySub: null });
  delete legacy.saveId;
  localStorage.setItem('mathMonsterBattle_save', JSON.stringify(legacy));
  assert.ok(writeSave(snapshot()));
  assert.ok(clearSave(loadSave('coop').checkpoint));
  const checkpoint = loadSave('normal').checkpoint;
  assert.equal(writeSave({ ...legacy, starterId: 'unknown' }), false);
  assert.deepEqual(loadSave('normal').checkpoint, checkpoint);
  const set = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('quota'); };
  assert.equal(writeSave(legacy), false);
  assert.deepEqual(loadSave('normal').checkpoint, checkpoint);
  localStorage.setItem = set;
  assert.ok(writeSave(snapshot(undefined, { battleMode: 'single', allySub: null })));
  assert.equal(localStorage.getItem('mathMonsterBattle_save'), null);
  assert.equal(clearSave(checkpoint), false);
  assert.ok(clearSave(loadSave('normal').checkpoint));
  assert.equal(hasSave(), false);
});

test('between-battle saves exclude tide, electric charge and shared tactical openings', () => {
  const save = snapshot(undefined, { battle: { ...createInitialBattleState(), tideStack: 3,
    staticStack: 2, enemyExposed: true, shadowShieldCD: 0 } });
  for (const field of ['tideStack', 'staticStack', 'enemyExposed', 'shadowShieldCD', 'tactics']) {
    assert.equal(Object.hasOwn(save.battle, field), false);
  }
});

function roundTrip(enemies, overrides) {
  const save = snapshot(enemies, overrides);
  assert.equal(writeSave(save), true);
  assert.equal(hasSave(), true);
  const loaded = loadSave(saveSlot(save.battleMode, save.timedMode));
  assert.ok(loaded);
  return loaded;
}

test('save round-trip preserves generated single and double rosters', () => {
  for (const mode of ['single', 'double']) {
    for (const pick of [() => 0, (n) => n - 1, (n) => Math.floor(n / 2)]) {
      const enemies = buildRoster(pick, mode);
      const loaded = roundTrip(enemies, { battleMode: mode });
      enemies.forEach((enemy, i) => {
        const restored = loaded.enemies[i];
        assert.equal(restored.svgFn(), enemy.svgFn(), enemy.id);
        assert.ok(restored.svgFn().length > 0, enemy.id);
        assert.deepEqual(restored.personality, enemy.personality, enemy.id);
        for (const key of ['hp', 'maxHp', 'atk', 'activeSpriteKey']) {
          assert.equal(restored[key], enemy[key], `${enemy.id}.${key}`);
        }
      });
    }
  }
});

test('saved demon names refresh without changing encounter stats or identity', () => {
  for (const [id, oldName, name] of [
    ['divergence_demon', '發散魔翼侯', '發散惡魔'],
    ['manifold_demon', '折界魔翼侯', '折界惡魔'],
    ['nullity_demon', '零核魔翼侯', '零核惡魔'],
  ]) {
    const saved = { ...MONSTERS.find(monster => monster.id === id), name: oldName,
      lvl: 13, hp: 47, maxHp: 131, atk: 29 };
    const restored = roundTrip([saved]).enemies[0];
    assert.equal(restored.id, id);
    assert.equal(restored.name, name);
    assert.deepEqual([restored.hp, restored.maxHp, restored.atk, restored.lvl], [47, 131, 29, 13]);
    assert.equal(restored.svgFn, saved.svgFn);
    assert.equal(saved.name, oldName);
  }
});

test('save loader supports every monster and slime variant without active sprite keys', () => {
  for (const monster of [...MONSTERS, ...SLIME_VARIANTS, ...EVOLVED_SLIME_VARIANTS]) {
    for (const evolved of monster.evolvedSvgFn ? [false, true] : [false]) {
      const svgFn = evolved ? monster.evolvedSvgFn : monster.svgFn;
      const enemy = { ...monster, lvl: 1, hp: 100, maxHp: 100, atk: 10, isEvolved: evolved, svgFn };
      const loaded = roundTrip([enemy]);
      assert.equal(loaded.enemies[0].svgFn(), svgFn(), `${monster.id} evolved=${evolved}`);
    }
  }
});

test('personality modifiers are restored with clamping but without scaling HP or ATK twice', () => {
  for (const personality of ENEMY_PERSONALITIES) {
    const enemy = applyEnemyPersonality({ ...MONSTERS[0], lvl: 1, hp: 73, maxHp: 150, atk: 33 }, personality);
    const restored = roundTrip([enemy]).enemies[0];
    assert.deepEqual(restored.personality, enemy.personality, personality.id);
    assert.deepEqual([restored.hp, restored.maxHp, restored.atk], [enemy.hp, enemy.maxHp, enemy.atk]);
  }
});

test('save round-trip preserves wild starter stages and complete move definitions', () => {
  for (const starter of STARTERS) {
    for (let stageIdx = 0; stageIdx < starter.stages.length; stageIdx += 1) {
      const enemy = {
        ...MONSTERS[0], id: `wild_starter_${starter.id}`, lvl: 1, maxHp: 100,
        selectedStageIdx: stageIdx, svgFn: starter.stages[stageIdx].svgFn,
      };
      const loaded = roundTrip([enemy], { starter: { ...starter, selectedStageIdx: stageIdx } });
      assert.equal(loaded.enemies[0].svgFn(), enemy.svgFn());
      assert.equal(loaded.starter.selectedStageIdx, stageIdx);
      starter.moves.forEach((move, i) => {
        for (const [key, value] of Object.entries(move)) assert.deepEqual(loaded.starter.moves[i][key], value, key);
      });
    }
  }
});

test('invalid saves are not advertised as resumable and do not crash or get erased', () => {
  const valid = snapshot();
  for (const invalid of [
    { version: 1 },
    { ...valid, version: 999 },
    { ...valid, enemies: null },
    { ...valid, enemies: [null] },
    { ...valid, battle: null },
    { ...valid, battleMode: ['double'] },
    { ...valid, battle: { ...valid.battle, mLvls: [] } },
    { ...valid, battle: { ...valid.battle, mHits: [0] } },
    { ...valid, enemies: [{ ...valid.enemies[0], atk: 'broken' }] },
    { ...valid, enemies: [{ ...valid.enemies[0], personalityId: 'missing' }] },
    { ...valid, nextRound: 999 },
    { ...valid, enemies: [{ ...valid.enemies[0], id: 'missing', activeSpriteKey: 'missing' }] },
  ]) {
    localStorage.setItem('mathMonsterBattle_save', JSON.stringify(invalid));
    const raw = localStorage.getItem('mathMonsterBattle_save');
    assert.equal(hasSave(), false);
    assert.equal(loadSave(), null);
    assert.equal(localStorage.getItem('mathMonsterBattle_save'), raw);
  }
  assert.equal(clearSave(null), false);
  assert.equal(hasSave(), false);
  assert.equal(loadSave(), null);
});
