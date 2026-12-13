import test from 'node:test';
import assert from 'node:assert/strict';
import { KNIGHT_MOVES, KNIGHT_CLIPS, KNIGHT_POSES, KNIGHT_MESH, RIG_ORIGIN, RIG_SIZE, KNIGHT_ART_SCALE,
  knightFrame, knightLayout, knightPose, knightReleaseSocket, knightSwordTip, knightVertexWeights,
  deformKnightVertex, summarizeRigFrames } from './knightRigModel.ts';

test('all eight original drawings have a registered root and blade tip inside the unchanged atlas cells', () => {
  assert.equal(KNIGHT_POSES.length, 8);
  for (const { root, tip } of KNIGHT_POSES) {
    assert.ok(root > 0 && root < 512);
    assert.ok(tip[0] >= 0 && tip[0] <= 512 && tip[1] >= 0 && tip[1] <= 384);
  }
  assert.equal(KNIGHT_MESH.columns * KNIGHT_MESH.rows, 825);
});

test('hero slash, follow-through and both hit poses are original drawings without mesh distortion', () => {
  for (const [move, age, frame] of [['cut', 400, 3], ['cut', 600, 4], ['hurt', 30, 6], ['hurt', 220, 7]]) {
    const pose = knightPose(1234, move, age);
    assert.equal(pose.frame, frame); assert.equal(pose.soft, false);
    for (let x = 0; x <= 512; x += 16) for (let y = 0; y <= 384; y += 16) {
      assert.deepEqual(deformKnightVertex(x, y, [1, 1, 1, 1, 1], pose), { x, y });
    }
  }
});

for (const [move, timing] of Object.entries(KNIGHT_MOVES)) {
  test(`${move}: registered release point matches the visible drawing in both comparison modes`, () => {
    for (const [w, h] of [[296, 380], [366, 380], [1000, 560]]) for (const reduced of [false, true]) {
      const layout = knightLayout(w, h), start = 1234;
      const point = knightReleaseSocket(layout, move, start, reduced);
      const tip = knightSwordTip(knightPose(start + timing.release, move, timing.release, reduced));
      assert.equal(point.x, layout.x + tip.x * layout.scale);
      assert.equal(point.y, layout.y + tip.y * layout.scale);
      assert.ok(point.x > 0 && point.x < w && point.y > 0 && point.y < h);
    }
    assert.ok(timing.end >= timing.release + timing.flight + 500);
  });
}

test('all poses remain inside the render target, with no same-pose sword-tip teleport', () => {
  for (const [move, timing] of Object.entries(KNIGHT_CLIPS)) {
    let previous;
    for (let age = 0; age <= timing.end + 10; age++) {
      const pose = knightPose(1000 + age, move, age), tip = knightSwordTip(pose);
      assert.ok(tip.x + RIG_ORIGIN.x > 10 && tip.x + RIG_ORIGIN.x < RIG_SIZE - 10);
      assert.ok(tip.y + RIG_ORIGIN.y > 10 && tip.y + RIG_ORIGIN.y < RIG_SIZE - 10);
      if (previous?.frame === pose.frame) assert.ok(Math.hypot(tip.x - previous.x, tip.y - previous.y) < 2);
      previous = { ...tip, frame: pose.frame };
    }
    assert.equal(knightFrame(move, timing.end), 0);
  }
});

test('wings and trailing cape move independently while helmet, shield, blade and boots stay rigid', () => {
  const samples = [[217, 85], [295, 224], [32, 331], [217, 350]];
  const a = knightPose(450), b = knightPose(2100);
  for (const [x, y] of samples) {
    assert.deepEqual(deformKnightVertex(x, y, knightVertexWeights(x, y, 0), a), { x, y });
  }
  const wing = (pose) => deformKnightVertex(58, 55, knightVertexWeights(58, 55, 0), pose);
  const cape = (pose) => deformKnightVertex(164, 275, knightVertexWeights(164, 275, 0), pose);
  assert.notDeepEqual(wing(a), wing(b)); assert.notDeepEqual(cape(a), cape(b));
  assert.notEqual(a.wingL, -a.wingR); assert.notEqual(a.capeL, a.capeR);
});

test('weighted motion stays small and finite without folding the textured mesh', () => {
  for (const [action, age] of [[undefined, 0], ['cut', 250], ['rain', 750], ['cut', 1050]]) {
    for (const time of [0, 500, 1200, 2600, 5100]) {
      const pose = knightPose(time, action, age);
      const point = (x, y) => deformKnightVertex(x, y, knightVertexWeights(x, y, pose.frame), pose);
      for (let y = 0; y < 384; y += 16) for (let x = 0; x < 512; x += 16) {
        const p = point(x, y), right = point(x + 16, y), down = point(x, y + 16);
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
        assert.ok(Math.hypot(p.x - x, p.y - y) < 25);
        assert.ok((right.x - p.x) * (down.y - p.y) - (right.y - p.y) * (down.x - p.x) > 0);
      }
    }
  }
});

test('reduced motion preserves drawings and exact sword registration, without secondary deformation', () => {
  assert.deepEqual(knightPose(0, undefined, 0, true), knightPose(99999, undefined, 0, true));
  const pose = knightPose(320, 'cut', 320, true), art = KNIGHT_POSES[pose.frame];
  assert.equal(pose.frame, 2); assert.equal(pose.soft, false);
  const tip = knightSwordTip(pose);
  assert.equal(tip.x, -(art.tip[0] - art.root) * KNIGHT_ART_SCALE);
  assert.equal(tip.y, 360 + (art.tip[1] - 368) * KNIGHT_ART_SCALE);
});

test('mobile and desktop positions keep wings and feet clear of arena edges', () => {
  for (const [width, height] of [[296, 380], [366, 380], [720, 430], [1000, 560]]) {
    const l = knightLayout(width, height);
    assert.ok(l.x - 380 * l.scale > 0 && l.x + 380 * l.scale < width);
    assert.ok(l.y - 270 * l.scale > 0); assert.ok(l.floor < height - 35);
    assert.ok(l.playerX + 180 * l.playerScale < l.x - 100 * l.scale);
  }
});

test('frame metrics retain slow frames instead of silently trimming outliers', () => {
  const result = summarizeRigFrames([...Array(98).fill(16.67), 34, 120], [1, 2, 3, 9]);
  assert.equal(result.samples, 100); assert.equal(result.frameP95, 16.67);
  assert.equal(result.frameP99, 120); assert.equal(result.over33ms, 2); assert.equal(result.cpuP95, 9);
});
