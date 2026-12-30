import {
  BUILDING_CATALOG,
  RESOURCE_META,
  type BuildingKind,
  type ChildVoidRosterItem,
  type RealmBuilding,
  type ResourceKey,
  type TenantProfile,
  type VillagerRosterItem,
} from './realmTypes.ts';
import { getRealmGroundHeight } from './realmGenerator.ts';
import {
  findRoadWaypoints,
  getBuildingDoorWorld,
  resolveWallCollision,
  type RoadNetwork,
} from './realmRoadNetwork.ts';
import type { InteriorWaypointMeta } from '../three/castleModels.ts';

export type VillagerTask =
  | 'wake_stretch'      // Step 1
  | 'home_breakfast'    // Step 2 (kitchenette)
  | 'commute_work'      // Step 3
  | 'clock_in'          // Step 4
  | 'work_craft'        // Step 5
  | 'pack_cargo'        // Step 6
  | 'deliver_storage'   // Step 7
  | 'social_chat'       // Step 8
  | 'commute_home'      // Step 9a
  | 'home_kitchen'      // Step 9b (cook / prep)
  | 'home_desk'         // Step 9c (use computer desk)
  | 'home_sofa'         // Step 9d (relax on sofa / TV)
  | 'home_courtyard'    // Step 9e (Mayor's Home courtyard lounge)
  | 'climb_stairs'      // Step 10a
  | 'sleeping'          // Step 10b
  | 'exiting_door'
  | 'move_in';

export type UsingItemKind = 'none' | 'desk' | 'kitchen' | 'sofa' | 'bed' | 'courtyard';

export interface VillagerAgent {
  id: string;
  name: string;
  role: VillagerRosterItem['role'];
  tunicColor: string;
  unitCode: string;
  isPlayerTenant: boolean;
  voidCount: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  carrying: ResourceKey | null;
  energy: number;
  hunger: number;
  loopStep: number; // 1..10
  task: VillagerTask;
  usingItem: UsingItemKind;
  taskTimer: number;
  offWorkTimer: number;
  homeBuildingId: string;
  workBuildingId: string;
  currentBuildingId: string;
  targetBuildingId: string;
  insideBuildingId: string | null;
  waypoints: Array<{ x: number; z: number; buildingId?: string }>;
  stepPhase: number;
  seated: boolean;
  sleeping: boolean;
  workingAnim: boolean;
  stretching: boolean;
  chatting: boolean;
  activityLabel: string;
  // Anti-stuck watchdog (Daemon: Sentinel)
  lastProgressX: number;
  lastProgressZ: number;
  stuckTimer: number;
}

export interface ChildVoidAgent {
  id: string;
  name: string;
  parentId: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  bobPhase: number;
  orbitOffset: number;
  state: 'following' | 'resting' | 'playing';
}

const NAMES = [
  'Alden',
  'Mira',
  'Tomas',
  'Sera',
  'Bram',
  'Lina',
  'Oren',
  'Nora',
  'Cael',
  'Freya',
  'Rowan',
  'Tessa',
  'Kian',
  'Maya',
  'Jules',
  'Sora',
  'Nico',
  'Elena',
  'Dax',
  'Iris',
  'Luca',
  'Vera',
  'Zane',
  'Aria',
];

const VOID_NAMES = [
  'Pip',
  'Wisp',
  'Luma',
  'Echo',
  'Bip',
  'Mote',
  'Nova',
  'Tuck',
  'Sprig',
  'Nori',
  'Kip',
  'Aura',
];

const VOID_COLORS = ['#38BDF8', '#A78BFA', '#34D399', '#F472B6', '#FBBF24', '#60A5FA'];

const ROLE_CONFIG: Array<{
  role: VillagerRosterItem['role'];
  color: string;
  workKinds: BuildingKind[];
  resource: ResourceKey;
}> = [
  { role: 'concierge', color: '#38BDF8', workKinds: ['condo', 'quarters', 'keep'], resource: 'gold' },
  { role: 'farmer', color: '#84CC16', workKinds: ['farm', 'granary'], resource: 'food' },
  { role: 'lumberjack', color: '#D97706', workKinds: ['lumber'], resource: 'wood' },
  { role: 'miner', color: '#64748B', workKinds: ['mine', 'quarry'], resource: 'ore' },
  { role: 'artisan', color: '#F97316', workKinds: ['workshop', 'academy'], resource: 'tools' },
  { role: 'courier', color: '#0EA5E9', workKinds: ['warehouse', 'market', 'dock', 'tower'], resource: 'gold' },
  { role: 'baker', color: '#EAB308', workKinds: ['bakery', 'farm'], resource: 'food' },
  { role: 'quartermaster', color: '#A855F7', workKinds: ['market', 'warehouse', 'keep'], resource: 'stone' },
];

export function isHabitatKind(kind: BuildingKind): boolean {
  return kind === 'condo' || kind === 'farm' || kind === 'quarters' || kind === 'house';
}

function makeUnitCode(index: number, kind: BuildingKind): string {
  const letters = 'ABCDEF';
  if (kind === 'condo' || kind === 'farm') {
    const floor = 1 + (index % 6);
    const apt = letters[index % letters.length];
    return `${floor}0${(index % 4) + 1}${apt}`;
  }
  if (kind === 'quarters') {
    const floor = 1 + (index % 3);
    return `${floor}0${(index % 6) + 1}`;
  }
  if (kind === 'house') {
    return `TH-${String(index + 1).padStart(2, '0')}`;
  }
  return `CH-${String(index + 1).padStart(2, '0')}`;
}

export function localToWorld(
  b: RealmBuilding,
  lx: number,
  ly: number,
  lz: number,
  scaleBump: number,
  baseGroundY: number
): { x: number; y: number; z: number } {
  const sin = Math.sin(b.rotation);
  const cos = Math.cos(b.rotation);
  const sx = lx * scaleBump;
  const sz = lz * scaleBump;
  return {
    x: b.x + sx * cos + sz * sin,
    y: baseGroundY + ly * scaleBump,
    z: b.z - sx * sin + sz * cos,
  };
}

function getWorkBuildings(buildings: RealmBuilding[]): RealmBuilding[] {
  return buildings.filter((b) => b.kind !== 'house');
}

function pickRoleForBuilding(kind: BuildingKind): typeof ROLE_CONFIG[number] {
  const match = ROLE_CONFIG.find((c) => c.workKinds.includes(kind));
  return match ?? ROLE_CONFIG[0];
}

function createVoidsForParent(
  parent: VillagerAgent,
  count: number,
  seedOffset: number
): ChildVoidAgent[] {
  const result: ChildVoidAgent[] = [];
  for (let k = 0; k < count; k++) {
    const idx = seedOffset + k;
    const angle = (k / Math.max(1, count)) * Math.PI * 2 + 1.1;
    result.push({
      id: `void-${parent.id}-${k}`,
      name: VOID_NAMES[idx % VOID_NAMES.length],
      parentId: parent.id,
      color: parent.isPlayerTenant ? parent.tunicColor : VOID_COLORS[idx % VOID_COLORS.length],
      x: parent.x + Math.cos(angle) * 0.9,
      y: parent.y + 0.35,
      z: parent.z + Math.sin(angle) * 0.9,
      yaw: parent.yaw,
      bobPhase: idx * 1.4,
      orbitOffset: angle,
      state: 'following',
    });
  }
  return result;
}

export function createVillagersForRealm(
  buildings: RealmBuilding[],
  population: number,
  seed: number,
  islandRadius: number,
  tenantProfile?: TenantProfile
): { villagers: VillagerAgent[]; childVoids: ChildVoidAgent[] } {
  const keep = buildings.find((b) => b.kind === 'keep') ?? buildings[0];
  const condos = buildings.filter((b) => isHabitatKind(b.kind));
  const homePool = condos.length > 0 ? condos : [keep];
  const workPool = getWorkBuildings(buildings);

  // Guarantee at least 1 employee per building AND enough tenants to show active condo living
  const targetCount = Math.min(22, Math.max(workPool.length + 1, Math.min(12, Math.floor(population / 6))));
  const staffedIds = new Set<string>();
  const villagers: VillagerAgent[] = [];
  const childVoids: ChildVoidAgent[] = [];

  for (let i = 0; i < targetCount; i++) {
    const isPlayer = i === 0 && Boolean(tenantProfile);
    // Player lives in the Mayor's Residence (keep)!
    const homeB = isPlayer
      ? keep
      : (homePool[i % homePool.length] ?? keep);

    // Prioritize any unstaffed building first so EVERY building has >= 1 employee!
    const unstaffed = workPool.find((b) => !staffedIds.has(b.id));
    let workB = unstaffed;
    if (!workB) {
      const cfg = ROLE_CONFIG[i % ROLE_CONFIG.length];
      const roleMatches = workPool.filter((b) => cfg.workKinds.includes(b.kind));
      const pool = roleMatches.length > 0 ? roleMatches : workPool;
      workB = pool[i % pool.length] ?? keep;
    }
    staffedIds.add(workB.id);

    const cfg = pickRoleForBuilding(workB.kind);
    const door = getBuildingDoorWorld(i % 3 === 0 ? homeB : workB);
    const angle = (i / Math.max(1, targetCount)) * Math.PI * 2;
    const sx = door.doorX + Math.cos(angle) * 0.85;
    const sz = door.doorZ + Math.sin(angle) * 0.85;
    const sy = getRealmGroundHeight(sx, sz, seed, islandRadius);

    const startAtWork = !isPlayer && i % 3 !== 0;
    const voidCount = isPlayer
      ? Math.max(0, Math.min(2, tenantProfile!.householdVoids))
      : i % 3 === 1
      ? 1 + (i % 2)
      : i % 5 === 0
      ? 1
      : 0;

    const unitCode = isPlayer
      ? tenantProfile!.unitCode
      : makeUnitCode(i, homeB.kind);

    const bLabel = BUILDING_CATALOG[workB.kind]?.shortName ?? workB.kind;
    const hLabel = BUILDING_CATALOG[homeB.kind]?.shortName ?? homeB.kind;

    const agent: VillagerAgent = {
      id: isPlayer ? `v-player-${tenantProfile!.id}` : `v-${i}`,
      name: isPlayer ? tenantProfile!.name : NAMES[i % NAMES.length],
      role: cfg.role,
      tunicColor: isPlayer ? tenantProfile!.color : cfg.color,
      unitCode,
      isPlayerTenant: isPlayer,
      voidCount,
      x: sx,
      y: sy,
      z: sz,
      yaw: angle,
      speed: isPlayer ? 3.55 : 2.95 + (i % 3) * 0.35,
      carrying: null,
      energy: 72 + (i % 4) * 7,
      hunger: 76 + ((i * 7) % 20),
      loopStep: startAtWork ? 5 : 3,
      task: startAtWork ? 'work_craft' : 'commute_work',
      usingItem: 'none',
      taskTimer: 1.5 + (i % 4) * 0.9,
      offWorkTimer: 9 + (i % 5) * 4.5,
      homeBuildingId: homeB.id,
      workBuildingId: workB.id,
      currentBuildingId: startAtWork ? workB.id : homeB.id,
      targetBuildingId: workB.id,
      insideBuildingId: null,
      waypoints: [],
      stepPhase: i * 1.15,
      seated: false,
      sleeping: false,
      workingAnim: false,
      stretching: false,
      chatting: false,
      activityLabel: startAtWork
        ? `5/10 Working · ${bLabel}`
        : `Unit ${unitCode} → ${hLabel}`,
      lastProgressX: sx,
      lastProgressZ: sz,
      stuckTimer: 0,
    };

    villagers.push(agent);
    if (voidCount > 0) {
      childVoids.push(...createVoidsForParent(agent, voidCount, i * 2));
    }
  }

  return { villagers, childVoids };
}

/**
 * Incrementally syncs tenants & child voids when buildings change WITHOUT resetting everyone.
 * Whenever a new habitat is built, arriving tenant(s) spawn near City Hall and visibly walk
 * into their new unit! Also guarantees every new workplace gets an assigned employee.
 */
export function syncVillagersWithBuildings(
  existingVillagers: VillagerAgent[],
  existingVoids: ChildVoidAgent[],
  buildings: RealmBuilding[],
  network: RoadNetwork,
  seed: number,
  islandRadius: number,
  tenantProfile?: TenantProfile
): {
  villagers: VillagerAgent[];
  childVoids: ChildVoidAgent[];
  addedVillagers: VillagerAgent[];
  addedVoids: ChildVoidAgent[];
} {
  if (existingVillagers.length === 0) {
    const fresh = createVillagersForRealm(buildings, 64, seed, islandRadius, tenantProfile);
    return {
      villagers: fresh.villagers,
      childVoids: fresh.childVoids,
      addedVillagers: fresh.villagers,
      addedVoids: fresh.childVoids,
    };
  }

  const bMap = new Map<string, RealmBuilding>();
  for (const b of buildings) bMap.set(b.id, b);
  const keep = buildings.find((b) => b.kind === 'keep') ?? buildings[0];
  const homes = buildings.filter((b) => isHabitatKind(b.kind));
  const homePool = homes.length > 0 ? homes : [keep];
  const workPool = getWorkBuildings(buildings);

  // Repair references if a building was demolished
  for (const v of existingVillagers) {
    if (!bMap.has(v.homeBuildingId)) {
      v.homeBuildingId = (homePool[0] ?? keep).id;
    }
    if (!bMap.has(v.workBuildingId)) {
      v.workBuildingId = (workPool[0] ?? keep).id;
    }
    if (v.insideBuildingId && !bMap.has(v.insideBuildingId)) {
      v.insideBuildingId = null;
    }
  }

  const addedVillagers: VillagerAgent[] = [];
  const addedVoids: ChildVoidAgent[] = [];
  const knownHomes = new Set(existingVillagers.map((v) => v.homeBuildingId));
  const staffedWork = new Set(existingVillagers.map((v) => v.workBuildingId));

  const spawnArrivingTenant = (homeB: RealmBuilding, workB: RealmBuilding, isHabitatArrival: boolean) => {
    const idx = existingVillagers.length + addedVillagers.length;
    const cfg = pickRoleForBuilding(workB.kind);
    const keepDoor = getBuildingDoorWorld(keep);
    const ang = (idx * 1.618) % (Math.PI * 2);
    const sx = keepDoor.doorX + Math.cos(ang) * 1.4;
    const sz = keepDoor.doorZ + Math.sin(ang) * 1.4;
    const sy = getRealmGroundHeight(sx, sz, seed, islandRadius);
    const voidCount = isHabitatArrival && idx % 2 === 0 ? 1 + (idx % 2) : 0;
    const unitCode = makeUnitCode(idx, homeB.kind);
    const hShort = BUILDING_CATALOG[homeB.kind]?.shortName ?? homeB.kind;
    const wShort = BUILDING_CATALOG[workB.kind]?.shortName ?? workB.kind;

    const nv: VillagerAgent = {
      id: `v-arr-${Date.now().toString(36)}-${idx}`,
      name: NAMES[idx % NAMES.length],
      role: cfg.role,
      tunicColor: cfg.color,
      unitCode,
      isPlayerTenant: false,
      voidCount,
      x: sx,
      y: sy,
      z: sz,
      yaw: ang,
      speed: 3.35,
      carrying: null,
      energy: 95,
      hunger: 92,
      loopStep: 9,
      task: 'move_in',
      usingItem: 'none',
      taskTimer: 3.0,
      offWorkTimer: 11 + (idx % 4) * 3,
      homeBuildingId: homeB.id,
      workBuildingId: workB.id,
      currentBuildingId: keep.id,
      targetBuildingId: homeB.id,
      insideBuildingId: null,
      waypoints: [],
      stepPhase: idx * 0.9,
      seated: false,
      sleeping: false,
      workingAnim: false,
      stretching: false,
      chatting: false,
      activityLabel: isHabitatArrival ? `Moving in · ${hShort} ${unitCode}` : `Assigned → ${wShort}`,
      lastProgressX: sx,
      lastProgressZ: sz,
      stuckTimer: 0,
    };
    routeTo(nv, homeB, network, seed, islandRadius);
    addedVillagers.push(nv);
    staffedWork.add(workB.id);
    knownHomes.add(homeB.id);

    if (voidCount > 0) {
      const voids = createVoidsForParent(nv, voidCount, idx * 3);
      addedVoids.push(...voids);
    }
  };

  // 1) Any newly built habitat with zero tenants immediately receives arriving tenants!
  for (const h of homes) {
    if (!knownHomes.has(h.id) && existingVillagers.length + addedVillagers.length < 36) {
      const arrivals = h.kind === 'condo' || h.kind === 'farm' ? 2 : 1;
      for (let k = 0; k < arrivals; k++) {
        const unstaffed = workPool.find((b) => !staffedWork.has(b.id)) ?? h;
        spawnArrivingTenant(h, unstaffed, true);
      }
    }
  }

  // 2) Ensure every workplace building has >= 1 assigned employee!
  for (const wb of workPool) {
    if (!staffedWork.has(wb.id) && existingVillagers.length + addedVillagers.length < 36) {
      const homeB = homePool[(existingVillagers.length + addedVillagers.length) % homePool.length] ?? keep;
      spawnArrivingTenant(homeB, wb, false);
    }
  }

  return {
    villagers: [...existingVillagers, ...addedVillagers],
    childVoids: [...existingVoids, ...addedVoids],
    addedVillagers,
    addedVoids,
  };
}

function getStorageTarget(v: VillagerAgent, buildings: RealmBuilding[]): RealmBuilding {
  const depots = buildings.filter((b) =>
    v.carrying === 'food'
      ? b.kind === 'granary' || b.kind === 'bakery' || b.kind === 'keep'
      : b.kind === 'warehouse' || b.kind === 'workshop' || b.kind === 'keep' || b.kind === 'market'
  );
  const diff = depots.filter((d) => d.id !== v.currentBuildingId);
  if (diff.length > 0) return diff[Math.floor(Math.random() * diff.length)];
  return depots[0] ?? buildings.find((b) => b.kind === 'keep') ?? buildings[0];
}

function routeTo(
  v: VillagerAgent,
  dest: RealmBuilding,
  network: RoadNetwork,
  seed: number,
  islandRadius: number
): void {
  v.targetBuildingId = dest.id;
  v.waypoints = findRoadWaypoints(network, v.currentBuildingId, dest.id);
  const door = getBuildingDoorWorld(dest);
  const last = v.waypoints[v.waypoints.length - 1];
  if (!last || Math.hypot(last.x - door.doorX, last.z - door.doorZ) > 0.8) {
    v.waypoints.push({ x: door.doorX, z: door.doorZ, buildingId: dest.id });
  }
  v.lastProgressX = v.x;
  v.lastProgressZ = v.z;
  v.stuckTimer = 0;
  v.y = getRealmGroundHeight(v.x, v.z, seed, islandRadius);
}

function turnToward(current: number, target: number, rate: number, dt: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-rate * dt));
}

/**
 * Advances all tenants through their 10-step daily loop synced to real day/night schedule.
 * Off-work tenants smoothly visit their units and interact with kitchens, desks, sofas,
 * the Mayor's Home courtyard lounge, staircases, and loft beds.
 */
export function stepVillagers(
  agents: VillagerAgent[],
  dt: number,
  buildings: RealmBuilding[],
  network: RoadNetwork,
  interiors: Map<string, InteriorWaypointMeta>,
  doorTargets: Map<string, number>,
  seed: number,
  islandRadius: number,
  isNight: boolean
): number {
  const bMap = new Map<string, RealmBuilding>();
  for (const b of buildings) bMap.set(b.id, b);

  const scaleOf = (b: RealmBuilding) => 1 + (b.level - 1) * 0.06;
  const baseYOf = (b: RealmBuilding) => getRealmGroundHeight(b.x, b.z, seed, islandRadius);

  for (const key of doorTargets.keys()) {
    doorTargets.set(key, 0);
  }

  let rescues = 0;

  for (const v of agents) {
    v.energy = Math.max(8, Math.min(100, v.energy - dt * (isNight ? 0.45 : 0.85)));
    v.hunger = Math.max(10, Math.min(100, v.hunger - dt * 0.65));
    v.offWorkTimer = Math.max(0, v.offWorkTimer - dt);
    v.seated = false;
    v.sleeping = false;
    v.workingAnim = false;
    v.stretching = false;
    v.chatting = false;
    v.usingItem = 'none';

    const homeB = bMap.get(v.homeBuildingId) ?? buildings.find((b) => interiors.has(b.id)) ?? buildings[0];
    const workB = bMap.get(v.workBuildingId) ?? buildings.find((b) => b.kind !== 'house') ?? buildings[0];
    if (!homeB || !workB) continue;

    const homeName = BUILDING_CATALOG[homeB.kind]?.shortName ?? homeB.kind;
    const workName = BUILDING_CATALOG[workB.kind]?.shortName ?? workB.kind;

    // ── INSIDE UNIT CHOREOGRAPHY (kitchen, desk, sofa, courtyard lounge, stairs, bed) ──
    if (v.insideBuildingId) {
      const b = bMap.get(v.insideBuildingId);
      const meta = b ? interiors.get(b.id) : undefined;
      if (!b || !meta) {
        v.insideBuildingId = null;
        v.task = 'commute_work';
        v.loopStep = 3;
        routeTo(v, workB, network, seed, islandRadius);
        continue;
      }

      const sb = scaleOf(b);
      const by = baseYOf(b);

      const moveInsideTo = (lx: number, ly: number, lz: number, speed = 2.05): boolean => {
        const targetW = localToWorld(b, lx, ly, lz, sb, by);
        const dx = targetW.x - v.x;
        const dy = targetW.y - v.y;
        const dz = targetW.z - v.z;
        const dist = Math.hypot(dx, dy, dz);
        // Gentle arrival easing so tenants settle cleanly onto furniture
        const ease = dist < 0.7 ? Math.max(0.42, dist / 0.7) : 1;
        const stepSpeed = speed * ease;
        if (dist <= stepSpeed * dt + 0.12) {
          v.x = targetW.x;
          v.y = targetW.y;
          v.z = targetW.z;
          return true;
        }
        v.x += (dx / dist) * stepSpeed * dt;
        v.y += (dy / dist) * stepSpeed * dt;
        v.z += (dz / dist) * stepSpeed * dt;
        const desiredYaw = Math.atan2(dx, dz);
        v.yaw = turnToward(v.yaw, desiredYaw, 10, dt);
        v.stepPhase += dt * (8.5 + ease * 1.6);
        return false;
      };

      if (v.task === 'sleeping') {
        v.loopStep = 10;
        v.sleeping = true;
        v.usingItem = 'bed';
        v.energy = Math.min(100, v.energy + dt * 11.5);
        v.activityLabel = `10/10 Sleeping · ${v.unitCode}`;
        const bedW = localToWorld(b, meta.bedLocal.x, meta.bedLocal.y + 0.28, meta.bedLocal.z, sb, by);
        v.x = bedW.x;
        v.y = bedW.y;
        v.z = bedW.z;
        v.yaw = turnToward(v.yaw, b.rotation, 8, dt);
        v.taskTimer -= dt;
        if (!isNight && v.taskTimer <= 0) {
          v.task = 'wake_stretch';
          v.loopStep = 1;
          v.taskTimer = 2.0;
        }
        continue;
      }

      if (v.task === 'wake_stretch') {
        v.loopStep = 1;
        v.stretching = true;
        v.taskTimer -= dt;
        v.activityLabel = `1/10 Morning stretch · ${v.unitCode}`;
        const standW = localToWorld(b, meta.stairTopLocal.x, meta.stairTopLocal.y, meta.stairTopLocal.z, sb, by);
        v.x = standW.x;
        v.y = standW.y;
        v.z = standW.z;
        if (v.taskTimer <= 0) {
          v.task = 'home_breakfast';
          v.loopStep = 2;
          v.taskTimer = 2.8;
        }
        continue;
      }

      if (v.task === 'home_breakfast') {
        v.loopStep = 2;
        if (v.y > by + (meta.floorY + meta.loftY) * 0.45 * sb) {
          v.activityLabel = `2/10 Walking down stairs · ${v.unitCode}`;
          moveInsideTo(meta.stairBottomLocal.x, meta.stairBottomLocal.y, meta.stairBottomLocal.z, 2.25);
          continue;
        }
        const station = meta.kitchenLocal ?? meta.deskLocal;
        const isKit = Boolean(meta.kitchenLocal);
        v.activityLabel = isKit
          ? `2/10 Making breakfast · ${v.unitCode}`
          : `2/10 Coffee at desk · ${v.unitCode}`;
        const arrived = moveInsideTo(station.x, station.y, station.z, 2.05);
        if (arrived) {
          v.usingItem = isKit ? 'kitchen' : 'desk';
          v.seated = !isKit;
          v.hunger = Math.min(100, v.hunger + dt * 15);
          v.yaw = turnToward(v.yaw, b.rotation + station.faceYaw, 9, dt);
          v.taskTimer -= dt;
          if (v.taskTimer <= 0) {
            v.task = 'exiting_door';
            v.loopStep = 3;
          }
        }
        continue;
      }

      if (v.task === 'home_kitchen') {
        v.loopStep = 9;
        const station = meta.kitchenLocal ?? meta.deskLocal;
        v.activityLabel = `9/10 Cooking at kitchen · ${v.unitCode}`;
        const arrived = moveInsideTo(station.x, station.y, station.z, 2.0);
        if (arrived) {
          v.usingItem = 'kitchen';
          v.hunger = Math.min(100, v.hunger + dt * 14);
          v.yaw = turnToward(v.yaw, b.rotation + station.faceYaw, 9, dt);
          v.taskTimer -= dt;
          if (v.taskTimer <= 0) {
            v.task = 'home_desk';
            v.taskTimer = 2.8;
          }
        }
        continue;
      }

      if (v.task === 'home_desk') {
        v.loopStep = 9;
        v.activityLabel = `9/10 Using computer desk · ${v.unitCode}`;
        const arrived = moveInsideTo(meta.deskLocal.x, meta.deskLocal.y, meta.deskLocal.z, 2.0);
        if (arrived) {
          v.seated = true;
          v.usingItem = 'desk';
          v.energy = Math.min(100, v.energy + dt * 4.5);
          v.yaw = turnToward(v.yaw, b.rotation + meta.deskLocal.faceYaw, 9, dt);
          v.taskTimer -= dt;
          if (v.taskTimer <= 0) {
            if (meta.sofaLocal) {
              v.task = 'home_sofa';
              v.taskTimer = 3.2;
            } else {
              v.task = 'climb_stairs';
              v.loopStep = 10;
            }
          }
        }
        continue;
      }

      if (v.task === 'home_sofa') {
        v.loopStep = 9;
        const sofa = meta.sofaLocal ?? meta.deskLocal;
        v.activityLabel = `9/10 Watching TV on sofa · ${v.unitCode}`;
        const arrived = moveInsideTo(sofa.x, sofa.y, sofa.z, 1.95);
        if (arrived) {
          v.seated = true;
          v.usingItem = 'sofa';
          v.energy = Math.min(100, v.energy + dt * 7.5);
          v.yaw = turnToward(v.yaw, b.rotation + sofa.faceYaw, 9, dt);
          v.taskTimer -= dt;
          if (v.taskTimer <= 0) {
            if (meta.courtyardLocal && !isNight) {
              doorTargets.set(b.id, 1.35);
              v.task = 'home_courtyard';
              v.taskTimer = 3.2;
            } else {
              v.task = 'climb_stairs';
              v.loopStep = 10;
            }
          }
        }
        continue;
      }

      if (v.task === 'home_courtyard') {
        v.loopStep = 9;
        const spot = meta.courtyardLocal;
        if (!spot) {
          v.task = 'climb_stairs';
          v.loopStep = 10;
          continue;
        }
        v.activityLabel = `9/10 Courtyard lounge · ${v.unitCode}`;
        doorTargets.set(b.id, 1.25);
        const arrived = moveInsideTo(spot.x, spot.y, spot.z, 2.05);
        if (arrived) {
          v.usingItem = 'courtyard';
          v.energy = Math.min(100, v.energy + dt * 6.5);
          v.yaw = turnToward(v.yaw, b.rotation + spot.faceYaw, 7, dt);
          v.taskTimer -= dt;
          if (v.taskTimer <= 0) {
            v.task = 'climb_stairs';
            v.loopStep = 10;
          }
        }
        continue;
      }

      if (v.task === 'climb_stairs') {
        v.loopStep = 10;
        v.activityLabel = `10/10 Climbing to loft · ${v.unitCode}`;
        if (Math.abs(v.y - (by + meta.loftY * sb)) > 0.25) {
          const hitTop = moveInsideTo(meta.stairTopLocal.x, meta.stairTopLocal.y, meta.stairTopLocal.z, 1.9);
          if (!hitTop) continue;
        }
        const hitBed = moveInsideTo(meta.bedLocal.x, meta.bedLocal.y, meta.bedLocal.z, 1.85);
        if (hitBed) {
          v.task = 'sleeping';
          v.taskTimer = isNight ? 9 : 3.2;
        }
        continue;
      }

      if (v.task === 'exiting_door') {
        doorTargets.set(b.id, 1.45);
        v.activityLabel = `3/10 Leaving unit ${v.unitCode}`;
        if (moveInsideTo(meta.doorLocal.x, meta.floorY, meta.doorLocal.z, 2.2)) {
          const door = getBuildingDoorWorld(b);
          v.insideBuildingId = null;
          v.currentBuildingId = b.id;
          v.x = door.doorX;
          v.z = door.doorZ;
          v.y = getRealmGroundHeight(v.x, v.z, seed, islandRadius);
          v.loopStep = 3;
          v.task = 'commute_work';
          v.offWorkTimer = 18 + Math.random() * 8;
          routeTo(v, workB, network, seed, islandRadius);
        }
        continue;
      }
    }

    // ── EXTERIOR NIGHT OVERRIDE: return home to residence unit ──
    if (
      isNight &&
      v.task !== 'commute_home' &&
      v.task !== 'move_in' &&
      v.task !== 'home_kitchen' &&
      v.task !== 'home_desk' &&
      v.task !== 'home_sofa' &&
      v.task !== 'home_courtyard' &&
      v.task !== 'climb_stairs' &&
      v.task !== 'sleeping'
    ) {
      v.carrying = null;
      v.loopStep = 9;
      v.task = 'commute_home';
      routeTo(v, homeB, network, seed, islandRadius);
    }

    // ── EXTERIOR STATION TASKS ──
    if (v.task === 'clock_in') {
      v.loopStep = 4;
      v.taskTimer -= dt;
      v.activityLabel = `4/10 Clock in · ${workName}`;
      doorTargets.set(workB.id, 1.25);
      if (v.taskTimer <= 0) {
        v.task = 'work_craft';
        v.loopStep = 5;
        v.taskTimer = 3.8 + Math.random() * 2.2;
      }
      continue;
    }

    if (v.task === 'work_craft') {
      v.loopStep = 5;
      v.workingAnim = true;
      v.taskTimer -= dt;
      v.activityLabel = `5/10 Working · ${workName}`;
      if (v.taskTimer <= 0) {
        v.task = 'pack_cargo';
        v.loopStep = 6;
        v.taskTimer = 1.4;
      }
      continue;
    }

    if (v.task === 'pack_cargo') {
      v.loopStep = 6;
      const cfg = ROLE_CONFIG.find((c) => c.role === v.role) ?? ROLE_CONFIG[0];
      v.carrying = cfg.resource;
      v.taskTimer -= dt;
      v.activityLabel = `6/10 Packing ${cfg.resource}`;
      if (v.taskTimer <= 0) {
        const storage = getStorageTarget(v, buildings);
        v.task = 'deliver_storage';
        v.loopStep = 7;
        routeTo(v, storage, network, seed, islandRadius);
      }
      continue;
    }

    if (v.task === 'social_chat') {
      v.loopStep = 8;
      v.chatting = true;
      v.taskTimer -= dt;
      const mate = agents.find((o) => o.id !== v.id && !o.insideBuildingId && Math.hypot(o.x - v.x, o.z - v.z) < 9);
      if (mate) {
        v.yaw = Math.atan2(mate.x - v.x, mate.z - v.z);
        v.activityLabel = `8/10 Chat w/ ${mate.name}`;
      } else {
        v.activityLabel = `8/10 Off-shift break`;
      }
      if (v.taskTimer <= 0) {
        // Off-work tenants ALWAYS visit their unit when tired, off-shift, or at night
        if (isNight || v.energy < 52 || v.offWorkTimer <= 0) {
          v.loopStep = 9;
          v.task = 'commute_home';
          routeTo(v, homeB, network, seed, islandRadius);
        } else {
          v.loopStep = 3;
          v.task = 'commute_work';
          routeTo(v, workB, network, seed, islandRadius);
        }
      }
      continue;
    }

    // ── EXTERIOR ROAD WALKING (Steps 3, 7, 9a, Move-In) + ANTI-STUCK WATCHDOG ──
    const destB = bMap.get(v.targetBuildingId) ?? workB;
    if (v.waypoints.length === 0) {
      v.currentBuildingId = destB.id;
      if (v.task === 'commute_work') {
        v.task = 'clock_in';
        v.loopStep = 4;
        v.taskTimer = 1.4;
      } else if (v.task === 'deliver_storage') {
        if (destB.kind === 'bakery' || destB.kind === 'warehouse' || destB.kind === 'workshop' || destB.kind === 'keep') {
          doorTargets.set(destB.id, 1.35);
        }
        v.carrying = null;
        v.hunger = Math.min(100, v.hunger + 12);
        v.task = 'social_chat';
        v.loopStep = 8;
        v.taskTimer = 2.4 + Math.random() * 1.6;
      } else if (v.task === 'commute_home' || v.task === 'move_in') {
        const meta = interiors.get(homeB.id);
        if (meta) {
          doorTargets.set(homeB.id, 1.45);
          const sb = scaleOf(homeB);
          const by = baseYOf(homeB);
          const entry = localToWorld(homeB, meta.doorLocal.x, meta.floorY, meta.doorLocal.z, sb, by);
          v.insideBuildingId = homeB.id;
          v.x = entry.x;
          v.y = entry.y;
          v.z = entry.z;
          const wasMoveIn = v.task === 'move_in';
          if (meta.kitchenLocal && !wasMoveIn) {
            v.task = 'home_kitchen';
            v.taskTimer = 2.8;
          } else {
            v.task = 'home_desk';
            v.taskTimer = wasMoveIn ? 4.0 : 3.0;
          }
          v.loopStep = 9;
        } else {
          v.task = 'wake_stretch';
          v.loopStep = 1;
          v.taskTimer = 2.0;
        }
      }
      continue;
    }

    const wp = v.waypoints[0];
    const dx = wp.x - v.x;
    const dz = wp.z - v.z;
    const dist = Math.hypot(dx, dz);
    const arriveDist = Math.max(0.55, v.speed * dt * 1.45);

    if (v.task === 'move_in') v.activityLabel = `Moving in → ${homeName} ${v.unitCode}`;
    else if (v.task === 'commute_work') v.activityLabel = `3/10 To work · ${workName}`;
    else if (v.task === 'deliver_storage') v.activityLabel = `7/10 Haul ${v.carrying ?? 'goods'}`;
    else if (v.task === 'commute_home') v.activityLabel = `9/10 Home → ${homeName} ${v.unitCode}`;

    if (dist <= arriveDist) {
      v.x = wp.x;
      v.z = wp.z;
      v.waypoints.shift();
      v.stuckTimer = 0;
    } else {
      const nx = v.x + (dx / dist) * v.speed * dt;
      const nz = v.z + (dz / dist) * v.speed * dt;
      const nearTargetDoor = dist < 4.5;
      const resolved = resolveWallCollision(
        nx,
        nz,
        buildings,
        nearTargetDoor ? v.targetBuildingId : v.currentBuildingId,
        0.34
      );
      v.x = resolved.x;
      v.z = resolved.z;
      v.yaw = turnToward(v.yaw, Math.atan2(dx, dz), 10, dt);
      v.stepPhase += dt * 9.5;
    }

    const moved = Math.hypot(v.x - v.lastProgressX, v.z - v.lastProgressZ);
    if (moved > 0.35) {
      v.lastProgressX = v.x;
      v.lastProgressZ = v.z;
      v.stuckTimer = 0;
    } else {
      v.stuckTimer += dt;
      if (v.stuckTimer >= 1.6) {
        const nextWp = v.waypoints.shift();
        if (nextWp) {
          v.x = nextWp.x;
          v.z = nextWp.z;
        } else {
          const door = getBuildingDoorWorld(destB);
          v.x = door.doorX;
          v.z = door.doorZ;
        }
        v.lastProgressX = v.x;
        v.lastProgressZ = v.z;
        v.stuckTimer = 0;
        rescues += 1;
      }
    }

    v.y = getRealmGroundHeight(v.x, v.z, seed, islandRadius);
  }

  return rescues;
}

/**
 * Steps dependent child Voids so they smoothly follow their parent tenant everywhere
 * (outside, through doorways, up condo staircases, resting beside beds, orbiting gently at work).
 */
export function stepChildVoids(
  voids: ChildVoidAgent[],
  villagers: VillagerAgent[],
  dt: number,
  elapsed: number
): void {
  const pMap = new Map<string, VillagerAgent>();
  for (const v of villagers) pMap.set(v.id, v);

  for (const cv of voids) {
    const parent = pMap.get(cv.parentId);
    if (!parent) continue;

    let tx = parent.x;
    let ty = parent.y;
    let tz = parent.z;

    if (parent.sleeping) {
      cv.state = 'resting';
      const ang = parent.yaw + cv.orbitOffset * 0.55 + Math.PI * 0.6;
      tx = parent.x + Math.sin(ang) * 0.68;
      tz = parent.z + Math.cos(ang) * 0.68;
      ty = parent.y + 0.14 + Math.sin(elapsed * 2.2 + cv.bobPhase) * 0.05;
    } else if (parent.workingAnim || parent.chatting || parent.seated) {
      cv.state = 'playing';
      const ang = elapsed * 1.15 + cv.orbitOffset;
      const rad = parent.insideBuildingId ? 0.72 : 1.05;
      tx = parent.x + Math.cos(ang) * rad;
      tz = parent.z + Math.sin(ang) * rad;
      ty = parent.y + (parent.insideBuildingId ? 0.32 : 0.42) + Math.sin(elapsed * 3.8 + cv.bobPhase) * 0.12;
    } else {
      cv.state = 'following';
      // Trail smoothly behind parent with slight sibling lateral offset
      const side = Math.sin(cv.orbitOffset) * 0.52;
      const back = 0.92;
      const sin = Math.sin(parent.yaw);
      const cos = Math.cos(parent.yaw);
      tx = parent.x - sin * back + cos * side;
      tz = parent.z - cos * back - sin * side;
      ty = parent.y + (parent.insideBuildingId ? 0.32 : 0.46) + Math.sin(elapsed * 5.2 + cv.bobPhase) * 0.1;
    }

    const damp = 1 - Math.exp(-5.4 * dt);
    const dx = tx - cv.x;
    const dz = tz - cv.z;
    cv.x += dx * damp;
    cv.y += (ty - cv.y) * damp;
    cv.z += dz * damp;
    if (Math.hypot(dx, dz) > 0.08) {
      cv.yaw = Math.atan2(dx, dz);
    }
  }
}

export function getVillagerRoster(agents: VillagerAgent[]): VillagerRosterItem[] {
  return agents.map((v) => ({
    id: v.id,
    name: v.name,
    role: v.role,
    tunicColor: v.tunicColor,
    activity: v.activityLabel,
    loopStep: v.loopStep,
    homeBuildingId: v.homeBuildingId,
    workBuildingId: v.workBuildingId,
    carrying: v.carrying,
    insideBuildingId: v.insideBuildingId,
    energy: Math.round(v.energy),
    hunger: Math.round(v.hunger),
    unitCode: v.unitCode,
    isPlayerTenant: v.isPlayerTenant,
    voidCount: v.voidCount,
  }));
}

export function getChildVoidRoster(
  voids: ChildVoidAgent[],
  villagers: VillagerAgent[]
): ChildVoidRosterItem[] {
  const pMap = new Map<string, VillagerAgent>();
  for (const v of villagers) pMap.set(v.id, v);
  return voids.map((cv) => ({
    id: cv.id,
    name: cv.name,
    parentId: cv.parentId,
    parentName: pMap.get(cv.parentId)?.name ?? 'Tenant',
    color: cv.color,
    state: cv.state,
  }));
}

export function getCargoHex(res: ResourceKey | null): string {
  return res ? RESOURCE_META[res].color : '#C28246';
}
