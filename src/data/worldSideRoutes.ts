import type { ExpeditionId, RegionId } from './worldMap.ts';
import type { SecretId } from './worldSecrets.ts';

export type SideRouteId = 'frost_cove' | 'orbital_trial' | 'limit_trial' | 'matrix_trial'
  | 'divergence_trial' | 'manifold_trial' | 'nullity_trial';
export type WorldSideRoute = {
  id: SideRouteId;
  secret: SecretId;
  region: RegionId;
  monsterId: string;
  floors: readonly number[];
  expeditions?: readonly ExpeditionId[];
  name: string;
  nameEn: string;
};

// Floors are zero-based. Coastal visits span early and evolved ice-tiger forms.
export const WORLD_SIDE_ROUTES: readonly WorldSideRoute[] = [
  { id: 'divergence_trial', secret: 'dragon_claws', region: 'fire', monsterId: 'divergence_demon', floors: [5], expeditions: ['crazy_dragon', 'dark_king'], name: '發散熔爐試煉', nameEn: 'Divergence Furnace Trial' },
  { id: 'manifold_trial', secret: 'vanishing_road', region: 'dark', monsterId: 'manifold_demon', floors: [6], expeditions: ['crazy_dragon', 'dark_king'], name: '折界迴廊試煉', nameEn: 'Foldspace Cloister Trial' },
  { id: 'nullity_trial', secret: 'sea_stack', region: 'dark', monsterId: 'nullity_demon', floors: [8], expeditions: ['crazy_dragon', 'dark_king'], name: '零空間王庭試煉', nameEn: 'Nullspace Court Trial' },
  { id: 'frost_cove', secret: 'coral_lagoon', region: 'water', monsterId: 'starter_mirror:tiger', floors: [2, 5], name: '冰潮洞灣', nameEn: 'Frost Tide Cove' },
  { id: 'orbital_trial', secret: 'storm_eye', region: 'steel', monsterId: 'topology_knight', floors: [3, 6], name: '環軌騎士試煉', nameEn: 'Orbital Knight Trial' },
  { id: 'limit_trial', secret: 'sky_islet', region: 'light', monsterId: 'limit_knight', floors: [7], name: '極限騎士試煉', nameEn: 'Limit Knight Trial' },
  { id: 'matrix_trial', secret: 'mist_temple', region: 'light', monsterId: 'algebra_knight', floors: [8], name: '矩陣騎士試煉', nameEn: 'Matrix Knight Trial' },
];

export function getSideRoute(id: unknown): WorldSideRoute | undefined {
  return WORLD_SIDE_ROUTES.find((route) => route.id === id);
}
