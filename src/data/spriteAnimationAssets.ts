import { getProfile, VB_H, VB_W } from './spriteProfiles.ts';
import type { SpriteKey, SpriteProfile } from './spriteProfiles.ts';

export type SpriteAnimationAsset = {
  file: string;
  footX: number;
  /** First cell, opaque contact span (alpha >= 140, rows 330..367). Not the animation pivot. */
  contact: readonly [number, number];
  hit: { x: number; y: number };
  mouth?: { x: number; y: number };
  /** Only enable for reviewed, closely registered idle/inhale drawings. */
  idleExpression?: boolean;
  /** Union of all eight silhouettes, not the current pose's bounds. */
  bounds: readonly [number, number, number, number];
};

export const SPRITE_ATLAS = { width: 512, height: 384, columns: 4, rows: 2 } as const;
export const SPRITE_ANIMATION_ASSETS = {
  divergence_demon: { file: 'divergence-demon-v1.webp', footX: 237, contact: [176, 312], hit: { x: 237, y: 220 }, bounds: [88, 97, 424, 368] },
  manifold_demon: { file: 'manifold-demon-v1.webp', footX: 254, contact: [224, 293], hit: { x: 254, y: 220 }, bounds: [71, 17, 442, 368] },
  nullity_demon: { file: 'nullity-demon-v1.webp', footX: 228, contact: [183, 367], hit: { x: 228, y: 220 }, bounds: [57, 17, 456, 368] },
  venom_mantis: { file: 'venom-mantis-v1.webp', footX: 286, contact: [164, 382], hit: { x: 256, y: 216 }, bounds: [70, 63, 441, 368] },
  mire_toad: { file: 'mire-toad-v1.webp', footX: 264, contact: [138, 405], hit: { x: 256, y: 229 }, bounds: [15, 90, 498, 368] },
  night_bat: { file: 'night-bat-v1.webp', footX: 309, contact: [141, 431], hit: { x: 256, y: 230 }, bounds: [14, 91, 497, 368] },
  chain_wraith: { file: 'chain-wraith-v1.webp', footX: 209, contact: [154, 367], hit: { x: 256, y: 214 }, bounds: [16, 59, 497, 368] },
  thunder_raptor: { file: 'thunder-raptor-v1.webp', footX: 298, contact: [118, 401], hit: { x: 256, y: 201 }, bounds: [52, 33, 460, 368] },
  crystal_crab: { file: 'crystal-crab-v1.webp', footX: 226, contact: [39, 313], hit: { x: 256, y: 252 }, bounds: [14, 136, 497, 368] },
  dream_weaver: { file: 'dream-weaver-v1.webp', footX: 354, contact: [215, 380], hit: { x: 256, y: 223 }, bounds: [15, 77, 497, 368] },
  limit_knight: {
    file: 'limit-knight-v1.webp', footX: 217, contact: [197, 279], hit: { x: 217, y: 220 },
    bounds: [14, 30, 497, 368],
  },
  topology_knight: {
    file: 'topology-knight-v1.webp', footX: 237, contact: [59, 308], hit: { x: 237, y: 220 },
    bounds: [28, 16, 485, 368],
  },
  algebra_knight: {
    file: 'algebra-knight-v1.webp', footX: 227, contact: [55, 330], hit: { x: 227, y: 220 },
    bounds: [41, 16, 471, 368],
  },
  blue_butterfly: {
    file: 'blue-butterfly-v1.webp', footX: 322, contact: [172, 420], hit: { x: 322, y: 225 },
    bounds: [16, 16, 493, 368],
  },
  player_fire0: {
    file: 'fire-hatchling-v2.webp', footX: 301, contact: [166, 330], hit: { x: 255, y: 248 }, idleExpression: true,
    bounds: [14, 51, 499, 368],
  },
  player_fire1: {
    file: 'player-fire1-refined-v2.webp', footX: 312, contact: [132, 343], hit: { x: 254, y: 231 },
    bounds: [14, 29, 498, 368],
  },
  player_fire2: {
    file: 'player-fire2-refined-v2.webp', footX: 291, contact: [127, 343], hit: { x: 246, y: 209 },
    bounds: [24, 16, 488, 368],
  },
  player_wolf0: {
    file: 'player-wolf0-refined-v2.webp', footX: 383, contact: [133, 411], hit: { x: 256, y: 211 },
    bounds: [15, 21, 497, 368],
  },
  player_wolf1: {
    file: 'player-wolf1-refined-v2.webp', footX: 306, contact: [109, 324], hit: { x: 254, y: 258 },
    bounds: [14, 111, 498, 368],
  },
  player_wolf2: {
    file: 'player-wolf2-refined-v2.webp', footX: 379, contact: [109, 402], hit: { x: 252, y: 215 },
    bounds: [59, 78, 453, 368],
  },
  boss_crazy_dragon: {
    file: 'boss-crazy-dragon-refined-v2.webp', footX: 148, contact: [67, 420], hit: { x: 289, y: 236 }, mouth: { x: 453, y: 189 },
    bounds: [27, 54, 485, 368],
  },
  boss: {
    file: 'boss-refined-v2.webp', footX: 325, contact: [119, 369], hit: { x: 256, y: 246 }, mouth: { x: 65, y: 252 },
    bounds: [14, 96, 498, 368],
  },
  boss_2nd_phase: {
    file: 'boss-2nd-phase-refined-v2.webp', footX: 341, contact: [86, 408], hit: { x: 257, y: 230 }, mouth: { x: 73, y: 266 },
    bounds: [35, 60, 478, 368],
  },
  boss_hydra: {
    file: 'boss-hydra-refined-v2.webp', footX: 308, contact: [87, 327], hit: { x: 257, y: 232 },
    bounds: [14, 67, 498, 368],
  },
  boss_sword_god: {
    file: 'boss-sword-god-refined-v2.webp', footX: 308, contact: [141, 341], hit: { x: 256, y: 228 },
    bounds: [14, 56, 497, 368],
  },
  player_water0: {
    file: 'player-water0-refined-v2.webp', footX: 293, contact: [147, 324], hit: { x: 256, y: 212 },
    bounds: [15, 21, 497, 368],
  },
  player_water1: {
    file: 'player-water1-refined-v2.webp', footX: 286, contact: [140, 312], hit: { x: 256, y: 228 },
    bounds: [14, 58, 498, 368],
  },
  player_water2: {
    file: 'player-water2-refined-v2.webp', footX: 244, contact: [115, 304], hit: { x: 256, y: 247 },
    bounds: [14, 100, 497, 368],
  },
  player_grass0: {
    file: 'player-grass0-refined-v2.webp', footX: 294, contact: [146, 332], hit: { x: 257, y: 222 },
    bounds: [14, 45, 498, 368],
  },
  player_grass1: {
    file: 'player-grass1-refined-v2.webp', footX: 270, contact: [115, 298], hit: { x: 257, y: 227 },
    bounds: [15, 56, 498, 368],
  },
  player_grass2: {
    file: 'player-grass2-refined-v2.webp', footX: 267, contact: [134, 365], hit: { x: 256, y: 236 },
    bounds: [15, 76, 497, 368],
  },
  player_electric0: {
    file: 'player-electric0-refined-v2.webp', footX: 307, contact: [158, 371], hit: { x: 258, y: 210 },
    bounds: [17, 17, 498, 368],
  },
  player_electric1: {
    file: 'player-electric1-refined-v2.webp', footX: 288, contact: [111, 322], hit: { x: 255, y: 221 },
    bounds: [14, 41, 496, 368],
  },
  player_electric2: {
    file: 'player-electric2-refined-v2.webp', footX: 289, contact: [137, 355], hit: { x: 257, y: 231 },
    bounds: [14, 63, 499, 368],
  },
  player_lion0: {
    file: 'player-lion0-refined-v2.webp', footX: 306, contact: [92, 329], hit: { x: 256, y: 254 },
    bounds: [14, 114, 497, 368],
  },
  player_lion1: {
    file: 'player-lion1-refined-v2.webp', footX: 325, contact: [102, 347], hit: { x: 255, y: 246 },
    bounds: [14, 96, 496, 368],
  },
  player_lion2: {
    file: 'player-lion2-refined-v2.webp', footX: 287, contact: [90, 311], hit: { x: 257, y: 260 },
    bounds: [15, 127, 499, 368],
  },
  player_tiger0: {
    file: 'player-tiger0-refined-v2.webp', footX: 271, contact: [119, 299], hit: { x: 256, y: 240 },
    bounds: [14, 82, 498, 368],
  },
  player_tiger1: {
    file: 'player-tiger1-refined-v2.webp', footX: 327, contact: [102, 343], hit: { x: 257, y: 259 },
    bounds: [14, 124, 498, 368],
  },
  player_tiger2: {
    file: 'player-tiger2-refined-v2.webp', footX: 321, contact: [49, 340], hit: { x: 257, y: 254 },
    bounds: [19, 113, 494, 368],
  },
  slime: {
    file: 'slime-refined-v2.webp', footX: 236, contact: [107, 360], hit: { x: 256, y: 211 },
    bounds: [57, 20, 454, 368],
  },
  slime_fire: {
    file: 'slime-fire-refined-v2.webp', footX: 254, contact: [133, 380], hit: { x: 256, y: 210 },
    bounds: [70, 17, 442, 368],
  },
  slime_water: {
    file: 'slime-water-refined-v2.webp', footX: 212, contact: [89, 341], hit: { x: 256, y: 221 },
    bounds: [48, 42, 464, 368],
  },
  slime_electric: {
    file: 'slime-electric-refined-v2.webp', footX: 291, contact: [170, 418], hit: { x: 257, y: 229 },
    bounds: [41, 58, 472, 368],
  },
  slime_dark: {
    file: 'slime-dark-refined-v2.webp', footX: 266, contact: [128, 400], hit: { x: 256, y: 216 },
    bounds: [47, 29, 464, 368],
  },
  slime_steel: {
    file: 'slime-steel-refined-v2.webp', footX: 256, contact: [122, 390], hit: { x: 255, y: 233 },
    bounds: [52, 68, 457, 368],
  },
  slime_evolved: {
    file: 'slime-evolved-refined-v2.webp', footX: 320, contact: [124, 355], hit: { x: 256, y: 212 },
    bounds: [15, 21, 496, 368],
  },
  slime_electric_evolved: {
    file: 'slime-electric-evolved-refined-v2.webp', footX: 339, contact: [147, 394], hit: { x: 256, y: 210 },
    bounds: [37, 17, 475, 368],
  },
  slime_fire_evolved: {
    file: 'slime-fire-evolved-refined-v2.webp', footX: 322, contact: [143, 390], hit: { x: 256, y: 213 },
    bounds: [14, 22, 497, 368],
  },
  slime_water_evolved: {
    file: 'slime-water-evolved-refined-v2.webp', footX: 313, contact: [134, 358], hit: { x: 256, y: 222 },
    bounds: [15, 44, 497, 368],
  },
  slime_steel_evolved: {
    file: 'slime-steel-evolved-refined-v2.webp', footX: 341, contact: [133, 416], hit: { x: 256, y: 210 },
    bounds: [20, 16, 491, 368],
  },
  slime_dark_evolved: {
    file: 'slime-dark-evolved-refined-v2.webp', footX: 320, contact: [154, 391], hit: { x: 256, y: 226 },
    bounds: [14, 53, 497, 368],
  },
  fire: {
    file: 'fire-refined-v2.webp', footX: 343, contact: [105, 368], hit: { x: 257, y: 251 },
    bounds: [15, 108, 498, 368],
  },
  fire_evolved: {
    file: 'fire-evolved-refined-v2.webp', footX: 349, contact: [154, 377], hit: { x: 256, y: 226 },
    bounds: [15, 52, 497, 368],
  },
  dragon: {
    file: 'dragon-refined-v2.webp', footX: 253, contact: [129, 318], hit: { x: 256, y: 227 },
    bounds: [14, 56, 498, 368],
  },
  dragon_evolved: {
    file: 'dragon-evolved-refined-v2.webp', footX: 275, contact: [140, 296], hit: { x: 256, y: 241 },
    bounds: [14, 86, 498, 368],
  },
  ghost: {
    file: 'ghost-v2.webp', footX: 302, contact: [193, 410], hit: { x: 256, y: 225 }, idleExpression: true,
    bounds: [25, 17, 487, 368],
  },
  ghost_evolved: {
    file: 'ghost-evolved-refined-v2.webp', footX: 327, contact: [190, 410], hit: { x: 256, y: 222 },
    bounds: [14, 44, 498, 368],
  },
  ghost_lantern: {
    file: 'ghost-lantern-refined-v2.webp', footX: 269, contact: [215, 319], hit: { x: 256, y: 210 },
    bounds: [26, 17, 486, 368],
  },
  mushroom: {
    file: 'mushroom-refined-v2.webp', footX: 316, contact: [178, 385], hit: { x: 256, y: 252 },
    bounds: [38, 111, 474, 368],
  },
  golumn: {
    file: 'golumn-refined-v2.webp', footX: 335, contact: [161, 366], hit: { x: 256, y: 248 },
    bounds: [14, 101, 497, 368],
  },
  golumn_mud: {
    file: 'golumn-mud-refined-v2.webp', footX: 355, contact: [151, 395], hit: { x: 256, y: 217 },
    bounds: [14, 32, 498, 368],
  },
  candy_knight: {
    file: 'candy-knight-refined-v2.webp', footX: 401, contact: [91, 419], hit: { x: 256, y: 241 },
    bounds: [15, 87, 497, 368],
  },
  candy_monster: {
    file: 'candy-monster-refined-v2.webp', footX: 293, contact: [159, 336], hit: { x: 257, y: 236 },
    bounds: [14, 75, 498, 368],
  },
  colorful_butterfly: {
    file: 'colorful-butterfly-refined-v2.webp', footX: 301, contact: [203, 452], hit: { x: 256, y: 212 },
    bounds: [14, 21, 497, 368],
  },
} as const satisfies Record<SpriteKey, SpriteAnimationAsset>;

const registry: Record<SpriteKey, SpriteAnimationAsset> = SPRITE_ANIMATION_ASSETS;
const BASE = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
type ResolvedSpriteAsset = {
  profile: SpriteProfile;
  art: SpriteAnimationAsset;
  src: string;
  portrait: string;
  frame: ReturnType<typeof fitSpriteAtlas>;
};
const resolvedAssets = new Map<string, ResolvedSpriteAsset>();
const portraitBySheet = new Map<string, string>();

export function getBattlePortraitForSheet(src: string) {
  return portraitBySheet.get(src);
}

export function getSpriteAnimationAsset(profileKey?: string) {
  const cached = profileKey ? resolvedAssets.get(profileKey) : undefined;
  if (cached) return cached;
  const profile = profileKey ? getProfile(profileKey) : undefined;
  const art = profile ? registry[profile.imgKey] : undefined;
  if (!profile || !art || !profileKey) return null;
  const asset = {
    profile,
    art,
    src: `${BASE}sprites/visual-pilot/${art.file}`,
    /** Idle pose alone (cell 0), small: for menus, the encyclopedia and the map. */
    portrait: `${BASE}sprites/portraits/${art.file}`,
    frame: fitSpriteAtlas(profile, art),
  };
  // Static metadata only, bounded by the registry; no decoded images are retained here.
  resolvedAssets.set(profileKey, asset);
  portraitBySheet.set(asset.src, asset.portrait);
  return asset;
}

export function getSpriteAtlasEnvelope(profile: SpriteProfile) {
  const scale = Math.min(VB_W * (1 - 2 * profile.safePad) / profile.natW,
    VB_H * (1 - 2 * profile.safePad) / profile.natH);
  return {
    // The new sword poses are landscape compositions, not the old narrow portrait.
    // Widen the battle-only envelope; height and fallback portraits stay unchanged.
    width: profile.imgKey === 'boss_sword_god' ? VB_W * (1 - 2 * profile.safePad) : Math.round(profile.natW * scale),
    height: Math.round(profile.natH * scale),
  };
}

/** Fit the union once: no pose-dependent zoom or foot-baseline changes. */
export function fitSpriteAtlas(profile: SpriteProfile, art: SpriteAnimationAsset) {
  const { width, height } = getSpriteAtlasEnvelope(profile);
  const [left, top, right, bottom] = art.bounds;
  const scale = Math.min(width / (right - left), height / (bottom - top));
  return {
    x: VB_W / 2 - (left + right) / 2 * scale,
    y: Math.round((VB_H - height) / 2) + height - bottom * scale,
    width: SPRITE_ATLAS.width * scale,
    height: SPRITE_ATLAS.height * scale,
    scale,
  };
}

export function getSpritePosePosition(index: number): string {
  const frame = Number.isInteger(index) && index >= 0 && index < 8 ? index : 0;
  return `${frame % 4 / 3 * 100}% ${Math.floor(frame / 4) * 100}%`;
}

/** The reviewed strike-pose mouth uses the same fixed atlas fit as the actor. */
export function getSpriteMouthAnchor(profileKey: string | undefined,
  placement: { cx: number; cy: number; width: number; height: number }, mirrored = false) {
  const asset = getSpriteAnimationAsset(profileKey);
  if (!asset?.art.mouth) return undefined;
  const { frame, art, profile } = asset;
  const x = (frame.x + art.mouth!.x * frame.scale) / VB_W - .5;
  const y = (frame.y + art.mouth!.y * frame.scale) / VB_H - .5;
  return { cx: placement.cx + x * placement.width * (mirrored !== Boolean(profile.flip) ? -1 : 1),
    cy: placement.cy + y * placement.height };
}
