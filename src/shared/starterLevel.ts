import type { LevelData } from './types.ts';

export const PRESET_COLORS = [
  '#F59E0B',
  '#3B82F6',
  '#10B981',
  '#F43F5E',
  '#A78BFA',
  '#14B8A6',
];

export function createStarterLevel(stage = 1): LevelData {
  const themes: LevelData['theme'][] = ['sunset', 'alpine', 'foundry', 'blueprint'];
  const theme = themes[(stage - 1) % themes.length];
  const worldWidth = 3400 + (stage - 1) * 400;
  const worldHeight = 900;

  if (stage === 1) {
    return {
      id: `stage-${stage}`,
      name: 'Skybridge Workshop',
      theme,
      worldWidth,
      worldHeight,
      spawnX: 120,
      spawnY: 540,
      platforms: [
        // Starting terrace
        { id: 'p-start', kind: 'solid', x: 40, y: 620, w: 320, h: 120, label: 'Spawn Deck', createdBy: 'Level Architect' },
        // Stepping stones
        { id: 'p-step1', kind: 'solid', x: 430, y: 560, w: 160, h: 36, createdBy: 'Level Architect' },
        { id: 'p-step2', kind: 'solid', x: 660, y: 490, w: 180, h: 36, createdBy: 'Level Architect' },
        // High bonus ledge
        { id: 'p-high1', kind: 'bridge', x: 480, y: 380, w: 200, h: 20, createdBy: 'Level Architect' },
        // Bounce launch pad
        { id: 'p-base1', kind: 'solid', x: 920, y: 590, w: 220, h: 100, createdBy: 'Level Architect' },
        { id: 'p-bounce1', kind: 'bounce', x: 1050, y: 572, w: 68, h: 18, createdBy: 'Gameplay Engineer' },
        // Upper terrace
        { id: 'p-upper1', kind: 'solid', x: 1220, y: 380, w: 260, h: 44, label: 'Drafting Overlook', createdBy: 'Level Architect' },
        // Moving shuttle
        { id: 'p-move1', kind: 'moving', x: 1560, y: 430, w: 140, h: 26, moveAxis: 'x', moveRange: 180, moveSpeed: 1.5, phase: 0, createdBy: 'Gameplay Engineer' },
        // Crumbling bridge challenge
        { id: 'p-mid', kind: 'solid', x: 1930, y: 520, w: 220, h: 120, label: 'Midpoint Pier', createdBy: 'Level Architect' },
        { id: 'p-crum1', kind: 'crumble', x: 2210, y: 480, w: 120, h: 26, createdBy: 'Level Architect' },
        { id: 'p-crum2', kind: 'crumble', x: 2390, y: 430, w: 120, h: 26, createdBy: 'Level Architect' },
        // Safety lower deck with bounce recovery
        { id: 'p-safety', kind: 'solid', x: 2240, y: 650, w: 240, h: 60, createdBy: 'QA & Balance Lead' },
        { id: 'p-bounce2', kind: 'bounce', x: 2400, y: 632, w: 64, h: 18, createdBy: 'QA & Balance Lead' },
        // Ascent tower with vertical lift
        { id: 'p-towerbase', kind: 'solid', x: 2590, y: 500, w: 220, h: 120, createdBy: 'Level Architect' },
        { id: 'p-lift1', kind: 'moving', x: 2870, y: 470, w: 120, h: 26, moveAxis: 'y', moveRange: 150, moveSpeed: 1.6, phase: 1.1, createdBy: 'Gameplay Engineer' },
        // Final goal plaza
        { id: 'p-goal', kind: 'solid', x: 3040, y: 360, w: 280, h: 140, label: 'Studio Portal', createdBy: 'Creative Director' },
      ],
      hazards: [
        { id: 'h-spike1', kind: 'spike', x: 960, y: 564, w: 60, h: 26, createdBy: 'Gameplay Engineer' },
        { id: 'h-lava1', kind: 'lava', x: 1520, y: 790, w: 380, h: 110, createdBy: 'Gameplay Engineer' },
        { id: 'h-wind1', kind: 'wind', x: 1160, y: 360, w: 60, h: 260, force: 960, createdBy: 'Gameplay Engineer' },
        { id: 'h-spike2', kind: 'spike', x: 2670, y: 474, w: 60, h: 26, createdBy: 'Gameplay Engineer' },
        { id: 'h-lava2', kind: 'lava', x: 2500, y: 790, w: 500, h: 110, createdBy: 'Gameplay Engineer' },
      ],
      enemies: [
        { id: 'e-walk1', kind: 'walker', x: 700, y: 454, w: 34, h: 36, originX: 700, originY: 454, patrolRange: 70, speed: 68, dir: 1, alive: true, createdBy: 'Gameplay Engineer' },
        { id: 'e-walk2', kind: 'walker', x: 1320, y: 344, w: 34, h: 36, originX: 1320, originY: 344, patrolRange: 95, speed: 80, dir: -1, alive: true, createdBy: 'Gameplay Engineer' },
        { id: 'e-fly1', kind: 'flyer', x: 1750, y: 300, w: 38, h: 30, originX: 1750, originY: 300, patrolRange: 130, speed: 92, dir: 1, alive: true, createdBy: 'Gameplay Engineer' },
        { id: 'e-fly2', kind: 'flyer', x: 2420, y: 310, w: 38, h: 30, originX: 2420, originY: 310, patrolRange: 140, speed: 100, dir: -1, alive: true, createdBy: 'Gameplay Engineer' },
      ],
      collectibles: [
        { id: 'c-1', x: 485, y: 515, collected: false, value: 100 },
        { id: 'c-2', x: 540, y: 335, collected: false, value: 150 },
        { id: 'c-3', x: 620, y: 335, collected: false, value: 150 },
        { id: 'c-4', x: 750, y: 440, collected: false, value: 100 },
        { id: 'c-5', x: 1084, y: 430, collected: false, value: 100 },
        { id: 'c-6', x: 1190, y: 330, collected: false, value: 150 },
        { id: 'c-7', x: 1350, y: 330, collected: false, value: 100 },
        { id: 'c-8', x: 1680, y: 370, collected: false, value: 150 },
        { id: 'c-9', x: 2270, y: 430, collected: false, value: 150 },
        { id: 'c-10', x: 2450, y: 380, collected: false, value: 150 },
        { id: 'c-11', x: 2930, y: 340, collected: false, value: 200 },
        { id: 'c-12', x: 3140, y: 310, collected: false, value: 200 },
      ],
      checkpoints: [
        { id: 'cp-1', x: 1255, y: 380, reached: false, label: 'Overlook' },
        { id: 'cp-2', x: 2030, y: 520, reached: false, label: 'Midpoint' },
      ],
      goal: { x: 3200, y: 266, w: 64, h: 94 },
    };
  }

  // Procedural stage 2+ generator with varied silhouettes and verticality
  const platforms: LevelData['platforms'] = [
    { id: `s${stage}-start`, kind: 'solid', x: 40, y: 620, w: 280, h: 120, label: `Stage ${stage} Dock`, createdBy: 'Creative Director' },
  ];
  const hazards: LevelData['hazards'] = [];
  const enemies: LevelData['enemies'] = [];
  const collectibles: LevelData['collectibles'] = [];
  const checkpoints: LevelData['checkpoints'] = [];

  let cursorX = 390;
  let cursorY = 560;
  const segments = 10 + stage;
  for (let i = 0; i < segments; i++) {
    const roll = (i * 37 + stage * 13) % 5;
    const width = roll === 0 ? 220 : roll === 1 ? 150 : 180;
    const deltaY = ((i % 2 === 0 ? -1 : 1) * (40 + ((i * 19 + stage * 11) % 70)));
    cursorY = Math.max(290, Math.min(620, cursorY + deltaY));

    if (roll === 0) {
      platforms.push({ id: `s${stage}-p${i}`, kind: 'solid', x: cursorX, y: cursorY, w: width, h: 48, createdBy: 'Level Architect' });
      if (i % 3 === 0) {
        hazards.push({ id: `s${stage}-sp${i}`, kind: 'spike', x: cursorX + 60, y: cursorY - 26, w: 60, h: 26, createdBy: 'Gameplay Engineer' });
      }
      enemies.push({
        id: `s${stage}-ew${i}`,
        kind: 'walker',
        x: cursorX + width * 0.5,
        y: cursorY - 36,
        w: 34,
        h: 36,
        originX: cursorX + width * 0.5,
        originY: cursorY - 36,
        patrolRange: Math.max(50, width * 0.35),
        speed: 75 + stage * 12,
        dir: i % 2 === 0 ? 1 : -1,
        alive: true,
        createdBy: 'Gameplay Engineer',
      });
    } else if (roll === 1) {
      platforms.push({
        id: `s${stage}-m${i}`,
        kind: 'moving',
        x: cursorX,
        y: cursorY,
        w: 136,
        h: 26,
        moveAxis: i % 2 === 0 ? 'x' : 'y',
        moveRange: 120 + (i % 3) * 25,
        moveSpeed: 1.5 + stage * 0.15,
        phase: i * 0.8,
        createdBy: 'Gameplay Engineer',
      });
      hazards.push({ id: `s${stage}-lv${i}`, kind: 'lava', x: cursorX - 20, y: 790, w: 280, h: 110, createdBy: 'Gameplay Engineer' });
    } else if (roll === 2) {
      platforms.push({ id: `s${stage}-c${i}`, kind: 'crumble', x: cursorX, y: cursorY, w: 128, h: 26, createdBy: 'Level Architect' });
      enemies.push({
        id: `s${stage}-ef${i}`,
        kind: 'flyer',
        x: cursorX + 60,
        y: cursorY - 120,
        w: 38,
        h: 30,
        originX: cursorX + 60,
        originY: cursorY - 120,
        patrolRange: 120,
        speed: 95 + stage * 14,
        dir: 1,
        alive: true,
        createdBy: 'Gameplay Engineer',
      });
    } else if (roll === 3) {
      platforms.push({ id: `s${stage}-bbase${i}`, kind: 'solid', x: cursorX, y: cursorY + 40, w: 170, h: 52, createdBy: 'Level Architect' });
      platforms.push({ id: `s${stage}-bp${i}`, kind: 'bounce', x: cursorX + 52, y: cursorY + 22, w: 66, h: 18, createdBy: 'Gameplay Engineer' });
      hazards.push({ id: `s${stage}-w${i}`, kind: 'wind', x: cursorX + 185, y: cursorY - 140, w: 58, h: 220, force: 960, createdBy: 'Gameplay Engineer' });
    } else {
      platforms.push({ id: `s${stage}-br${i}`, kind: 'bridge', x: cursorX, y: cursorY, w: 190, h: 22, createdBy: 'Level Architect' });
    }

    collectibles.push({
      id: `s${stage}-col${i}a`,
      x: cursorX + width * 0.35,
      y: cursorY - 52,
      collected: false,
      value: 100 + stage * 25,
    });
    if (i % 2 === 0) {
      collectibles.push({
        id: `s${stage}-col${i}b`,
        x: cursorX + width * 0.7,
        y: cursorY - 82,
        collected: false,
        value: 150 + stage * 25,
      });
    }

    if (i === Math.floor(segments / 3) || i === Math.floor((segments * 2) / 3)) {
      checkpoints.push({
        id: `s${stage}-cp${i}`,
        x: cursorX + width * 0.5,
        y: cursorY,
        reached: false,
        label: `Sector ${Math.floor(i / 3) + 1}`,
      });
    }

    cursorX += width + 95 + ((i * 23) % 50);
  }

  const finalX = cursorX + 20;
  platforms.push({ id: `s${stage}-goal`, kind: 'solid', x: finalX, y: 400, w: 280, h: 120, label: 'Portal Deck', createdBy: 'Creative Director' });

  return {
    id: `stage-${stage}`,
    name: ['Skybridge Workshop', 'Alpine Relay', 'Brass Foundry', 'Blueprint Spire'][(stage - 1) % 4] + (stage > 4 ? ` ${stage}` : ''),
    theme,
    worldWidth: Math.max(worldWidth, finalX + 380),
    worldHeight,
    spawnX: 120,
    spawnY: 540,
    platforms,
    hazards,
    enemies,
    collectibles,
    checkpoints,
    goal: { x: finalX + 160, y: 306, w: 64, h: 94 },
  };
}
