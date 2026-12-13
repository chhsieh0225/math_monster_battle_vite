import { useCallback, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { EFX } from '../data/constants';
import type {
  AttackEffectVm,
  BattleAnimationSetter,
  FeedbackVm,
  QuestionVm,
} from '../types/battle';
import { useBattleRng } from './useBattleRng.ts';

type BattleQuestion = QuestionVm;
type FeedbackState = FeedbackVm | null;

type DamageIndicator = {
  id: number;
  value: string;
  x: number;
  y: number;
  color: string;
};

type ParticleEffect = {
  id: number;
  emoji: string;
  x: number;
  y: number;
};

type AttackEffectState = AttackEffectVm | null;

type EffectMessage = {
  text: string;
  color: string;
} | null;

type UseBattleUIStateResult = {
  phase: string;
  setPhase: Dispatch<SetStateAction<string>>;
  selIdx: number | null;
  setSelIdx: Dispatch<SetStateAction<number | null>>;
  q: BattleQuestion | null;
  setQ: Dispatch<SetStateAction<BattleQuestion | null>>;
  fb: FeedbackState;
  setFb: Dispatch<SetStateAction<FeedbackState>>;
  bText: string;
  setBText: Dispatch<SetStateAction<string>>;
  answered: boolean;
  setAnswered: Dispatch<SetStateAction<boolean>>;
  hintsRevealed: number;
  setHintsRevealed: Dispatch<SetStateAction<number>>;
  dmgs: DamageIndicator[];
  setDmgs: Dispatch<SetStateAction<DamageIndicator[]>>;
  parts: ParticleEffect[];
  setParts: Dispatch<SetStateAction<ParticleEffect[]>>;
  eAnim: string;
  setEAnim: BattleAnimationSetter;
  pAnim: string;
  setPAnim: BattleAnimationSetter;
  eSubAnim: string;
  pSubAnim: string;
  atkEffect: AttackEffectState;
  setAtkEffect: Dispatch<SetStateAction<AttackEffectState>>;
  /** Element of the last attack that connected with an enemy (drives its defeat animation). */
  enemyFinisherType: string | null;
  effMsg: EffectMessage;
  setEffMsg: Dispatch<SetStateAction<EffectMessage>>;
  addD: (value: string, x: number, y: number, color: string) => void;
  rmD: (id: number) => void;
  addP: (type: string, x: number, y: number, n?: number) => void;
  rmP: (id: number) => void;
};

const EFX_MAP: Record<string, string[]> = { ...EFX };

export function useBattleUIState(): UseBattleUIStateResult {
  // The particle count must not advance the random stream for questions or combat.
  const { rand, randInt } = useBattleRng(0x5f3759df);
  const [phase, setPhase] = useState('menu');
  const [selIdx, setSelIdx] = useState<number | null>(null);
  const [q, setQ] = useState<BattleQuestion | null>(null);
  const [fb, setFb] = useState<FeedbackState>(null);
  const [bText, setBText] = useState('');
  const [answered, setAnswered] = useState(false);
  const [hintsRevealed, setHintsRevealed] = useState(0);
  const [dmgs, setDmgs] = useState<DamageIndicator[]>([]);
  const [parts, setParts] = useState<ParticleEffect[]>([]);
  const [eAnim, setEnemyMainAnim] = useState('');
  const [pAnim, setPlayerMainAnim] = useState('');
  const [eSubAnim, setEnemySubAnim] = useState('');
  const [pSubAnim, setPlayerSubAnim] = useState('');
  const setEAnim: BattleAnimationSetter = useCallback((animation, slot = 'main') => {
    if (slot === 'sub') setEnemySubAnim(animation);
    else setEnemyMainAnim(animation);
  }, []);
  const setPAnim: BattleAnimationSetter = useCallback((animation, slot = 'main') => {
    if (slot === 'sub') setPlayerSubAnim(animation);
    else setPlayerMainAnim(animation);
  }, []);
  const [atkEffect, setAtkEffectState] = useState<AttackEffectState>(null);
  const [enemyFinisherType, setEnemyFinisherType] = useState<string | null>(null);
  const setAtkEffect: Dispatch<SetStateAction<AttackEffectState>> = useCallback((next) => {
    // Hits are always set as values with an impact; clears and updaters only remove effects.
    const outcome = next && typeof next !== 'function' ? next.impact?.outcome : undefined;
    if (next && typeof next !== 'function' && (outcome === 'hit' || outcome === 'critical')
      && next.targetSide !== 'player' && next.type) {
      setEnemyFinisherType(next.type);
    }
    setAtkEffectState(next);
  }, []);
  const [effMsg, setEffMsgRaw] = useState<EffectMessage>(null);
  const effMsgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-clear wrapper: every non-null setEffMsg schedules an unconditional
  // clear after 1.6s (slightly after the CSS fade-out at 1.2s + 0.3s).
  // This guarantees cleanup even if safeToIfBattleActive skips its callback.
  const setEffMsg: Dispatch<SetStateAction<EffectMessage>> = useCallback((action) => {
    setEffMsgRaw(action);
    if (effMsgTimerRef.current) clearTimeout(effMsgTimerRef.current);
    // Only schedule auto-clear when setting a non-null value
    if (action !== null && typeof action !== 'function') {
      effMsgTimerRef.current = setTimeout(() => setEffMsgRaw(null), 1600);
    }
  }, []);

  const did = useRef(0);
  const pid = useRef(0);

  const addD = useCallback((value: string, x: number, y: number, color: string) => {
    const id = did.current++;
    setDmgs((prev) => [...prev, { id, value, x, y, color }]);
  }, []);

  const rmD = useCallback((id: number) => {
    setDmgs((prev) => prev.filter((v) => v.id !== id));
  }, []);

  const addP = useCallback((type: string, x: number, y: number, n = 5) => {
    const emojis = EFX_MAP[type] || ['✨'];
    const nextParticles: ParticleEffect[] = [];
    for (let i = 0; i < n; i += 1) {
      nextParticles.push({
        id: pid.current++,
        emoji: emojis[randInt(0, emojis.length - 1)],
        x: x + rand() * 40 - 20,
        y: y + rand() * 20 - 10,
      });
    }
    setParts((prev) => [...prev, ...nextParticles]);
  }, [rand, randInt]);

  const rmP = useCallback((id: number) => {
    setParts((prev) => prev.filter((v) => v.id !== id));
  }, []);

  return {
    phase,
    setPhase,
    selIdx,
    setSelIdx,
    q,
    setQ,
    fb,
    setFb,
    bText,
    setBText,
    answered,
    setAnswered,
    hintsRevealed,
    setHintsRevealed,
    dmgs,
    setDmgs,
    parts,
    setParts,
    eAnim,
    setEAnim,
    pAnim,
    setPAnim,
    eSubAnim,
    pSubAnim,
    atkEffect,
    setAtkEffect,
    enemyFinisherType,
    effMsg,
    setEffMsg,
    addD,
    rmD,
    addP,
    rmP,
  };
}
