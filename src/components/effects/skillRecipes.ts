import type { StarterId } from '../../types/game.ts';

export type SkillMotion = 'shot' | 'rush' | 'wave' | 'fall' | 'beam' | 'orbit' | 'lash' | 'slash' | 'field';
export type SkillMotif = 'flame' | 'meteor' | 'bubble' | 'tide' | 'vortex' | 'leaf' | 'vine' | 'thorn'
  | 'spark' | 'bolt' | 'chain' | 'claw' | 'roar' | 'eclipse' | 'blade' | 'frost' | 'mirror'
  | 'storm' | 'breath' | 'fang' | 'venom' | 'serpent' | 'wing' | 'rift' | 'sword'
  | 'slime' | 'wisp' | 'spore' | 'stone' | 'mud' | 'candy' | 'butterfly'
  | 'calculus' | 'knot' | 'matrix' | 'crescent';
export type SkillRecipe = {
  motif: SkillMotif;
  motion: SkillMotion;
  mark: string;
  accent?: string;
  tone?: string;
};

const r = (motion: SkillMotion, motif: SkillMotif, mark: string, accent?: string, tone?: string): SkillRecipe => ({ motion, motif, mark, accent, tone });
const claw = 'M-36 -30 Q-18 0 24 30 L-16 -6Z M-10 -36 Q4 0 38 20 L10 -8Z M-46 -10 Q-28 18 4 36 L-22 8Z';
const blade = 'M-42 32 Q-16 -16 40 -36 Q18 8 -42 32Z';
const crystal = 'M0 -40 L20 -12 L14 24 L0 40 L-14 24 L-20 -12Z M0 -40 L0 40 M-20 -12 L20 -12';
const wave = 'M-42 22 Q-18 -38 16 -24 Q-4 -20 -4 0 Q24 -26 42 -6 Q14 -6 18 16 Q-6 34 -42 22Z';
const bolt = 'M8 -44 L-28 4 L-5 0 L-14 42 L30 -12 L9 -8Z';
const ring = 'M0 -32 A32 32 0 1 1 -.01 -32 M0 -22 A22 22 0 1 0 .01 -22';

// Slot order is the stable catalog identity, independent of locale and evolution artwork.
export const CHARACTER_SKILL_RECIPES = {
  fire: [
    r('shot', 'flame', 'M-34 12 Q-4 -6 -12 -36 Q4 -24 12 -8 Q34 -4 30 18 Q16 40 -8 26Z M-6 18 Q10 -8 18 16'),
    r('rush', 'flame', 'M-46 24 Q-24 0 -42 -24 L8 -10 L0 -32 L44 0 L6 30 L12 10Z'),
    r('field', 'flame', 'M-42 28 L-26 -8 L-16 12 L-4 -40 L10 -4 L26 -26 L20 12 L42 28Z M-40 34 L40 34'),
    r('fall', 'meteor', 'M-34 32 Q-50 6 -20 -14 L20 -40 L10 -8 L40 -26 L24 18 Q2 48 -34 32Z M-25 15 L-5 3 L5 24 L-15 32Z', '#e9d5ff', '#fb923c'),
  ],
  water: [
    r('shot', 'bubble', 'M-8 -26 A26 26 0 1 1 -8 26 A26 26 0 0 1 -8 -26 M-24 -10 Q-22 -21 -12 -22 M26 -32 A10 10 0 1 1 25.9 -32 M24 20 A8 8 0 1 1 23.9 20'),
    r('wave', 'tide', wave),
    r('wave', 'tide', `${wave} M-44 36 Q-22 18 0 34 T44 28 M-32 -18 Q-8 -52 26 -32`, '#ffffff'),
    r('orbit', 'vortex', 'M-40 0 A40 30 0 1 1 0 30 A28 20 0 1 1 28 0 A18 12 0 1 1 0 -12 A9 7 0 1 1 -8 0 M-42 34 Q0 46 42 20', '#e9d5ff', '#38bdf8'),
  ],
  grass: [
    r('slash', 'leaf', 'M-38 28 Q-40 -34 34 -32 Q32 36 -38 28Z M-36 26 L30 -28 M-14 6 L-20 -14 M0 -8 L20 -8'),
    r('lash', 'vine', 'M-42 28 Q-18 -42 6 -8 T40 -24 M-28 0 L-38 -12 L-18 -12 M10 0 L16 18 L24 -2'),
    r('orbit', 'leaf', 'M-40 6 Q-18 -38 16 -24 Q-12 -12 -40 6Z M30 -34 Q52 0 28 26 Q30 -4 30 -34Z M22 36 Q-18 50 -34 20 Q-6 36 22 36Z'),
    r('field', 'thorn', 'M-44 36 Q-30 4 -40 -18 L-16 6 L-6 -42 L8 0 L28 -32 L24 10 L44 -4 L32 36 M-30 30 L-20 -10 M8 28 L18 -16', '#e9d5ff', '#4ade80'),
  ],
  electric: [
    r('shot', 'spark', `${ring} M-40 -10 L-22 -18 L-6 0 L16 -14 L40 8 M-12 32 L4 12 L18 30`),
    r('fall', 'bolt', bolt),
    r('field', 'bolt', `${bolt} M-40 -34 L-48 -4 L-28 -10 L-34 22 M36 -26 L26 -2 L44 -6 L30 32`),
    r('lash', 'chain', 'M-40 -24 L-20 0 L-36 24 L0 40 L36 24 L20 0 L40 -24 L0 -40Z M-20 0 L0 -14 L20 0 L0 16Z M0 -40 L0 -14 M0 16 L0 40', '#e9d5ff', '#facc15'),
  ],
  lion: [
    r('slash', 'claw', claw),
    r('wave', 'roar', 'M-30 -36 Q10 0 -30 36 M-12 -40 Q34 0 -12 40 M8 -42 Q56 0 8 42 M-42 -14 L-24 0 L-42 14'),
    r('rush', 'flame', `${claw} M-40 32 Q-46 0 -30 -38 L-16 -16 M16 -28 L32 -38 L44 8`, '#fb923c'),
    r('wave', 'eclipse', `${ring} M10 -30 A31 31 0 1 0 10 30 A24 24 0 0 1 10 -30 M-44 -20 L-32 -14 M32 14 L44 20 M0 -44 L0 -36 M0 36 L0 44`, '#f0abfc'),
  ],
  wolf: [
    r('slash', 'blade', `${blade} M-30 -28 L-14 -12 L-30 4`),
    r('slash', 'blade', 'M-44 8 Q-8 -22 36 -30 L-32 18Z M-36 34 Q0 4 44 -4 L-24 42Z'),
    r('slash', 'blade', `${blade} M-38 -34 Q12 -16 36 38 Q4 12 -38 -34Z`),
    r('field', 'sword', 'M0 -46 L7 10 L0 24 L-7 10Z M-38 -24 L-14 20 L-16 32 L-28 24Z M38 -24 L14 20 L16 32 L28 24Z M-40 36 Q0 18 40 36 Q0 54 -40 36Z'),
  ],
  tiger: [
    r('shot', 'frost', crystal),
    r('orbit', 'mirror', 'M-26 -36 L26 -36 L40 0 L26 36 L-26 36 L-40 0Z M-16 -24 L16 -24 L28 0 L16 24 L-16 24 L-28 0Z M-10 14 L10 -14'),
    r('slash', 'frost', `${claw} M-34 -32 L-22 -40 L-16 -22 M4 30 L14 40 L20 22`),
    r('fall', 'frost', `${crystal} M-38 -28 L-22 -4 L-30 22 L-44 -4Z M38 -28 L22 -4 L30 22 L44 -4Z M-38 36 L38 36`),
  ],
  boss: [
    r('slash', 'claw', `${claw} M0 -42 L-8 -16 L10 -22 L2 8`, '#d2c4ff', '#29203e'),
    r('orbit', 'storm', `${bolt} M-40 16 A44 32 0 1 1 36 24 M-30 26 L-40 16 L-44 34`, '#ddd5ff', '#312341'),
    r('beam', 'breath', 'M-42 -24 L-12 -16 L8 -34 L40 0 L8 34 L-12 16 L-42 24 L-26 0Z M-14 -6 L26 0 L-14 6', '#f6a4cb', '#32202e'),
    r('fall', 'bolt', `${bolt} M-42 -26 L-32 8 L-20 -4 L-16 32 M42 -26 L32 8 L20 -4 L16 32 M-38 40 L38 40`, '#e9ddff', '#241c36'),
  ],
  boss_hydra: [
    r('slash', 'fang', 'M-38 -32 L-28 28 L-12 -22 M38 -32 L28 28 L12 -22 M-12 -30 L0 38 L12 -30', '#d9f99d', '#a3e635'),
    r('wave', 'venom', `${wave} M-32 -26 L-30 -38 M0 28 A5 5 0 1 1 -.01 28 M28 -28 A4 4 0 1 1 27.99 -28`, '#d9f99d', '#84cc16'),
    r('lash', 'serpent', 'M-40 30 Q-50 -34 -20 -24 Q0 -12 -20 12 M0 38 Q-20 -44 4 -36 Q28 -30 10 8 M36 30 Q52 -32 28 -24 Q8 -14 30 12', '#d9f99d', '#84cc16'),
    r('field', 'serpent', 'M-44 24 Q-22 2 0 24 T44 24 M-36 38 Q0 18 36 38 M-26 16 Q-44 -22 -28 -34 L-12 -18 M0 18 L-8 -42 L8 -42Z M26 16 Q44 -22 28 -34 L12 -18', '#e9d5ff', '#84cc16'),
  ],
  boss_crazy_dragon: [
    r('slash', 'fang', 'M-42 -26 L-26 24 L-8 -12 L8 32 L26 -14 L42 -30 M-36 -32 L0 -16 L36 -36', '#fef08a', '#f97316'),
    r('rush', 'wing', `${blade} M-40 -26 L0 -8 L-12 -38 L36 -12 L8 6`, '#fca5a5', '#ef4444'),
    r('beam', 'flame', 'M-44 20 L-26 -18 L-6 0 L8 -36 L20 -6 L44 -24 L30 20Z M-30 30 Q0 14 36 30', '#e9d5ff', '#f97316'),
    r('fall', 'wing', 'M0 -44 L14 -16 L44 -30 L28 8 L40 28 L8 18 L0 42 L-8 18 L-40 28 L-28 8 L-44 -30 L-14 -16Z', '#fca5a5', '#dc2626'),
  ],
  boss_sword_god: [
    r('slash', 'blade', 'M-44 24 L38 -34 L22 -10 L-44 24Z M-24 -22 L-12 -10 M-12 -22 L-24 -10', '#fef9c3', '#e2e8f0'),
    r('orbit', 'sword', 'M-36 -26 L0 -8 L-12 4Z M36 -26 L8 0 L-4 -12Z M26 36 L0 8 L12 -4Z M-36 26 L-8 0 L4 12Z', '#e0f2fe', '#cbd5e1'),
    r('beam', 'rift', 'M-44 -4 L44 -4 L44 4 L-44 4Z M0 -42 L6 -10 L0 42 L-6 10Z M-28 -28 L28 28 M28 -28 L-28 28', '#fef08a', '#e2e8f0'),
    r('fall', 'sword', 'M0 -46 L12 -28 L6 18 L0 34 L-6 18 L-12 -28Z M-22 6 L22 6 M-34 -22 L-24 28 L-18 12 M34 -22 L24 28 L18 12 M-40 38 Q0 16 40 38', '#fef08a', '#cbd5e1'),
  ],
} satisfies Record<StarterId, readonly [SkillRecipe, SkillRecipe, SkillRecipe, SkillRecipe]>;

const MONSTER_RECIPES: Record<string, SkillRecipe> = {
  venom_scythe: r('slash', 'blade', 'M-44 28Q-36-34 34-36Q-3-18-44 28ZM-28 40Q-10-14 44-16Q20 14-28 40Z', '#d9f99d', '#34d399'),
  venom_cross: r('slash', 'venom', `${blade} M-38-34Q12-16 36 38Q4 12-38-34Z`, '#fde68a', '#10b981'),
  lotus_breath: r('wave', 'venom', 'M-40 16Q-22-20 0 16Q22-20 40 16Q0 46-40 16ZM0 16Q-26-18 0-38Q26-18 0 16Z', '#fde68a', '#2dd4bf'),
  mire_tide: r('field', 'venom', `${wave} M0-40Q-16-12 0-4Q16-12 0-40Z`, '#fef08a', '#22c55e'),
  moon_siphon: r('orbit', 'crescent', 'M6-38A39 39 0 1 0 6 38Q-28 0 6-38ZM22-18 32 2 16-4ZM32 12 38 28 20 20Z', '#e0e7ff', '#a78bfa'),
  eclipse_wings: r('fall', 'wing', 'M0-22Q-26-48-44-10L-28-14-24 8-8 0 0 30 8 0 24 8 28-14 44-10Q26-48 0-22Z', '#c7d2fe', '#be718a'),
  shackle_lash: r('lash', 'chain', 'M-40-8Q-28-30-16-8T8-8T32-8M-40 8Q-28 30-16 8T8 8T32 8M30-18 44 0 30 18 16 0Z', '#67e8f9', '#b48a55'),
  prison_seal: r('field', 'chain', 'M-32-36H32V36H-32ZM-16-36V36M0-36V36M16-36V36M-40-18H40M-40 18H40', '#a5f3fc', '#475569'),
  thunder_dive: r('rush', 'wing', `${bolt} M-40-30-18 4-34 12-8 18M40-30 18 4 34 12 8 18`, '#fef08a', '#38bdf8'),
  storm_feathers: r('fall', 'bolt', `${bolt} M-32-32-40-2-24-10-30 24M34-20 22 6 40-2 26 32`, '#ffffff', '#facc15'),
  crystal_clamp: r('slash', 'stone', 'M-44-22-22-36-4-8-18 6-4 32-32 18ZM44-22 22-36 4-8 18 6 4 32 32 18Z', '#fef3c7', '#d6a268'),
  crystal_bastion: r('field', 'stone', `${crystal} M-38 30-42-8-26-24-18 30ZM38 30 42-8 26-24 18 30Z`, '#fde68a', '#a88a64'),
  dream_silk: r('lash', 'mirror', 'M-44-20Q-16 36 12-20T44 20M-44 0Q-16-36 12 20T44-20M-28-30 28 30M28-30-28 30', '#fce7f3', '#f9a8d4'),
  star_shuttle: r('shot', 'blade', 'M-44 0 0-14 44 0 0 14ZM-26 0H26M0-38 5-23 20-18 5-13 0 2-5-13-20-18-5-23Z', '#fef3c7', '#f9a8d4'),
  slime_canopy: r('field', 'vine', 'M-40 35Q-35-5-20-24L-10 5 0-40 10 5 20-24Q35-5 40 35Z', '#dcfce7', '#22c55e'),
  slime_flare: r('shot', 'flame', 'M-30 20Q-42-12-12-22L0-38 12-16Q42-10 30 20Z', '#fde68a', '#f97316'),
  slime_eruption: r('field', 'flame', 'M-42 34-28-15-14 10 0-44 14 10 28-15 42 34Z', '#fef08a', '#ef4444'),
  slime_bubble: r('shot', 'bubble', ring, '#e0f2fe', '#38bdf8'),
  slime_pressure: r('wave', 'tide', wave, '#e0f2fe', '#2563eb'),
  slime_spark: r('shot', 'spark', bolt, '#fef9c3', '#facc15'),
  slime_thunder: r('fall', 'bolt', bolt, '#ffffff', '#eab308'),
  slime_shard: r('shot', 'stone', crystal, '#e2e8f0', '#94a3b8'),
  slime_forge: r('fall', 'stone', 'M-30-30H30L40 20 0 38-40 20Z', '#f8fafc', '#64748b'),
  slime_void: r('orbit', 'vortex', ring, '#e9d5ff', '#a78bfa'),
  slime_abyss: r('field', 'rift', 'M0-42 10-12 40 0 10 12 0 42-10 12-40 0-10-12Z', '#e9d5ff', '#7c3aed'),
  fire_rain: r('fall', 'meteor', 'M-24 28Q-42 0-12-16L42-40 22 16Q0 44-24 28Z', '#fef08a', '#f97316'),
  ghost_reap: r('slash', 'blade', 'M-42 32Q-48-38 38-36Q-18-8-42 32ZM28-30-12 40', '#e9d5ff', '#a78bfa'),
  mushroom_bloom: r('field', 'spore', ring, '#d9f99d', '#84cc16'),
  dragon_cannon: r('beam', 'breath', 'M-42-12 0-25 42 0 0 25-42 12Z', '#e0f2fe', '#38bdf8'),
  golumn_crash: r('fall', 'stone', 'M-34-30 8-40 38-10 28 30-10 40-40 10ZM8-40 0 0 28 30M0 0-40 10', '#fde68a', '#d6a268'),
  mud_crash: r('wave', 'mud', 'M-44 30Q-40-18-20-28L-5-8 12-38Q38-20 44 30Z', '#fef3c7', '#a88a64'),
  candy_rain: r('fall', 'sword', 'M0-42 8-20 4 24 0 36-4 24-8-20ZM-18 12H18', '#fce7f3', '#f472b6'),
  butterfly_storm: r('field', 'butterfly', ring, '#fef08a', '#4ade80'),
  slime: r('shot', 'slime', 'M-38 12 Q-30 -20 -10 -8 Q0 -40 16 -12 Q38 -20 38 12 Q14 36 -14 26Z M-34 34 L-42 40 M32 28 L42 34'),
  fire: r('beam', 'flame', 'M-42 -18 Q-16 -34 6 -8 L-2 -30 L40 0 L-2 30 L6 8 Q-16 34 -42 18'),
  ghost: r('orbit', 'wisp', 'M10 -36 A38 38 0 1 0 10 36 A28 28 0 0 1 10 -36 M24 -12 L34 0 L24 12 M36 -20 L44 -8', '#ddd6fe', '#a78bfa'),
  ghost_lantern: r('shot', 'wisp', 'M0 -40 Q30 -16 24 8 L36 26 L10 20 L0 38 L-10 20 L-36 26 L-24 8 Q-30 -16 0 -40Z M-10 -4 L-4 0 M10 -4 L4 0', '#fde68a', '#c4b5fd'),
  mushroom: r('field', 'spore', 'M-38 0 Q-32 -40 0 -38 Q32 -40 38 0Z M-8 0 L-8 30 L8 30 L8 0 M-36 24 A5 5 0 1 1 -36.01 24 M30 14 A7 7 0 1 1 29.99 14', '#d9f99d', '#a3e635'),
  dragon: r('slash', 'claw', `${claw} M-34 32 L-12 24 L12 40`, '#e2e8f0', '#94a3b8'),
  golumn: r('field', 'stone', 'M-40 32 L-34 -8 L-18 -24 L-8 8 L8 -38 L30 -24 L40 32Z M-34 -8 L-14 2 M8 -38 L14 12 L40 32', '#fde68a', '#d6a268'),
  golumn_mud: r('wave', 'mud', 'M-44 26 Q-30 -20 -12 -12 Q-4 -36 12 -20 Q40 -22 44 26Z M-30 32 L-40 40 M18 32 L28 40 M-2 20 L4 26', '#fef3c7', '#a88a64'),
  candy_knight: r('slash', 'candy', `${blade} M-30 -26 L-14 -26 L-14 -10 L-30 -10Z M18 16 L32 16 L32 30 L18 30Z`, '#fef3c7', '#f9a8d4'),
  candy_monster: r('rush', 'candy', 'M-26 -24 L26 -24 L32 24 L-32 24Z M-26 -14 L-44 -30 L-40 24 L-30 14 M26 -14 L44 -30 L40 24 L30 14 M-12 0 L12 0', '#fef9c3', '#f472b6'),
  colorful_butterfly: r('orbit', 'butterfly', 'M0 0 Q-44 -48 -36 -6 Q-28 18 0 0 Q44 -48 36 -6 Q28 18 0 0 M0 0 Q-40 4 -22 30 Q-8 38 0 0 Q40 4 22 30 Q8 38 0 0', '#fef08a', '#4ade80'),
};

export const GUARDIAN_SKILL_RECIPES: Record<string, readonly [SkillRecipe, SkillRecipe, SkillRecipe]> = {
  divergence_demon: [
    r('slash', 'calculus', 'M-42 32Q-14-44 37-35Q9-28-3-7L-24 36ZM-16 29C8 40-2-37 23-31M-36 2H35', '#fff1cf', '#f97316'),
    r('fall', 'meteor', 'M-36 34Q-50 8-17-13L19-41 12-9 39-26 25 16Q0 47-36 34ZM-12 7 7-13M4 24 25 3', '#fff7d6', '#ea580c'),
    r('field', 'calculus', 'M-42 34Q-11 28-5-36M5 36Q11-29 42-35M-45 36H45M0-44V44M-31-7-23-21-16-7M19 13 27-1 35 13', '#ffedd5', '#ef4444'),
  ],
  manifold_demon: [
    r('slash', 'knot', 'M-39 14C-48-16-9-30 7-3S47 24 39-14S5-24-7 3S-31 37-39 14ZM-27 14Q0-15 27-14', '#ccfbf1', '#0d9488'),
    r('orbit', 'knot', 'M-34 0C-34-35 8-35 8 0S42 35 34 0S-8-35-8 0S-42 35-34 0ZM-17-36V36M17-36V36', '#a7f3d0', '#115e59'),
    r('field', 'rift', 'M-39-30H9V17H-29V-15H25V31H-9M-39 30H-9V-17H29V15H-25V-31H9', '#e0f2fe', '#0f766e'),
  ],
  nullity_demon: [
    r('rush', 'matrix', 'M-43-9H8V-24L42 0 8 24V9H-43ZM-28-30H-38V30H-28M29-30H39V30H29', '#e0f2fe', '#0284c7'),
    r('field', 'matrix', 'M-38-36H-29V36H-38M38-36H29V36H38M-21-22H21M-21 0H21M-21 22H21M-8-27V27M8-27V27', '#bae6fd', '#0369a1'),
    r('beam', 'rift', 'M-40-36H-25V36H-40M40-36H25V36H40M-17-30 10-10-8 6 18 32M-41 0H-23M23 0H41', '#f0f9ff', '#075985'),
  ],
  limit_knight: [
    r('slash', 'calculus', 'M-48 28Q-15-50 44-34Q7-4-48 28ZM-24 32Q-7 24-4 0T20-30M-36 8 34 8', '#ffffff', '#facc15'),
    r('fall', 'sword', 'M0-44 8-22 5 20 0 34-5 20-8-22ZM-17 12H17M0 34V44', '#e0f2fe', '#fbbf24'),
    r('orbit', 'calculus', 'M-36 0C-36-34-3-28 0 0S36 34 36 0S3-34 0 0S-36 34-36 0ZM0-43V-33M0 33V43', '#ffffff', '#fde68a'),
  ],
  topology_knight: [
    r('slash', 'knot', 'M-42 18C-28-32 7-38 36-18C12-8-5 25-42 18ZM-28 21C-7-13 12-19 30-20M-34-9Q-4 21 33 4', '#fef3c7', '#38bdf8'),
    r('orbit', 'knot', 'M-32 0C-32-29-4-26 10 0S40 29 32 0S4-26-10 0S-40 29-32 0ZM-15-34Q34-20 16 32Q-34 20-15-34Z', '#fde68a', '#22d3ee'),
    r('field', 'knot', 'M-34 0A34 23 0 1 1 34 0A34 23 0 1 1-34 0M0-38A22 38 0 1 1 0 38A22 38 0 1 1 0-38M-10-10H10V10H-10Z', '#ffffff', '#38bdf8'),
  ],
  algebra_knight: [
    r('rush', 'matrix', 'M-42-6H12V-22L43 0 12 22V6H-42ZM-25-19H-8M-25 19H-8', '#fef08a', '#22d3ee'),
    r('field', 'matrix', 'M-31-31H31V31H-31ZM-10-31V31M10-31V31M-31-10H31M-31 10H31M-42-38H-36V38H-42M42-38H36V38H42', '#fef08a', '#38bdf8'),
    r('beam', 'rift', 'M-44-8H44V8H-44ZM0-43 9-9 36 0 9 9 0 43-9 9-36 0-9-9ZM-33-33 33 33M33-33-33 33', '#ffffff', '#0ea5e9'),
  ],
  blue_butterfly: [
    r('shot', 'crescent', 'M-18-38Q46-26 38 6Q29 37-18 38Q17 16 16 0Q17-16-18-38ZM-30-25-39-7-23-14', '#e0f2fe', '#38bdf8'),
    r('orbit', 'butterfly', 'M0 0Q-48-39-31-5Q-18 16 0 0Q48-39 31-5Q18 16 0 0M0 0Q-31 14-18 34Q-4 31 0 0Q31 14 18 34Q4 31 0 0', '#bae6fd', '#2563eb'),
    r('fall', 'crescent', 'M-16-42Q34-32 35 0Q32 33-16 42Q11 12 8 0Q11-12-16-42ZM-26-10-34 6-18 5Z', '#ffffff', '#60a5fa'),
  ],
};

export function getSkillRecipe(skillId?: string): SkillRecipe | undefined {
  if (!skillId) return undefined;
  if (skillId === 'enemy:basic') return r('rush', 'claw', claw, '#f1f5f9', '#94a3b8');
  const [family, slot, extra] = skillId.split(':');
  if (extra !== undefined) return undefined;
  if (/^[0-2]$/.test(slot) && Object.hasOwn(GUARDIAN_SKILL_RECIPES, family)) return GUARDIAN_SKILL_RECIPES[family][Number(slot)];
  if (family === 'monster') return Object.hasOwn(MONSTER_RECIPES, slot) ? MONSTER_RECIPES[slot] : undefined;
  if (!/^[0-3]$/.test(slot) || !Object.hasOwn(CHARACTER_SKILL_RECIPES, family)) return undefined;
  return CHARACTER_SKILL_RECIPES[family as StarterId][Number(slot)];
}

/** Stable identities for catalog checks and tooling; never inferred from translated names. */
export const SKILL_RECIPE_IDS = [
  'enemy:basic',
  ...Object.keys(CHARACTER_SKILL_RECIPES).flatMap((id) => [0, 1, 2, 3].map((slot) => `${id}:${slot}`)),
  ...Object.keys(GUARDIAN_SKILL_RECIPES).flatMap((id) => [0, 1, 2].map((slot) => `${id}:${slot}`)),
  ...Object.keys(MONSTER_RECIPES).map((id) => `monster:${id}`),
];
