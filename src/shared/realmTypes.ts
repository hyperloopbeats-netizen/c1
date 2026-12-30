export type RealmBiome = 'highlands' | 'terracotta' | 'alpine' | 'caldera' | 'archipelago';

export type BuildingKind =
  | 'keep'
  | 'condo'
  | 'house'
  | 'quarters'
  | 'farm'
  | 'bakery'
  | 'lumber'
  | 'quarry'
  | 'mine'
  | 'warehouse'
  | 'granary'
  | 'workshop'
  | 'market'
  | 'dock'
  | 'tower'
  | 'academy';

export type ResourceKey = 'gold' | 'wood' | 'stone' | 'ore' | 'food' | 'tools';

export type WorkerSector = 'farming' | 'timber' | 'mining' | 'crafting' | 'trade';

export type RationPolicy = 'rationed' | 'standard' | 'feast';

export type FoodPriority = 'workers_first' | 'balanced' | 'growth_first' | 'stockpile';

export interface FoodFlowMetrics {
  extracted: number; // raw food from Farms + Docks
  refined: number; // refined rations from Mill Bakeries
  spoiled: number;
  consumedWorkers: number;
  consumedHousing: number;
  netSurplus: number;
  workerFedRatio: number; // 0..1
  housingFedRatio: number; // 0..1
}

export type WeatherKind = 'clear' | 'breeze' | 'overcast' | 'rain' | 'golden_mist';

export type DaemonId =
  | 'chronos'
  | 'tempest'
  | 'archon'
  | 'wayfarer'
  | 'quartermaster'
  | 'foreman'
  | 'antistuck'
  | 'hearthkeeper'
  | 'verdant'
  | 'fauna';

export interface DaemonSnapshot {
  id: DaemonId;
  name: string;
  domain: string;
  status: 'active' | 'recovering' | 'idle';
  metric: string;
  color: string;
}

export interface TenantProfile {
  id: string;
  name: string;
  unitCode: string;
  color: string;
  householdVoids: number; // 0..2 dependent child voids following parent
}

export interface VillagerRosterItem {
  id: string;
  name: string;
  role: 'farmer' | 'lumberjack' | 'miner' | 'artisan' | 'courier' | 'baker' | 'quartermaster' | 'concierge';
  tunicColor: string;
  activity: string;
  loopStep: number; // 1..10 daily loop step
  homeBuildingId: string;
  workBuildingId: string;
  carrying: ResourceKey | null;
  insideBuildingId: string | null;
  energy: number;
  hunger: number;
  unitCode?: string;
  isPlayerTenant?: boolean;
  voidCount?: number;
}

export interface ChildVoidRosterItem {
  id: string;
  name: string;
  parentId: string;
  parentName: string;
  color: string;
  state: 'following' | 'resting' | 'playing';
}

export interface HabitatSanctuary {
  id: string;
  name: string;
  kind: 'woodland' | 'meadow' | 'pasture' | 'wetland' | 'canopy';
  species: Array<'dog' | 'cat' | 'horse' | 'deer' | 'sheep' | 'bird'>;
  x: number;
  z: number;
  radius: number;
  carryingCapacity: number;
  crowdStress: number; // 0..1
  relocations: number;
}

export type BuildingCategory = 'housing' | 'food' | 'extraction' | 'storage' | 'industry' | 'civic';

export interface ResourceBundle {
  gold: number;
  wood: number;
  stone: number;
  ore: number;
  food: number;
  tools: number;
}

export interface BuildingDefinition {
  kind: BuildingKind;
  name: string;
  shortName: string;
  shortDesc: string;
  category: BuildingCategory;
  radius: number;
  cost: Partial<ResourceBundle>;
  produces: Partial<ResourceBundle>; // gross output per economy tick (every 2s)
  consumes?: Partial<ResourceBundle>; // input materials per tick (for logistics processing)
  storageBonus?: Partial<ResourceBundle>; // adds to storage cap
  popCap: number;
  defense: number;
  morale: number;
  workers: number;
  sector?: WorkerSector;
  accentColor: string;
}

export const BUILDING_CATALOG: Record<BuildingKind, BuildingDefinition> = {
  keep: {
    kind: 'keep',
    name: "Mayor's Residence",
    shortName: "Mayor's Home",
    shortDesc: 'Large 2-story super-modern glass condo home with expansive landscaped courtyard & reflecting pool.',
    category: 'civic',
    radius: 7.4,
    cost: {},
    produces: { gold: 12, food: 10, wood: 4, stone: 3 },
    storageBonus: { gold: 650, wood: 350, stone: 320, ore: 200, food: 360, tools: 70 },
    popCap: 16,
    defense: 32,
    morale: 10,
    workers: 2,
    sector: 'trade',
    accentColor: '#F59E0B',
  },
  condo: {
    kind: 'condo',
    name: 'Downtown Condo Units',
    shortName: 'Condo Units',
    shortDesc: 'Modern 6-story glass condo housing 60–100 residents with balconies & furnished units.',
    category: 'housing',
    radius: 3.4,
    cost: { gold: 34, wood: 38, stone: 32 },
    produces: { gold: 12, food: 10 },
    storageBonus: { food: 90, gold: 120 },
    popCap: 60,
    defense: 2,
    morale: 7,
    workers: 2,
    sector: 'trade',
    accentColor: '#38BDF8',
  },
  house: {
    kind: 'house',
    name: 'Private Family Home',
    shortName: 'Private Home',
    shortDesc: 'Detached modern private home with living room, kitchen, desk, and loft bedroom.',
    category: 'housing',
    radius: 2.3,
    cost: { gold: 20, wood: 35, stone: 15 },
    produces: { gold: 4 },
    popCap: 10,
    defense: 0,
    morale: 5,
    workers: 0,
    accentColor: '#E59A5B',
  },
  quarters: {
    kind: 'quarters',
    name: 'Duplex Townhomes',
    shortName: 'Duplex Homes',
    shortDesc: 'Two-story residential duplex suites with balconies housing 24 residents.',
    category: 'housing',
    radius: 2.8,
    cost: { gold: 24, wood: 42, stone: 24 },
    produces: { gold: 5 },
    storageBonus: { food: 60 },
    popCap: 24,
    defense: 1,
    morale: 5,
    workers: 1,
    sector: 'trade',
    accentColor: '#FB923C',
  },
  farm: {
    kind: 'farm',
    name: 'Garden Condo Units',
    shortName: 'Garden Condo',
    shortDesc: 'Eco condo building housing 55–90 residents with rooftop hydroponic gardens.',
    category: 'housing',
    radius: 3.2,
    cost: { gold: 28, wood: 34, stone: 22 },
    produces: { food: 18, gold: 6 },
    storageBonus: { food: 70 },
    popCap: 55,
    defense: 0,
    morale: 6,
    workers: 2,
    sector: 'farming',
    accentColor: '#84CC16',
  },
  bakery: {
    kind: 'bakery',
    name: 'Café & Corner Suites',
    shortName: 'Café Suites',
    shortDesc: 'Neighborhood café building with upstairs residential suites serving fresh meals.',
    category: 'food',
    radius: 2.5,
    cost: { gold: 30, wood: 32, stone: 28 },
    produces: { food: 28 },
    consumes: { wood: 1 },
    storageBonus: { food: 120 },
    popCap: 8,
    defense: 0,
    morale: 7,
    workers: 2,
    sector: 'farming',
    accentColor: '#FDE047',
  },
  lumber: {
    kind: 'lumber',
    name: 'Timber Loft Homes',
    shortName: 'Timber Lofts',
    shortDesc: 'Mass-timber private loft building producing structural wood & crafts.',
    category: 'extraction',
    radius: 2.7,
    cost: { gold: 26, wood: 18, stone: 16 },
    produces: { wood: 14 },
    popCap: 6,
    defense: 0,
    morale: 1,
    workers: 3,
    sector: 'timber',
    accentColor: '#A16207',
  },
  quarry: {
    kind: 'quarry',
    name: 'Stone Courtyard Homes',
    shortName: 'Courtyard Home',
    shortDesc: 'Architectural precast concrete home block supplying dressed stone.',
    category: 'extraction',
    radius: 3.0,
    cost: { gold: 32, wood: 40, stone: 10 },
    produces: { stone: 12 },
    popCap: 6,
    defense: 2,
    morale: 1,
    workers: 3,
    sector: 'mining',
    accentColor: '#94A3B8',
  },
  mine: {
    kind: 'mine',
    name: 'Ridge Terrace Condos',
    shortName: 'Ridge Condos',
    shortDesc: 'Hillside condo building integrated over a modern materials vault.',
    category: 'extraction',
    radius: 3.1,
    cost: { gold: 42, wood: 45, stone: 30 },
    produces: { ore: 10, stone: 3 },
    consumes: { wood: 1 },
    popCap: 8,
    defense: 2,
    morale: 0,
    workers: 3,
    sector: 'mining',
    accentColor: '#64748B',
  },
  warehouse: {
    kind: 'warehouse',
    name: 'Parcel & Mail Building',
    shortName: 'Mail Building',
    shortDesc: 'Residential concierge, locker & building storage hub for the block.',
    category: 'storage',
    radius: 2.9,
    cost: { gold: 28, wood: 50, stone: 34 },
    produces: {},
    storageBonus: { gold: 320, wood: 280, stone: 260, ore: 200, tools: 48 },
    popCap: 4,
    defense: 1,
    morale: 2,
    workers: 2,
    sector: 'trade',
    accentColor: '#CA8A04',
  },
  granary: {
    kind: 'granary',
    name: 'Pantry & Cold Suites',
    shortName: 'Pantry Bldg',
    shortDesc: 'Chilled grocery storage building keeping neighborhood food reserves fresh.',
    category: 'storage',
    radius: 2.4,
    cost: { gold: 24, wood: 38, stone: 28 },
    produces: {},
    storageBonus: { food: 340 },
    popCap: 4,
    defense: 0,
    morale: 3,
    workers: 1,
    sector: 'farming',
    accentColor: '#A3E635',
  },
  workshop: {
    kind: 'workshop',
    name: 'Live-Work Studio Bldg',
    shortName: 'Live-Work Bldg',
    shortDesc: 'Mixed residential studios fabricating smart fixtures & hardware tools.',
    category: 'industry',
    radius: 2.9,
    cost: { gold: 52, wood: 48, stone: 48 },
    produces: { tools: 5 },
    consumes: { ore: 3, wood: 2 },
    storageBonus: { tools: 70, ore: 70 },
    popCap: 8,
    defense: 2,
    morale: 4,
    workers: 3,
    sector: 'crafting',
    accentColor: '#F97316',
  },
  market: {
    kind: 'market',
    name: 'Mixed-Use Condo Mall',
    shortName: 'Condo Mall',
    shortDesc: 'Ground-floor retail arcade topped by residential condo suites.',
    category: 'industry',
    radius: 2.9,
    cost: { gold: 45, wood: 52, stone: 32 },
    produces: { gold: 20 },
    storageBonus: { gold: 200 },
    popCap: 12,
    defense: 0,
    morale: 6,
    workers: 3,
    sector: 'trade',
    accentColor: '#FBBF24',
  },
  dock: {
    kind: 'dock',
    name: 'Waterfront Condo Pier',
    shortName: 'Bay Condos',
    shortDesc: 'Coastal condo building overlooking a private marina deck and ferry stop.',
    category: 'civic',
    radius: 3.1,
    cost: { gold: 55, wood: 65, stone: 25 },
    produces: { gold: 10, food: 8 },
    storageBonus: { wood: 90, ore: 90 },
    popCap: 14,
    defense: 2,
    morale: 6,
    workers: 2,
    sector: 'trade',
    accentColor: '#0EA5E9',
  },
  tower: {
    kind: 'tower',
    name: 'Penthouse High-Rise',
    shortName: 'High-Rise',
    shortDesc: 'Slim residential high-rise with sky lounge enhancing neighborhood value.',
    category: 'civic',
    radius: 2.1,
    cost: { gold: 40, wood: 30, stone: 58 },
    produces: { gold: 6 },
    popCap: 18,
    defense: 22,
    morale: 6,
    workers: 2,
    sector: 'trade',
    accentColor: '#EF4444',
  },
  academy: {
    kind: 'academy',
    name: 'Civic Clubhouse Bldg',
    shortName: 'Clubhouse',
    shortDesc: 'Community fitness, library & co-working residential building.',
    category: 'civic',
    radius: 2.8,
    cost: { gold: 95, wood: 50, stone: 90, ore: 20 },
    produces: { gold: 14 },
    popCap: 10,
    defense: 8,
    morale: 10,
    workers: 3,
    sector: 'crafting',
    accentColor: '#38BDF8',
  },
};

export const RESOURCE_META: Record<ResourceKey, { label: string; short: string; color: string }> = {
  gold: { label: 'Gold', short: 'g', color: '#FBBF24' },
  wood: { label: 'Wood', short: 'w', color: '#FB923C' },
  stone: { label: 'Stone', short: 's', color: '#CBD5E1' },
  ore: { label: 'Ore', short: 'o', color: '#94A3B8' },
  food: { label: 'Food', short: 'f', color: '#A3E635' },
  tools: { label: 'Tools', short: 't', color: '#F97316' },
};

export const WORKER_SECTORS: Array<{ id: WorkerSector; label: string; color: string; hint: string }> = [
  { id: 'farming', label: 'Food', color: '#A3E635', hint: 'Garden Condos, Café Suites, Pantry Bldg' },
  { id: 'timber', label: 'Timber', color: '#C28246', hint: 'Timber Loft Homes' },
  { id: 'mining', label: 'Stone/Ore', color: '#94A3B8', hint: 'Courtyard Homes & Ridge Condos' },
  { id: 'crafting', label: 'Studios', color: '#F97316', hint: 'Live-Work Bldg & Clubhouse' },
  { id: 'trade', label: 'Property', color: '#38BDF8', hint: 'Mayor Home, Condos, Mail Bldg, Mall' },
];

export interface ContinentalTechDef {
  id: string;
  name: string;
  shortDesc: string;
  effectLabel: string;
  minTrades: number;
  cost: Partial<ResourceBundle>;
  era: number;
}

export const CONTINENTAL_TECHS: ContinentalTechDef[] = [
  {
    id: 'iron_pickaxes',
    name: 'Iron Pickaxes',
    shortDesc: 'Tempered mining tools strengthen every quarry and iron seam.',
    effectLabel: '+30% Stone & Ore',
    minTrades: 1,
    cost: { gold: 45, ore: 18, tools: 6 },
    era: 1,
  },
  {
    id: 'crop_rotation',
    name: 'Crop Rotation',
    shortDesc: 'Shared seasonal calendars multiply grain and bakery yields.',
    effectLabel: '+30% Food Output',
    minTrades: 2,
    cost: { gold: 55, wood: 40, tools: 8 },
    era: 1,
  },
  {
    id: 'sawmill_gears',
    name: 'Sawmill Gears',
    shortDesc: 'Iron-toothed waterwheels accelerate lumber harvesting.',
    effectLabel: '+30% Wood Output',
    minTrades: 3,
    cost: { gold: 70, stone: 35, tools: 12 },
    era: 2,
  },
  {
    id: 'granary_casks',
    name: 'Sealed Casks',
    shortDesc: 'Coopers & masons expand vaults and curb food spoilage.',
    effectLabel: '+40% Storage Cap',
    minTrades: 5,
    cost: { gold: 90, wood: 65, stone: 50, tools: 16 },
    era: 2,
  },
  {
    id: 'compass_charts',
    name: 'Compass Charts',
    shortDesc: 'Mapped sea lanes improve barter exchange rates & ship traffic.',
    effectLabel: '+25% Barter Value',
    minTrades: 7,
    cost: { gold: 120, ore: 40, tools: 22 },
    era: 3,
  },
  {
    id: 'steam_cranes',
    name: 'Counterweight Cranes',
    shortDesc: 'Continental guild engineering elevates every realm economy.',
    effectLabel: '+25% Global Output',
    minTrades: 10,
    cost: { gold: 180, stone: 90, ore: 65, tools: 32 },
    era: 4,
  },
];

export const CONTINENTAL_ERAS = [
  { era: 1, name: 'Frontier Settlements', minScore: 0 },
  { era: 2, name: 'River Barter Network', minScore: 1400 },
  { era: 3, name: 'Artisan Commonwealth', minScore: 3200 },
  { era: 4, name: 'Maritime Federation', minScore: 5800 },
  { era: 5, name: 'Golden Continent', minScore: 9500 },
];

export interface ContinentalState {
  era: number;
  eraName: string;
  growthScore: number;
  nextEraScore: number;
  totalTrades: number;
  totalPopulation: number;
  unlockedTechs: string[];
  tradeHistory: Array<{
    id: string;
    t: number;
    from: string;
    to: string;
    summary: string;
  }>;
  neighborCount: number;
  globalBonusMult: number;
}

export interface RealmBuilding {
  id: string;
  kind: BuildingKind;
  x: number;
  z: number;
  rotation: number;
  level: number; // 1..3
  builtBy: string;
  builtAt: number;
}

export interface WorkerAllocation {
  farming: number; // percentage weight (normalized)
  timber: number;
  mining: number;
  crafting: number;
  trade: number;
}

export interface LogisticsMetrics {
  workersNeeded: Record<WorkerSector, number>;
  workersAssigned: Record<WorkerSector, number>;
  totalNeeded: number;
  idleWorkers: number;
  sectorEfficiency: Record<WorkerSector, number>; // 0.35..1.5
  toolBonus: number;
  spoilagePerTick: number;
  storageFullKeys: ResourceKey[];
  sustainabilityScore: number; // 0..100
  foodSecurityTicks: number; // estimated ticks before food runs out (999 if surplus)
  chainStatus: 'thriving' | 'balanced' | 'strained' | 'critical';
}

export interface RealmEconomy {
  resources: ResourceBundle;
  storageCap: ResourceBundle;
  rates: ResourceBundle; // net per economy tick
  grossRates: ResourceBundle; // gross before consumption/spoilage
  population: number;
  popCap: number;
  morale: number; // 0..100
  defense: number;
  prosperity: number;
  taxRate: number; // 0..30 (%)
  rations: RationPolicy;
  foodPriority: FoodPriority;
  marketIndex: number; // dynamic market multiplier 0.75..1.45
  workerWeights: WorkerAllocation;
  logistics: LogisticsMetrics;
  foodFlow: FoodFlowMetrics;
  history: Array<{ t: number; gold: number; prosperity: number; morale: number }>;
}

export interface RealmTreeInstance {
  x: number;
  z: number;
  scale: number;
  hueShift: number;
  variant: 'pine' | 'broadleaf' | 'palm';
}

export interface RealmRockInstance {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  hasOre: boolean;
}

export interface RealmShrubInstance {
  x: number;
  z: number;
  scale: number;
  kind: 'bush' | 'flower' | 'reed';
}

export interface RealmAnimalInstance {
  id: string;
  kind: 'sheep' | 'deer' | 'bird' | 'dog' | 'cat' | 'horse';
  homeX: number;
  homeZ: number;
  phase: number;
  radius: number;
  habitatId?: string;
  crowdTolerance?: number; // distance in meters at which it avoids humans
}

export interface RealmLogEntry {
  id: string;
  t: number;
  sender: string;
  role?: 'director' | 'architect' | 'engineer' | 'qa';
  text: string;
  status?: 'ok' | 'info' | 'error';
}

export interface PlayerRealm {
  ownerId: string;
  ownerName: string;
  realmName: string;
  bannerColor: string;
  seed: number;
  biome: RealmBiome;
  islandRadius: number;
  castleTier: number;
  isAi?: boolean;
  aiSpecialty?: ResourceKey;
  aiDemand?: ResourceKey;
  aiPersonality?: string;
  trustScore?: number; // 0..100 community standing
  buildings: RealmBuilding[];
  economy: RealmEconomy;
  log: RealmLogEntry[];
  createdAt: number;
  lastTickAt: number;
}

export interface BiomePalette {
  label: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  waterColor: string;
  shallowWater: string;
  grassLow: string;
  grassHigh: string;
  rockColor: string;
  sandColor: string;
  treePrimary: string;
  treeSecondary: string;
  flowerColor: string;
  trunkColor: string;
  stoneWall: string;
  stoneTrim: string;
  sunColor: string;
  hemiSky: string;
  hemiGround: string;
}

export const BIOME_PALETTES: Record<RealmBiome, BiomePalette> = {
  highlands: {
    label: 'Emerald Highlands',
    skyTop: '#265485',
    skyHorizon: '#CBE3F2',
    fogColor: '#C9E1EF',
    waterColor: '#1E648B',
    shallowWater: '#48A9B8',
    grassLow: '#487A40',
    grassHigh: '#72A653',
    rockColor: '#6D747C',
    sandColor: '#D2C098',
    treePrimary: '#285A34',
    treeSecondary: '#448249',
    flowerColor: '#FDE047',
    trunkColor: '#5B402D',
    stoneWall: '#C7C1B7',
    stoneTrim: '#8A8378',
    sunColor: '#FFF2CE',
    hemiSky: '#B8DCF8',
    hemiGround: '#54683E',
  },
  terracotta: {
    label: 'Golden Terracotta',
    skyTop: '#28456E',
    skyHorizon: '#EFC9A2',
    fogColor: '#EAC39E',
    waterColor: '#2B687E',
    shallowWater: '#5BA5AD',
    grassLow: '#A47F4C',
    grassHigh: '#C89D5F',
    rockColor: '#98634B',
    sandColor: '#E2C59B',
    treePrimary: '#4D6F37',
    treeSecondary: '#739144',
    flowerColor: '#FB923C',
    trunkColor: '#5E3D28',
    stoneWall: '#D9C4A8',
    stoneTrim: '#9F7252',
    sunColor: '#FFE0AA',
    hemiSky: '#F7DABA',
    hemiGround: '#7B5B3B',
  },
  alpine: {
    label: 'Alpine Frost',
    skyTop: '#1D3E66',
    skyHorizon: '#D4E6F4',
    fogColor: '#D0E2F0',
    waterColor: '#245B7F',
    shallowWater: '#5CA5C2',
    grassLow: '#6D9292',
    grassHigh: '#DCE7EF',
    rockColor: '#627080',
    sandColor: '#B1C0CA',
    treePrimary: '#244C46',
    treeSecondary: '#3C6D64',
    flowerColor: '#BAE6FD',
    trunkColor: '#4A3A30',
    stoneWall: '#CBD3DB',
    stoneTrim: '#6F7C8B',
    sunColor: '#F3F8FF',
    hemiSky: '#CBE4FC',
    hemiGround: '#5A6E7D',
  },
  caldera: {
    label: 'Obsidian Caldera',
    skyTop: '#29273D',
    skyHorizon: '#C28261',
    fogColor: '#A1715C',
    waterColor: '#2D4356',
    shallowWater: '#587886',
    grassLow: '#514B46',
    grassHigh: '#756456',
    rockColor: '#3E393C',
    sandColor: '#7C695E',
    treePrimary: '#4F5938',
    treeSecondary: '#866537',
    flowerColor: '#F97316',
    trunkColor: '#3E2D24',
    stoneWall: '#918984',
    stoneTrim: '#4E4745',
    sunColor: '#FFC08A',
    hemiSky: '#E6B292',
    hemiGround: '#3E3330',
  },
  archipelago: {
    label: 'Azure Archipelago',
    skyTop: '#1A5E8E',
    skyHorizon: '#C6E9EC',
    fogColor: '#C2E5E9',
    waterColor: '#167698',
    shallowWater: '#3CC6C8',
    grassLow: '#489358',
    grassHigh: '#78B866',
    rockColor: '#7A8380',
    sandColor: '#E8D9AE',
    treePrimary: '#277246',
    treeSecondary: '#4FA05A',
    flowerColor: '#F472B6',
    trunkColor: '#694933',
    stoneWall: '#E0DAD0',
    stoneTrim: '#9C9283',
    sunColor: '#FFF6D8',
    hemiSky: '#B2E6F0',
    hemiGround: '#4A7250',
  },
};

export interface RealmClientMessage {
  type:
    | 'realm:build'
    | 'realm:upgrade'
    | 'realm:demolish'
    | 'realm:policy'
    | 'realm:workers'
    | 'realm:trade'
    | 'realm:barter'
    | 'realm:unlock_tech'
    | 'realm:chat'
    | 'realm:regenerate';
  payload: Record<string, unknown>;
}

export interface RealmServerMessage {
  type:
    | 'realm:init'
    | 'realm:update'
    | 'realm:all_updated'
    | 'realm:continent'
    | 'realm:removed'
    | 'realm:log'
    | 'realm:fx'
    | 'realm:busy';
  payload: Record<string, unknown>;
}
