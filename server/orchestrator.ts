import { GoogleGenAI } from '@google/genai';
import type {
  AgentRole,
  CheckpointEntity,
  CollectibleEntity,
  DifficultyState,
  EnemyEntity,
  HazardEntity,
  LevelData,
  PlatformEntity,
} from '../src/shared/types.ts';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable live AI Studio agent orchestration.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export interface OrchestratorPlan {
  directorBrief: string;
  architectNote: string;
  engineerNote: string;
  qaNote: string;
  theme?: LevelData['theme'];
  suggestedDifficultyDelta?: number;
  platforms: Array<{
    kind: PlatformEntity['kind'];
    x: number;
    y: number;
    w: number;
    h: number;
    label?: string;
    moveAxis?: 'x' | 'y';
    moveRange?: number;
    moveSpeed?: number;
  }>;
  hazards: Array<{
    kind: HazardEntity['kind'];
    x: number;
    y: number;
    w: number;
    h: number;
    force?: number;
  }>;
  enemies: Array<{
    kind: EnemyEntity['kind'];
    x: number;
    y: number;
    patrolRange: number;
    speed: number;
  }>;
  collectibles: Array<{
    x: number;
    y: number;
    value: number;
  }>;
  checkpoints: Array<{
    x: number;
    y: number;
    label?: string;
  }>;
  pipelineSteps: Array<{
    role: AgentRole;
    summary: string;
  }>;
}

const ORCHESTRATOR_SCHEMA = {
  type: 'object',
  properties: {
    directorBrief: {
      type: 'string',
      description: 'Short 1-sentence creative direction plan from the Creative Director.',
    },
    architectNote: {
      type: 'string',
      description: 'Short 1-sentence summary of platforms built by the Level Architect.',
    },
    engineerNote: {
      type: 'string',
      description: 'Short 1-sentence summary of hazards, wind, collectibles, and enemies added by the Gameplay Engineer.',
    },
    qaNote: {
      type: 'string',
      description: 'Short 1-sentence reachability and balance verification by QA & Balance Lead.',
    },
    theme: {
      type: 'string',
      enum: ['sunset', 'alpine', 'foundry', 'blueprint'],
      description: 'Optional updated visual theme if requested by the player.',
    },
    suggestedDifficultyDelta: {
      type: 'number',
      description: 'Optional small adjustment to difficulty multiplier between -0.25 and 0.25.',
    },
    platforms: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['solid', 'moving', 'bounce', 'crumble', 'bridge'] },
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          label: { type: 'string' },
          moveAxis: { type: 'string', enum: ['x', 'y'] },
          moveRange: { type: 'number' },
          moveSpeed: { type: 'number' },
        },
        required: ['kind', 'x', 'y', 'w', 'h'],
      },
    },
    hazards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['spike', 'lava', 'wind'] },
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          force: { type: 'number' },
        },
        required: ['kind', 'x', 'y', 'w', 'h'],
      },
    },
    enemies: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['walker', 'flyer'] },
          x: { type: 'number' },
          y: { type: 'number' },
          patrolRange: { type: 'number' },
          speed: { type: 'number' },
        },
        required: ['kind', 'x', 'y', 'patrolRange', 'speed'],
      },
    },
    collectibles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          value: { type: 'number' },
        },
        required: ['x', 'y', 'value'],
      },
    },
    checkpoints: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          label: { type: 'string' },
        },
        required: ['x', 'y'],
      },
    },
  },
  required: [
    'directorBrief',
    'architectNote',
    'engineerNote',
    'qaNote',
    'platforms',
    'hazards',
    'enemies',
    'collectibles',
    'checkpoints',
  ],
};

export interface OrchestratorInput {
  prompt: string;
  playerName: string;
  anchorX: number;
  anchorY: number;
  level: LevelData;
  difficulty: DifficultyState;
  mode: 'command' | 'progression';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export async function runStudioOrchestrator(input: OrchestratorInput): Promise<OrchestratorPlan> {
  const ai = getAiClient();
  const nearbyPlatforms = input.level.platforms
    .filter((p) => Math.abs(p.x + p.w * 0.5 - input.anchorX) < 750)
    .slice(0, 14)
    .map((p) => ({ kind: p.kind, x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w), h: Math.round(p.h) }));

  const systemInstruction = `You are the Forgebound Studio Orchestrator, modeled on the hierarchical multi-agent game studio architecture of Claude-Code-Game-Studios.
You coordinate 4 specialized studio roles in strict domain boundaries:
1. Creative Director: translates player intent into a cohesive level beat and pacing brief.
2. Level Architect: designs ONLY platforms (solid, moving, bounce, crumble, bridge) using reachable 2D platformer physics.
3. Gameplay Engineer: designs ONLY hazards (spike, lava, wind), enemies (walker, flyer), and collectible shards.
4. QA & Balance Lead: verifies jump reachability, adds checkpoints if appropriate, and tunes dynamic difficulty slightly.

WORLD & PHYSICS CONSTRAINTS (CRITICAL):
- World bounds: x in [40, ${input.level.worldWidth - 100}], y in [120, ${input.level.worldHeight - 40}]. (Higher y = lower on screen; floor is near y=790).
- Player size: 28x40. Max single jump height ~108px, double jump ~200px, bounce pad ~280px, comfortable horizontal jump gap 90-190px.
- Anchor point (near requesting player / frontier): x=${Math.round(input.anchorX)}, y=${Math.round(input.anchorY)}.
- Place newly requested platforms/features starting right around x=${Math.round(input.anchorX + 90)} to x=${Math.round(input.anchorX + 680)} and y in [220, 660] unless the player asks for something above/below/behind them.
- For solid platforms: w 80-280, h 28-80. For bridge: w 100-260, h 18-24. For bounce pads: w 56-84, h 16-20 placed ON TOP of a solid surface (y = surfaceY - 18).
- For spikes: w 40-100, h 24-28 placed ON TOP of a solid platform (y = surfaceY - 26).
- For lava: y around 790, h 110, w 180-460.
- For wind updrafts: w 54-90, h 180-320, force 850-1150.
- For walker enemies: y = platformSurfaceY - 36, patrolRange 50-130, speed 60-120.
- For flyer enemies: hovering y 200-480, patrolRange 90-180, speed 75-130.
- Keep counts focused and crisp: 1-7 platforms, 0-4 hazards, 0-4 enemies, 0-8 collectibles, 0-1 checkpoint.
- Current dynamic difficulty scale: ${input.difficulty.scale.toFixed(2)}x (${input.difficulty.tier}).
- Nearby existing platforms: ${JSON.stringify(nearbyPlatforms)}
- Only change "theme" if the player explicitly asks for a new visual atmosphere (sunset, alpine, foundry, blueprint).`;

  const userInput =
    input.mode === 'progression'
      ? `The team just crossed progression milestone x=${Math.round(input.anchorX)}. Generate a fresh, exciting dynamic level encounter ahead of them matching difficulty ${input.difficulty.tier} (${input.difficulty.scale.toFixed(2)}x). Prompt context: ${input.prompt}`
      : `Player "${input.playerName}" issued a real-time studio command: "${input.prompt}"`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: userInput,
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ORCHESTRATOR_SCHEMA,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Studio Orchestrator returned an empty plan.');
  }

  let parsed: Partial<OrchestratorPlan>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Studio Orchestrator returned invalid JSON plan.');
  }

  const maxW = input.level.worldWidth;
  const maxH = input.level.worldHeight;

  const platforms = (parsed.platforms ?? []).slice(0, 10).map((p) => {
    const w = clamp(Number(p.w) || 140, 48, 360);
    const h = clamp(Number(p.h) || (p.kind === 'bounce' ? 18 : 30), 14, 160);
    return {
      kind: (['solid', 'moving', 'bounce', 'crumble', 'bridge'].includes(p.kind) ? p.kind : 'solid') as PlatformEntity['kind'],
      x: clamp(Math.round(Number(p.x) || input.anchorX + 120), 40, maxW - w - 40),
      y: clamp(Math.round(Number(p.y) || input.anchorY), 120, maxH - 120),
      w: Math.round(w),
      h: Math.round(h),
      label: typeof p.label === 'string' ? p.label.slice(0, 28) : undefined,
      moveAxis: (p.moveAxis === 'y' ? 'y' : 'x') as 'x' | 'y',
      moveRange: p.kind === 'moving' ? clamp(Number(p.moveRange) || 120, 40, 260) : undefined,
      moveSpeed: p.kind === 'moving' ? clamp(Number(p.moveSpeed) || 1.5, 0.5, 3.5) : undefined,
    };
  });

  const hazards = (parsed.hazards ?? []).slice(0, 6).map((hz) => {
    const w = clamp(Number(hz.w) || 80, 36, 520);
    const h = clamp(Number(hz.h) || (hz.kind === 'lava' ? 110 : hz.kind === 'wind' ? 220 : 26), 20, 360);
    return {
      kind: (['spike', 'lava', 'wind'].includes(hz.kind) ? hz.kind : 'spike') as HazardEntity['kind'],
      x: clamp(Math.round(Number(hz.x) || input.anchorX + 200), 40, maxW - w - 40),
      y: clamp(Math.round(Number(hz.y) || (hz.kind === 'lava' ? 790 : input.anchorY - 26)), 100, maxH - 20),
      w: Math.round(w),
      h: Math.round(h),
      force: hz.kind === 'wind' ? clamp(Number(hz.force) || 960, 650, 1300) : undefined,
    };
  });

  const enemies = (parsed.enemies ?? []).slice(0, 6).map((en) => ({
    kind: (en.kind === 'flyer' ? 'flyer' : 'walker') as EnemyEntity['kind'],
    x: clamp(Math.round(Number(en.x) || input.anchorX + 260), 80, maxW - 80),
    y: clamp(Math.round(Number(en.y) || input.anchorY - 50), 120, maxH - 120),
    patrolRange: clamp(Math.round(Number(en.patrolRange) || 90), 30, 220),
    speed: clamp(Math.round(Number(en.speed) || 80), 40, 160),
  }));

  const collectibles = (parsed.collectibles ?? []).slice(0, 12).map((c) => ({
    x: clamp(Math.round(Number(c.x) || input.anchorX + 180), 60, maxW - 60),
    y: clamp(Math.round(Number(c.y) || input.anchorY - 60), 90, maxH - 120),
    value: clamp(Math.round(Number(c.value) || 100), 50, 500),
  }));

  const checkpoints = (parsed.checkpoints ?? []).slice(0, 2).map((cp) => ({
    x: clamp(Math.round(Number(cp.x) || input.anchorX + 180), 80, maxW - 80),
    y: clamp(Math.round(Number(cp.y) || input.anchorY), 160, maxH - 100),
    label: typeof cp.label === 'string' ? cp.label.slice(0, 20) : 'AI Check',
  }));

  const directorBrief = String(parsed.directorBrief || 'Coordinating studio agents to fulfill your build request.');
  const architectNote = String(parsed.architectNote || `Placed ${platforms.length} platform(s).`);
  const engineerNote = String(parsed.engineerNote || `Added ${hazards.length} hazard(s), ${enemies.length} enemy unit(s), and ${collectibles.length} shard(s).`);
  const qaNote = String(parsed.qaNote || 'Verified jump reachability and difficulty scaling.');

  const validThemes: Array<LevelData['theme']> = ['sunset', 'alpine', 'foundry', 'blueprint'];
  const theme = parsed.theme && validThemes.includes(parsed.theme) ? parsed.theme : undefined;
  const suggestedDifficultyDelta =
    typeof parsed.suggestedDifficultyDelta === 'number'
      ? clamp(parsed.suggestedDifficultyDelta, -0.25, 0.25)
      : undefined;

  return {
    directorBrief,
    architectNote,
    engineerNote,
    qaNote,
    theme,
    suggestedDifficultyDelta,
    platforms,
    hazards,
    enemies,
    collectibles,
    checkpoints,
    pipelineSteps: [
      { role: 'director', summary: directorBrief },
      { role: 'architect', summary: architectNote },
      { role: 'engineer', summary: engineerNote },
      { role: 'qa', summary: qaNote },
    ],
  };
}

export function materializePlanEntities(
  plan: OrchestratorPlan,
  tagPrefix: string
): {
  platforms: PlatformEntity[];
  hazards: HazardEntity[];
  enemies: EnemyEntity[];
  collectibles: CollectibleEntity[];
  checkpoints: CheckpointEntity[];
} {
  const now = Date.now();
  return {
    platforms: plan.platforms.map((p, idx) => ({
      id: `${tagPrefix}-p-${now}-${idx}`,
      kind: p.kind,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      label: p.label,
      moveAxis: p.moveAxis,
      moveRange: p.moveRange,
      moveSpeed: p.moveSpeed,
      phase: idx * 0.9,
      crumbleState: 'idle',
      crumbleTimer: 0,
      createdBy: 'Level Architect',
      createdAt: now,
    })),
    hazards: plan.hazards.map((hz, idx) => ({
      id: `${tagPrefix}-h-${now}-${idx}`,
      kind: hz.kind,
      x: hz.x,
      y: hz.y,
      w: hz.w,
      h: hz.h,
      force: hz.force,
      createdBy: 'Gameplay Engineer',
      createdAt: now,
    })),
    enemies: plan.enemies.map((en, idx) => ({
      id: `${tagPrefix}-e-${now}-${idx}`,
      kind: en.kind,
      x: en.x,
      y: en.y,
      w: en.kind === 'flyer' ? 38 : 34,
      h: en.kind === 'flyer' ? 30 : 36,
      originX: en.x,
      originY: en.y,
      patrolRange: en.patrolRange,
      speed: en.speed,
      dir: idx % 2 === 0 ? 1 : -1,
      alive: true,
      createdBy: 'Gameplay Engineer',
      createdAt: now,
    })),
    collectibles: plan.collectibles.map((c, idx) => ({
      id: `${tagPrefix}-c-${now}-${idx}`,
      x: c.x,
      y: c.y,
      collected: false,
      value: c.value,
      createdBy: 'Gameplay Engineer',
    })),
    checkpoints: plan.checkpoints.map((cp, idx) => ({
      id: `${tagPrefix}-cp-${now}-${idx}`,
      x: cp.x,
      y: cp.y,
      reached: false,
      label: cp.label,
    })),
  };
}
