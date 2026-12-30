import fs from 'fs';
import path from 'path';
import type { ReplayRecording, ReplaySummary, StudioBlueprint } from '../src/shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BLUEPRINTS_FILE = path.join(DATA_DIR, 'blueprints.json');
const REPLAYS_FILE = path.join(DATA_DIR, 'replays.json');

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(filePath: string, data: T): void {
  ensureDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export function listBlueprints(): StudioBlueprint[] {
  return readJson<StudioBlueprint[]>(BLUEPRINTS_FILE, []);
}

export function saveBlueprint(blueprint: StudioBlueprint): StudioBlueprint {
  const all = listBlueprints().filter((b) => b.id !== blueprint.id);
  all.unshift(blueprint);
  writeJson(BLUEPRINTS_FILE, all.slice(0, 40));
  return blueprint;
}

export function deleteBlueprint(id: string): boolean {
  const all = listBlueprints();
  const next = all.filter((b) => b.id !== id);
  if (next.length === all.length) return false;
  writeJson(BLUEPRINTS_FILE, next);
  return true;
}

export function listReplaySummaries(): ReplaySummary[] {
  const all = readJson<ReplayRecording[]>(REPLAYS_FILE, []);
  return all.map(({ initialLevel: _l, frames: _f, events: _e, levelPatches: _p, ...summary }) => summary);
}

export function getReplay(id: string): ReplayRecording | null {
  const all = readJson<ReplayRecording[]>(REPLAYS_FILE, []);
  return all.find((r) => r.id === id) ?? null;
}

export function saveReplay(replay: ReplayRecording): ReplaySummary {
  const all = readJson<ReplayRecording[]>(REPLAYS_FILE, []).filter((r) => r.id !== replay.id);
  all.unshift(replay);
  writeJson(REPLAYS_FILE, all.slice(0, 20));
  const { initialLevel: _l, frames: _f, events: _e, levelPatches: _p, ...summary } = replay;
  return summary;
}

export function deleteReplay(id: string): boolean {
  const all = readJson<ReplayRecording[]>(REPLAYS_FILE, []);
  const next = all.filter((r) => r.id !== id);
  if (next.length === all.length) return false;
  writeJson(REPLAYS_FILE, next);
  return true;
}
