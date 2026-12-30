import { GoogleGenAI } from '@google/genai';
import {
  BUILDING_CATALOG,
  type BuildingKind,
  type ContinentalState,
  type PlayerRealm,
  type RationPolicy,
  type RealmBiome,
} from '../src/shared/realmTypes.ts';
import { getRealmGroundHeight } from '../src/shared/realmGenerator.ts';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable AI realm orchestration.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export interface RealmOrchestratorPlan {
  directorDecree: string;
  architectNote: string;
  stewardNote: string;
  qaNote: string;
  newRealmName?: string;
  biome?: RealmBiome;
  taxRate?: number;
  rations?: RationPolicy;
  buildingsToConstruct: Array<{
    kind: Exclude<BuildingKind, 'keep'>;
    x: number;
    z: number;
    rotation?: number;
  }>;
  upgradeKeep?: boolean;
}

const VALID_BUILD_KINDS = [
  'house',
  'quarters',
  'farm',
  'bakery',
  'lumber',
  'quarry',
  'mine',
  'warehouse',
  'granary',
  'workshop',
  'market',
  'dock',
  'tower',
  'academy',
] as const;

const REALM_SCHEMA = {
  type: 'object',
  properties: {
    directorDecree: { type: 'string', description: 'Short 1-sentence decree from Creative Director.' },
    architectNote: { type: 'string', description: 'Short 1-sentence construction report from Royal Architect.' },
    stewardNote: { type: 'string', description: 'Short 1-sentence economy, storage, and worker balance report from Logistics Steward.' },
    qaNote: { type: 'string', description: 'Short 1-sentence defense, food security, and continental trade check.' },
    newRealmName: { type: 'string', description: 'Optional new realm title if player asked to rename it.' },
    biome: { type: 'string', enum: ['highlands', 'terracotta', 'alpine', 'caldera', 'archipelago'] },
    taxRate: { type: 'number', description: 'Optional updated tax rate integer 0..30.' },
    rations: { type: 'string', enum: ['rationed', 'standard', 'feast'] },
    upgradeKeep: { type: 'boolean' },
    buildingsToConstruct: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: [...VALID_BUILD_KINDS] },
          x: { type: 'number' },
          z: { type: 'number' },
          rotation: { type: 'number' },
        },
        required: ['kind', 'x', 'z'],
      },
    },
  },
  required: ['directorDecree', 'architectNote', 'stewardNote', 'qaNote', 'buildingsToConstruct'],
};

export async function runRealmOrchestrator(
  realm: PlayerRealm,
  prompt: string,
  continent?: ContinentalState
): Promise<RealmOrchestratorPlan> {
  const ai = getAiClient();

  const existingSummary = realm.buildings.map((b) => ({
    kind: b.kind,
    lv: b.level,
    x: Number(b.x.toFixed(1)),
    z: Number(b.z.toFixed(1)),
  }));

  const catalogCostSummary = Object.values(BUILDING_CATALOG)
    .filter((b) => b.kind !== 'keep')
    .map(
      (b) =>
        `${b.kind}: ${b.cost.gold ?? 0}g/${b.cost.wood ?? 0}w/${b.cost.stone ?? 0}s${b.cost.ore ? `/${b.cost.ore}o` : ''} (r=${b.radius})`
    );

  const res = realm.economy.resources;
  const cap = realm.economy.storageCap;
  const logi = realm.economy.logistics;

  const systemInstruction = `You are the Forgebound Royal Studio Orchestrator, coordinating 4 specialized AI agents to build and manage a unique 3D castle island with a complete resource mining, storage, worker, food, and barter logistics chain:
1. Creative Director: sets realm decrees, biome atmosphere, and continental vision.
2. Royal Architect: places NEW 3D castle buildings (${VALID_BUILD_KINDS.join(', ')}) on clear dry island coordinates.
3. Logistics & Treasury Steward: optimizes workers, Living Quarters, Iron Mines, Artisan Forges (tools), Storehouses/Granaries (storage caps), taxes (0-30), and rations.
4. Defense & QA Lead: verifies terrain bounds, non-overlapping spacing, food security, spoilage, and trade readiness.

REALM STATE:
- Realm: "${realm.realmName}" (${realm.biome} biome, radius ${realm.islandRadius}m, Era ${continent?.era ?? 1}: ${continent?.eraName ?? 'Frontier Settlements'})
- Resources / Caps: Gold ${res.gold}/${cap.gold}, Wood ${res.wood}/${cap.wood}, Stone ${res.stone}/${cap.stone}, Ore ${res.ore}/${cap.ore}, Food ${res.food}/${cap.food}, Tools ${res.tools}/${cap.tools}
- Net rates/tick: +${realm.economy.rates.gold}g, ${realm.economy.rates.wood}w, +${realm.economy.rates.stone}s, ${realm.economy.rates.ore}o, ${realm.economy.rates.food}f, +${realm.economy.rates.tools}t
- Population: ${realm.economy.population}/${realm.economy.popCap} (workers needed: ${logi.totalNeeded}, idle: ${logi.idleWorkers})
- Logistics status: ${logi.chainStatus} (${logi.sustainabilityScore}%), full storage: ${logi.storageFullKeys.join(', ') || 'none'}, spoilage/tick: ${logi.spoilagePerTick}
- Continental tech unlocked: ${continent?.unlockedTechs.join(', ') || 'none'} (${continent?.totalTrades ?? 0} total trades)
- Existing buildings (keep at 0,0): ${JSON.stringify(existingSummary)}
- Building catalog: ${catalogCostSummary.join('; ')}

PLACEMENT RULES:
- Keep coordinates within radius 10..${Math.round(realm.islandRadius * 0.56)} from (0,0).
- Leave at least 6.0m distance between buildings so they never overlap!
- Choose only affordable buildings given current resources (1-4 buildings per command).
- Only set "biome" if the player explicitly asks to change the environment/biome.
- Keep every note crisp and 1 sentence.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: `Ruler "${realm.ownerName}" commands: "${prompt}"`,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: REALM_SCHEMA,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) throw new Error('Royal Orchestrator returned an empty decree.');

  let parsed: Partial<RealmOrchestratorPlan>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Royal Orchestrator returned invalid JSON.');
  }

  const validSet = new Set<string>(VALID_BUILD_KINDS);
  const buildingsToConstruct = (parsed.buildingsToConstruct ?? [])
    .slice(0, 5)
    .filter((b) => validSet.has(b.kind))
    .map((b) => {
      let x = Number(b.x) || 16;
      let z = Number(b.z) || 0;
      const dist = Math.hypot(x, z);
      const maxR = realm.islandRadius * 0.6;
      if (dist < 9.5) {
        const ang = Math.atan2(z, x) || 0.4;
        x = Math.cos(ang) * 12;
        z = Math.sin(ang) * 12;
      } else if (dist > maxR) {
        const ang = Math.atan2(z, x);
        x = Math.cos(ang) * maxR;
        z = Math.sin(ang) * maxR;
      }
      if (getRealmGroundHeight(x, z, realm.seed, realm.islandRadius) < 0.85) {
        x *= 0.65;
        z *= 0.65;
      }
      return {
        kind: b.kind as Exclude<BuildingKind, 'keep'>,
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        rotation: typeof b.rotation === 'number' ? b.rotation : Math.atan2(-x, -z),
      };
    });

  const validBiomes: RealmBiome[] = ['highlands', 'terracotta', 'alpine', 'caldera', 'archipelago'];
  const validRations: RationPolicy[] = ['rationed', 'standard', 'feast'];

  return {
    directorDecree: String(parsed.directorDecree || 'Issuing your expansion decree to the royal council.'),
    architectNote: String(parsed.architectNote || 'Surveyed clear building plots across the island.'),
    stewardNote: String(parsed.stewardNote || 'Balanced storage caps, worker sectors, and treasury allocations.'),
    qaNote: String(parsed.qaNote || 'Verified plot clearance, food security, and continental readiness.'),
    newRealmName:
      typeof parsed.newRealmName === 'string' && parsed.newRealmName.trim()
        ? parsed.newRealmName.trim().slice(0, 32)
        : undefined,
    biome: parsed.biome && validBiomes.includes(parsed.biome) ? parsed.biome : undefined,
    taxRate: typeof parsed.taxRate === 'number' ? Math.max(0, Math.min(30, Math.round(parsed.taxRate))) : undefined,
    rations: parsed.rations && validRations.includes(parsed.rations) ? parsed.rations : undefined,
    upgradeKeep: Boolean(parsed.upgradeKeep),
    buildingsToConstruct,
  };
}
