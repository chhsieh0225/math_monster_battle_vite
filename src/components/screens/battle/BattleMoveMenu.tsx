import { SkillInk } from '../../ui/SkillInk.tsx';
import { getEnemySkill, enemySkillNameKey, canDisruptEnemySkill, type EnemySkillActor, type EnemySkillSlot } from '../../../data/enemySkills.ts';
import { memo, useMemo, useCallback, useState } from 'react';
import { alignOpsToGrade, type Grade } from '../../../data/gradeCurriculum.ts';
import { opDisplayName } from '../../../data/opNames.ts';
import type { CSSProperties } from 'react';
import type { BossTactic, StarterVm } from '../../../types/battle';
import { getBossTacticProfile } from '../../../utils/turnFlow.ts';
import type { BossIntent } from '../../../utils/turnFlow.ts';
import type { InventoryData, ItemId } from '../../../types/game';
import { BATTLE_ITEM_ORDER, ITEM_CATALOG } from '../../../data/itemCatalog.ts';
import { getSkillMastery } from '../../../utils/skillPresentation.ts';
import { EMPTY_TACTICS, nextCharge, planMoveTactics, type TacticState } from '../../../utils/combatTactics.ts';
import { ULTIMATE_COST } from '../../../data/constants.ts';
import type { getShadowWard } from '../../../utils/combatTactics.ts';
import { BALANCE_CONFIG } from '../../../data/balanceConfig.ts';
import { personalityMoveKey, planPersonalityHit, type PersonalityContext } from '../../../data/enemyPersonalities.ts';
import type { MoveRuntime } from './buildBattleCore';
import { battlefieldResponse, battlefieldSafeMove, type BattlefieldState } from '../../../data/battlefields.ts';
import InfoHint from '../../ui/InfoHint.tsx';

type TranslatorParams = Record<string, string | number>;
type Translator = (key: string, fallback?: string, params?: TranslatorParams) => string;
type BattleCssVars = CSSProperties & Record<`--${string}`, string | number | undefined>;

/** A move outside the child's grade practises an earlier skill; say which. */
function describeMoveForGrade(
  move: { desc: string; ops?: string[] },
  grade: Grade | null,
  battleMode: string,
  t: Translator,
): string {
  if (!grade || battleMode === 'pvp' || !move.ops?.length) return move.desc;
  const aligned = alignOpsToGrade(move.ops, grade);
  if (aligned.length === move.ops.length && aligned.every((op, i) => op === move.ops?.[i])) return move.desc;
  return t('battle.move.gradeAligned', 'Grade {grade}: {skills}', {
    grade,
    skills: aligned.map((op) => opDisplayName(op, t)).join('、'),
  });
}

type BattleMoveMenuProps = {
  t: Translator;
  activeStarter: StarterVm;
  isCoopBattle: boolean;
  coopUsingSub: boolean;
  coopCanSwitch: boolean;
  battleMode: 'single' | 'coop' | 'pvp' | 'double';
  pvpTurn: 'p1' | 'p2';
  pvpActiveCharge: number;
  pvpActiveCombo: number;
  pvpActiveSpecDefReady: boolean;
  pvpComboTrigger: number;
  chargeDisplay: number;
  sealedTurns: number;
  moveRuntime: MoveRuntime[];
  inventory: InventoryData;
  bossIntent?: BossIntent | null;
  battlefield?: BattlefieldState | null;
  personalityContext?: PersonalityContext;
  enemySkillContext?: { enemy: EnemySkillActor; state: EnemySkillSlot };
  shadowWard?: ReturnType<typeof getShadowWard>;
  burnStack?: number;
  tideStack?: number;
  tactics?: TacticState;
  cursed?: boolean;
  staticStack?: number;
  enemyExposed?: boolean;
  shattered?: boolean;
  onSelectMove: (idx: number, bossTactic?: BossTactic) => void;
  onUseItem: (itemId: ItemId) => void;
  onToggleCoopActive: () => void;
  onTogglePause: () => void;
  onOpenSettings: () => void;
  onQuitGame: () => void;
  /** The child's grade; moves whose operations are not taught yet show what they practise instead. */
  playerGrade?: Grade | null;
};

function resolveSpecDefItemName(starterType: string, t: Translator): string {
  if (starterType === 'fire') return t('battle.specDef.fire');
  if (starterType === 'water') return t('battle.specDef.water');
  if (starterType === 'ice') return t('battle.specDef.ice');
  if (starterType === 'electric') return t('battle.specDef.electric');
  if (starterType === 'steel') return t('battle.specDef.steel');
  if (starterType === 'light') return t('battle.specDef.light');
  return t('battle.specDef.grass');
}

function linkLabel(link: ReturnType<typeof planMoveTactics>, index: number, cursed: boolean, t: Translator) {
  if (link.cleanse && cursed) return t('battle.tactics.cleanse');
  if (link.harvest) return t('battle.tactics.harvest', '', { damage: link.rootDamage });
  if (link.nature?.ready) {
    if (link.nature.kind === 'grass') return t('battle.tactics.regrow');
    return t(index === 1 ? 'battle.tactics.freeze' : index === 2 ? 'battle.tactics.shatter' : 'battle.tactics.frozenShatter');
  }
  if (link.element?.guaranteedFreeze) return t('battle.tactics.freeze');
  if (link.element?.dischargeDamage) return t('battle.tactics.overload');
  if (link.response === 'scorch') return t('battle.tactics.burst', '', { damage: link.bonusDamage });
  if (link.response) return t(`battle.tactics.response.${link.response}`);
  if (link.bonusDamage) return t(link.fireTactic ? 'battle.tactics.burst' : 'battle.tactics.link', '', { damage: link.bonusDamage });
  return '';
}

export const BattleMoveMenu = memo(function BattleMoveMenu({
  t,
  activeStarter,
  isCoopBattle,
  coopUsingSub,
  coopCanSwitch,
  battleMode,
  pvpTurn,
  pvpActiveCharge,
  pvpActiveCombo,
  pvpActiveSpecDefReady,
  pvpComboTrigger,
  chargeDisplay,
  sealedTurns,
  moveRuntime,
  inventory,
  bossIntent,
  battlefield,
  personalityContext,
  enemySkillContext,
  shadowWard,
  burnStack = 0,
  tideStack = 0,
  tactics = EMPTY_TACTICS,
  cursed = false,
  staticStack = 0,
  enemyExposed = false,
  shattered = false,
  onSelectMove,
  onUseItem,
  onToggleCoopActive,
  onTogglePause,
  onOpenSettings,
  onQuitGame,
  playerGrade = null,
}: BattleMoveMenuProps) {
  const enemyAction = enemySkillContext && getEnemySkill(enemySkillContext.enemy, enemySkillContext.state.turn,
    bossIntent?.charging || bossIntent?.event === 'start_charge');
  const safeFieldMove = battlefieldSafeMove(moveRuntime.find(entry => entry.sealed)?.i);
  const [bossTactic, setBossTactic] = useState<BossTactic>('guarded');
  const specDefItemName = resolveSpecDefItemName(activeStarter.type, t);
  const pve = battleMode !== 'pvp';
  const canVary = moveRuntime.filter(entry => !entry.locked).length > 1;
  const marked = activeStarter.id === 'wolf' ? tactics.stance : activeStarter.id === 'lion' && tactics.seal;
  const handleMoveSelect = useCallback((idx: number, locked: boolean) => {
    if (locked) return;
    if (bossIntent?.charging) onSelectMove(idx, bossTactic);
    else onSelectMove(idx);
  }, [onSelectMove, bossIntent?.charging, bossTactic]);
  const handleUseItem = useCallback((itemId: ItemId) => {
    onUseItem(itemId);
  }, [onUseItem]);
  const moveVisuals = useMemo(() => moveRuntime.map(({ m, i, sealed, locked, lv, hitLevel = lv, pw, atCap, eff, moveProgressPct }) => {
    const link = planMoveTactics(activeStarter.id, i, hitLevel, {
      battleMode, burnStack, tideStack, staticStack, tactics, enemyExposed, shattered,
    });
    const moveBtnStyle: BattleCssVars = {
      '--move-accent': m.color,
      '--move-border': sealed
        ? 'rgba(168,85,247,0.4)'
        : locked
          ? 'rgba(255,255,255,0.08)'
          : eff > 1
            ? '#22c55e66'
            : `${m.color}44`,
      '--move-cursor': locked ? 'default' : 'pointer',
      '--move-enter-delay': `${i * 0.05}s`,
    };
    const moveLevelBadgeStyle: BattleCssVars | undefined = atCap
      ? undefined
      : { '--move-level-bg': m.color };
    const moveProgressStyle: BattleCssVars = {
      '--move-progress-width': `${moveProgressPct}%`,
      '--move-progress-color': m.color,
    };
    return {
      m,
      i,
      sealed,
      locked,
      lv,
      hitLevel,
      pw,
      atCap,
      eff,
      link,
      moveBtnStyle,
      moveLevelBadgeStyle,
      moveProgressStyle,
    };
  }), [moveRuntime, activeStarter.id, battleMode, burnStack, tideStack, staticStack, tactics, enemyExposed, shattered]);
  const resource = moveVisuals[0]?.link.element;

  return (
    <div className={`battle-menu-wrap${bossIntent ? ' has-boss-intent' : ''}`}>
      {battlefield && <div className="battle-field-info" data-active={battlefield.active} style={{ '--field-color': battlefield.color } as CSSProperties}>
        <strong>{t(`battle.field.${battlefield.id}`, battlefield.name)}</strong><span role="status">{battlefield.active
          ? t('battle.field.active', 'Resonance active') : t('battle.field.next', 'Resonance in {turns} enemy actions', { turns: battlefield.turnsUntil })}</span>
        <InfoHint label={t('ui.help.field', 'Battlefield rules')}>
          <p>{t('battle.field.rule', 'During resonance, selected hits deal 6% less damage (max 3). The shelter move ignores this. No HP drain or shorter timer.')}</p>
          <p>{t(battlefield.reward === 'heal' ? 'battle.field.rewardHeal' : 'battle.field.rewardPower', '', { types: battlefield.counters.map(type => t(`type.${type}`, type)).join(' / ') })}</p>
        </InfoHint>
      </div>}
      {pve && (activeStarter.id === 'fire' || resource || enemyExposed || shattered || marked || tactics.roots > 0 || tactics.response) && <div className="battle-menu-hint battle-tactic-state" data-element={resource?.kind} role="status">
        {marked && <strong>{t(activeStarter.id === 'wolf' ? 'battle.tactics.stance' : 'battle.tactics.seal')}</strong>}
        {tactics.roots > 0 && <span className="is-rooted">{t('battle.tactics.roots', '', { count: tactics.roots })}</span>}
        {tactics.response && <strong>{t(`battle.tactics.response.${tactics.response}`)}</strong>}
        {activeStarter.id === 'fire' && <span>{t('battle.tactics.burn', undefined, { stacks: burnStack, max: BALANCE_CONFIG.traits.player.burnMaxStacks })}</span>}
        {resource && <span>{t(`battle.tactics.${resource.kind}.resource`, '{stacks}/{max}', { stacks: resource.before, max: resource.max })}</span>}
        {enemyExposed && <strong>{t('battle.tactics.exposed', undefined, { bonus: Math.round((BALANCE_CONFIG.tactics.exposedScale - 1) * 100) })}</strong>}
        {shattered && <span>{t('battle.tactics.frost')}</span>}
      </div>}
      {battleMode !== 'pvp' && !bossIntent && enemyAction && <section className="battle-enemy-skill-intent" data-disrupted={enemySkillContext?.state.disrupted || undefined} aria-live="polite">
        <SkillInk id={enemyAction.skillId} />
        <strong>{t('battle.enemySkill.next', 'Next: {move}', { move: t(enemySkillNameKey(enemyAction), enemyAction.name) })}</strong>
        {enemySkillContext?.state.disrupted && <span>{t('battle.enemySkill.weakenedShort', 'Disrupted')}</span>}
        <InfoHint label={t('ui.help.enemy', 'Enemy action and counters')}>
          <p>{t(`battle.enemySkill.${enemyAction.kind}`, '', { power: enemyAction.power })}</p>
          {enemyAction.kind !== 'basic' && <p>{t(enemySkillContext?.state.disrupted ? 'battle.enemySkill.weakened' : 'battle.enemySkill.counter')}</p>}
        </InfoHint>
      </section>}
      {isCoopBattle && (
        <div className="battle-menu-hint">
          🤝 {t('battle.coopTurn')} {activeStarter.typeIcon} {activeStarter.name}
        </div>
      )}
      {battleMode === 'pvp' && (
        <div className="battle-menu-hint">
          {pvpTurn === 'p1' ? t('battle.pvpTurn.p1') : t('battle.pvpTurn.p2')}
          {' · '}
          {activeStarter.typeIcon} {activeStarter.name}
          {' · '}
          ⚡{pvpActiveCharge}/{ULTIMATE_COST}
          {' · '}
          {pvpActiveSpecDefReady
            ? `🛡️${t('battle.status.counterReady')}`
            : `🛡️${pvpActiveCombo}/${pvpComboTrigger}`}
        </div>
      )}

      {bossIntent && (
        <section className={`battle-intent ${bossIntent.charging ? 'is-charging' : ''}`} aria-label={t('battle.intent.title')}>
          <div className="battle-intent-head" role="status">
            {enemyAction && <span><SkillInk id={enemyAction.skillId} /> {t(enemySkillNameKey(enemyAction), enemyAction.name)}</span>}
            <strong>{t(`battle.intent.${bossIntent.event}`, bossIntent.event)}</strong>
            <InfoHint label={t('ui.help.boss', 'Boss tactics')}>
              <p>{t(bossIntent.charging ? 'battle.tactic.rule' : 'battle.intent.conditional')}</p>
              {shadowWard && <p>{t(shadowWard.open ? 'battle.ward.openHelp' : 'battle.ward.help')}</p>}
            </InfoHint>
          </div>
          {shadowWard && <div className={`battle-ward ${shadowWard.open ? 'is-open' : ''}`} role="status">
            <strong>{shadowWard.open
              ? t('battle.ward.open', undefined, { bonus: Math.round((shadowWard.damageScale - 1) * 100) })
              : t('battle.ward.guard', undefined, { layers: shadowWard.layers })}</strong>
            <span className="battle-ward-pips" aria-hidden="true">{Array.from({ length: shadowWard.max }, (_, i) => <i key={i} className={i < shadowWard.layers ? 'is-lit' : ''} />)}</span>
          </div>}
          {bossIntent.charging ? (
            <>
              <div className="battle-tactics" role="group" aria-label={t('battle.tactic.choose')}>
                {(['guarded', 'force'] as const).map((tactic) => {
                  const profile = getBossTacticProfile(tactic);
                  return (
                    <button type="button" key={tactic} className="battle-tactic" aria-pressed={bossTactic === tactic} onClick={() => setBossTactic(tactic)}>
                      <strong>{t(`battle.tactic.${tactic}`, tactic)}</strong>
                      <span>{t(`battle.tactic.${tactic}Detail`, '', {
                        power: Math.round(profile.damageScale * 100),
                        counter: Math.round(profile.counterRatio * 100),
                      })}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
        </section>
      )}

      <div className="battle-menu-grid">
        {moveVisuals.map(({ m, i, sealed, locked, lv, hitLevel, pw, atCap, eff, link, moveBtnStyle, moveLevelBadgeStyle, moveProgressStyle }) => {
          const mastery = getSkillMastery(hitLevel);
          const multiplier = eff === 1 ? '' : ` ×${Number(eff.toFixed(2))}`;
          const fieldResponse = battlefieldResponse(battlefield, m.type, i, safeFieldMove, m.type2);
          const { fireTactic, fire: tactic, element, nature, response } = link;
          const cue = pve && !locked ? linkLabel(link, i, cursed, t) : '';
          const gain = nextCharge(chargeDisplay, Boolean(m.risky), pve && i === 0) - chargeDisplay;
          const fast = link.quickCharge && chargeDisplay + gain < ULTIMATE_COST;
          const rules = BALANCE_CONFIG.tactics;
          const personalityHit = personalityContext && !locked ? planPersonalityHit({
            ...personalityContext, battleMode, moveKey: personalityMoveKey(activeStarter, i), moveName: m.name,
            canVary,
          }) : null;
          return (
            <div className="battle-move-card" key={i} style={moveBtnStyle}>
            <button
              type="button"
              className={`battle-menu-btn ${locked ? 'is-locked' : ''}`}
              disabled={locked}
              onClick={() => handleMoveSelect(i, locked)}
            >
              {sealed && (
                <div className="move-sealed-mask">
                  <span className="move-sealed-text">
                    {t('battle.sealed', undefined, { turns: sealedTurns })}
                  </span>
                </div>
              )}
              <div className="move-name-row">
                <span className="move-icon"><SkillInk id={`${activeStarter.id}:${i}`} fallback={m.icon} /></span>
                <span className="move-name">{m.name}</span>
              </div>
              <div className="move-status-tags">
              {cue && <span className="move-badge move-link">{cue}</span>}
              {eff > 1 && <span className="move-badge move-badge-up">{t('battle.effect.up')}</span>}
              {eff < 1 && <span className="move-badge move-badge-down">{t('battle.effect.down')}</span>}
              {!locked && fieldResponse !== 'calm' && <div className={`move-field-hint is-${fieldResponse}`}>
                {t(`battle.field.short.${fieldResponse}`, fieldResponse)}
              </div>}
              {personalityHit && personalityHit.damageScale !== 1 && <div className={`move-personality-hint ${personalityHit.damageScale < 1 ? 'is-guarded' : 'is-opening'}`}>
                {t(`battle.personality.move.${personalityHit.feedback}`, '', {
                  percent: Math.round(Math.abs(personalityHit.damageScale - 1) * 100),
                })}
              </div>}
              {!locked && enemySkillContext && canDisruptEnemySkill(enemySkillContext.enemy, enemySkillContext.state, i, eff, battleMode) && <div className="move-personality-hint is-opening">{t('battle.enemySkill.breaker')}</div>}
              </div>
              <div className="move-desc-row">
                {t('battle.power')} <b className="move-power">{pw}</b>
                {multiplier}
                {m.risky && !sealed && <span className="move-energy">{locked
                  ? ` 🔒 ${chargeDisplay}/${ULTIMATE_COST}` : ` ⚡−${ULTIMATE_COST}`}</span>}
                {!locked && !m.risky && (gain > 1 || fast) && <span className="move-energy"> ⚡+{gain + Number(fast)}</span>}
                {battleMode !== 'pvp' && !m.risky && !atCap && lv > 1 && ' ↑'}
                {battleMode !== 'pvp' && atCap && ` ${t('battle.max')}`}
              </div>
              {battleMode !== 'pvp' && !m.risky && !atCap && (
                <div className="move-progress-track">
                  <div className="move-progress-fill" style={moveProgressStyle} />
                </div>
              )}
            </button>
            <InfoHint label={`${m.name} · ${t('ui.help.details', 'Details')}`} className="move-help">
              {sealed && <p>{t('battle.sealed', undefined, { turns: sealedTurns })}</p>}
              <p>{describeMoveForGrade(m, playerGrade, battleMode, t)}</p>
              {m.risky && <p>{t('battle.tactics.cost', '', { cost: ULTIMATE_COST })}</p>}
              {pve && i === 0 && <p>{t('battle.tactics.opener')}</p>}
              {battleMode !== 'pvp' && <p><span className={`move-badge move-badge-level ${atCap ? 'cap' : ''}`} style={moveLevelBadgeStyle}>Lv{lv}{hitLevel > lv && ` → ${hitLevel}`}</span>
                {' · '}{t('battle.power')} {pw}{multiplier}</p>}
              {!locked && fieldResponse !== 'calm' && <p>{t(`battle.field.move.${fieldResponse}`, fieldResponse)}</p>}
              {fireTactic ? <div className="move-tactic" data-ready={tactic.consumedStacks > 0 || undefined}>
                {t(`battle.tactics.move.${fireTactic}`, fireTactic, {
                  bonus: tactic.bonusDamage, stacks: tactic.consumedStacks,
                  add: fireTactic === 'kindle' ? BALANCE_CONFIG.tactics.fire.kindleStacks : BALANCE_CONFIG.tactics.fire.rushStacks,
                  expose: Math.round((BALANCE_CONFIG.tactics.exposedScale - 1) * 100),
                })}
              </div> : element ? <div className="move-tactic" data-ready={element.spent > 0 || element.dischargeDamage > 0 || undefined}>
                {t(`battle.tactics.${element.kind}.move.${i}`, '', {
                  stacks: element.spent, add: element.added, bonus: element.bonusDamage, max: element.max,
                  power: Math.round(element.powerScale * 100), discharge: element.dischargeDamage,
                  ward: element.wardBreak === 2 ? t('battle.tactics.twoLayers') : '',
                  control: element.guaranteedFreeze ? t('battle.tactics.freezeReady')
                    : t('battle.tactics.freezeAtMax'),
                })}
                {element.dischargeDamage > 0 && <strong> · {t('battle.tactics.dischargeReady', undefined, { damage: element.dischargeDamage })}</strong>}
              </div> : nature ? <div className="move-tactic" data-ready={nature.ready || undefined}>
                {t(`battle.tactics.${nature.kind}.move.${i}${nature.kind === 'grass' && nature.ready ? '.ready' : ''}`, '', {
                  heal: nature.heal, power: Math.round(nature.powerScale * 100),
                  multiplier: BALANCE_CONFIG.tactics.grass.openingHealScale,
                  expose: Math.round((BALANCE_CONFIG.tactics.exposedScale - 1) * 100),
                  shatter: Math.round((nature.shatterScale - 1) * 100),
                })}
              </div> : null}
              {pve && (activeStarter.id === 'lion' || activeStarter.id === 'wolf') &&
                <div className="move-tactic" data-ready={link.spendMark || undefined}>
                  {t(`battle.tactics.${activeStarter.id}.move.${i}`, '', {
                    bonus: i === 3 ? rules[activeStarter.id].finisher : rules[activeStarter.id].strike,
                  })}
                </div>}
              {pve && activeStarter.id === 'grass' && i === 1 && <p>{t('battle.tactics.plant', '', rules.roots)}</p>}
              {pve && activeStarter.id === 'grass' && i === 3 && <p>{t('battle.tactics.reap', '', rules.roots)}</p>}
              {pve && activeStarter.id === 'water' && i === 2 && <p>{t('battle.tactics.surf', '', { heal: rules.water.healPerStack })}</p>}
              {pve && fireTactic === 'detonate' && <p>{t('battle.tactics.scorch')}</p>}
              {response && <p>{t('battle.tactics.reaction', '', {
                name: t(`battle.tactics.response.${response}`),
                effect: [
                  rules.response[response].reduction && t('battle.tactics.reduce', '', { percent: Math.round(rules.response[response].reduction * 100) }),
                  rules.response[response].counter && t('battle.tactics.counter', '', { power: rules.response[response].counter }),
                ].filter(Boolean).join(' · '),
              })}</p>}
              {link.quickCharge && <p>{t('battle.tactics.quick')}</p>}
              {pve && <div className="move-mastery" data-mastery={mastery.tier}>
                <span className="move-mastery-pips" aria-hidden="true">{[1, 2, 3].map((tier) => <i key={tier} className={tier <= mastery.tier ? 'is-lit' : ''} />)}</span>
                <span>{t(`battle.skill.tier.${mastery.tier}`, 'Skill form')}</span>
                <span className="move-mastery-next">{mastery.nextLevel
                  ? t('battle.skill.next', undefined, { level: mastery.nextLevel })
                  : t('battle.skill.complete')}</span>
              </div>}
            </InfoHint>
            </div>
          );
        })}
      </div>

      <div className="battle-item-row" role="group" aria-label={t('a11y.battle.items')}>
        {BATTLE_ITEM_ORDER.map((itemId) => {
          const item = ITEM_CATALOG[itemId];
          const count = inventory[itemId] || 0;
          const disabled = battleMode === 'pvp' || count <= 0;
          const itemDisplayName = itemId === 'shield'
            ? specDefItemName
            : t(item.nameKey, item.nameFallback);
          const itemDisplayIcon = itemId === 'shield' ? '✨' : item.icon;
          return (
            <button
              key={itemId}
              className="battle-item-btn"
              onClick={() => handleUseItem(itemId)}
              disabled={disabled}
              aria-label={t('a11y.battle.useItem', undefined, {
                item: itemDisplayName,
              })}
            >
              <span className="battle-item-btn-icon">{itemDisplayIcon}</span>
              <span className="battle-item-btn-name">{itemDisplayName}</span>
              <span className="battle-item-btn-count">x{count}</span>
            </button>
          );
        })}
        {battleMode === 'pvp' && (
          <span className="battle-item-note">
            {t('battle.item.use.disabledPvpShort')}
          </span>
        )}
      </div>

      <div className="battle-util-row">
        {isCoopBattle && (
          <button className="battle-util-btn" onClick={onToggleCoopActive} disabled={!coopCanSwitch}>
            🔁 {coopUsingSub ? t('battle.coop.mainTurn') : t('battle.coop.subTurn')}
          </button>
        )}
        <button className="battle-util-btn" aria-label={t('a11y.battle.pause')} onClick={onTogglePause}>
          ⏸️ {t('battle.pause')}
        </button>
        <button className="battle-util-btn" aria-label={t('a11y.battle.settings')} onClick={onOpenSettings}>
          ⚙️ {t('battle.settings')}
        </button>
        <button className="battle-util-btn battle-util-btn-danger" aria-label={t('a11y.battle.run')} onClick={onQuitGame}>
          🏳️ {t('battle.run')}
        </button>
      </div>
    </div>
  );
});
