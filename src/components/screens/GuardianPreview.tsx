import { useEffect, useRef, useState } from 'react';
import { GUARDIAN_ENCOUNTERS, getGuardianEncounter } from '../../data/guardianEncounters.ts';
import { getEncounterBackground } from '../../data/encounterBackgrounds.ts';
import { ENEMY_SKILLS, getEnemySkill } from '../../data/enemySkills.ts';
import { BG_IMGS } from '../../data/sprites.ts';
import { MONSTERS } from '../../data/monsters.ts';
import { playerfire0SVG } from '../../data/sprites.ts';
import { BattleSprite } from './battle/BattleSprite.tsx';
import { BattleSkillEffect } from '../effects/BattleSkillEffect.tsx';
import { getEnemySkillEffect } from '../../utils/skillPresentation.ts';
import { createAttackImpact, getSignatureCastAnimation } from '../../utils/effectTiming.ts';
import { getEnemyFrameRequest } from '../../utils/battleLayout.ts';
import { getEncounterMusic } from '../../utils/battleMusic.ts';
import { createBgmController } from '../../utils/sfx/bgm.ts';
import { getBattlefieldState } from '../../data/battlefields.ts';
import { BattlefieldLayer } from './battle/BattlefieldLayer.tsx';
import { useI18n } from '../../i18n';
import InfoHint from '../ui/InfoHint';
import type { SpriteTarget } from '../../hooks/useSpriteTargets.ts';
import '../effects/SkillStrikeEffect.css';
import './GuardianPreview.css';

// Development-only art review. No gameplay hook or save writes.
const REVIEW_IDS = [...Object.keys(GUARDIAN_ENCOUNTERS), 'venom_mantis', 'mire_toad', 'night_bat', 'chain_wraith', 'thunder_raptor', 'crystal_crab', 'dream_weaver'];
export default function GuardianPreview() {
  const { t } = useI18n();
  const [id, setId] = useState('divergence_demon');
  const [phone, setPhone] = useState(0);
  const [level, setLevel] = useState(13);
  const [action, setAction] = useState<{ slot: number; hurt: boolean; serial: number } | null>(null);
  const [contact, setContact] = useState(false);
  const [width, setWidth] = useState(720);
  const [musicOn, setMusicOn] = useState(false);
  const [resonance, setResonance] = useState(false);
  const arenaRef = useRef<HTMLDivElement>(null);
  const enemy = MONSTERS.find(monster => monster.id === id)!;
  const encounter = getGuardianEncounter(id);
  const skills = encounter?.skills ?? ENEMY_SKILLS[id];
  const background = getEncounterBackground(id) ?? BG_IMGS[(enemy.mType === 'dream' ? 'candy' : enemy.mType) as keyof typeof BG_IMGS];
  const height = Math.max(320, width * .58);
  const baseEnemySize = width * (encounter ? .39 : .31);
  const enemySize = getEnemyFrameRequest(id, baseEnemySize) ?? baseEnemySize;
  const playerSize = width * .29;
  const field = getBattlefieldState(id, 'single', resonance ? 3 : 0, resonance ? 3 : 0);

  useEffect(() => {
    if (!musicOn) return;
    // The review owns its player and never changes saved volume/mute settings.
    const music = createBgmController({ getCtx: () => null, getReady: () => false,
      getBgmMuted: () => false, getBgmVolume: () => .45,
      getReverbConvolver: () => null, getCachedNoiseBuffer: () => null });
    music.startBgm(getEncounterMusic(enemy));
    return () => music.dispose();
  }, [musicOn, enemy]);

  useEffect(() => {
    const arena = arenaRef.current;
    if (!arena) return;
    const measure = () => setWidth(arena.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(arena);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!action) return;
    const hit = window.setTimeout(() => setContact(true), 500);
    const end = window.setTimeout(() => { setAction(null); setContact(false); }, 1100);
    return () => { window.clearTimeout(hit); window.clearTimeout(end); };
  }, [action]);

  const point = (cx: number, cy: number, size: number): SpriteTarget => ({ cx, cy, size,
    right: `${width - cx}px`, top: `${cy}px`, flyRight: (width - cx) / width * 100, flyTop: cy / height * 100 });
  const source = point(width * .73, height * .38 + enemySize * .40, enemySize * .7);
  const target = point(width * .23, height * .55 + playerSize * .4, playerSize * .7);
  const actor = { id, lvl: level, mType: enemy.mType };
  const fx = action && !action.hurt ? { ...getEnemySkillEffect(actor, 1, false, action.slot,
    getEnemySkill(actor, encounter ? action.slot : action.slot * 2 + 1)),
    flightMs: 500, targetSide: 'player' as const, sourceSlot: 'main' as const,
    ...(contact ? { impact: createAttackImpact('hit') } : {}) } : null;

  return <main className="guardian-review">
    <header><p>WORLD ATLAS / NEW ENCOUNTERS</p><h1>新域怪獸與守衛</h1></header>
    <nav aria-label="選擇新怪獸">{REVIEW_IDS.map(key =>
      <button key={key} aria-pressed={id === key} onClick={() => { setId(key); setAction(null); setContact(false); }}>
        {MONSTERS.find(monster => monster.id === key)!.name}</button>)}</nav>
    <section className={`guardian-review-panel ${phone ? 'is-phone' : ''}`} style={{ maxWidth: phone || undefined }}>
      <div className="guardian-review-title"><div><h2>{enemy.name}</h2><span>{encounter?.habitat ?? enemy.habitatEn}</span></div><span>Lv.{level}</span></div>
      <div ref={arenaRef} className="guardian-review-arena" style={{ height, backgroundImage: `url("${background}")` }}>
        {field && <BattlefieldLayer field={field} paused={false} lowPerf={false} />}
        <div className="guardian-review-player" style={{ left: '8.5%', top: '55%' }}>
          <BattleSprite profileKey="playerfire0SVG" svgStr={playerfire0SVG()} size={playerSize}
            animation={contact && !action?.hurt ? 'playerHit 0.5s ease' : ''} /></div>
        <div className="guardian-review-enemy" style={{ left: width * .73 - enemySize / 2, top: '38%' }}>
          <BattleSprite key={action?.serial ?? id} profileKey={enemy.spriteKey} svgStr={enemy.svgFn(enemy.c1, enemy.c2)} size={enemySize}
            animation={action ? action.hurt ? 'enemyHit 0.5s ease' : `${getSignatureCastAnimation(fx?.skillId, 'late')} 0.5s ease` : ''} /></div>
        <BattleSkillEffect effect={fx} source={source} target={target} arena={{ width, height }}
          paused={false} lowPerf={false} scene={enemy.mType} warmEnemySkillId={`${id}:0`} warmEnemyType={enemy.mType} />
      </div>
      <div className="guardian-review-controls">
        {skills.map((skill, slot) => <button key={slot} disabled={Boolean(action) || (slot === 1 && level < (encounter ? 4 : 5)) || (slot === 2 && level < 7)}
          onClick={() => { setContact(false); setAction({ slot, hurt: false, serial: Date.now() }); }}>{skill.name}</button>)}
        <button disabled={Boolean(action)} onClick={() => { setContact(false); setAction({ slot: 0, hurt: true, serial: Date.now() }); }}>受擊動作</button>
      </div>
    </section>
    <div className="guardian-review-options">
      {field && <button aria-pressed={resonance} onClick={() => setResonance(!resonance)}>{t(`battle.field.${id}`, field.name)} · {resonance ? '共鳴特效' : '平靜特效'}</button>}
      <button aria-pressed={musicOn} onClick={() => setMusicOn(!musicOn)}>{musicOn ? '停止音樂' : '試聽戰場音樂'}</button>
      <button aria-pressed={phone === 390} onClick={() => setPhone(phone === 390 ? 0 : 390)}>390px 手機</button>
      <button aria-pressed={phone === 320} onClick={() => setPhone(phone === 320 ? 0 : 320)}>320px 小手機</button>
      <label>招式成長 <select value={level} disabled={Boolean(action)} onChange={e => setLevel(Number(e.target.value))}>
        <option value="1">Lv.1 初階</option><option value="5">Lv.5 進階</option><option value="7">Lv.7 全招式</option><option value="13">Lv.13 完全特效</option>
      </select></label>
    </div>
    <div className="guardian-review-note">
      <a href="?visual=knight-rig">極限翼騎士 · 關節光影試作</a>
      <InfoHint label={t('ui.help.preview', 'Preview guide')}>
        <p>素材檢視，不影響存檔。惡魔於狂龍／暗黑龍王遠征第6、7、9層解鎖支線遭遇。</p>
      </InfoHint><a href="./">返回遊戲</a>
    </div>
  </main>;
}
