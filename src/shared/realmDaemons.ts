import type { DaemonSnapshot, PlayerRealm, WeatherKind } from './realmTypes.ts';
import type { VillagerAgent } from './villagerSim.ts';
import type { RoadNetwork } from './realmRoadNetwork.ts';

export interface RealmWorldClock {
  timeOfDay: number; // 0..24 hours (starts around 10:15 crisp morning)
  dayCount: number;
  paused: boolean;
  speedMult: number; // 1 = ~1h per 10s
  weather: WeatherKind;
  weatherAuto: boolean;
  weatherTimer: number;
  weatherIntensity: number; // 0..1 smooth blend
  windStrength: number;
  nightFactor: number; // 0 = full day, 1 = deep night
  lampFactor: number; // 0..1 building windows & lantern glow
}

export interface DaemonRuntimeMetrics {
  antiStuckRecoveries: number;
  doorsActive: number;
  citizensAtHome: number;
  citizensAtWork: number;
  citizensSleeping: number;
  animalCount: number;
  petCount: number;
  treeCount: number;
  voidCount?: number;
  sanctuaryCount?: number;
  habitatRelocations?: number;
  staffedRatio?: string;
}

const WEATHER_ORDER: WeatherKind[] = ['clear', 'breeze', 'overcast', 'rain', 'golden_mist'];

export function createInitialWorldClock(): RealmWorldClock {
  return {
    timeOfDay: 10.25,
    dayCount: 1,
    paused: false,
    speedMult: 1.0,
    weather: 'clear',
    weatherAuto: true,
    weatherTimer: 38,
    weatherIntensity: 0,
    windStrength: 0.35,
    nightFactor: 0,
    lampFactor: 0.1,
  };
}

export function formatTimeOfDay(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getDayPhaseLabel(hours: number): 'Dawn' | 'Morning' | 'Day' | 'Dusk' | 'Night' {
  const h = ((hours % 24) + 24) % 24;
  if (h >= 5 && h < 7.5) return 'Dawn';
  if (h >= 7.5 && h < 11.5) return 'Morning';
  if (h >= 11.5 && h < 17.5) return 'Day';
  if (h >= 17.5 && h < 20.2) return 'Dusk';
  return 'Night';
}

export function isNightSchedule(hours: number): boolean {
  const h = ((hours % 24) + 24) % 24;
  return h >= 19.5 || h < 6.0;
}

/**
 * Daemon 1 (Chronos) & Daemon 2 (Tempest) update real day/night & dynamic weather timelines.
 */
export function stepAtmosphereDaemons(clock: RealmWorldClock, dt: number): void {
  // Daemon 1: Chronos — advances day/night cycle smoothly
  if (!clock.paused) {
    const prev = clock.timeOfDay;
    clock.timeOfDay = (clock.timeOfDay + dt * 0.11 * clock.speedMult) % 24;
    if (clock.timeOfDay < prev) {
      clock.dayCount += 1;
    }
  }

  const h = clock.timeOfDay;
  // Smooth nightFactor (0 midday, 1 midnight)
  if (h >= 7.5 && h <= 17.2) {
    clock.nightFactor = 0;
  } else if (h > 17.2 && h < 20.6) {
    clock.nightFactor = (h - 17.2) / 3.4;
  } else if (h >= 20.6 || h < 4.8) {
    clock.nightFactor = 1;
  } else {
    clock.nightFactor = 1 - (h - 4.8) / 2.7;
  }
  clock.lampFactor = Math.min(1, Math.max(0.18, clock.nightFactor * 1.15 + (clock.weather === 'rain' || clock.weather === 'overcast' ? 0.35 : 0)));

  // Daemon 2: Tempest — organic dynamic weather transitions
  if (clock.weatherAuto) {
    clock.weatherTimer -= dt;
    if (clock.weatherTimer <= 0) {
      const idx = WEATHER_ORDER.indexOf(clock.weather);
      // Weight toward clear/breeze/golden_mist so world stays scenic most of the time
      const pool: WeatherKind[] = ['clear', 'clear', 'breeze', 'breeze', 'golden_mist', 'overcast', 'rain'];
      let next = pool[Math.floor(Math.random() * pool.length)];
      if (next === clock.weather) {
        next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
      }
      clock.weather = next;
      clock.weatherTimer = next === 'rain' ? 22 : next === 'overcast' ? 26 : 42;
    }
  }

  const targetIntensity =
    clock.weather === 'rain'
      ? 1.0
      : clock.weather === 'overcast'
      ? 0.65
      : clock.weather === 'golden_mist'
      ? 0.55
      : clock.weather === 'breeze'
      ? 0.3
      : 0.0;
  clock.weatherIntensity += (targetIntensity - clock.weatherIntensity) * Math.min(1, dt * 1.2);
  clock.windStrength =
    clock.weather === 'rain'
      ? 1.35
      : clock.weather === 'breeze'
      ? 1.05
      : clock.weather === 'overcast'
      ? 0.72
      : 0.38;
}

/**
 * Produces live status snapshots of all 10 autonomous realm daemons.
 */
export function buildDaemonSnapshots(
  clock: RealmWorldClock,
  realm: PlayerRealm,
  network: RoadNetwork,
  villagers: VillagerAgent[],
  metrics: DaemonRuntimeMetrics
): DaemonSnapshot[] {
  const phase = getDayPhaseLabel(clock.timeOfDay);
  const loopAvg =
    villagers.length > 0
      ? Math.round((villagers.reduce((acc, v) => acc + v.loopStep, 0) / villagers.length) * 10) / 10
      : 0;

  return [
    {
      id: 'chronos',
      name: 'Chronos',
      domain: 'Day/Night Clock',
      status: clock.paused ? 'idle' : 'active',
      metric: `D${clock.dayCount} ${formatTimeOfDay(clock.timeOfDay)} ${phase}`,
      color: '#F59E0B',
    },
    {
      id: 'tempest',
      name: 'Tempest',
      domain: 'Dynamic Weather',
      status: 'active',
      metric: `${clock.weather.replace('_', ' ')}`,
      color: '#38BDF8',
    },
    {
      id: 'archon',
      name: 'Archon',
      domain: 'Modern Architecture',
      status: 'active',
      metric: `${realm.buildings.length} bldg · T${realm.castleTier}`,
      color: '#E2E8F0',
    },
    {
      id: 'wayfarer',
      name: 'Wayfarer',
      domain: 'Road Graph & Routing',
      status: 'active',
      metric: `${network.edges.length} roads`,
      color: '#D9A441',
    },
    {
      id: 'quartermaster',
      name: 'Quartermaster',
      domain: 'Condo Units & Staffing',
      status: 'active',
      metric: `${metrics.citizensAtHome} home · ${metrics.staffedRatio ?? '100%'} staffed`,
      color: '#84CC16',
    },
    {
      id: 'foreman',
      name: 'Foreman',
      domain: 'Tenant Work Shifts',
      status: 'active',
      metric: `${metrics.citizensAtWork} working · avg S${loopAvg}`,
      color: '#FB923C',
    },
    {
      id: 'antistuck',
      name: 'Sentinel',
      domain: 'Anti-Stuck Watchdog',
      status: metrics.antiStuckRecoveries > 0 ? 'recovering' : 'active',
      metric: `${metrics.antiStuckRecoveries} rescues`,
      color: '#F43F5E',
    },
    {
      id: 'hearthkeeper',
      name: 'Void Kinship',
      domain: 'Child Voids & Interiors',
      status: 'active',
      metric: `${metrics.voidCount ?? 0} voids · ${metrics.doorsActive} doors`,
      color: '#C084FC',
    },
    {
      id: 'verdant',
      name: 'Verdant',
      domain: 'Forestry & Flora',
      status: 'active',
      metric: `${metrics.treeCount} trees · wind ${clock.windStrength.toFixed(1)}`,
      color: '#10B981',
    },
    {
      id: 'fauna',
      name: 'Ecology AI',
      domain: 'Sanctuaries & Avoidance',
      status: (metrics.habitatRelocations ?? 0) > 0 ? 'recovering' : 'active',
      metric: `${metrics.sanctuaryCount ?? 3} zones · ${metrics.petCount} pets`,
      color: '#FBBF24',
    },
  ];
}
