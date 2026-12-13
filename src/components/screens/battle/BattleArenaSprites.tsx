import { memo } from 'react';
import { preload } from 'react-dom';
import { TACTIC_SHEET, TACTIC_MATERIALS as materials, tacticPaint } from '../../effects/skillArtwork.ts';
import type { CSSProperties, RefObject } from 'react';
import type { EnemyVm } from '../../../types/battle';
import { BattleSprite } from './BattleSprite';
import { SkillInk } from '../../ui/SkillInk';
import type { BattleCoreStatic } from './buildBattleCore';
import type { resolveBattleSpriteAnimations } from '../../../utils/battleAnimations';
import AmbientParticles from '../../effects/AmbientParticles';
import { BOSS_SHARDS } from './battleShatter.ts';
import type { PersonalityCue } from '../../../data/enemyPersonalities.ts';
import { getFootprint, resolveBattleSpriteClip, type ActorLight, type getActorLights } from './battleSpriteMotion.ts';

type BattleArenaSpritesProps = {
  showHeavyFx: boolean;
  spriteProfiles: BattleCoreStatic['spriteProfiles'];
  spriteAnimations: ReturnType<typeof resolveBattleSpriteAnimations>;
  enemy: EnemyVm;
  starterType: string;
  showEnemySub: boolean;
  showAllySub: boolean;
  eSvg: string;
  pSvg: string;
  eSubSvg: string | null;
  pSubSvg: string | null;
  eSize: number;
  enemySubSize: number;
  mainPlayerSize: number;
  subPlayerSize: number;
  playerMainVisualScale: number;
  enemyMainVisualScale: number;
  enemySpriteRef: RefObject<HTMLDivElement | null>;
  playerSpriteRef: RefObject<HTMLDivElement | null>;
  playerSubSpriteRef?: RefObject<HTMLDivElement | null>;
  enemyMainSpriteStyle: CSSProperties;
  enemySubSpriteStyle: CSSProperties;
  lights: ReturnType<typeof getActorLights>;
  playerMainSpriteStyle: CSSProperties;
  playerSubSpriteStyle: CSSProperties;
  /** A defeated boss: after two white flashes the sprite breaks into shards. */
  enemyShatter?: boolean;
  enemyPersonalityPose?: PersonalityCue | null;
};

const FACING_MAIN_STYLE: CSSProperties = {
  // Keep a subtle inward-facing posture without touching outer attack/hit transforms.
  transform: 'translate3d(var(--battle-face-shift-main, -2px), 0, 0) rotate(var(--battle-face-tilt-main, -1.6deg))',
  transformOrigin: '50% 62%',
};

const FACING_SUB_STYLE: CSSProperties = {
  transform: 'translate3d(var(--battle-face-shift-sub, -1px), 0, 0) rotate(var(--battle-face-tilt-sub, -1deg))',
  transformOrigin: '50% 64%',
};

type Material = typeof materials[number];

function Pigment({ kind, depth = 1, beat, front }: {
  kind: Material; depth?: number; beat?: ActorLight['pulse']; front?: boolean;
}) {
  return <span className={beat ? 'foot-burst' : 'foot-rest'} data-material={kind} data-beat={beat}
    data-front={front || undefined} style={{
      ...tacticPaint(kind),
      '--depth': depth,
    } as CSSProperties} />;
}

function BattleFooting({ profile, player, light, animation }: {
  profile?: string; player: boolean; light: ActorLight; animation: string;
}) {
  const foot = getFootprint(profile, player);
  const { clip } = resolveBattleSpriteClip(animation);
  if (clip === 'defeat') return null;
  const { pulse, response, mark, roots = 0, burn = 0, tide = 0, static: sparks = 0, ward = 0, full, opening } = light;
  const guard = response === 'riposte' ? 'steel' : response === 'aegis' ? 'light' : response === 'tide' ? 'water' : undefined;
  const focus = light.prepared ? materials.find(kind => kind === light.color) : undefined;
  // Keep the planted braid visible independently, but never stack a pile of full-height effects.
  const base = guard || (mark === 'frost' || mark === 'frozen' ? 'ice'
    : mark === 'seal' ? 'light' : mark === 'stance' ? 'steel'
    : burn || response === 'scorch' ? 'fire' : sparks ? 'electric' : tide ? 'water'
    : ward || mark === 'charging' ? 'dark' : focus || (full ? 'light' : undefined));
  const depth = guard ? 1 : base === 'water' && tide ? .38 + .2 * tide
    : base === 'fire' && burn ? .36 + .12 * burn : base === 'electric' && sparks ? .4 + .3 * sparks
    : mark === 'frost' ? .53 : mark === 'frozen' ? 1 : ward && base === 'dark' ? .34 + .22 * ward
    : mark ? .78 : .58;
  const burst = pulse === 'harvest' || pulse === 'shed' || pulse === 'mend' ? 'grass'
    : pulse === 'shatter' || pulse === 'freeze' ? 'ice' : pulse === 'arc' || pulse === 'overload' ? 'electric'
    : pulse === 'detonate' || pulse === 'scorch' ? 'fire' : pulse === 'surge' || pulse === 'tide' ? 'water'
    : pulse === 'rebound' ? (light.color === 'water' ? 'water' : 'steel')
    : pulse === 'pierce' || pulse === 'riposte' || pulse === 'stance' ? 'steel' : 'light';
  const style = { left: `${foot.x}%`, top: `${foot.y}%`, width: `${foot.width}%` };
  const rootDepth = (.3 + .23 * roots) * (profile && /boss|darkLord/i.test(profile) ? .74 : 1);
  return <>
    <span aria-hidden="true" className="battle-foot" data-motion={clip} data-hover={foot.floating || undefined}
      data-ready={light.prepared || undefined} data-full={full || undefined} data-opening={opening || undefined}
      data-ink={base || (roots ? 'grass' : opening ? 'opening' : undefined)} style={style}>
      {base && <Pigment key={base} kind={base} depth={depth} />}
      {light.prepared && light.skillId && <span key={light.skillId} className="foot-cast"
        data-side={player ? 'player' : 'enemy'} data-release={clip === 'attack' || undefined}>
        <SkillInk id={light.skillId} />
      </span>}
      {roots > 0 && <Pigment kind="roots" depth={rootDepth} />}
      {pulse && <Pigment key={light.at} beat={pulse} kind={burst} />}
    </span>
    {roots > 0 && <span className="battle-root-braid" aria-hidden="true" style={style}>
      <Pigment kind="roots" depth={rootDepth} front />
    </span>}
  </>;
}

export const BattleArenaSprites = memo(function BattleArenaSprites({
  showHeavyFx,
  spriteProfiles,
  spriteAnimations,
  enemy,
  starterType,
  showEnemySub,
  showAllySub,
  eSvg,
  pSvg,
  eSubSvg,
  pSubSvg,
  eSize,
  enemySubSize,
  mainPlayerSize,
  subPlayerSize,
  playerMainVisualScale,
  enemyMainVisualScale,
  enemySpriteRef,
  playerSpriteRef,
  playerSubSpriteRef,
  enemyMainSpriteStyle,
  enemySubSpriteStyle,
  lights,
  playerMainSpriteStyle,
  playerSubSpriteStyle,
  enemyShatter = false,
  enemyPersonalityPose,
}: BattleArenaSpritesProps) {
  preload(TACTIC_SHEET, { as: 'image', fetchPriority: 'low' });
  const footing = (slot: keyof typeof lights) => <BattleFooting light={lights[slot]}
    profile={spriteProfiles[slot]} player={slot.startsWith('player')} animation={spriteAnimations[slot]} />;

  return (
    <>
      {/* Enemy sprite */}
      <div ref={enemySpriteRef} className="battle-sprite-anchor" style={enemyMainSpriteStyle}>
        {footing('enemyMain')}
        <div className={`battle-sprite-enemy-main${enemyShatter ? ' is-shattering' : ''}`}>
          <div className="battle-sprite-core battle-sprite-core-main battle-sprite-core-enemy" data-personality-pose={enemyPersonalityPose || undefined}>
            <BattleSprite profileKey={spriteProfiles.enemyMain} animation={spriteAnimations.enemyMain}
              light={lights.enemyMain} svgStr={eSvg} size={eSize} style={FACING_MAIN_STYLE} />
          </div>
          {enemyShatter && BOSS_SHARDS.map((shard, index) => (
            <div key={index} className="battle-enemy-shard" aria-hidden="true" style={{
              clipPath: shard.clip,
              '--shard-dx': `${shard.dx}%`,
              '--shard-dy': `${shard.dy}%`,
              '--shard-rot': `${shard.rotate}deg`,
              '--shard-delay': `${shard.delay}s`,
            } as CSSProperties}>
              <div className="battle-sprite-core battle-sprite-core-enemy">
                <BattleSprite profileKey={spriteProfiles.enemyMain} animation={spriteAnimations.enemyMain}
                  svgStr={eSvg} size={eSize} style={FACING_MAIN_STYLE} />
              </div>
            </div>
          ))}
          {showHeavyFx && !enemyShatter && !lights.enemyMain.pulse && (
            <AmbientParticles
              type={enemy.mType || 'grass'}
              type2={enemy.mType2}
              size={eSize}
              visualScale={enemyMainVisualScale}
              seed={`e-${enemy.id}`}
            />
          )}
        </div>
      </div>
      {showEnemySub && eSubSvg && (
        <div className="battle-sprite-anchor" style={enemySubSpriteStyle}>
          {footing('enemySub')}
          <div className="battle-sprite-enemy-sub">
            <div className="battle-sprite-core battle-sprite-core-sub battle-sprite-core-enemy">
              <BattleSprite profileKey={spriteProfiles.enemySub} animation={spriteAnimations.enemySub}
                light={lights.enemySub} svgStr={eSubSvg} size={enemySubSize} style={FACING_SUB_STYLE} />
            </div>
          </div>
        </div>
      )}

      {/* Player sprite */}
      <div ref={playerSpriteRef} className="battle-sprite-anchor" style={playerMainSpriteStyle}>
        {footing('playerMain')}
        <div className="battle-sprite-player-main">
          <div className="battle-sprite-core battle-sprite-core-main battle-sprite-core-player">
            <BattleSprite profileKey={spriteProfiles.playerMain} animation={spriteAnimations.playerMain}
              light={lights.playerMain} svgStr={pSvg} size={mainPlayerSize} style={FACING_MAIN_STYLE} />
          </div>
          {showHeavyFx && !lights.playerMain.pulse && (
            <AmbientParticles
              type={starterType || 'grass'}
              size={mainPlayerSize}
              visualScale={playerMainVisualScale}
              seed={`p-${starterType}`}
              count={5}
            />
          )}
        </div>
      </div>
      {showAllySub && pSubSvg && (
        <div ref={playerSubSpriteRef} className="battle-sprite-anchor" style={playerSubSpriteStyle}>
          {footing('playerSub')}
          <div className="battle-sprite-player-sub">
            <div className="battle-sprite-core battle-sprite-core-sub battle-sprite-core-player">
              <BattleSprite profileKey={spriteProfiles.playerSub} animation={spriteAnimations.playerSub}
                light={lights.playerSub} svgStr={pSubSvg} size={subPlayerSize} style={FACING_SUB_STYLE} />
            </div>
          </div>
        </div>
      )}
    </>
  );
});
