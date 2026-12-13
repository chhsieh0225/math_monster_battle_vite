import assert from 'node:assert/strict';
import test from 'node:test';
import { SPRING_QUESTION_COUNT, SpringSession, pickSpringTargets, springRewards, planSpringVisit, resolveSpringVisit } from './reviewSpring.ts';
import { battleReducer, createInitialBattleState } from '../hooks/battle/battleReducer.ts';
import { previewMove } from './damageCalc.ts';
import { createLearningProgress, learningSkillKey, recordLearningAnswer } from './learningProgress.ts';
import { STARTERS } from '../data/starters.ts';
import { getExpedition } from '../data/worldMap.ts';
import { SPRING_FLOOR, buildExpeditionLanes, buildExpeditionPlan } from './expeditionPlanner.ts';
import { arriveAtMap, chooseExpeditionRoute, createExpeditionRun, expeditionBattleCount, isSerialExpeditionRun } from './expeditionRun.ts';

function seeded(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32; };
}

function progressWithMistake() {
  let progress = createLearningProgress();
  const question = { op: '×', display: '7 × 8', learning: {
    skillKey: learningSkillKey('×', [2, 9]), op: '×', range: [2, 9], level: 2, sequence: 1, isRecovery: false,
  } };
  progress = recordLearningAnswer(progress, question, false).progress;
  return progress;
}

test('the spring reviews past mistakes first, then the monster moves', () => {
  const fire = STARTERS.find((s) => s.id === 'fire');
  const targets = pickSpringTargets(progressWithMistake(), fire.moves);
  assert.equal(targets.length, SPRING_QUESTION_COUNT);
  assert.deepEqual(targets[0], { op: '×', range: [2, 9], reason: 'mistake' });
  assert.ok(targets.slice(1).every((target) => target.reason === 'practice'));
  assert.equal(new Set(targets.map((tg) => `${tg.op}${tg.range}`)).size, 3, 'three different skills');
  assert.equal(pickSpringTargets(createLearningProgress(), []).length, 0);
});

test('a spring visit records each answer in the learning record', () => {
  let saved = null;
  let clock = 0;
  const session = new SpringSession({
    progress: progressWithMistake(), moves: [], grade: 3, rand: seeded(4),
    save: (progress) => { saved = progress; }, now: () => (clock += 1000),
  });
  // Pass two other answers so the mistake is due, as in battle.
  const q1 = session.question(0);
  assert.equal(q1.springReason, 'mistake');
  assert.ok(q1.learning, 'persistent visits carry learning metadata');
  const right = q1.choices.indexOf(q1.answer);
  const result = session.answer(q1, right);
  assert.equal(result.correct, true);
  assert.equal(result.answerTimeMs, 1000);
  assert.ok(saved && saved.answered === 2, 'the answer is saved to the learning record');
  assert.equal(session.claimFinish(), true);
  assert.equal(session.claimFinish(), false, 'leaving twice pays once');
});

test('grade alignment applies at the spring too', () => {
  const session = new SpringSession({ progress: null, moves: STARTERS.find((s) => s.id === 'water').moves, grade: 1, rand: seeded(9) });
  for (let i = 0; i < session.targets.length; i += 1) {
    const q = session.question(i);
    assert.ok(['+', '-'].includes(q.op), `${q.display} for grade 1`);
    assert.equal(q.learning, undefined, 'timed / non-persistent visits only practise');
  }
});

test('rewards scale with correct answers', () => {
  assert.deepEqual(springRewards(0, 100, 5), { heal: 0, exp: 0 });
  assert.deepEqual(springRewards(2, 100, 5), { heal: 30, exp: 40 });
  assert.deepEqual(springRewards(9, 100, 5), springRewards(3, 100, 5), 'capped at the question count');
});

const springState = () => ({ ...createInitialBattleState(), starter: STARTERS.find(s => s.id === 'fire'),
  pHp: 95, pExp: 27, charge: 1, mHits: [1, 0, 0, 0] });

test('a due, fresh recovery counts once; practising the same topic too soon does not', () => {
  const session = new SpringSession({ progress: progressWithMistake(), moves: [], grade: 3, rand: seeded(4) });
  const answers = session.targets.map((_, i) => {
    const q = session.question(i);
    return session.answer(q, q.choices.indexOf(q.answer));
  });
  assert.deepEqual(answers.map(a => a.recovered), [false, false, true]);
  const plan = planSpringVisit(springState(), 100, answers);
  assert.equal(plan.training[0].gained, 4);
  assert.equal(plan.chargeGain, 2);
  assert.equal(plan.heal, 5);
  assert.equal(plan.exp, 2);
});

test('spring practice follows the same level thresholds as attacks; only the chosen slot changes', () => {
  const s = springState();
  const answers = [{ correct: true }, { correct: true }, { correct: false }];
  const { patch, trained } = resolveSpringVisit(s, 100, { answers, choice: 0 });
  assert.deepEqual(patch.mLvls, [2, 1, 1, 1]);
  assert.deepEqual(patch.mHits, [1, 0, 0, 0]);
  assert.equal(trained.power, previewMove(s.starter.moves[0], null, 0, 1, 1).pow);
  assert.equal(patch.charge, 1);
  assert.equal(s.mLvls[0], 1);
  const next = battleReducer(battleReducer(s, { type: 'patch', patch }), { type: 'start_battle', round: 5 });
  assert.equal(next.mLvls[0], 2);
  assert.equal(next.mHits[0], 1);
  const charged = resolveSpringVisit(s, 100, { answers, choice: 'charge' });
  assert.equal(charged.patch.charge, 2);
  assert.deepEqual(charged.patch.mLvls, s.mLvls);
  assert.deepEqual(charged.patch.mHits, s.mHits);
  assert.equal(resolveSpringVisit(s, 100, { answers: [{ correct: true, recovered: true }], choice: 'charge' }).patch.charge, 3);
});

test('no wasted spring choices at the cap, on wrong answers or for a missing move', () => {
  const s = { ...springState(), charge: 3, mLvls: [6, 6, 6, 6] };
  const right = [{ correct: true }];
  assert.deepEqual(planSpringVisit(s, 100, right).training, []);
  assert.equal(planSpringVisit(s, 100, right).chargeGain, 0);
  const missed = planSpringVisit(springState(), 100, [{ correct: false, recovered: true }]);
  assert.equal(missed.chargeGain, 0);
  assert.deepEqual(missed.training, []);
  assert.equal(resolveSpringVisit(springState(), 100, { answers: right, choice: -1 }).trained, undefined);
  const capped = { ...s, mLvls: [5, 6, 6, 6], mHits: [9, 0, 0, 0], charge: 2 };
  const plan = planSpringVisit(capped, 100, [{ correct: true, recovered: true }]);
  assert.equal(plan.chargeGain, 1);
  assert.deepEqual(plan.training, [{ id: 0, level: 6, hits: 0, gained: 1, power: 42 }]);
});

test('every expedition offers exactly one spring midway, and choosing it skips a battle', () => {
  const expedition = getExpedition('hydra');
  const pick = (n) => Math.floor(seeded(2)() * n);
  const plan = buildExpeditionPlan(expedition, pick);
  const springFloors = plan.floors.filter((floor) => floor.options.some((o) => o.kind === 'spring')).map((f) => f.floor);
  assert.deepEqual(springFloors, [SPRING_FLOOR]);
  let run = createExpeditionRun(plan, buildExpeditionLanes(plan, expedition, pick));
  for (let floor = 1; floor <= SPRING_FLOOR; floor += 1) {
    const lane = floor === SPRING_FLOOR ? plan.floors[floor].options.findIndex((o) => o.kind === 'spring') : 0;
    run = chooseExpeditionRoute(arriveAtMap(run), lane);
  }
  assert.equal(expeditionBattleCount(run), 9);
  assert.ok(isSerialExpeditionRun({ ...run, lanes: run.lanes }), 'spring routes survive save validation');
});
