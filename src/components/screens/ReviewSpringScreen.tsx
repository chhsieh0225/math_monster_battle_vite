import { useState } from 'react';

import { useI18n } from '../../i18n';
import type { Grade } from '../../data/gradeCurriculum.ts';
import type { SpringResult } from '../../types/battle';
import { HITS_PER_LVL, ULTIMATE_COST } from '../../data/constants.ts';
import { getSpriteProfileKey } from '../../data/sprites.ts';
import { WORLD_MAP_SRC } from '../../utils/scenePreload.ts';
import MonsterPortrait from '../ui/MonsterPortrait.tsx';
import { SkillInk } from '../ui/SkillInk.tsx';
import { loadLearningProgress, saveLearningProgress } from '../../utils/learningProgress.ts';
import {
  SPRING_QUESTION_COUNT,
  SpringSession,
  planSpringVisit,
  springRewards,
  type SpringQuestion,
  type SpringState,
} from '../../utils/reviewSpring.ts';
import { needsEqualPrompt, renderMathText } from '../ui/MathText';
import './ReviewSpringScreen.css';

type ReviewSpringScreenProps = {
  state: SpringState & { pStg: number };
  grade: Grade | null;
  /** Normal single play keeps learning records; timed play only practises. */
  persistentLearning: boolean;
  maxHp: number;
  onFinish: (result: SpringResult) => void;
};

type Answer = SpringResult['answers'][number];

export default function ReviewSpringScreen({
  state, grade, persistentLearning, maxHp, onFinish,
}: ReviewSpringScreenProps) {
  const { t } = useI18n();
  const { starter, pHp, pLvl, pStg, mLvls, mHits, charge } = state;
  const stage = starter?.stages[pStg];
  // One spring visit; its methods are only called from event handlers after mount.
  const [session] = useState(() => new SpringSession({
    progress: persistentLearning ? loadLearningProgress() : null,
    moves: starter?.moves ?? [],
    grade,
    rand: Math.random,
    save: (progress) => { saveLearningProgress(progress); },
    t,
  }));
  const { targets } = session;

  const [index, setIndex] = useState(0);
  const [question, setQuestion] = useState<SpringQuestion | null>(() => session.question(0));
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [choice, setChoice] = useState<SpringResult['choice']>(null);
  const finished = !question;
  const reward = finished ? planSpringVisit(state, maxHp, answers) : null;
  const canChoose = Boolean(reward && (reward.training.length || reward.chargeGain));
  const perCorrect = springRewards(1, maxHp, pLvl);

  const answer = (choiceIndex: number) => {
    if (!question || picked !== null) return;
    const result = session.answer(question, choiceIndex);
    setPicked(choiceIndex);
    setAnswers((prev) => [...prev, result]);
  };

  const next = () => {
    const nextIndex = index + 1;
    setPicked(null);
    if (nextIndex >= Math.min(SPRING_QUESTION_COUNT, targets.length)) {
      setQuestion(null);
      return;
    }
    setIndex(nextIndex);
    setQuestion(session.question(nextIndex));
  };

  const leave = () => {
    if (finished && (!canChoose || choice !== null) && session.claimFinish()) onFinish({ answers, choice });
  };

  const isCorrect = picked !== null && question?.choices?.[picked] === question?.answer;
  const reasonLabel = question?.springReason === 'mistake'
    ? t('spring.reason.mistake', 'A type you missed before. Try it fresh!')
    : question?.springReason === 'weak'
      ? t('spring.reason.weak', 'A skill that needs a little more practice.')
      : t('spring.reason.practice', 'Practice from your monster\'s moves.');

  return (
    <main className="spring-screen" style={{ backgroundImage: `linear-gradient(#062d37b8,#071f31ed),url("${WORLD_MAP_SRC}")` }}>
      <header className="spring-header">
        {starter && stage && <div className="spring-icon">
          <MonsterPortrait profileKey={getSpriteProfileKey(stage.svgFn)} size={64}
            svgStr={stage.svgFn(starter.c1, starter.c2)} ariaLabel={stage.name} />
        </div>}
        <div>
          <h1 className="spring-title">{t('spring.title', 'Review Spring')}</h1>
          {!finished && <div className="spring-sub">
            {t('spring.sub', 'Each right answer restores {hp} HP and gives {exp} EXP', { hp: perCorrect.heal, exp: perCorrect.exp })}
          </div>}
        </div>
        <div className="spring-hp">HP {Math.ceil(pHp)}/{maxHp}</div>
      </header>

      {!finished && question && (
        <section className="spring-card" aria-live="polite">
          <div className="spring-progress">
            {t('spring.progress', 'Question {n} / {total}', { n: index + 1, total: Math.min(SPRING_QUESTION_COUNT, targets.length) })}
          </div>
          <div className="spring-reason">{reasonLabel}</div>
          <div className="spring-question">
            {renderMathText(question.display)}
            {needsEqualPrompt(question.display, question.op) ? ' = ?' : ''}
          </div>
          <div className="spring-choices">
            {(question.choices ?? []).map((choice, i) => {
              const state = picked === null ? '' : choice === question.answer ? ' is-correct' : picked === i ? ' is-wrong' : '';
              return (
                <button key={`${index}-${i}`} type="button" className={`spring-choice${state}`}
                  onClick={() => answer(i)} disabled={picked !== null}>
                  {renderMathText(question.choiceLabels?.[i] ?? choice)}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <div className={`spring-feedback${isCorrect ? ' is-correct' : ' is-wrong'}`}>
              {isCorrect
                ? t('spring.correct', '✨ Correct! The spring sparkles.')
                : (
                  <>
                    <div>{t('spring.wrong', 'Answer: {answer}', { answer: question.answerLabel ?? String(question.answer) })}</div>
                    {(question.steps ?? []).slice(0, 4).map((step, i) => (
                      <div key={i} className="spring-step">{renderMathText(step)}</div>
                    ))}
                  </>
                )}
              <button type="button" className="spring-next" onClick={next}>
                {t('spring.next', 'Next')}
              </button>
            </div>
          )}
        </section>
      )}

      {reward && (
        <section className="spring-card spring-summary">
          <div className="spring-summary-score">
            {t('spring.summary', '{correct} of {total} right', { correct: reward.correct, total: answers.length })}
          </div>
          {(reward.heal > 0 || reward.exp > 0) && <div className="spring-summary-reward">
            {t('spring.reward', '+{hp} HP · +{exp} EXP', { hp: reward.heal, exp: reward.exp })}
          </div>}
          {canChoose && <fieldset className="spring-boons">
            <legend>{t('spring.choose', 'Choose one for this expedition')}</legend>
            {reward.recovered && <p className="spring-recovered">{t('spring.recovered', 'Solved a past mistake on your own. Bonus included!')}</p>}
            <div className="spring-options">
              {starter && reward.training.map(({ id, level, hits, power, gained }) => {
                const move = starter.moves[id];
                return <button type="button" className="spring-boon" key={id}
                  aria-pressed={choice === id} onClick={() => setChoice(id)}>
                  <span className="spring-art"><SkillInk id={`${starter.id}:${id}`} fallback={move.icon} /></span>
                  <strong>{move.name}</strong>
                  <span>{t('spring.practice', 'Practice +{n}', { n: gained })}</span>
                  <small>{level > mLvls[id]
                    ? t('spring.level', 'Lv.{from} → {to} · Power {power}', { from: mLvls[id], to: level, power })
                    : t('spring.progressGain', 'Lv.{lv} · {from} → {to}/{max}', {
                      lv: level, from: mHits[id], to: hits, max: HITS_PER_LVL * level,
                    })}</small>
                </button>;
              })}
              {reward.chargeGain > 0 && <button type="button" className="spring-boon spring-charge"
                aria-pressed={choice === 'charge'} onClick={() => setChoice('charge')}>
                <strong>{t('spring.charge', 'Energy +{n}', { n: reward.chargeGain })}</strong>
                <span>{charge} → {charge + reward.chargeGain}/{ULTIMATE_COST}</span>
              </button>}
            </div>
          </fieldset>}
          <button type="button" className="spring-leave" onClick={leave} disabled={canChoose && choice === null}>
            {canChoose ? t('spring.claim', 'Confirm and return') : t('spring.leave', 'Back to the map')}
          </button>
        </section>
      )}
    </main>
  );
}
