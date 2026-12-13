export type SkillPigment = 'ember' | 'tide' | 'leaf' | 'root' | 'lightning' | 'ice' | 'stone' | 'mud'
  | 'venom' | 'spore' | 'wisp' | 'chain' | 'serpent' | 'feather' | 'sword' | 'claw' | 'moon'
  | 'butterfly' | 'candy' | 'calculus' | 'knot' | 'matrix' | 'rift' | 'slime' | 'engine' | 'solar' | 'umbral';
export type SkillAction = 'orb' | 'surge' | 'meteor' | 'ripple' | 'vortex' | 'cut' | 'cross' | 'claws'
  | 'sprout' | 'vine' | 'swarm' | 'bolt' | 'thunder' | 'chain' | 'serpents' | 'cage' | 'breath'
  | 'rift' | 'mirror' | 'rain' | 'blades' | 'halo' | 'knot' | 'matrix' | 'vector' | 'drain'
  | 'weave' | 'clamp' | 'bloom';
export type MetalFinish = 'steel' | 'gilded';
export type SkillRadiance = 'cinder' | 'fold' | 'null' | 'integral' | 'orbit' | 'axiom';
export type SkillChoreography = { pigment: SkillPigment; action: SkillAction; density: number; finish?: MetalFinish; radiance?: SkillRadiance };

// Material identity is move-specific: crystal swords and dream ribbons are not metal.
const METAL_FINISHES: Readonly<Record<string, MetalFinish>> = {
  'wolf:0': 'steel', 'wolf:1': 'steel', 'wolf:2': 'steel', 'wolf:3': 'steel',
  'monster:slime_shard': 'steel', 'monster:slime_forge': 'steel',
  'monster:dragon': 'steel', 'monster:dragon_cannon': 'steel',
  'topology_knight:0': 'steel', 'topology_knight:1': 'steel', 'topology_knight:2': 'steel',
  'manifold_demon:0': 'gilded', 'nullity_demon:0': 'steel',
  'boss_sword_god:0': 'gilded', 'boss_sword_god:1': 'gilded', 'boss_sword_god:3': 'gilded',
};
export const METAL_SKILL_IDS = Object.keys(METAL_FINISHES);
export function getMetalFinish(id?: string): MetalFinish | undefined {
  return id && Object.hasOwn(METAL_FINISHES, id) ? METAL_FINISHES[id] : undefined;
}

// Named recipes share material work, not a universal projectile with a different color.
// The five signature recipes and water:2 deliberately keep their dedicated renderers.
const GROUPS: readonly [SkillPigment, SkillAction, number, string][] = [
  ['calculus', 'cut', 2, 'divergence_demon:0'],
  ['ember', 'meteor', 3, 'divergence_demon:1'],
  ['ember', 'sprout', 3, 'divergence_demon:2'],
  ['knot', 'cut', 2, 'manifold_demon:0'],
  ['knot', 'cage', 2, 'manifold_demon:1'],
  ['rift', 'weave', 3, 'manifold_demon:2'],
  ['matrix', 'vector', 2, 'nullity_demon:0'],
  ['matrix', 'matrix', 3, 'nullity_demon:1'],
  ['rift', 'rift', 3, 'nullity_demon:2'],
  ['claw', 'claws', 1, 'enemy:basic monster:dragon'],
  ['umbral', 'claws', 2, 'boss:0'],
  ['umbral', 'vortex', 3, 'boss:1'],
  ['umbral', 'breath', 3, 'boss:2'],
  ['umbral', 'thunder', 3, 'boss:3'],
  ['ember', 'orb', 1, 'fire:0 monster:slime_flare'],
  ['ember', 'surge', 1, 'fire:1'],
  ['ember', 'meteor', 3, 'fire:3 monster:fire_rain'],
  ['ember', 'sprout', 3, 'monster:slime_eruption'],
  ['ember', 'breath', 3, 'boss_crazy_dragon:2 monster:fire'],
  ['tide', 'orb', 3, 'water:0'],
  ['tide', 'ripple', 2, 'water:1 monster:slime_pressure'],
  ['tide', 'vortex', 3, 'water:3'],
  ['leaf', 'cut', 1, 'grass:0'],
  ['root', 'vine', 1, 'grass:1'],
  ['leaf', 'swarm', 3, 'grass:2'],
  ['root', 'sprout', 3, 'grass:3 monster:slime_canopy'],
  ['lightning', 'orb', 1, 'electric:0 monster:slime_spark'],
  ['lightning', 'bolt', 1, 'electric:1 monster:slime_thunder'],
  ['lightning', 'thunder', 3, 'electric:2'],
  ['lightning', 'chain', 3, 'electric:3'],
  ['solar', 'claws', 1, 'lion:0'],
  ['solar', 'ripple', 2, 'lion:1'],
  ['solar', 'surge', 2, 'lion:2'],
  ['solar', 'vortex', 3, 'lion:3'],
  ['sword', 'blades', 3, 'wolf:3'],
  ['ice', 'orb', 1, 'tiger:0'],
  ['ice', 'mirror', 2, 'tiger:1'],
  ['ice', 'claws', 3, 'tiger:2'],
  ['ice', 'rain', 3, 'tiger:3'],
  ['serpent', 'claws', 3, 'boss_hydra:0'],
  ['venom', 'ripple', 2, 'boss_hydra:1'],
  ['serpent', 'serpents', 3, 'boss_hydra:2'],
  ['serpent', 'sprout', 3, 'boss_hydra:3'],
  ['claw', 'cross', 2, 'boss_crazy_dragon:0'],
  ['feather', 'surge', 2, 'boss_crazy_dragon:1 monster:thunder_dive'],
  ['feather', 'rain', 3, 'boss_crazy_dragon:3 monster:eclipse_wings monster:storm_feathers'],
  ['sword', 'cut', 1, 'boss_sword_god:0'],
  ['sword', 'halo', 3, 'boss_sword_god:1'],
  ['rift', 'rift', 3, 'boss_sword_god:2 algebra_knight:2 monster:slime_abyss'],
  ['calculus', 'cut', 1, 'limit_knight:0'],
  ['sword', 'rain', 3, 'limit_knight:1 monster:candy_rain'],
  ['calculus', 'halo', 3, 'limit_knight:2'],
  ['knot', 'cut', 1, 'topology_knight:0'],
  ['knot', 'knot', 2, 'topology_knight:1'],
  ['knot', 'halo', 3, 'topology_knight:2'],
  ['matrix', 'vector', 1, 'algebra_knight:0'],
  ['matrix', 'matrix', 3, 'algebra_knight:1'],
  ['moon', 'orb', 1, 'blue_butterfly:0'],
  ['butterfly', 'swarm', 2, 'blue_butterfly:1 monster:colorful_butterfly'],
  ['moon', 'rain', 3, 'blue_butterfly:2'],
  ['venom', 'cut', 2, 'monster:venom_scythe'],
  ['venom', 'cross', 2, 'monster:venom_cross'],
  ['venom', 'bloom', 2, 'monster:lotus_breath'],
  ['venom', 'ripple', 3, 'monster:mire_tide'],
  ['moon', 'drain', 2, 'monster:moon_siphon'],
  ['chain', 'chain', 1, 'monster:shackle_lash'],
  ['chain', 'cage', 3, 'monster:prison_seal'],
  ['stone', 'clamp', 2, 'monster:crystal_clamp'],
  ['stone', 'sprout', 3, 'monster:crystal_bastion monster:golumn'],
  ['knot', 'weave', 2, 'monster:dream_silk'],
  ['sword', 'vector', 1, 'monster:star_shuttle'],
  ['tide', 'drain', 2, 'monster:slime_bubble'],
  ['stone', 'orb', 2, 'monster:slime_shard'],
  ['stone', 'meteor', 2, 'monster:slime_forge monster:golumn_crash'],
  ['rift', 'drain', 2, 'monster:slime_void'],
  ['wisp', 'cut', 1, 'monster:ghost_reap'],
  ['spore', 'bloom', 3, 'monster:mushroom_bloom'],
  ['engine', 'breath', 3, 'monster:dragon_cannon'],
  ['mud', 'ripple', 3, 'monster:mud_crash'],
  ['mud', 'drain', 1, 'monster:golumn_mud'],
  ['candy', 'cut', 1, 'monster:candy_knight'],
  ['candy', 'surge', 2, 'monster:candy_monster'],
  ['butterfly', 'swarm', 3, 'monster:butterfly_storm'],
  ['slime', 'orb', 1, 'monster:slime'],
  ['wisp', 'drain', 2, 'monster:ghost monster:ghost_lantern'],
  ['spore', 'drain', 2, 'monster:mushroom'],
];

const CATALOG = new Map<string, SkillChoreography>();
for (const [pigment, action, density, ids] of GROUPS) for (const id of ids.split(' ')) {
  if (CATALOG.has(id)) throw new Error(`Duplicate choreography: ${id}`);
  const finish = getMetalFinish(id);
  const radiance: SkillRadiance | undefined = id.startsWith('divergence_demon:') ? 'cinder'
    : id.startsWith('manifold_demon:') ? 'fold' : id.startsWith('nullity_demon:') ? 'null'
    : id.startsWith('limit_knight:') ? 'integral' : id.startsWith('topology_knight:') ? 'orbit'
    : id.startsWith('algebra_knight:') ? 'axiom' : undefined;
  CATALOG.set(id, { pigment, action, density, ...(finish ? { finish } : {}), ...(radiance ? { radiance } : {}) });
}
export const CHOREOGRAPHED_SKILL_IDS = [...CATALOG.keys()];
export function getSkillChoreography(id?: string): SkillChoreography | undefined {
  return id ? CATALOG.get(id) : undefined;
}

/** Deliberate cadence by move family, not a universal multi-hit template. */
export function getChoreographyCadence(plan: SkillChoreography, tier: number) {
  const { action, density, radiance } = plan;
  if (action === 'rain' || (action === 'meteor' && plan.pigment !== 'ember')) {
    return { count: Math.min(5, density + tier - 1), gap: 86, tail: 150 };
  }
  if (action === 'blades') return { count: 3 + (tier - 1) * 2, gap: 52, tail: 185 };
  if (action === 'sprout') return { count: Math.min(5, density + tier - 1), gap: 68, tail: 225 };
  if (action === 'matrix' || action === 'cage') return { count: action === 'matrix' ? 3 : 5, gap: 62, tail: 240 };
  if (action === 'cross') return { count: 2, gap: 112, tail: 230 };
  if (action === 'cut' && (density > 1 || radiance === 'integral' || radiance === 'orbit')) {
    return { count: radiance === 'integral' ? 2 + Number(tier === 3) : 2, gap: 108, tail: 215 };
  }
  return null;
}

/** Physical-slot clocks remain battle-owned; these names only select pose curves. */
export function getChoreographyCast(id?: string): 'Sweep' | 'Channel' | 'Summon' | undefined {
  const action = getSkillChoreography(id)?.action;
  if (!action) return undefined;
  if (id?.startsWith('electric:')) return 'Channel';
  if (['cut', 'cross', 'claws', 'clamp', 'surge', 'vector', 'vine', 'chain'].includes(action)) return 'Sweep';
  if (['sprout', 'rain', 'meteor', 'bolt', 'thunder', 'blades', 'bloom', 'matrix', 'cage'].includes(action)) return 'Summon';
  return 'Channel';
}
