import { memo, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { getSpriteAnimationAsset } from '../../../data/spriteAnimationAssets.ts';
import MonsterSprite from '../../ui/MonsterSprite';
import MonsterPortrait from '../../ui/MonsterPortrait';
import { getSpriteBodyMotion, resolveBattleSpriteClip, type ActorLight } from './battleSpriteMotion.ts';
import { battleSpritePreloader, isBattleAtlas } from '../../../utils/battleSpritePreload.ts';
import './BattleSprite.css';

type BattleSpriteProps = {
  profileKey?: string;
  svgStr: string;
  size: number;
  style?: CSSProperties;
  animation: string;
  light?: ActorLight;
};

type AtlasProps = BattleSpriteProps & {
  asset: NonNullable<ReturnType<typeof getSpriteAnimationAsset>>;
};

function AtlasSprite({ asset, profileKey, svgStr, size, style, animation, light }: AtlasProps) {
  const [status, setStatus] = useState<'pending' | 'shown' | 'failed'>('pending');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const release = battleSpritePreloader.subscribe(asset.src, () => {});
    void battleSpritePreloader.load(asset.src);
    return release;
  }, [asset.src, attempt]);
  useEffect(() => {
    if (status !== 'failed') return;
    const retry = () => {
      if (document.hidden) return;
      setStatus('pending');
      setAttempt(n => n + 1);
    };
    const timer = attempt < 2 ? window.setTimeout(retry, attempt ? 1800 : 350) : undefined;
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [attempt, status]);

  // The mounted image owns readiness. A speculative decode can outlive a browser cache entry.
  const ready = status === 'shown';
  const { frame } = asset;
  const { clip, durationMs } = resolveBattleSpriteClip(animation);
  const duration = clip === 'idle' ? 'var(--art-idle-period)' : `${durationMs}ms`;
  const glint = light?.pulse || (light?.at != null && clip === 'hurt' ? 'hit' : undefined);
  return <div className="battle-art-sprite" role="img" aria-label="Monster sprite"
    data-ink={glint ? (glint === 'rebound' || glint === 'hit' ? light?.color : glint) : light?.bounce}
    data-bounce={light?.bounce && !glint && clip === 'idle' || undefined}
    data-glint={glint} data-focus={light?.prepared && clip === 'idle' || undefined}
    data-stance={light?.mark}
    data-sprite-art={asset.profile.imgKey} data-clip={clip}
    data-cast={animation.startsWith('signature') ? animation.split(' ')[0] : undefined}
    data-body-motion={getSpriteBodyMotion(asset.profile.imgKey)}
    data-expression={asset.art.idleExpression || undefined} data-still={animation === 'none' || undefined}
    style={{ ...style, width: size, height: size * 100 / 120 }}>
    {!ready && <MonsterPortrait profileKey={profileKey} svgStr={svgStr} size={size} decorative />}
    <span className="battle-art-facing" style={{ visibility: ready ? 'visible' : 'hidden',
      transform: asset.profile.flip ? 'scaleX(-1)' : undefined }}>
      <span className="battle-art-body" style={{
        left: `${frame.x / 120 * 100}%`, top: `${frame.y}%`,
        width: `${frame.width / 120 * 100}%`, height: `${frame.height}%`,
        transformOrigin: `${asset.art.footX / 512 * 100}% ${368 / 384 * 100}%`,
        animationDuration: duration,
      }}>
        <span className="battle-art-atlas" style={{
          '--actor-sheet': `url("${asset.src}")`, animationDuration: duration,
        } as CSSProperties}>
          <img key={attempt} src={asset.src} alt="" draggable={false} fetchPriority="high" decoding="sync"
            onLoad={event => setStatus(isBattleAtlas(event.currentTarget) ? 'shown' : 'failed')}
            onError={() => setStatus('failed')} />
        </span>
      </span>
    </span>
  </div>;
}

export const BattleSprite = memo(function BattleSprite(props: BattleSpriteProps) {
  const asset = getSpriteAnimationAsset(props.profileKey);
  return asset
    ? <AtlasSprite key={asset.src} {...props} asset={asset} />
    : <MonsterSprite svgStr={props.svgStr} size={props.size} style={props.style} />;
});
