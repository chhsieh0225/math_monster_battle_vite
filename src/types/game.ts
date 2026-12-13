export type AchievementId =
  | "first_win"
  | "streak_5"
  | "streak_10"
  | "perfect"
  | "timed_clear"
  | "one_hit"
  | "spec_def"
  | "evolve_max"
  | "move_max"
  | "all_moves_max"
  | "fire_clear"
  | "water_clear"
  | "grass_clear"
  | "electric_clear"
  | "lion_clear"
  | "wolf_clear"
  | "tiger_clear"
  | "boss_kill"
  | "low_hp"
  | "no_damage"
  | "enc_all"
  | "enc_defeat";

export type AchievementDef = {
  id: AchievementId;
  name: string;
  icon: string;
  desc: string;
};

export type LeaderboardEntry = {
  score: number;
  name: string;
  starterId?: string;
  starterName?: string;
  starterStageIdx?: number;
  defeated: number;
  correct: number;
  wrong: number;
  accuracy: number;
  level: number;
  timed: boolean;
  maxStreak?: number;
  completed: boolean;
  date: string;
};

export type StarterStage = {
  name: string;
  emoji: string;
  svgFn: (c1: string, c2: string) => string;
};

export type PlayerStarterId = "fire" | "water" | "grass" | "electric" | "lion" | "wolf" | "tiger";
export type BossStarterId = "boss" | "boss_hydra" | "boss_crazy_dragon" | "boss_sword_god";
export type StarterId = PlayerStarterId | BossStarterId;

export type ItemId = "potion" | "candy" | "shield";
export type InventoryData = Record<ItemId, number>;

export type ItemDef = {
  id: ItemId;
  icon: string;
  nameKey: string;
  nameFallback: string;
  descKey: string;
  descFallback: string;
  sourceDrops: string[];
};

export type StarterMoveLite = {
  icon: string;
  name: string;
  desc?: string;
  color?: string;
};

export type StarterMoveDef = StarterMoveLite & {
  type: string;
  type2?: string;
  desc: string;
  basePower: number;
  growth: number;
  range: [number, number];
  ops: string[];
  color: string;
  bg: string;
  risky?: boolean;
};

export type StarterLite = {
  id?: StarterId;
  name: string;
  c1: string;
  c2: string;
  stages: StarterStage[];
};

export type StarterSelectable = StarterLite & {
  id: StarterId;
  race: MonsterRace;
  type: string;
  typeIcon: string;
  typeName: string;
  moves: StarterMoveDef[];
  selectedStageIdx?: number;
  difficulty?: number;
  gradeRange?: [number, number];
  mathTopicKey?: string;
  mathTopicFallback?: string;
};

export type StarterConfig = StarterSelectable;

export type SelectionMode = "single" | "coop" | "pvp" | "double";

export type EncyclopediaCounts = Record<string, number>;

export type EncyclopediaData = {
  encountered?: EncyclopediaCounts;
  defeated?: EncyclopediaCounts;
};

export type EncyclopediaEnemyEntry = {
  key: string;
  name: string;
  mType: string;
  mType2?: string;
  typeIcon: string;
  typeIcon2?: string;
  typeName: string;
  typeName2?: string;
  hp: number;
  atk: number;
  svgFn: (c1: string, c2: string) => string;
  /** SVG export name — used for sprite size compensation lookup. */
  spriteKey: string;
  c1: string;
  c2: string;
  weakAgainst: string[];
  resistAgainst: string[];
  isEvolved: boolean;
  desc?: string;
  habitat?: string;
  rarity?: string;
  drops?: string[];
  trait?: string | null;
  traitName?: string | null;
  traitDesc?: string | null;
};

export type EncyclopediaStarterEntry = {
  key: string;
  starterId?: StarterId;
  stageIdx: number;
  name: string;
  emoji?: string;
  mType: string;
  typeIcon: string;
  typeName: string;
  svgFn: (c1: string, c2: string) => string;
  /** SVG export name — used for sprite size compensation lookup. */
  spriteKey: string;
  c1: string;
  c2: string;
  desc?: string;
  skill?: string;
  stageLabel: string;
  moves: StarterMoveLite[];
};

export type MonsterType =
  | "grass"
  | "fire"
  | "water"
  | "ice"
  | "electric"
  | "dream"
  | "ghost"
  | "steel"
  | "light"
  | "dark"
  | "poison"
  | "rock";

export type EnemyPersonalityId =
  | "irritable"
  | "timid"
  | "impatient"
  | "resilient"
  | "crafty"
  | "composed";

/** 種族（species grouping）— 與屬性 (mType) 正交。 */
export type MonsterRace =
  | 'insect' | 'amphibian' | 'bat' | 'bird' | 'crab' | 'fox'
  | "slime"
  | "fire_lizard"
  | "ghost"
  | "mushroom"
  | "dragon"
  | "golumn"
  | "candy"
  | "butterfly"
  | "guardian"
  | "boss"
  // starter races (我方角色種族)
  | "dragon_kin"   // 龍族 — 小火/小水/小草/小雷
  | "wolf"         // 狼族 — 小鋼狼
  | "tiger"        // 虎族 — 小冰虎
  | "lion";        // 獅族 — 小獅獸

export type MonsterTraitFields = {
  trait?: string;
  traitName?: string;
  traitDesc?: string;
};

export type MonsterConfig = MonsterTraitFields & {
  /** Fixed challenge encounters only; excluded from ordinary regional draws. */
  encounterOnly?: boolean;
  id: string;
  name: string;
  hp: number;
  atk: number;
  c1: string;
  c2: string;
  spriteKey: string;
  evolvedSpriteKey?: string;
  evolvedName?: string;
  evolvedNameEn?: string;
  evolvedDescEn?: string;
  evolvedHabitatEn?: string;
  evolveLvl?: number;
  dropTable: string;
  race: MonsterRace;
  mType: MonsterType;
  typeIcon: string;
  typeName: string;
  mType2?: MonsterType;
  typeIcon2?: string;
  typeName2?: string;
  /** English display name (for localization). */
  nameEn?: string;
  /** English description (for encyclopedia). */
  descEn?: string;
  /** English habitat label (for encyclopedia). */
  habitatEn?: string;
};

export type SlimeVariantConfig = MonsterTraitFields & {
  id: string;
  name: string;
  spriteKey: string;
  c1: string;
  c2: string;
  race: MonsterRace;
  mType: MonsterType;
  typeIcon: string;
  typeName: string;
  dropTable: string;
  hpMult: number;
  atkMult: number;
  /** English display name (for localization). */
  nameEn?: string;
  /** English description (for encyclopedia). */
  descEn?: string;
  /** English habitat label (for encyclopedia). */
  habitatEn?: string;
};

export type SpriteFn = (c1: string, c2: string) => string;

export type HydratedMonster = Omit<
  MonsterConfig,
  "dropTable"
> & {
  svgFn: SpriteFn;
  evolvedSvgFn?: SpriteFn;
  drops: string[];
};

export type HydratedSlimeVariant = Omit<
  SlimeVariantConfig,
  "dropTable"
> & {
  svgFn: SpriteFn;
  drops: string[];
};
