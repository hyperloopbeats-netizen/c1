import * as THREE from 'three';
import type { BiomePalette, BuildingKind } from '../shared/realmTypes.ts';
import {
  createAsphaltRoadTexture,
  createAwningTexture,
  createConcretePanelTexture,
  createCondoFacadeTextures,
  createContactShadowTexture,
  createStoneTexture,
  createTimberTexture,
} from './proceduralTextures.ts';

export interface BuildingMaterialPack {
  stone: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  condoFacade: THREE.MeshStandardMaterial;
  asphaltRoad: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  slate: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  timber: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  wheat: THREE.MeshStandardMaterial;
  darkIron: THREE.MeshStandardMaterial;
  awning: THREE.MeshStandardMaterial;
  shadowPlaneMat: THREE.MeshBasicMaterial;
  crystal: THREE.MeshStandardMaterial;
  oreGlow: THREE.MeshStandardMaterial;
  forgeGlow: THREE.MeshStandardMaterial;
  interiorFloor: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  foliageAccent: THREE.MeshStandardMaterial;
  turbineWhite: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createBuildingMaterialPack(
  palette: BiomePalette,
  bannerColor: string,
  maxAniso = 4
): BuildingMaterialPack {
  const stoneTex = createStoneTexture(palette.stoneWall, palette.stoneTrim, maxAniso);
  const concreteTex = createConcretePanelTexture('#E8E6DF', maxAniso);
  const condoTex = createCondoFacadeTextures(maxAniso);
  const asphaltTex = createAsphaltRoadTexture(maxAniso);
  const timberTex = createTimberTexture('#865938', maxAniso);
  const awningTex = createAwningTexture(bannerColor, maxAniso);
  const shadowTex = createContactShadowTexture();

  const stone = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.84, metalness: 0.05 });
  const concrete = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.72, metalness: 0.06 });
  const condoFacade = new THREE.MeshStandardMaterial({
    map: condoTex.map,
    emissive: '#FFDCA0',
    emissiveMap: condoTex.emissiveMap,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.52,
  });
  const asphaltRoad = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.86,
    metalness: 0.06,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const trim = new THREE.MeshStandardMaterial({ color: '#6E7480', roughness: 0.62, metalness: 0.16 });
  const plaster = new THREE.MeshStandardMaterial({ map: concreteTex, color: '#F3F1EA', roughness: 0.68, metalness: 0.04 });
  const slate = new THREE.MeshStandardMaterial({ color: '#2B3444', roughness: 0.38, metalness: 0.62 });
  const glass = new THREE.MeshStandardMaterial({
    color: '#88C5E8',
    emissive: '#F6BE65',
    emissiveIntensity: 0.18,
    roughness: 0.08,
    metalness: 0.72,
    transparent: true,
    opacity: 0.78,
  });
  const timber = new THREE.MeshStandardMaterial({ map: timberTex, roughness: 0.76, metalness: 0.06 });
  const roof = new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.42, metalness: 0.28 });
  const brass = new THREE.MeshStandardMaterial({ color: '#E2AF4A', roughness: 0.22, metalness: 0.9 });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: '#FFE9B5',
    emissive: '#F59E0B',
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.1,
  });
  const wheat = new THREE.MeshStandardMaterial({ color: '#D3B052', roughness: 0.9, metalness: 0.0 });
  const darkIron = new THREE.MeshStandardMaterial({ color: '#1F2530', roughness: 0.36, metalness: 0.85 });
  const awning = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.68, metalness: 0.05 });
  const shadowPlaneMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const crystal = new THREE.MeshStandardMaterial({
    color: '#7DD3FC',
    emissive: '#0EA5E9',
    emissiveIntensity: 1.2,
    roughness: 0.1,
    metalness: 0.42,
  });
  const oreGlow = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    emissive: '#38BDF8',
    emissiveIntensity: 0.42,
    roughness: 0.32,
    metalness: 0.82,
  });
  const forgeGlow = new THREE.MeshStandardMaterial({
    color: '#FB923C',
    emissive: '#EA580C',
    emissiveIntensity: 1.25,
    roughness: 0.26,
  });
  const interiorFloor = new THREE.MeshStandardMaterial({
    color: '#B89268',
    roughness: 0.78,
    metalness: 0.04,
  });
  const fabric = new THREE.MeshStandardMaterial({
    color: '#F3EFE4',
    roughness: 0.88,
    metalness: 0.0,
  });
  const foliageAccent = new THREE.MeshStandardMaterial({
    color: palette.treeSecondary,
    roughness: 0.82,
    metalness: 0.02,
  });
  const turbineWhite = new THREE.MeshStandardMaterial({
    color: '#F1F5F9',
    roughness: 0.28,
    metalness: 0.32,
  });

  return {
    stone,
    concrete,
    condoFacade,
    asphaltRoad,
    trim,
    plaster,
    slate,
    glass,
    timber,
    roof,
    brass,
    windowGlow,
    wheat,
    darkIron,
    awning,
    shadowPlaneMat,
    crystal,
    oreGlow,
    forgeGlow,
    interiorFloor,
    fabric,
    foliageAccent,
    turbineWhite,
    dispose: () => {
      stoneTex.dispose();
      concreteTex.dispose();
      condoTex.map.dispose();
      condoTex.emissiveMap.dispose();
      asphaltTex.dispose();
      timberTex.dispose();
      awningTex.dispose();
      shadowTex.dispose();
      stone.dispose();
      concrete.dispose();
      condoFacade.dispose();
      asphaltRoad.dispose();
      trim.dispose();
      plaster.dispose();
      slate.dispose();
      glass.dispose();
      timber.dispose();
      roof.dispose();
      brass.dispose();
      windowGlow.dispose();
      wheat.dispose();
      darkIron.dispose();
      awning.dispose();
      shadowPlaneMat.dispose();
      crystal.dispose();
      oreGlow.dispose();
      forgeGlow.dispose();
      interiorFloor.dispose();
      fabric.dispose();
      foliageAccent.dispose();
      turbineWhite.dispose();
    },
  };
}

function addShadowDisc(group: THREE.Group, radius: number, mats: BuildingMaterialPack): void {
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.35, radius * 2.35), mats.shadowPlaneMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.06;
  disc.renderOrder = 1;
  group.add(disc);
}

function enableShadows(group: THREE.Group): void {
  group.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.isMesh && m.material !== undefined) {
      if (m.geometry instanceof THREE.PlaneGeometry) return;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

export interface AnimatedPart {
  obj: THREE.Object3D;
  kind: 'windmill' | 'saw' | 'flag' | 'ringX' | 'ringY' | 'bob' | 'crane' | 'flame' | 'smoke';
  phase: number;
}

export interface InteriorWaypointMeta {
  floorY: number;
  loftY: number;
  doorLocal: { x: number; z: number };
  centerLocal: { x: number; z: number };
  deskLocal: { x: number; y: number; z: number; faceYaw: number };
  sofaLocal?: { x: number; y: number; z: number; faceYaw: number };
  kitchenLocal?: { x: number; y: number; z: number; faceYaw: number };
  courtyardLocal?: { x: number; y: number; z: number; faceYaw: number };
  bedLocal: { x: number; y: number; z: number };
  stairBottomLocal: { x: number; y: number; z: number };
  stairTopLocal: { x: number; y: number; z: number };
  chatSpotsLocal: Array<{ x: number; y: number; z: number }>;
}

export interface BuiltStructure {
  group: THREE.Group;
  anims: AnimatedPart[];
  doorPivot?: THREE.Object3D;
  roofGroup?: THREE.Group;
  interior?: InteriorWaypointMeta;
}

function addAreaRug(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  mats: BuildingMaterialPack
): void {
  const rug = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), mats.fabric);
  rug.position.set(x, y + 0.015, z);
  parent.add(rug);
  const border = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.03, d * 0.84), mats.concrete);
  border.position.set(x, y + 0.018, z);
  parent.add(border);
}

function addIndoorPlant(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack,
  scale = 1
): void {
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.12 * scale, 0.28 * scale, 8),
    mats.plaster
  );
  pot.position.set(x, y + 0.14 * scale, z);
  parent.add(pot);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03 * scale, 0.04 * scale, 0.24 * scale, 6),
    mats.timber
  );
  stem.position.set(x, y + 0.34 * scale, z);
  parent.add(stem);
  const crown = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.24 * scale, 0),
    mats.foliageAccent
  );
  crown.position.set(x, y + 0.56 * scale, z);
  parent.add(crown);
}

function addDeskAndChair(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack
): void {
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.62), mats.timber);
  deskTop.position.set(x, y + 0.56, z);
  parent.add(deskTop);
  for (const [lx, lz] of [
    [-0.5, -0.24],
    [0.5, -0.24],
    [-0.5, 0.24],
    [0.5, 0.24],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), mats.slate);
    leg.position.set(x + lx, y + 0.28, z + lz);
    parent.add(leg);
  }
  // Dual monitor workstation + glowing screen + keyboard
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.06), mats.slate);
  stand.position.set(x - 0.14, y + 0.64, z - 0.16);
  parent.add(stand);
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.03), mats.windowGlow);
  monitor.position.set(x - 0.14, y + 0.78, z - 0.16);
  parent.add(monitor);
  const sideMonitor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.03), mats.crystal);
  sideMonitor.position.set(x + 0.24, y + 0.75, z - 0.12);
  sideMonitor.rotation.y = -0.3;
  parent.add(sideMonitor);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.12), mats.slate);
  kb.position.set(x - 0.1, y + 0.615, z + 0.08);
  parent.add(kb);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.08, 8), mats.roof);
  mug.position.set(x + 0.36, y + 0.64, z + 0.12);
  parent.add(mug);

  // Ergonomic chair
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 6), mats.darkIron);
  pole.position.set(x, y + 0.16, z + 0.46);
  parent.add(pole);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.42), mats.slate);
  seat.position.set(x, y + 0.34, z + 0.46);
  parent.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.06), mats.roof);
  back.position.set(x, y + 0.6, z + 0.64);
  parent.add(back);
}

function addSofaAndTV(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack,
  compact = false
): void {
  const s = compact ? 0.76 : 1;
  addAreaRug(parent, x, y, z + 0.18 * s, 1.95 * s, 1.45 * s, mats);

  // Modern sectional sofa facing -Z toward media wall TV
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7 * s, 0.24 * s, 0.7 * s), mats.slate);
  base.position.set(x, y + 0.12 * s, z + 0.46 * s);
  parent.add(base);
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(1.56 * s, 0.14 * s, 0.62 * s), mats.fabric);
  seatCushion.position.set(x, y + 0.31 * s, z + 0.44 * s);
  parent.add(seatCushion);
  const backRest = new THREE.Mesh(new THREE.BoxGeometry(1.7 * s, 0.42 * s, 0.18 * s), mats.roof);
  backRest.position.set(x, y + 0.46 * s, z + 0.74 * s);
  parent.add(backRest);
  for (const ax of [-0.79 * s, 0.79 * s]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 0.32 * s, 0.68 * s), mats.roof);
    arm.position.set(x + ax, y + 0.36 * s, z + 0.46 * s);
    parent.add(arm);
  }

  // Coffee table with tray
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.95 * s, 0.22 * s, 0.48 * s), mats.timber);
  table.position.set(x, y + 0.16 * s, z - 0.18 * s);
  parent.add(table);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, 0.04 * s, 0.24 * s), mats.brass);
  tray.position.set(x + 0.12 * s, y + 0.29 * s, z - 0.18 * s);
  parent.add(tray);

  // Low console + glowing wall TV screen
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(1.45 * s, 0.28 * s, 0.32 * s), mats.timber);
  consoleBox.position.set(x, y + 0.14 * s, z - 0.72 * s);
  parent.add(consoleBox);
  const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16 * s, 0.62 * s, 0.06 * s), mats.darkIron);
  tvFrame.position.set(x, y + 0.66 * s, z - 0.76 * s);
  parent.add(tvFrame);
  const tvScreen = new THREE.Mesh(new THREE.BoxGeometry(1.06 * s, 0.52 * s, 0.07 * s), mats.crystal);
  tvScreen.position.set(x, y + 0.66 * s, z - 0.74 * s);
  parent.add(tvScreen);
}

function addKitchenette(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack,
  compact = false
): void {
  const s = compact ? 0.78 : 1;
  // Counter cabinet + quartz top
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75 * s, 0.56 * s, 0.58 * s), mats.slate);
  cab.position.set(x, y + 0.28 * s, z);
  parent.add(cab);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.82 * s, 0.08 * s, 0.64 * s), mats.plaster);
  counter.position.set(x, y + 0.6 * s, z);
  parent.add(counter);
  // Range burners / sink basin
  const stove = new THREE.Mesh(new THREE.BoxGeometry(0.46 * s, 0.04 * s, 0.38 * s), mats.darkIron);
  stove.position.set(x - 0.42 * s, y + 0.65 * s, z);
  parent.add(stove);
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.4 * s, 0.04 * s, 0.34 * s), mats.crystal);
  sink.position.set(x + 0.32 * s, y + 0.65 * s, z);
  parent.add(sink);
  // Coffee maker
  const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.22 * s, 0.2 * s), mats.brass);
  espresso.position.set(x + 0.7 * s, y + 0.75 * s, z - 0.08 * s);
  parent.add(espresso);
  // Tall stainless fridge
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.62 * s, 1.38 * s, 0.58 * s), mats.turbineWhite);
  fridge.position.set(x - 1.24 * s, y + 0.69 * s, z);
  parent.add(fridge);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, 0.38 * s, 0.06 * s), mats.brass);
  handle.position.set(x - 0.99 * s, y + 0.86 * s, z + 0.3 * s);
  parent.add(handle);
}

function addBed(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack
): void {
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 1.54), mats.timber);
  frame.position.set(x, y + 0.12, z);
  parent.add(frame);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.64, 0.12), mats.slate);
  headboard.position.set(x, y + 0.42, z - 0.74);
  parent.add(headboard);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.17, 1.42), mats.fabric);
  mattress.position.set(x, y + 0.29, z);
  parent.add(mattress);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.86), mats.roof);
  blanket.position.set(x, y + 0.38, z + 0.22);
  parent.add(blanket);
  const pillowL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.28), mats.plaster);
  pillowL.position.set(x - 0.21, y + 0.4, z - 0.5);
  parent.add(pillowL);
  const pillowR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.28), mats.plaster);
  pillowR.position.set(x + 0.21, y + 0.4, z - 0.5);
  parent.add(pillowR);
  // Nightstand & warm bedside lamp
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.36), mats.timber);
  stand.position.set(x + 0.72, y + 0.16, z - 0.56);
  parent.add(stand);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.18, 8), mats.windowGlow);
  lampShade.position.set(x + 0.72, y + 0.46, z - 0.56);
  parent.add(lampShade);
}

function addStaircase(
  parent: THREE.Group,
  x: number,
  y0: number,
  z0: number,
  y1: number,
  z1: number,
  steps: number,
  width: number,
  mats: BuildingMaterialPack
): void {
  for (let i = 0; i < steps; i++) {
    const t = i / Math.max(1, steps - 1);
    const step = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, (Math.abs(z1 - z0) / steps) + 0.12), mats.timber);
    step.position.set(x, y0 + (y1 - y0) * t + 0.05, z0 + (z1 - z0) * t);
    parent.add(step);
  }
  const railLen = Math.hypot(z1 - z0, y1 - y0);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, railLen), mats.brass);
  rail.position.set(x + width * 0.5, (y0 + y1) * 0.5 + 0.48, (z0 + z1) * 0.5);
  rail.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
  parent.add(rail);
}

function buildHingedDoor(
  width: number,
  height: number,
  hingeX: number,
  hingeY: number,
  hingeZ: number,
  mats: BuildingMaterialPack
): THREE.Object3D {
  const pivot = new THREE.Group();
  pivot.position.set(hingeX, hingeY, hingeZ);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.09), mats.timber);
  leaf.position.set(width * 0.5, height * 0.5, 0);
  pivot.add(leaf);
  const pane = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, height * 0.44, 0.11), mats.glass);
  pane.position.set(width * 0.5, height * 0.62, 0);
  pivot.add(pane);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mats.brass);
  knob.position.set(width * 0.84, height * 0.46, 0.09);
  pivot.add(knob);
  return pivot;
}

function addPlanterBox(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  mats: BuildingMaterialPack
): void {
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), mats.slate);
  box.position.set(x, y + 0.14, z);
  parent.add(box);
  const hedge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.34, d * 0.82), mats.foliageAccent);
  hedge.position.set(x, y + 0.42, z);
  parent.add(hedge);
}

export function buildCastleStructure(
  kind: BuildingKind,
  level: number,
  mats: BuildingMaterialPack,
  phase = 0
): BuiltStructure {
  const group = new THREE.Group();
  const anims: AnimatedPart[] = [];
  const scaleBump = 1 + (level - 1) * 0.06;
  let doorPivot: THREE.Object3D | undefined;
  let roofGroup: THREE.Group | undefined;
  let interior: InteriorWaypointMeta | undefined;

  if (kind === 'keep') {
    // ── MAYOR'S RESIDENCE: Large 2-story super-modern glass condo home with expansive courtyard ──
    addShadowDisc(group, 8.1, mats);
    const floorY = 0.52;
    const loftY = 3.55;

    // ── EXPANSIVE FRONT COURTYARD (z = +2.3 .. +7.2, width = 12.6m) ──
    const courtyardBase = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.38, 12.0), mats.concrete);
    courtyardBase.position.set(0, 0.19, 1.2);
    group.add(courtyardBase);
    const courtDeck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.06, 5.2), mats.interiorFloor);
    courtDeck.position.set(0, 0.41, 4.6);
    group.add(courtDeck);

    // Glistening shallow reflecting pool with stone coping in the left courtyard
    const poolCoping = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.14, 2.8), mats.plaster);
    poolCoping.position.set(-2.9, 0.44, 4.65);
    group.add(poolCoping);
    const poolWater = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.16, 2.3), mats.crystal);
    poolWater.position.set(-2.9, 0.46, 4.65);
    group.add(poolWater);

    // Courtyard timber pergola lounge + outdoor sofa on the right
    for (const [px, pz] of [
      [1.7, 3.4],
      [4.5, 3.4],
      [1.7, 5.8],
      [4.5, 5.8],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.15, 0.16), mats.slate);
      post.position.set(px, 1.48, pz);
      group.add(post);
    }
    for (let s = 0; s < 5; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.09, 0.22), mats.timber);
      slat.position.set(3.1, 2.58, 3.45 + s * 0.56);
      group.add(slat);
    }
    const outdoorSofa = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 0.72), mats.fabric);
    outdoorSofa.position.set(3.1, 0.62, 5.15);
    group.add(outdoorSofa);
    const outdoorBack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.4, 0.16), mats.roof);
    outdoorBack.position.set(3.1, 0.84, 5.45);
    group.add(outdoorBack);
    const fireTable = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 0.56), mats.slate);
    fireTable.position.set(3.1, 0.56, 4.1);
    group.add(fireTable);
    const fireGlow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.2), mats.forgeGlow);
    fireGlow.position.set(3.1, 0.71, 4.1);
    group.add(fireGlow);

    // Low sleek architectural courtyard perimeter wall with open central entry gate (+Z)
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.68, 0.28), mats.plaster);
    wallL.position.set(-4.1, 0.7, 7.05);
    group.add(wallL);
    const wallR = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.68, 0.28), mats.plaster);
    wallR.position.set(4.1, 0.7, 7.05);
    group.add(wallR);
    const sideWallL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 5.2), mats.plaster);
    sideWallL.position.set(-6.15, 0.7, 4.55);
    group.add(sideWallL);
    const sideWallR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 5.2), mats.plaster);
    sideWallR.position.set(6.15, 0.7, 4.55);
    group.add(sideWallR);
    addPlanterBox(group, -3.4, 0.42, 6.55, 2.8, 0.68, mats);
    addPlanterBox(group, 3.4, 0.42, 6.55, 2.8, 0.68, mats);
    addIndoorPlant(group, -5.3, 0.42, 3.3, mats, 1.35);
    addIndoorPlant(group, 5.3, 0.42, 3.3, mats, 1.35);

    // ── MAIN 2-STORY SUPER-MODERN GLASS CONDO RESIDENCE (z = -4.3 .. +2.2) ──
    const houseFloor = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.14, 6.5), mats.interiorFloor);
    houseFloor.position.set(0, floorY, -1.05);
    group.add(houseFloor);

    // Architectural concrete back & minimal structural corner blades (maximizing huge glass panels!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.4, 2.95, 0.28), mats.concrete);
    backWall.position.set(0, floorY + 1.48, -4.18);
    group.add(backWall);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.45, 0.34), mats.glass);
    backGlass.position.set(0, floorY + 1.48, -4.18);
    group.add(backGlass);

    // Left & right massive floor-to-ceiling glass curtain walls with slim dark mullions
    for (const sx of [-5.12, 5.12]) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.9, 6.2), mats.glass);
      pane.position.set(sx, floorY + 1.48, -1.05);
      group.add(pane);
      for (const mz of [-4.15, -2.1, -0.05, 2.1]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.0, 0.12), mats.slate);
        mullion.position.set(sx, floorY + 1.5, mz);
        group.add(mullion);
      }
    }

    // Front huge floor-to-ceiling glass facade flanking the double glass sliding door
    const frontGlassL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.9, 0.12), mats.glass);
    frontGlassL.position.set(-3.1, floorY + 1.48, 2.12);
    group.add(frontGlassL);
    const frontGlassR = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.9, 0.12), mats.glass);
    frontGlassR.position.set(3.1, floorY + 1.48, 2.12);
    group.add(frontGlassR);
    for (const mx of [-4.9, -3.0, -1.2, 1.2, 3.0, 4.9]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.98, 0.2), mats.slate);
      mullion.position.set(mx, floorY + 1.5, 2.12);
      group.add(mullion);
    }

    // Entry hinged double-height glass-framed oak door opening directly to the courtyard
    doorPivot = buildHingedDoor(2.1, 2.55, -1.05, floorY, 2.18, mats);
    group.add(doorPivot);

    // Grand Floor-1 Interior: Living Room Sofa + TV, Modern Kitchenette + Fridge, Executive Desk, Plants
    addSofaAndTV(group, -2.7, floorY, -1.5, mats);
    addKitchenette(group, 2.65, floorY, -3.25, mats);
    addDeskAndChair(group, 2.8, floorY, 0.25, mats);
    addIndoorPlant(group, -4.45, floorY, 1.25, mats, 1.1);
    addIndoorPlant(group, 4.45, floorY, -0.5, mats, 1.0);

    // ── BOLD CANTILEVERED 2ND STORY FLOOR SLAB & GLASS BALCONY ──
    const level2Slab = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.3, 7.6), mats.concrete);
    level2Slab.position.set(0, loftY - 0.1, -0.75);
    group.add(level2Slab);
    const level2TimberSoffit = new THREE.Mesh(new THREE.BoxGeometry(11.1, 0.08, 7.2), mats.timber);
    level2TimberSoffit.position.set(0, loftY - 0.26, -0.75);
    group.add(level2TimberSoffit);
    const balcGlassFront = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.65, 0.06), mats.glass);
    balcGlassFront.position.set(0, loftY + 0.36, 2.98);
    group.add(balcGlassFront);

    // Open double-height master loft interior on Floor 2
    addBed(group, -2.9, loftY + 0.06, -2.25, mats);
    addDeskAndChair(group, 2.6, loftY + 0.06, -2.15, mats);
    addAreaRug(group, 0.2, loftY + 0.06, -1.2, 2.6, 1.6, mats);
    addIndoorPlant(group, 4.5, loftY + 0.06, 2.2, mats, 1.15);

    // Floating staircase with brass handrail linking Floor 1 and Floor 2
    addStaircase(group, -0.1, floorY, 1.2, loftY + 0.06, -2.35, 11, 1.18, mats);

    // Detachable 2nd-story glass enclosure & cantilevered flat super-modern roof slab
    roofGroup = new THREE.Group();
    const uGlassFront = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.65, 0.12), mats.glass);
    uGlassFront.position.set(0, loftY + 1.38, 1.65);
    roofGroup.add(uGlassFront);
    const uGlassBack = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.65, 0.12), mats.glass);
    uGlassBack.position.set(0, loftY + 1.38, -3.95);
    roofGroup.add(uGlassBack);
    for (const sx of [-5.25, 5.25]) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.65, 5.6), mats.glass);
      sidePanel.position.set(sx, loftY + 1.38, -1.15);
      roofGroup.add(sidePanel);
    }
    for (const mx of [-5.2, -2.6, 0, 2.6, 5.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.16), mats.slate);
      col.position.set(mx, loftY + 1.4, 1.65);
      roofGroup.add(col);
    }

    // Cantilevered flat architectural roof slab with warm brass fascia & rooftop planters
    const flatRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.34, 8.2), mats.slate);
    flatRoof.position.set(0, loftY + 2.82, -0.7);
    roofGroup.add(flatRoof);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(12.34, 0.08, 8.34), mats.brass);
    fascia.position.set(0, loftY + 2.98, -0.7);
    roofGroup.add(fascia);
    addPlanterBox(roofGroup, -3.8, loftY + 3.0, 2.1, 2.4, 1.0, mats);
    addPlanterBox(roofGroup, 3.8, loftY + 3.0, 2.1, 2.4, 1.0, mats);
    // Solar array on top of the flat modern roof
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 1.15), mats.slate);
      sp.position.set(-2.6 + i * 2.6, loftY + 3.22, -2.2);
      sp.rotation.x = 0.22;
      roofGroup.add(sp);
    }
    const flagpole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), mats.brass);
    flagpole.position.set(0, loftY + 4.05, 2.3);
    roofGroup.add(flagpole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.65, 0.05), mats.roof);
    flag.position.set(0.72, loftY + 4.65, 2.3);
    roofGroup.add(flag);
    anims.push({ obj: flag, kind: 'flag', phase });
    group.add(roofGroup);

    interior = {
      floorY,
      loftY: loftY + 0.06,
      doorLocal: { x: 0, z: 1.75 },
      centerLocal: { x: 0, z: 0.25 },
      deskLocal: { x: 2.8, y: floorY, z: 0.72, faceYaw: Math.PI },
      sofaLocal: { x: -2.7, y: floorY, z: -1.1, faceYaw: Math.PI },
      kitchenLocal: { x: 2.65, y: floorY, z: -2.65, faceYaw: Math.PI },
      courtyardLocal: { x: 3.1, y: 0.42, z: 4.75, faceYaw: -Math.PI * 0.15 },
      bedLocal: { x: -2.9, y: loftY + 0.06, z: -2.2 },
      stairBottomLocal: { x: -0.1, y: floorY, z: 1.2 },
      stairTopLocal: { x: -0.1, y: loftY + 0.06, z: -2.4 },
      chatSpotsLocal: [
        { x: -1.4, y: floorY, z: 0.9 },
        { x: 1.5, y: floorY, z: 0.9 },
        { x: -1.8, y: 0.42, z: 5.5 },
      ],
    };
  } else if (kind === 'house') {
    // ── MODERN NORDIC VILLA (hollow interior, panoramic glass, timber louvers, loft bed) ──
    addShadowDisc(group, 2.6, mats);
    const floorY = 0.42;
    const loftY = 1.98;
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.44, 3.3), mats.trim);
    base.position.y = 0.18;
    group.add(base);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 2.9), mats.interiorFloor);
    floor.position.y = floorY;
    group.add(floor);

    const bW = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 0.18), mats.plaster);
    bW.position.set(0, floorY + 1.2, -1.38);
    group.add(bW);
    const lW = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 2.9), mats.plaster);
    lW.position.set(-1.62, floorY + 1.2, 0);
    group.add(lW);
    const rW = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 2.9), mats.plaster);
    rW.position.set(1.62, floorY + 1.2, 0);
    group.add(rW);
    // Warm timber slat accent wall panel + panoramic side glass
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.55, 1.5), mats.glass);
    sideGlass.position.set(1.62, floorY + 1.1, -0.2);
    group.add(sideGlass);
    const fL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.4, 0.18), mats.timber);
    fL.position.set(-1.1, floorY + 1.2, 1.38);
    group.add(fL);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.4, 0.18), mats.glass);
    fR.position.set(1.1, floorY + 1.2, 1.38);
    group.add(fR);
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.18), mats.slate);
    fTop.position.set(0, floorY + 1.98, 1.38);
    group.add(fTop);
    const porchEave = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.12, 0.9), mats.slate);
    porchEave.position.set(0, floorY + 1.95, 1.78);
    group.add(porchEave);
    addPlanterBox(group, 1.2, 0.4, 1.85, 0.95, 0.35, mats);

    doorPivot = buildHingedDoor(0.95, 1.55, -0.47, floorY, 1.44, mats);
    group.add(doorPivot);

    addDeskAndChair(group, 0.95, floorY, -0.58, mats);
    addSofaAndTV(group, -0.25, floorY, 0.25, mats, true);
    addIndoorPlant(group, 1.32, floorY, 0.95, mats, 0.75);
    const loftDeck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.35), mats.interiorFloor);
    loftDeck.position.set(0, loftY, -0.78);
    group.add(loftDeck);
    addBed(group, 0.85, loftY + 0.06, -0.82, mats);
    addStaircase(group, -1.0, floorY, 0.9, loftY + 0.06, -0.42, 7, 0.65, mats);

    roofGroup = new THREE.Group();
    const rSlab1 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.18, 2.2), mats.slate);
    rSlab1.position.set(0, floorY + 2.8, -0.85);
    rSlab1.rotation.x = 0.34;
    roofGroup.add(rSlab1);
    const rSlab2 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.18, 2.2), mats.slate);
    rSlab2.position.set(0, floorY + 2.8, 0.85);
    rSlab2.rotation.x = -0.34;
    roofGroup.add(rSlab2);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.14, 0.22), mats.brass);
    ridge.position.set(0, floorY + 3.16, 0);
    roofGroup.add(ridge);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.46), mats.slate);
    chimney.position.set(-1.1, floorY + 3.45, -0.5);
    roofGroup.add(chimney);
    group.add(roofGroup);

    interior = {
      floorY,
      loftY: loftY + 0.06,
      doorLocal: { x: 0, z: 1.05 },
      centerLocal: { x: 0, z: 0.4 },
      deskLocal: { x: 0.95, y: floorY, z: -0.1, faceYaw: Math.PI },
      sofaLocal: { x: -0.25, y: floorY, z: 0.56, faceYaw: Math.PI },
      bedLocal: { x: 0.85, y: loftY + 0.06, z: -0.78 },
      stairBottomLocal: { x: -1.0, y: floorY, z: 0.9 },
      stairTopLocal: { x: -1.0, y: loftY + 0.06, z: -0.45 },
      chatSpotsLocal: [
        { x: -0.5, y: floorY, z: 0.45 },
        { x: 0.55, y: floorY, z: 0.45 },
      ],
    };
  } else if (kind === 'quarters') {
    // ── MODERN TWO-STORY RESIDENTIAL APARTMENT LOFT (balconies, glass facade, bunks, study desk) ──
    addShadowDisc(group, 3.3, mats);
    const floorY = 0.45;
    const loftY = 2.42;
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.46, 4.0), mats.trim);
    base.position.y = 0.2;
    group.add(base);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.06, 3.5), mats.interiorFloor);
    floor.position.y = floorY;
    group.add(floor);

    const bW = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.7, 0.2), mats.plaster);
    bW.position.set(0, floorY + 1.85, -1.68);
    group.add(bW);
    const lW = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.7, 3.5), mats.plaster);
    lW.position.set(-2.18, floorY + 1.85, 0);
    group.add(lW);
    const rW = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.7, 3.5), mats.plaster);
    rW.position.set(2.18, floorY + 1.85, 0);
    group.add(rW);

    const fL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.7, 0.2), mats.timber);
    fL.position.set(-1.45, floorY + 1.85, 1.68);
    group.add(fL);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.7, 0.2), mats.plaster);
    fR.position.set(1.45, floorY + 1.85, 1.68);
    group.add(fR);
    const fGlassR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.7, 0.25), mats.glass);
    fGlassR.position.set(1.45, floorY + 1.9, 1.68);
    group.add(fGlassR);
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.05, 0.2), mats.glass);
    fTop.position.set(0, floorY + 2.68, 1.68);
    group.add(fTop);

    // Cantilevered 2nd-floor balcony deck with glass railing
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.14, 0.85), mats.slate);
    balcony.position.set(0, loftY - 0.1, 2.02);
    group.add(balcony);
    const balcGlass = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.45, 0.06), mats.glass);
    balcGlass.position.set(0, loftY + 0.18, 2.42);
    group.add(balcGlass);

    doorPivot = buildHingedDoor(1.05, 1.62, -0.52, floorY, 1.74, mats);
    group.add(doorPivot);

    addDeskAndChair(group, 1.15, floorY, -0.95, mats);
    addKitchenette(group, -0.25, floorY, -1.25, mats, true);
    addSofaAndTV(group, 0.85, floorY, 0.6, mats, true);
    addIndoorPlant(group, 1.85, floorY, 1.25, mats, 0.82);

    const loftDeck = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.14, 1.75), mats.interiorFloor);
    loftDeck.position.set(0, loftY, -0.82);
    group.add(loftDeck);
    addBed(group, -1.25, loftY + 0.08, -0.92, mats);
    addBed(group, 1.25, loftY + 0.08, -0.92, mats);
    addStaircase(group, -1.3, floorY, 1.15, loftY + 0.08, -0.35, 9, 0.72, mats);

    roofGroup = new THREE.Group();
    const rSlab = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.26, 4.35), mats.slate);
    rSlab.position.y = floorY + 3.85;
    roofGroup.add(rSlab);
    const rTrim = new THREE.Mesh(new THREE.BoxGeometry(5.45, 0.08, 4.45), mats.brass);
    rTrim.position.y = floorY + 4.02;
    roofGroup.add(rTrim);
    addPlanterBox(roofGroup, -1.3, floorY + 4.04, -0.8, 1.8, 1.1, mats);
    addPlanterBox(roofGroup, 1.3, floorY + 4.04, 0.7, 1.8, 1.1, mats);
    group.add(roofGroup);

    interior = {
      floorY,
      loftY: loftY + 0.08,
      doorLocal: { x: 0, z: 1.32 },
      centerLocal: { x: 0, z: 0.5 },
      deskLocal: { x: 1.15, y: floorY, z: -0.45, faceYaw: Math.PI },
      sofaLocal: { x: 0.85, y: floorY, z: 0.92, faceYaw: Math.PI },
      kitchenLocal: { x: -0.25, y: floorY, z: -0.78, faceYaw: Math.PI },
      bedLocal: { x: -1.25, y: loftY + 0.08, z: -0.9 },
      stairBottomLocal: { x: -1.3, y: floorY, z: 1.15 },
      stairTopLocal: { x: -1.3, y: loftY + 0.08, z: -0.35 },
      chatSpotsLocal: [
        { x: -0.55, y: floorY, z: 0.55 },
        { x: 0.65, y: floorY, z: 0.55 },
        { x: 0.1, y: loftY + 0.08, z: -0.8 },
      ],
    };
  } else if (kind === 'condo' || kind === 'farm') {
    // ── MODERN SMALL CONDO COMPLEX (60–100 tenants) / GARDEN CONDO BLOCK (55–90 tenants) — ZERO WINDMILLS ──
    const isGarden = kind === 'farm';
    addShadowDisc(group, 4.1, mats);
    const floorY = 0.48;
    const loftY = 2.62;
    const floors = isGarden ? 4 + level : 5 + level; // 5..7 / 6..8 floors!
    const towerW = isGarden ? 5.1 : 5.4;
    const towerD = isGarden ? 4.2 : 4.4;

    // Ground lobby concrete plinth & arrival pavers
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(towerW + 1.2, 0.48, towerD + 1.3), mats.trim);
    plinth.position.y = 0.22;
    group.add(plinth);
    const lobbyFloor = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.3, 0.06, towerD - 0.3), mats.interiorFloor);
    lobbyFloor.position.y = floorY;
    group.add(lobbyFloor);

    // Flanked entry landscaping planters
    addPlanterBox(group, -1.95, 0.48, towerD * 0.5 + 0.38, 1.4, 0.52, mats);
    addPlanterBox(group, 1.95, 0.48, towerD * 0.5 + 0.38, 1.4, 0.52, mats);

    // Hollow cutaway ground-floor lobby (so tenants open the door, sit at concierge desk, climb stairs, rest in bed!)
    const lobbyH = 3.2;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.2, lobbyH, 0.22), mats.concrete);
    backWall.position.set(0, floorY + lobbyH * 0.5, -(towerD * 0.5 - 0.14));
    group.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, lobbyH, towerD - 0.2), mats.concrete);
    leftWall.position.set(-(towerW * 0.5 - 0.14), floorY + lobbyH * 0.5, 0);
    group.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, lobbyH, towerD - 0.2), mats.concrete);
    rightWall.position.set(towerW * 0.5 - 0.14, floorY + lobbyH * 0.5, 0);
    group.add(rightWall);
    const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.1, towerD - 1.3), mats.glass);
    sideGlassL.position.set(-(towerW * 0.5 - 0.14), floorY + 1.35, 0);
    group.add(sideGlassL);
    const sideGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.1, towerD - 1.3), mats.glass);
    sideGlassR.position.set(towerW * 0.5 - 0.14, floorY + 1.35, 0);
    group.add(sideGlassR);

    // Front lobby curtain framing hinged glass entrance
    const fL = new THREE.Mesh(new THREE.BoxGeometry(1.75, lobbyH, 0.22), mats.timber);
    fL.position.set(-1.75, floorY + lobbyH * 0.5, towerD * 0.5 - 0.14);
    group.add(fL);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(1.75, lobbyH, 0.22), mats.glass);
    fR.position.set(1.75, floorY + lobbyH * 0.5, towerD * 0.5 - 0.14);
    group.add(fR);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.3, 0.24), mats.slate);
    lintel.position.set(0, floorY + 2.55, towerD * 0.5 - 0.14);
    group.add(lintel);

    // Modern cantilevered entry canopy with warm LED brass fascia
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 1.25), mats.slate);
    canopy.position.set(0, floorY + 2.02, towerD * 0.5 + 0.42);
    group.add(canopy);
    const canopyGlow = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.06, 0.1), mats.brass);
    canopyGlow.position.set(0, floorY + 2.02, towerD * 0.5 + 1.05);
    group.add(canopyGlow);

    doorPivot = buildHingedDoor(1.25, 1.85, -0.62, floorY, towerD * 0.5 - 0.04, mats);
    group.add(doorPivot);

    // Lobby interior: concierge desk, lounge sofa + TV, kitchenette, resident loft, beds & plants
    addDeskAndChair(group, 1.45, floorY, -1.15, mats);
    addSofaAndTV(group, 0.85, floorY, 0.65, mats, true);
    addKitchenette(group, -0.9, floorY, -1.55, mats, true);
    addIndoorPlant(group, 2.2, floorY, 1.45, mats, 0.9);
    const loftDeck = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.5, 0.14, 1.95), mats.interiorFloor);
    loftDeck.position.set(0, loftY, -0.95);
    group.add(loftDeck);
    addBed(group, -1.5, loftY + 0.07, -1.05, mats);
    addBed(group, 1.5, loftY + 0.07, -1.05, mats);
    addStaircase(group, -1.55, floorY, 1.15, loftY + 0.07, -0.42, 9, 0.78, mats);

    // Detachable upper residential floors (60–100 tenant capacity!) so cutaway reveals the lobby & loft
    roofGroup = new THREE.Group();
    const upperBaseY = floorY + lobbyH;
    const upperFloors = Math.max(3, floors - 2);
    const floorH = 1.18;
    const upperH = upperFloors * floorH;

    // Core facade block with lit condo window-grid texture
    const towerCore = new THREE.Mesh(
      new THREE.BoxGeometry(towerW - 0.12, upperH, towerD - 0.12),
      mats.condoFacade
    );
    towerCore.position.set(0, upperBaseY + upperH * 0.5, 0);
    roofGroup.add(towerCore);

    // Architectural concrete corner piers & floor-by-floor recessed balconies with glass rails
    for (const [px, pz] of [
      [-(towerW * 0.5), -(towerD * 0.5)],
      [towerW * 0.5, -(towerD * 0.5)],
      [-(towerW * 0.5), towerD * 0.5],
      [towerW * 0.5, towerD * 0.5],
    ]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42, upperH + 0.25, 0.42), mats.concrete);
      pier.position.set(px, upperBaseY + upperH * 0.5, pz);
      roofGroup.add(pier);
    }

    for (let fl = 0; fl < upperFloors; fl++) {
      const fy = upperBaseY + fl * floorH;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.3, 0.14, towerD + 0.45), mats.concrete);
      slab.position.set(0, fy, 0.12);
      roofGroup.add(slab);

      // Front & rear recessed balconies with translucent safety glass railings
      if (fl % 2 === 0 || isGarden) {
        const railF = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.6, 0.42, 0.06), mats.glass);
        railF.position.set(0, fy + 0.28, towerD * 0.5 + 0.32);
        roofGroup.add(railF);
        const railB = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.6, 0.42, 0.06), mats.glass);
        railB.position.set(0, fy + 0.28, -(towerD * 0.5 + 0.18));
        roofGroup.add(railB);
        if (isGarden) {
          addPlanterBox(roofGroup, -1.6, fy + 0.08, towerD * 0.5 + 0.18, 1.35, 0.26, mats);
          addPlanterBox(roofGroup, 1.6, fy + 0.08, towerD * 0.5 + 0.18, 1.35, 0.26, mats);
        }
      }
      // Subtle vertical warm timber accent fin on alternate sides
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, floorH - 0.08, 0.36), isGarden ? mats.foliageAccent : mats.timber);
      fin.position.set(fl % 2 === 0 ? -towerW * 0.34 : towerW * 0.34, fy + floorH * 0.5, towerD * 0.5 + 0.12);
      roofGroup.add(fin);
    }

    // Rooftop crown parapet, amenity penthouse, pergola & lush rooftop garden terrace
    const roofY = upperBaseY + upperH;
    const crownSlab = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.55, 0.28, towerD + 0.55), mats.slate);
    crownSlab.position.set(0, roofY + 0.14, 0);
    roofGroup.add(crownSlab);
    const crownAccent = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.62, 0.08, towerD + 0.62), mats.roof);
    crownAccent.position.set(0, roofY + 0.32, 0);
    roofGroup.add(crownAccent);

    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, 2.3), mats.plaster);
    penthouse.position.set(-0.65, roofY + 0.9, -0.55);
    roofGroup.add(penthouse);
    const phGlass = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.72, 1.6), mats.glass);
    phGlass.position.set(-0.65, roofY + 0.92, -0.55);
    roofGroup.add(phGlass);
    const phRoof = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.14, 2.7), mats.slate);
    phRoof.position.set(-0.65, roofY + 1.54, -0.55);
    roofGroup.add(phRoof);

    // Rooftop solar pergola & hydroponic / amenity planters
    for (let s = 0; s < 2; s++) {
      const solar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.95), mats.slate);
      solar.position.set(1.55, roofY + 0.72, -0.75 + s * 1.15);
      solar.rotation.x = 0.28;
      roofGroup.add(solar);
    }
    addPlanterBox(roofGroup, -1.5, roofY + 0.36, 1.35, 1.8, 0.95, mats);
    addPlanterBox(roofGroup, 1.15, roofY + 0.36, 1.35, 2.0, 0.95, mats);
    if (isGarden) {
      // Rooftop hydroponic glass conservatory (replaces old windmill!)
      const hydro = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.92, 1.4), mats.glass);
      hydro.position.set(-0.65, roofY + 2.05, -0.55);
      roofGroup.add(hydro);
    }
    group.add(roofGroup);

    interior = {
      floorY,
      loftY: loftY + 0.07,
      doorLocal: { x: 0, z: towerD * 0.5 - 0.5 },
      centerLocal: { x: 0, z: 0.45 },
      deskLocal: { x: 1.45, y: floorY, z: -0.65, faceYaw: Math.PI },
      sofaLocal: { x: 0.85, y: floorY, z: 0.98, faceYaw: Math.PI },
      kitchenLocal: { x: -0.9, y: floorY, z: -1.05, faceYaw: Math.PI },
      bedLocal: { x: -1.5, y: loftY + 0.07, z: -1.0 },
      stairBottomLocal: { x: -1.55, y: floorY, z: 1.15 },
      stairTopLocal: { x: -1.55, y: loftY + 0.07, z: -0.42 },
      chatSpotsLocal: [
        { x: -0.55, y: floorY, z: 0.5 },
        { x: 0.65, y: floorY, z: 0.5 },
        { x: 0.0, y: loftY + 0.07, z: -0.85 },
      ],
    };
  } else if (kind === 'bakery') {
    // ── MODERN ARTISAN BAKERY & CAFÉ ──
    addShadowDisc(group, 2.8, mats);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 3.4), mats.trim);
    base.position.y = 0.18;
    group.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.4, 2.9), mats.plaster);
    body.position.y = 1.55;
    group.add(body);
    const displayGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 0.14), mats.glass);
    displayGlass.position.set(0.55, 1.25, 1.48);
    group.add(displayGlass);
    doorPivot = buildHingedDoor(0.85, 1.5, -1.35, 0.4, 1.48, mats);
    group.add(doorPivot);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.14, 0.95), mats.awning);
    awning.position.set(0, 2.2, 1.82);
    awning.rotation.x = 0.18;
    group.add(awning);
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.24, 3.35), mats.slate);
    roofSlab.position.y = 2.85;
    group.add(roofSlab);
    const ovenStack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.0, 10), mats.slate);
    ovenStack.position.set(1.25, 3.7, -0.75);
    group.add(ovenStack);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), mats.plaster);
    puff.position.set(1.25, 4.9, -0.75);
    group.add(puff);
    anims.push({ obj: puff, kind: 'smoke', phase });
  } else if (kind === 'lumber') {
    addShadowDisc(group, 3.1, mats);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.42, 3.8), mats.trim);
    deck.position.y = 0.16;
    group.add(deck);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.1, 2.6), mats.timber);
    hall.position.set(-0.7, 1.38, -0.2);
    group.add(hall);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 3.2), mats.slate);
    roof.position.set(-0.5, 2.6, -0.2);
    roof.rotation.z = -0.14;
    group.add(roof);
    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.55, 1.5), mats.glass);
    glassBand.position.set(-0.7, 1.9, 0.42);
    group.add(glassBand);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.4, 10), mats.timber);
      log.rotation.x = Math.PI / 2;
      log.position.set(1.25 + (i % 2) * 0.46, 0.62 + (i === 2 ? 0.38 : 0), 0.2);
      group.add(log);
    }
    const saw = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.08, 16), mats.brass);
    saw.rotation.z = Math.PI / 2;
    saw.position.set(0.85, 1.25, -0.95);
    group.add(saw);
    anims.push({ obj: saw, kind: 'saw', phase });
  } else if (kind === 'quarry') {
    addShadowDisc(group, 3.3, mats);
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.45, 4.2), mats.trim);
    base.position.y = 0.15;
    group.add(base);
    const blockA = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.85, 1.7), mats.stone);
    blockA.position.set(-1.1, 1.18, -0.7);
    group.add(blockA);
    const blockB = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 1.4), mats.plaster);
    blockB.position.set(1.15, 0.78, -0.9);
    group.add(blockB);
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.4, 0.28), mats.slate);
    mast.position.set(0.8, 2.35, 0.9);
    group.add(mast);
    const jibGroup = new THREE.Group();
    jibGroup.position.set(0.8, 4.35, 0.9);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 0.2), mats.brass);
    boom.position.set(1.3, 0.18, 0);
    jibGroup.add(boom);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), mats.darkIron);
    rope.position.set(2.4, -0.75, 0);
    jibGroup.add(rope);
    const payload = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.65, 0.76), mats.plaster);
    payload.position.set(2.4, -1.72, 0);
    jibGroup.add(payload);
    group.add(jibGroup);
    anims.push({ obj: jibGroup, kind: 'crane', phase });
  } else if (kind === 'mine') {
    addShadowDisc(group, 3.2, mats);
    const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(2.35, 1), mats.trim);
    mound.scale.set(1.28, 0.75, 1.05);
    mound.position.set(0, 0.85, -0.8);
    group.add(mound);
    const portal = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.62), mats.slate);
    portal.position.set(0, 1.0, 0.45);
    group.add(portal);
    const tunnelDark = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.5, 0.68), mats.darkIron);
    tunnelDark.position.set(0, 0.82, 0.48);
    group.add(tunnelDark);
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.3, 0.2), mats.slate);
    frameL.position.set(-0.92, 2.1, 0.52);
    frameL.rotation.z = -0.12;
    group.add(frameL);
    const frameR = frameL.clone();
    frameR.position.x = 0.92;
    frameR.rotation.z = 0.12;
    group.add(frameR);
    const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.1, 10, 20), mats.brass);
    pulley.position.set(0, 4.15, 0.52);
    group.add(pulley);
    anims.push({ obj: pulley, kind: 'windmill', phase });
    const cart = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 0.9), mats.slate);
    cart.position.set(0.3, 0.55, 1.65);
    group.add(cart);
    for (let i = 0; i < 3; i++) {
      const nugget = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), mats.oreGlow);
      nugget.position.set(0.05 + i * 0.28, 0.95, 1.6 + (i % 2) * 0.12);
      group.add(nugget);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mats.windowGlow);
    lamp.position.set(1.05, 1.85, 0.78);
    group.add(lamp);
  } else if (kind === 'warehouse') {
    addShadowDisc(group, 3.1, mats);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.5, 3.6), mats.trim);
    deck.position.y = 0.2;
    group.add(deck);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.55, 3.0), mats.plaster);
    hall.position.y = 1.65;
    group.add(hall);
    const clerestory = new THREE.Mesh(new THREE.BoxGeometry(4.28, 0.52, 3.08), mats.glass);
    clerestory.position.y = 2.45;
    group.add(clerestory);
    doorPivot = buildHingedDoor(1.3, 1.65, -0.65, 0.45, 1.54, mats);
    group.add(doorPivot);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 3.45), mats.slate);
    roof.position.y = 3.04;
    group.add(roof);
    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(4.66, 0.08, 3.5), mats.brass);
    trimBand.position.y = 3.18;
    group.add(trimBand);
    for (const [cx, cy, cz] of [
      [-1.6, 0.75, 1.6],
      [1.5, 0.75, 1.55],
      [1.5, 1.32, 1.55],
    ] as Array<[number, number, number]>) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.56, 0.65), mats.timber);
      crate.position.set(cx, cy, cz);
      group.add(crate);
    }
  } else if (kind === 'granary') {
    addShadowDisc(group, 2.8, mats);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.46, 2.9), mats.trim);
    base.position.y = 0.2;
    group.add(base);
    for (const sx of [-1.05, 1.05]) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 4.1, 18), mats.plaster);
      silo.position.set(sx, 2.35, 0);
      group.add(silo);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.03, 1.03, 0.16, 18), mats.brass);
      band.position.set(sx, 2.8, 0);
      group.add(band);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.98, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.slate);
      dome.position.set(sx, 4.35, 0);
      group.add(dome);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.68), mats.glass);
    bridge.position.set(0, 3.85, 0);
    group.add(bridge);
  } else if (kind === 'workshop') {
    addShadowDisc(group, 3.1, mats);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.5, 3.6), mats.trim);
    floor.position.y = 0.2;
    group.add(floor);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.2, 2.8), mats.plaster);
    hall.position.set(-0.2, 1.48, -0.2);
    group.add(hall);
    doorPivot = buildHingedDoor(0.9, 1.5, -0.65, 0.45, 1.24, mats);
    group.add(doorPivot);
    const glassWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.35, 0.14), mats.glass);
    glassWall.position.set(0.85, 1.45, 1.24);
    group.add(glassWall);
    // Sawtooth modern maker roof
    const roof1 = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.2, 1.6), mats.slate);
    roof1.position.set(-0.2, 2.82, -0.7);
    roof1.rotation.x = 0.25;
    group.add(roof1);
    const roof2 = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.2, 1.6), mats.slate);
    roof2.position.set(-0.2, 2.82, 0.6);
    roof2.rotation.x = 0.25;
    group.add(roof2);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 4.4, 12), mats.slate);
    stack.position.set(-1.55, 2.6, -0.8);
    group.add(stack);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), mats.plaster);
    puff.position.set(-1.55, 5.1, -0.8);
    group.add(puff);
    anims.push({ obj: puff, kind: 'smoke', phase });
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.4), mats.forgeGlow);
    hearth.position.set(1.35, 0.95, 0.85);
    group.add(hearth);
    const gear = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.1, 10, 18), mats.brass);
    gear.position.set(1.75, 2.25, -0.35);
    group.add(gear);
    anims.push({ obj: gear, kind: 'windmill', phase });
  } else if (kind === 'market') {
    addShadowDisc(group, 3.0, mats);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 3.1, 0.46, 12), mats.trim);
    floor.position.y = 0.14;
    group.add(floor);
    for (const sx of [-1.55, 1.55]) {
      for (const sz of [-1.2, 1.2]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.45, 10), mats.slate);
        col.position.set(sx, 1.48, sz);
        group.add(col);
      }
    }
    const glassCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.12, 3.1), mats.glass);
    glassCanopy.position.y = 2.75;
    group.add(glassCanopy);
    const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(3.98, 0.12, 3.22), mats.slate);
    canopyTrim.position.y = 2.86;
    group.add(canopyTrim);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.85, 0.78), mats.timber);
    counter.position.set(0, 0.8, 0.2);
    group.add(counter);
    for (let i = -1; i <= 1; i++) {
      const ingot = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.28), mats.brass);
      ingot.position.set(i * 0.58, 1.34, 0.2);
      group.add(ingot);
    }
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), mats.windowGlow);
    lantern.position.set(0, 2.28, 0);
    group.add(lantern);
  } else if (kind === 'dock') {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.32, 5.8), mats.timber);
    pier.position.set(0, 0.82, 0.9);
    group.add(pier);
    for (const px of [-1.2, 1.2]) {
      for (const pz of [-1.4, 0.8, 3.0]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.6, 8), mats.slate);
        piling.position.set(px, -0.1, pz);
        group.add(piling);
      }
    }
    const hut = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.7, 1.9), mats.plaster);
    hut.position.set(0, 1.82, -1.1);
    group.add(hut);
    const hutGlass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 1.96), mats.glass);
    hutGlass.position.set(0, 1.9, -1.1);
    group.add(hutGlass);
    const hRoof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 2.3), mats.slate);
    hRoof.position.set(0, 2.75, -1.1);
    group.add(hRoof);
    const crane = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.8, 0.2), mats.slate);
    crane.position.set(1.05, 2.15, 2.3);
    group.add(crane);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.16), mats.brass);
    jib.position.set(0.15, 3.4, 2.3);
    group.add(jib);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), mats.windowGlow);
    beacon.position.set(-1.05, 2.32, 3.0);
    group.add(beacon);
    anims.push({ obj: beacon, kind: 'flame', phase });
  } else if (kind === 'tower') {
    addShadowDisc(group, 2.3, mats);
    const h = 5.8 + level * 1.1;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.4, h, 12), mats.plaster);
    shaft.position.y = h * 0.5 - 0.1;
    group.add(shaft);
    const obsDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.25, 0.52, 12), mats.slate);
    obsDeck.position.y = h + 0.08;
    group.add(obsDeck);
    const obsGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 1.05, 12), mats.glass);
    obsGlass.position.y = h + 0.85;
    group.add(obsGlass);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.8, 0.82, 12), mats.slate);
    roof.position.y = h + 1.72;
    group.add(roof);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), mats.windowGlow);
    flame.position.set(0, h + 2.35, 0);
    group.add(flame);
    anims.push({ obj: flame, kind: 'flame', phase });
  } else if (kind === 'academy') {
    addShadowDisc(group, 3.0, mats);
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.95, 0.85, 16), mats.trim);
    podium.position.y = 0.25;
    group.add(podium);
    const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.68, 3.6, 16), mats.plaster);
    rotunda.position.y = 2.4;
    group.add(rotunda);
    const gBand = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 1.6, 16), mats.glass);
    gBand.position.y = 2.6;
    group.add(gBand);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), mats.crystal);
    crystal.position.y = 6.2;
    group.add(crystal);
    anims.push({ obj: crystal, kind: 'bob', phase });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.08, 10, 28), mats.brass);
    ring1.position.y = 6.2;
    group.add(ring1);
    anims.push({ obj: ring1, kind: 'ringX', phase });
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.07, 10, 24), mats.brass);
    ring2.position.y = 6.2;
    group.add(ring2);
    anims.push({ obj: ring2, kind: 'ringY', phase });
  }

  group.scale.setScalar(scaleBump);
  enableShadows(group);
  return { group, anims, doorPivot, roofGroup, interior };
}

export function buildAgentDroneMesh(color: string): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 14, 14),
    new THREE.MeshStandardMaterial({ color: '#1A2030', roughness: 0.3, metalness: 0.82 })
  );
  g.add(core);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.09, 8, 24),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.85,
    })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 10),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5, roughness: 0.12 })
  );
  eye.position.z = 0.42;
  g.add(eye);
  return g;
}

export function buildAnimalMesh(
  kind: 'sheep' | 'deer' | 'bird' | 'dog' | 'cat' | 'horse'
): { group: THREE.Group; wingL?: THREE.Object3D; wingR?: THREE.Object3D; tail?: THREE.Object3D } {
  const group = new THREE.Group();
  if (kind === 'dog') {
    const furMat = new THREE.MeshStandardMaterial({ color: '#C68642', roughness: 0.86 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.68), furMat);
    body.position.y = 0.38;
    body.castShadow = true;
    group.add(body);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.1), collarMat);
    collar.position.set(0, 0.48, 0.34);
    group.add(collar);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.32), furMat);
    head.position.set(0, 0.56, 0.44);
    group.add(head);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.18), furMat);
    snout.position.set(0, 0.5, 0.62);
    group.add(snout);
    for (const ex of [-0.11, 0.11]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.08), furMat);
      ear.position.set(ex, 0.72, 0.38);
      group.add(ear);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.48, -0.34);
    const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.08), furMat);
    tailMesh.position.set(0, 0.12, -0.06);
    tailMesh.rotation.x = -0.4;
    tail.add(tailMesh);
    group.add(tail);
    for (const [lx, lz] of [
      [-0.12, -0.22],
      [0.12, -0.22],
      [-0.12, 0.22],
      [0.12, 0.22],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.09), furMat);
      leg.position.set(lx, 0.12, lz);
      group.add(leg);
    }
    return { group, tail };
  }
  if (kind === 'cat') {
    const furMat = new THREE.MeshStandardMaterial({ color: '#3F444F', roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.52), furMat);
    body.position.y = 0.26;
    group.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), furMat);
    head.position.set(0, 0.4, 0.3);
    group.add(head);
    for (const ex of [-0.07, 0.07]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 4), furMat);
      ear.position.set(ex, 0.54, 0.28);
      group.add(ear);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.34, -0.26);
    const tMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.06), furMat);
    tMesh.position.set(0, 0.12, -0.05);
    tMesh.rotation.x = -0.35;
    tail.add(tMesh);
    group.add(tail);
    for (const [lx, lz] of [
      [-0.08, -0.16],
      [0.08, -0.16],
      [-0.08, 0.16],
      [0.08, 0.16],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.07), furMat);
      leg.position.set(lx, 0.08, lz);
      group.add(leg);
    }
    return { group, tail };
  }
  if (kind === 'horse') {
    const coat = new THREE.MeshStandardMaterial({ color: '#6E4528', roughness: 0.78 });
    const mane = new THREE.MeshStandardMaterial({ color: '#271A12', roughness: 0.92 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 1.65), coat);
    body.position.y = 1.12;
    body.castShadow = true;
    group.add(body);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.42), coat);
    neck.position.set(0, 1.55, 0.68);
    neck.rotation.x = 0.36;
    group.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.62), coat);
    head.position.set(0, 1.92, 0.98);
    head.rotation.x = 0.2;
    group.add(head);
    const tail = new THREE.Group();
    tail.position.set(0, 1.24, -0.82);
    const tMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.14), mane);
    tMesh.position.set(0, -0.26, -0.05);
    tail.add(tMesh);
    group.add(tail);
    for (const [lx, lz] of [
      [-0.24, -0.58],
      [0.24, -0.58],
      [-0.24, 0.54],
      [0.24, 0.54],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), coat);
      leg.position.set(lx, 0.45, lz);
      group.add(leg);
    }
    return { group, tail };
  }
  if (kind === 'sheep') {
    const woolMat = new THREE.MeshStandardMaterial({ color: '#F5F2EB', roughness: 0.94 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#3B3632', roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 1.05), woolMat);
    body.position.y = 0.56;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.48), darkMat);
    head.position.set(0, 0.68, 0.64);
    group.add(head);
    for (const [lx, lz] of [
      [-0.22, -0.34],
      [0.22, -0.34],
      [-0.22, 0.34],
      [0.22, 0.34],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.14), darkMat);
      leg.position.set(lx, 0.18, lz);
      group.add(leg);
    }
    return { group };
  }
  if (kind === 'deer') {
    const furMat = new THREE.MeshStandardMaterial({ color: '#A16F43', roughness: 0.86 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: '#DFCDAE', roughness: 0.78 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 1.25), furMat);
    body.position.y = 0.86;
    body.castShadow = true;
    group.add(body);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.65, 0.32), furMat);
    neck.position.set(0, 1.24, 0.52);
    neck.rotation.x = 0.25;
    group.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.48), furMat);
    head.position.set(0, 1.54, 0.68);
    group.add(head);
    const antL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.5, 5), antlerMat);
    antL.position.set(-0.18, 1.84, 0.62);
    antL.rotation.z = 0.4;
    group.add(antL);
    const antR = antL.clone();
    antR.position.x = 0.18;
    antR.rotation.z = -0.4;
    group.add(antR);
    for (const [lx, lz] of [
      [-0.2, -0.44],
      [0.2, -0.44],
      [-0.2, 0.42],
      [0.2, 0.42],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.11), furMat);
      leg.position.set(lx, 0.36, lz);
      group.add(leg);
    }
    return { group };
  }
  const birdMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 5), birdMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);
  const wingGeo = new THREE.BoxGeometry(1.15, 0.06, 0.34);
  wingGeo.translate(0.55, 0, 0);
  const wingL = new THREE.Mesh(wingGeo, birdMat);
  wingL.position.set(0, 0.04, 0);
  group.add(wingL);
  const wingRGeo = new THREE.BoxGeometry(1.15, 0.06, 0.34);
  wingRGeo.translate(-0.55, 0, 0);
  const wingR = new THREE.Mesh(wingRGeo, birdMat);
  wingR.position.set(0, 0.04, 0);
  group.add(wingR);
  return { group, wingL, wingR };
}

export interface ArticulatedWorkerRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  cargo: THREE.Mesh;
  chatDisc: THREE.Mesh;
}

export function buildWorkerMesh(tunicHex: string): ArticulatedWorkerRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const tunic = new THREE.MeshStandardMaterial({ color: tunicHex, roughness: 0.72 });
  const skin = new THREE.MeshStandardMaterial({ color: '#E9C4A4', roughness: 0.82 });
  const pants = new THREE.MeshStandardMaterial({ color: '#273244', roughness: 0.88 });
  const cargoMat = new THREE.MeshStandardMaterial({ color: '#C28246', roughness: 0.82 });

  const legGeo = new THREE.BoxGeometry(0.11, 0.32, 0.11);
  legGeo.translate(0, -0.16, 0);
  const legL = new THREE.Mesh(legGeo, pants);
  legL.position.set(-0.08, 0.32, 0);
  bodyPivot.add(legL);
  const legR = new THREE.Mesh(legGeo, pants);
  legR.position.set(0.08, 0.32, 0);
  bodyPivot.add(legR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.21), tunic);
  torso.position.y = 0.52;
  bodyPivot.add(torso);

  const armGeo = new THREE.BoxGeometry(0.09, 0.29, 0.09);
  armGeo.translate(0, -0.12, 0);
  const armL = new THREE.Mesh(armGeo, tunic);
  armL.position.set(-0.21, 0.68, 0);
  bodyPivot.add(armL);
  const armR = new THREE.Mesh(armGeo, tunic);
  armR.position.set(0.21, 0.68, 0);
  bodyPivot.add(armR);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 10), skin);
  head.position.y = 0.87;
  bodyPivot.add(head);

  const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.24), cargoMat);
  cargo.position.set(0, 0.56, 0.26);
  cargo.visible = false;
  bodyPivot.add(cargo);

  const chatDisc = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#FDE68A' })
  );
  chatDisc.position.set(0, 1.22, 0);
  chatDisc.visible = false;
  group.add(chatDisc);

  return { group, bodyPivot, legL, legR, armL, armR, cargo, chatDisc };
}

export function buildTradeShipMesh(bannerColor: string): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#2B3444', roughness: 0.42, metalness: 0.45 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#9C6D46', roughness: 0.78 });
  const sailMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.68, side: THREE.DoubleSide });
  const flagMat = new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.52 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 4.6), hullMat);
  hull.position.y = 0.25;
  hull.castShadow = true;
  g.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.14, 4.1), deckMat);
  deck.position.y = 0.62;
  g.add(deck);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.08, 1.5, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, 0.25, 2.85);
  g.add(bow);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.5, 8), hullMat);
  mast.position.set(0, 2.35, 0.1);
  g.add(mast);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.6), sailMat);
  sail.position.set(0, 2.6, 0.28);
  sail.rotation.y = 0.08;
  g.add(sail);
  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.95), flagMat);
  pennant.position.set(0, 4.45, -0.35);
  g.add(pennant);
  return g;
}

/**
 * Dependent child "Void" mesh that smoothly follows its parent tenant.
 */
export function buildChildVoidMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({
    color: '#0B1020',
    emissive: colorHex,
    emissiveIntensity: 0.42,
    roughness: 0.16,
    metalness: 0.65,
    transparent: true,
    opacity: 0.92,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), coreMat);
  body.scale.set(0.95, 1.18, 0.95);
  body.castShadow = true;
  g.add(body);

  const haloMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 8, 22), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.04;
  halo.name = 'voidHalo';
  g.add(halo);

  const eyeMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  for (const ex of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
    eye.position.set(ex, 0.06, 0.21);
    g.add(eye);
  }
  return g;
}

