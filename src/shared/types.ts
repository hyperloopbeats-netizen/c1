export type PlatformKind = 'solid' | 'moving' | 'bounce' | 'crumble' | 'bridge';
export type HazardKind = 'spike' | 'lava' | 'wind';
export type EnemyKind = 'walker' | 'flyer';
export type AgentRole = 'director' | 'architect' | 'engineer' | 'qa';

export type EditorTool =
  | 'select'
  | 'erase'
  | 'solid'
  | 'moving'
  | 'bounce'
  | 'crumble'
  | 'bridge'
  | 'spike'
  | 'lava'
  | 'wind'
  | 'walker'
  | 'flyer'
  | 'shard'
  | 'checkpoint'
  | 'goal';

export interface PlatformEntity {
  id: string;
  kind: PlatformKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color?: string;
  label?: string;
  // Moving platform config
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number;
  phase?: number;
  // Crumble runtime state (synced or computed)
  crumbleState?: 'idle' | 'shaking' | 'broken';
  crumbleTimer?: number;
  // Who created it
  createdBy?: string;
  createdAt?: number;
}

export interface HazardEntity {
  id: string;
  kind: HazardKind;
  x: number;
  y: number;
  w: number;
  h: number;
  force?: number; // For wind updraft strength
  createdBy?: string;
  createdAt?: number;
}

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  originX: number;
  originY: number;
  patrolRange: number;
  speed: number;
  dir: number;
  alive: boolean;
  respawnTimer?: number;
  createdBy?: string;
  createdAt?: number;
}

export interface CollectibleEntity {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  value: number;
  createdBy?: string;
}

export interface CheckpointEntity {
  id: string;
  x: number;
  y: number;
  reached: boolean;
  label?: string;
}

export interface GoalEntity {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LevelData {
  id: string;
  name: string;
  theme: 'sunset' | 'alpine' | 'foundry' | 'blueprint';
  worldWidth: number;
  worldHeight: number;
  spawnX: number;
  spawnY: number;
  platforms: PlatformEntity[];
  hazards: HazardEntity[];
  enemies: EnemyEntity[];
  collectibles: CollectibleEntity[];
  checkpoints: CheckpointEntity[];
  goal: GoalEntity;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  anim: 'idle' | 'run' | 'jump' | 'fall' | 'dead';
  jumpsUsed: number;
  alive: boolean;
  score: number;
  deaths: number;
  stomps: number;
  shardsCollected: number;
  checkpointId: string | null;
  // Collaborative editor cursor in world coords
  cursorX: number | null;
  cursorY: number | null;
  mode: 'play' | 'build';
  lastSeen: number;
}

export interface AgentDroneState {
  role: AgentRole;
  name: string;
  color: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  status: 'idle' | 'thinking' | 'building' | 'testing';
  currentTask: string;
  beamTarget?: { x: number; y: number } | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderType: 'player' | 'agent' | 'system';
  agentRole?: AgentRole;
  text: string;
  timestamp: number;
  status?: 'ok' | 'error' | 'info';
  pipelineStep?: string;
}

export interface DifficultyState {
  scale: number; // 0.65 to 2.0
  tier: 'Supportive' | 'Balanced' | 'Challenging' | 'Intense' | 'Expert';
  deathsPerMin: number;
  shardsPerMin: number;
  progressRate: number;
  stompsCount: number;
  enemySpeedMult: number;
  platformSpeedMult: number;
  crumbleFuseMult: number;
  scoreMult: number;
  history: Array<{ t: number; scale: number; deaths: number; progress: number }>;
  autoScale: boolean;
}

export interface OrchestratorAction {
  id: string;
  timestamp: number;
  role: AgentRole;
  title: string;
  detail: string;
  command: string;
  entitiesAdded: number;
  durationMs: number;
}

export interface ReplayEvent {
  t: number; // ms since recording start
  type: 'build' | 'death' | 'shard' | 'checkpoint' | 'stomp' | 'stage_clear' | 'agent' | 'difficulty';
  label: string;
  x?: number;
  y?: number;
  color?: string;
}

export interface ReplayPlayerSnapshot {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  anim: PlayerState['anim'];
  alive: boolean;
}

export interface ReplayFrame {
  t: number;
  players: ReplayPlayerSnapshot[];
  enemies: Array<{ id: string; x: number; y: number; alive: boolean; kind: EnemyKind }>;
  collectedIds: string[];
  difficulty: number;
  score: number;
}

export interface ReplaySummary {
  id: string;
  name: string;
  roomId: string;
  stage: number;
  createdAt: number;
  durationMs: number;
  frameCount: number;
  eventCount: number;
  peakDifficulty: number;
  finalScore: number;
  players: string[];
}

export interface ReplayRecording extends ReplaySummary {
  initialLevel: LevelData;
  frames: ReplayFrame[];
  events: ReplayEvent[];
  levelPatches: Array<{ t: number; op: 'add_platform' | 'add_hazard' | 'add_enemy' | 'add_collectible' | 'add_checkpoint' | 'delete_entity'; payload: Record<string, unknown> }>;
}

export interface StudioBlueprint {
  id: string;
  name: string;
  author: string;
  createdAt: number;
  level: LevelData;
}

export interface RoomSnapshot {
  roomId: string;
  stage: number;
  teamScore: number;
  teamDeaths: number;
  teamStomps: number;
  elapsedMs: number;
  progressionMilestoneX: number;
  stageCleared: boolean;
  level: LevelData;
  players: PlayerState[];
  agents: AgentDroneState[];
  chat: ChatMessage[];
  difficulty: DifficultyState;
  orchestratorLog: OrchestratorAction[];
  orchestratorBusy: boolean;
  recording: {
    active: boolean;
    startedAt: number;
    frameCount: number;
    eventCount: number;
  };
  lastError: string | null;
}

export interface ServerToClientMessage {
  type:
    | 'room:init'
    | 'world:tick'
    | 'player:joined'
    | 'player:left'
    | 'player:updated'
    | 'entity:added'
    | 'entity:updated'
    | 'entity:deleted'
    | 'level:replaced'
    | 'chat:message'
    | 'agent:update'
    | 'orchestrator:status'
    | 'orchestrator:action'
    | 'difficulty:update'
    | 'collectible:picked'
    | 'checkpoint:reached'
    | 'enemy:killed'
    | 'stage:cleared'
    | 'stage:progression'
    | 'fx:burst'
    | 'replay:saved'
    | 'error';
  payload: Record<string, unknown>;
}

export interface ClientToServerMessage {
  type:
    | 'room:join'
    | 'player:state'
    | 'player:death'
    | 'player:stomp'
    | 'collectible:pickup'
    | 'checkpoint:touch'
    | 'goal:touch'
    | 'chat:send'
    | 'editor:add'
    | 'editor:update'
    | 'editor:delete'
    | 'editor:undo'
    | 'editor:load_level'
    | 'editor:reset_stage'
    | 'stage:next'
    | 'difficulty:toggle_auto'
    | 'difficulty:set_manual'
    | 'replay:save';
  payload: Record<string, unknown>;
}

export const WORLD_CONSTANTS = {
  TILE: 40,
  PLAYER_W: 28,
  PLAYER_H: 40,
  GRAVITY: 1480,
  MAX_FALL: 760,
  RUN_SPEED: 300,
  RUN_ACCEL: 2400,
  AIR_ACCEL: 1750,
  FRICTION: 2100,
  JUMP_SPEED: -565,
  DOUBLE_JUMP_SPEED: -520,
  BOUNCE_SPEED: -820,
  COYOTE_MS: 110,
  JUMP_BUFFER_MS: 110,
} as const;

export const AGENT_ROSTER: Array<{
  role: AgentRole;
  name: string;
  color: string;
  specialty: string;
  commands: string[];
}> = [
  {
    role: 'director',
    name: 'Creative Director',
    color: '#10B981',
    specialty: 'Interprets goals, sets pacing briefs, coordinates the studio team',
    commands: ['/prototype', '/theme', '/milestone'],
  },
  {
    role: 'architect',
    name: 'Level Architect',
    color: '#F59E0B',
    specialty: 'Constructs solid islands, moving spans, bounce pads, and bridges',
    commands: ['/platform', '/stairs', '/island', '/bridge'],
  },
  {
    role: 'engineer',
    name: 'Gameplay Engineer',
    color: '#3B82F6',
    specialty: 'Deploys wind updrafts, spikes, lava pits, shards, and enemies',
    commands: ['/enemy', '/hazard', '/wind', '/coins'],
  },
  {
    role: 'qa',
    name: 'QA & Balance Lead',
    color: '#EF4444',
    specialty: 'Validates jump reachability, calibrates dynamic difficulty scaling',
    commands: ['/scale', '/checkpoint', '/audit'],
  },
];
