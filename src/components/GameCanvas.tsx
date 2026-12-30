import React, { useEffect, useRef } from 'react';
import { getPlatformPos, rectsOverlap, THEME_PALETTES } from '../lib/physics.ts';
import { studioAudio } from '../lib/audio.ts';
import { WORLD_CONSTANTS } from '../shared/types.ts';
import type {
  AgentDroneState,
  DifficultyState,
  EditorTool,
  EnemyEntity,
  HazardEntity,
  LevelData,
  PlatformEntity,
  PlayerState,
  ReplayRecording,
} from '../shared/types.ts';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface GameCanvasHandle {
  spawnBurst: (x: number, y: number, color: string, count?: number) => void;
  focusPlayer: () => void;
}

interface GameCanvasProps {
  level: LevelData;
  localPlayerId: string;
  localPlayerName: string;
  localPlayerColor: string;
  remotePlayers: PlayerState[];
  agents: AgentDroneState[];
  difficulty: DifficultyState;
  mode: 'play' | 'build' | 'replay';
  editorTool: EditorTool;
  snapToGrid: boolean;
  showGrid: boolean;
  worldClockRef: React.MutableRefObject<number>;
  fxQueueRef: React.MutableRefObject<Array<{ x: number; y: number; color: string; count: number }>>;
  // Replay props
  replay: ReplayRecording | null;
  replayTimeMs: number;
  // Network callbacks
  onLocalState: (state: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    grounded: boolean;
    anim: PlayerState['anim'];
    alive: boolean;
    cursorX: number | null;
    cursorY: number | null;
    mode: 'play' | 'build';
  }) => void;
  onDeath: () => void;
  onStomp: (enemyId: string) => void;
  onCollect: (collectibleId: string) => void;
  onCheckpoint: (checkpointId: string) => void;
  onGoal: () => void;
  onEditorAdd: (entityType: 'platform' | 'hazard' | 'enemy' | 'collectible' | 'checkpoint', entity: Record<string, unknown>) => void;
  onEditorUpdate: (entityType: string, id: string, patch: Record<string, unknown>) => void;
  onEditorDelete: (entityType: string, id: string) => void;
  onGoalMove?: (x: number, y: number) => void;
}

interface LocalPhysics {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  jumpsUsed: number;
  coyoteMs: number;
  jumpBufferMs: number;
  alive: boolean;
  respawnTimer: number;
  anim: PlayerState['anim'];
  squashX: number;
  squashY: number;
  checkpointX: number;
  checkpointY: number;
  invulnTimer: number;
}

function snap(val: number, grid: number, enabled: boolean): number {
  return enabled ? Math.round(val / grid) * grid : Math.round(val);
}

function reconstructReplayLevel(replay: ReplayRecording, timeMs: number): LevelData {
  const base: LevelData = JSON.parse(JSON.stringify(replay.initialLevel));
  for (const patch of replay.levelPatches) {
    if (patch.t > timeMs) break;
    if (patch.op === 'add_platform') {
      const p = patch.payload as unknown as PlatformEntity;
      if (!base.platforms.some((x) => x.id === p.id)) base.platforms.push(p);
    } else if (patch.op === 'add_hazard') {
      const h = patch.payload as unknown as HazardEntity;
      if (!base.hazards.some((x) => x.id === h.id)) base.hazards.push(h);
    } else if (patch.op === 'add_enemy') {
      const e = patch.payload as unknown as EnemyEntity;
      if (!base.enemies.some((x) => x.id === e.id)) base.enemies.push(e);
    } else if (patch.op === 'add_collectible') {
      const c = patch.payload as unknown as LevelData['collectibles'][number];
      if (!base.collectibles.some((x) => x.id === c.id)) base.collectibles.push(c);
    } else if (patch.op === 'add_checkpoint') {
      const cp = patch.payload as unknown as LevelData['checkpoints'][number];
      if (!base.checkpoints.some((x) => x.id === cp.id)) base.checkpoints.push(cp);
    } else if (patch.op === 'delete_entity') {
      const { entityType, id } = patch.payload as { entityType: string; id: string };
      if (entityType === 'platform') base.platforms = base.platforms.filter((x) => x.id !== id);
      else if (entityType === 'hazard') base.hazards = base.hazards.filter((x) => x.id !== id);
      else if (entityType === 'enemy') base.enemies = base.enemies.filter((x) => x.id !== id);
      else if (entityType === 'collectible') base.collectibles = base.collectibles.filter((x) => x.id !== id);
      else if (entityType === 'checkpoint') base.checkpoints = base.checkpoints.filter((x) => x.id !== id);
    }
  }
  return base;
}

export const GameCanvas: React.FC<GameCanvasProps> = (props) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const localRef = useRef<LocalPhysics>({
    x: props.level.spawnX,
    y: props.level.spawnY,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    jumpsUsed: 0,
    coyoteMs: 0,
    jumpBufferMs: 0,
    alive: true,
    respawnTimer: 0,
    anim: 'idle',
    squashX: 1,
    squashY: 1,
    checkpointX: props.level.spawnX,
    checkpointY: props.level.spawnY,
    invulnTimer: 0,
  });

  const keysRef = useRef<Set<string>>(new Set());
  const cameraRef = useRef({ x: 0, y: 0 });
  const particlesRef = useRef<Particle[]>([]);
  const crumbleMapRef = useRef<Map<string, { state: 'idle' | 'shaking' | 'broken'; timer: number }>>(new Map());
  const bounceAnimRef = useRef<Map<string, number>>(new Map());
  const lastLevelIdRef = useRef(props.level.id);
  const lastSentAtRef = useRef(0);
  const remoteLerpRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const agentLerpRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const collectedLocalRef = useRef<Set<string>>(new Set());
  const stompedLocalRef = useRef<Map<string, number>>(new Map());
  const goalTriggeredRef = useRef(false);

  // Editor pointer state
  const pointerWorldRef = useRef<{ x: number; y: number } | null>(null);
  const dragCreateRef = useRef<{ startX: number; startY: number; curX: number; curY: number } | null>(null);
  const dragSelectRef = useRef<{
    entityType: string;
    id: string;
    offsetX: number;
    offsetY: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const panDragRef = useRef<{ startClientX: number; startClientY: number; camX: number; camY: number } | null>(null);

  // Reset local physics when switching levels/stages
  useEffect(() => {
    if (lastLevelIdRef.current !== props.level.id) {
      lastLevelIdRef.current = props.level.id;
      const lp = localRef.current;
      lp.x = props.level.spawnX;
      lp.y = props.level.spawnY;
      lp.vx = 0;
      lp.vy = 0;
      lp.grounded = false;
      lp.alive = true;
      lp.checkpointX = props.level.spawnX;
      lp.checkpointY = props.level.spawnY;
      collectedLocalRef.current.clear();
      crumbleMapRef.current.clear();
      goalTriggeredRef.current = false;
    }
  }, [props.level.id, props.level.spawnX, props.level.spawnY]);

  useEffect(() => {
    const isTypingInInput = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e.target)) return;
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (!keysRef.current.has(code)) {
        if ((code === 'Space' || code === 'KeyW' || code === 'ArrowUp') && propsRef.current.mode === 'play') {
          localRef.current.jumpBufferMs = WORLD_CONSTANTS.JUMP_BUFFER_MS;
        }
      }
      keysRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      // Variable jump height cut
      if ((e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') && propsRef.current.mode === 'play') {
        if (localRef.current.vy < -210) {
          localRef.current.vy *= 0.56;
        }
      }
    };

    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Main 60fps simulation & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const spawnParticles = (x: number, y: number, color: string, count = 10) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 190;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.35,
          size: 2.5 + Math.random() * 4,
          color,
        });
      }
      if (particlesRef.current.length > 260) {
        particlesRef.current.splice(0, particlesRef.current.length - 260);
      }
    };

    const stepPhysics = (dt: number, level: LevelData, diff: DifficultyState, clockSec: number) => {
      const lp = localRef.current;
      const keys = keysRef.current;
      const pw = WORLD_CONSTANTS.PLAYER_W;
      const ph = WORLD_CONSTANTS.PLAYER_H;

      // Update crumbling platform states
      for (const p of level.platforms) {
        if (p.kind !== 'crumble') continue;
        const st = crumbleMapRef.current.get(p.id);
        if (!st || st.state === 'idle') continue;
        st.timer -= dt;
        if (st.state === 'shaking' && st.timer <= 0) {
          st.state = 'broken';
          st.timer = 3.2;
          spawnParticles(p.x + p.w * 0.5, p.y + p.h * 0.5, '#C08457', 10);
        } else if (st.state === 'broken' && st.timer <= 0) {
          st.state = 'idle';
          st.timer = 0;
        }
      }

      // Decay bounce animations
      for (const [bid, t] of bounceAnimRef.current.entries()) {
        if (t - dt <= 0) bounceAnimRef.current.delete(bid);
        else bounceAnimRef.current.set(bid, t - dt);
      }

      // Decay stomp guard
      for (const [eid, t] of stompedLocalRef.current.entries()) {
        if (t - dt <= 0) stompedLocalRef.current.delete(eid);
        else stompedLocalRef.current.set(eid, t - dt);
      }

      if (!lp.alive) {
        lp.respawnTimer -= dt;
        if (lp.respawnTimer <= 0) {
          lp.alive = true;
          lp.x = lp.checkpointX;
          lp.y = lp.checkpointY - 4;
          lp.vx = 0;
          lp.vy = 0;
          lp.jumpsUsed = 0;
          lp.invulnTimer = 0.8;
          spawnParticles(lp.x + pw * 0.5, lp.y + ph * 0.5, propsRef.current.localPlayerColor, 14);
        }
        return;
      }

      if (lp.invulnTimer > 0) lp.invulnTimer -= dt;

      const moveLeft = keys.has('KeyA') || keys.has('ArrowLeft');
      const moveRight = keys.has('KeyD') || keys.has('ArrowRight');
      const moveDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

      if (moveDir !== 0) {
        lp.facing = moveDir as 1 | -1;
        const accel = lp.grounded ? WORLD_CONSTANTS.RUN_ACCEL : WORLD_CONSTANTS.AIR_ACCEL;
        lp.vx += moveDir * accel * dt;
        lp.vx = Math.max(-WORLD_CONSTANTS.RUN_SPEED, Math.min(WORLD_CONSTANTS.RUN_SPEED, lp.vx));
      } else {
        const fric = lp.grounded ? WORLD_CONSTANTS.FRICTION : WORLD_CONSTANTS.FRICTION * 0.35;
        if (Math.abs(lp.vx) <= fric * dt) lp.vx = 0;
        else lp.vx -= Math.sign(lp.vx) * fric * dt;
      }

      // Coyote & buffer timers
      if (lp.grounded) lp.coyoteMs = WORLD_CONSTANTS.COYOTE_MS;
      else lp.coyoteMs = Math.max(0, lp.coyoteMs - dt * 1000);
      lp.jumpBufferMs = Math.max(0, lp.jumpBufferMs - dt * 1000);

      // Jump execution
      if (lp.jumpBufferMs > 0) {
        if (lp.coyoteMs > 0) {
          lp.vy = WORLD_CONSTANTS.JUMP_SPEED;
          lp.grounded = false;
          lp.coyoteMs = 0;
          lp.jumpBufferMs = 0;
          lp.jumpsUsed = 1;
          lp.squashX = 0.8;
          lp.squashY = 1.24;
          studioAudio.jump(false);
          spawnParticles(lp.x + pw * 0.5, lp.y + ph, '#E2E8F0', 6);
        } else if (lp.jumpsUsed < 2) {
          lp.vy = WORLD_CONSTANTS.DOUBLE_JUMP_SPEED;
          lp.jumpBufferMs = 0;
          lp.jumpsUsed = 2;
          lp.squashX = 0.82;
          lp.squashY = 1.2;
          studioAudio.jump(true);
          spawnParticles(lp.x + pw * 0.5, lp.y + ph, '#FCD34D', 8);
        }
      }

      // Wind updrafts
      for (const hz of level.hazards) {
        if (hz.kind !== 'wind') continue;
        if (rectsOverlap({ x: lp.x, y: lp.y, w: pw, h: ph }, hz)) {
          lp.vy -= (hz.force ?? 960) * dt * 2.1;
          if (lp.vy < -420) lp.vy = -420;
          lp.jumpsUsed = 0;
        }
      }

      // Gravity
      lp.vy += WORLD_CONSTANTS.GRAVITY * dt;
      if (lp.vy > WORLD_CONSTANTS.MAX_FALL) lp.vy = WORLD_CONSTANTS.MAX_FALL;

      const wasGrounded = lp.grounded;
      lp.grounded = false;

      // Active solid/moving/bounce/bridge platforms
      const resolvedPlatforms = level.platforms
        .filter((p) => {
          if (p.kind === 'crumble') {
            const st = crumbleMapRef.current.get(p.id);
            if (st && st.state === 'broken') return false;
          }
          return true;
        })
        .map((p) => ({ p, pos: getPlatformPos(p, clockSec, diff.platformSpeedMult) }));

      // Horizontal step
      lp.x += lp.vx * dt;
      if (lp.x < 8) {
        lp.x = 8;
        lp.vx = 0;
      }
      if (lp.x + pw > level.worldWidth - 8) {
        lp.x = level.worldWidth - 8 - pw;
        lp.vx = 0;
      }

      for (const { p, pos } of resolvedPlatforms) {
        if (p.kind === 'bridge') continue; // One-way pass-through bridge
        if (rectsOverlap({ x: lp.x, y: lp.y, w: pw, h: ph }, { x: pos.x, y: pos.y, w: p.w, h: p.h })) {
          if (lp.vx > 0) {
            lp.x = pos.x - pw;
            lp.vx = 0;
          } else if (lp.vx < 0) {
            lp.x = pos.x + p.w;
            lp.vx = 0;
          }
        }
      }

      // Vertical step
      const prevBottom = lp.y + ph;
      lp.y += lp.vy * dt;

      for (const { p, pos } of resolvedPlatforms) {
        const platRect = { x: pos.x, y: pos.y, w: p.w, h: p.h };
        if (!rectsOverlap({ x: lp.x, y: lp.y, w: pw, h: ph }, platRect)) continue;

        if (p.kind === 'bridge') {
          if (lp.vy >= 0 && prevBottom <= pos.y + 12) {
            lp.y = pos.y - ph;
            lp.vy = 0;
            lp.grounded = true;
            lp.jumpsUsed = 0;
          }
          continue;
        }

        if (lp.vy >= 0 && prevBottom <= pos.y + Math.max(18, lp.vy * dt + 8)) {
          lp.y = pos.y - ph;
          if (p.kind === 'bounce') {
            lp.vy = WORLD_CONSTANTS.BOUNCE_SPEED;
            lp.grounded = false;
            lp.jumpsUsed = 0;
            lp.squashX = 0.72;
            lp.squashY = 1.32;
            bounceAnimRef.current.set(p.id, 0.25);
            studioAudio.bounce();
            spawnParticles(lp.x + pw * 0.5, pos.y, '#10B981', 12);
          } else {
            if (!wasGrounded && lp.vy > 240) {
              lp.squashX = 1.24;
              lp.squashY = 0.78;
              spawnParticles(lp.x + pw * 0.5, pos.y, '#CBD5E1', 5);
            }
            lp.vy = 0;
            lp.grounded = true;
            lp.jumpsUsed = 0;
            // Ride moving platform
            if (p.kind === 'moving') {
              lp.x += pos.dx;
              lp.y += pos.dy;
            }
            // Trigger crumbling platform shake
            if (p.kind === 'crumble') {
              const cur = crumbleMapRef.current.get(p.id);
              if (!cur || cur.state === 'idle') {
                crumbleMapRef.current.set(p.id, {
                  state: 'shaking',
                  timer: 0.65 * diff.crumbleFuseMult,
                });
              }
            }
          }
        } else if (lp.vy < 0) {
          lp.y = pos.y + p.h;
          lp.vy = 0;
        }
      }

      // Squash & stretch settle
      lp.squashX += (1 - lp.squashX) * Math.min(1, dt * 14);
      lp.squashY += (1 - lp.squashY) * Math.min(1, dt * 14);

      // Update animation label
      if (!lp.grounded) lp.anim = lp.vy < 0 ? 'jump' : 'fall';
      else if (Math.abs(lp.vx) > 20) lp.anim = 'run';
      else lp.anim = 'idle';

      const triggerDeath = () => {
        if (!lp.alive || lp.invulnTimer > 0) return;
        lp.alive = false;
        lp.anim = 'dead';
        lp.respawnTimer = 0.85;
        studioAudio.death();
        spawnParticles(lp.x + pw * 0.5, lp.y + ph * 0.5, '#EF4444', 20);
        propsRef.current.onDeath();
      };

      // Pit fall
      if (lp.y > level.worldHeight + 90) {
        triggerDeath();
      }

      // Hazards
      for (const hz of level.hazards) {
        if (hz.kind === 'wind') continue;
        // Forgiving inner hitbox for spikes
        const pad = hz.kind === 'spike' ? 5 : 2;
        if (
          rectsOverlap(
            { x: lp.x + 2, y: lp.y + 2, w: pw - 4, h: ph - 4 },
            { x: hz.x + pad, y: hz.y + pad, w: Math.max(4, hz.w - pad * 2), h: Math.max(4, hz.h - pad) }
          )
        ) {
          triggerDeath();
          break;
        }
      }

      // Enemies (stomp or damage)
      for (const en of level.enemies) {
        if (!en.alive || stompedLocalRef.current.has(en.id)) continue;
        const eRect = { x: en.x - en.w * 0.5, y: en.y - en.h * 0.5, w: en.w, h: en.h };
        if (rectsOverlap({ x: lp.x, y: lp.y, w: pw, h: ph }, eRect)) {
          const isStomp = lp.vy > 0 && prevBottom <= eRect.y + en.h * 0.58;
          if (isStomp) {
            stompedLocalRef.current.set(en.id, 1.0);
            lp.vy = -480;
            lp.jumpsUsed = 0;
            lp.squashX = 1.2;
            lp.squashY = 0.82;
            studioAudio.stomp();
            spawnParticles(en.x, en.y, '#F59E0B', 16);
            propsRef.current.onStomp(en.id);
          } else {
            triggerDeath();
          }
        }
      }

      // Collectibles
      for (const col of level.collectibles) {
        if (col.collected || collectedLocalRef.current.has(col.id)) continue;
        const dist = Math.hypot(lp.x + pw * 0.5 - col.x, lp.y + ph * 0.5 - col.y);
        if (dist < 30) {
          collectedLocalRef.current.add(col.id);
          studioAudio.shard();
          spawnParticles(col.x, col.y, '#FBBF24', 10);
          propsRef.current.onCollect(col.id);
        }
      }

      // Checkpoints
      for (const cp of level.checkpoints) {
        const dist = Math.hypot(lp.x + pw * 0.5 - cp.x, lp.y + ph - cp.y);
        if (dist < 42) {
          if (lp.checkpointX !== cp.x || lp.checkpointY !== cp.y - ph) {
            lp.checkpointX = cp.x - pw * 0.5;
            lp.checkpointY = cp.y - ph;
            if (!cp.reached) {
              studioAudio.checkpoint();
              spawnParticles(cp.x, cp.y - 36, '#10B981', 16);
            }
            propsRef.current.onCheckpoint(cp.id);
          }
        }
      }

      // Goal portal
      if (!goalTriggeredRef.current && rectsOverlap({ x: lp.x, y: lp.y, w: pw, h: ph }, level.goal)) {
        goalTriggeredRef.current = true;
        studioAudio.stageClear();
        spawnParticles(level.goal.x + level.goal.w * 0.5, level.goal.y + level.goal.h * 0.5, '#10B981', 28);
        propsRef.current.onGoal();
      }
    };

    const drawWorld = (
      w: number,
      h: number,
      level: LevelData,
      clockSec: number,
      diff: DifficultyState,
      pProps: GameCanvasProps
    ) => {
      const palette = THEME_PALETTES[level.theme] || THEME_PALETTES.sunset;
      const cam = cameraRef.current;

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, palette.skyTop);
      sky.addColorStop(0.58, palette.skyMid);
      sky.addColorStop(1, palette.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Sun / drafting compass disc
      const sunX = w * 0.76 - cam.x * 0.04;
      const sunY = h * 0.23;
      const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 140);
      sunGrad.addColorStop(0, palette.sunColor);
      sunGrad.addColorStop(0.32, `${palette.sunColor}55`);
      sunGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 140, 0, Math.PI * 2);
      ctx.fill();

      // Faint architectural drafting arcs in sky
      ctx.strokeStyle = palette.gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
      ctx.stroke();

      // Parallax far mountain ridge
      ctx.fillStyle = palette.hillFar;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 80; x += 80) {
        const wx = x + cam.x * 0.14;
        const ridgeY = h * 0.66 + Math.sin(wx * 0.0028) * 58 + Math.cos(wx * 0.0065) * 28;
        ctx.lineTo(x, ridgeY);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Parallax near canyon silhouette
      ctx.fillStyle = palette.hillNear;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 60; x += 60) {
        const wx = x + cam.x * 0.3;
        const ridgeY = h * 0.78 + Math.sin(wx * 0.0042 + 1.4) * 38 + Math.cos(wx * 0.009) * 18;
        ctx.lineTo(x, ridgeY);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Soft horizon mist band
      const mist = ctx.createLinearGradient(0, h * 0.62, 0, h);
      mist.addColorStop(0, 'transparent');
      mist.addColorStop(1, palette.mist);
      ctx.fillStyle = mist;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);

      ctx.save();
      ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

      // World blueprint grid (subtle always in build/blueprint theme, or toggled)
      if (pProps.showGrid || pProps.mode === 'build' || level.theme === 'blueprint') {
        const step = 40;
        const startX = Math.floor(cam.x / step) * step;
        const startY = Math.floor(cam.y / step) * step;
        ctx.strokeStyle = pProps.mode === 'build' ? 'rgba(255,255,255,0.12)' : palette.gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = startX; gx < cam.x + w + step; gx += step) {
          ctx.moveTo(gx, cam.y);
          ctx.lineTo(gx, cam.y + h);
        }
        for (let gy = startY; gy < cam.y + h + step; gy += step) {
          ctx.moveTo(cam.x, gy);
          ctx.lineTo(cam.x + w, gy);
        }
        ctx.stroke();
      }

      // Draw Wind Updrafts behind platforms
      for (const hz of level.hazards) {
        if (hz.kind !== 'wind') continue;
        const wg = ctx.createLinearGradient(hz.x, hz.y + hz.h, hz.x, hz.y);
        wg.addColorStop(0, 'rgba(96, 165, 250, 0.28)');
        wg.addColorStop(1, 'rgba(96, 165, 250, 0.04)');
        ctx.fillStyle = wg;
        ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
        // Rising ribbons
        ctx.strokeStyle = 'rgba(191, 219, 254, 0.65)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const rx = hz.x + hz.w * (0.25 + i * 0.25);
          const progress = ((clockSec * 1.4 + i * 0.37) % 1);
          const ry = hz.y + hz.h - progress * hz.h;
          const len = Math.min(34, hz.y + hz.h - ry);
          ctx.beginPath();
          ctx.moveTo(rx + Math.sin(clockSec * 6 + i) * 4, ry);
          ctx.lineTo(rx - Math.sin(clockSec * 6 + i) * 4, ry - len);
          ctx.stroke();
        }
      }

      // Draw Moving Platform Guide Rails
      for (const p of level.platforms) {
        if (p.kind !== 'moving' || !p.moveRange) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (p.moveAxis === 'y') {
          ctx.moveTo(p.x + p.w * 0.5, p.y - p.moveRange * 0.5 + p.h * 0.5);
          ctx.lineTo(p.x + p.w * 0.5, p.y + p.moveRange * 0.5 + p.h * 0.5);
        } else {
          ctx.moveTo(p.x - p.moveRange * 0.5 + p.w * 0.5, p.y + p.h * 0.5);
          ctx.lineTo(p.x + p.moveRange * 0.5 + p.w * 0.5, p.y + p.h * 0.5);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Draw Platforms
      for (const p of level.platforms) {
        const cState = p.kind === 'crumble' ? crumbleMapRef.current.get(p.id) : undefined;
        if (cState?.state === 'broken') {
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(p.x, p.y, p.w, p.h);
          ctx.setLineDash([]);
          continue;
        }
        const pos = getPlatformPos(p, clockSec, diff.platformSpeedMult);
        const shakeX = cState?.state === 'shaking' ? (Math.random() - 0.5) * 6 : 0;
        const shakeY = cState?.state === 'shaking' ? (Math.random() - 0.5) * 3 : 0;
        const px = pos.x + shakeX;
        const py = pos.y + shakeY;

        if (p.kind === 'solid') {
          // Main stone/timber mass
          ctx.fillStyle = palette.solidFill;
          ctx.fillRect(px, py, p.w, p.h);
          // Bottom bevel shade
          ctx.fillStyle = palette.solidShade;
          ctx.fillRect(px, py + Math.max(8, p.h - 10), p.w, Math.min(10, p.h));
          // Terracotta / sage top lip
          ctx.fillStyle = palette.solidTop;
          ctx.fillRect(px, py, p.w, Math.min(9, p.h * 0.4));
          // Clean subtle masonry rivets
          ctx.strokeStyle = palette.solidStroke;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px, py, p.w, p.h);
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          for (let rx = px + 16; rx < px + p.w - 12; rx += 38) {
            ctx.fillRect(rx, py + 15, 3, 3);
          }
          if (p.label) {
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(p.label, px + 10, py + p.h - 12);
          }
        } else if (p.kind === 'bridge') {
          ctx.fillStyle = palette.bridgeFill;
          ctx.fillRect(px, py, p.w, p.h);
          ctx.fillStyle = '#C9965E';
          ctx.fillRect(px, py, p.w, 6);
          ctx.strokeStyle = '#3B2817';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px, py, p.w, p.h);
          for (let rx = px + 24; rx < px + p.w; rx += 24) {
            ctx.beginPath();
            ctx.moveTo(rx, py);
            ctx.lineTo(rx, py + p.h);
            ctx.stroke();
          }
        } else if (p.kind === 'moving') {
          ctx.fillStyle = '#1E3A5F';
          ctx.fillRect(px, py, p.w, p.h);
          ctx.fillStyle = '#3B82F6';
          ctx.fillRect(px, py, p.w, 7);
          ctx.strokeStyle = '#BFDBFE';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px, py, p.w, p.h);
          // Directional chevron dots
          ctx.fillStyle = '#DBEAFE';
          const midY = py + p.h * 0.5 + 2;
          ctx.fillRect(px + 10, midY - 2, 10, 4);
          ctx.fillRect(px + p.w - 20, midY - 2, 10, 4);
        } else if (p.kind === 'crumble') {
          ctx.fillStyle = cState?.state === 'shaking' ? '#9A3412' : '#6B4F3A';
          ctx.fillRect(px, py, p.w, p.h);
          ctx.fillStyle = cState?.state === 'shaking' ? '#F97316' : '#A67B5B';
          ctx.fillRect(px, py, p.w, 6);
          ctx.strokeStyle = '#2B1D14';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px, py, p.w, p.h);
          // Crack lines
          ctx.strokeStyle = 'rgba(20, 10, 5, 0.7)';
          ctx.beginPath();
          ctx.moveTo(px + p.w * 0.3, py);
          ctx.lineTo(px + p.w * 0.36, py + p.h * 0.65);
          ctx.lineTo(px + p.w * 0.28, py + p.h);
          ctx.moveTo(px + p.w * 0.68, py);
          ctx.lineTo(px + p.w * 0.64, py + p.h * 0.55);
          ctx.lineTo(px + p.w * 0.72, py + p.h);
          ctx.stroke();
        } else if (p.kind === 'bounce') {
          const compress = bounceAnimRef.current.get(p.id) ?? 0;
          const sq = compress > 0 ? Math.sin(compress * 28) * 5 : 0;
          ctx.fillStyle = '#065F46';
          ctx.fillRect(px + 4, py + 7 + sq * 0.5, p.w - 8, p.h - 7 - sq * 0.5);
          ctx.fillStyle = '#10B981';
          ctx.fillRect(px, py + sq, p.w, 8);
          ctx.strokeStyle = '#A7F3D0';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px, py + sq, p.w, 8);
        }
      }

      // Draw Spikes & Lava Hazards
      for (const hz of level.hazards) {
        if (hz.kind === 'spike') {
          const count = Math.max(2, Math.floor(hz.w / 18));
          const sw = hz.w / count;
          for (let i = 0; i < count; i++) {
            const sx = hz.x + i * sw;
            ctx.fillStyle = '#DC2626';
            ctx.beginPath();
            ctx.moveTo(sx, hz.y + hz.h);
            ctx.lineTo(sx + sw * 0.5, hz.y);
            ctx.lineTo(sx + sw, hz.y + hz.h);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#FCA5A5';
            ctx.beginPath();
            ctx.moveTo(sx + sw * 0.5, hz.y + 3);
            ctx.lineTo(sx + sw * 0.68, hz.y + hz.h - 2);
            ctx.lineTo(sx + sw * 0.5, hz.y + hz.h - 2);
            ctx.closePath();
            ctx.fill();
          }
        } else if (hz.kind === 'lava') {
          const lg = ctx.createLinearGradient(0, hz.y, 0, hz.y + hz.h);
          lg.addColorStop(0, '#F97316');
          lg.addColorStop(0.22, '#DC2626');
          lg.addColorStop(1, '#7F1D1D');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y + hz.h);
          for (let lx = 0; lx <= hz.w; lx += 16) {
            const wave = Math.sin(clockSec * 4.5 + (hz.x + lx) * 0.04) * 5;
            ctx.lineTo(hz.x + lx, hz.y + wave);
          }
          ctx.lineTo(hz.x + hz.w, hz.y + hz.h);
          ctx.closePath();
          ctx.fill();
          // Hot glow rim
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let lx = 0; lx <= hz.w; lx += 16) {
            const wave = Math.sin(clockSec * 4.5 + (hz.x + lx) * 0.04) * 5;
            if (lx === 0) ctx.moveTo(hz.x + lx, hz.y + wave);
            else ctx.lineTo(hz.x + lx, hz.y + wave);
          }
          ctx.stroke();
        }
      }

      // Draw Checkpoints
      for (const cp of level.checkpoints) {
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(cp.x - 2, cp.y - 58, 4, 58);
        const wave = Math.sin(clockSec * 5 + cp.x) * 3;
        ctx.fillStyle = cp.reached ? '#10B981' : '#94A3B8';
        ctx.beginPath();
        ctx.moveTo(cp.x + 2, cp.y - 56);
        ctx.lineTo(cp.x + 32, cp.y - 47 + wave);
        ctx.lineTo(cp.x + 2, cp.y - 34);
        ctx.closePath();
        ctx.fill();
        if (cp.label) {
          ctx.fillStyle = cp.reached ? '#6EE7B7' : '#CBD5E1';
          ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(cp.label, cp.x, cp.y - 64);
          ctx.textAlign = 'left';
        }
      }

      // Draw Goal Portal
      const g = level.goal;
      const gCx = g.x + g.w * 0.5;
      const gCy = g.y + g.h * 0.5;
      ctx.save();
      const portalGlow = ctx.createRadialGradient(gCx, gCy, 8, gCx, gCy, 66);
      portalGlow.addColorStop(0, 'rgba(16, 185, 129, 0.9)');
      portalGlow.addColorStop(0.55, 'rgba(245, 158, 11, 0.35)');
      portalGlow.addColorStop(1, 'transparent');
      ctx.fillStyle = portalGlow;
      ctx.beginPath();
      ctx.arc(gCx, gCy, 66, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(g.x, g.y, g.w, g.h, [30, 30, 4, 4]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.roundRect(g.x + 9, g.y + 10, g.w - 18, g.h - 14, [22, 22, 2, 2]);
      ctx.fill();
      ctx.strokeStyle = '#D1FAE5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gCx, gCy, 14 + Math.sin(clockSec * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FEF3C7';
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GOAL', gCx, g.y - 10);
      ctx.textAlign = 'left';
      ctx.restore();

      // Draw Collectibles (Shards)
      for (const col of level.collectibles) {
        if (col.collected) continue;
        if (pProps.mode === 'play' && collectedLocalRef.current.has(col.id)) continue;
        const bob = Math.sin(clockSec * 3.8 + col.x * 0.03) * 5;
        ctx.save();
        ctx.translate(col.x, col.y + bob);
        ctx.rotate(Math.sin(clockSec * 2 + col.x) * 0.25);
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(9, 0);
        ctx.lineTo(0, 11);
        ctx.lineTo(-9, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4, 0);
        ctx.lineTo(0, 6);
        ctx.lineTo(-4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Draw Enemies
      const drawEnemy = (ex: number, ey: number, kind: EnemyEntity['kind'], dir: number) => {
        ctx.save();
        ctx.translate(ex, ey);
        if (kind === 'walker') {
          ctx.fillStyle = '#B91C1C';
          ctx.beginPath();
          ctx.roundRect(-17, -18, 34, 30, 8);
          ctx.fill();
          ctx.strokeStyle = '#FECACA';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          // Visor
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(-11, -10, 22, 8);
          ctx.fillStyle = '#FDE047';
          ctx.fillRect(dir > 0 ? 1 : -8, -8, 7, 4);
          // Feet
          const stride = Math.sin(clockSec * 12) * 3;
          ctx.fillStyle = '#450A0A';
          ctx.fillRect(-12, 12 + stride * 0.5, 8, 6);
          ctx.fillRect(4, 12 - stride * 0.5, 8, 6);
        } else {
          // Flyer drone
          ctx.fillStyle = '#7F1D1D';
          ctx.beginPath();
          ctx.ellipse(0, 0, 19, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FCA5A5';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          // Wings
          const flap = Math.sin(clockSec * 22) * 8;
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-14, -4);
          ctx.lineTo(-26, -10 + flap);
          ctx.moveTo(14, -4);
          ctx.lineTo(26, -10 - flap);
          ctx.stroke();
          // Glowing eye
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(dir > 0 ? 6 : -6, -1, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };

      if (pProps.mode === 'replay' && pProps.replay && pProps.replay.frames.length > 0) {
        // Interpolate replay frame
        const frames = pProps.replay.frames;
        let idx = 0;
        for (let i = 0; i < frames.length; i++) {
          if (frames[i].t <= pProps.replayTimeMs) idx = i;
          else break;
        }
        const f = frames[idx];
        const collectedSet = new Set(f.collectedIds);
        // Hide collected shards in replay by redrawing? We already drew them above before checking!
        // Override shard state in replay caller below.
        for (const en of f.enemies) {
          if (!en.alive) continue;
          drawEnemy(en.x, en.y, en.kind, 1);
        }
        // Subtle ghost trail behind each player
        const trailStart = Math.max(0, idx - 6);
        for (let t = trailStart; t < idx; t++) {
          const tf = frames[t];
          const alpha = ((t - trailStart + 1) / (idx - trailStart + 2)) * 0.28;
          for (const pl of tf.players) {
            if (!pl.alive) continue;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = pl.color;
            ctx.beginPath();
            ctx.roundRect(pl.x, pl.y, WORLD_CONSTANTS.PLAYER_W, WORLD_CONSTANTS.PLAYER_H, 7);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
        for (const pl of f.players) {
          if (!pl.alive) continue;
          drawPlayerAvatar(ctx, pl.x, pl.y, pl.color, pl.name, pl.facing, pl.anim, 1, 1, clockSec, false);
        }
        // Draw active replay event marker near current time
        for (const ev of pProps.replay.events) {
          if (Math.abs(ev.t - pProps.replayTimeMs) < 1200 && typeof ev.x === 'number' && typeof ev.y === 'number') {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.beginPath();
            ctx.roundRect(ev.x - 62, ev.y - 46, 124, 22, 6);
            ctx.fill();
            ctx.fillStyle = ev.color || '#FCD34D';
            ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(ev.label.slice(0, 22), ev.x, ev.y - 31);
            ctx.textAlign = 'left';
          }
        }
        void collectedSet;
      } else {
        // Live enemies
        for (const en of level.enemies) {
          if (!en.alive || stompedLocalRef.current.has(en.id)) continue;
          drawEnemy(en.x, en.y, en.kind, en.dir);
        }

        // Draw AI Studio Agent Drones with beams
        for (const ag of pProps.agents) {
          const prev = agentLerpRef.current.get(ag.role) || { x: ag.x, y: ag.y };
          prev.x += (ag.x - prev.x) * 0.25;
          prev.y += (ag.y - prev.y) * 0.25;
          agentLerpRef.current.set(ag.role, prev);

          if (ag.beamTarget) {
            ctx.save();
            ctx.strokeStyle = `${ag.color}88`;
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(ag.beamTarget.x, ag.beamTarget.y);
            ctx.stroke();
            ctx.restore();
          }

          ctx.save();
          ctx.translate(prev.x, prev.y);
          // Outer halo when working
          if (ag.status !== 'idle') {
            ctx.strokeStyle = ag.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, 17 + Math.sin(clockSec * 9) * 3, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = ag.color;
          ctx.lineWidth = 2.5;
          ctx.stroke();
          // Eye core
          ctx.fillStyle = ag.color;
          ctx.beginPath();
          ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
          // Compact role label
          ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
          ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ag.role.toUpperCase(), 0, -17);
          ctx.textAlign = 'left';
          ctx.restore();
        }

        // Draw remote players (interpolated smoothly)
        for (const rp of pProps.remotePlayers) {
          if (rp.id === pProps.localPlayerId) continue;
          const lerpPos = remoteLerpRef.current.get(rp.id) || { x: rp.x, y: rp.y };
          lerpPos.x += (rp.x - lerpPos.x) * 0.3;
          lerpPos.y += (rp.y - lerpPos.y) * 0.3;
          remoteLerpRef.current.set(rp.id, lerpPos);
          if (rp.alive) {
            drawPlayerAvatar(ctx, lerpPos.x, lerpPos.y, rp.color, rp.name, rp.facing, rp.anim, 1, 1, clockSec, false);
          }
          // Collaborative builder cursor
          if (rp.mode === 'build' && typeof rp.cursorX === 'number' && typeof rp.cursorY === 'number') {
            ctx.save();
            ctx.strokeStyle = rp.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(rp.cursorX - 8, rp.cursorY);
            ctx.lineTo(rp.cursorX + 8, rp.cursorY);
            ctx.moveTo(rp.cursorX, rp.cursorY - 8);
            ctx.lineTo(rp.cursorX, rp.cursorY + 8);
            ctx.stroke();
            ctx.fillStyle = rp.color;
            ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(`${rp.name} (build)`, rp.cursorX + 10, rp.cursorY - 6);
            ctx.restore();
          }
        }

        // Draw local player
        const lp = localRef.current;
        if (lp.alive) {
          const blink = lp.invulnTimer > 0 && Math.floor(lp.invulnTimer * 18) % 2 === 0;
          if (!blink) {
            drawPlayerAvatar(
              ctx,
              lp.x,
              lp.y,
              pProps.localPlayerColor,
              pProps.localPlayerName,
              lp.facing,
              lp.anim,
              lp.squashX,
              lp.squashY,
              clockSec,
              true
            );
          }
        }
      }

      // Draw particles
      for (const pt of particlesRef.current) {
        const a = Math.max(0, 1 - pt.life / pt.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Build Mode Preview Overlay
      if (pProps.mode === 'build' && pointerWorldRef.current) {
        const pw = pointerWorldRef.current;
        const drag = dragCreateRef.current;
        if (drag) {
          const x = Math.min(drag.startX, drag.curX);
          const y = Math.min(drag.startY, drag.curY);
          const rw = Math.max(20, Math.abs(drag.curX - drag.startX));
          const rh = Math.max(18, Math.abs(drag.curY - drag.startY));
          ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 2;
          ctx.fillRect(x, y, rw, rh);
          ctx.strokeRect(x, y, rw, rh);
          ctx.fillStyle = '#FEF3C7';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText(`${rw}×${rh}`, x + 6, y - 6);
        } else {
          ctx.strokeStyle = pProps.editorTool === 'erase' ? '#EF4444' : '#F59E0B';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pw.x, pw.y, 8, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.restore();
    };

    const drawPlayerAvatar = (
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      color: string,
      name: string,
      facing: 1 | -1,
      anim: PlayerState['anim'],
      sx: number,
      sy: number,
      clockSec: number,
      isLocal: boolean
    ) => {
      const pw = WORLD_CONSTANTS.PLAYER_W;
      const ph = WORLD_CONSTANTS.PLAYER_H;
      c.save();
      c.translate(x + pw * 0.5, y + ph);
      c.scale(sx, sy);

      // Ground contact shadow
      if (anim !== 'jump' && anim !== 'fall') {
        c.fillStyle = 'rgba(0, 0, 0, 0.22)';
        c.beginPath();
        c.ellipse(0, 1, 13, 3.5, 0, 0, Math.PI * 2);
        c.fill();
      }

      // Backpack
      c.fillStyle = '#1E293B';
      c.beginPath();
      c.roundRect(facing > 0 ? -15 : 8, -28, 7, 16, 3);
      c.fill();

      // Legs
      const bob = anim === 'run' ? Math.sin(clockSec * 16) * 5 : 0;
      c.fillStyle = '#0F172A';
      c.fillRect(-8, -9 + bob * 0.5, 6, 9);
      c.fillRect(2, -9 - bob * 0.5, 6, 9);

      // Body tunic
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(-12, -33, 24, 26, 7);
      c.fill();
      c.strokeStyle = isLocal ? '#FFFFFF' : 'rgba(255,255,255,0.65)';
      c.lineWidth = isLocal ? 2 : 1.5;
      c.stroke();

      // Visor / goggles
      c.fillStyle = '#0F172A';
      c.beginPath();
      c.roundRect(facing > 0 ? -2 : -10, -29, 12, 8, 3);
      c.fill();
      c.fillStyle = '#F8FAFC';
      c.fillRect(facing > 0 ? 5 : -8, -27, 4, 4);

      c.restore();

      // Nametag
      c.save();
      c.font = '600 10px "Plus Jakarta Sans", sans-serif';
      c.textAlign = 'center';
      c.fillStyle = 'rgba(15, 23, 42, 0.72)';
      const tw = c.measureText(name).width + 10;
      c.beginPath();
      c.roundRect(x + pw * 0.5 - tw * 0.5, y - 20, tw, 15, 4);
      c.fill();
      c.fillStyle = isLocal ? '#FEF3C7' : '#F1F5F9';
      c.fillText(name, x + pw * 0.5, y - 9);
      c.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const pProps = propsRef.current;

      // Sync canvas DPI size to container
      const parent = canvas.parentElement;
      const cssW = parent ? parent.clientWidth : window.innerWidth;
      const cssH = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Flush server FX bursts
      while (pProps.fxQueueRef.current.length > 0) {
        const fx = pProps.fxQueueRef.current.shift()!;
        spawnParticles(fx.x, fx.y, fx.color, fx.count);
      }

      // Advance particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life += dt;
        pt.vy += 420 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.life >= pt.maxLife) particlesRef.current.splice(i, 1);
      }

      const activeLevel =
        pProps.mode === 'replay' && pProps.replay
          ? reconstructReplayLevel(pProps.replay, pProps.replayTimeMs)
          : pProps.level;

      // Mark replay collectibles accurately
      if (pProps.mode === 'replay' && pProps.replay && pProps.replay.frames.length > 0) {
        let f = pProps.replay.frames[0];
        for (const frame of pProps.replay.frames) {
          if (frame.t <= pProps.replayTimeMs) f = frame;
          else break;
        }
        const collectedSet = new Set(f.collectedIds);
        for (const c of activeLevel.collectibles) c.collected = collectedSet.has(c.id);
      }

      const clockSec = pProps.mode === 'replay' ? pProps.replayTimeMs / 1000 : pProps.worldClockRef.current;
      pProps.worldClockRef.current += pProps.mode === 'replay' ? 0 : dt;

      if (pProps.mode === 'play') {
        stepPhysics(dt, activeLevel, pProps.difficulty, clockSec);
        const lp = localRef.current;
        const targetCamX = Math.max(0, Math.min(activeLevel.worldWidth - cssW, lp.x - cssW * 0.38));
        const targetCamY = Math.max(0, Math.min(activeLevel.worldHeight - cssH, lp.y - cssH * 0.56));
        cameraRef.current.x += (targetCamX - cameraRef.current.x) * Math.min(1, dt * 7);
        cameraRef.current.y += (targetCamY - cameraRef.current.y) * Math.min(1, dt * 7);
      } else if (pProps.mode === 'build') {
        // Free pan with WASD / arrows in build mode
        const keys = keysRef.current;
        const panSpeed = 620;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) cameraRef.current.x -= panSpeed * dt;
        if (keys.has('KeyD') || keys.has('ArrowRight')) cameraRef.current.x += panSpeed * dt;
        if (keys.has('KeyW') || keys.has('ArrowUp')) cameraRef.current.y -= panSpeed * dt;
        if (keys.has('KeyS') || keys.has('ArrowDown')) cameraRef.current.y += panSpeed * dt;
        cameraRef.current.x = Math.max(0, Math.min(Math.max(0, activeLevel.worldWidth - cssW), cameraRef.current.x));
        cameraRef.current.y = Math.max(-80, Math.min(Math.max(0, activeLevel.worldHeight - cssH + 80), cameraRef.current.y));
      } else if (pProps.mode === 'replay' && pProps.replay && pProps.replay.frames.length > 0) {
        let f = pProps.replay.frames[0];
        for (const frame of pProps.replay.frames) {
          if (frame.t <= pProps.replayTimeMs) f = frame;
          else break;
        }
        if (f.players.length > 0) {
          const lead = f.players[0];
          const tx = Math.max(0, Math.min(activeLevel.worldWidth - cssW, lead.x - cssW * 0.4));
          const ty = Math.max(0, Math.min(activeLevel.worldHeight - cssH, lead.y - cssH * 0.56));
          cameraRef.current.x += (tx - cameraRef.current.x) * Math.min(1, dt * 6);
          cameraRef.current.y += (ty - cameraRef.current.y) * Math.min(1, dt * 6);
        }
      }

      drawWorld(cssW, cssH, activeLevel, clockSec, pProps.difficulty, pProps);

      // Throttled pose sync to server at ~20Hz
      if (pProps.mode !== 'replay' && now - lastSentAtRef.current >= 50) {
        lastSentAtRef.current = now;
        const lp = localRef.current;
        pProps.onLocalState({
          x: Math.round(lp.x),
          y: Math.round(lp.y),
          vx: Math.round(lp.vx),
          vy: Math.round(lp.vy),
          facing: lp.facing,
          grounded: lp.grounded,
          anim: lp.anim,
          alive: lp.alive,
          cursorX: pointerWorldRef.current ? Math.round(pointerWorldRef.current.x) : null,
          cursorY: pointerWorldRef.current ? Math.round(pointerWorldRef.current.y) : null,
          mode: pProps.mode === 'build' ? 'build' : 'play',
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const clientToWorld = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    const wx = e.clientX - rect.left + cameraRef.current.x;
    const wy = e.clientY - rect.top + cameraRef.current.y;
    return {
      x: snap(wx, 20, propsRef.current.snapToGrid),
      y: snap(wy, 20, propsRef.current.snapToGrid),
    };
  };

  const hitTestEntity = (wx: number, wy: number): { entityType: string; id: string; x: number; y: number } | null => {
    const lvl = propsRef.current.level;
    // Goal
    if (wx >= lvl.goal.x && wx <= lvl.goal.x + lvl.goal.w && wy >= lvl.goal.y && wy <= lvl.goal.y + lvl.goal.h) {
      return { entityType: 'goal', id: 'goal', x: lvl.goal.x, y: lvl.goal.y };
    }
    for (const c of lvl.collectibles) {
      if (Math.hypot(wx - c.x, wy - c.y) <= 22) return { entityType: 'collectible', id: c.id, x: c.x, y: c.y };
    }
    for (const cp of lvl.checkpoints) {
      if (Math.abs(wx - cp.x) <= 24 && wy >= cp.y - 62 && wy <= cp.y + 8) {
        return { entityType: 'checkpoint', id: cp.id, x: cp.x, y: cp.y };
      }
    }
    for (const en of lvl.enemies) {
      if (Math.abs(wx - en.x) <= en.w * 0.6 && Math.abs(wy - en.y) <= en.h * 0.6) {
        return { entityType: 'enemy', id: en.id, x: en.x, y: en.y };
      }
    }
    for (const hz of lvl.hazards) {
      if (wx >= hz.x && wx <= hz.x + hz.w && wy >= hz.y && wy <= hz.y + hz.h) {
        return { entityType: 'hazard', id: hz.id, x: hz.x, y: hz.y };
      }
    }
    for (let i = lvl.platforms.length - 1; i >= 0; i--) {
      const p = lvl.platforms[i];
      if (wx >= p.x && wx <= p.x + p.w && wy >= p.y && wy <= p.y + p.h) {
        return { entityType: 'platform', id: p.id, x: p.x, y: p.y };
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (props.mode !== 'build') return;
    if (e.button === 1 || e.button === 2) {
      panDragRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
      };
      return;
    }

    const pt = clientToWorld(e);
    pointerWorldRef.current = pt;
    const tool = props.editorTool;

    if (tool === 'erase') {
      const hit = hitTestEntity(pt.x, pt.y);
      if (hit && hit.entityType !== 'goal') {
        props.onEditorDelete(hit.entityType, hit.id);
        studioAudio.build();
      }
      return;
    }

    if (tool === 'select') {
      const hit = hitTestEntity(pt.x, pt.y);
      if (hit) {
        dragSelectRef.current = {
          entityType: hit.entityType,
          id: hit.id,
          offsetX: pt.x - hit.x,
          offsetY: pt.y - hit.y,
          lastX: hit.x,
          lastY: hit.y,
        };
      } else {
        panDragRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          camX: cameraRef.current.x,
          camY: cameraRef.current.y,
        };
      }
      return;
    }

    if (['solid', 'moving', 'crumble', 'bridge', 'spike', 'lava', 'wind'].includes(tool)) {
      dragCreateRef.current = { startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y };
      return;
    }

    // Click-to-place single entities
    if (tool === 'bounce') {
      props.onEditorAdd('platform', { kind: 'bounce', x: pt.x - 32, y: pt.y - 9, w: 66, h: 18 });
    } else if (tool === 'walker') {
      props.onEditorAdd('enemy', {
        kind: 'walker',
        x: pt.x,
        y: pt.y - 18,
        w: 34,
        h: 36,
        originX: pt.x,
        originY: pt.y - 18,
        patrolRange: 90,
        speed: 80,
        dir: 1,
        alive: true,
      });
    } else if (tool === 'flyer') {
      props.onEditorAdd('enemy', {
        kind: 'flyer',
        x: pt.x,
        y: pt.y,
        w: 38,
        h: 30,
        originX: pt.x,
        originY: pt.y,
        patrolRange: 130,
        speed: 95,
        dir: 1,
        alive: true,
      });
    } else if (tool === 'shard') {
      props.onEditorAdd('collectible', { x: pt.x, y: pt.y, collected: false, value: 150 });
    } else if (tool === 'checkpoint') {
      props.onEditorAdd('checkpoint', { x: pt.x, y: pt.y, reached: false, label: 'Flag' });
    } else if (tool === 'goal') {
      props.onEditorUpdate('goal', 'goal', { x: pt.x - 32, y: pt.y - 94 });
      props.onGoalMove?.(pt.x - 32, pt.y - 94);
    }
    studioAudio.build();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panDragRef.current) {
      cameraRef.current.x = Math.max(0, panDragRef.current.camX - (e.clientX - panDragRef.current.startClientX));
      cameraRef.current.y = Math.max(-80, panDragRef.current.camY - (e.clientY - panDragRef.current.startClientY));
      return;
    }
    const pt = clientToWorld(e);
    pointerWorldRef.current = pt;

    if (dragCreateRef.current) {
      dragCreateRef.current.curX = pt.x;
      dragCreateRef.current.curY = pt.y;
    } else if (dragSelectRef.current) {
      const ds = dragSelectRef.current;
      const nx = snap(pt.x - ds.offsetX, 20, props.snapToGrid);
      const ny = snap(pt.y - ds.offsetY, 20, props.snapToGrid);
      if (nx !== ds.lastX || ny !== ds.lastY) {
        ds.lastX = nx;
        ds.lastY = ny;
        props.onEditorUpdate(ds.entityType, ds.id, { x: nx, y: ny });
      }
    }
  };

  const handlePointerUp = () => {
    panDragRef.current = null;
    dragSelectRef.current = null;
    if (dragCreateRef.current) {
      const d = dragCreateRef.current;
      dragCreateRef.current = null;
      const x = Math.min(d.startX, d.curX);
      const y = Math.min(d.startY, d.curY);
      const rawW = Math.abs(d.curX - d.startX);
      const rawH = Math.abs(d.curY - d.startY);
      const tool = props.editorTool;

      if (tool === 'solid') {
        props.onEditorAdd('platform', { kind: 'solid', x, y, w: Math.max(80, rawW), h: Math.max(28, rawH) });
      } else if (tool === 'bridge') {
        props.onEditorAdd('platform', { kind: 'bridge', x, y, w: Math.max(100, rawW), h: 20 });
      } else if (tool === 'moving') {
        props.onEditorAdd('platform', {
          kind: 'moving',
          x,
          y,
          w: Math.max(110, rawW),
          h: 26,
          moveAxis: rawH > rawW ? 'y' : 'x',
          moveRange: 140,
          moveSpeed: 1.5,
          phase: 0,
        });
      } else if (tool === 'crumble') {
        props.onEditorAdd('platform', { kind: 'crumble', x, y, w: Math.max(100, rawW), h: 26 });
      } else if (tool === 'spike') {
        props.onEditorAdd('hazard', { kind: 'spike', x, y, w: Math.max(40, rawW), h: 26 });
      } else if (tool === 'lava') {
        props.onEditorAdd('hazard', { kind: 'lava', x, y, w: Math.max(120, rawW), h: Math.max(60, rawH) });
      } else if (tool === 'wind') {
        props.onEditorAdd('hazard', { kind: 'wind', x, y, w: Math.max(56, rawW), h: Math.max(140, rawH), force: 960 });
      }
      studioAudio.build();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        pointerWorldRef.current = null;
        panDragRef.current = null;
        dragSelectRef.current = null;
        dragCreateRef.current = null;
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={`block h-full w-full select-none touch-none ${
        props.mode === 'build'
          ? props.editorTool === 'erase'
            ? 'cursor-crosshair'
            : props.editorTool === 'select'
            ? 'cursor-grab active:cursor-grabbing'
            : 'cursor-cell'
          : 'cursor-default'
      }`}
    />
  );
};
