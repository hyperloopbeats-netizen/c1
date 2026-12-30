import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BIOME_PALETTES,
  BUILDING_CATALOG,
  type BuildingKind,
  type ChildVoidRosterItem,
  type ContinentalState,
  type DaemonSnapshot,
  type HabitatSanctuary,
  type PlayerRealm,
  type RealmAnimalInstance,
  type TenantProfile,
  type VillagerRosterItem,
  type WeatherKind,
} from '../shared/realmTypes.ts';
import {
  canAfford,
  findBestSanctuarySpot,
  generateRealmProps,
  getRealmGroundHeight,
} from '../shared/realmGenerator.ts';
import {
  buildRoadNetwork,
  type RoadNetwork,
} from '../shared/realmRoadNetwork.ts';
import {
  buildDaemonSnapshots,
  createInitialWorldClock,
  getDayPhaseLabel,
  isNightSchedule,
  stepAtmosphereDaemons,
  type RealmWorldClock,
} from '../shared/realmDaemons.ts';
import {
  getCargoHex,
  getChildVoidRoster,
  getVillagerRoster,
  stepChildVoids,
  stepVillagers,
  syncVillagersWithBuildings,
  type ChildVoidAgent,
  type VillagerAgent,
} from '../shared/villagerSim.ts';
import {
  buildAgentDroneMesh,
  buildAnimalMesh,
  buildCastleStructure,
  buildChildVoidMesh,
  buildTradeShipMesh,
  buildWorkerMesh,
  createBuildingMaterialPack,
  type AnimatedPart,
  type ArticulatedWorkerRig,
  type BuildingMaterialPack,
  type InteriorWaypointMeta,
} from '../three/castleModels.ts';
import {
  createAsphaltRoadTexture,
  createBarkTextures,
  createLeafCanopyTextures,
  createTerrainMicroTexture,
  createWaterBumpTexture,
} from '../three/proceduralTextures.ts';

export type CameraPreset = 'overview' | 'courtyard' | 'aerial' | 'horizon';

export interface AtmosphereSummary {
  timeOfDay: number;
  dayCount: number;
  phase: 'Dawn' | 'Morning' | 'Day' | 'Dusk' | 'Night';
  weather: WeatherKind;
}

interface RealmViewportProps {
  realm: PlayerRealm;
  continent?: ContinentalState;
  tenantProfile?: TenantProfile;
  isOwnRealm: boolean;
  buildKind: Exclude<BuildingKind, 'keep'> | null;
  placementGrid: 'grid' | 'free';
  showInteriors: boolean;
  inspectBuildingId: string | null;
  followVillagerId: string | null;
  selectedBuildingId: string | null;
  cameraPreset: CameraPreset;
  cameraTrigger: number;
  aiBusy: boolean;
  clockPaused?: boolean;
  timeJump?: { hour: number; nonce: number } | null;
  weatherOverride?: WeatherKind | 'auto';
  fxQueueRef: React.MutableRefObject<Array<{ x: number; z: number; color: string }>>;
  onPlaceBuilding: (kind: Exclude<BuildingKind, 'keep'>, x: number, z: number, rotation: number) => void;
  onSelectBuilding: (buildingId: string | null) => void;
  onVillagerRosterUpdate?: (roster: VillagerRosterItem[]) => void;
  onVoidsUpdate?: (voids: ChildVoidRosterItem[]) => void;
  onSanctuariesUpdate?: (sanctuaries: HabitatSanctuary[]) => void;
  onDaemonsUpdate?: (daemons: DaemonSnapshot[]) => void;
  onAtmosphereUpdate?: (atm: AtmosphereSummary) => void;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _euler = new THREE.Euler();
const _tmpC1 = new THREE.Color();
const _tmpC2 = new THREE.Color();
const _tmpC3 = new THREE.Color();

const GRID_STEP = 4.0;

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [44, 30, 56], target: [0, 4.0, 0] },
  courtyard: { pos: [20, 12.5, 24], target: [0, 4.4, 0] },
  aerial: { pos: [0.1, 84, 42], target: [0, 2.5, 0] },
  horizon: { pos: [-64, 14.5, 42], target: [0, 4.6, 0] },
};

const AGENT_COLORS = ['#10B981', '#F59E0B', '#3B82F6', '#EF4444'];

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function snapToGridCoord(v: number): number {
  return Math.round(v / GRID_STEP) * GRID_STEP;
}

function snapRotation90(rad: number): number {
  return Math.round(rad / (Math.PI / 2)) * (Math.PI / 2);
}

function buildRoadRibbonGeometry(
  points: Array<{ x: number; y: number; z: number }>,
  halfWidth: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    const nx = -tz / tLen;
    const nz = tx / tLen;

    const lx = curr.x + nx * halfWidth;
    const lz = curr.z + nz * halfWidth;
    const rx = curr.x - nx * halfWidth;
    const rz = curr.z - nz * halfWidth;
    const y = curr.y;

    positions.push(lx, y, lz, rx, y, rz);
    const v = i / Math.max(1, points.length - 1);
    uvs.push(0, v, 1, v);

    if (i < points.length - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildTerrainGridGeometry(seed: number, islandRadius: number): THREE.BufferGeometry {
  const half = Math.floor((islandRadius * 0.72) / GRID_STEP) * GRID_STEP;
  const step = GRID_STEP;
  const sampleSeg = 2.0;
  const verts: number[] = [];

  for (let z = -half; z <= half; z += step) {
    for (let x = -half; x < half; x += sampleSeg) {
      const x1 = x;
      const x2 = Math.min(half, x + sampleSeg);
      if (Math.hypot((x1 + x2) * 0.5, z) > islandRadius * 0.74) continue;
      const y1 = getRealmGroundHeight(x1, z, seed, islandRadius);
      const y2 = getRealmGroundHeight(x2, z, seed, islandRadius);
      if (y1 < 0.2 && y2 < 0.2) continue;
      verts.push(x1, Math.max(0.28, y1 + 0.14), z, x2, Math.max(0.28, y2 + 0.14), z);
    }
  }

  for (let x = -half; x <= half; x += step) {
    for (let z = -half; z < half; z += sampleSeg) {
      const z1 = z;
      const z2 = Math.min(half, z + sampleSeg);
      if (Math.hypot(x, (z1 + z2) * 0.5) > islandRadius * 0.74) continue;
      const y1 = getRealmGroundHeight(x, z1, seed, islandRadius);
      const y2 = getRealmGroundHeight(x, z2, seed, islandRadius);
      if (y1 < 0.2 && y2 < 0.2) continue;
      verts.push(x, Math.max(0.28, y1 + 0.14), z1, x, Math.max(0.28, y2 + 0.14), z2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

interface LivingAnimal {
  data: RealmAnimalInstance;
  group: THREE.Group;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  tail?: THREE.Object3D;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  fleeTimer: number;
  angle: number;
  altBoost: number;
}

interface SailingShip {
  group: THREE.Group;
  orbitRadius: number;
  speed: number;
  phase: number;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  varying vec3 vWorldPos;
  void main() {
    float h = normalize(vWorldPos).y;
    float t1 = smoothstep(-0.08, 0.26, h);
    float t2 = smoothstep(0.22, 0.85, h);
    vec3 col = mix(uHorizonColor, uMidColor, t1);
    col = mix(col, uTopColor, t2);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const RealmViewport: React.FC<RealmViewportProps> = (props) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const sceneRef = useRef<{
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    terrainMesh: THREE.Mesh | null;
    waterMesh: THREE.Mesh;
    waterBump: THREE.CanvasTexture;
    skyMat: THREE.ShaderMaterial;
    sunDisc: THREE.Mesh;
    moonDisc: THREE.Mesh;
    stars: THREE.Points;
    rainLines: THREE.LineSegments;
    rainBaseY: Float32Array;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    fog: THREE.FogExp2;
    cloudMat: THREE.MeshStandardMaterial;
    lanternMat: THREE.MeshStandardMaterial;
    realmGroup: THREE.Group;
    roadGroup: THREE.Group;
    gridGroup: THREE.Group;
    buildingGroup: THREE.Group;
    propsGroup: THREE.Group;
    wildlifeGroup: THREE.Group;
    workerGroup: THREE.Group;
    shipGroup: THREE.Group;
    horizonGroup: THREE.Group;
    cloudGroup: THREE.Group;
    ghostGroup: THREE.Group;
    ghostRing: THREE.Mesh;
    ghostArrow: THREE.Mesh;
    selectRing: THREE.Mesh;
    agentGroup: THREE.Group;
    agentDrones: THREE.Group[];
    beamLine: THREE.Line;
    particles: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number; maxLife: number }>;
    particleGroup: THREE.Group;
    matPack: BuildingMaterialPack | null;
    anims: AnimatedPart[];
    animals: LivingAnimal[];
    sanctuaries: HabitatSanctuary[];
    sanctuaryGroup: THREE.Group;
    sanctuaryMarkers: Map<string, THREE.Group>;
    habitatRelocationsTotal: number;
    treeCount: number;
    roadNetwork: RoadNetwork;
    doorPivots: Map<string, THREE.Object3D>;
    doorTargets: Map<string, number>;
    roofGroups: Map<string, THREE.Group>;
    interiors: Map<string, InteriorWaypointMeta>;
    villagers: VillagerAgent[];
    childVoids: ChildVoidAgent[];
    workerRigs: Map<string, ArticulatedWorkerRig>;
    voidMeshes: Map<string, THREE.Group>;
    voidGroup: THREE.Group;
    worldClock: RealmWorldClock;
    antiStuckTotal: number;
    rosterTimer: number;
    ecologyTimer: number;
    ships: SailingShip[];
    clouds: Array<{ obj: THREE.Group; speed: number; angle: number; radius: number; y: number }>;
    camGoalPos: THREE.Vector3 | null;
    camGoalTarget: THREE.Vector3 | null;
    lastTerrainKey: string;
    lastBuildingsKey: string;
    lastHorizonKey: string;
    buildingHitMeshes: Array<{ id: string; x: number; y: number; z: number; radius: number }>;
    maxAniso: number;
    requestRebuild: () => void;
    requestBuildings: () => void;
    requestHorizon: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.userSelect = 'none';
    renderer.domElement.style.webkitUserSelect = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Much cleaner, lighter fog density matched to sky horizon for silky invisible horizon!
    const fog = new THREE.FogExp2('#CFE4F2', 0.00195);
    scene.fog = fog;
    scene.background = new THREE.Color('#CFE4F2');

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / Math.max(1, container.clientHeight), 0.5, 900);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.475;
    controls.minPolarAngle = 0.14;
    controls.minDistance = 7.0;
    controls.maxDistance = 165;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.update();

    const hemiLight = new THREE.HemisphereLight('#C6E4FA', '#4E653B', 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#FFF5DA', 2.55);
    sunLight.position.set(62, 78, 48);
    sunLight.castShadow = !isSoftwareGl;
    const shadowSize = isSoftwareGl ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.left = -78;
    sunLight.shadow.camera.right = 78;
    sunLight.shadow.camera.top = 78;
    sunLight.shadow.camera.bottom = -78;
    sunLight.shadow.camera.near = 8;
    sunLight.shadow.camera.far = 240;
    sunLight.shadow.bias = -0.00035;
    sunLight.shadow.normalBias = 0.025;
    sunLight.shadow.radius = 2.6;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#A5CCF5', 0.48);
    rimLight.position.set(-64, 30, -52);
    scene.add(rimLight);

    const realmGroup = new THREE.Group();
    const roadGroup = new THREE.Group();
    const gridGroup = new THREE.Group();
    gridGroup.visible = false;
    const buildingGroup = new THREE.Group();
    const propsGroup = new THREE.Group();
    const wildlifeGroup = new THREE.Group();
    const sanctuaryGroup = new THREE.Group();
    const workerGroup = new THREE.Group();
    const voidGroup = new THREE.Group();
    const shipGroup = new THREE.Group();
    const horizonGroup = new THREE.Group();
    const cloudGroup = new THREE.Group();
    const ghostGroup = new THREE.Group();
    const agentGroup = new THREE.Group();
    const particleGroup = new THREE.Group();
    scene.add(
      realmGroup,
      roadGroup,
      gridGroup,
      buildingGroup,
      propsGroup,
      sanctuaryGroup,
      wildlifeGroup,
      workerGroup,
      voidGroup,
      shipGroup,
      horizonGroup,
      cloudGroup,
      ghostGroup,
      agentGroup,
      particleGroup
    );

    const ghostRing = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.7, 32),
      new THREE.MeshBasicMaterial({ color: '#10B981', side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
    );
    ghostRing.rotation.x = -Math.PI / 2;
    ghostRing.visible = false;
    ghostGroup.add(ghostRing);

    const ghostArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.0, 4),
      new THREE.MeshBasicMaterial({ color: '#FBBF24', transparent: true, opacity: 0.92, depthWrite: false })
    );
    ghostArrow.rotation.order = 'YXZ';
    ghostArrow.visible = false;
    ghostGroup.add(ghostArrow);

    const selectRing = new THREE.Mesh(
      new THREE.RingGeometry(2.7, 3.25, 36),
      new THREE.MeshBasicMaterial({ color: '#FBBF24', side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
    );
    selectRing.rotation.x = -Math.PI / 2;
    selectRing.visible = false;
    scene.add(selectRing);

    // Modern city asphalt roads with dashed lane markings & sleek concrete curbs
    const asphaltTex = createAsphaltRoadTexture(renderer.capabilities.getMaxAnisotropy());
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.84,
      metalness: 0.08,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const roadEdgeMat = new THREE.MeshStandardMaterial({
      color: '#CBD2DC',
      roughness: 0.78,
      metalness: 0.06,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const postMat = new THREE.MeshStandardMaterial({ color: '#273040', roughness: 0.42, metalness: 0.72 });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#FFE9B5',
      emissive: '#F59E0B',
      emissiveIntensity: 0.55,
      roughness: 0.22,
    });
    const gridLineMat = new THREE.LineBasicMaterial({
      color: '#FDE68A',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    // Huge circular ocean extending smoothly into horizon fog (zero hard rectangle edge!)
    const waterBump = createWaterBumpTexture();
    const waterGeo = new THREE.CircleGeometry(680, 64);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#1E6C96',
      roughness: 0.16,
      metalness: 0.48,
      bumpMap: waterBump,
      bumpScale: 0.28,
      transparent: true,
      opacity: 0.88,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = 0;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    // Smooth atmospheric shader sky dome merging invisibly into horizon fog
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uTopColor: { value: new THREE.Color('#275D96') },
        uMidColor: { value: new THREE.Color('#78B3DC') },
        uHorizonColor: { value: new THREE.Color('#CFE4F2') },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(720, 32, 20), skyMat);
    scene.add(skyDome);

    // Orbiting Sun Disc, Moon Disc & Night Starfield
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(14, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#FFF4C8', fog: false })
    );
    scene.add(sunDisc);

    const moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(9, 14, 14),
      new THREE.MeshBasicMaterial({ color: '#DCE8FF', fog: false })
    );
    scene.add(moonDisc);

    const starCount = 340;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 560;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 40;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: '#E2ECFF', size: 2.8, transparent: true, opacity: 0, fog: false });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Lightweight Dynamic Rain Streaks (shown smoothly when weather === 'rain')
    const dropCount = 320;
    const rainPos = new Float32Array(dropCount * 6);
    const rainBaseY = new Float32Array(dropCount);
    for (let i = 0; i < dropCount; i++) {
      const rx = (Math.random() - 0.5) * 140;
      const ry = Math.random() * 55;
      const rz = (Math.random() - 0.5) * 140;
      rainBaseY[i] = ry;
      rainPos[i * 6] = rx;
      rainPos[i * 6 + 1] = ry;
      rainPos[i * 6 + 2] = rz;
      rainPos[i * 6 + 3] = rx - 0.4;
      rainPos[i * 6 + 4] = ry - 2.3;
      rainPos[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: '#CFE8FA',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.visible = false;
    scene.add(rainLines);

    // Soft drifting low-poly modern clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.85,
    });
    const clouds: Array<{ obj: THREE.Group; speed: number; angle: number; radius: number; y: number }> = [];
    for (let i = 0; i < 12; i++) {
      const cGroup = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(4.6 + (p % 2) * 2.4, 1), cloudMat);
        mesh.scale.set(1.6, 0.48, 1.05);
        mesh.position.set((p - 1.2) * 4.4, (p % 2) * 0.8, (p % 3 - 1) * 1.6);
        cGroup.add(mesh);
      }
      const radius = 64 + (i % 4) * 38;
      const angle = (i / 12) * Math.PI * 2;
      const y = 38 + (i % 3) * 10;
      cGroup.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      cloudGroup.add(cGroup);
      clouds.push({ obj: cGroup, speed: 0.011 + (i % 3) * 0.005, angle, radius, y });
    }

    // 4 AI Studio Agent 3D Drones
    const agentDrones = AGENT_COLORS.map((col) => {
      const drone = buildAgentDroneMesh(col);
      agentGroup.add(drone);
      return drone;
    });

    const beamGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const beamMat = new THREE.LineBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.85 });
    const beamLine = new THREE.Line(beamGeo, beamMat);
    beamLine.visible = false;
    scene.add(beamLine);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children.pop()!;
        child.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.geometry && grp !== ghostGroup) m.geometry.dispose();
        });
      }
    };

    const rebuildHorizon = () => {
      const st = sceneRef.current;
      if (!st) return;
      const realm = propsRef.current.realm;
      const pal = BIOME_PALETTES[realm.biome] || BIOME_PALETTES.highlands;
      const count = propsRef.current.continent?.neighborCount ?? 3;
      const era = propsRef.current.continent?.era ?? 1;

      clearGroup(st.horizonGroup);
      const landMat = new THREE.MeshStandardMaterial({ color: pal.grassLow, roughness: 0.94 });
      const rockMat = new THREE.MeshStandardMaterial({ color: pal.rockColor, roughness: 0.92 });
      const beachMat = new THREE.MeshStandardMaterial({ color: pal.sandColor, roughness: 0.95 });

      for (let i = 0; i < count; i++) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2 + 0.38;
        const dist = 240 + (i % 3) * 52;
        const rad = 24 + era * 2.5 + (i % 2) * 12;
        const island = new THREE.Group();
        island.position.set(Math.cos(ang) * dist, -0.8, Math.sin(ang) * dist);
        const shelf = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.4, 2.4, 12), beachMat);
        island.add(shelf);
        const ridge = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.85, 11 + era * 2.4 + (i % 3) * 4, 10), landMat);
        ridge.position.y = 4.6 + era * 0.8;
        island.add(ridge);
        const peak = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * 0.32, 0), rockMat);
        peak.position.set(rad * 0.28, 5.2, -rad * 0.15);
        island.add(peak);
        st.horizonGroup.add(island);
      }
    };

    const rebuildRoadAndLanterns = () => {
      const st = sceneRef.current;
      if (!st) return;
      const realm = propsRef.current.realm;
      clearGroup(st.roadGroup);

      const net = buildRoadNetwork(realm.buildings, realm.seed, realm.islandRadius);
      st.roadNetwork = net;

      for (const edge of net.edges) {
        const edgeGeo = buildRoadRibbonGeometry(edge.points, 0.96);
        const edgeMesh = new THREE.Mesh(edgeGeo, roadEdgeMat);
        edgeMesh.receiveShadow = true;
        st.roadGroup.add(edgeMesh);

        const raisedPts = edge.points.map((p) => ({ x: p.x, y: p.y + 0.025, z: p.z }));
        const centerGeo = buildRoadRibbonGeometry(raisedPts, 0.68);
        const centerMesh = new THREE.Mesh(centerGeo, roadMat);
        centerMesh.receiveShadow = true;
        st.roadGroup.add(centerMesh);
      }

      const padGeo = new THREE.CylinderGeometry(1.05, 1.15, 0.14, 10);
      const postGeo = new THREE.CylinderGeometry(0.055, 0.075, 1.85, 7);
      const lampGeo = new THREE.SphereGeometry(0.15, 8, 8);

      net.nodes.forEach((node, idx) => {
        const py = getRealmGroundHeight(node.doorX, node.doorZ, realm.seed, realm.islandRadius);
        const pad = new THREE.Mesh(padGeo, roadMat);
        pad.position.set(node.doorX, Math.max(0.18, py + 0.05), node.doorZ);
        pad.receiveShadow = true;
        st.roadGroup.add(pad);

        const degree = net.adjacency[node.id]?.length ?? 0;
        if (degree >= 2 || node.kind === 'keep' || idx % 2 === 0) {
          const lx = node.doorX + Math.cos(node.doorAngle) * 1.3;
          const lz = node.doorZ - Math.sin(node.doorAngle) * 1.3;
          const ly = getRealmGroundHeight(lx, lz, realm.seed, realm.islandRadius);
          if (ly > 0.3) {
            const post = new THREE.Mesh(postGeo, postMat);
            post.position.set(lx, ly + 0.88, lz);
            st.roadGroup.add(post);
            const lamp = new THREE.Mesh(lampGeo, lanternMat);
            lamp.position.set(lx, ly + 1.88, lz);
            st.roadGroup.add(lamp);
          }
        }
      });
    };

    const rebuildTerrainAndTheme = () => {
      const st = sceneRef.current;
      if (!st) return;
      const realm = propsRef.current.realm;
      const pal = BIOME_PALETTES[realm.biome] || BIOME_PALETTES.highlands;

      (waterMesh.material as THREE.MeshStandardMaterial).color.set(pal.waterColor);
      if (st.matPack) st.matPack.dispose();
      st.matPack = createBuildingMaterialPack(pal, realm.bannerColor, st.maxAniso);

      if (st.terrainMesh) {
        st.realmGroup.remove(st.terrainMesh);
        st.terrainMesh.geometry.dispose();
        (st.terrainMesh.material as THREE.Material).dispose();
      }

      const size = realm.islandRadius * 2.55;
      const segs = 96;
      const geo = new THREE.PlaneGeometry(size, size, segs, segs);
      geo.rotateX(-Math.PI / 2);

      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(posAttr.count * 3);
      const cGrassLow = new THREE.Color(pal.grassLow);
      const cGrassHigh = new THREE.Color(pal.grassHigh);
      const cSand = new THREE.Color(pal.sandColor);
      const cShallow = new THREE.Color(pal.shallowWater);
      const cRock = new THREE.Color(pal.rockColor);
      const cPlaza = new THREE.Color('#C8CCD2');

      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const vh = getRealmGroundHeight(vx, vz, realm.seed, realm.islandRadius);
        posAttr.setY(i, vh);
        const sqDist = Math.max(Math.abs(vx), Math.abs(vz));

        if (vh < -0.5) {
          _color.copy(cShallow).multiplyScalar(0.75);
        } else if (vh < 0.25) {
          _color.copy(cShallow).lerp(cSand, (vh + 0.5) / 0.75);
        } else if (vh < 0.92) {
          _color.copy(cSand);
        } else if (sqDist < 22.5 && (Math.abs(vx) < 9.8 || Math.abs(vz) < 9.8 || sqDist < 11.4)) {
          _color.copy(cPlaza);
        } else if (vh > 5.8) {
          _color.copy(cRock);
        } else {
          const t = Math.max(0, Math.min(1, (vh - 1.2) / 4.2));
          _color.copy(cGrassLow).lerp(cGrassHigh, t);
        }
        colors[i * 3] = _color.r;
        colors[i * 3 + 1] = _color.g;
        colors[i * 3 + 2] = _color.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const terrainMicro = createTerrainMicroTexture(st.maxAniso);
      const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: terrainMicro,
        roughness: 0.91,
        metalness: 0.02,
      });
      const terrain = new THREE.Mesh(geo, terrainMat);
      terrain.receiveShadow = true;
      terrain.castShadow = false;
      st.terrainMesh = terrain;
      st.realmGroup.add(terrain);

      clearGroup(st.gridGroup);
      const gridGeo = buildTerrainGridGeometry(realm.seed, realm.islandRadius);
      const gridLines = new THREE.LineSegments(gridGeo, gridLineMat);
      st.gridGroup.add(gridLines);

      rebuildBuildings();
      rebuildHorizon();
    };

    const rebuildBuildings = () => {
      const st = sceneRef.current;
      if (!st || !st.matPack) return;
      const realm = propsRef.current.realm;
      const pal = BIOME_PALETTES[realm.biome] || BIOME_PALETTES.highlands;

      clearGroup(st.buildingGroup);
      clearGroup(st.propsGroup);
      clearGroup(st.shipGroup);
      st.anims = [];
      st.doorPivots.clear();
      st.doorTargets.clear();
      st.roofGroups.clear();
      st.interiors.clear();
      st.ships = [];
      st.buildingHitMeshes = [];

      rebuildRoadAndLanterns();

      for (const b of realm.buildings) {
        const y = getRealmGroundHeight(b.x, b.z, realm.seed, realm.islandRadius);
        const built = buildCastleStructure(b.kind, b.level, st.matPack, b.x * 0.3 + b.z * 0.2);
        built.group.position.set(b.x, b.kind === 'dock' ? Math.max(-0.1, y) : y, b.z);
        built.group.rotation.y = b.rotation;
        st.buildingGroup.add(built.group);
        st.anims.push(...built.anims);
        if (built.doorPivot) {
          st.doorPivots.set(b.id, built.doorPivot);
          st.doorTargets.set(b.id, 0);
        }
        if (built.roofGroup) st.roofGroups.set(b.id, built.roofGroup);
        if (built.interior) st.interiors.set(b.id, built.interior);
        st.buildingHitMeshes.push({ id: b.id, x: b.x, y, z: b.z, radius: BUILDING_CATALOG[b.kind].radius });
      }

      // Rich lush forestry with REAL procedural bark & leaf/needle bump-mapped textures
      const { trees, rocks, shrubs, animals, sanctuaries } = generateRealmProps(
        realm.seed,
        realm.islandRadius,
        realm.biome,
        realm.buildings
      );
      st.treeCount = trees.length;

      const pines = trees.filter((t) => t.variant === 'pine');
      const broadleafs = trees.filter((t) => t.variant === 'broadleaf');
      const palms = trees.filter((t) => t.variant === 'palm');

      const barkTex = createBarkTextures(pal.trunkColor, st.maxAniso);
      const leafTex = createLeafCanopyTextures(pal.treePrimary, pal.treeSecondary, st.maxAniso);
      const trunkMat = new THREE.MeshStandardMaterial({
        map: barkTex.map,
        bumpMap: barkTex.bumpMap,
        bumpScale: 0.14,
        roughness: 0.94,
        metalness: 0.02,
      });
      const foliageMat = new THREE.MeshStandardMaterial({
        map: leafTex.map,
        bumpMap: leafTex.bumpMap,
        bumpScale: 0.16,
        roughness: 0.84,
        metalness: 0.02,
      });
      const c1 = new THREE.Color('#FFFFFF');
      const c2 = new THREE.Color('#D5E8B8');
      const cAutumn = new THREE.Color('#D8DF95');

      // 3-tier textured pines / cedars with flared roots
      if (pines.length > 0) {
        const tGeo = new THREE.CylinderGeometry(0.15, 0.34, 1.85, 8);
        tGeo.translate(0, 0.9, 0);
        const l1Geo = new THREE.ConeGeometry(1.42, 2.75, 9);
        l1Geo.translate(0, 2.48, 0);
        const l2Geo = new THREE.ConeGeometry(1.08, 2.3, 9);
        l2Geo.translate(0, 3.68, 0);
        const l3Geo = new THREE.ConeGeometry(0.72, 1.7, 9);
        l3Geo.translate(0, 4.74, 0);
        const tInst = new THREE.InstancedMesh(tGeo, trunkMat, pines.length);
        const l1Inst = new THREE.InstancedMesh(l1Geo, foliageMat, pines.length);
        const l2Inst = new THREE.InstancedMesh(l2Geo, foliageMat, pines.length);
        const l3Inst = new THREE.InstancedMesh(l3Geo, foliageMat, pines.length);
        tInst.castShadow = !isSoftwareGl;
        l1Inst.castShadow = !isSoftwareGl;
        l2Inst.castShadow = !isSoftwareGl;
        l1Inst.receiveShadow = true;
        l2Inst.receiveShadow = true;
        pines.forEach((tr, i) => {
          const ty = getRealmGroundHeight(tr.x, tr.z, realm.seed, realm.islandRadius);
          _pos.set(tr.x, ty - 0.16, tr.z);
          _euler.set(0, i * 1.1, 0);
          _quat.setFromEuler(_euler);
          _scale.setScalar(tr.scale);
          _mat4.compose(_pos, _quat, _scale);
          tInst.setMatrixAt(i, _mat4);
          l1Inst.setMatrixAt(i, _mat4);
          l2Inst.setMatrixAt(i, _mat4);
          l3Inst.setMatrixAt(i, _mat4);
          _color.copy(c1).lerp(c2, Math.max(0, Math.min(1, 0.45 + tr.hueShift * 3)));
          l1Inst.setColorAt(i, _color);
          l2Inst.setColorAt(i, _color.clone().multiplyScalar(1.04));
          l3Inst.setColorAt(i, _color.clone().multiplyScalar(1.09));
        });
        tInst.computeBoundingSphere();
        l1Inst.computeBoundingSphere();
        l2Inst.computeBoundingSphere();
        l3Inst.computeBoundingSphere();
        st.propsGroup.add(tInst, l1Inst, l2Inst, l3Inst);
      }

      // Multi-puff textured oak/broadleaf canopies with bark-textured flared trunks
      if (broadleafs.length > 0) {
        const tGeo = new THREE.CylinderGeometry(0.18, 0.38, 2.3, 8);
        tGeo.translate(0, 1.12, 0);
        const crMain = new THREE.IcosahedronGeometry(1.52, 1);
        crMain.translate(0, 3.08, 0);
        const crSide = new THREE.IcosahedronGeometry(1.08, 1);
        crSide.translate(0.65, 2.68, 0.35);
        const crSide2 = new THREE.IcosahedronGeometry(0.95, 1);
        crSide2.translate(-0.58, 2.74, -0.32);
        const tInst = new THREE.InstancedMesh(tGeo, trunkMat, broadleafs.length);
        const cMainInst = new THREE.InstancedMesh(crMain, foliageMat, broadleafs.length);
        const cSideInst = new THREE.InstancedMesh(crSide, foliageMat, broadleafs.length);
        const cSide2Inst = new THREE.InstancedMesh(crSide2, foliageMat, broadleafs.length);
        tInst.castShadow = !isSoftwareGl;
        cMainInst.castShadow = !isSoftwareGl;
        cMainInst.receiveShadow = true;
        cSideInst.castShadow = !isSoftwareGl;
        broadleafs.forEach((tr, i) => {
          const ty = getRealmGroundHeight(tr.x, tr.z, realm.seed, realm.islandRadius);
          _pos.set(tr.x, ty - 0.16, tr.z);
          _euler.set(0, i * 1.7, 0);
          _quat.setFromEuler(_euler);
          _scale.set(tr.scale * 1.08, tr.scale * 0.98, tr.scale * 1.08);
          _mat4.compose(_pos, _quat, _scale);
          tInst.setMatrixAt(i, _mat4);
          cMainInst.setMatrixAt(i, _mat4);
          cSideInst.setMatrixAt(i, _mat4);
          cSide2Inst.setMatrixAt(i, _mat4);
          _color.copy(c2).lerp(i % 5 === 0 ? cAutumn : c1, Math.max(0, Math.min(1, 0.35 + tr.hueShift * 2.5)));
          cMainInst.setColorAt(i, _color);
          cSideInst.setColorAt(i, _color.clone().multiplyScalar(1.04));
          cSide2Inst.setColorAt(i, _color.clone().multiplyScalar(0.95));
        });
        tInst.computeBoundingSphere();
        cMainInst.computeBoundingSphere();
        cSideInst.computeBoundingSphere();
        cSide2Inst.computeBoundingSphere();
        st.propsGroup.add(tInst, cMainInst, cSideInst, cSide2Inst);
      }

      if (palms.length > 0) {
        const tGeo = new THREE.CylinderGeometry(0.14, 0.28, 3.45, 8);
        tGeo.translate(0, 1.7, 0);
        const topGeo = new THREE.ConeGeometry(1.85, 0.98, 9);
        topGeo.translate(0, 3.45, 0);
        const tInst = new THREE.InstancedMesh(tGeo, trunkMat, palms.length);
        const topInst = new THREE.InstancedMesh(topGeo, foliageMat, palms.length);
        tInst.castShadow = !isSoftwareGl;
        topInst.castShadow = !isSoftwareGl;
        palms.forEach((tr, i) => {
          const ty = getRealmGroundHeight(tr.x, tr.z, realm.seed, realm.islandRadius);
          _pos.set(tr.x, ty - 0.14, tr.z);
          _euler.set(0.08, i * 2.1, 0.05);
          _quat.setFromEuler(_euler);
          _scale.setScalar(tr.scale);
          _mat4.compose(_pos, _quat, _scale);
          tInst.setMatrixAt(i, _mat4);
          topInst.setMatrixAt(i, _mat4);
          topInst.setColorAt(i, c2);
        });
        tInst.computeBoundingSphere();
        topInst.computeBoundingSphere();
        st.propsGroup.add(tInst, topInst);
      }

      // Rocks & glowing ore veins
      const plainRocks = rocks.filter((r) => !r.hasOre);
      const oreRocks = rocks.filter((r) => r.hasOre);
      if (plainRocks.length > 0) {
        const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);
        const rockMat = new THREE.MeshStandardMaterial({ color: pal.rockColor, roughness: 0.92, metalness: 0.04 });
        const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, plainRocks.length);
        rockInst.castShadow = !isSoftwareGl;
        rockInst.receiveShadow = true;
        plainRocks.forEach((rk, i) => {
          const ry = getRealmGroundHeight(rk.x, rk.z, realm.seed, realm.islandRadius);
          _pos.set(rk.x, ry + 0.12 * rk.scale, rk.z);
          _euler.set(i * 0.4, rk.rotY, i * 0.3);
          _quat.setFromEuler(_euler);
          _scale.set(rk.scale * 1.25, rk.scale * 0.72, rk.scale);
          _mat4.compose(_pos, _quat, _scale);
          rockInst.setMatrixAt(i, _mat4);
        });
        rockInst.computeBoundingSphere();
        st.propsGroup.add(rockInst);
      }
      if (oreRocks.length > 0) {
        const oreGeo = new THREE.DodecahedronGeometry(1.15, 0);
        const oreInst = new THREE.InstancedMesh(oreGeo, st.matPack.oreGlow, oreRocks.length);
        oreInst.castShadow = !isSoftwareGl;
        oreRocks.forEach((rk, i) => {
          const ry = getRealmGroundHeight(rk.x, rk.z, realm.seed, realm.islandRadius);
          _pos.set(rk.x, ry + 0.28 * rk.scale, rk.z);
          _euler.set(i * 0.3, rk.rotY, i * 0.5);
          _quat.setFromEuler(_euler);
          _scale.set(rk.scale * 1.1, rk.scale * 0.9, rk.scale * 1.0);
          _mat4.compose(_pos, _quat, _scale);
          oreInst.setMatrixAt(i, _mat4);
        });
        oreInst.computeBoundingSphere();
        st.propsGroup.add(oreInst);
      }

      // Lush bushes, wildflowers & reeds
      const bushes = shrubs.filter((s) => s.kind === 'bush');
      const flowers = shrubs.filter((s) => s.kind === 'flower');
      const reeds = shrubs.filter((s) => s.kind === 'reed');
      if (bushes.length > 0) {
        const bGeo = new THREE.DodecahedronGeometry(0.66, 1);
        bGeo.translate(0, 0.38, 0);
        const bMat = new THREE.MeshStandardMaterial({ color: pal.treeSecondary, roughness: 0.88 });
        const bInst = new THREE.InstancedMesh(bGeo, bMat, bushes.length);
        bushes.forEach((sh, i) => {
          const sy = getRealmGroundHeight(sh.x, sh.z, realm.seed, realm.islandRadius);
          _pos.set(sh.x, sy - 0.05, sh.z);
          _euler.set(0, i * 1.3, 0);
          _quat.setFromEuler(_euler);
          _scale.set(sh.scale * 1.3, sh.scale * 0.72, sh.scale);
          _mat4.compose(_pos, _quat, _scale);
          bInst.setMatrixAt(i, _mat4);
        });
        bInst.computeBoundingSphere();
        st.propsGroup.add(bInst);
      }
      if (flowers.length > 0) {
        const fGeo = new THREE.SphereGeometry(0.24, 6, 5);
        fGeo.translate(0, 0.2, 0);
        const fMat = new THREE.MeshStandardMaterial({ color: pal.flowerColor, roughness: 0.74 });
        const fInst = new THREE.InstancedMesh(fGeo, fMat, flowers.length);
        flowers.forEach((sh, i) => {
          const sy = getRealmGroundHeight(sh.x, sh.z, realm.seed, realm.islandRadius);
          _pos.set(sh.x, sy, sh.z);
          _euler.set(0, i * 0.9, 0);
          _quat.setFromEuler(_euler);
          _scale.setScalar(sh.scale);
          _mat4.compose(_pos, _quat, _scale);
          fInst.setMatrixAt(i, _mat4);
        });
        fInst.computeBoundingSphere();
        st.propsGroup.add(fInst);
      }
      if (reeds.length > 0) {
        const rGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.25, 5);
        rGeo.translate(0, 0.6, 0);
        const rMat = new THREE.MeshStandardMaterial({ color: '#7D9E4A', roughness: 0.9 });
        const rInst = new THREE.InstancedMesh(rGeo, rMat, reeds.length);
        reeds.forEach((sh, i) => {
          const sy = getRealmGroundHeight(sh.x, sh.z, realm.seed, realm.islandRadius);
          _pos.set(sh.x, sy - 0.1, sh.z);
          _euler.set(0.08, i * 1.4, 0.08);
          _quat.setFromEuler(_euler);
          _scale.setScalar(sh.scale);
          _mat4.compose(_pos, _quat, _scale);
          rInst.setMatrixAt(i, _mat4);
        });
        rInst.computeBoundingSphere();
        st.propsGroup.add(rInst);
      }

      // Initialize habitat sanctuaries & wildlife only on realm change (preserve live migrations!)
      if (st.animals.length === 0 || st.sanctuaries.length === 0) {
        clearGroup(st.wildlifeGroup);
        clearGroup(st.sanctuaryGroup);
        st.animals = [];
        st.sanctuaries = sanctuaries;
        st.sanctuaryMarkers.clear();
        st.habitatRelocationsTotal = 0;

        // Subtle natural mossy stone cairn & wildflower edge marking each sanctuary pocket
        const cairnMat = new THREE.MeshStandardMaterial({ color: pal.rockColor, roughness: 0.92 });
        const mossMat = new THREE.MeshStandardMaterial({ color: pal.treeSecondary, roughness: 0.9 });
        for (const hab of sanctuaries) {
          const mg = new THREE.Group();
          const hy = getRealmGroundHeight(hab.x, hab.z, realm.seed, realm.islandRadius);
          mg.position.set(hab.x, Math.max(0.2, hy), hab.z);
          for (let k = 0; k < 5; k++) {
            const ang = (k / 5) * Math.PI * 2;
            const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (k % 2) * 0.14, 0), k % 2 === 0 ? cairnMat : mossMat);
            stone.position.set(Math.cos(ang) * 4.8, 0.12, Math.sin(ang) * 4.8);
            stone.scale.set(1.2, 0.55, 1.0);
            mg.add(stone);
          }
          st.sanctuaryGroup.add(mg);
          st.sanctuaryMarkers.set(hab.id, mg);
        }

        for (const a of animals) {
          const built = buildAnimalMesh(a.kind);
          st.wildlifeGroup.add(built.group);
          const initX = a.homeX + Math.cos(a.phase) * a.radius * 0.5;
          const initZ = a.homeZ + Math.sin(a.phase) * a.radius * 0.5;
          st.animals.push({
            data: a,
            group: built.group,
            wingL: built.wingL,
            wingR: built.wingR,
            tail: built.tail,
            x: initX,
            z: initZ,
            vx: 0,
            vz: 0,
            yaw: a.phase,
            fleeTimer: 0,
            angle: a.phase,
            altBoost: 0,
          });
        }
        if (propsRef.current.onSanctuariesUpdate) {
          propsRef.current.onSanctuariesUpdate(st.sanctuaries.map((s) => ({ ...s })));
        }
      }

      // Dynamic Tenant Arrival Sync: preserve existing tenants & voids; spawn arrivals for new habitats & unstaffed buildings!
      const synced = syncVillagersWithBuildings(
        st.villagers,
        st.childVoids,
        realm.buildings,
        st.roadNetwork,
        realm.seed,
        realm.islandRadius,
        propsRef.current.tenantProfile
      );
      st.villagers = synced.villagers;
      st.childVoids = synced.childVoids;

      for (const v of synced.addedVillagers) {
        if (!st.workerRigs.has(v.id)) {
          const rig = buildWorkerMesh(v.tunicColor);
          rig.group.position.set(v.x, v.y, v.z);
          st.workerGroup.add(rig.group);
          st.workerRigs.set(v.id, rig);
        }
      }
      for (const cv of synced.addedVoids) {
        if (!st.voidMeshes.has(cv.id)) {
          const vm = buildChildVoidMesh(cv.color);
          vm.position.set(cv.x, cv.y, cv.z);
          st.voidGroup.add(vm);
          st.voidMeshes.set(cv.id, vm);
        }
      }

      if (propsRef.current.onVillagerRosterUpdate) {
        propsRef.current.onVillagerRosterUpdate(getVillagerRoster(st.villagers));
      }
      if (propsRef.current.onVoidsUpdate) {
        propsRef.current.onVoidsUpdate(getChildVoidRoster(st.childVoids, st.villagers));
      }

      // Sailing modern yachts / trade vessels
      const dockCount = realm.buildings.filter((b) => b.kind === 'dock').length;
      const chartBonus = propsRef.current.continent?.unlockedTechs.includes('compass_charts') ? 1 : 0;
      const shipCount = Math.min(5, 1 + dockCount + chartBonus);
      for (let i = 0; i < shipCount; i++) {
        const ship = buildTradeShipMesh(realm.bannerColor);
        st.shipGroup.add(ship);
        st.ships.push({
          group: ship,
          orbitRadius: realm.islandRadius * 1.12 + i * 10,
          speed: (i % 2 === 0 ? 1 : -1) * (0.065 + (i % 3) * 0.015),
          phase: (i / shipCount) * Math.PI * 2,
        });
      }
    };

    sceneRef.current = {
      scene,
      renderer,
      camera,
      controls,
      terrainMesh: null,
      waterMesh,
      waterBump,
      skyMat,
      sunDisc,
      moonDisc,
      stars,
      rainLines,
      rainBaseY,
      sunLight,
      hemiLight,
      fog,
      cloudMat,
      lanternMat,
      realmGroup,
      roadGroup,
      gridGroup,
      buildingGroup,
      propsGroup,
      wildlifeGroup,
      sanctuaryGroup,
      workerGroup,
      voidGroup,
      shipGroup,
      horizonGroup,
      cloudGroup,
      ghostGroup,
      ghostRing,
      ghostArrow,
      selectRing,
      agentGroup,
      agentDrones,
      beamLine,
      particles: [],
      particleGroup,
      matPack: null,
      anims: [],
      animals: [],
      sanctuaries: [],
      sanctuaryMarkers: new Map(),
      habitatRelocationsTotal: 0,
      treeCount: 0,
      roadNetwork: { nodes: [], edges: [], adjacency: {} },
      doorPivots: new Map(),
      doorTargets: new Map(),
      roofGroups: new Map(),
      interiors: new Map(),
      villagers: [],
      childVoids: [],
      workerRigs: new Map(),
      voidMeshes: new Map(),
      worldClock: createInitialWorldClock(),
      antiStuckTotal: 0,
      rosterTimer: 0,
      ecologyTimer: 0,
      ships: [],
      clouds,
      camGoalPos: null,
      camGoalTarget: null,
      lastTerrainKey: '',
      lastBuildingsKey: '',
      lastHorizonKey: '',
      buildingHitMeshes: [],
      maxAniso,
      requestRebuild: rebuildTerrainAndTheme,
      requestBuildings: rebuildBuildings,
      requestHorizon: rebuildHorizon,
    };

    controls.addEventListener('start', () => {
      if (sceneRef.current) {
        sceneRef.current.camGoalPos = null;
        sceneRef.current.camGoalTarget = null;
      }
    });

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const updateGhostAtPointer = (clientX: number, clientY: number) => {
      const st = sceneRef.current;
      if (!st || !st.terrainMesh) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(st.terrainMesh, false);
      if (hits.length === 0) return null;
      return hits[0].point;
    };

    const getPlacementPose = (pt: THREE.Vector3, pProps: RealmViewportProps) => {
      const isGrid = pProps.placementGrid === 'grid';
      const px = isGrid ? snapToGridCoord(pt.x) : pt.x;
      const pz = isGrid ? snapToGridCoord(pt.z) : pt.z;
      const py = getRealmGroundHeight(px, pz, pProps.realm.seed, pProps.realm.islandRadius);
      const rawRot = Math.atan2(-px, -pz);
      const rot = isGrid ? snapRotation90(rawRot) : rawRot;
      return { px, pz, py, rot };
    };

    const onPointerMove = (e: PointerEvent) => {
      const st = sceneRef.current;
      const pProps = propsRef.current;
      if (!st) return;
      if (!pProps.buildKind || !pProps.isOwnRealm) {
        st.ghostRing.visible = false;
        st.ghostArrow.visible = false;
        return;
      }
      const pt = updateGhostAtPointer(e.clientX, e.clientY);
      if (!pt) {
        st.ghostRing.visible = false;
        st.ghostArrow.visible = false;
        return;
      }
      const { px, pz, py, rot } = getPlacementPose(pt, pProps);
      const def = BUILDING_CATALOG[pProps.buildKind];
      const dist = Math.hypot(px, pz);
      const minH = pProps.buildKind === 'dock' ? -0.35 : 0.75;
      let valid =
        dist <= pProps.realm.islandRadius * 0.72 &&
        py >= minH &&
        canAfford(pProps.realm.economy.resources, def.cost);
      if (valid) {
        for (const b of pProps.realm.buildings) {
          if (Math.hypot(px - b.x, pz - b.z) < def.radius + BUILDING_CATALOG[b.kind].radius - 0.5) {
            valid = false;
            break;
          }
        }
      }
      st.ghostRing.visible = true;
      st.ghostRing.position.set(px, Math.max(0.18, py + 0.22), pz);
      st.ghostRing.scale.setScalar(def.radius / 2.45);
      (st.ghostRing.material as THREE.MeshBasicMaterial).color.set(valid ? '#10B981' : '#EF4444');

      st.ghostArrow.visible = true;
      const doorDist = def.radius * 0.85;
      st.ghostArrow.position.set(
        px + Math.sin(rot) * doorDist,
        Math.max(0.32, py + 0.36),
        pz + Math.cos(rot) * doorDist
      );
      st.ghostArrow.rotation.order = 'YXZ';
      st.ghostArrow.rotation.set(Math.PI / 2, rot, 0);
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 6) return;

      const st = sceneRef.current;
      const pProps = propsRef.current;
      if (!st) return;

      const pt = updateGhostAtPointer(e.clientX, e.clientY);
      if (!pt) return;

      if (pProps.buildKind && pProps.isOwnRealm) {
        const { px, pz, rot } = getPlacementPose(pt, pProps);
        pProps.onPlaceBuilding(pProps.buildKind, px, pz, rot);
        return;
      }

      let bestId: string | null = null;
      let bestDist = Infinity;
      for (const bm of st.buildingHitMeshes) {
        const d = Math.hypot(pt.x - bm.x, pt.z - bm.z);
        if (d <= bm.radius + 0.85 && d < bestDist) {
          bestDist = d;
          bestId = bm.id;
        }
      }
      pProps.onSelectBuilding(bestId);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const cw = container.clientWidth;
      const ch = Math.max(1, container.clientHeight);
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (ev: Event) => ev.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    rebuildTerrainAndTheme();
    if (!isSoftwareGl) renderer.compile(scene, camera);

    const spawnBurst = (x: number, z: number, color: string) => {
      const st = sceneRef.current;
      if (!st) return;
      const realm = propsRef.current.realm;
      const y = getRealmGroundHeight(x, z, realm.seed, realm.islandRadius) + 1.4;
      const geo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
      const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65 });
      for (let i = 0; i < 14; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        st.particleGroup.add(mesh);
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.8 + Math.random() * 5.2;
        st.particles.push({
          mesh,
          vx: Math.cos(ang) * spd,
          vy: 4.5 + Math.random() * 5,
          vz: Math.sin(ang) * spd,
          life: 0,
          maxLife: 0.8 + Math.random() * 0.45,
        });
      }
    };

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const st = sceneRef.current;
      const pProps = propsRef.current;

      if (st) {
        while (pProps.fxQueueRef.current.length > 0) {
          const fx = pProps.fxQueueRef.current.shift()!;
          spawnBurst(fx.x, fx.z, fx.color);
        }

        const tKey = `${pProps.realm.ownerId}:${pProps.realm.seed}:${pProps.realm.biome}:${pProps.realm.bannerColor}`;
        if (st.lastTerrainKey !== tKey) {
          st.lastTerrainKey = tKey;
          st.lastBuildingsKey = '';
          // Full realm swap: reset tenants, voids & sanctuaries cleanly
          clearGroup(st.workerGroup);
          clearGroup(st.voidGroup);
          clearGroup(st.wildlifeGroup);
          clearGroup(st.sanctuaryGroup);
          st.villagers = [];
          st.childVoids = [];
          st.workerRigs.clear();
          st.voidMeshes.clear();
          st.animals = [];
          st.sanctuaries = [];
          st.requestRebuild();
        }
        const bKey = `${pProps.realm.buildings.map((b) => `${b.id}:${b.level}:${b.x.toFixed(1)},${b.z.toFixed(1)}`).join('|')}:${pProps.continent?.unlockedTechs.includes('compass_charts') ? 'c' : ''}`;
        if (st.lastBuildingsKey !== bKey) {
          st.lastBuildingsKey = bKey;
          st.requestBuildings();
        }
        const hKey = `${pProps.realm.biome}:${pProps.continent?.era ?? 1}:${pProps.continent?.neighborCount ?? 3}`;
        if (st.lastHorizonKey !== hKey) {
          st.lastHorizonKey = hKey;
          st.requestHorizon();
        }

        // ── Daemons 1 & 2: Chronos (Day/Night) & Tempest (Dynamic Weather) ──
        st.worldClock.paused = Boolean(pProps.clockPaused);
        if (pProps.weatherOverride && pProps.weatherOverride !== 'auto') {
          st.worldClock.weatherAuto = false;
          st.worldClock.weather = pProps.weatherOverride;
        } else {
          st.worldClock.weatherAuto = true;
        }
        stepAtmosphereDaemons(st.worldClock, dt);

        const pal = BIOME_PALETTES[pProps.realm.biome] || BIOME_PALETTES.highlands;
        const h = st.worldClock.timeOfDay;
        const sunAng = ((h - 6) / 12) * Math.PI; // 0 at dawn, PI/2 noon, PI dusk
        const sunElev = Math.sin(sunAng);
        const sunX = Math.cos(sunAng) * 140;
        const sunY = Math.max(-35, sunElev * 135);
        const sunZ = 58;
        st.sunDisc.position.set(sunX * 2.8, sunY * 2.8, sunZ * 2.8);
        st.sunDisc.visible = sunElev > -0.1;

        st.moonDisc.position.set(-sunX * 2.7, Math.max(-30, -sunElev * 125) * 2.7, -sunZ * 2.6);
        st.moonDisc.visible = sunElev < 0.15;

        const nf = st.worldClock.nightFactor;
        const wf = st.worldClock.weatherIntensity;
        const duskAmt = Math.max(0, 1 - Math.abs(sunElev) * 3.4) * (h >= 4.5 && h <= 21 ? 1 : 0);

        // Sky dome & invisible horizon fog matched 1:1
        _tmpC1.set(pal.skyTop).lerp(new THREE.Color('#091326'), nf);
        _tmpC2.set('#7BB6E0').lerp(new THREE.Color('#E89A6C'), duskAmt * 0.7).lerp(new THREE.Color('#16233E'), nf);
        _tmpC3.set(pal.skyHorizon).lerp(new THREE.Color('#F2B27A'), duskAmt * 0.75).lerp(new THREE.Color('#1B2942'), nf);
        if (st.worldClock.weather === 'overcast' || st.worldClock.weather === 'rain') {
          _tmpC1.lerp(new THREE.Color('#475569'), wf * 0.65);
          _tmpC2.lerp(new THREE.Color('#64748B'), wf * 0.6);
          _tmpC3.lerp(new THREE.Color('#94A3B8'), wf * 0.55);
        } else if (st.worldClock.weather === 'golden_mist') {
          _tmpC3.lerp(new THREE.Color('#F7D59C'), 0.45);
        }
        st.skyMat.uniforms.uTopColor.value.copy(_tmpC1);
        st.skyMat.uniforms.uMidColor.value.copy(_tmpC2);
        st.skyMat.uniforms.uHorizonColor.value.copy(_tmpC3);
        st.fog.color.copy(_tmpC3);
        st.scene.background = _tmpC3;
        st.fog.density =
          st.worldClock.weather === 'golden_mist'
            ? 0.0029
            : st.worldClock.weather === 'rain'
            ? 0.0028
            : st.worldClock.weather === 'overcast'
            ? 0.0024
            : 0.00185;

        // Smooth sunlight/moonlight transition
        if (sunElev > 0) {
          st.sunLight.position.set(sunX * 0.55, Math.max(18, sunY * 0.65), 48);
          st.sunLight.color.set(pal.sunColor).lerp(new THREE.Color('#FFAA66'), duskAmt * 0.75);
          st.sunLight.intensity = THREE.MathUtils.lerp(2.45, 0.75, nf) * (1 - wf * 0.42);
        } else {
          st.sunLight.position.set(-55, 62, -44);
          st.sunLight.color.set('#A5C4FA');
          st.sunLight.intensity = 0.68;
        }
        st.hemiLight.intensity = THREE.MathUtils.lerp(0.95, 0.34, nf);
        st.cloudMat.color.set('#FFFFFF').lerp(new THREE.Color('#64748B'), wf * 0.65).lerp(new THREE.Color('#27354F'), nf * 0.85);
        (st.stars.material as THREE.PointsMaterial).opacity = nf * (1 - wf * 0.7);

        // Window glass & lantern illumination responds live to dusk/night/storms!
        const lf = st.worldClock.lampFactor;
        st.lanternMat.emissiveIntensity = 0.35 + lf * 1.45;
        if (st.matPack) {
          st.matPack.glass.emissiveIntensity = 0.12 + lf * 0.78;
          st.matPack.windowGlow.emissiveIntensity = 0.4 + lf * 1.25;
          st.matPack.condoFacade.emissiveIntensity = 0.22 + lf * 1.15;
        }

        // Dynamic Rain Streaks animation
        const isRain = st.worldClock.weather === 'rain';
        st.rainLines.visible = isRain;
        if (isRain) {
          (st.rainLines.material as THREE.LineBasicMaterial).opacity = Math.min(0.55, st.worldClock.weatherIntensity * 0.6);
          const posArr = (st.rainLines.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
          const fall = dt * 44;
          for (let i = 0; i < st.rainBaseY.length; i++) {
            let y = posArr[i * 6 + 1] - fall;
            if (y < 0) y = 52;
            posArr[i * 6 + 1] = y;
            posArr[i * 6 + 4] = y - 2.4;
          }
          st.rainLines.geometry.attributes.position.needsUpdate = true;
        }

        // Grid overlay & cutaway roofs
        st.gridGroup.visible = Boolean(pProps.placementGrid === 'grid' && pProps.buildKind && pProps.isOwnRealm);
        st.roofGroups.forEach((roof, id) => {
          roof.visible = !(pProps.showInteriors || pProps.inspectBuildingId === id);
        });

        if (pProps.selectedBuildingId) {
          const bm = st.buildingHitMeshes.find((m) => m.id === pProps.selectedBuildingId);
          if (bm) {
            st.selectRing.visible = true;
            st.selectRing.position.set(bm.x, Math.max(0.18, bm.y + 0.18), bm.z);
            st.selectRing.scale.setScalar(bm.radius / 2.95);
          } else {
            st.selectRing.visible = false;
          }
        } else {
          st.selectRing.visible = false;
        }

        // Animated building sub-parts (wind turbines speed up with wind!)
        const wind = st.worldClock.windStrength;
        for (const a of st.anims) {
          if (a.kind === 'windmill') a.obj.rotation.z -= dt * (1.2 + wind * 0.9);
          else if (a.kind === 'saw') a.obj.rotation.x += dt * 5.2;
          else if (a.kind === 'flag') a.obj.rotation.y = Math.sin(elapsed * (3.2 + wind * 2) + a.phase) * 0.28;
          else if (a.kind === 'ringX') a.obj.rotation.x += dt * 0.9;
          else if (a.kind === 'ringY') a.obj.rotation.y -= dt * 1.25;
          else if (a.kind === 'bob') a.obj.position.y = 6.2 + Math.sin(elapsed * 2.2 + a.phase) * 0.35;
          else if (a.kind === 'crane') a.obj.rotation.y = Math.sin(elapsed * 0.7 + a.phase) * 0.55;
          else if (a.kind === 'flame') {
            const s = 0.88 + Math.sin(elapsed * 12 + a.phase) * 0.16;
            a.obj.scale.set(s, 0.9 + Math.cos(elapsed * 9) * 0.22, s);
          } else if (a.kind === 'smoke') {
            const cycle = ((elapsed * 0.65 + a.phase) % 1 + 1) % 1;
            a.obj.position.y = 4.6 + cycle * 2.8;
            a.obj.scale.setScalar(0.55 + cycle * 1.15);
          }
        }

        // ── Daemons 4-8: Wayfarer, Quartermaster, Foreman, Sentinel, Hearthkeeper ──
        if (st.villagers.length > 0) {
          const isNight = isNightSchedule(st.worldClock.timeOfDay);
          const rescues = stepVillagers(
            st.villagers,
            dt,
            pProps.realm.buildings,
            st.roadNetwork,
            st.interiors,
            st.doorTargets,
            pProps.realm.seed,
            pProps.realm.islandRadius,
            isNight
          );
          st.antiStuckTotal += rescues;

          for (const v of st.villagers) {
            const rig = st.workerRigs.get(v.id);
            if (!rig) continue;
            rig.group.position.set(v.x, v.y, v.z);
            rig.group.rotation.y = v.yaw;

            if (v.sleeping) {
              // Lie cozy on loft bed
              rig.bodyPivot.position.y = 0.16;
              rig.bodyPivot.rotation.x = -Math.PI * 0.48;
              rig.legL.rotation.x = 0;
              rig.legR.rotation.x = 0;
              rig.armL.rotation.x = 0.2;
              rig.armR.rotation.x = 0.2;
            } else {
              rig.bodyPivot.rotation.x = 0;
              if (v.usingItem === 'sofa') {
                // Relaxed seated posture on sectional sofa watching TV
                rig.bodyPivot.position.y = -0.2;
                rig.bodyPivot.rotation.x = -0.14;
                rig.legL.rotation.x = -Math.PI * 0.48;
                rig.legR.rotation.x = -Math.PI * 0.46;
                rig.armL.rotation.x = -0.32 + Math.sin(elapsed * 1.4 + v.stepPhase) * 0.05;
                rig.armR.rotation.x = -0.38 + Math.cos(elapsed * 1.2 + v.stepPhase) * 0.05;
              } else if (v.seated) {
                rig.bodyPivot.position.y = -0.18;
                rig.legL.rotation.x = -Math.PI * 0.45;
                rig.legR.rotation.x = -Math.PI * 0.45;
                rig.armL.rotation.x = -0.58 + Math.sin(elapsed * 4.2 + v.stepPhase) * 0.12;
                rig.armR.rotation.x = -0.58 + Math.cos(elapsed * 3.8 + v.stepPhase) * 0.12;
              } else if (v.usingItem === 'kitchen') {
                // Standing prep/cooking gesture at kitchen counter
                rig.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 3.6 + v.stepPhase)) * 0.02;
                rig.legL.rotation.x = 0.05;
                rig.legR.rotation.x = -0.05;
                rig.armL.rotation.x = -0.78 + Math.sin(elapsed * 4.6 + v.stepPhase) * 0.18;
                rig.armR.rotation.x = -0.84 + Math.cos(elapsed * 4.2 + v.stepPhase) * 0.22;
              } else if (v.usingItem === 'courtyard') {
                // Relaxed outdoor courtyard lounging
                rig.bodyPivot.position.y = Math.sin(elapsed * 1.8 + v.stepPhase) * 0.015;
                rig.legL.rotation.x = 0;
                rig.legR.rotation.x = 0;
                rig.armL.rotation.x = -0.18;
                rig.armR.rotation.x = -0.18;
              } else if (v.stretching) {
                rig.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 3.2)) * 0.04;
                rig.legL.rotation.x = 0;
                rig.legR.rotation.x = 0;
                rig.armL.rotation.x = -2.6 + Math.sin(elapsed * 4) * 0.18;
                rig.armR.rotation.x = -2.6 + Math.sin(elapsed * 4) * 0.18;
              } else if (v.workingAnim) {
                rig.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 5.2 + v.stepPhase)) * 0.04;
                rig.legL.rotation.x = 0.12;
                rig.legR.rotation.x = -0.12;
                rig.armL.rotation.x = -0.9 + Math.sin(elapsed * 7.5 + v.stepPhase) * 0.48;
                rig.armR.rotation.x = -0.9 - Math.sin(elapsed * 7.5 + v.stepPhase) * 0.48;
              } else {
                const walking =
                  v.task === 'commute_work' ||
                  v.task === 'deliver_storage' ||
                  v.task === 'commute_home' ||
                  v.task === 'climb_stairs' ||
                  v.task === 'exiting_door';
                const swing = walking ? Math.sin(v.stepPhase) * 0.65 : 0;
                const bob = walking ? Math.abs(Math.sin(v.stepPhase)) * 0.06 : 0;
                rig.bodyPivot.position.y = bob;
                rig.legL.rotation.x = swing;
                rig.legR.rotation.x = -swing;
                if (v.carrying) {
                  rig.armL.rotation.x = -0.85;
                  rig.armR.rotation.x = -0.85;
                } else {
                  rig.armL.rotation.x = -swing * 0.7;
                  rig.armR.rotation.x = swing * 0.7;
                }
              }
            }

            if (v.carrying) {
              rig.cargo.visible = true;
              (rig.cargo.material as THREE.MeshStandardMaterial).color.set(getCargoHex(v.carrying));
            } else {
              rig.cargo.visible = false;
            }
            rig.chatDisc.visible = v.chatting;
            if (v.chatting) {
              rig.chatDisc.position.y = 1.22 + Math.sin(elapsed * 6 + v.stepPhase) * 0.05;
            }
          }

          // Step & animate dependent child Voids following their parents everywhere
          stepChildVoids(st.childVoids, st.villagers, dt, elapsed);
          for (const cv of st.childVoids) {
            const vm = st.voidMeshes.get(cv.id);
            if (!vm) continue;
            vm.position.set(cv.x, cv.y, cv.z);
            vm.rotation.y = cv.yaw;
            const halo = vm.getObjectByName('voidHalo');
            if (halo) halo.rotation.z = elapsed * 1.8 + cv.bobPhase;
          }

          let openCount = 0;
          st.doorPivots.forEach((pivot, id) => {
            const target = st.doorTargets.get(id) ?? 0;
            if (target > 0.2) openCount += 1;
            pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, target, 6.5, dt);
          });

          if (pProps.followVillagerId) {
            const watched = st.villagers.find((v) => v.id === pProps.followVillagerId);
            if (watched) {
              controls.target.x = THREE.MathUtils.damp(controls.target.x, watched.x, 4.5, dt);
              controls.target.y = THREE.MathUtils.damp(controls.target.y, watched.y + 0.85, 4.5, dt);
              controls.target.z = THREE.MathUtils.damp(controls.target.z, watched.z, 4.5, dt);
            }
          }

          // Throttled live updates for Tenants, Voids, Sanctuaries, 10 Daemons & Atmosphere
          st.rosterTimer += dt;
          if (st.rosterTimer >= 0.65) {
            st.rosterTimer = 0;
            if (pProps.onVillagerRosterUpdate) {
              pProps.onVillagerRosterUpdate(getVillagerRoster(st.villagers));
            }
            if (pProps.onVoidsUpdate) {
              pProps.onVoidsUpdate(getChildVoidRoster(st.childVoids, st.villagers));
            }
            if (pProps.onSanctuariesUpdate) {
              pProps.onSanctuariesUpdate(st.sanctuaries.map((s) => ({ ...s })));
            }
            if (pProps.onAtmosphereUpdate) {
              pProps.onAtmosphereUpdate({
                timeOfDay: st.worldClock.timeOfDay,
                dayCount: st.worldClock.dayCount,
                phase: getDayPhaseLabel(st.worldClock.timeOfDay),
                weather: st.worldClock.weather,
              });
            }
            if (pProps.onDaemonsUpdate) {
              const pets = st.animals.filter((a) => a.data.kind === 'dog' || a.data.kind === 'cat' || a.data.kind === 'horse').length;
              const workBlds = pProps.realm.buildings.filter((b) => b.kind !== 'house');
              const staffedIds = new Set(st.villagers.map((v) => v.workBuildingId));
              const staffedCount = workBlds.filter((b) => staffedIds.has(b.id)).length;
              const staffedPct = workBlds.length > 0 ? `${Math.round((staffedCount / workBlds.length) * 100)}%` : '100%';
              pProps.onDaemonsUpdate(
                buildDaemonSnapshots(st.worldClock, pProps.realm, st.roadNetwork, st.villagers, {
                  antiStuckRecoveries: st.antiStuckTotal,
                  doorsActive: openCount,
                  citizensAtHome: st.villagers.filter((v) => v.insideBuildingId === v.homeBuildingId).length,
                  citizensAtWork: st.villagers.filter((v) => !v.insideBuildingId && v.loopStep >= 4 && v.loopStep <= 7).length,
                  citizensSleeping: st.villagers.filter((v) => v.sleeping).length,
                  animalCount: st.animals.length - pets,
                  petCount: pets,
                  treeCount: st.treeCount,
                  voidCount: st.childVoids.length,
                  sanctuaryCount: st.sanctuaries.length,
                  habitatRelocations: st.habitatRelocationsTotal,
                  staffedRatio: staffedPct,
                })
              );
            }
          }
        }

        // ── Daemon 10 (Ecology AI): Habitat Anomaly Check, Carrying Capacity & Strict Crowd Avoidance ──
        const extVillagers = st.villagers.filter((v) => !v.insideBuildingId);
        st.ecologyTimer += dt;
        if (st.ecologyTimer >= 1.5 && st.sanctuaries.length > 0) {
          st.ecologyTimer = 0;
          const blds = pProps.realm.buildings;
          for (const hab of st.sanctuaries) {
            let minBldDist = Infinity;
            for (const b of blds) {
              const d = Math.hypot(hab.x - b.x, hab.z - b.z) - BUILDING_CATALOG[b.kind].radius;
              if (d < minBldDist) minBldDist = d;
            }
            let nearHumans = 0;
            for (const v of extVillagers) {
              if (Math.hypot(hab.x - v.x, hab.z - v.z) < 16) nearHumans += 1;
            }
            const bldStress = Math.max(0, Math.min(1, (19 - minBldDist) / 14));
            const crowdStress = Math.max(0, Math.min(1, nearHumans / 4));
            hab.crowdStress = Math.max(bldStress, crowdStress * 0.75);
            // Natural carrying capacity adjusts dynamically with undisturbed habitat clearance
            const clearanceFactor = Math.max(0.45, Math.min(1.25, minBldDist / 24));
            hab.carryingCapacity = Math.max(3, Math.round(7 * clearanceFactor));

            // Anomaly detected (building encroached on habitat!) -> AI smoothly relocates sanctuary!
            if (hab.crowdStress > 0.52) {
              const others = st.sanctuaries.filter((s) => s.id !== hab.id).map((s) => ({ x: s.x, z: s.z }));
              const newSpot = findBestSanctuarySpot(
                pProps.realm.seed,
                pProps.realm.islandRadius,
                blds,
                others,
                hab.kind === 'pasture',
                Math.floor(elapsed * 13) + hab.relocations * 97
              );
              hab.x = newSpot.x;
              hab.z = newSpot.z;
              hab.crowdStress = 0;
              hab.relocations += 1;
              st.habitatRelocationsTotal += 1;
              const mg = st.sanctuaryMarkers.get(hab.id);
              if (mg) {
                const hy = getRealmGroundHeight(hab.x, hab.z, pProps.realm.seed, pProps.realm.islandRadius);
                mg.position.set(hab.x, Math.max(0.2, hy), hab.z);
              }
              // Migrate all animals assigned to this sanctuary to its new quiet pocket
              for (const an of st.animals) {
                if (an.data.habitatId === hab.id) {
                  an.data.homeX = hab.x + (Math.random() - 0.5) * 6;
                  an.data.homeZ = hab.z + (Math.random() - 0.5) * 6;
                }
              }
            }
          }
        }

        const habMap = new Map<string, HabitatSanctuary>();
        for (const h of st.sanctuaries) habMap.set(h.id, h);

        for (const an of st.animals) {
          const d = an.data;
          const hab = d.habitatId ? habMap.get(d.habitatId) : undefined;
          const tolerance = d.crowdTolerance ?? 14.5;

          // Compute repulsion vector from BOTH exterior human tenants AND human buildings
          let repX = 0;
          let repZ = 0;
          let nearestHuman = Infinity;
          for (const v of extVillagers) {
            const dx = an.x - v.x;
            const dz = an.z - v.z;
            const dist = Math.hypot(dx, dz);
            if (dist < nearestHuman) nearestHuman = dist;
            if (dist < tolerance && dist > 0.01) {
              const w = (tolerance - dist) / tolerance;
              repX += (dx / dist) * w * 2.1;
              repZ += (dz / dist) * w * 2.1;
            }
          }
          for (const b of pProps.realm.buildings) {
            const avoidR = BUILDING_CATALOG[b.kind].radius + 11.5;
            const dx = an.x - b.x;
            const dz = an.z - b.z;
            const dist = Math.hypot(dx, dz);
            if (dist < avoidR && dist > 0.01) {
              const w = (avoidR - dist) / avoidR;
              repX += (dx / dist) * w * 1.9;
              repZ += (dz / dist) * w * 1.9;
            }
          }

          if (d.kind === 'bird') {
            an.angle += dt * (0.34 + wind * 0.12);
            const bx = d.homeX + Math.cos(an.angle) * d.radius;
            const bz = d.homeZ + Math.sin(an.angle) * d.radius;
            an.x = bx;
            an.z = bz;
            const targetBoost = nearestHuman < 14 ? 4.5 : 0;
            an.altBoost = THREE.MathUtils.damp(an.altBoost, targetBoost, 2.2, dt);
            const by = 17 + an.altBoost + Math.sin(elapsed * 0.9 + d.phase) * 2.4;
            an.group.position.set(bx, by, bz);
            an.group.rotation.y = -an.angle;
            const flap = Math.sin(elapsed * (nearestHuman < 14 ? 12 : 7.5) + d.phase) * 0.54;
            if (an.wingL) an.wingL.rotation.z = flap;
            if (an.wingR) an.wingR.rotation.z = -flap;
          } else {
            // ALL pets (dogs, cats, horses) AND wildlife strictly avoid human crowds and stay in their sanctuary communities!
            if (an.tail) {
              const wagSpd = d.kind === 'dog' ? 7.5 : 4.2;
              an.tail.rotation.y = Math.sin(elapsed * wagSpd + d.phase) * 0.34;
            }
            const repMag = Math.hypot(repX, repZ);
            if (repMag > 0.12) {
              const fleeSpeed = d.kind === 'deer' ? 5.6 : d.kind === 'horse' ? 4.8 : d.kind === 'dog' ? 4.2 : 3.0;
              an.fleeTimer = 1.6;
              an.vx = THREE.MathUtils.damp(an.vx, (repX / repMag) * fleeSpeed, 4.6, dt);
              an.vz = THREE.MathUtils.damp(an.vz, (repZ / repMag) * fleeSpeed, 4.6, dt);
            } else if (an.fleeTimer > 0) {
              an.fleeTimer = Math.max(0, an.fleeTimer - dt);
              // Ease back toward sanctuary center when away from crowds
              const hx = (hab?.x ?? d.homeX) - an.x;
              const hz = (hab?.z ?? d.homeZ) - an.z;
              const hl = Math.hypot(hx, hz) || 1;
              an.vx = THREE.MathUtils.damp(an.vx, (hx / hl) * 2.2, 2.5, dt);
              an.vz = THREE.MathUtils.damp(an.vz, (hz / hl) * 2.2, 2.5, dt);
            } else {
              an.angle += dt * (d.kind === 'horse' ? 0.18 : d.kind === 'cat' ? 0.22 : d.kind === 'dog' ? 0.26 : d.kind === 'deer' ? 0.2 : 0.12);
              const homeX = hab?.x ?? d.homeX;
              const homeZ = hab?.z ?? d.homeZ;
              const gx = homeX + Math.cos(an.angle) * d.radius;
              const gz = homeZ + Math.sin(an.angle * 0.85) * d.radius;
              const toGx = gx - an.x;
              const toGz = gz - an.z;
              const gLen = Math.hypot(toGx, toGz) || 1;
              const calmSpd = Math.min(d.kind === 'horse' ? 1.8 : d.kind === 'dog' ? 1.9 : d.kind === 'deer' ? 1.6 : 1.0, gLen * 0.9);
              an.vx = THREE.MathUtils.damp(an.vx, (toGx / gLen) * calmSpd, 3.0, dt);
              an.vz = THREE.MathUtils.damp(an.vz, (toGz / gLen) * calmSpd, 3.0, dt);
            }

            let nx = an.x + an.vx * dt;
            let nz = an.z + an.vz * dt;
            const nDist = Math.hypot(nx, nz);
            const maxR = pProps.realm.islandRadius * 0.72;
            if (nDist > maxR) {
              nx = (nx / nDist) * maxR;
              nz = (nz / nDist) * maxR;
            }
            const ny = getRealmGroundHeight(nx, nz, pProps.realm.seed, pProps.realm.islandRadius);
            if (ny > 0.55) {
              an.x = nx;
              an.z = nz;
            } else {
              an.vx *= -0.6;
              an.vz *= -0.6;
            }
            const spd = Math.hypot(an.vx, an.vz);
            const ay = getRealmGroundHeight(an.x, an.z, pProps.realm.seed, pProps.realm.islandRadius);
            const hopAmp = an.fleeTimer > 0 ? (d.kind === 'deer' ? 0.42 : 0.18) : d.kind === 'horse' ? 0.15 : 0.06;
            const hopFreq = an.fleeTimer > 0 ? 10.5 : d.kind === 'horse' ? 4.2 : 2.6;
            const hop = spd > 0.2 ? Math.abs(Math.sin(elapsed * hopFreq + d.phase)) * hopAmp : 0;
            an.group.position.set(an.x, Math.max(0.25, ay) + hop, an.z);
            if (spd > 0.18) {
              an.yaw = Math.atan2(an.vx, an.vz);
              an.group.rotation.y = an.yaw;
            }
          }
        }

        // Sailing vessels & drifting clouds
        for (const s of st.ships) {
          const ang = elapsed * s.speed + s.phase;
          const sx = Math.cos(ang) * s.orbitRadius;
          const sz = Math.sin(ang) * s.orbitRadius;
          s.group.position.set(sx, Math.sin(elapsed * 1.4 + s.phase) * 0.18, sz);
          s.group.rotation.y = -ang + (s.speed < 0 ? Math.PI : 0);
          s.group.rotation.z = Math.sin(elapsed * 1.1 + s.phase) * 0.05;
        }
        for (const cl of st.clouds) {
          const ang = cl.angle + elapsed * cl.speed * (0.8 + wind * 0.4);
          cl.obj.position.set(Math.cos(ang) * cl.radius, cl.y, Math.sin(ang) * cl.radius);
        }

        // Orbiting AI Studio Agent Drones
        const busyBoost = pProps.aiBusy ? 2.4 : 1.0;
        const droneRadius = pProps.aiBusy ? 11.5 : 18.0;
        st.agentDrones.forEach((drone, idx) => {
          const ang = elapsed * 0.42 * busyBoost + (idx * Math.PI) / 2;
          drone.position.set(
            Math.cos(ang) * droneRadius,
            15.2 + Math.sin(elapsed * 1.6 + idx) * 1.2,
            Math.sin(ang) * droneRadius
          );
          drone.lookAt(0, 5.2, 0);
        });
        if (pProps.aiBusy && st.agentDrones[1]) {
          const posArr = (st.beamLine.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
          const d = st.agentDrones[1].position;
          posArr[0] = d.x;
          posArr[1] = d.y;
          posArr[2] = d.z;
          posArr[3] = 0;
          posArr[4] = 5.2;
          posArr[5] = 0;
          st.beamLine.geometry.attributes.position.needsUpdate = true;
          st.beamLine.visible = true;
        } else {
          st.beamLine.visible = false;
        }

        // Particles
        for (let i = st.particles.length - 1; i >= 0; i--) {
          const pt = st.particles[i];
          pt.life += dt;
          pt.vy -= 14 * dt;
          pt.mesh.position.x += pt.vx * dt;
          pt.mesh.position.y += pt.vy * dt;
          pt.mesh.position.z += pt.vz * dt;
          const s = Math.max(0.01, 1 - pt.life / pt.maxLife);
          pt.mesh.scale.setScalar(s);
          if (pt.life >= pt.maxLife) {
            st.particleGroup.remove(pt.mesh);
            st.particles.splice(i, 1);
          }
        }

        if (st.camGoalPos && st.camGoalTarget) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, st.camGoalPos.x, 4.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, st.camGoalPos.y, 4.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, st.camGoalPos.z, 4.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, st.camGoalTarget.x, 4.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, st.camGoalTarget.y, 4.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, st.camGoalTarget.z, 4.5, dt);
          if (camera.position.distanceTo(st.camGoalPos) < 0.25) {
            st.camGoalPos = null;
            st.camGoalTarget = null;
          }
        }

        st.waterBump.offset.x = elapsed * (0.02 + wind * 0.014);
        st.waterBump.offset.y = elapsed * (0.014 + wind * 0.01);
        waterMesh.position.y = Math.sin(elapsed * 0.78) * (0.08 + wind * 0.04);

        controls.update();
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      waterBump.dispose();
      asphaltTex.dispose();
      roadMat.dispose();
      roadEdgeMat.dispose();
      postMat.dispose();
      lanternMat.dispose();
      gridLineMat.dispose();
      cloudMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      skyMat.dispose();
      sceneRef.current?.matPack?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const st = sceneRef.current;
    if (!st) return;
    const preset = CAMERA_PRESETS[props.cameraPreset];
    if (!preset) return;
    st.camGoalPos = new THREE.Vector3(...preset.pos);
    st.camGoalTarget = new THREE.Vector3(...preset.target);
  }, [props.cameraPreset, props.cameraTrigger]);

  useEffect(() => {
    const st = sceneRef.current;
    if (!st || !props.timeJump) return;
    st.worldClock.timeOfDay = ((props.timeJump.hour % 24) + 24) % 24;
  }, [props.timeJump]);

  useEffect(() => {
    const st = sceneRef.current;
    if (!st || !props.inspectBuildingId) return;
    const b = props.realm.buildings.find((x) => x.id === props.inspectBuildingId);
    if (!b) return;
    const by = getRealmGroundHeight(b.x, b.z, props.realm.seed, props.realm.islandRadius);
    const sin = Math.sin(b.rotation);
    const cos = Math.cos(b.rotation);
    const dist = b.kind === 'keep' ? 19.8 : 9.4;
    const elev = b.kind === 'keep' ? 12.6 : 8.2;
    st.camGoalTarget = new THREE.Vector3(b.x, by + 1.5, b.z + (b.kind === 'keep' ? 1.8 : 0));
    st.camGoalPos = new THREE.Vector3(b.x + sin * dist + cos * 4.2, by + elev, b.z + cos * dist - sin * 4.2);
  }, [props.inspectBuildingId]);

  return (
    <div
      ref={mountRef}
      onContextMenu={(e) => e.preventDefault()}
      className="h-full w-full relative overflow-hidden select-none"
      style={{ touchAction: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
    />
  );
};
