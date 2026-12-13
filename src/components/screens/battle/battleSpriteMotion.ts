import type { SpriteKey } from '../../../data/spriteProfiles.ts';
import { getSpriteAnimationAsset } from '../../../data/spriteAnimationAssets.ts';
import { VB_H, VB_W } from '../../../data/spriteProfiles.ts';
import { getCharacterSkillId, getSkillActorKeys } from '../../../utils/skillPresentation.ts';
import { getShadowWard } from '../../../utils/combatTactics.ts';
import type { UseBattleState, TacticalImpact } from '../../../types/battle.ts';

export type BattleSpriteClip = 'idle' | 'attack' | 'hurt' | 'brace' | 'charge' | 'defeat' | 'riposte' | 'rebound';

export type SpriteBodyMotion = 'grounded' | 'soft' | 'hover' | 'wing' | 'heavy';

/** Material and weight affect presentation only, never battle clocks or slot ownership. */
export function getSpriteBodyMotion(key: SpriteKey): SpriteBodyMotion {
  if (key === 'mire_toad') return 'soft';
  if (key === 'chain_wraith') return 'hover';
  if (key === 'manifold_demon') return 'hover';
  if (key === 'divergence_demon') return 'wing';
  if (key === 'nullity_demon') return 'heavy';
  if (key === 'night_bat' || key === 'thunder_raptor') return 'wing';
  if (key === 'crystal_crab') return 'heavy';
  if (key.startsWith('slime') || key === 'candy_monster' || key === 'mushroom') return 'soft';
  if (key.startsWith('ghost') || key === 'boss_sword_god') return 'hover';
  if (key === 'colorful_butterfly' || key === 'blue_butterfly') return 'wing';
  if (key === 'limit_knight' || key === 'topology_knight' || key === 'algebra_knight') return 'hover';
  if (key.startsWith('boss') || key.startsWith('golumn') || key.startsWith('dragon') || key === 'candy_knight') return 'heavy';
  return 'grounded';
}

/** Consume the physical slot's animation, never global phase or the active co-op role. */
export function resolveBattleSpriteClip(animation: string): { clip: BattleSpriteClip; durationMs: number } {
  const [name = '', duration = ''] = animation.trim().split(/\s+/);
  const parsed = /^(\d*\.?\d+)(ms|s)$/.exec(duration);
  const durationMs = parsed ? Math.max(1, Number(parsed[1]) * (parsed[2] === 's' ? 1000 : 1)) : 500;
  let clip: BattleSpriteClip = 'idle';
  if (name === 'attackLunge' || name === 'enemyAttackLunge' || name === 'enemySkillCast'
    || /^signature(?:Eruption|Wolf|Heavenfall|Sweep|Channel|Summon)(?:Finish|Follow)?$/.test(name)) clip = 'attack';
  else if (/^(?:player|enemy)(?:Fire|Grass|Water|Elec|Dark|Light|Steel|Ice)?Hit$/.test(name)) clip = 'hurt';
  else if (name === 'playerRiposte') clip = 'riposte';
  else if (name === 'enemyRebound') clip = 'rebound';
  else if (name === 'dodgeSlide' || name === 'enemyShieldPulse' || name === 'playerWard') clip = 'brace';
  else if (name === 'bossShake') clip = 'charge';
  else if (name === 'enemyDissolve' || name.startsWith('enemyDeath')) clip = 'defeat';
  return { clip, durationMs };
}

/** Anchor to the registered ground line, never the changing attack-frame bounds. */
export function getFootprint(profileKey: string | undefined, player: boolean) {
  const asset = getSpriteAnimationAsset(profileKey);
  if (!asset) return { x: 50, y: 92, width: 72, floating: false };
  const { art, frame, profile } = asset;
  const motion = getSpriteBodyMotion(profile.imgKey);
  const floating = motion === 'hover' || motion === 'wing';
  const [, top, , bottom] = art.bounds;
  const [left, right] = art.contact;
  const center = floating ? art.footX : (left + right) / 2;
  const offset = (frame.x + center * frame.scale) / VB_W - .5;
  const span = (right - left) * frame.scale / VB_W * 100;
  return {
    x: 50 + Math.max(-11, Math.min(11, offset * (floating ? 48 : 100))) * (player !== Boolean(profile.flip) ? -1 : 1),
    y: (frame.y + bottom * frame.scale) / VB_H * 100,
    width: Math.min(108, Math.max(62, span * 1.68, (bottom - top) * frame.scale * (floating ? .92 : 1.05))),
    floating,
  };
}

export type ActorLight = {
  mark?: 'seal' | 'stance' | 'frost' | 'frozen' | 'charging';
  response?: TacticalImpact['response'];
  pulse?: TacticalImpact['source'] | TacticalImpact['target'] | TacticalImpact['response'] | 'rebound';
  at?: number;
  color?: string;
  bounce?: string;
  full?: boolean;
  prepared?: boolean;
  skillId?: string;
  opening?: boolean;
  roots?: number;
  burn?: number;
  tide?: number;
  static?: number;
  ward?: number;
};

type LightState = Pick<UseBattleState, 'battleMode' | 'phase' | 'starter' | 'allySub' | 'enemy' | 'atkEffect'
  | 'tactics' | 'burnStack' | 'tideStack' | 'staticStack' | 'shattered' | 'frozen' | 'enemyExposed'
  | 'bossCharging' | 'shadowShieldCD' | 'pHp' | 'pHpSub' | 'eHp' | 'chargeReady' | 'selIdx'>;

export function getActorLights(s: LightState, subActive: boolean) {
  const lights: Record<'enemyMain' | 'enemySub' | 'playerMain' | 'playerSub', ActorLight> = {
    enemyMain: {}, enemySub: {}, playerMain: {}, playerSub: {},
  };
  const fx = s.atkEffect;
  const pve = s.battleMode !== 'pvp';
  if (pve && s.eHp > 0 && s.phase !== 'bossIntro') {
    const ward = getShadowWard(s.enemy?.id, s.battleMode, s.shadowShieldCD, s.eHp, s.enemy?.maxHp ?? 0);
    lights.enemyMain = {
      roots: s.tactics?.roots, burn: s.burnStack, static: s.staticStack,
      bounce: s.frozen || s.shattered ? 'ice' : s.burnStack || s.tactics?.response === 'scorch' ? 'fire'
        : s.staticStack ? 'electric' : s.tactics?.roots ? 'grass' : ward?.layers ? 'dark' : undefined,
      mark: s.frozen ? 'frozen' : s.shattered ? 'frost' : s.bossCharging ? 'charging' : undefined,
      opening: s.enemyExposed || ward?.open, ward: ward?.layers,
      response: s.tactics?.response === 'scorch' ? 'scorch' : undefined,
    };
    const selected = s.selIdx != null ? (subActive ? s.allySub : s.starter)?.moves?.[s.selIdx]?.type : undefined;
    const ally = (type: string, active: boolean): ActorLight => ({
      mark: type === 'steel' && s.tactics?.stance ? 'stance' : type === 'light' && s.tactics?.seal ? 'seal' : undefined,
      tide: type === 'water' ? s.tideStack : 0,
      bounce: (active && s.chargeReady) || (type === 'light' && s.tactics?.seal) ? 'light'
        : type === 'water' && s.tideStack ? 'water' : type === 'steel' && s.tactics?.stance ? 'steel' : undefined,
      response: s.tactics?.response === 'scorch' ? undefined : s.tactics?.response ?? undefined,
      full: active && s.chargeReady,
      prepared: active && s.phase === 'question',
      skillId: active && s.phase === 'question' && s.selIdx != null
        ? getCharacterSkillId((subActive ? s.allySub : s.starter)?.id, s.selIdx) : undefined,
      color: active && s.phase === 'question' ? selected ?? type : type,
    });
    if (s.starter && s.pHp > 0) lights.playerMain = ally(s.starter.type, !subActive);
    if (s.allySub && s.pHpSub > 0) lights.playerSub = ally(s.allySub.type, subActive);
  }
  if (!fx || fx.impact?.outcome === 'miss' || fx.impact?.outcome === 'blocked') return lights;
  const keys = getSkillActorKeys(fx);
  const source = lights[keys.source], target = lights[keys.target];
  if (!fx.impact) {
    source.prepared = true;
    source.skillId = fx.skillId;
    source.color = fx.type;
    return lights;
  }
  const action = pve ? fx.tactical : undefined;
  const incoming = fx.targetSide === 'player';
  const defense = action?.response;
  source.pulse = !incoming ? action?.source : action?.counter ? 'rebound' : defense === 'scorch' ? 'scorch' : undefined;
  target.pulse = !incoming ? action?.target : defense === 'aegis' ? 'aegis'
    : action?.counter === 'water' ? 'tide' : action?.counter || defense === 'riposte' ? 'riposte' : undefined;
  source.color = action?.counter ?? source.color;
  target.color = action?.counter ?? fx.type;
  source.at = target.at = fx.impact.at;
  return lights;
}
