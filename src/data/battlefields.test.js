import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLEFIELDS, getBattlefieldState, battlefieldResponse, battlefieldSafeMove } from './battlefields.ts';
import { resolveBattlefieldStrike } from '../hooks/battle/turnResolver.ts';
import zh from '../i18n/locales/zh-TW.ts';
import en from '../i18n/locales/en-US.ts';

const bosses = ['boss', 'boss_hydra', 'boss_crazy_dragon', 'boss_sword_god'];
const guardians = ['limit_knight', 'topology_knight', 'algebra_knight', 'divergence_demon', 'manifold_demon', 'nullity_demon'];
test('four bosses and exactly six guardians have localized, counterable fields', () => {
  assert.deepEqual(Object.keys(BATTLEFIELDS), [...bosses, ...guardians]);
  for (const [id, field] of Object.entries(BATTLEFIELDS)) {
    assert.ok(field.counters.length >= 2);
    for (const strings of [zh, en]) {
      assert.ok(strings[`battle.field.${id}`]);
      for (const type of field.counters) assert.ok(strings[`type.${type}`]);
      for (const response of ['power', 'heal', 'dampened', 'shelter']) {
        assert.ok(strings[`battle.field.move.${response}`]);
        assert.ok(strings[`battle.field.feedback.${response}`]);
      }
    }
  }
});
test('fields use the owning enemy counter, never rendering time or the other counter', () => {
  for (const id of [...bosses, ...guardians]) {
    for (const mode of ['single', 'coop', 'double']) {
      for (let turn = 0; turn < 10; turn++) {
        const field = getBattlefieldState(id, mode, bosses.includes(id) ? turn : 99, bosses.includes(id) ? 99 : turn);
        assert.equal(field.active, turn > 0 && turn % 3 === 0, `${id}, ${mode}, ${turn}`);
        assert.equal(field.turnsUntil, 3 - turn % 3);
      }
    }
  }
});
test('ordinary encounters, PvP and prototype names have no field', () => {
  for (const id of ['slime', 'blue_butterfly', 'constructor', '__proto__', undefined, '']) assert.equal(getBattlefieldState(id), null);
  for (const id of Object.keys(BATTLEFIELDS)) assert.equal(getBattlefieldState(id, 'pvp', 3, 3), null);
  for (const n of [-3, NaN, Infinity]) assert.equal(getBattlefieldState('boss', 'single', n).active, false);
  assert.equal(getBattlefieldState('boss', 'single', 3, 0, NaN).phase, 1);
});
test('phase changes do not increase damage, every field has a universal safe move', () => {
  for (const id of Object.keys(BATTLEFIELDS)) {
    const field = getBattlefieldState(id, 'single', 3, 3, 3);
    assert.equal(battlefieldResponse(field, 'neutral', 0), 'shelter');
    assert.equal(battlefieldResponse(field, field.counters[0], 0), field.reward);
    assert.equal(battlefieldResponse(field, 'neutral', 2), 'dampened');
    assert.equal(battlefieldResponse(field, 'neutral', 1, battlefieldSafeMove(0)), 'shelter');
    assert.equal(battlefieldSafeMove(2), 0);
    assert.equal(battlefieldResponse({ ...field, active: false }, field.counters[0], 2), 'calm');
  }
});
test('field damage is bounded to three points, cannot erase a hit, or heal on zero damage', () => {
  const field = getBattlefieldState('algebra_knight', 'single', 0, 3);
  for (const damage of [1, 2, 8, 16, 50, 10000]) {
    const buff = resolveBattlefieldStrike(field, damage, 'light', 2);
    const nerf = resolveBattlefieldStrike(field, damage, 'fire', 2);
    const shelter = resolveBattlefieldStrike(field, damage, 'fire', 0);
    assert.ok(buff.delta >= 0 && buff.delta <= 3);
    assert.ok(nerf.delta >= -3 && nerf.delta <= 0);
    assert.ok(nerf.damage >= 1);
    assert.equal(shelter.damage, damage);
  }
  const heal = getBattlefieldState('limit_knight', 'single', 0, 3);
  assert.deepEqual(resolveBattlefieldStrike(heal, 30, 'light', 1), { damage: 30, delta: 0, heal: 2, response: 'heal' });
  for (const damage of [0, -1, NaN]) assert.equal(resolveBattlefieldStrike(heal, damage, 'light', 1).heal, 0);
  assert.equal(resolveBattlefieldStrike(null, 30, 'light', 1).damage, 30);
});

test('either element of a dual-type move can counter the field, but the benefit never doubles', () => {
  const fire = getBattlefieldState('boss', 'single', 3);
  assert.equal(resolveBattlefieldStrike(fire, 100, 'dark', 3, 0, 'fire').delta, 3);
  assert.equal(resolveBattlefieldStrike(fire, 100, 'light', 3, 0, 'fire').delta, 3);
  const heal = getBattlefieldState('limit_knight', 'single', 0, 3);
  assert.equal(resolveBattlefieldStrike(heal, 100, 'dark', 3, 0, 'grass').heal, 2);
  assert.equal(resolveBattlefieldStrike(heal, 100, 'light', 3, 0, 'grass').heal, 2);
});
