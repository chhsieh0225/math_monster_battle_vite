import { BOSS_IDS } from './monsterConfigs.ts';

type Battlefield = {
  name: string;
  color: string;
  accent: string;
  counters: readonly string[];
  reward: 'power' | 'heal';
};

/** Encounter identity, not element alone: ordinary monsters keep their existing weather. */
export const BATTLEFIELDS = {
  boss: { name: 'Eclipse Veil', color: '#a499df', accent: '#eed7a2', counters: ['light', 'fire'], reward: 'power' },
  boss_hydra: { name: 'Purifying Marsh Tide', color: '#71c4af', accent: '#d5efbb', counters: ['water', 'grass'], reward: 'heal' },
  boss_crazy_dragon: { name: 'Thunderwind Front', color: '#8cbde3', accent: '#fff0be', counters: ['electric', 'steel'], reward: 'power' },
  boss_sword_god: { name: 'Heavencloud Sword Curtain', color: '#d8dff1', accent: '#fff1bc', counters: ['ice', 'steel'], reward: 'power' },
  limit_knight: { name: 'Integral Light Tide', color: '#d9b96e', accent: '#fff6dc', counters: ['light', 'grass'], reward: 'heal' },
  topology_knight: { name: 'Orbital Magnetic Current', color: '#78c1c8', accent: '#e9f2da', counters: ['steel', 'electric'], reward: 'power' },
  algebra_knight: { name: 'Matrix Refraction', color: '#91bce4', accent: '#fff1bf', counters: ['light', 'dark'], reward: 'power' },
  divergence_demon: { name: 'Divergent Heatflow', color: '#e99459', accent: '#ffe0a4', counters: ['water', 'ice'], reward: 'power' },
  manifold_demon: { name: 'Foldspace Undertow', color: '#7ab9ac', accent: '#dcf3c8', counters: ['light', 'grass'], reward: 'heal' },
  nullity_demon: { name: 'Nullspace Pressure', color: '#72a9d3', accent: '#cdeaff', counters: ['electric', 'steel'], reward: 'power' },
} as const satisfies Record<string, Battlefield>;

export type BattlefieldId = keyof typeof BATTLEFIELDS;
export type BattlefieldState = Battlefield & { id: BattlefieldId; active: boolean; turnsUntil: number; phase: number };
export type BattlefieldResponse = 'calm' | 'shelter' | 'power' | 'heal' | 'dampened';

/** Reuse battle-owned action counters. Waiting, pausing and rendering never advance a field. */
export function getBattlefieldState(id?: string, mode?: string, bossTurn = 0, skillTurn = 0, phase = 1): BattlefieldState | null {
  if (mode === 'pvp' || !id || !Object.hasOwn(BATTLEFIELDS, id)) return null;
  const raw = BOSS_IDS.has(id) ? bossTurn : skillTurn;
  const turn = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  return { ...BATTLEFIELDS[id as BattlefieldId], id: id as BattlefieldId,
    active: turn > 0 && turn % 3 === 0, turnsUntil: 3 - turn % 3,
    phase: Number.isFinite(phase) ? Math.max(1, Math.min(3, phase)) : 1 };
}

export function battlefieldResponse(field: BattlefieldState | null | undefined, type: string, index: number, safeIndex = 0, type2?: string): BattlefieldResponse {
  if (!field?.active) return 'calm';
  if (field.counters.includes(type) || (type2 && field.counters.includes(type2))) return field.reward;
  return index === safeIndex ? 'shelter' : 'dampened';
}

/** When the basic move is sealed, the next easy move remains a universal way out. */
export function battlefieldSafeMove(sealedMove = -1): number {
  return sealedMove === 0 ? 1 : 0;
}
