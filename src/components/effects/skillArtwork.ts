import { useSyncExternalStore } from 'react';
import type { StarterId } from '../../types/game.ts';

const BASE = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
export const SKILL_SHEET = `${BASE}sprites/effects/skills-v1.webp`;
export const SKILL_CELL = 128;
export const SKILL_COLUMNS = 8;
export const SKILL_ROWS = 10;
export const TACTIC_SHEET = `${BASE}sprites/effects/tactics-v1.webp`;
export const TACTIC_MATERIALS = ['roots', 'ice', 'water', 'light', 'steel', 'fire', 'electric', 'dark', 'grass'] as const;

export function tacticPaint(kind: string) {
  const cell = TACTIC_MATERIALS.findIndex(name => name === kind);
  if (cell < 0) return undefined;
  return { backgroundImage: `url("${TACTIC_SHEET}")`,
    backgroundPosition: `${cell % 3 * 50}% ${Math.floor(cell / 3) * 50}%` };
}

// Rows are in sheet order. Shared strokes still follow each skill's own timing.
const families: Record<StarterId, [number, number, number, number]> = {
  grass: [2, 8, 31, 9], fire: [0, 28, 29, 30], water: [24, 25, 26, 27],
  tiger: [16, 17, 18, 19], electric: [20, 21, 22, 23], wolf: [32, 33, 34, 35], lion: [36, 37, 38, 39],
  boss: [40, 41, 42, 43], boss_hydra: [44, 45, 46, 47],
  boss_crazy_dragon: [48, 49, 50, 51], boss_sword_god: [52, 53, 54, 55],
};
const guardians = {
  limit_knight: [14, 56, 4], topology_knight: [33, 57, 11], algebra_knight: [14, 58, 54],
  divergence_demon: [60, 30, 29], manifold_demon: [9, 61, 7], nullity_demon: [73, 62, 41],
  blue_butterfly: [59, 79, 6],
};
const cells = new Map<string, number>([['enemy:basic', 5]]);
for (const [id, row] of Object.entries({ ...families, ...guardians })) {
  row.forEach((cell, i) => cells.set(`${id}:${i}`, cell));
}
const monsters = {
  venom_scythe: 64, venom_cross: 10, lotus_breath: 65, mire_tide: 45, moon_siphon: 59,
  eclipse_wings: 66, shackle_lash: 67, prison_seal: 61, thunder_dive: 3, storm_feathers: 68,
  crystal_clamp: 69, crystal_bastion: 69, dream_silk: 70, star_shuttle: 71, slime_canopy: 8,
  slime_flare: 0, slime_eruption: 29, slime_bubble: 24, slime_pressure: 1, slime_spark: 20,
  slime_thunder: 21, slime_shard: 73, slime_forge: 73, slime_void: 7, slime_abyss: 41,
  fire_rain: 30, ghost_reap: 15, mushroom_bloom: 74, dragon_cannon: 77, golumn_crash: 12,
  mud_crash: 75, candy_rain: 63, butterfly_storm: 13, slime: 72, fire: 50, ghost: 15,
  ghost_lantern: 76, mushroom: 74, dragon: 5, golumn: 12, golumn_mud: 75,
  candy_knight: 63, candy_monster: 78, colorful_butterfly: 13,
};
for (const [id, cell] of Object.entries(monsters)) cells.set(`monster:${id}`, cell);

export function skillCell(id?: string) {
  return id ? cells.get(id) : undefined;
}

let sheet: HTMLImageElement | null = null;
let loading = false;
const listeners = new Set<() => void>();
function subscribe(notify: () => void) {
  listeners.add(notify);
  if (!sheet && !loading && typeof Image !== 'undefined') {
    loading = true;
    const image = new Image();
    image.fetchPriority = 'low';
    image.decoding = 'async';
    image.onload = () => {
      loading = false;
      if (image.naturalWidth !== SKILL_COLUMNS * SKILL_CELL || image.naturalHeight !== SKILL_ROWS * SKILL_CELL) return;
      sheet = image;
      listeners.forEach(listener => listener());
    };
    image.onerror = () => { loading = false; };
    image.src = SKILL_SHEET;
  }
  return () => { listeners.delete(notify); };
}
export const getSkillSheet = () => sheet;
export function useSkillSheet() {
  return useSyncExternalStore(subscribe, getSkillSheet, () => null);
}

/** Each texture upload gets its own idle turn, including on browsers without idle callbacks. */
export function scheduleSkillWarmup(moves: [string | undefined, string][],
  prepare: (id: string, type: string) => void,
  host: Pick<Window, 'requestIdleCallback' | 'cancelIdleCallback' | 'setTimeout' | 'clearTimeout'> = window) {
  const queue: [string, string][] = [];
  for (const [id, type] of moves) {
    if (id && !queue.some(([a, b]) => a === id && b === type)) queue.push([id, type]);
  }
  const idle = typeof host.requestIdleCallback === 'function';
  let task: number | undefined;
  let cancelled = false;
  const next = () => {
    const move = queue.shift();
    if (cancelled || !move) return;
    const run = () => {
      task = undefined;
      if (cancelled) return;
      prepare(...move);
      next();
    };
    task = idle ? host.requestIdleCallback(run, { timeout: 500 }) : host.setTimeout(run, 60);
  };
  next();
  return () => {
    cancelled = true;
    if (task === undefined) return;
    if (idle) host.cancelIdleCallback(task);
    else host.clearTimeout(task);
  };
}
