import { useState, type CSSProperties } from 'react';
import MonsterSprite from './MonsterSprite';
import { getSpriteAnimationAsset } from '../../data/spriteAnimationAssets.ts';

type MonsterPortraitProps = {
  /** Sprite profile key (e.g. 'bossHydraSVG'); with a registered atlas the battle art is shown. */
  profileKey?: string;
  /** Legacy art, used when the form has no battle atlas yet. */
  svgStr: string;
  size: number;
  style?: CSSProperties;
  ariaLabel?: string;
  /** Purely visual (e.g. a silhouette layer): hidden from assistive tech. */
  decorative?: boolean;
};

/**
 * The monster exactly as it stands in battle (the atlas idle pose, same framing
 * as BattleSprite) but from a small single-pose image, so menus, the
 * encyclopedia and the map match the battlefield without loading full atlases.
 */
export default function MonsterPortrait({ profileKey, svgStr, size, style, ariaLabel, decorative = false }: MonsterPortraitProps) {
  const asset = getSpriteAnimationAsset(profileKey);
  const [failed, setFailed] = useState<string>();
  if (!asset || failed === asset.portrait) return <MonsterSprite svgStr={svgStr} size={size} style={style} ariaLabel={ariaLabel} decorative={decorative} />;
  const { frame } = asset;
  return (
    <div
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : ariaLabel || 'Monster sprite'}
      aria-hidden={decorative || undefined}
      data-sprite-art={asset.profile.imgKey}
      style={{ ...style, position: 'relative', display: 'block', width: size, height: (size * 100) / 120 }}
    >
      <span style={{ position: 'absolute', inset: 0, transform: asset.profile.flip ? 'scaleX(-1)' : undefined }}>
        <img key={asset.portrait} alt="" draggable={false} src={asset.portrait}
          onError={() => setFailed(asset.portrait)}
          style={{
            position: 'absolute',
            left: `${(frame.x / 120) * 100}%`,
            top: `${frame.y}%`,
            width: `${(frame.width / 120) * 100}%`,
            height: `${frame.height}%`,
            maxWidth: 'none',
          }}
        />
      </span>
    </div>
  );
}
