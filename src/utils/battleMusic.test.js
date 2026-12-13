import assert from 'node:assert/strict';
import test from 'node:test';
import { getScreenMusic, getEncounterMusic } from './battleMusic.ts';
import { getGuardianBackground } from '../data/guardianEncounters.ts';

test('matrix citadel uses its uploaded theme in battle without replacing other arenas or bosses', () => {
  const knight = { id: 'algebra_knight', mType: 'light', sceneMType: 'light' };
  assert.match(getGuardianBackground(knight.id), /matrix-citadel-v1\.webp$/);
  for (const battleMode of ['single', 'coop', 'double', 'pvp']) {
    assert.equal(getScreenMusic({ screen: 'battle', battleMode, enemy: knight }), 'matrix_citadel');
  }
  assert.equal(getEncounterMusic(knight, { id: 'boss_sword_god' }), 'boss_sword_god');
  assert.equal(getEncounterMusic({ id: 'slime', mType: 'water' }, knight), 'coast');
  assert.equal(getEncounterMusic({ id: 'limit_knight', mType: 'light' }), 'limit_sanctum');
  assert.equal(getEncounterMusic({ id: 'nullity_demon', mType: 'dark' }), 'nullspace_court');
});

test('divergence furnace uses its uploaded theme without changing ordinary fire arenas', () => {
  const demon = { id: 'divergence_demon', mType: 'fire', sceneMType: 'fire' };
  assert.match(getGuardianBackground(demon.id), /divergence-furnace-v1\.webp$/);
  for (const battleMode of ['single', 'coop', 'double', 'pvp']) {
    assert.equal(getScreenMusic({ screen: 'battle', battleMode, enemy: demon }), 'divergence_furnace');
  }
  assert.equal(getEncounterMusic(demon, { id: 'boss_crazy_dragon' }), 'boss_crazy_dragon');
  assert.equal(getEncounterMusic({ id: 'slime', mType: 'fire' }, demon), 'volcano');
  assert.equal(getEncounterMusic({ id: 'algebra_knight', mType: 'light' }), 'matrix_citadel');
});

test('limit sanctum uses its uploaded theme without replacing other light arenas or boss music', () => {
  const knight = { id: 'limit_knight', mType: 'light', sceneMType: 'light' };
  assert.match(getGuardianBackground(knight.id), /limit-sanctum-v1\.webp$/);
  for (const battleMode of ['single', 'coop', 'double', 'pvp']) {
    assert.equal(getScreenMusic({ screen: 'battle', battleMode, enemy: knight }), 'limit_sanctum');
  }
  assert.equal(getEncounterMusic(knight, { id: 'boss_sword_god' }), 'boss_sword_god');
  assert.equal(getEncounterMusic({ id: 'slime', mType: 'light' }, knight), 'battle');
  assert.equal(getEncounterMusic({ id: 'algebra_knight', mType: 'light' }), 'matrix_citadel');
  assert.equal(getEncounterMusic({ id: 'divergence_demon', mType: 'fire' }), 'divergence_furnace');
});

test('mobius cloister uses its uploaded theme without replacing graveyard or boss music', () => {
  const demon = { id: 'manifold_demon', mType: 'dark', sceneMType: 'dark' };
  assert.match(getGuardianBackground(demon.id), /mobius-cloister-v1\.webp$/);
  for (const battleMode of ['single', 'coop', 'double', 'pvp']) {
    assert.equal(getScreenMusic({ screen: 'battle', battleMode, enemy: demon }), 'mobius_cloister');
  }
  assert.equal(getEncounterMusic(demon, { id: 'boss' }), 'boss_dark_king');
  assert.equal(getEncounterMusic({ id: 'ghost', mType: 'ghost' }, demon), 'graveyard');
  assert.equal(getEncounterMusic({ id: 'nullity_demon', mType: 'dark' }), 'nullspace_court');
  assert.equal(getEncounterMusic({ id: 'topology_knight', mType: 'steel' }), 'orbital_court');
});

test('moonfall vale uses its uploaded theme without replacing coast or boss music', () => {
  const butterfly = { id: 'blue_butterfly', mType: 'water', sceneMType: 'water' };
  assert.match(getGuardianBackground(butterfly.id), /moonfall-vale-v1\.webp$/);
  for (const battleMode of ['single', 'coop', 'double', 'pvp']) {
    assert.equal(getScreenMusic({ screen: 'battle', battleMode, enemy: butterfly }), 'moonfall_vale');
  }
  assert.equal(getEncounterMusic(butterfly, { id: 'boss_hydra' }), 'boss_hydra');
  assert.equal(getEncounterMusic({ id: 'slime', mType: 'water' }, butterfly), 'coast');
  assert.equal(getEncounterMusic({ id: 'algebra_knight', mType: 'light' }), 'matrix_citadel');
  assert.equal(getEncounterMusic({ id: 'manifold_demon', mType: 'dark' }), 'mobius_cloister');
});

test('nullspace court uses The Sovereign Pit without replacing steel arenas or boss music', () => {
  const demon = { id: 'nullity_demon', mType: 'dark', sceneMType: 'dark' };
  assert.match(getGuardianBackground(demon.id), /nullspace-court-v1\.webp$/);
  for (const battleMode of ['single', 'coop', 'double', 'pvp']) {
    assert.equal(getScreenMusic({ screen: 'battle', battleMode, enemy: demon }), 'nullspace_court');
  }
  assert.equal(getEncounterMusic(demon, { id: 'boss' }), 'boss_dark_king');
  assert.equal(getEncounterMusic({ id: 'slime', mType: 'steel' }, demon), 'ironclad');
  assert.equal(getEncounterMusic({ id: 'topology_knight', mType: 'steel' }), 'orbital_court');
  assert.equal(getEncounterMusic({ id: 'manifold_demon', mType: 'dark' }), 'mobius_cloister');
});

test('orbital court uses its uploaded theme without replacing ordinary steel arenas or boss music', () => {
  const knight = { id: 'topology_knight', mType: 'steel', sceneMType: 'steel' };
  assert.match(getGuardianBackground(knight.id), /orbital-court-v1\.webp$/);
  for (const battleMode of ['single', 'coop', 'double', 'pvp']) {
    assert.equal(getScreenMusic({ screen: 'battle', battleMode, enemy: knight }), 'orbital_court');
  }
  assert.equal(getEncounterMusic(knight, { id: 'boss_sword_god' }), 'boss_sword_god');
  assert.equal(getEncounterMusic({ id: 'slime', mType: 'steel' }, knight), 'ironclad');
  assert.equal(getEncounterMusic({ id: 'algebra_knight', mType: 'light' }), 'matrix_citadel');
  assert.equal(getEncounterMusic({ id: 'limit_knight', mType: 'light' }), 'limit_sanctum');
});

test('scene music changes with the encounter, not the rendering quality setting', () => {
  for (const [scene, track] of Object.entries({ fire: 'volcano', water: 'coast', electric: 'thunder',
    steel: 'ironclad', ghost: 'graveyard', rock: 'canyon', grass: 'battle' })) {
    for (const lowPerfMode of [true, false]) {
      assert.equal(getScreenMusic({ screen: 'battle', battleMode: 'single', lowPerfMode,
        enemy: { id: 'slime', mType: 'dark', sceneMType: scene } }), track);
    }
  }
});

test('each boss keeps its theme in either encounter slot, including sword god in heaven', () => {
  for (const id of ['boss', 'boss_hydra', 'boss_crazy_dragon', 'boss_sword_god']) {
    const boss = { id, sceneMType: 'heaven', mType: 'light' };
    const track = id === 'boss' ? 'boss_dark_king' : id;
    assert.equal(getEncounterMusic(boss), track);
    assert.equal(getEncounterMusic({ id: 'slime', sceneMType: 'water' }, boss), track);
  }
  assert.equal(getEncounterMusic({ id: 'boss_hydra' }, { id: 'boss_sword_god' }), 'boss_hydra');
});

test('PvP theme stays on P1 boss priority across turn changes; screens without music stop it', () => {
  for (const turn of ['p1', 'p2']) assert.equal(getScreenMusic({ screen: 'battle', battleMode: 'pvp', turn,
    starter: { id: 'boss_sword_god' }, pvpStarter2: { id: 'boss_hydra' } }), 'boss_sword_god');
  assert.equal(getScreenMusic({ screen: 'title', battleMode: 'single' }), 'menu');
  assert.equal(getScreenMusic({ screen: 'gameover', battleMode: 'single' }), null);
});
