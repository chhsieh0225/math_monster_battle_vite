import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as sprites from './sprites.ts';
import { PROFILES } from './spriteProfiles.ts';
import { fitSpriteAtlas, getSpriteAtlasEnvelope, getSpriteAnimationAsset, getSpritePosePosition, getSpriteMouthAnchor, SPRITE_ANIMATION_ASSETS } from './spriteAnimationAssets.ts';

const registration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-v2.json', import.meta.url), 'utf8'));
const wolfRegistration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-wolf-v1.json', import.meta.url), 'utf8'));
const fireRegistration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-fire-v1.json', import.meta.url), 'utf8'));
const rosterRegistration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-roster-v1.json', import.meta.url), 'utf8'));
const refinedRegistration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-refined-v2.json', import.meta.url), 'utf8'));
const unifiedRegistration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-unified-v2.json', import.meta.url), 'utf8'));
const guardianRegistration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-guardians-v1.json', import.meta.url), 'utf8'));
const guardianKeys = Object.values(guardianRegistration.assets).map((record) => record.key);
const frontierRegistration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-frontier-v1.json', import.meta.url), 'utf8'));
const frontierKeys = Object.values(frontierRegistration.assets).map((record) => record.key);
const demonRegistration = JSON.parse(readFileSync(new URL('../../public/sprites/visual-pilot/registration-demons-v1.json', import.meta.url), 'utf8'));
const demonKeys = Object.values(demonRegistration.assets).map((record) => record.key);
const records = { ...registration.assets, ...wolfRegistration.assets, ...fireRegistration.assets, ...rosterRegistration.assets, ...refinedRegistration.assets, ...unifiedRegistration.assets, ...guardianRegistration.assets, ...frontierRegistration.assets, ...demonRegistration.assets };

test('all 65 forms have explicit factory identities and complete eight-pose art', () => {
  assert.equal(Object.keys(sprites.SPRITE_IMGS).length, 65);
  assert.equal(Object.keys(PROFILES).length, 65);
  for (const [key, profile] of Object.entries(PROFILES)) {
    assert.equal(sprites.getSpriteProfileKey(sprites[key]), key);
    assert.ok(profile.imgKey in sprites.SPRITE_IMGS);
    assert.ok(getSpriteAnimationAsset(key), `${key} must not silently fall back to original art`);
  }
  assert.deepEqual(Object.keys(SPRITE_ANIMATION_ASSETS).sort(), Object.keys(sprites.SPRITE_IMGS).sort());
  assert.equal(new Set(Object.values(SPRITE_ANIMATION_ASSETS).map((art) => art.file)).size, 65);
  assert.equal(Object.keys(records).length, 116, 'previous drawings retained for comparison and rollback');
  assert.equal(getSpriteAnimationAsset('missing'), null);
  assert.equal(getSpriteAnimationAsset(), null);
  assert.equal(sprites.getSpriteProfileKey(() => ''), undefined);
});

test('refined art is versioned, registered and has reviewed idle expressions', () => {
  const sources = JSON.parse(readFileSync(new URL('../../scripts/refined-art-sources.json', import.meta.url), 'utf8')).sources;
  assert.deepEqual(sources.map((source) => source.key).sort(), ['ghost', 'player_fire0']);
  for (const source of sources) {
    const art = SPRITE_ANIMATION_ASSETS[source.key];
    const record = records[source.output];
    assert.equal(art.file, record.file);
    assert.equal(art.idleExpression, true);
    assert.equal(new Set(record.frames.map((frame) => frame.rgbaSha256)).size, 8);
    assert.deepEqual(record.frames.map((frame) => frame.sourceFootX), source.anchors);
    assert.equal(record.source, source.source);
    assert.ok(source.prompt.length > 100);
  }
  assert.equal(Object.values(SPRITE_ANIMATION_ASSETS).filter((art) => art.idleExpression).length, 2);
});

test('unified painted art completes the remaining 49 forms with unique sources and reviewed anchors', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../scripts/unified-art-sources.json', import.meta.url), 'utf8'));
  const sources = manifest.sources;
  assert.equal(manifest.generator, 'Built-in image_gen');
  assert.equal(sources.length, 49);
  assert.equal(new Set(sources.map((source) => source.source)).size, 49);
  assert.deepEqual(sources.map((source) => source.key).sort(), Object.keys(SPRITE_ANIMATION_ASSETS)
    .filter((key) => key !== 'ghost' && key !== 'player_fire0' && !guardianKeys.includes(key) && !frontierKeys.includes(key) && !demonKeys.includes(key)).sort());
  assert.equal(Object.keys(unifiedRegistration.assets).length, 49);
  for (const source of sources) {
    const record = unifiedRegistration.assets[source.output];
    assert.equal(SPRITE_ANIMATION_ASSETS[source.key].file, record.file);
    assert.equal(record.key, source.key);
    assert.equal(record.source, source.source);
    assert.equal(new Set(record.frames.map((frame) => frame.rgbaSha256)).size, 8);
    assert.deepEqual(record.frames.map((frame) => frame.sourceFootX), source.anchors);
    assert.ok(source.prompt.includes('HAND-PAINTED ANIME RPG'));
    assert.equal(source.normalizeOpaqueAlpha, true);
    assert.ok(record.quality >= 80);
  }
});

test('dark dragon phase two has independent artwork, not a recolored reference to phase one', () => {
  const first = getSpriteAnimationAsset('darkLordSVG');
  const second = getSpriteAnimationAsset('bossDarkPhase2SVG');
  assert.notEqual(first.src, second.src);
  const recordsByFile = Object.fromEntries(Object.values(records).map((record) => [record.file, record]));
  assert.notEqual(recordsByFile[first.art.file].sourceSha256, recordsByFile[second.art.file].sourceSha256);
  assert.notEqual(recordsByFile[first.art.file].sha256, recordsByFile[second.art.file].sha256);
});

test('both dark king forms emit from the strike-pose mouth and mirror with the physical slot', () => {
  const placement = { cx: 250, cy: 140, width: 220, height: 220 * 100 / 120 };
  for (const key of ['darkLordSVG', 'bossDarkPhase2SVG']) {
    const enemy = getSpriteMouthAnchor(key, placement);
    const player = getSpriteMouthAnchor(key, placement, true);
    assert.ok(enemy.cx < placement.cx - placement.width * .2, 'mouth is toward the opponent, not the wing');
    assert.ok(enemy.cy > placement.cy, 'the mouth lies below the empty upper half of the atlas frame');
    assert.equal(player.cy, enemy.cy);
    assert.ok(Math.abs(player.cx + enemy.cx - placement.cx * 2) < .00001);
    const scaled = getSpriteMouthAnchor(key, { ...placement, width: placement.width / 2, height: placement.height / 2 });
    assert.ok(Math.abs(scaled.cx - placement.cx - (enemy.cx - placement.cx) / 2) < .00001);
  }
  assert.equal(getSpriteMouthAnchor('missing', placement), undefined);
  assert.equal(getSpriteMouthAnchor(undefined, placement), undefined);
});

test('new roster sources and decoded pose registrations cover exactly the shipped batch', () => {
  const sources = JSON.parse(readFileSync(new URL('../../scripts/roster-art-sources.json', import.meta.url), 'utf8')).sources;
  assert.equal(sources.length, 44);
  assert.equal(new Set(sources.map((source) => source.key)).size, sources.length);
  assert.deepEqual(sources.map((source) => source.key).sort(), Object.values(rosterRegistration.assets).map((record) => record.key).sort());
  for (const record of Object.values(rosterRegistration.assets)) {
    assert.equal(new Set(record.frames.map((frame) => frame.rgbaSha256)).size, 8);
    const source = sources.find((item) => item.key === record.key);
    assert.equal(record.source, source.source);
    assert.ok(source.prompt.length > 100);
    assert.deepEqual(record.frames.map((frame) => frame.sourceFootX), source.anchors);
  }
});

test('all registered atlases use fixed union bounds inside the battle envelope in every pose', () => {
  for (const key of Object.keys(PROFILES).filter((key) => getSpriteAnimationAsset(key))) {
    const { art, profile, src } = getSpriteAnimationAsset(key);
    assert.ok(src.endsWith(`/sprites/visual-pilot/${art.file}`));
    const poses = records[art.file.replace('.webp', '')].frames;
    assert.deepEqual(art.bounds, [
      Math.min(...poses.map((p) => p.visibleBounds[0])), Math.min(...poses.map((p) => p.visibleBounds[1])),
      Math.max(...poses.map((p) => p.visibleBounds[2])), Math.max(...poses.map((p) => p.visibleBounds[3])),
    ]);
    const frame = fitSpriteAtlas(profile, art);
    const { width: w, height: h } = getSpriteAtlasEnvelope(profile);
    for (const { visibleBounds: [l, t, r, b] } of poses) {
      assert.ok(frame.x + l * frame.scale >= (120 - w) / 2 - .001);
      assert.ok(frame.x + r * frame.scale <= (120 + w) / 2 + .001);
      assert.ok(frame.y + t * frame.scale >= Math.round((100 - h) / 2) - .001);
      assert.ok(frame.y + b * frame.scale <= Math.round((100 - h) / 2) + h + .001);
    }
  }
  assert.equal(getSpriteAnimationAsset('playerwolf2SVG').profile.flip, undefined);
  assert.equal(getSpriteAnimationAsset('bossCrazyDragonSVG').profile.flip, true);
});

test('Sword God uses a wider battle envelope without changing the original portrait profile', () => {
  const { profile, art } = getSpriteAnimationAsset('bossSwordGodSVG');
  const envelope = getSpriteAtlasEnvelope(profile);
  assert.equal(profile.natW, 409);
  assert.equal(profile.natH, 610);
  assert.ok(envelope.width > 110 && envelope.width < 120);
  assert.equal(envelope.height, 92);
  const frame = fitSpriteAtlas(profile, art);
  assert.ok((art.bounds[2] - art.bounds[0]) * frame.scale > 110);
});

for (const art of Object.values(SPRITE_ANIMATION_ASSETS)) {
  test(`${art.file} has real alpha, a verified footprint and eight registered frames`, () => {
    const record = Object.values(records).find((r) => r.file === art.file);
    const bytes = readFileSync(new URL(`../../public/sprites/visual-pilot/${art.file}`, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8X');
    assert.ok(bytes[20] & 0x10, 'atlas must have alpha');
    assert.equal(bytes.readUIntLE(24, 3) + 1, 2048);
    assert.equal(bytes.readUIntLE(27, 3) + 1, 768);
    assert.ok(bytes.length < 400_000, 'per-atlas transfer budget');
    assert.equal(record.bytes, bytes.length);
    assert.equal(record.sha256, createHash('sha256').update(bytes).digest('hex'));
    assert.equal(record.footX, art.footX);
    assert.equal(record.frames.length, 8);
    for (const [index, frame] of record.frames.entries()) {
      assert.equal(frame.index, index);
      assert.ok(Math.abs(frame.offset[0] + frame.sourceFootX * record.uniformScale - art.footX) <= .5);
      assert.equal(frame.offset[1] + frame.size[1], 368);
      const [l, t, r, b] = frame.visibleBounds;
      assert.ok(l >= 12 && t >= 12 && r <= 500 && b <= 368);
    }
  });
}

test('atlas positions cannot select a nonexistent cell', () => {
  for (const index of [-1, 8, .5, NaN, Infinity]) assert.equal(getSpritePosePosition(index), '0% 0%');
  assert.equal(new Set(Array.from({ length: 8 }, (_, i) => getSpritePosePosition(i))).size, 8);
});

test('static atlas metadata and fitted frames are reused without changing registered geometry', () => {
  for (const key of Object.keys(PROFILES)) {
    const first = getSpriteAnimationAsset(key);
    assert.strictEqual(getSpriteAnimationAsset(key), first);
    assert.strictEqual(getSpriteAnimationAsset(key).frame, first.frame);
    assert.deepEqual(first.frame, fitSpriteAtlas(first.profile, first.art));
  }
  for (const missing of [undefined, '', 'missing', 'not-an-asset']) assert.equal(getSpriteAnimationAsset(missing), null);
});
