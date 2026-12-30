import type { LevelData, PlatformEntity } from '../shared/types.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Deterministic position calculation for moving platforms so every client
 * and server-replayed frame stays in perfect lockstep.
 */
export function getPlatformPos(
  p: PlatformEntity,
  worldClockSec: number,
  speedMult = 1
): { x: number; y: number; dx: number; dy: number } {
  if (p.kind !== 'moving' || !p.moveRange) {
    return { x: p.x, y: p.y, dx: 0, dy: 0 };
  }
  const speed = (p.moveSpeed ?? 1.5) * speedMult;
  const phase = p.phase ?? 0;
  const offset = Math.sin(worldClockSec * speed + phase) * p.moveRange * 0.5;
  const prevOffset = Math.sin((worldClockSec - 1 / 60) * speed + phase) * p.moveRange * 0.5;
  if (p.moveAxis === 'y') {
    return { x: p.x, y: p.y + offset, dx: 0, dy: offset - prevOffset };
  }
  return { x: p.x + offset, y: p.y, dx: offset - prevOffset, dy: 0 };
}

export interface ThemePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  gridColor: string;
  hillFar: string;
  hillNear: string;
  solidFill: string;
  solidTop: string;
  solidShade: string;
  solidStroke: string;
  bridgeFill: string;
  mist: string;
  sunColor: string;
}

export const THEME_PALETTES: Record<LevelData['theme'], ThemePalette> = {
  sunset: {
    skyTop: '#24344D',
    skyMid: '#4A6382',
    skyBottom: '#E6B284',
    gridColor: 'rgba(255, 240, 220, 0.08)',
    hillFar: '#3A4C66',
    hillNear: '#2E3A4D',
    solidFill: '#473D3A',
    solidTop: '#D9773B',
    solidShade: '#2F2725',
    solidStroke: '#1E1918',
    bridgeFill: '#9B6A3A',
    mist: 'rgba(246, 204, 162, 0.22)',
    sunColor: '#FCD59C',
  },
  alpine: {
    skyTop: '#1E3A5F',
    skyMid: '#4D7EA8',
    skyBottom: '#CFE3F2',
    gridColor: 'rgba(220, 240, 255, 0.1)',
    hillFar: '#5D7B9D',
    hillNear: '#3B5675',
    solidFill: '#3B4859',
    solidTop: '#64A188',
    solidShade: '#27303C',
    solidStroke: '#171E26',
    bridgeFill: '#8B6D52',
    mist: 'rgba(218, 236, 248, 0.24)',
    sunColor: '#F8FAFC',
  },
  foundry: {
    skyTop: '#1F1E29',
    skyMid: '#473640',
    skyBottom: '#9D5B47',
    gridColor: 'rgba(251, 191, 36, 0.07)',
    hillFar: '#382B33',
    hillNear: '#2A2128',
    solidFill: '#3D373B',
    solidTop: '#C28238',
    solidShade: '#241F22',
    solidStroke: '#141113',
    bridgeFill: '#7C5A34',
    mist: 'rgba(219, 134, 83, 0.16)',
    sunColor: '#FDBA74',
  },
  blueprint: {
    skyTop: '#0F2544',
    skyMid: '#183C6E',
    skyBottom: '#24528F',
    gridColor: 'rgba(186, 224, 255, 0.14)',
    hillFar: '#163561',
    hillNear: '#122B4F',
    solidFill: '#1B3A63',
    solidTop: '#60A5FA',
    solidShade: '#102642',
    solidStroke: '#93C5FD',
    bridgeFill: '#2E66A8',
    mist: 'rgba(147, 197, 253, 0.14)',
    sunColor: '#DBEAFE',
  },
};
