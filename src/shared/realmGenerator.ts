import {
  BUILDING_CATALOG,
  CONTINENTAL_ERAS,
  WORKER_SECTORS,
  type BuildingKind,
  type ContinentalState,
  type HabitatSanctuary,
  type LogisticsMetrics,
  type PlayerRealm,
  type RealmAnimalInstance,
  type RealmBiome,
  type RealmBuilding,
  type RealmRockInstance,
  type RealmShrubInstance,
  type RealmTreeInstance,
  type ResourceBundle,
  type ResourceKey,
  type WorkerAllocation,
  type WorkerSector,
} from './realmTypes.ts';

export const REALM_BIOMES: RealmBiome[] = [
  'highlands',
  'terracotta',
  'alpine',
  'caldera',
  'archipelago',
];

export const ALL_RESOURCE_KEYS: ResourceKey[] = ['gold', 'wood', 'stone', 'ore', 'food', 'tools'];

const REALM_PREFIXES = [
  'Aether',
  'Sunward',
  'Iron',
  'Silver',
  'Amber',
  'Dawn',
  'Crown',
  'Storm',
  'High',
  'Verdant',
];
const REALM_SUFFIXES = [
  'Hold',
  'Vale',
  'Reach',
  'Keep',
  'Bastion',
  'Haven',
  'Watch',
  'March',
  'Citadel',
  'Crown',
];

export const DEFAULT_WORKER_WEIGHTS: WorkerAllocation = {
  farming: 26,
  timber: 20,
  mining: 24,
  crafting: 15,
  trade: 15,
};

export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function emptyBundle(): ResourceBundle {
  return { gold: 0, wood: 0, stone: 0, ore: 0, food: 0, tools: 0 };
}

/**
 * Shared deterministic ground height function for larger dynamic islands (72–80m radius).
 * Includes:
 * - Flat royal courtyard plateau in the center for clean castle construction
 * - Rolling verdant hills & terraced meadows
 * - Elevated northern/side mineral ridge for quarrying & mining
 * - Shallow coastal bay/cove on one shoreline + gentle sandy beaches
 */
export function getRealmGroundHeight(x: number, z: number, seed: number, islandRadius = 74): number {
  const dist = Math.hypot(x, z);
  const p1 = (seed % 997) * 0.017;
  const p2 = ((seed >> 5) % 883) * 0.019;
  const p3 = ((seed >> 9) % 751) * 0.023;
  const angle = Math.atan2(z, x);

  // Subtle organic coastline shape so each island silhouette is distinct
  const coastWarp =
    1 +
    Math.sin(angle * 3 + p1 * 2.1) * 0.09 +
    Math.cos(angle * 5 - p2 * 1.4) * 0.05;
  const effRadius = islandRadius * coastWarp;

  // Flat square downtown plateau so Mayor's Residence courtyard, grid roads & condos sit level
  const sqDist = Math.max(Math.abs(x), Math.abs(z));
  const flatHalf = 28;
  const rollingNoise =
    Math.sin(x * 0.062 + p1) * Math.cos(z * 0.058 + p2) * 2.25 +
    Math.sin((x - z) * 0.095 + p3) * 1.1 +
    Math.cos(x * 0.14 + z * 0.12 + p1) * 0.45;

  const plateauBlend = Math.max(0, Math.min(1, (sqDist - flatHalf) / 16));
  let h = 2.9 + rollingNoise * plateauBlend;

  // Dramatic highland ore ridge on one quadrant
  const ridgeAngle = (seed % 628) / 100 - Math.PI;
  const angDiff = Math.atan2(Math.sin(angle - ridgeAngle), Math.cos(angle - ridgeAngle));
  const ridgeMask = Math.max(0, Math.cos(angDiff * 1.45));
  if (dist > 22 && dist < effRadius * 0.86) {
    const radial = Math.sin(((dist - 22) / (effRadius * 0.64)) * Math.PI);
    h += radial * ridgeMask * ridgeMask * 6.4;
  }

  // Secondary rolling hills opposite the ridge
  const rimBump = Math.sin(angle * 4 + p1 * 2.6) * 0.5 + 0.5;
  if (dist > effRadius * 0.52 && dist < effRadius * 0.88) {
    const t = Math.sin(((dist - effRadius * 0.52) / (effRadius * 0.36)) * Math.PI);
    h += t * rimBump * 3.1;
  }

  // Small tranquil inland pond basin away from the courtyard
  const pondAngle = ridgeAngle + Math.PI * 0.72;
  const pondX = Math.cos(pondAngle) * 34;
  const pondZ = Math.sin(pondAngle) * 34;
  const pondDist = Math.hypot(x - pondX, z - pondZ);
  if (pondDist < 12) {
    const pt = 1 - pondDist / 12;
    h -= pt * pt * 4.2;
  }

  // Coastal harbor cove for trade piers
  const coveAngle = ridgeAngle + Math.PI;
  const coveDiff = Math.atan2(Math.sin(angle - coveAngle), Math.cos(angle - coveAngle));
  if (Math.abs(coveDiff) < 0.42 && dist > effRadius * 0.58) {
    const cm = 1 - Math.abs(coveDiff) / 0.42;
    h -= cm * 1.85;
  }

  // Smooth island shoreline slope falling beneath water (y=0)
  const edgeStart = effRadius * 0.77;
  if (dist > edgeStart) {
    const t = Math.min(1.8, (dist - edgeStart) / (effRadius * 0.32));
    h -= t * t * 7.8;
  }

  return h;
}

export function getInlandPondCenter(seed: number): { x: number; z: number } {
  const ridgeAngle = (seed % 628) / 100 - Math.PI;
  const pondAngle = ridgeAngle + Math.PI * 0.72;
  return { x: Math.cos(pondAngle) * 34, z: Math.sin(pondAngle) * 34 };
}

/**
 * Picks undisturbed natural habitat pockets far away from all human buildings and plazas
 * so pets and wildlife live in their own ecological communities.
 */
export function findBestSanctuarySpot(
  seed: number,
  islandRadius: number,
  buildings: RealmBuilding[],
  existing: Array<{ x: number; z: number }>,
  preferHigh: boolean,
  offsetSeed: number
): { x: number; z: number } {
  const rng = mulberry32((seed ^ offsetSeed) >>> 0);
  let bestX = Math.cos(offsetSeed) * (islandRadius * 0.56);
  let bestZ = Math.sin(offsetSeed) * (islandRadius * 0.56);
  let bestScore = -Infinity;

  for (let i = 0; i < 64; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = islandRadius * (0.44 + rng() * 0.25);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const y = getRealmGroundHeight(x, z, seed, islandRadius);
    if (y < 0.85 || y > 7.4) continue;

    let minBldDist = Infinity;
    for (const b of buildings) {
      const d = Math.hypot(x - b.x, z - b.z) - BUILDING_CATALOG[b.kind].radius;
      if (d < minBldDist) minBldDist = d;
    }
    let minOther = Infinity;
    for (const s of existing) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < minOther) minOther = d;
    }
    // Strongly favor sites far from human buildings AND separated from other sanctuaries
    const heightScore = preferHigh ? y * 1.4 : -Math.abs(y - 2.6) * 1.2;
    const score = Math.min(34, minBldDist) * 2.2 + Math.min(28, minOther) * 1.1 + heightScore;
    if (score > bestScore) {
      bestScore = score;
      bestX = x;
      bestZ = z;
    }
  }
  return { x: bestX, z: bestZ };
}

export function createHabitatSanctuaries(
  seed: number,
  islandRadius: number,
  biome: RealmBiome,
  buildings: RealmBuilding[]
): HabitatSanctuary[] {
  const specs: Array<{
    id: string;
    name: string;
    kind: HabitatSanctuary['kind'];
    species: HabitatSanctuary['species'];
    preferHigh: boolean;
    cap: number;
    salt: number;
  }> = [
    {
      id: 'hab-pack',
      name: biome === 'alpine' ? 'Pine Hollow Pack' : 'Outer Woodland Pack',
      kind: 'woodland',
      species: ['dog', 'deer'],
      preferHigh: false,
      cap: 7,
      salt: 0x223344,
    },
    {
      id: 'hab-meadow',
      name: 'Quiet Meadow Colony',
      kind: 'meadow',
      species: ['cat', 'sheep'],
      preferHigh: false,
      cap: 9,
      salt: 0x556677,
    },
    {
      id: 'hab-pasture',
      name: 'High Ridge Pasture',
      kind: 'pasture',
      species: ['horse', 'deer'],
      preferHigh: true,
      cap: 7,
      salt: 0x8899aa,
    },
  ];

  const placed: Array<{ x: number; z: number }> = [];
  const result: HabitatSanctuary[] = [];
  for (const sp of specs) {
    const spot = findBestSanctuarySpot(seed, islandRadius, buildings, placed, sp.preferHigh, sp.salt);
    placed.push(spot);
    result.push({
      id: sp.id,
      name: sp.name,
      kind: sp.kind,
      species: sp.species,
      x: spot.x,
      z: spot.z,
      radius: 10.5,
      carryingCapacity: sp.cap,
      crowdStress: 0,
      relocations: 0,
    });
  }
  return result;
}

export function generateRealmProps(
  seed: number,
  islandRadius: number,
  biome: RealmBiome,
  buildings: RealmBuilding[]
): {
  trees: RealmTreeInstance[];
  rocks: RealmRockInstance[];
  shrubs: RealmShrubInstance[];
  animals: RealmAnimalInstance[];
  sanctuaries: HabitatSanctuary[];
} {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const trees: RealmTreeInstance[] = [];
  const rocks: RealmRockInstance[] = [];
  const shrubs: RealmShrubInstance[] = [];
  const animals: RealmAnimalInstance[] = [];
  const sanctuaries = createHabitatSanctuaries(seed, islandRadius, biome, buildings);

  const isClear = (x: number, z: number, minPad: number) => {
    for (const b of buildings) {
      const def = BUILDING_CATALOG[b.kind];
      if (Math.hypot(x - b.x, z - b.z) < def.radius + minPad) return false;
    }
    return true;
  };

  // Rich lush forest groves (up to 240 realistic textured trees across the island)
  for (let i = 0; i < 640 && trees.length < 240; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 14.2 + Math.pow(rng(), 0.72) * (islandRadius * 0.85 - 14.2);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = getRealmGroundHeight(x, z, seed, islandRadius);
    if (y < 0.85 || y > 7.9) continue;
    if (!isClear(x, z, 2.4)) continue;

    let variant: RealmTreeInstance['variant'] = 'pine';
    if (biome === 'archipelago' && y < 2.2) variant = 'palm';
    else if (biome === 'terracotta' && rng() < 0.65) variant = 'broadleaf';
    else if (biome === 'highlands' && rng() < 0.58) variant = 'broadleaf';
    else if (biome === 'alpine') variant = rng() < 0.82 ? 'pine' : 'broadleaf';
    else if (rng() < 0.45) variant = 'broadleaf';

    trees.push({
      x,
      z,
      scale: 0.82 + rng() * 0.94,
      hueShift: (rng() - 0.5) * 0.22,
      variant,
    });
  }

  // Boulders & glistening ore-vein rock outcrops on highlands
  for (let i = 0; i < 200 && rocks.length < 78; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 15 + rng() * (islandRadius * 0.9 - 15);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = getRealmGroundHeight(x, z, seed, islandRadius);
    if (y < -0.3) continue;
    if (!isClear(x, z, 2.1)) continue;
    const hasOre = y > 4.6 && rng() < 0.55;
    rocks.push({
      x,
      z,
      scale: 0.6 + rng() * 1.15,
      rotY: rng() * Math.PI * 2,
      hasOre,
    });
  }

  // Lush bushes, wildflower meadows, and shoreline reeds
  for (let i = 0; i < 560 && shrubs.length < 220; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 12 + Math.pow(rng(), 0.76) * (islandRadius * 0.86 - 12);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = getRealmGroundHeight(x, z, seed, islandRadius);
    if (y < 0.1 || y > 6.8) continue;
    if (!isClear(x, z, 1.55)) continue;
    const kind: RealmShrubInstance['kind'] =
      y < 0.9 ? 'reed' : rng() < 0.44 ? 'flower' : 'bush';
    shrubs.push({
      x,
      z,
      scale: 0.72 + rng() * 0.78,
      kind,
    });
  }

  // Spawn ALL pets & wildlife strictly inside their undisturbed Habitat Sanctuaries (far from human crowds!)
  const packHab = sanctuaries[0];
  const meadowHab = sanctuaries[1];
  const pastureHab = sanctuaries[2];

  // Dogs live in their own woodland pack sanctuary avoiding human crowds
  for (let i = 0; i < 4; i++) {
    animals.push({
      id: `dog-${i}`,
      kind: 'dog',
      homeX: packHab.x + (rng() - 0.5) * 6,
      homeZ: packHab.z + (rng() - 0.5) * 6,
      phase: rng() * Math.PI * 2,
      radius: 4.5 + rng() * 3.5,
      habitatId: packHab.id,
      crowdTolerance: 14.5,
    });
  }
  for (let i = 0; i < 4; i++) {
    animals.push({
      id: `deer-${i}`,
      kind: 'deer',
      homeX: (i % 2 === 0 ? packHab.x : pastureHab.x) + (rng() - 0.5) * 8,
      homeZ: (i % 2 === 0 ? packHab.z : pastureHab.z) + (rng() - 0.5) * 8,
      phase: rng() * Math.PI * 2,
      radius: 5.5 + rng() * 4.5,
      habitatId: i % 2 === 0 ? packHab.id : pastureHab.id,
      crowdTolerance: 16.5,
    });
  }

  // Cats form a quiet colony in the outer sunlit meadow thicket
  for (let i = 0; i < 4; i++) {
    animals.push({
      id: `cat-${i}`,
      kind: 'cat',
      homeX: meadowHab.x + (rng() - 0.5) * 6,
      homeZ: meadowHab.z + (rng() - 0.5) * 6,
      phase: rng() * Math.PI * 2,
      radius: 3.8 + rng() * 2.8,
      habitatId: meadowHab.id,
      crowdTolerance: 13.0,
    });
  }
  for (let i = 0; i < 7; i++) {
    animals.push({
      id: `sheep-${i}`,
      kind: 'sheep',
      homeX: meadowHab.x + (rng() - 0.5) * 9,
      homeZ: meadowHab.z + (rng() - 0.5) * 9,
      phase: rng() * Math.PI * 2,
      radius: 4.8 + rng() * 3.5,
      habitatId: meadowHab.id,
      crowdTolerance: 12.5,
    });
  }

  // Horses graze in the secluded high ridge pasture
  for (let i = 0; i < 4; i++) {
    animals.push({
      id: `horse-${i}`,
      kind: 'horse',
      homeX: pastureHab.x + (rng() - 0.5) * 7,
      homeZ: pastureHab.z + (rng() - 0.5) * 7,
      phase: rng() * Math.PI * 2,
      radius: 6.2 + rng() * 4.2,
      habitatId: pastureHab.id,
      crowdTolerance: 15.5,
    });
  }

  // Coastal birds soar above the outer tree canopy and shoreline
  for (let i = 0; i < 10; i++) {
    const ba = (i / 10) * Math.PI * 2;
    animals.push({
      id: `bird-${i}`,
      kind: 'bird',
      homeX: Math.cos(ba) * (islandRadius * 0.56),
      homeZ: Math.sin(ba) * (islandRadius * 0.56),
      phase: rng() * Math.PI * 2,
      radius: 14 + rng() * 18,
      crowdTolerance: 18,
    });
  }

  return { trees, rocks, shrubs, animals, sanctuaries };
}

export function getUpgradeCost(kind: BuildingKind, currentLevel: number): ResourceBundle {
  const base = BUILDING_CATALOG[kind].cost;
  const mult = currentLevel === 1 ? 1.55 : 2.35;
  if (kind === 'keep') {
    const km = currentLevel === 1 ? 1 : currentLevel === 2 ? 2.1 : 3.4;
    return {
      gold: Math.round(90 * km),
      wood: Math.round(80 * km),
      stone: Math.round(95 * km),
      ore: Math.round(25 * km),
      food: 0,
      tools: Math.round(4 * km),
    };
  }
  return {
    gold: Math.round(Math.max(20, base.gold ?? 0) * mult),
    wood: Math.round(Math.max(20, base.wood ?? 0) * mult),
    stone: Math.round(Math.max(15, base.stone ?? 0) * mult),
    ore: Math.round((base.ore ?? 0) * mult),
    food: 0,
    tools: currentLevel >= 2 ? 4 : 1,
  };
}

export function canAfford(have: ResourceBundle, cost: Partial<ResourceBundle>): boolean {
  for (const k of ALL_RESOURCE_KEYS) {
    if ((have[k] ?? 0) < (cost[k] ?? 0)) return false;
  }
  return true;
}

export function spendResources(have: ResourceBundle, cost: Partial<ResourceBundle>): void {
  for (const k of ALL_RESOURCE_KEYS) {
    have[k] = Math.max(0, Math.round((have[k] ?? 0) - (cost[k] ?? 0)));
  }
}

export function computeBarterQuote(
  giveResource: ResourceKey,
  giveAmount: number,
  wantResource: ResourceKey,
  target: PlayerRealm,
  continent?: ContinentalState
): { receiveAmount: number; ratio: number } {
  const baseValue: Record<ResourceKey, number> = {
    gold: 1.0,
    food: 0.72,
    wood: 0.85,
    stone: 1.05,
    ore: 1.55,
    tools: 4.4,
  };
  let mult = 0.92;
  const trust = target.trustScore ?? 55;
  mult += (trust - 50) * 0.003; // better trust = better rates
  if (target.isAi) {
    if (target.aiDemand === giveResource) mult += 0.22; // they crave what you offer!
    if (target.aiSpecialty === wantResource) mult += 0.18; // they have surplus of what you want!
  }
  if (continent?.unlockedTechs.includes('compass_charts')) {
    mult += 0.25;
  }
  mult = Math.max(0.65, Math.min(1.65, mult));
  const raw = (giveAmount * baseValue[giveResource] * mult) / baseValue[wantResource];
  return {
    receiveAmount: Math.max(1, Math.round(raw)),
    ratio: Number((raw / Math.max(1, giveAmount)).toFixed(2)),
  };
}

export function computeRealmMetrics(realm: PlayerRealm, continent?: ContinentalState): void {
  const eco = realm.economy;
  const techs = new Set(continent?.unlockedTechs ?? []);
  const globalTechMult = techs.has('steam_cranes') ? 1.25 : 1.0;
  const storageTechMult = techs.has('granary_casks') ? 1.4 : 1.0;
  const miningTechMult = techs.has('iron_pickaxes') ? 1.3 : 1.0;
  const foodTechMult = techs.has('crop_rotation') ? 1.3 : 1.0;
  const woodTechMult = techs.has('sawmill_gears') ? 1.3 : 1.0;
  const eraMult = continent ? continent.globalBonusMult : 1.0;

  let popCap = 0;
  let defense = 0;
  let moraleBonus = 0;
  let academyBonus = 1;
  let quartersBonus = 0;
  let granaryCount = 0;

  const cap = emptyBundle();
  const workersNeeded: Record<WorkerSector, number> = {
    farming: 0,
    timber: 0,
    mining: 0,
    crafting: 0,
    trade: 0,
  };
  const gross = emptyBundle();
  const upkeep = emptyBundle();

  for (const b of realm.buildings) {
    const def = BUILDING_CATALOG[b.kind];
    const lvlMult = 1 + (b.level - 1) * 0.55;
    popCap += Math.round(def.popCap * (1 + (b.level - 1) * 0.5));
    defense += Math.round(def.defense * lvlMult);
    moraleBonus += def.morale;
    if (b.kind === 'academy') academyBonus += 0.14 * b.level;
    if (b.kind === 'quarters') quartersBonus += 0.05 * b.level;
    if (b.kind === 'granary') granaryCount += b.level;

    if (def.workers > 0 && def.sector) {
      workersNeeded[def.sector] += Math.max(1, Math.round(def.workers * (1 + (b.level - 1) * 0.3)));
    }
    if (def.storageBonus) {
      for (const k of ALL_RESOURCE_KEYS) {
        cap[k] += Math.round((def.storageBonus[k] ?? 0) * (1 + (b.level - 1) * 0.65));
      }
    }
    for (const k of ALL_RESOURCE_KEYS) {
      if (def.produces[k]) gross[k] += (def.produces[k] ?? 0) * lvlMult;
      if (def.consumes?.[k]) upkeep[k] += (def.consumes[k] ?? 0) * lvlMult;
    }
  }

  // Apply storage cap multiplier
  for (const k of ALL_RESOURCE_KEYS) {
    cap[k] = Math.max(k === 'tools' ? 45 : 140, Math.round(cap[k] * storageTechMult));
  }
  eco.storageCap = cap;
  eco.popCap = Math.max(14, popCap);
  eco.defense = defense;

  // Normalize worker weights and allocate available population
  const weights = eco.workerWeights || DEFAULT_WORKER_WEIGHTS;
  const totalWeight = Math.max(1, weights.farming + weights.timber + weights.mining + weights.crafting + weights.trade);
  const totalNeeded = WORKER_SECTORS.reduce((s, sec) => s + workersNeeded[sec.id], 0);
  const workersAssigned: Record<WorkerSector, number> = {
    farming: 0,
    timber: 0,
    mining: 0,
    crafting: 0,
    trade: 0,
  };

  let assignedSum = 0;
  for (const sec of WORKER_SECTORS) {
    const share = Math.floor((eco.population * weights[sec.id]) / totalWeight);
    workersAssigned[sec.id] = share;
    assignedSum += share;
  }
  // Distribute rounding remainder to highest-need sector
  let rem = eco.population - assignedSum;
  for (const sec of WORKER_SECTORS) {
    if (rem <= 0) break;
    if (workersAssigned[sec.id] < workersNeeded[sec.id]) {
      workersAssigned[sec.id] += 1;
      rem -= 1;
    }
  }
  const idleWorkers = Math.max(0, eco.population - Math.min(eco.population, totalNeeded));

  // Tool bonus scales from stocked tools (crafted in Artisan Forges)
  const toolBonus = 1 + Math.min(0.45, eco.resources.tools * 0.015);

  // Explicit Food Extraction -> Refinement -> Storage -> Consumption & Distribution Priority
  const foodPriority = eco.foodPriority || 'balanced';
  const ratioMult =
    (eco.rations === 'feast' ? 1.45 : eco.rations === 'rationed' ? 0.68 : 1.0) *
    (foodPriority === 'stockpile' ? 0.72 : 1.0);

  const workerPop = Math.min(eco.population, Math.max(1, totalNeeded));
  const housingPop = Math.max(0, eco.population - workerPop);

  const rawExtracted = realm.buildings
    .filter((b) => b.kind === 'farm' || b.kind === 'condo' || b.kind === 'dock' || b.kind === 'keep')
    .reduce((s, b) => s + (BUILDING_CATALOG[b.kind].produces.food ?? 0) * (1 + (b.level - 1) * 0.55), 0);
  const refinedFood = realm.buildings
    .filter((b) => b.kind === 'bakery')
    .reduce((s, b) => s + (BUILDING_CATALOG[b.kind].produces.food ?? 0) * (1 + (b.level - 1) * 0.55), 0);

  const workerDemand = workerPop * 0.36 * ratioMult;
  const housingDemand = housingPop * 0.28 * ratioMult;
  const foodDemand = workerDemand + housingDemand;

  const foodRatio = workersNeeded.farming > 0 ? Math.min(1.25, workersAssigned.farming / workersNeeded.farming) : 1.0;
  const estFoodProd = (rawExtracted + refinedFood) * Math.max(0.35, foodRatio) * foodTechMult * academyBonus;
  const spoilageBase = Math.max(0, eco.resources.food - cap.food * 0.65) * 0.04;
  const spoilagePerTick = Math.round(
    spoilageBase * Math.max(0.2, 1 - granaryCount * 0.25) * (techs.has('granary_casks') ? 0.5 : 1.0)
  );
  const preFoodBalance = estFoodProd - foodDemand - spoilagePerTick;

  // Allocate available food according to foodPriority
  const availableFoodPool = Math.max(0, eco.resources.food + estFoodProd - spoilagePerTick);
  let workerFedRatio = 1.0;
  let housingFedRatio = 1.0;
  if (foodPriority === 'workers_first') {
    workerFedRatio = workerDemand > 0 ? Math.min(1, availableFoodPool / workerDemand) : 1;
    const leftover = Math.max(0, availableFoodPool - workerDemand);
    housingFedRatio = housingDemand > 0 ? Math.min(1, leftover / housingDemand) : 1;
  } else if (foodPriority === 'growth_first') {
    housingFedRatio = housingDemand > 0 ? Math.min(1, availableFoodPool / housingDemand) : 1;
    const leftover = Math.max(0, availableFoodPool - housingDemand);
    workerFedRatio = workerDemand > 0 ? Math.min(1, leftover / workerDemand) : 1;
  } else {
    const combined = foodDemand > 0 ? Math.min(1, availableFoodPool / foodDemand) : 1;
    workerFedRatio = combined;
    housingFedRatio = combined;
  }

  eco.foodFlow = {
    extracted: Math.round(rawExtracted * Math.max(0.4, foodRatio) * foodTechMult),
    refined: Math.round(refinedFood * Math.max(0.4, foodRatio) * foodTechMult),
    spoiled: spoilagePerTick,
    consumedWorkers: Math.round(workerDemand),
    consumedHousing: Math.round(housingDemand),
    netSurplus: Math.round(estFoodProd - foodDemand - spoilagePerTick),
    workerFedRatio: Number(workerFedRatio.toFixed(2)),
    housingFedRatio: Number(housingFedRatio.toFixed(2)),
  };

  const taxPenalty = (eco.taxRate - 10) * 1.25;
  const rationMorale =
    eco.rations === 'feast' ? 14 : eco.rations === 'rationed' ? -14 : 3;
  const priorityMorale =
    foodPriority === 'stockpile' ? -6 : foodPriority === 'growth_first' ? 5 : 0;
  const foodMorale = eco.resources.food <= 5 ? -22 : preFoodBalance < 0 ? -12 : 7;
  const targetMorale = Math.max(
    15,
    Math.min(100, Math.round(62 + moraleBonus + rationMorale + priorityMorale + foodMorale - taxPenalty))
  );
  eco.morale = Math.round(eco.morale + (targetMorale - eco.morale) * 0.35);

  const workerFeedBoost =
    foodPriority === 'workers_first' ? 0.1 + workerFedRatio * 0.98 : 0.45 + workerFedRatio * 0.55;
  const moraleEff = (0.6 + (eco.morale / 100) * 0.55 + Math.min(0.2, quartersBonus)) * workerFeedBoost;
  const starvePenalty = eco.resources.food <= 0 ? 0.62 : 1.0;

  const sectorEfficiency: Record<WorkerSector, number> = {
    farming: 1,
    timber: 1,
    mining: 1,
    crafting: 1,
    trade: 1,
  };
  for (const sec of WORKER_SECTORS) {
    const need = workersNeeded[sec.id];
    const staff = need > 0 ? Math.min(1.2, Math.max(0.42, workersAssigned[sec.id] / need)) : 1.0;
    sectorEfficiency[sec.id] = Number(
      (staff * moraleEff * starvePenalty * toolBonus * academyBonus * globalTechMult * eraMult).toFixed(2)
    );
  }

  // Crafting checks ore/wood supply so logistics chain is genuinely interconnected
  const canCraftTools =
    gross.tools > 0 && eco.resources.ore >= Math.max(1, Math.floor(upkeep.ore * 0.5)) && eco.resources.wood >= 2;
  const craftEff = canCraftTools ? sectorEfficiency.crafting : 0;

  const grossOut: ResourceBundle = {
    gold: Math.round(
      (eco.population * (eco.taxRate / 100) * 1.45 + gross.gold * eco.marketIndex) * sectorEfficiency.trade
    ),
    wood: Math.round(gross.wood * sectorEfficiency.timber * woodTechMult),
    stone: Math.round(gross.stone * sectorEfficiency.mining * miningTechMult),
    ore: Math.round(gross.ore * sectorEfficiency.mining * miningTechMult),
    food: Math.round(gross.food * sectorEfficiency.farming * foodTechMult),
    tools: Math.round(gross.tools * craftEff),
  };

  const netWood = grossOut.wood - Math.round(upkeep.wood);
  const netOre = grossOut.ore - (canCraftTools ? Math.round(upkeep.ore) : 0);
  const netFood = grossOut.food - Math.round(foodDemand) - spoilagePerTick;

  eco.grossRates = grossOut;
  eco.rates = {
    gold: grossOut.gold,
    wood: netWood,
    stone: grossOut.stone,
    ore: netOre,
    food: netFood,
    tools: grossOut.tools,
  };

  // Detect full storage
  const storageFullKeys = ALL_RESOURCE_KEYS.filter((k) => eco.resources[k] >= cap[k]);

  const foodSecurityTicks =
    eco.rates.food >= 0
      ? 999
      : Math.max(0, Math.floor(eco.resources.food / Math.max(1, Math.abs(eco.rates.food))));

  const avgStaff =
    totalNeeded > 0 ? Math.min(1, eco.population / totalNeeded) : 1;
  const storagePenalty = storageFullKeys.length * 6;
  const sustainabilityScore = Math.max(
    10,
    Math.min(
      100,
      Math.round(
        (eco.rates.food >= 0 ? 35 : 10) +
          eco.morale * 0.3 +
          avgStaff * 25 +
          (eco.resources.tools > 0 ? 10 : 0) -
          storagePenalty
      )
    )
  );

  let chainStatus: LogisticsMetrics['chainStatus'] = 'balanced';
  if (eco.resources.food <= 5 || sustainabilityScore < 35) chainStatus = 'critical';
  else if (eco.rates.food < 0 || storageFullKeys.length >= 2 || avgStaff < 0.72) chainStatus = 'strained';
  else if (sustainabilityScore >= 78) chainStatus = 'thriving';

  eco.logistics = {
    workersNeeded,
    workersAssigned,
    totalNeeded,
    idleWorkers,
    sectorEfficiency,
    toolBonus: Number(toolBonus.toFixed(2)),
    spoilagePerTick,
    storageFullKeys,
    sustainabilityScore,
    foodSecurityTicks,
    chainStatus,
  };

  const keep = realm.buildings.find((b) => b.kind === 'keep');
  realm.castleTier = keep
    ? Math.min(5, keep.level + (realm.buildings.length >= 10 ? 1 : 0) + (eco.resources.tools >= 20 ? 1 : 0))
    : 1;

  eco.prosperity = Math.round(
    eco.population * 12 +
      defense * 6 +
      eco.morale * 4 +
      realm.buildings.reduce((s, b) => s + b.level * 48, 0) +
      eco.resources.gold * 0.32 +
      eco.resources.tools * 18
  );
}

export function createUniquePlayerRealm(
  ownerId: string,
  ownerName: string,
  bannerColor: string,
  roomId: string,
  salt = 0,
  forcedBiome?: RealmBiome
): PlayerRealm {
  const seed = hashSeed(`${roomId}:${ownerId}:${ownerName}:${salt}`);
  const rng = mulberry32(seed);
  const biome = forcedBiome ?? REALM_BIOMES[Math.floor(rng() * REALM_BIOMES.length)];
  const islandRadius = 72 + Math.floor(rng() * 8);
  const prefix = REALM_PREFIXES[Math.floor(rng() * REALM_PREFIXES.length)];
  const suffix = REALM_SUFFIXES[Math.floor(rng() * REALM_SUFFIXES.length)];
  const now = Date.now();

  // Orthogonal square downtown block layout:
  // Center (0,0): Mayor's Residence with spacious +Z courtyard
  // Inner Downtown Ring (±16m / ±18m): condos & mixed-use buildings facing the square avenues
  // Outer Residential Blocks (±30m): private homes & duplex townhomes a couple blocks out
  const starterBuildings: RealmBuilding[] = [
    { id: `b-${ownerId}-keep`, kind: 'keep', x: 0, z: 0, rotation: 0, level: 1, builtBy: 'City Charter', builtAt: now },
    { id: `b-${ownerId}-condo1`, kind: 'condo', x: -16, z: -2, rotation: Math.PI / 2, level: 1, builtBy: 'Urban Planner', builtAt: now },
    { id: `b-${ownerId}-farm1`, kind: 'farm', x: 16, z: -2, rotation: -Math.PI / 2, level: 1, builtBy: 'Urban Planner', builtAt: now },
    { id: `b-${ownerId}-bakery1`, kind: 'bakery', x: -16, z: 16, rotation: 0, level: 1, builtBy: 'Downtown Grocer', builtAt: now },
    { id: `b-${ownerId}-market1`, kind: 'market', x: 16, z: 16, rotation: 0, level: 1, builtBy: 'City Architect', builtAt: now },
    { id: `b-${ownerId}-warehouse1`, kind: 'warehouse', x: 0, z: -18, rotation: 0, level: 1, builtBy: 'Property Lead', builtAt: now },
    { id: `b-${ownerId}-lumber1`, kind: 'lumber', x: -16, z: -18, rotation: 0, level: 1, builtBy: 'Urban Planner', builtAt: now },
    { id: `b-${ownerId}-mine1`, kind: 'mine', x: 16, z: -18, rotation: 0, level: 1, builtBy: 'Urban Planner', builtAt: now },
    { id: `b-${ownerId}-quarters1`, kind: 'quarters', x: -30, z: 0, rotation: Math.PI / 2, level: 1, builtBy: 'Home Builder', builtAt: now },
    { id: `b-${ownerId}-house1`, kind: 'house', x: 30, z: 0, rotation: -Math.PI / 2, level: 1, builtBy: 'Home Builder', builtAt: now },
    { id: `b-${ownerId}-house2`, kind: 'house', x: -30, z: 16, rotation: Math.PI / 2, level: 1, builtBy: 'Home Builder', builtAt: now },
    { id: `b-${ownerId}-house3`, kind: 'house', x: 30, z: 16, rotation: -Math.PI / 2, level: 1, builtBy: 'Home Builder', builtAt: now },
  ];

  const resources: ResourceBundle = {
    gold: 210 + (biome === 'terracotta' ? 50 : 0),
    wood: 185 + (biome === 'highlands' ? 50 : 0),
    stone: 145 + (biome === 'alpine' ? 50 : 0),
    ore: 42 + (biome === 'caldera' ? 35 : 0),
    food: 150 + (biome === 'archipelago' ? 40 : 0),
    tools: 6,
  };

  const realm: PlayerRealm = {
    ownerId,
    ownerName,
    realmName: `${prefix} ${suffix}`,
    bannerColor,
    seed,
    biome,
    islandRadius,
    castleTier: 1,
    trustScore: 60,
    buildings: starterBuildings,
    economy: {
      resources,
      storageCap: emptyBundle(),
      rates: emptyBundle(),
      grossRates: emptyBundle(),
      population: 62,
      popCap: 80,
      morale: 78,
      defense: 25,
      prosperity: 0,
      taxRate: 12,
      rations: 'standard',
      foodPriority: 'balanced',
      marketIndex: 1.0,
      workerWeights: { ...DEFAULT_WORKER_WEIGHTS },
      foodFlow: {
        extracted: 22,
        refined: 0,
        spoiled: 0,
        consumedWorkers: 4,
        consumedHousing: 2,
        netSurplus: 16,
        workerFedRatio: 1,
        housingFedRatio: 1,
      },
      logistics: {
        workersNeeded: { farming: 3, timber: 3, mining: 4, crafting: 0, trade: 1 },
        workersAssigned: { farming: 5, timber: 4, mining: 4, crafting: 2, trade: 3 },
        totalNeeded: 11,
        idleWorkers: 7,
        sectorEfficiency: { farming: 1, timber: 1, mining: 1, crafting: 1, trade: 1 },
        toolBonus: 1.09,
        spoilagePerTick: 0,
        storageFullKeys: [],
        sustainabilityScore: 80,
        foodSecurityTicks: 999,
        chainStatus: 'thriving',
      },
      history: [],
    },
    log: [
      {
        id: `log-${now}`,
        t: now,
        sender: 'Creative Director',
        role: 'director',
        text: `Founded ${prefix} ${suffix} in the ${biome} biome with a 2-story glass Mayor's Residence & courtyard, square downtown condo blocks, and outer private homes.`,
        status: 'info',
      },
    ],
    createdAt: now,
    lastTickAt: now,
  };

  computeRealmMetrics(realm);
  realm.economy.history.push({
    t: now,
    gold: realm.economy.resources.gold,
    prosperity: realm.economy.prosperity,
    morale: realm.economy.morale,
  });

  return realm;
}

export function createAiCommunityRealms(roomId: string): PlayerRealm[] {
  const specs: Array<{
    id: string;
    name: string;
    realmName: string;
    biome: RealmBiome;
    color: string;
    specialty: ResourceKey;
    demand: ResourceKey;
    personality: string;
    extras: BuildingKind[];
  }> = [
    {
      id: 'ai-ironpeak',
      name: 'AI Steward',
      realmName: 'Ironpeak Syndicate',
      biome: 'caldera',
      color: '#F97316',
      specialty: 'ore',
      demand: 'food',
      personality: 'Mountain miners rich in iron ore & stone, always buying grain.',
      extras: ['quarry', 'workshop', 'house'],
    },
    {
      id: 'ai-sunharvest',
      name: 'AI Elder',
      realmName: 'Sunharvest Shire',
      biome: 'highlands',
      color: '#84CC16',
      specialty: 'food',
      demand: 'tools',
      personality: 'Verdant farmers exporting wheat & timber in exchange for tools.',
      extras: ['bakery', 'granary', 'house'],
    },
    {
      id: 'ai-tidecrest',
      name: 'AI Commodore',
      realmName: 'Tidecrest Guild',
      biome: 'archipelago',
      color: '#0EA5E9',
      specialty: 'gold',
      demand: 'wood',
      personality: 'Coastal merchants offering coin & fish for shipwright timber.',
      extras: ['market', 'dock', 'tower'],
    },
  ];

  const now = Date.now();
  return specs.map((sp, idx) => {
    const realm = createUniquePlayerRealm(sp.id, sp.name, sp.color, roomId, 777 + idx * 131, sp.biome);
    realm.realmName = sp.realmName;
    realm.isAi = true;
    realm.aiSpecialty = sp.specialty;
    realm.aiDemand = sp.demand;
    realm.aiPersonality = sp.personality;
    realm.trustScore = 58 + idx * 4;
    realm.economy.resources[sp.specialty] += 95;
    realm.economy.resources.tools += sp.specialty === 'ore' ? 8 : 2;
    realm.economy.population += 4;

    // Give each AI community its signature starting buildings aligned to outer blocks
    const aiSlots: Array<[number, number, number]> = [
      [-30, -18, Math.PI / 2],
      [30, -18, -Math.PI / 2],
      [0, 28, Math.PI],
    ];
    sp.extras.forEach((kind, kIdx) => {
      const [ax, az, arot] = aiSlots[kIdx % aiSlots.length];
      realm.buildings.push({
        id: `b-${sp.id}-ext-${kIdx}`,
        kind,
        x: ax,
        z: az,
        rotation: arot,
        level: 1,
        builtBy: sp.name,
        builtAt: now,
      });
    });

    realm.log = [
      {
        id: `log-ai-${sp.id}`,
        t: now,
        sender: sp.name,
        role: 'director',
        text: `${sp.realmName} joined the continent. ${sp.personality}`,
        status: 'info',
      },
    ];
    computeRealmMetrics(realm);
    return realm;
  });
}

export function createInitialContinent(): ContinentalState {
  return {
    era: 1,
    eraName: CONTINENTAL_ERAS[0].name,
    growthScore: 0,
    nextEraScore: CONTINENTAL_ERAS[1].minScore,
    totalTrades: 0,
    totalPopulation: 0,
    unlockedTechs: [],
    tradeHistory: [],
    neighborCount: 3,
    globalBonusMult: 1.0,
  };
}

export function recalculateContinent(continent: ContinentalState, realms: PlayerRealm[]): void {
  const totalProsperity = realms.reduce((s, r) => s + r.economy.prosperity, 0);
  const totalPop = realms.reduce((s, r) => s + r.economy.population, 0);
  const score = Math.round(totalProsperity + continent.totalTrades * 220 + continent.unlockedTechs.length * 420);

  continent.growthScore = score;
  continent.totalPopulation = totalPop;
  continent.neighborCount = Math.min(8, 3 + continent.era);

  let currentEra = CONTINENTAL_ERAS[0];
  let nextEra = CONTINENTAL_ERAS[1];
  for (let i = 0; i < CONTINENTAL_ERAS.length; i++) {
    if (score >= CONTINENTAL_ERAS[i].minScore) {
      currentEra = CONTINENTAL_ERAS[i];
      nextEra = CONTINENTAL_ERAS[Math.min(CONTINENTAL_ERAS.length - 1, i + 1)];
    }
  }
  continent.era = currentEra.era;
  continent.eraName = currentEra.name;
  continent.nextEraScore = nextEra.minScore;
  continent.globalBonusMult = Number((1 + (currentEra.era - 1) * 0.1).toFixed(2));
}

export function tickAiCommunity(realm: PlayerRealm, now: number): void {
  if (!realm.isAi) return;
  // Autonomous growth: roughly every 14–18 seconds if resources allow, build something useful
  if (now - realm.createdAt < 10000) return;
  if (realm.buildings.length >= 14) return;
  if (Math.random() > 0.14) return;

  const priorityOrder: BuildingKind[] =
    realm.economy.popCap - realm.economy.population < 10
      ? ['condo', 'quarters', 'house']
      : realm.economy.rates.food < 4
      ? ['bakery', 'granary', 'condo']
      : realm.economy.logistics.storageFullKeys.length > 0
      ? ['warehouse', 'granary']
      : ['mine', 'workshop', 'market', 'dock', 'tower'];

  for (const kind of priorityOrder) {
    const def = BUILDING_CATALOG[kind];
    if (!canAfford(realm.economy.resources, def.cost)) continue;
    for (let attempt = 0; attempt < 16; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 16 + Math.random() * (realm.islandRadius * 0.56 - 16);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (getRealmGroundHeight(x, z, realm.seed, realm.islandRadius) < 1.0) continue;
      let overlaps = false;
      for (const b of realm.buildings) {
        if (Math.hypot(x - b.x, z - b.z) < def.radius + BUILDING_CATALOG[b.kind].radius - 0.3) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        spendResources(realm.economy.resources, def.cost);
        realm.buildings.push({
          id: `rb-ai-${now}-${attempt}`,
          kind,
          x: Number(x.toFixed(2)),
          z: Number(z.toFixed(2)),
          rotation: Math.atan2(-x, -z),
          level: 1,
          builtBy: realm.ownerName,
          builtAt: now,
        });
        return;
      }
    }
  }
}
