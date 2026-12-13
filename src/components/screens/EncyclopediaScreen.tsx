import { SkillInk } from '../ui/SkillInk.tsx';
import { useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import MonsterPortrait from '../ui/MonsterPortrait';
import InfoHint from '../ui/InfoHint';
import { getSpriteProfileKey } from '../../data/sprites.ts';
import { ENC_ENTRIES, ENC_TOTAL, STARTER_ENTRIES, groupEncyclopediaEntries } from '../../data/encyclopedia.ts';
import type { EncyclopediaRank } from '../../data/encyclopedia.ts';

import { useI18n } from '../../i18n';
import { hasSpecialTrait } from '../../utils/traits';
import { loadCollection, type CollectionData } from '../../utils/collectionStore.ts';
import { COLLECTION_MILESTONES, type CollectionMilestoneDef } from '../../data/collectionMilestones.ts';
import { getCompensation } from '../../data/spriteProfiles.ts';
import './EncyclopediaScreen.css';
import {
  localizeEncyclopediaEnemyEntries,
  localizeEncyclopediaStarterEntries,
} from '../../utils/contentLocalization.ts';
import type {
  EncyclopediaCounts,
  EncyclopediaData,
  EncyclopediaEnemyEntry,
  EncyclopediaStarterEntry,
  StarterId,
} from '../../types/game';

const PAGE_BG = 'linear-gradient(180deg,#0f172a 0%,#1e1b4b 40%,#312e81 100%)';
type EncyclopediaCssVars = CSSProperties & Record<`--${string}`, string | number | undefined>;

const RANK_LABELS: Record<EncyclopediaRank, string> = {
  normal: 'Normal', evolved: 'Evolved', elite: 'Elite', miniboss: 'Mini-Boss', boss: 'Boss',
};

// Sprite size is automatically compensated by the profile's height-compensation
// factor.  No more hardcoded LARGE_MONSTER_IDS set — the formula handles all
// aspect ratios uniformly.
function encCardSpriteSize(spriteKey: string): number { return Math.round(48 * getCompensation(spriteKey)); }
function encModalSpriteSize(spriteKey: string): number { return Math.round(160 * getCompensation(spriteKey)); }

function starterFacingStyle(): CSSProperties | undefined {
  // Keep encyclopedia facing direction consistent with the source sprite file.
  return undefined;
}

function isBladewolfEntry(entry: EncyclopediaStarterEntry): boolean {
  return entry.starterId === 'wolf' && entry.stageIdx === 1;
}

type DropEntry = {
  emoji: string;
  nameKey: string;
  nameFallback: string;
  descKey: string;
  descFallback: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
};

const DROP_CATALOG: DropEntry[] = [
  { emoji: '🍬', nameKey: 'drop.name.candy',   nameFallback: 'Candy',          descKey: 'drop.desc.candy',   descFallback: 'A sweet treat from any foe. Collect many to boost all damage.',            rarity: 'common' },
  { emoji: '🧪', nameKey: 'drop.name.potion',  nameFallback: 'Potion',         descKey: 'drop.desc.potion',  descFallback: 'A basic battle extract. Common but useful in large quantities.',           rarity: 'common' },
  { emoji: '🔥', nameKey: 'drop.name.fire',    nameFallback: 'Flame Shard',    descKey: 'drop.desc.fire',    descFallback: 'Crystallized fire energy. Collecting these boosts fire-type damage.',      rarity: 'rare' },
  { emoji: '💧', nameKey: 'drop.name.water',   nameFallback: 'Water Drop',     descKey: 'drop.desc.water',   descFallback: 'A pure water gem. Collecting these boosts water-type damage.',             rarity: 'rare' },
  { emoji: '⚡', nameKey: 'drop.name.thunder', nameFallback: 'Thunder Gem',    descKey: 'drop.desc.thunder', descFallback: 'A crackling electric crystal. Boosts electric-type damage.',               rarity: 'rare' },
  { emoji: '🌿', nameKey: 'drop.name.leaf',    nameFallback: 'Leaf Essence',   descKey: 'drop.desc.leaf',    descFallback: 'Concentrated forest vitality. Boosts grass-type damage.',                  rarity: 'rare' },
  { emoji: '💀', nameKey: 'drop.name.dark',    nameFallback: 'Dark Fragment',  descKey: 'drop.desc.dark',    descFallback: 'A shard of shadow essence. Boosts dark-type damage.',                      rarity: 'rare' },
  { emoji: '🛡️', nameKey: 'drop.name.steel',   nameFallback: 'Steel Plate',    descKey: 'drop.desc.steel',   descFallback: 'Tempered metal from iron foes. Boosts steel-type damage.',                 rarity: 'rare' },
  { emoji: '🪨', nameKey: 'drop.name.rock',    nameFallback: 'Rock Core',      descKey: 'drop.desc.rock',    descFallback: 'A dense mineral core. Boosts rock-type damage.',                          rarity: 'rare' },
  { emoji: '👻', nameKey: 'drop.name.ghost',   nameFallback: 'Ghost Wisp',     descKey: 'drop.desc.ghost',   descFallback: 'A flickering spirit remnant. Boosts ghost-type damage.',                   rarity: 'epic' },
  { emoji: '💎', nameKey: 'drop.name.diamond', nameFallback: 'Diamond',        descKey: 'drop.desc.diamond', descFallback: 'A gleaming ice-born gem. Boosts ice-type damage.',                         rarity: 'epic' },
  { emoji: '⭐', nameKey: 'drop.name.star',    nameFallback: 'Star Crystal',   descKey: 'drop.desc.star',    descFallback: 'A radiant light fragment. Boosts light-type damage.',                      rarity: 'epic' },
  { emoji: '☠️', nameKey: 'drop.name.venom',   nameFallback: 'Venom Fang',     descKey: 'drop.desc.venom',   descFallback: 'A toxic fang shard. Boosts poison-type damage.',                          rarity: 'epic' },
  { emoji: '🏁', nameKey: 'drop.name.pvpflag', nameFallback: 'PvP Flag',       descKey: 'drop.desc.pvpflag', descFallback: 'A battle flag won from PvP combat.',                                      rarity: 'epic' },
  { emoji: '🐉', nameKey: 'drop.name.dragon',  nameFallback: 'Dragon Scale',   descKey: 'drop.desc.dragon',  descFallback: 'A scale from a mighty dragon. Collecting these unlocks titles.',           rarity: 'legendary' },
  { emoji: '👑', nameKey: 'drop.name.crown',   nameFallback: 'Crown',          descKey: 'drop.desc.crown',   descFallback: 'A royal emblem. Collecting these unlocks prestigious titles.',             rarity: 'legendary' },
  { emoji: '🏆', nameKey: 'drop.name.trophy',  nameFallback: 'Trophy',         descKey: 'drop.desc.trophy',  descFallback: 'A champion\'s prize. Collecting these unlocks arena titles.',              rarity: 'legendary' },
  { emoji: '⚔️', nameKey: 'drop.name.blade',   nameFallback: 'Blade Relic',    descKey: 'drop.desc.blade',   descFallback: 'A fragment of a legendary sword. Part of the Apex Relic collection.',      rarity: 'legendary' },
];

// Pre-compute milestones grouped by emoji for O(1) lookup per drop card.
const MILESTONES_BY_EMOJI: ReadonlyMap<string, readonly CollectionMilestoneDef[]> = (() => {
  const map = new Map<string, CollectionMilestoneDef[]>();
  for (const m of COLLECTION_MILESTONES) {
    // Only index single-emoji milestones (combo milestones shown separately).
    if (m.required != null) {
      const arr = map.get(m.emoji) || [];
      arr.push(m);
      map.set(m.emoji, arr);
    }
  }
  return map;
})();

const RARITY_COLORS: Record<string, string> = {
  common: '#94a3b8', rare: '#3b82f6', epic: '#a855f7', legendary: '#f59e0b',
};

const TYPE_COLORS: Record<string, string> = {
  grass: '#22c55e',
  fire: '#ef4444',
  water: '#3b82f6',
  ice: '#67e8f9',
  electric: '#eab308',
  ghost: '#a855f7',
  steel: '#94a3b8',
  dark: '#6b7280',
};

const STARTER_DISPLAY_ORDER: Readonly<Record<StarterId, number>> = {
  grass: 0,
  fire: 1,
  water: 2,
  electric: 3,
  tiger: 4,
  wolf: 5,
  lion: 6,
  boss: 100,
  boss_hydra: 101,
  boss_crazy_dragon: 102,
  boss_sword_god: 103,
};

function sortStarterEntriesForDisplay(entries: EncyclopediaStarterEntry[]): EncyclopediaStarterEntry[] {
  const getStarterOrder = (starterId: EncyclopediaStarterEntry['starterId']): number => {
    if (typeof starterId !== 'string') return 999;
    return (STARTER_DISPLAY_ORDER as Record<string, number>)[starterId] ?? 999;
  };

  return [...entries].sort((a, b) => {
    const aOrder = getStarterOrder(a.starterId);
    const bOrder = getStarterOrder(b.starterId);
    if (aOrder !== bOrder) return aOrder - bOrder;
    const aStageIdx = Number.isFinite(a.stageIdx) ? a.stageIdx : 0;
    const bStageIdx = Number.isFinite(b.stageIdx) ? b.stageIdx : 0;
    if (aStageIdx !== bStageIdx) return aStageIdx - bStageIdx;
    return a.name.localeCompare(b.name, 'zh-Hant');
  });
}

type SelectedEntry =
  | { kind: 'enemy'; entry: EncyclopediaEnemyEntry }
  | { kind: 'starter'; entry: EncyclopediaStarterEntry };

type EncyclopediaScreenProps = {
  encData?: EncyclopediaData;
  onBack: () => void;
};

function handleKeyboardActivate(ev: KeyboardEvent<HTMLElement>, action: () => void) {
  if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    action();
  }
}

function isEnemyEntry(value: unknown): value is EncyclopediaEnemyEntry {
  if (typeof value !== 'object' || value === null) return false;
  return 'key' in value && 'svgFn' in value;
}

function isStarterEntry(value: unknown): value is EncyclopediaStarterEntry {
  if (typeof value !== 'object' || value === null) return false;
  return 'key' in value && 'svgFn' in value;
}

function normalizeEnemyEntries(value: unknown): EncyclopediaEnemyEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isEnemyEntry);
}

function normalizeStarterEntries(value: unknown): EncyclopediaStarterEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isStarterEntry);
}

type TabId = 'monsters' | 'starters' | 'drops';

function formatMilestoneReward(m: CollectionMilestoneDef, t: (key: string, fallback: string) => string): string {
  for (const r of m.rewards) {
    if (r.kind === 'damage_boost') {
      const pct = `+${Math.round(r.bonus * 100)}%`;
      if (r.damageType === 'all') return t('drop.milestone.allDmg', '{pct} all damage').replace('{pct}', pct);
      return t('drop.milestone.typeDmg', '{pct} {type} damage').replace('{pct}', pct).replace('{type}', r.damageType);
    }
    if (r.kind === 'title') return t('drop.milestone.title', 'Title: {name}').replace('{name}', t(r.nameKey, r.nameFallback));
  }
  return '';
}

export default function EncyclopediaScreen({ encData = {}, onBack }: EncyclopediaScreenProps) {
  const { t, locale } = useI18n();
  const enemyGroups = useMemo(
    () => groupEncyclopediaEntries(normalizeEnemyEntries(localizeEncyclopediaEnemyEntries(ENC_ENTRIES, locale))),
    [locale],
  );
  const starterEntries = useMemo(
    () => sortStarterEntriesForDisplay(
      normalizeStarterEntries(localizeEncyclopediaStarterEntries(STARTER_ENTRIES, locale)),
    ),
    [locale],
  );
  const enc: EncyclopediaCounts = encData.encountered || {};
  const def: EncyclopediaCounts = encData.defeated || {};
  const collection: CollectionData = useMemo(() => loadCollection(), []);
  const encCount = enemyGroups.reduce((count, group) => count + group.entries.filter((entry) => Boolean(enc[entry.key])).length, 0);
  const pct = ENC_TOTAL > 0 ? Math.round((encCount / ENC_TOTAL) * 100) : 0;

  const [selected, setSelected] = useState<SelectedEntry | null>(null);
  const [tab, setTab] = useState<TabId>('monsters');

  const tabs: { id: TabId; icon: string; label: string }[] = [
    { id: 'monsters', icon: '🐾', label: t('encyclopedia.tab.monsters', 'Monsters') },
    { id: 'starters', icon: '⚔️', label: t('encyclopedia.tab.starters', 'Partners') },
    { id: 'drops', icon: '🎒', label: t('encyclopedia.tab.drops', 'Drops') },
  ];

  return (
    <div className="enc-root" style={{ background: PAGE_BG }}>
      {/* Header */}
      <div className="enc-header">
        <div className="enc-title-row">
          <button className="back-touch-btn enc-back-btn" onClick={onBack} aria-label={t('a11y.common.backToTitle', 'Back to title')}>←</button>
          <div className="enc-title">📚 {t('encyclopedia.title', 'Encyclopedia')}</div>
          <div className="enc-spacer" />
          <div className="enc-count">{encCount}/{ENC_TOTAL}</div>
        </div>
        <div className="enc-progress-track">
          <div className="enc-progress-fill" style={{ width: `${pct}%` }} />
        </div>

        {/* Tab bar */}
        <div className="enc-tabbar">
          {tabs.map((tb) => {
            const active = tab === tb.id;
            return (
              <button
                key={tb.id}
                className={`touch-btn enc-tab-btn ${active ? 'is-active' : ''}`}
                onClick={() => setTab(tb.id)}
                aria-pressed={active}
              >
                {tb.icon} {tb.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div className="enc-content">
        {tab === 'monsters' && (
          <>
            <div className="enc-subtitle">
              {t('encyclopedia.section.enemiesSub', '{count}/{total} discovered', { count: encCount, total: ENC_TOTAL })}
            </div>
            {enemyGroups.map(({ rank, entries }) => (
              <section key={rank} className={`enc-monster-section enc-rank-${rank}`} aria-labelledby={`enc-rank-${rank}`}>
                <div className="enc-rank-heading">
                  <h2 id={`enc-rank-${rank}`} className="enc-rank-title">{t(`encyclopedia.rank.${rank}`, RANK_LABELS[rank])}</h2>
                  <span className="enc-rank-count">
                    {t('encyclopedia.section.enemiesSub', '{count}/{total} discovered', {
                      count: entries.filter((entry) => Boolean(enc[entry.key])).length,
                      total: entries.length,
                    })}
                  </span>
                </div>
                <div className="enc-grid-three">
                  {entries.map((e) => {
                    const seen = Boolean(enc[e.key]);
                    const killed = Boolean(def[e.key]);
                    return (
                      <div
                        key={e.key}
                        role={seen ? 'button' : undefined}
                        tabIndex={seen ? 0 : -1}
                        aria-label={seen
                          ? t('encyclopedia.a11y.viewEnemy', 'View encyclopedia: {name}', { name: e.name })
                          : t('encyclopedia.a11y.lockedEnemy', 'Locked monster')}
                        onKeyDown={(ev: KeyboardEvent<HTMLDivElement>) => {
                          if (!seen) return;
                          handleKeyboardActivate(ev, () => setSelected({ entry: e, kind: 'enemy' }));
                        }}
                        onClick={() => seen && setSelected({ entry: e, kind: 'enemy' })}
                        className={`enc-card ${seen ? 'is-seen' : 'is-hidden'} ${killed ? 'is-killed' : ''}`}
                      >
                        <div className={`enc-card-sprite-wrap ${seen ? '' : 'is-hidden'} ${getCompensation(e.spriteKey) > 1.1 ? 'is-large' : ''}`}>
                          <MonsterPortrait profileKey={e.spriteKey} svgStr={e.svgFn(e.c1, e.c2)} size={encCardSpriteSize(e.spriteKey)} ariaLabel={seen
                            ? t('encyclopedia.a11y.enemySprite', '{name} sprite', { name: e.name })
                            : t('encyclopedia.a11y.unknownEnemySprite', 'Unknown monster sprite')} />
                        </div>
                        <div className="enc-card-name">{seen ? e.name : t('encyclopedia.unknownName', '???')}</div>
                        <div className="enc-card-meta">
                          {seen ? `${e.typeIcon}${e.typeIcon2 ? e.typeIcon2 : ''} ${e.typeName}${e.typeName2 ? ' / ' + e.typeName2 : ''}` : t('encyclopedia.unknownType', '??')}
                          {e.isEvolved && seen && <span className="enc-tag-evolved">{t('encyclopedia.tag.evolved', 'Evolved')}</span>}
                        </div>
                        {seen && <div className="enc-card-count-line">
                          {t('encyclopedia.countLine', 'Encounter {enc} / Defeat {def}', { enc: enc[e.key] || 0, def: def[e.key] || 0 })}
                        </div>}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </>
        )}

        {tab === 'starters' && (
          <>
            <div className="enc-subtitle">
              {t('encyclopedia.section.startersSub', '{count} forms', { count: starterEntries.length })}
            </div>
            <div className="enc-grid-three">
              {starterEntries.map((e) => (
                <div
                  key={e.key}
                  role="button"
                  tabIndex={0}
                  aria-label={t('encyclopedia.a11y.viewStarter', 'View partner encyclopedia: {name}', { name: e.name })}
                  onKeyDown={(ev: KeyboardEvent<HTMLDivElement>) => handleKeyboardActivate(ev, () => setSelected({ entry: e, kind: 'starter' }))}
                  onClick={() => setSelected({ entry: e, kind: 'starter' })}
                  className="enc-card is-seen"
                  style={{ borderColor: `${TYPE_COLORS[e.mType] || '#6366f1'}22` }}
                >
                  <div className="enc-card-sprite-wrap">
                    <div className={`enc-starter-sprite-inner ${isBladewolfEntry(e) ? 'is-bladewolf' : ''}`}>
                      <MonsterPortrait
                        profileKey={getSpriteProfileKey(e.svgFn) ?? e.spriteKey}
                        svgStr={e.svgFn(e.c1, e.c2)}
                        size={encCardSpriteSize(e.spriteKey)}
                        style={starterFacingStyle()}
                        ariaLabel={t('encyclopedia.a11y.starterSprite', '{name} sprite', { name: e.name })}
                      />
                    </div>
                  </div>
                  <div className="enc-card-name">{e.name}</div>
                  <div className="enc-card-meta">{e.typeIcon} {e.typeName}</div>
                  <div className="enc-card-stage">{e.stageLabel}</div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'drops' && (
          <>
            <div className="enc-subtitle">
              {t('encyclopedia.section.collectionSub', '{count}/{total} items', {
                count: Object.keys(collection).length,
                total: DROP_CATALOG.length,
              })}
            </div>
            <div className="enc-grid-drops">
              {DROP_CATALOG.map((drop) => {
                const { emoji, nameKey, nameFallback, descKey, descFallback, rarity } = drop;
                const count = collection[emoji] || 0;
                const owned = count > 0;
                const rc = RARITY_COLORS[rarity];
                const dropStyle: EncyclopediaCssVars = {
                  '--enc-rarity': rc,
                  '--enc-rarity-bg': `${rc}12`,
                  '--enc-rarity-border': `${rc}44`,
                };
                const milestones = MILESTONES_BY_EMOJI.get(emoji);
                const nextMilestone = milestones?.filter(m => count < (m.required ?? 0))
                  .sort((a, b) => (a.required ?? 0) - (b.required ?? 0))[0];
                return (
                  <div key={emoji} className={`enc-drop-card ${owned ? 'is-owned' : 'is-locked'}`} style={dropStyle}>
                    <div className={`enc-drop-emoji ${owned ? '' : 'is-locked'}`}>{emoji}</div>
                    <div className={`enc-drop-name ${owned ? '' : 'is-locked'}`}>{t(nameKey, nameFallback)}</div>
                    <div className={`enc-drop-count ${owned ? '' : 'is-locked'}`}>
                      {owned ? `×${count > 999 ? '999+' : count}` : '???'}
                    </div>
                    <div className="enc-drop-rarity">{t(`drop.rarity.${rarity}`, rarity)}</div>
                    <InfoHint label={`${t(nameKey, nameFallback)} · ${t('ui.help.details', 'Details')}`} className="enc-drop-help">
                      <p>{t(descKey, descFallback)}</p>
                    {milestones && milestones.length > 0 && owned && (
                      <div className="enc-drop-milestones">
                        {milestones.map((m) => {
                          const req = m.required ?? 0;
                          const done = count >= req;
                          const pct = req > 0 ? Math.min(100, Math.round((count / req) * 100)) : 0;
                          return (
                            <div key={m.id} className={`enc-milestone-row ${done ? 'is-done' : ''}`}>
                              <div className="enc-milestone-bar">
                                <div className="enc-milestone-fill" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="enc-milestone-label">
                                {count}/{req} {done ? '✅' : ''} {formatMilestoneReward(m, t)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    </InfoHint>
                    {nextMilestone && owned && <div className="enc-drop-progress">
                      <div className="enc-milestone-bar"><div className="enc-milestone-fill"
                        style={{ width: `${Math.min(100, count / (nextMilestone.required ?? 1) * 100)}%` }} /></div>
                      <span>{t('drop.milestone.next', 'Next reward: {count}/{target}', { count, target: nextMilestone.required ?? 0 })}</span>
                    </div>}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {selected?.kind === 'enemy' && <DetailModal entry={selected.entry} enc={enc} def={def} onClose={() => setSelected(null)} />}
      {selected?.kind === 'starter' && <StarterDetailModal entry={selected.entry} onClose={() => setSelected(null)} />}
    </div>
  );
}

type DetailModalProps = {
  entry: EncyclopediaEnemyEntry;
  enc: EncyclopediaCounts;
  def: EncyclopediaCounts;
  onClose: () => void;
};

function DetailModal({ entry, enc, def, onClose }: DetailModalProps) {
  const { t } = useI18n();
  const tc = TYPE_COLORS[entry.mType] || '#6366f1';
  const encounterCount = enc[entry.key] || 0;
  const defeatCount = def[entry.key] || 0;
  const defeatRate = encounterCount > 0 ? Math.round((defeatCount / encounterCount) * 100) : 0;
  const modalToneStyle: EncyclopediaCssVars = {
    '--enc-type-color': tc,
    '--enc-type-light': `${tc}55`,
    '--enc-type-border': `${tc}33`,
    '--enc-type-shadow': `${tc}22`,
    '--enc-type-shadow-wide': `${tc}11`,
    '--enc-type-soft-bg': `${tc}25`,
    '--enc-type-soft-border': `${tc}44`,
  };

  return (
    <div
      className="enc-modal-overlay"
      onClick={onClose}
      onKeyDown={(ev: KeyboardEvent<HTMLDivElement>) => {
        if (ev.key === 'Escape') { ev.preventDefault(); onClose(); }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="enc-detail-title"
        onClick={(ev: MouseEvent<HTMLDivElement>) => ev.stopPropagation()}
        className="enc-modal-card"
        style={modalToneStyle}
      >
        <div
          className="enc-modal-hero"
          style={{ background: `radial-gradient(ellipse at 50% 80%, ${tc}18, transparent 70%)` }}
        >
          <button
            className="touch-btn enc-modal-close"
            onClick={onClose}
            aria-label={t('common.cancel', 'Close')}
          >
            ✕
          </button>

          <div className="enc-modal-rarity">{entry.rarity}</div>

          <div className="enc-modal-sprite-wrap">
            <MonsterPortrait profileKey={entry.spriteKey} svgStr={entry.svgFn(entry.c1, entry.c2)} size={encModalSpriteSize(entry.spriteKey)} ariaLabel={t('encyclopedia.a11y.enemySprite', '{name} sprite', { name: entry.name })} />
          </div>

          <div className="enc-modal-name-wrap">
            <div id="enc-detail-title" className="enc-modal-name" style={{ textShadow: `0 0 20px ${tc}55` }}>{entry.name}</div>
            <div className="enc-modal-tag-row">
              <span className="enc-modal-pill enc-modal-pill-type">
                {entry.typeIcon}{entry.typeIcon2 || ''} {t('encyclopedia.typeTag', '{type} type', { type: entry.typeName + (entry.typeName2 ? ' / ' + entry.typeName2 : '') })}
              </span>
              {entry.isEvolved && (
                <span className="enc-modal-pill enc-modal-pill-evolved">
                  ✨ {t('encyclopedia.tag.evolved', 'Evolved')}
                </span>
              )}
              {hasSpecialTrait(entry.traitName, entry.traitDesc) && (
                <span className="enc-modal-pill enc-modal-pill-trait">
                  ✦ {entry.traitName}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="enc-modal-body">
          <div className="enc-stat-row">
            <StatBox icon="❤️" label={t('encyclopedia.stat.hp', 'HP')} value={entry.hp} color="#ef4444" />
            <StatBox icon="⚔️" label={t('encyclopedia.stat.atk', 'ATK')} value={entry.atk} color="#f59e0b" />
            <StatBox icon="📍" label={t('encyclopedia.stat.habitat', 'Habitat')} color="#6366f1" sub={entry.habitat} />
          </div>

          {entry.desc && (
            <div className="enc-info-panel">
              <div className="enc-info-title">📖 {t('encyclopedia.section.desc', 'Description')}</div>
              <div className="enc-info-body">{entry.desc}</div>
            </div>
          )}

          {hasSpecialTrait(entry.traitName, entry.traitDesc) && (
            <div className="enc-trait-panel">
              <div className="enc-trait-title">
                ✦ {t('encyclopedia.section.trait', 'Trait')}: {entry.traitName}
              </div>
              <div className="enc-info-body">{entry.traitDesc}</div>
            </div>
          )}

          <div className="enc-dual-grid">
            {entry.weakAgainst.length > 0 && (
              <div className="enc-weak-panel">
                <div className="enc-weak-title">⚠️ {t('encyclopedia.section.weakness', 'Weakness')}</div>
                <div className="enc-type-list">{entry.weakAgainst.map((typeName) => t('encyclopedia.typeTag', '{type} type', { type: typeName })).join('、')}</div>
              </div>
            )}
            {entry.resistAgainst.length > 0 && (
              <div className="enc-resist-panel">
                <div className="enc-resist-title">🛡️ {t('encyclopedia.section.resistance', 'Resistance')}</div>
                <div className="enc-type-list">{entry.resistAgainst.map((typeName) => t('encyclopedia.typeTag', '{type} type', { type: typeName })).join('、')}</div>
              </div>
            )}
          </div>

          {entry.drops && entry.drops.length > 0 && (
            <div className="enc-drop-panel">
              <div className="enc-drop-panel-title">🎁 {t('encyclopedia.section.drops', 'Drops')}</div>
              <div className="enc-drop-icon-row">
                {entry.drops.map((drop, index) => <span key={`${entry.key}_drop_${index}`} className="enc-drop-icon">{drop}</span>)}
              </div>
            </div>
          )}

          <div className="enc-counter-panel">
            <div className="enc-counter-item">
              <div className="enc-counter-value is-encounter">{encounterCount}</div>
              <div className="enc-counter-label">{t('encyclopedia.stat.encounters', 'Encounters')}</div>
            </div>
            <div className="enc-counter-sep" />
            <div className="enc-counter-item">
              <div className="enc-counter-value is-defeat">{defeatCount}</div>
              <div className="enc-counter-label">{t('encyclopedia.stat.defeats', 'Defeats')}</div>
            </div>
            <div className="enc-counter-sep" />
            <div className="enc-counter-item">
              <div className="enc-counter-value is-rate">{defeatRate}%</div>
              <div className="enc-counter-label">{t('encyclopedia.stat.defeatRate', 'Defeat Rate')}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

type StatBoxProps = {
  icon: string;
  label: string;
  color: string;
  value?: number | string;
  sub?: string;
};

function StatBox({ icon, label, value, color, sub }: StatBoxProps) {
  return (
    <div className="enc-stat-box">
      <div className="enc-stat-icon">{icon}</div>
      {value !== undefined && value !== '' && <div className="enc-stat-value" style={{ color }}>{value}</div>}
      {sub && <div className="enc-stat-sub" style={{ color }}>{sub}</div>}
      <div className="enc-stat-label">{label}</div>
    </div>
  );
}

type StarterDetailModalProps = {
  entry: EncyclopediaStarterEntry;
  onClose: () => void;
};

function StarterDetailModal({ entry, onClose }: StarterDetailModalProps) {
  const { t } = useI18n();
  const tc = TYPE_COLORS[entry.mType] || '#6366f1';
  const stageStars = ['⭐', '⭐⭐', '⭐⭐⭐'][entry.stageIdx] || '⭐';
  const modalToneStyle: EncyclopediaCssVars = {
    '--enc-type-color': tc,
    '--enc-type-light': `${tc}55`,
    '--enc-type-border': `${tc}33`,
    '--enc-type-shadow': `${tc}22`,
    '--enc-type-shadow-wide': `${tc}11`,
    '--enc-type-soft-bg': `${tc}25`,
    '--enc-type-soft-border': `${tc}44`,
  };

  return (
    <div
      className="enc-modal-overlay"
      onClick={onClose}
      onKeyDown={(ev: KeyboardEvent<HTMLDivElement>) => {
        if (ev.key === 'Escape') { ev.preventDefault(); onClose(); }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="enc-starter-detail-title"
        onClick={(ev: MouseEvent<HTMLDivElement>) => ev.stopPropagation()}
        className="enc-modal-card"
        style={modalToneStyle}
      >
        <div
          className="enc-modal-hero"
          style={{ background: `radial-gradient(ellipse at 50% 80%, ${tc}18, transparent 70%)` }}
        >
          <button
            className="touch-btn enc-modal-close"
            onClick={onClose}
            aria-label={t('common.cancel', 'Close')}
          >
            ✕
          </button>

          <div className="enc-stage-label" style={{ color: tc }}>
            {stageStars} {entry.stageLabel}
          </div>

          <div className="enc-modal-sprite-wrap">
            <div className={`enc-starter-sprite-inner ${isBladewolfEntry(entry) ? 'is-bladewolf' : ''}`}>
              <MonsterPortrait
                profileKey={getSpriteProfileKey(entry.svgFn) ?? entry.spriteKey}
                svgStr={entry.svgFn(entry.c1, entry.c2)}
                size={encModalSpriteSize(entry.spriteKey)}
                style={starterFacingStyle()}
                ariaLabel={t('encyclopedia.a11y.starterSprite', '{name} sprite', { name: entry.name })}
              />
            </div>
          </div>

          <div className="enc-modal-name-wrap">
            <div id="enc-starter-detail-title" className="enc-modal-name" style={{ textShadow: `0 0 20px ${tc}55` }}>{entry.name}</div>
            <div className="enc-modal-tag-row is-wrap-center">
              <span className="enc-modal-pill enc-modal-pill-type">
                {entry.typeIcon} {t('encyclopedia.typeTag', '{type} type', { type: entry.typeName })}
              </span>
              {entry.skill && (
                <span className="enc-modal-pill enc-modal-pill-skill">
                  {entry.skill}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="enc-modal-body">
          {entry.desc && (
            <div className="enc-info-panel">
              <div className="enc-info-title">📖 {t('encyclopedia.section.desc', 'Description')}</div>
              <div className="enc-info-body">{entry.desc}</div>
            </div>
          )}

          {entry.moves.length > 0 && (
            <div className="enc-info-panel">
              <div className="enc-info-title enc-info-title-spaced">🎯 {t('encyclopedia.section.moves', 'Signature Moves')}</div>
              <div className="enc-move-grid">
                {entry.moves.map((move, index) => (
                  <div
                    key={`${entry.key}_move_${index}`}
                    className="enc-move-item"
                    style={{ borderColor: `${move.color || tc}22` }}
                  >
                    <div className="enc-move-icon"><SkillInk id={`${entry.starterId}:${index}`} fallback={move.icon} /></div>
                    <div>
                      <div className="enc-move-name" style={{ color: move.color || tc }}>{move.name}</div>
                      <div className="enc-move-desc">{move.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
