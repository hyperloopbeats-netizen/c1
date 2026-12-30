import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { createStarterLevel, PRESET_COLORS } from './src/shared/starterLevel.ts';
import { AGENT_ROSTER, WORLD_CONSTANTS } from './src/shared/types.ts';
import type {
  AgentDroneState,
  AgentRole,
  ChatMessage,
  CheckpointEntity,
  ClientToServerMessage,
  CollectibleEntity,
  DifficultyState,
  EnemyEntity,
  HazardEntity,
  LevelData,
  OrchestratorAction,
  PlatformEntity,
  PlayerState,
  ReplayEvent,
  ReplayFrame,
  ReplayRecording,
  RoomSnapshot,
  ServerToClientMessage,
  StudioBlueprint,
} from './src/shared/types.ts';
import { materializePlanEntities, runStudioOrchestrator } from './server/orchestrator.ts';
import {
  deleteBlueprint,
  deleteReplay,
  getReplay,
  listBlueprints,
  listReplaySummaries,
  saveBlueprint,
  saveReplay,
} from './server/storage.ts';
import {
  BUILDING_CATALOG,
  CONTINENTAL_TECHS,
  type BuildingKind,
  type ContinentalState,
  type PlayerRealm,
  type RationPolicy,
  type RealmBiome,
  type RealmBuilding,
  type RealmLogEntry,
  type ResourceKey,
} from './src/shared/realmTypes.ts';
import {
  ALL_RESOURCE_KEYS,
  canAfford,
  computeBarterQuote,
  computeRealmMetrics,
  createAiCommunityRealms,
  createInitialContinent,
  createUniquePlayerRealm,
  getRealmGroundHeight,
  getUpgradeCost,
  recalculateContinent,
  spendResources,
  tickAiCommunity,
} from './src/shared/realmGenerator.ts';
import { runRealmOrchestrator } from './server/realmOrchestrator.ts';

const PORT = Number(process.env.PORT) || 3000;

interface UndoEntry {
  kind: 'add' | 'delete';
  entityType: 'platform' | 'hazard' | 'enemy' | 'collectible' | 'checkpoint';
  entity: Record<string, unknown>;
}

interface RoomState {
  roomId: string;
  stage: number;
  level: LevelData;
  players: Map<string, PlayerState>;
  sockets: Map<string, WebSocket>;
  agents: AgentDroneState[];
  chat: ChatMessage[];
  orchestratorLog: OrchestratorAction[];
  orchestratorBusy: boolean;
  undoStack: UndoEntry[];
  teamScore: number;
  teamDeaths: number;
  teamStomps: number;
  shardsCollected: number;
  startedAt: number;
  lastProgressTime: number;
  maxFrontierX: number;
  progressionMilestoneX: number;
  lastProgressionAiAt: number;
  stageCleared: boolean;
  difficulty: DifficultyState;
  lastError: string | null;
  // Replay recording
  recordingStartedAt: number;
  initialLevelSnapshot: LevelData;
  frames: ReplayFrame[];
  events: ReplayEvent[];
  levelPatches: ReplayRecording['levelPatches'];
  lastReplaySampleAt: number;
  worldClockSec: number;
  realms: Map<string, PlayerRealm>;
  realmBusy: Set<string>;
  continent: ContinentalState;
}

const rooms = new Map<string, RoomState>();
const socketMeta = new WeakMap<WebSocket, { roomId: string; playerId: string }>();

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function cloneJson<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function createInitialAgents(spawnX: number, spawnY: number): AgentDroneState[] {
  return AGENT_ROSTER.map((meta, i) => ({
    role: meta.role,
    name: meta.name,
    color: meta.color,
    x: spawnX + 60 + i * 52,
    y: spawnY - 90 - (i % 2) * 34,
    targetX: spawnX + 60 + i * 52,
    targetY: spawnY - 90 - (i % 2) * 34,
    status: 'idle',
    currentTask: 'Standing by for studio commands',
    beamTarget: null,
  }));
}

function computeTier(scale: number): DifficultyState['tier'] {
  if (scale < 0.85) return 'Supportive';
  if (scale < 1.12) return 'Balanced';
  if (scale < 1.4) return 'Challenging';
  if (scale < 1.7) return 'Intense';
  return 'Expert';
}

function createInitialDifficulty(): DifficultyState {
  return {
    scale: 1.0,
    tier: 'Balanced',
    deathsPerMin: 0,
    shardsPerMin: 0,
    progressRate: 0,
    stompsCount: 0,
    enemySpeedMult: 1.0,
    platformSpeedMult: 1.0,
    crumbleFuseMult: 1.0,
    scoreMult: 1.0,
    history: [{ t: Date.now(), scale: 1.0, deaths: 0, progress: 0 }],
    autoScale: true,
  };
}

function getOrCreateRoom(roomIdRaw: string): RoomState {
  const roomId = (roomIdRaw || 'studio-1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'studio-1';
  let room = rooms.get(roomId);
  if (room) return room;

  const level = createStarterLevel(1);
  const now = Date.now();
  room = {
    roomId,
    stage: 1,
    level,
    players: new Map(),
    sockets: new Map(),
    agents: createInitialAgents(level.spawnX, level.spawnY),
    chat: [
      {
        id: makeId('msg'),
        senderId: 'director',
        senderName: 'Creative Director',
        senderType: 'agent',
        agentRole: 'director',
        text: 'Welcome to Forgebound Studio. Ask the team to build platforms, traps, enemies, or puzzles right inside the live world—try "build bounce stairs over lava with two drones" or type /help.',
        timestamp: now,
        status: 'info',
      },
    ],
    orchestratorLog: [],
    orchestratorBusy: false,
    undoStack: [],
    teamScore: 0,
    teamDeaths: 0,
    teamStomps: 0,
    shardsCollected: 0,
    startedAt: now,
    lastProgressTime: now,
    maxFrontierX: level.spawnX,
    progressionMilestoneX: 900,
    lastProgressionAiAt: 0,
    stageCleared: false,
    difficulty: createInitialDifficulty(),
    lastError: null,
    recordingStartedAt: now,
    initialLevelSnapshot: cloneJson(level),
    frames: [],
    events: [],
    levelPatches: [],
    lastReplaySampleAt: 0,
    worldClockSec: 0,
    realms: new Map(),
    realmBusy: new Set(),
    continent: createInitialContinent(),
  };
  // Populate 3 autonomous AI communities so every room begins with a living trading continent
  for (const aiRealm of createAiCommunityRealms(roomId)) {
    room.realms.set(aiRealm.ownerId, aiRealm);
  }
  recalculateContinent(room.continent, Array.from(room.realms.values()));
  rooms.set(roomId, room);
  return room;
}

function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: RoomState, msg: ServerToClientMessage, excludePlayerId?: string): void {
  const encoded = JSON.stringify(msg);
  for (const [pid, ws] of room.sockets.entries()) {
    if (excludePlayerId && pid === excludePlayerId) continue;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

function pushChat(room: RoomState, message: ChatMessage): void {
  room.chat.push(message);
  if (room.chat.length > 90) room.chat.splice(0, room.chat.length - 90);
  broadcast(room, { type: 'chat:message', payload: { message } });
}

function recordEvent(room: RoomState, event: Omit<ReplayEvent, 't'>): void {
  room.events.push({ ...event, t: Date.now() - room.recordingStartedAt });
  if (room.events.length > 260) room.events.shift();
}

function resetReplayBuffer(room: RoomState): void {
  room.recordingStartedAt = Date.now();
  room.initialLevelSnapshot = cloneJson(room.level);
  room.frames = [];
  room.events = [];
  room.levelPatches = [];
  room.lastReplaySampleAt = 0;
}

function buildSnapshot(room: RoomState): RoomSnapshot {
  return {
    roomId: room.roomId,
    stage: room.stage,
    teamScore: room.teamScore,
    teamDeaths: room.teamDeaths,
    teamStomps: room.teamStomps,
    elapsedMs: Date.now() - room.startedAt,
    progressionMilestoneX: room.progressionMilestoneX,
    stageCleared: room.stageCleared,
    level: room.level,
    players: Array.from(room.players.values()),
    agents: room.agents,
    chat: room.chat,
    difficulty: room.difficulty,
    orchestratorLog: room.orchestratorLog,
    orchestratorBusy: room.orchestratorBusy,
    recording: {
      active: true,
      startedAt: room.recordingStartedAt,
      frameCount: room.frames.length,
      eventCount: room.events.length,
    },
    lastError: room.lastError,
  };
}

function applyDifficultyMultipliers(room: RoomState, scale: number): void {
  const clamped = Math.max(0.65, Math.min(2.0, Number(scale.toFixed(2))));
  room.difficulty.scale = clamped;
  room.difficulty.tier = computeTier(clamped);
  room.difficulty.enemySpeedMult = Number((0.72 + (clamped - 0.65) * 0.68).toFixed(2));
  room.difficulty.platformSpeedMult = Number((0.8 + (clamped - 0.65) * 0.55).toFixed(2));
  room.difficulty.crumbleFuseMult = Number(Math.max(0.55, 1.35 - (clamped - 0.65) * 0.5).toFixed(2));
  room.difficulty.scoreMult = Number((0.8 + (clamped - 0.65) * 0.9).toFixed(2));
}

function recalculateDifficulty(room: RoomState): void {
  const elapsedMin = Math.max(0.25, (Date.now() - room.startedAt) / 60000);
  const deathsPerMin = Number((room.teamDeaths / elapsedMin).toFixed(2));
  const shardsPerMin = Number((room.shardsCollected / elapsedMin).toFixed(2));
  const progressRate = Number(((room.maxFrontierX - room.level.spawnX) / (elapsedMin * 60)).toFixed(1));
  const playerBonus = Math.max(0, room.players.size - 1) * 0.08;

  room.difficulty.deathsPerMin = deathsPerMin;
  room.difficulty.shardsPerMin = shardsPerMin;
  room.difficulty.progressRate = progressRate;
  room.difficulty.stompsCount = room.teamStomps;

  if (room.difficulty.autoScale) {
    // Dynamic formula rewarding strong team flow and easing when deaths spike
    const speedFactor = Math.min(0.45, progressRate / 180);
    const shardFactor = Math.min(0.25, shardsPerMin / 14);
    const stompFactor = Math.min(0.25, room.teamStomps * 0.05);
    const deathRelief = Math.min(0.42, deathsPerMin * 0.14);
    const stageBaseline = 1.0 + (room.stage - 1) * 0.14;
    const target = stageBaseline + speedFactor + shardFactor + stompFactor + playerBonus - deathRelief;
    // Smooth EMA so transitions feel natural
    const next = room.difficulty.scale + (target - room.difficulty.scale) * 0.25;
    applyDifficultyMultipliers(room, next);
  }

  room.difficulty.history.push({
    t: Date.now(),
    scale: room.difficulty.scale,
    deaths: room.teamDeaths,
    progress: Math.round(room.maxFrontierX),
  });
  if (room.difficulty.history.length > 48) room.difficulty.history.shift();

  broadcast(room, { type: 'difficulty:update', payload: { difficulty: room.difficulty } });
}

function getLeadingAnchor(room: RoomState, fallbackPlayer?: PlayerState): { x: number; y: number } {
  if (fallbackPlayer) return { x: fallbackPlayer.x, y: fallbackPlayer.y };
  let lead: PlayerState | null = null;
  for (const p of room.players.values()) {
    if (!lead || p.x > lead.x) lead = p;
  }
  return lead ? { x: lead.x, y: lead.y } : { x: room.level.spawnX + 180, y: room.level.spawnY };
}

function setAgentState(
  room: RoomState,
  role: AgentRole,
  patch: Partial<AgentDroneState>
): void {
  const agent = room.agents.find((a) => a.role === role);
  if (!agent) return;
  Object.assign(agent, patch);
  broadcast(room, { type: 'agent:update', payload: { agent } });
}

function addEntityToRoom(
  room: RoomState,
  entityType: 'platform' | 'hazard' | 'enemy' | 'collectible' | 'checkpoint',
  entity: Record<string, unknown>,
  pushUndo = true,
  patchReplay = true
): void {
  const id = String(entity.id || makeId(entityType[0]));
  const enriched = { ...entity, id };

  if (entityType === 'platform') {
    if (room.level.platforms.some((p) => p.id === id)) return;
    room.level.platforms.push(enriched as unknown as PlatformEntity);
    if (patchReplay) room.levelPatches.push({ t: Date.now() - room.recordingStartedAt, op: 'add_platform', payload: enriched });
  } else if (entityType === 'hazard') {
    if (room.level.hazards.some((h) => h.id === id)) return;
    room.level.hazards.push(enriched as unknown as HazardEntity);
    if (patchReplay) room.levelPatches.push({ t: Date.now() - room.recordingStartedAt, op: 'add_hazard', payload: enriched });
  } else if (entityType === 'enemy') {
    if (room.level.enemies.some((e) => e.id === id)) return;
    const en = enriched as unknown as EnemyEntity;
    if (typeof en.originX !== 'number') en.originX = en.x;
    if (typeof en.originY !== 'number') en.originY = en.y;
    if (typeof en.alive !== 'boolean') en.alive = true;
    room.level.enemies.push(en);
    if (patchReplay) room.levelPatches.push({ t: Date.now() - room.recordingStartedAt, op: 'add_enemy', payload: en as unknown as Record<string, unknown> });
  } else if (entityType === 'collectible') {
    if (room.level.collectibles.some((c) => c.id === id)) return;
    room.level.collectibles.push(enriched as unknown as CollectibleEntity);
    if (patchReplay) room.levelPatches.push({ t: Date.now() - room.recordingStartedAt, op: 'add_collectible', payload: enriched });
  } else if (entityType === 'checkpoint') {
    if (room.level.checkpoints.some((c) => c.id === id)) return;
    room.level.checkpoints.push(enriched as unknown as CheckpointEntity);
    if (patchReplay) room.levelPatches.push({ t: Date.now() - room.recordingStartedAt, op: 'add_checkpoint', payload: enriched });
  }

  if (pushUndo) {
    room.undoStack.push({ kind: 'add', entityType, entity: enriched });
    if (room.undoStack.length > 60) room.undoStack.shift();
  }

  broadcast(room, { type: 'entity:added', payload: { entityType, entity: enriched } });
}

function deleteEntityFromRoom(room: RoomState, entityType: string, id: string, pushUndo = true): boolean {
  let removed: Record<string, unknown> | null = null;
  if (entityType === 'platform') {
    const idx = room.level.platforms.findIndex((p) => p.id === id);
    if (idx >= 0) removed = room.level.platforms.splice(idx, 1)[0] as unknown as Record<string, unknown>;
  } else if (entityType === 'hazard') {
    const idx = room.level.hazards.findIndex((h) => h.id === id);
    if (idx >= 0) removed = room.level.hazards.splice(idx, 1)[0] as unknown as Record<string, unknown>;
  } else if (entityType === 'enemy') {
    const idx = room.level.enemies.findIndex((e) => e.id === id);
    if (idx >= 0) removed = room.level.enemies.splice(idx, 1)[0] as unknown as Record<string, unknown>;
  } else if (entityType === 'collectible') {
    const idx = room.level.collectibles.findIndex((c) => c.id === id);
    if (idx >= 0) removed = room.level.collectibles.splice(idx, 1)[0] as unknown as Record<string, unknown>;
  } else if (entityType === 'checkpoint') {
    const idx = room.level.checkpoints.findIndex((c) => c.id === id);
    if (idx >= 0) removed = room.level.checkpoints.splice(idx, 1)[0] as unknown as Record<string, unknown>;
  }

  if (!removed) return false;
  if (pushUndo && ['platform', 'hazard', 'enemy', 'collectible', 'checkpoint'].includes(entityType)) {
    room.undoStack.push({
      kind: 'delete',
      entityType: entityType as UndoEntry['entityType'],
      entity: removed,
    });
  }
  room.levelPatches.push({ t: Date.now() - room.recordingStartedAt, op: 'delete_entity', payload: { entityType, id } });
  broadcast(room, { type: 'entity:deleted', payload: { entityType, id } });
  return true;
}

function updateEntityInRoom(room: RoomState, entityType: string, id: string, patch: Record<string, unknown>): void {
  let target: Record<string, unknown> | undefined;
  if (entityType === 'platform') target = room.level.platforms.find((p) => p.id === id) as unknown as Record<string, unknown>;
  else if (entityType === 'hazard') target = room.level.hazards.find((h) => h.id === id) as unknown as Record<string, unknown>;
  else if (entityType === 'enemy') target = room.level.enemies.find((e) => e.id === id) as unknown as Record<string, unknown>;
  else if (entityType === 'collectible') target = room.level.collectibles.find((c) => c.id === id) as unknown as Record<string, unknown>;
  else if (entityType === 'checkpoint') target = room.level.checkpoints.find((c) => c.id === id) as unknown as Record<string, unknown>;
  else if (entityType === 'goal') {
    room.level.goal = { ...room.level.goal, ...patch } as LevelData['goal'];
    broadcast(room, { type: 'entity:updated', payload: { entityType: 'goal', id: 'goal', patch } });
    return;
  }

  if (!target) return;
  Object.assign(target, patch);
  if (entityType === 'enemy' && (typeof patch.x === 'number' || typeof patch.y === 'number')) {
    if (typeof patch.x === 'number') target.originX = patch.x;
    if (typeof patch.y === 'number') target.originY = patch.y;
  }
  broadcast(room, { type: 'entity:updated', payload: { entityType, id, patch } });
}

async function handleStudioCommand(
  room: RoomState,
  text: string,
  sender: PlayerState,
  mode: 'command' | 'progression' = 'command'
): Promise<void> {
  const trimmed = text.trim();

  // Direct deterministic studio slash commands
  if (mode === 'command' && trimmed.startsWith('/')) {
    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts[1];

    if (cmd === '/help') {
      pushChat(room, {
        id: makeId('msg'),
        senderId: 'director',
        senderName: 'Creative Director',
        senderType: 'agent',
        agentRole: 'director',
        text: 'Slash commands: /scale <0.65-2.0>, /auto, /theme <sunset|alpine|foundry|blueprint>, /checkpoint, /clear-enemies, /reset, /next. Or write any natural language request to coordinate the AI studio agents!',
        timestamp: Date.now(),
        status: 'info',
      });
      return;
    }

    if (cmd === '/scale') {
      const val = Number(arg);
      if (Number.isFinite(val)) {
        room.difficulty.autoScale = false;
        applyDifficultyMultipliers(room, val);
        broadcast(room, { type: 'difficulty:update', payload: { difficulty: room.difficulty } });
        recordEvent(room, { type: 'difficulty', label: `Difficulty set to ${room.difficulty.scale}x` });
        pushChat(room, {
          id: makeId('msg'),
          senderId: 'qa',
          senderName: 'QA & Balance Lead',
          senderType: 'agent',
          agentRole: 'qa',
          text: `Difficulty locked to ${room.difficulty.scale.toFixed(2)}x (${room.difficulty.tier}). Enemy speed ${room.difficulty.enemySpeedMult}x, score bonus ${room.difficulty.scoreMult}x.`,
          timestamp: Date.now(),
          status: 'ok',
        });
      }
      return;
    }

    if (cmd === '/auto') {
      room.difficulty.autoScale = true;
      recalculateDifficulty(room);
      pushChat(room, {
        id: makeId('msg'),
        senderId: 'qa',
        senderName: 'QA & Balance Lead',
        senderType: 'agent',
        agentRole: 'qa',
        text: 'Dynamic Difficulty Scaler resumed automatic calibration based on team performance.',
        timestamp: Date.now(),
        status: 'ok',
      });
      return;
    }

    if (cmd === '/theme' && ['sunset', 'alpine', 'foundry', 'blueprint'].includes(arg || '')) {
      room.level.theme = arg as LevelData['theme'];
      broadcast(room, { type: 'level:replaced', payload: { level: room.level, stage: room.stage } });
      pushChat(room, {
        id: makeId('msg'),
        senderId: 'director',
        senderName: 'Creative Director',
        senderType: 'agent',
        agentRole: 'director',
        text: `Studio atmosphere switched to ${arg}.`,
        timestamp: Date.now(),
        status: 'ok',
      });
      return;
    }

    if (cmd === '/checkpoint') {
      const cp: CheckpointEntity = {
        id: makeId('cp'),
        x: Math.round(sender.x),
        y: Math.round(sender.y + sender.h),
        reached: true,
        label: 'Team Flag',
      };
      addEntityToRoom(room, 'checkpoint', cp as unknown as Record<string, unknown>);
      pushChat(room, {
        id: makeId('msg'),
        senderId: 'qa',
        senderName: 'QA & Balance Lead',
        senderType: 'agent',
        agentRole: 'qa',
        text: `Placed a new checkpoint flag at x=${cp.x}.`,
        timestamp: Date.now(),
        status: 'ok',
      });
      return;
    }

    if (cmd === '/clear-enemies') {
      const ids = room.level.enemies.map((e) => e.id);
      for (const id of ids) deleteEntityFromRoom(room, 'enemy', id, false);
      pushChat(room, {
        id: makeId('msg'),
        senderId: 'engineer',
        senderName: 'Gameplay Engineer',
        senderType: 'agent',
        agentRole: 'engineer',
        text: `Cleared ${ids.length} active enemy units from the stage.`,
        timestamp: Date.now(),
        status: 'ok',
      });
      return;
    }

    if (cmd === '/reset') {
      loadStage(room, room.stage);
      return;
    }

    if (cmd === '/next') {
      loadStage(room, room.stage + 1);
      return;
    }
  }

  // Otherwise run real Gemini multi-agent Studio Orchestrator
  if (room.orchestratorBusy) {
    pushChat(room, {
      id: makeId('msg'),
      senderId: 'director',
      senderName: 'Creative Director',
      senderType: 'agent',
      agentRole: 'director',
      text: 'The studio team is finishing the previous build request. Give us a moment!',
      timestamp: Date.now(),
      status: 'info',
    });
    return;
  }

  const startMs = Date.now();
  room.orchestratorBusy = true;
  room.lastError = null;
  broadcast(room, { type: 'orchestrator:status', payload: { busy: true, error: null } });

  const anchor = getLeadingAnchor(room, mode === 'command' ? sender : undefined);
  setAgentState(room, 'director', {
    status: 'thinking',
    currentTask: mode === 'progression' ? 'Planning dynamic sector encounter' : `Briefing: "${trimmed.slice(0, 42)}"`,
    targetX: anchor.x + 120,
    targetY: Math.max(140, anchor.y - 110),
    beamTarget: { x: anchor.x + 180, y: anchor.y },
  });
  setAgentState(room, 'architect', { status: 'thinking', currentTask: 'Drafting reachable layout' });
  setAgentState(room, 'engineer', { status: 'thinking', currentTask: 'Preparing mechanics & enemies' });
  setAgentState(room, 'qa', { status: 'thinking', currentTask: 'Standing by for reachability check' });

  try {
    const plan = await runStudioOrchestrator({
      prompt: trimmed,
      playerName: sender.name,
      anchorX: anchor.x,
      anchorY: anchor.y,
      level: room.level,
      difficulty: room.difficulty,
      mode,
    });

    const entities = materializePlanEntities(plan, mode === 'progression' ? 'prog' : 'ai');

    // Update theme if requested
    if (plan.theme && plan.theme !== room.level.theme) {
      room.level.theme = plan.theme;
      broadcast(room, { type: 'level:replaced', payload: { level: room.level, stage: room.stage } });
    }

    // 1. Director brief
    pushChat(room, {
      id: makeId('msg'),
      senderId: 'director',
      senderName: 'Creative Director',
      senderType: 'agent',
      agentRole: 'director',
      text: plan.directorBrief,
      timestamp: Date.now(),
      status: 'ok',
      pipelineStep: 'Brief',
    });

    // 2. Architect deploys platforms
    setAgentState(room, 'architect', { status: 'building', currentTask: `Constructing ${entities.platforms.length} platform(s)` });
    for (const p of entities.platforms) {
      addEntityToRoom(room, 'platform', p as unknown as Record<string, unknown>);
      setAgentState(room, 'architect', {
        targetX: p.x + p.w * 0.5,
        targetY: Math.max(120, p.y - 80),
        beamTarget: { x: p.x + p.w * 0.5, y: p.y + p.h * 0.5 },
      });
      broadcast(room, {
        type: 'fx:burst',
        payload: { x: p.x + p.w * 0.5, y: p.y + p.h * 0.5, color: '#F59E0B', count: 12 },
      });
    }
    pushChat(room, {
      id: makeId('msg'),
      senderId: 'architect',
      senderName: 'Level Architect',
      senderType: 'agent',
      agentRole: 'architect',
      text: plan.architectNote,
      timestamp: Date.now(),
      status: 'ok',
      pipelineStep: 'Layout',
    });

    // 3. Engineer deploys hazards, enemies, collectibles
    setAgentState(room, 'engineer', {
      status: 'building',
      currentTask: `Deploying ${entities.hazards.length} hazard(s), ${entities.enemies.length} enemy(s), ${entities.collectibles.length} shard(s)`,
    });
    for (const hz of entities.hazards) {
      addEntityToRoom(room, 'hazard', hz as unknown as Record<string, unknown>);
      setAgentState(room, 'engineer', {
        targetX: hz.x + hz.w * 0.5,
        targetY: Math.max(120, hz.y - 90),
        beamTarget: { x: hz.x + hz.w * 0.5, y: hz.y + hz.h * 0.5 },
      });
      broadcast(room, {
        type: 'fx:burst',
        payload: { x: hz.x + hz.w * 0.5, y: hz.y + hz.h * 0.5, color: hz.kind === 'wind' ? '#3B82F6' : '#EF4444', count: 10 },
      });
    }
    for (const en of entities.enemies) {
      addEntityToRoom(room, 'enemy', en as unknown as Record<string, unknown>);
      broadcast(room, {
        type: 'fx:burst',
        payload: { x: en.x, y: en.y, color: '#EF4444', count: 14 },
      });
    }
    for (const col of entities.collectibles) {
      addEntityToRoom(room, 'collectible', col as unknown as Record<string, unknown>);
      broadcast(room, {
        type: 'fx:burst',
        payload: { x: col.x, y: col.y, color: '#FBBF24', count: 8 },
      });
    }
    pushChat(room, {
      id: makeId('msg'),
      senderId: 'engineer',
      senderName: 'Gameplay Engineer',
      senderType: 'agent',
      agentRole: 'engineer',
      text: plan.engineerNote,
      timestamp: Date.now(),
      status: 'ok',
      pipelineStep: 'Systems',
    });

    // 4. QA places checkpoints & verifies balance
    setAgentState(room, 'qa', { status: 'testing', currentTask: 'Running reachability & balance check' });
    for (const cp of entities.checkpoints) {
      addEntityToRoom(room, 'checkpoint', cp as unknown as Record<string, unknown>);
      setAgentState(room, 'qa', { targetX: cp.x, targetY: Math.max(130, cp.y - 90), beamTarget: { x: cp.x, y: cp.y } });
    }
    if (plan.suggestedDifficultyDelta && room.difficulty.autoScale) {
      applyDifficultyMultipliers(room, room.difficulty.scale + plan.suggestedDifficultyDelta);
      broadcast(room, { type: 'difficulty:update', payload: { difficulty: room.difficulty } });
    }
    pushChat(room, {
      id: makeId('msg'),
      senderId: 'qa',
      senderName: 'QA & Balance Lead',
      senderType: 'agent',
      agentRole: 'qa',
      text: plan.qaNote,
      timestamp: Date.now(),
      status: 'ok',
      pipelineStep: 'Balance',
    });

    const totalAdded =
      entities.platforms.length +
      entities.hazards.length +
      entities.enemies.length +
      entities.collectibles.length +
      entities.checkpoints.length;

    const actionRecord: OrchestratorAction = {
      id: makeId('act'),
      timestamp: Date.now(),
      role: mode === 'progression' ? 'director' : 'architect',
      title: mode === 'progression' ? `Dynamic Sector x=${Math.round(anchor.x)}` : trimmed.slice(0, 44),
      detail: `${entities.platforms.length} plat · ${entities.hazards.length} haz · ${entities.enemies.length} enemy · ${entities.collectibles.length} shard`,
      command: trimmed,
      entitiesAdded: totalAdded,
      durationMs: Date.now() - startMs,
    };
    room.orchestratorLog.unshift(actionRecord);
    if (room.orchestratorLog.length > 30) room.orchestratorLog.pop();
    broadcast(room, { type: 'orchestrator:action', payload: { action: actionRecord } });

    recordEvent(room, {
      type: 'agent',
      label: `${mode === 'progression' ? 'Progression' : 'AI Build'}: +${totalAdded} items`,
      x: anchor.x + 180,
      y: anchor.y,
      color: '#10B981',
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Studio Orchestrator request failed.';
    room.lastError = errMsg;
    pushChat(room, {
      id: makeId('msg'),
      senderId: 'system',
      senderName: 'Studio Orchestrator',
      senderType: 'system',
      text: errMsg,
      timestamp: Date.now(),
      status: 'error',
    });
    broadcast(room, { type: 'error', payload: { message: errMsg } });
  } finally {
    room.orchestratorBusy = false;
    broadcast(room, { type: 'orchestrator:status', payload: { busy: false, error: room.lastError } });
    for (const agent of room.agents) {
      setAgentState(room, agent.role, { status: 'idle', currentTask: 'Standing by', beamTarget: null });
    }
  }
}

function loadStage(room: RoomState, stageNum: number, customLevel?: LevelData): void {
  room.stage = stageNum;
  room.level = customLevel ? cloneJson(customLevel) : createStarterLevel(stageNum);
  room.stageCleared = false;
  room.undoStack = [];
  room.shardsCollected = 0;
  room.maxFrontierX = room.level.spawnX;
  room.progressionMilestoneX = 950;
  room.startedAt = Date.now();
  resetReplayBuffer(room);

  for (const p of room.players.values()) {
    p.x = room.level.spawnX;
    p.y = room.level.spawnY;
    p.vx = 0;
    p.vy = 0;
    p.alive = true;
    p.checkpointId = null;
    p.anim = 'idle';
  }

  for (let i = 0; i < room.agents.length; i++) {
    const a = room.agents[i];
    a.targetX = room.level.spawnX + 60 + i * 50;
    a.targetY = room.level.spawnY - 90 - (i % 2) * 30;
    a.beamTarget = null;
    a.status = 'idle';
  }

  broadcast(room, { type: 'level:replaced', payload: { level: room.level, stage: room.stage } });
  pushChat(room, {
    id: makeId('msg'),
    senderId: 'director',
    senderName: 'Creative Director',
    senderType: 'agent',
    agentRole: 'director',
    text: `Loaded Stage ${room.stage}: ${room.level.name}. Work together or prompt the AI agents to reshape the course!`,
    timestamp: Date.now(),
    status: 'info',
  });
}

function checkProgressionMilestone(room: RoomState, player: PlayerState): void {
  if (player.x > room.maxFrontierX) {
    room.maxFrontierX = player.x;
    room.lastProgressTime = Date.now();
  }
  if (
    player.x >= room.progressionMilestoneX &&
    player.x < room.level.goal.x - 520 &&
    !room.orchestratorBusy &&
    Date.now() - room.lastProgressionAiAt > 18000
  ) {
    const nextX = room.progressionMilestoneX + 950;
    room.progressionMilestoneX = nextX;
    room.lastProgressionAiAt = Date.now();
    // Spawn a quick deterministic bonus drone or collectible cluster immediately so progression always feels alive
    const bonusShard: CollectibleEntity = {
      id: makeId('prog-shard'),
      x: Math.round(player.x + 260),
      y: Math.max(180, Math.round(player.y - 80)),
      collected: false,
      value: Math.round(150 * room.difficulty.scoreMult),
      createdBy: 'Creative Director',
    };
    addEntityToRoom(room, 'collectible', bonusShard as unknown as Record<string, unknown>, false);
    const flyer: EnemyEntity = {
      id: makeId('prog-fly'),
      kind: 'flyer',
      x: Math.round(player.x + 420),
      y: Math.max(180, Math.min(460, Math.round(player.y - 110))),
      w: 38,
      h: 30,
      originX: Math.round(player.x + 420),
      originY: Math.max(180, Math.min(460, Math.round(player.y - 110))),
      patrolRange: 130,
      speed: Math.round((85 + room.stage * 10) * room.difficulty.enemySpeedMult),
      dir: -1,
      alive: true,
      createdBy: 'Gameplay Engineer',
      createdAt: Date.now(),
    };
    addEntityToRoom(room, 'enemy', flyer as unknown as Record<string, unknown>, false);
    broadcast(room, {
      type: 'stage:progression',
      payload: { milestoneX: player.x, nextMilestoneX: room.progressionMilestoneX, difficulty: room.difficulty.scale },
    });
    pushChat(room, {
      id: makeId('msg'),
      senderId: 'director',
      senderName: 'Creative Director',
      senderType: 'agent',
      agentRole: 'director',
      text: `Progression gate reached at x=${Math.round(player.x)}! Deployed fresh aerial encounter & bonus shard scaled to ${room.difficulty.scale.toFixed(2)}x (${room.difficulty.tier}).`,
      timestamp: Date.now(),
      status: 'info',
    });

    // Trigger live Gemini orchestration if key is configured so new architectural features also appear dynamically
    if (process.env.GEMINI_API_KEY) {
      void handleStudioCommand(
        room,
        `Create a compact dynamic platformer bonus challenge (1-2 platforms, 1 optional hazard or enemy, 2-3 shards) ahead at x=${Math.round(player.x + 280)}`,
        player,
        'progression'
      );
    }
  }
}

function tickRoom(room: RoomState, dt: number): void {
  if (room.players.size === 0) return;

  room.worldClockSec += dt;
  const speedMult = room.difficulty.enemySpeedMult;

  // Update enemies authoritatively
  for (const en of room.level.enemies) {
    if (!en.alive) {
      en.respawnTimer = (en.respawnTimer ?? 8) - dt;
      if (en.respawnTimer <= 0) {
        en.alive = true;
        en.x = en.originX;
        en.y = en.originY;
      }
      continue;
    }
    const moveSpeed = en.speed * speedMult;
    en.x += en.dir * moveSpeed * dt;
    if (Math.abs(en.x - en.originX) >= en.patrolRange) {
      en.x = en.originX + Math.sign(en.x - en.originX) * en.patrolRange;
      en.dir *= -1;
    }
    if (en.kind === 'flyer') {
      en.y = en.originY + Math.sin(room.worldClockSec * 2.6 + en.originX * 0.01) * 32;
    }
  }

  // Smoothly steer AI agent drones toward their target or leading player
  const lead = getLeadingAnchor(room);
  for (let i = 0; i < room.agents.length; i++) {
    const a = room.agents[i];
    if (a.status === 'idle') {
      a.targetX = lead.x - 40 + i * 52 + Math.sin(room.worldClockSec * 0.9 + i * 1.4) * 26;
      a.targetY = Math.max(120, lead.y - 115 - (i % 2) * 34 + Math.cos(room.worldClockSec * 1.4 + i) * 16);
    }
    const lerp = Math.min(1, dt * (a.status === 'building' ? 5.5 : 2.3));
    a.x += (a.targetX - a.x) * lerp;
    a.y += (a.targetY - a.y) * lerp;
  }

  // Broadcast world tick (compact payload)
  broadcast(room, {
    type: 'world:tick',
    payload: {
      worldClockSec: room.worldClockSec,
      enemies: room.level.enemies.map((e) => ({ id: e.id, x: e.x, y: e.y, dir: e.dir, alive: e.alive })),
      agents: room.agents,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        facing: p.facing,
        grounded: p.grounded,
        anim: p.anim,
        alive: p.alive,
        cursorX: p.cursorX,
        cursorY: p.cursorY,
        mode: p.mode,
      })),
    },
  });

  // Sample replay frame at ~10Hz
  const now = Date.now();
  if (now - room.lastReplaySampleAt >= 100) {
    room.lastReplaySampleAt = now;
    const frame: ReplayFrame = {
      t: now - room.recordingStartedAt,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        x: Math.round(p.x),
        y: Math.round(p.y),
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        facing: p.facing,
        anim: p.anim,
        alive: p.alive,
      })),
      enemies: room.level.enemies.map((e) => ({
        id: e.id,
        x: Math.round(e.x),
        y: Math.round(e.y),
        alive: e.alive,
        kind: e.kind,
      })),
      collectedIds: room.level.collectibles.filter((c) => c.collected).map((c) => c.id),
      difficulty: room.difficulty.scale,
      score: room.teamScore,
    };
    room.frames.push(frame);
    // Ring buffer max 1800 frames (~3 minutes at 10Hz)
    if (room.frames.length > 1800) {
      room.frames.shift();
    }
  }
}

function pushRealmLog(room: RoomState, realm: PlayerRealm, entry: Omit<RealmLogEntry, 'id' | 't'>): void {
  const full: RealmLogEntry = { id: makeId('rlog'), t: Date.now(), ...entry };
  realm.log.push(full);
  if (realm.log.length > 60) realm.log.splice(0, realm.log.length - 60);
  broadcast(room, {
    type: 'realm:log' as unknown as ServerToClientMessage['type'],
    payload: { ownerId: realm.ownerId, entry: full },
  });
}

function isPlacementValid(realm: PlayerRealm, kind: BuildingKind, x: number, z: number): boolean {
  const def = BUILDING_CATALOG[kind];
  const dist = Math.hypot(x, z);
  if (dist > realm.islandRadius * 0.72) return false;
  const minH = kind === 'dock' ? -0.35 : 0.75;
  if (getRealmGroundHeight(x, z, realm.seed, realm.islandRadius) < minH) return false;
  for (const b of realm.buildings) {
    const other = BUILDING_CATALOG[b.kind];
    if (Math.hypot(x - b.x, z - b.z) < def.radius + other.radius - 0.5) return false;
  }
  return true;
}

function broadcastContinent(room: RoomState): void {
  recalculateContinent(room.continent, Array.from(room.realms.values()));
  broadcast(room, {
    type: 'realm:continent' as unknown as ServerToClientMessage['type'],
    payload: { continent: room.continent },
  });
}

function handleRealmMessage(
  room: RoomState,
  player: PlayerState,
  type: string,
  payload: Record<string, unknown>
): void {
  let realm = room.realms.get(player.id);
  if (!realm) {
    realm = createUniquePlayerRealm(player.id, player.name, player.color, room.roomId, 0);
    room.realms.set(player.id, realm);
  }

  const broadcastRealm = () => {
    computeRealmMetrics(realm!, room.continent);
    broadcast(room, {
      type: 'realm:update' as unknown as ServerToClientMessage['type'],
      payload: { realm },
    });
    broadcastContinent(room);
  };

  switch (type) {
    case 'realm:build': {
      const kind = String(payload.kind || '') as BuildingKind;
      const x = Number(payload.x);
      const z = Number(payload.z);
      const rotation = typeof payload.rotation === 'number' ? payload.rotation : 0;
      const def = BUILDING_CATALOG[kind];
      if (!def || kind === 'keep' || !Number.isFinite(x) || !Number.isFinite(z)) return;
      if (!canAfford(realm.economy.resources, def.cost)) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Not enough resources to build ${def.name}.`, status: 'error' });
        return;
      }
      if (!isPlacementValid(realm, kind, x, z)) {
        pushRealmLog(room, realm, { sender: 'Defense & QA Lead', role: 'qa', text: `Invalid plot for ${def.name}: choose clear dry ground${kind === 'dock' ? ' or shoreline' : ''}.`, status: 'error' });
        return;
      }
      spendResources(realm.economy.resources, def.cost);
      const building: RealmBuilding = {
        id: makeId('rb'),
        kind,
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        rotation,
        level: 1,
        builtBy: player.name,
        builtAt: Date.now(),
      };
      realm.buildings.push(building);
      // Immediately welcome arriving tenants when a new residential habitat is built
      const moveInCounts: Partial<Record<BuildingKind, number>> = {
        condo: 50,
        farm: 45,
        quarters: 18,
        house: 8,
      };
      const newcomers = moveInCounts[kind] ?? 0;
      computeRealmMetrics(realm, room.continent);
      if (newcomers > 0) {
        realm.economy.population = Math.min(realm.economy.popCap, realm.economy.population + newcomers);
      }
      broadcastRealm();
      broadcast(room, {
        type: 'realm:fx' as unknown as ServerToClientMessage['type'],
        payload: { ownerId: realm.ownerId, x: building.x, z: building.z, color: def.accentColor },
      });
      pushRealmLog(room, realm, {
        sender: player.name,
        text: newcomers > 0
          ? `Constructed ${def.name} — ${newcomers} arriving tenants moving in!`
          : `Constructed ${def.name}.`,
        status: 'ok',
      });
      break;
    }

    case 'realm:upgrade': {
      const bid = String(payload.buildingId || '');
      const b = realm.buildings.find((item) => item.id === bid);
      if (!b || b.level >= 3) return;
      const cost = getUpgradeCost(b.kind, b.level);
      if (!canAfford(realm.economy.resources, cost)) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Insufficient resources to upgrade ${BUILDING_CATALOG[b.kind].name}.`, status: 'error' });
        return;
      }
      spendResources(realm.economy.resources, cost);
      b.level += 1;
      broadcastRealm();
      broadcast(room, {
        type: 'realm:fx' as unknown as ServerToClientMessage['type'],
        payload: { ownerId: realm.ownerId, x: b.x, z: b.z, color: '#FBBF24' },
      });
      pushRealmLog(room, realm, { sender: 'Royal Architect', role: 'architect', text: `Upgraded ${BUILDING_CATALOG[b.kind].name} to Level ${b.level}!`, status: 'ok' });
      break;
    }

    case 'realm:demolish': {
      const bid = String(payload.buildingId || '');
      const idx = realm.buildings.findIndex((item) => item.id === bid);
      if (idx < 0) return;
      const b = realm.buildings[idx];
      if (b.kind === 'keep') return;
      realm.buildings.splice(idx, 1);
      const cost = BUILDING_CATALOG[b.kind].cost;
      for (const k of ALL_RESOURCE_KEYS) {
        realm.economy.resources[k] = Math.min(
          realm.economy.storageCap[k],
          realm.economy.resources[k] + Math.round((cost[k] ?? 0) * 0.5)
        );
      }
      broadcastRealm();
      pushRealmLog(room, realm, { sender: player.name, text: `Demolished ${BUILDING_CATALOG[b.kind].name} (50% refunded).`, status: 'info' });
      break;
    }

    case 'realm:policy': {
      if (typeof payload.taxRate === 'number') {
        realm.economy.taxRate = Math.max(0, Math.min(30, Math.round(payload.taxRate)));
      }
      if (payload.rations === 'rationed' || payload.rations === 'standard' || payload.rations === 'feast') {
        realm.economy.rations = payload.rations;
      }
      if (
        payload.foodPriority === 'workers_first' ||
        payload.foodPriority === 'balanced' ||
        payload.foodPriority === 'growth_first' ||
        payload.foodPriority === 'stockpile'
      ) {
        realm.economy.foodPriority = payload.foodPriority;
      }
      broadcastRealm();
      break;
    }

    case 'realm:workers': {
      const w = payload.weights as Record<string, unknown> | undefined;
      if (!w) return;
      const clamp = (v: unknown, fb: number) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : fb;
      realm.economy.workerWeights = {
        farming: clamp(w.farming, realm.economy.workerWeights.farming),
        timber: clamp(w.timber, realm.economy.workerWeights.timber),
        mining: clamp(w.mining, realm.economy.workerWeights.mining),
        crafting: clamp(w.crafting, realm.economy.workerWeights.crafting),
        trade: clamp(w.trade, realm.economy.workerWeights.trade),
      };
      broadcastRealm();
      break;
    }

    case 'realm:trade': {
      const targetOwnerId = String(payload.targetOwnerId || '');
      const resource = String(payload.resource || 'gold') as ResourceKey;
      const amount = Math.max(5, Math.min(500, Math.round(Number(payload.amount) || 25)));
      if (!ALL_RESOURCE_KEYS.includes(resource)) return;

      if (targetOwnerId === 'market') {
        const rate = realm.economy.marketIndex;
        if (resource === 'gold') return;
        const unitVal: Record<ResourceKey, number> = {
          gold: 1,
          food: 0.72,
          wood: 0.88,
          stone: 1.08,
          ore: 1.55,
          tools: 4.3,
        };
        const mode = String(payload.mode || 'sell');
        const chartBonus = room.continent.unlockedTechs.includes('compass_charts') ? 1.2 : 1.0;
        if (mode === 'sell') {
          if (realm.economy.resources[resource] < amount) return;
          const payout = Math.round(amount * unitVal[resource] * rate * chartBonus);
          realm.economy.resources[resource] -= amount;
          realm.economy.resources.gold = Math.min(realm.economy.storageCap.gold, realm.economy.resources.gold + payout);
          room.continent.totalTrades += 1;
          room.continent.tradeHistory.unshift({
            id: makeId('tr'),
            t: Date.now(),
            from: realm.realmName,
            to: 'Guild Market',
            summary: `Sold ${amount} ${resource} → ${payout}g`,
          });
          if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();
          broadcastRealm();
          pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Sold ${amount} ${resource} at market (${rate.toFixed(2)}x) for ${payout} gold.`, status: 'ok' });
        } else {
          const costGold = Math.round(amount * unitVal[resource] * 1.15 * rate / chartBonus);
          if (realm.economy.resources.gold < costGold) return;
          realm.economy.resources.gold -= costGold;
          realm.economy.resources[resource] = Math.min(
            realm.economy.storageCap[resource],
            realm.economy.resources[resource] + amount
          );
          room.continent.totalTrades += 1;
          broadcastRealm();
          pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Bought ${amount} ${resource} for ${costGold} gold.`, status: 'ok' });
        }
        return;
      }

      const target = room.realms.get(targetOwnerId);
      if (!target || target.ownerId === realm.ownerId) return;
      if (realm.economy.resources[resource] < amount) return;
      realm.economy.resources[resource] -= amount;
      target.economy.resources[resource] = Math.min(
        target.economy.storageCap[resource],
        target.economy.resources[resource] + amount
      );
      target.economy.morale = Math.min(100, target.economy.morale + 3);
      target.trustScore = Math.min(100, (target.trustScore ?? 55) + 4);
      room.continent.totalTrades += 1;
      room.continent.tradeHistory.unshift({
        id: makeId('tr'),
        t: Date.now(),
        from: realm.realmName,
        to: target.realmName,
        summary: `Caravan gift: ${amount} ${resource}`,
      });
      if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();
      computeRealmMetrics(target, room.continent);
      broadcastRealm();
      broadcast(room, {
        type: 'realm:update' as unknown as ServerToClientMessage['type'],
        payload: { realm: target },
      });
      pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Sent a caravan with ${amount} ${resource} to ${target.realmName}. (+4 trust)`, status: 'ok' });
      pushRealmLog(room, target, { sender: 'Creative Director', role: 'director', text: `Received ${amount} ${resource} caravan from ${realm.realmName}!`, status: 'ok' });
      break;
    }

    case 'realm:barter': {
      const targetOwnerId = String(payload.targetOwnerId || '');
      const giveResource = String(payload.giveResource || 'wood') as ResourceKey;
      const wantResource = String(payload.wantResource || 'ore') as ResourceKey;
      const giveAmount = Math.max(4, Math.min(300, Math.round(Number(payload.giveAmount) || 20)));
      if (!ALL_RESOURCE_KEYS.includes(giveResource) || !ALL_RESOURCE_KEYS.includes(wantResource)) return;
      if (giveResource === wantResource) return;

      const target = room.realms.get(targetOwnerId);
      if (!target || target.ownerId === realm.ownerId) return;
      if (realm.economy.resources[giveResource] < giveAmount) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Need ${giveAmount} ${giveResource} to dispatch that barter caravan.`, status: 'error' });
        return;
      }

      const quote = computeBarterQuote(giveResource, giveAmount, wantResource, target, room.continent);
      if (target.economy.resources[wantResource] < quote.receiveAmount) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `${target.realmName} only has ${Math.floor(target.economy.resources[wantResource])} ${wantResource} stocked right now.`, status: 'error' });
        return;
      }

      realm.economy.resources[giveResource] -= giveAmount;
      realm.economy.resources[wantResource] = Math.min(
        realm.economy.storageCap[wantResource],
        realm.economy.resources[wantResource] + quote.receiveAmount
      );
      target.economy.resources[wantResource] -= quote.receiveAmount;
      target.economy.resources[giveResource] = Math.min(
        target.economy.storageCap[giveResource],
        target.economy.resources[giveResource] + giveAmount
      );
      target.trustScore = Math.min(100, (target.trustScore ?? 55) + 5);
      realm.trustScore = Math.min(100, (realm.trustScore ?? 60) + 2);

      room.continent.totalTrades += 1;
      room.continent.tradeHistory.unshift({
        id: makeId('barter'),
        t: Date.now(),
        from: realm.realmName,
        to: target.realmName,
        summary: `${giveAmount} ${giveResource} ⇄ ${quote.receiveAmount} ${wantResource}`,
      });
      if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();

      computeRealmMetrics(target, room.continent);
      broadcastRealm();
      broadcast(room, {
        type: 'realm:update' as unknown as ServerToClientMessage['type'],
        payload: { realm: target },
      });
      pushRealmLog(room, realm, {
        sender: 'Treasury Steward',
        role: 'engineer',
        text: `Bartered ${giveAmount} ${giveResource} with ${target.realmName} for ${quote.receiveAmount} ${wantResource}!`,
        status: 'ok',
      });
      pushRealmLog(room, target, {
        sender: 'Creative Director',
        role: 'director',
        text: `Completed barter with ${realm.realmName}: +${giveAmount} ${giveResource} / -${quote.receiveAmount} ${wantResource}.`,
        status: 'ok',
      });
      break;
    }

    case 'realm:unlock_tech': {
      const techId = String(payload.techId || '');
      const tech = CONTINENTAL_TECHS.find((t) => t.id === techId);
      if (!tech) return;
      if (room.continent.unlockedTechs.includes(techId)) return;
      if (room.continent.totalTrades < tech.minTrades) {
        pushRealmLog(room, realm, { sender: 'Creative Director', role: 'director', text: `Need ${tech.minTrades} continental trades to unlock ${tech.name}.`, status: 'error' });
        return;
      }
      if (!canAfford(realm.economy.resources, tech.cost)) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Insufficient treasury or tools to unlock ${tech.name}.`, status: 'error' });
        return;
      }
      spendResources(realm.economy.resources, tech.cost);
      room.continent.unlockedTechs.push(techId);
      for (const r of room.realms.values()) {
        computeRealmMetrics(r, room.continent);
      }
      broadcastContinent(room);
      broadcast(room, {
        type: 'realm:all_updated' as unknown as ServerToClientMessage['type'],
        payload: { realms: Array.from(room.realms.values()) },
      });
      pushRealmLog(room, realm, {
        sender: 'Creative Director',
        role: 'director',
        text: `Unlocked continental tool "${tech.name}" (${tech.effectLabel}) for every realm!`,
        status: 'ok',
      });
      break;
    }

    case 'realm:regenerate': {
      const salt = Math.floor(Math.random() * 100000);
      const next = createUniquePlayerRealm(player.id, player.name, player.color, room.roomId, salt);
      room.realms.set(player.id, next);
      realm = next;
      broadcastRealm();
      break;
    }

    case 'realm:chat': {
      const text = String(payload.text || '').trim().slice(0, 320);
      if (!text) return;
      pushRealmLog(room, realm, { sender: player.name, text, status: 'info' });
      if (room.realmBusy.has(realm.ownerId)) {
        pushRealmLog(room, realm, { sender: 'Creative Director', role: 'director', text: 'Your royal council is still executing the previous decree.', status: 'info' });
        return;
      }
      room.realmBusy.add(realm.ownerId);
      broadcast(room, {
        type: 'realm:busy' as unknown as ServerToClientMessage['type'],
        payload: { ownerId: realm.ownerId, busy: true },
      });

      const activeRealm = realm;
      void (async () => {
        try {
          const plan = await runRealmOrchestrator(activeRealm, text, room.continent);
          if (plan.newRealmName) activeRealm.realmName = plan.newRealmName;
          if (plan.biome) activeRealm.biome = plan.biome as RealmBiome;
          if (typeof plan.taxRate === 'number') activeRealm.economy.taxRate = plan.taxRate;
          if (plan.rations) activeRealm.economy.rations = plan.rations as RationPolicy;

          pushRealmLog(room, activeRealm, { sender: 'Creative Director', role: 'director', text: plan.directorDecree, status: 'ok' });

          let builtCount = 0;
          for (const bp of plan.buildingsToConstruct) {
            const def = BUILDING_CATALOG[bp.kind];
            if (!def || !canAfford(activeRealm.economy.resources, def.cost)) continue;
            let px = bp.x;
            let pz = bp.z;
            if (!isPlacementValid(activeRealm, bp.kind, px, pz)) {
              let found = false;
              for (let step = 1; step <= 24; step++) {
                const ang = step * 0.85;
                const rad = 12 + step * 1.35;
                const tx = Math.cos(ang) * rad;
                const tz = Math.sin(ang) * rad;
                if (isPlacementValid(activeRealm, bp.kind, tx, tz)) {
                  px = tx;
                  pz = tz;
                  found = true;
                  break;
                }
              }
              if (!found) continue;
            }
            spendResources(activeRealm.economy.resources, def.cost);
            const nb: RealmBuilding = {
              id: makeId('rb'),
              kind: bp.kind,
              x: Number(px.toFixed(2)),
              z: Number(pz.toFixed(2)),
              rotation: bp.rotation ?? Math.atan2(-px, -pz),
              level: 1,
              builtBy: 'Royal Architect',
              builtAt: Date.now(),
            };
            activeRealm.buildings.push(nb);
            builtCount += 1;
            broadcast(room, {
              type: 'realm:fx' as unknown as ServerToClientMessage['type'],
              payload: { ownerId: activeRealm.ownerId, x: nb.x, z: nb.z, color: def.accentColor },
            });
          }

          if (plan.upgradeKeep) {
            const keep = activeRealm.buildings.find((b) => b.kind === 'keep');
            if (keep && keep.level < 3) {
              const upCost = getUpgradeCost('keep', keep.level);
              if (canAfford(activeRealm.economy.resources, upCost)) {
                spendResources(activeRealm.economy.resources, upCost);
                keep.level += 1;
                broadcast(room, {
                  type: 'realm:fx' as unknown as ServerToClientMessage['type'],
                  payload: { ownerId: activeRealm.ownerId, x: keep.x, z: keep.z, color: '#FBBF24' },
                });
              }
            }
          }

          computeRealmMetrics(activeRealm, room.continent);
          broadcast(room, {
            type: 'realm:update' as unknown as ServerToClientMessage['type'],
            payload: { realm: activeRealm },
          });
          broadcastContinent(room);

          pushRealmLog(room, activeRealm, {
            sender: 'Royal Architect',
            role: 'architect',
            text: `${plan.architectNote}${builtCount > 0 ? ` (${builtCount} constructed)` : ''}`,
            status: 'ok',
          });
          pushRealmLog(room, activeRealm, { sender: 'Logistics Steward', role: 'engineer', text: plan.stewardNote, status: 'ok' });
          pushRealmLog(room, activeRealm, { sender: 'Defense & QA Lead', role: 'qa', text: plan.qaNote, status: 'ok' });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Royal Orchestrator failed.';
          pushRealmLog(room, activeRealm, { sender: 'Royal Orchestrator', text: message, status: 'error' });
        } finally {
          room.realmBusy.delete(activeRealm.ownerId);
          broadcast(room, {
            type: 'realm:busy' as unknown as ServerToClientMessage['type'],
            payload: { ownerId: activeRealm.ownerId, busy: false },
          });
        }
      })();
      break;
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // REST endpoints for blueprints, replays, rooms
  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      roomId: r.roomId,
      stage: r.stage,
      playerCount: r.players.size,
      difficulty: r.difficulty.scale,
      tier: r.difficulty.tier,
      levelName: r.level.name,
    }));
    res.json({ rooms: list });
  });

  app.get('/api/blueprints', (_req, res) => {
    res.json({ blueprints: listBlueprints() });
  });

  app.post('/api/blueprints', (req, res) => {
    const body = req.body as Partial<StudioBlueprint>;
    if (!body?.name || !body?.level) {
      res.status(400).json({ error: 'Missing blueprint name or level data.' });
      return;
    }
    const saved = saveBlueprint({
      id: body.id || makeId('bp'),
      name: String(body.name).slice(0, 60),
      author: String(body.author || 'Studio Builder').slice(0, 32),
      createdAt: Date.now(),
      level: body.level,
    });
    res.json({ blueprint: saved });
  });

  app.delete('/api/blueprints/:id', (req, res) => {
    const ok = deleteBlueprint(req.params.id);
    res.json({ ok });
  });

  app.get('/api/replays', (_req, res) => {
    res.json({ replays: listReplaySummaries() });
  });

  app.get('/api/replays/:id', (req, res) => {
    const replay = getReplay(req.params.id);
    if (!replay) {
      res.status(404).json({ error: 'Replay not found.' });
      return;
    }
    res.json({ replay });
  });

  app.post('/api/replays', (req, res) => {
    const body = req.body as Partial<ReplayRecording>;
    if (!body?.name || !body?.frames || !body?.initialLevel) {
      res.status(400).json({ error: 'Invalid replay payload.' });
      return;
    }
    const summary = saveReplay({
      id: body.id || makeId('rep'),
      name: String(body.name).slice(0, 64),
      roomId: String(body.roomId || 'imported'),
      stage: Number(body.stage || 1),
      createdAt: body.createdAt || Date.now(),
      durationMs: Number(body.durationMs || 0),
      frameCount: body.frames.length,
      eventCount: body.events?.length || 0,
      peakDifficulty: Number(body.peakDifficulty || 1),
      finalScore: Number(body.finalScore || 0),
      players: body.players || [],
      initialLevel: body.initialLevel,
      frames: body.frames,
      events: body.events || [],
      levelPatches: body.levelPatches || [],
    });
    res.json({ replay: summary });
  });

  app.delete('/api/replays/:id', (req, res) => {
    const ok = deleteReplay(req.params.id);
    res.json({ ok });
  });

  // In-memory live replay snapshot for the active room
  app.get('/api/rooms/:roomId/replay-live', (req, res) => {
    const room = rooms.get(req.params.roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const peakDifficulty = room.frames.reduce((m, f) => Math.max(m, f.difficulty), room.difficulty.scale);
    const replay: ReplayRecording = {
      id: `live-${room.roomId}-${Date.now()}`,
      name: `${room.level.name} (Live Capture)`,
      roomId: room.roomId,
      stage: room.stage,
      createdAt: Date.now(),
      durationMs: room.frames.length > 0 ? room.frames[room.frames.length - 1].t : 0,
      frameCount: room.frames.length,
      eventCount: room.events.length,
      peakDifficulty: Number(peakDifficulty.toFixed(2)),
      finalScore: room.teamScore,
      players: Array.from(room.players.values()).map((p) => p.name),
      initialLevel: room.initialLevelSnapshot,
      frames: room.frames,
      events: room.events,
      levelPatches: room.levelPatches,
    };
    res.json({ replay });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientToServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:join') {
        const roomId = String(msg.payload?.roomId || 'studio-1');
        const room = getOrCreateRoom(roomId);
        const playerId = String(msg.payload?.playerId || makeId('p'));
        const name = String(msg.payload?.name || 'Builder').replace(/[<>]/g, '').slice(0, 20) || 'Builder';
        const color =
          typeof msg.payload?.color === 'string'
            ? msg.payload.color
            : PRESET_COLORS[room.players.size % PRESET_COLORS.length];

        // Detach any prior socket for this playerId
        const prevSocket = room.sockets.get(playerId);
        if (prevSocket && prevSocket !== ws) {
          prevSocket.close();
        }

        const existing = room.players.get(playerId);
        const player: PlayerState = existing
          ? { ...existing, name, color, lastSeen: Date.now() }
          : {
              id: playerId,
              name,
              color,
              x: room.level.spawnX + (room.players.size % 4) * 32,
              y: room.level.spawnY,
              vx: 0,
              vy: 0,
              w: WORLD_CONSTANTS.PLAYER_W,
              h: WORLD_CONSTANTS.PLAYER_H,
              facing: 1,
              grounded: false,
              anim: 'idle',
              jumpsUsed: 0,
              alive: true,
              score: 0,
              deaths: 0,
              stomps: 0,
              shardsCollected: 0,
              checkpointId: null,
              cursorX: null,
              cursorY: null,
              mode: 'play',
              lastSeen: Date.now(),
            };

        room.players.set(playerId, player);
        room.sockets.set(playerId, ws);
        socketMeta.set(ws, { roomId: room.roomId, playerId });

        // Ensure every joining player gets their own unique 3D castle realm
        let realm = room.realms.get(playerId);
        if (!realm) {
          realm = createUniquePlayerRealm(playerId, player.name, player.color, room.roomId, 0);
          room.realms.set(playerId, realm);
        } else {
          realm.ownerName = player.name;
          realm.bannerColor = player.color;
        }

        sendJson(ws, { type: 'room:init', payload: { snapshot: buildSnapshot(room), playerId } });
        recalculateContinent(room.continent, Array.from(room.realms.values()));
        sendJson(ws, {
          type: 'realm:init' as unknown as ServerToClientMessage['type'],
          payload: {
            realms: Array.from(room.realms.values()),
            ownerId: playerId,
            continent: room.continent,
          },
        });
        broadcast(room, { type: 'player:joined', payload: { player } }, playerId);
        broadcast(
          room,
          { type: 'realm:update' as unknown as ServerToClientMessage['type'], payload: { realm } },
          playerId
        );
        broadcastContinent(room);
        pushChat(room, {
          id: makeId('msg'),
          senderId: 'system',
          senderName: 'Studio',
          senderType: 'system',
          text: `${player.name} joined room ${room.roomId} with realm "${realm.realmName}" (${realm.biome}).`,
          timestamp: Date.now(),
          status: 'info',
        });
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const player = room.players.get(meta.playerId);
      if (!player) return;
      player.lastSeen = Date.now();

      switch (msg.type) {
        case 'player:state': {
          const pl = msg.payload;
          if (typeof pl.x === 'number') player.x = pl.x;
          if (typeof pl.y === 'number') player.y = pl.y;
          if (typeof pl.vx === 'number') player.vx = pl.vx;
          if (typeof pl.vy === 'number') player.vy = pl.vy;
          if (pl.facing === 1 || pl.facing === -1) player.facing = pl.facing;
          if (typeof pl.grounded === 'boolean') player.grounded = pl.grounded;
          if (typeof pl.anim === 'string') player.anim = pl.anim as PlayerState['anim'];
          if (typeof pl.alive === 'boolean') player.alive = pl.alive;
          if (pl.cursorX === null || typeof pl.cursorX === 'number') player.cursorX = pl.cursorX as number | null;
          if (pl.cursorY === null || typeof pl.cursorY === 'number') player.cursorY = pl.cursorY as number | null;
          if (pl.mode === 'play' || pl.mode === 'build') player.mode = pl.mode;
          checkProgressionMilestone(room, player);
          break;
        }

        case 'player:death': {
          player.deaths += 1;
          room.teamDeaths += 1;
          recordEvent(room, { type: 'death', label: `${player.name} fell`, x: player.x, y: player.y, color: '#EF4444' });
          broadcast(room, {
            type: 'player:updated',
            payload: { playerId: player.id, patch: { deaths: player.deaths }, teamDeaths: room.teamDeaths },
          });
          broadcast(room, { type: 'fx:burst', payload: { x: player.x + player.w * 0.5, y: player.y + player.h * 0.5, color: '#EF4444', count: 16 } });
          recalculateDifficulty(room);
          break;
        }

        case 'player:stomp': {
          const enemyId = String(msg.payload.enemyId || '');
          const enemy = room.level.enemies.find((e) => e.id === enemyId);
          if (!enemy || !enemy.alive) return;
          enemy.alive = false;
          enemy.respawnTimer = 10;
          const bonus = Math.round(200 * room.difficulty.scoreMult);
          player.stomps += 1;
          player.score += bonus;
          room.teamStomps += 1;
          room.teamScore += bonus;
          recordEvent(room, { type: 'stomp', label: `${player.name} stomped ${enemy.kind}`, x: enemy.x, y: enemy.y, color: '#F59E0B' });
          broadcast(room, {
            type: 'enemy:killed',
            payload: { enemyId, playerId: player.id, bonus, teamScore: room.teamScore, teamStomps: room.teamStomps },
          });
          broadcast(room, { type: 'fx:burst', payload: { x: enemy.x, y: enemy.y, color: '#F59E0B', count: 18 } });
          break;
        }

        case 'collectible:pickup': {
          const colId = String(msg.payload.collectibleId || '');
          const col = room.level.collectibles.find((c) => c.id === colId);
          if (!col || col.collected) return;
          col.collected = true;
          const bonus = Math.round(col.value * room.difficulty.scoreMult);
          player.shardsCollected += 1;
          player.score += bonus;
          room.shardsCollected += 1;
          room.teamScore += bonus;
          recordEvent(room, { type: 'shard', label: `${player.name} +${bonus}`, x: col.x, y: col.y, color: '#FBBF24' });
          broadcast(room, {
            type: 'collectible:picked',
            payload: { collectibleId: colId, playerId: player.id, bonus, teamScore: room.teamScore },
          });
          broadcast(room, { type: 'fx:burst', payload: { x: col.x, y: col.y, color: '#FBBF24', count: 10 } });
          break;
        }

        case 'checkpoint:touch': {
          const cpId = String(msg.payload.checkpointId || '');
          const cp = room.level.checkpoints.find((c) => c.id === cpId);
          if (!cp) return;
          player.checkpointId = cp.id;
          if (!cp.reached) {
            cp.reached = true;
            recordEvent(room, { type: 'checkpoint', label: `${cp.label || 'Checkpoint'} reached`, x: cp.x, y: cp.y, color: '#10B981' });
            broadcast(room, { type: 'checkpoint:reached', payload: { checkpointId: cp.id, playerId: player.id } });
            broadcast(room, { type: 'fx:burst', payload: { x: cp.x, y: cp.y - 30, color: '#10B981', count: 18 } });
          }
          break;
        }

        case 'goal:touch': {
          if (room.stageCleared) return;
          room.stageCleared = true;
          const clearBonus = Math.round(1000 * room.difficulty.scoreMult);
          room.teamScore += clearBonus;
          recordEvent(room, {
            type: 'stage_clear',
            label: `Stage ${room.stage} cleared! (+${clearBonus})`,
            x: room.level.goal.x,
            y: room.level.goal.y,
            color: '#10B981',
          });
          broadcast(room, {
            type: 'stage:cleared',
            payload: { stage: room.stage, clearBonus, teamScore: room.teamScore, by: player.name },
          });
          broadcast(room, {
            type: 'fx:burst',
            payload: { x: room.level.goal.x + 32, y: room.level.goal.y + 44, color: '#10B981', count: 32 },
          });
          break;
        }

        case 'chat:send': {
          const text = String(msg.payload.text || '').trim().slice(0, 320);
          if (!text) return;
          pushChat(room, {
            id: makeId('msg'),
            senderId: player.id,
            senderName: player.name,
            senderType: 'player',
            text,
            timestamp: Date.now(),
          });
          // Trigger AI Studio Orchestrator on chat commands
          void handleStudioCommand(room, text, player, 'command');
          break;
        }

        case 'editor:add': {
          const entityType = msg.payload.entityType as UndoEntry['entityType'];
          const entity = msg.payload.entity as Record<string, unknown>;
          if (!['platform', 'hazard', 'enemy', 'collectible', 'checkpoint'].includes(entityType) || !entity) return;
          addEntityToRoom(room, entityType, { ...entity, createdBy: player.name, createdAt: Date.now() });
          recordEvent(room, {
            type: 'build',
            label: `${player.name} placed ${entityType}`,
            x: Number(entity.x) || 0,
            y: Number(entity.y) || 0,
            color: player.color,
          });
          break;
        }

        case 'editor:update': {
          const entityType = String(msg.payload.entityType || '');
          const id = String(msg.payload.id || '');
          const patch = msg.payload.patch as Record<string, unknown>;
          if (!entityType || !id || !patch) return;
          updateEntityInRoom(room, entityType, id, patch);
          break;
        }

        case 'editor:delete': {
          const entityType = String(msg.payload.entityType || '');
          const id = String(msg.payload.id || '');
          deleteEntityFromRoom(room, entityType, id);
          break;
        }

        case 'editor:undo': {
          const last = room.undoStack.pop();
          if (!last) return;
          if (last.kind === 'add') {
            deleteEntityFromRoom(room, last.entityType, String(last.entity.id), false);
          } else if (last.kind === 'delete') {
            addEntityToRoom(room, last.entityType, last.entity, false);
          }
          break;
        }

        case 'editor:load_level': {
          const lvl = msg.payload.level as LevelData;
          if (!lvl || !Array.isArray(lvl.platforms)) return;
          loadStage(room, room.stage, lvl);
          break;
        }

        case 'editor:reset_stage': {
          loadStage(room, room.stage);
          break;
        }

        case 'stage:next': {
          loadStage(room, room.stage + 1);
          break;
        }

        case 'difficulty:toggle_auto': {
          room.difficulty.autoScale = Boolean(msg.payload.autoScale);
          if (room.difficulty.autoScale) recalculateDifficulty(room);
          else broadcast(room, { type: 'difficulty:update', payload: { difficulty: room.difficulty } });
          break;
        }

        case 'difficulty:set_manual': {
          const scale = Number(msg.payload.scale);
          if (!Number.isFinite(scale)) return;
          room.difficulty.autoScale = false;
          applyDifficultyMultipliers(room, scale);
          broadcast(room, { type: 'difficulty:update', payload: { difficulty: room.difficulty } });
          recordEvent(room, { type: 'difficulty', label: `Difficulty set to ${room.difficulty.scale}x` });
          break;
        }

        case 'replay:save': {
          const name = String(msg.payload.name || `${room.level.name} Run`).slice(0, 64);
          const peakDifficulty = room.frames.reduce((m, f) => Math.max(m, f.difficulty), room.difficulty.scale);
          const summary = saveReplay({
            id: makeId('rep'),
            name,
            roomId: room.roomId,
            stage: room.stage,
            createdAt: Date.now(),
            durationMs: room.frames.length > 0 ? room.frames[room.frames.length - 1].t : 0,
            frameCount: room.frames.length,
            eventCount: room.events.length,
            peakDifficulty: Number(peakDifficulty.toFixed(2)),
            finalScore: room.teamScore,
            players: Array.from(room.players.values()).map((p) => p.name),
            initialLevel: room.initialLevelSnapshot,
            frames: room.frames,
            events: room.events,
            levelPatches: room.levelPatches,
          });
          broadcast(room, { type: 'replay:saved', payload: { replay: summary } });
          pushChat(room, {
            id: makeId('msg'),
            senderId: 'system',
            senderName: 'Replay Vault',
            senderType: 'system',
            text: `Saved replay "${summary.name}" (${summary.frameCount} frames, ${summary.eventCount} markers).`,
            timestamp: Date.now(),
            status: 'ok',
          });
          break;
        }

        default: {
          const rawType = String((msg as unknown as { type: string }).type);
          if (!rawType.startsWith('realm:')) break;
          handleRealmMessage(room, player, rawType, msg.payload || {});
          break;
        }
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      if (room.sockets.get(meta.playerId) === ws) {
        room.sockets.delete(meta.playerId);
        const leaving = room.players.get(meta.playerId);
        room.players.delete(meta.playerId);
        if (leaving) {
          broadcast(room, { type: 'player:left', payload: { playerId: meta.playerId, name: leaving.name } });
          pushChat(room, {
            id: makeId('msg'),
            senderId: 'system',
            senderName: 'Studio',
            senderType: 'system',
            text: `${leaving.name} left the studio.`,
            timestamp: Date.now(),
            status: 'info',
          });
        }
      }
    });
  });

  // Authoritative 20Hz simulation loop
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.08, (now - lastTick) / 1000);
    lastTick = now;
    for (const room of rooms.values()) {
      tickRoom(room, dt);
    }
  }, 50);

  // Recalibrate dynamic difficulty scaler every 2.5 seconds
  setInterval(() => {
    for (const room of rooms.values()) {
      if (room.players.size > 0) {
        recalculateDifficulty(room);
      }
    }
  }, 2500);

  // Authoritative Castle Economy & Continental Growth tick every 2.0 seconds
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.players.size === 0) continue;
      for (const realm of room.realms.values()) {
        // Gentle dynamic market demand wave per realm
        const wave = Math.sin(now * 0.00018 + realm.seed * 0.01) * 0.22;
        realm.economy.marketIndex = Number((1.0 + wave + Math.min(0.18, realm.buildings.length * 0.015)).toFixed(2));
        computeRealmMetrics(realm, room.continent);

        const r = realm.economy.resources;
        const cap = realm.economy.storageCap;
        for (const k of ALL_RESOURCE_KEYS) {
          r[k] = Math.max(0, Math.min(cap[k], Math.round(r[k] + realm.economy.rates[k])));
        }

        // Population grows with food distribution priority & living quarters capacity
        const housingWellFed = (realm.economy.foodFlow?.housingFedRatio ?? 1) >= 0.75;
        const growthBoost = realm.economy.foodPriority === 'growth_first' && r.food > 35 ? 2 : 1;
        if (realm.economy.rates.food >= 0 && housingWellFed && realm.economy.population < realm.economy.popCap && r.food > 18) {
          realm.economy.population = Math.min(realm.economy.popCap, realm.economy.population + growthBoost);
        } else if (r.food <= 0 && realm.economy.population > 6) {
          realm.economy.population -= 1;
        }

        // Autonomous AI communities expand gradually alongside human players
        if (realm.isAi) {
          tickAiCommunity(realm, now);
        }

        realm.lastTickAt = now;
        realm.economy.history.push({
          t: now,
          gold: r.gold,
          prosperity: realm.economy.prosperity,
          morale: realm.economy.morale,
        });
        if (realm.economy.history.length > 36) realm.economy.history.shift();
      }
      recalculateContinent(room.continent, Array.from(room.realms.values()));
      broadcast(room, {
        type: 'realm:all_updated' as unknown as ServerToClientMessage['type'],
        payload: {
          realms: Array.from(room.realms.values()),
          continent: room.continent,
        },
      });
    }
  }, 2000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still emits an unconditional transport.connect() to port 24678
    // in middlewareMode even when hmr/ws are false, which throws
    // "WebSocket closed without opened." behind reverse proxies.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Forgebound Studio server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Forgebound Studio server:', err);
  process.exit(1);
});
