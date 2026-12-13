import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { GUARDIAN_ENCOUNTERS } from './guardianEncounters.ts';
import { MONSTER_CONFIGS, BOSS_IDS } from './monsterConfigs.ts';
import { ENC_ENTRIES, getEncyclopediaRank } from './encyclopedia.ts';
import { MONSTERS } from './monsters.ts';
import { localizeEnemy } from '../utils/contentLocalization.ts';
import { getSpriteAnimationAsset } from './spriteAnimationAssets.ts';
import { getEnemySkill, canDisruptEnemySkill, resolveEnemySkillImpact } from './enemySkills.ts';
import { WORLD_SIDE_ROUTES } from './worldSideRoutes.ts';
import { EXPEDITIONS } from './worldMap.ts';
import { MONSTERS_BY_MTYPE } from '../utils/rosterBuilder.ts';
import { buildExpeditionPlan, buildExpeditionLanes, addUnlockedSideRoutes } from '../utils/expeditionPlanner.ts';
import { createExpeditionRun, isSerialExpeditionRun, unlockExpeditionSideRoutes } from '../utils/expeditionRun.ts';
import { getRoutePreloadPlan, getBattleBackground } from '../utils/scenePreload.ts';
import { getEncounterMusic } from '../utils/battleMusic.ts';
import { getEnemyFrameRequest } from '../utils/battleLayout.ts';
import { getChoreographyCast } from '../components/effects/skillChoreography.ts';

const ids = ['divergence_demon', 'manifold_demon', 'nullity_demon'];
const names = {
  divergence_demon: ['發散惡魔', 'Divergence Demon'],
  manifold_demon: ['折界惡魔', 'Foldspace Demon'],
  nullity_demon: ['零核惡魔', 'Nullspace Demon'],
};
const allSecrets = WORLD_SIDE_ROUTES.map(r => r.secret);
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url));

test('three mathematical demons have unique counterparts, real eight-pose art and local battle assets', () => {
  const manifest = JSON.parse(read('scripts/demon-art-sources.json'));
  const registration = JSON.parse(read('public/sprites/visual-pilot/registration-demons-v1.json'));
  assert.deepEqual(manifest.sources.map(s => s.key), ids);
  assert.equal(manifest.generator, 'Built-in image_gen');
  assert.equal(manifest.backgrounds.length, 3);
  assert.deepEqual(ids.map(id => GUARDIAN_ENCOUNTERS[id].counterpart), ['limit_knight', 'topology_knight', 'algebra_knight']);
  assert.equal(new Set(ids.map(id => MONSTER_CONFIGS.find(m => m.id === id).trait)).size, 3);
  for (const id of ids) {
    const config = MONSTER_CONFIGS.find(m => m.id === id);
    assert.equal(config.name, names[id][0]);
    assert.equal(config.nameEn, names[id][1]);
    assert.equal(MONSTERS.find(m => m.id === id).name, names[id][0]);
    assert.equal(ENC_ENTRIES.find(m => m.key === id).name, names[id][0]);
    assert.equal(localizeEnemy(config, 'en-US').name, names[id][1]);
    const art = getSpriteAnimationAsset(config.spriteKey);
    const source = manifest.sources.find(s => s.key === id);
    const record = registration.assets[source.output];
    assert.equal(config.encounterOnly, true);
    assert.equal(getEncyclopediaRank({ key: id }), 'miniboss');
    assert.equal(BOSS_IDS.has(id), false);
    assert.ok([...MONSTERS_BY_MTYPE.values()].every(pool => !pool.includes(id)), 'no early random miniboss');
    assert.equal(art.profile.flip, true);
    assert.equal(record.quality, 92);
    assert.equal(new Set(record.frames.map(f => f.rgbaSha256)).size, 8);
    assert.deepEqual(record.frames.map(f => f.sourceFootX), source.anchors);
    assert.equal(createHash('sha256').update(read(`docs/art/demons-v1/${source.source}`)).digest('hex'), record.sourceSha256);
    for (const url of [art.src, art.portrait, getBattleBackground(config)]) {
      assert.ok(existsSync(new URL(`../../public${url}`, import.meta.url)), url);
    }
    assert.equal(getEnemyFrameRequest(id, 120), getEnemyFrameRequest('limit_knight', 120));
  }
});

test('demon skills unlock progressively, carry named cast motion and remain interruptible', () => {
  for (const id of ids) for (const [level, count] of [[1, 1], [4, 2], [7, 3], [13, 3]]) {
    const enemy = { id, lvl: level };
    const skills = Array.from({ length: 6 }, (_, turn) => getEnemySkill(enemy, turn));
    assert.equal(new Set(skills.map(s => s.skillId)).size, count);
    for (const [turn, skill] of skills.entries()) {
      assert.ok(getChoreographyCast(skill.skillId));
      assert.ok(canDisruptEnemySkill(enemy, { turn, disrupted: false }, 0, 1, 'single'));
      assert.ok(canDisruptEnemySkill(enemy, { turn, disrupted: false }, 2, 2, 'single'));
      assert.ok(!canDisruptEnemySkill(enemy, { turn, disrupted: true }, 0, 1, 'single'));
      assert.ok(resolveEnemySkillImpact(skill, true, 20, 100, 50, 100).damage < resolveEnemySkillImpact(skill, false, 20, 100, 50, 100).damage);
    }
  }
});

test('late expedition trials are reachable without rerolling ordinary routes or replacing saved branches', () => {
  for (const expedition of EXPEDITIONS) {
    const locked = buildExpeditionPlan(expedition, () => 0);
    const plan = buildExpeditionPlan(expedition, () => 0, [], allSecrets);
    const lanes = buildExpeditionLanes(plan, expedition, () => 0);
    const run = createExpeditionRun(plan, lanes);
    assert.ok(isSerialExpeditionRun(run));
    assert.equal(addUnlockedSideRoutes(plan, allSecrets), plan);
    plan.floors.forEach((floor, index) => assert.deepEqual(floor.options.slice(0, 2), locked.floors[index].options));
    const demons = plan.floors.flatMap(f => f.options.filter(o => o.sideRouteId?.match(/divergence|manifold|nullity/)));
    assert.equal(demons.length, ['crazy_dragon', 'dark_king'].includes(expedition.id) ? 3 : 0);
    for (const route of WORLD_SIDE_ROUTES.filter(r => ids.includes(r.monsterId))) {
      if (!route.expeditions.includes(expedition.id)) continue;
      const floor = route.floors[0];
      const enemy = lanes[2][floor];
      assert.equal(enemy.id, route.monsterId);
      assert.equal(plan.floors[floor].options[2].sideRouteId, route.id);
      const preload = getRoutePreloadPlan({ ...run, atMap: true, path: Array(floor).fill(0) }, null, 0, 2, false, true);
      assert.equal(preload.images[0], getBattleBackground(enemy));
      assert.ok(preload.sprites.includes(getSpriteAnimationAsset(enemy.activeSpriteKey).src));
    }
    const originalSecrets = ['coral_lagoon', 'storm_eye', 'sky_islet', 'mist_temple'];
    const priorPlan = buildExpeditionPlan(expedition, () => 0, [], originalSecrets);
    const prior = createExpeditionRun(priorPlan, buildExpeditionLanes(priorPlan, expedition, () => 0));
    const restored = unlockExpeditionSideRoutes(prior, allSecrets, [], () => 0);
    for (const floor of priorPlan.floors) if (floor.options[2]) {
      assert.equal(restored.plan.floors[floor.floor], floor);
      assert.equal(restored.lanes[2][floor.floor], prior.lanes[2][floor.floor]);
    }
  }
});

test('demon battle music is explicit while actual bosses keep priority', () => {
  assert.deepEqual(ids.map(id => getEncounterMusic({ id })), ['divergence_furnace', 'mobius_cloister', 'nullspace_court']);
  assert.equal(getEncounterMusic({ id: 'nullity_demon' }, { id: 'boss' }), 'boss_dark_king');
});
