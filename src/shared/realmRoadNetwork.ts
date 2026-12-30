import { BUILDING_CATALOG, type BuildingKind, type RealmBuilding } from './realmTypes.ts';
import { getRealmGroundHeight } from './realmGenerator.ts';

export interface RoadNode {
  id: string; // buildingId
  kind: BuildingKind;
  x: number;
  z: number;
  doorX: number;
  doorZ: number;
  doorAngle: number; // world yaw of building's front (+Z local)
  radius: number;
}

export interface RoadEdge {
  fromId: string;
  toId: string;
  points: Array<{ x: number; y: number; z: number }>;
  length: number;
}

export interface RoadNetwork {
  nodes: RoadNode[];
  edges: RoadEdge[];
  adjacency: Record<string, string[]>;
}

/**
 * Computes world-space door threshold for a building given its rotation.
 * All structures place their entrance on local +Z.
 */
export function getBuildingDoorWorld(b: RealmBuilding): {
  doorX: number;
  doorZ: number;
  outX: number;
  outZ: number;
  entryOffset: number;
} {
  const def = BUILDING_CATALOG[b.kind];
  const entryOffset =
    b.kind === 'keep'
      ? 7.15
      : b.kind === 'house'
      ? 1.9
      : b.kind === 'quarters'
      ? 2.25
      : Math.max(1.85, def.radius * 0.78);
  const sin = Math.sin(b.rotation);
  const cos = Math.cos(b.rotation);
  // Local (0, +Z) rotated by Y=b.rotation => (sin * z, cos * z)
  return {
    doorX: b.x + sin * entryOffset,
    doorZ: b.z + cos * entryOffset,
    outX: sin,
    outZ: cos,
    entryOffset,
  };
}

/**
 * Builds a crisp square orthogonal (Manhattan right-angle) downtown road grid
 * connecting every building doorway via right-angle avenues instead of circular paths.
 */
export function buildRoadNetwork(
  buildings: RealmBuilding[],
  seed: number,
  islandRadius: number
): RoadNetwork {
  const nodes: RoadNode[] = buildings.map((b) => {
    const def = BUILDING_CATALOG[b.kind];
    const door = getBuildingDoorWorld(b);
    return {
      id: b.id,
      kind: b.kind,
      x: b.x,
      z: b.z,
      doorX: door.doorX,
      doorZ: door.doorZ,
      doorAngle: b.rotation,
      radius: def.radius,
    };
  });

  const adjacency: Record<string, string[]> = {};
  for (const n of nodes) adjacency[n.id] = [];

  if (nodes.length <= 1) return { nodes, edges: [], adjacency };

  const sampleSegment = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    out: Array<{ x: number; y: number; z: number }>,
    skipFirst: boolean
  ) => {
    const segDist = Math.hypot(x1 - x0, z1 - z0);
    if (segDist < 0.08) return;
    const steps = Math.max(2, Math.min(12, Math.round(segDist / 2.6)));
    for (let s = skipFirst ? 1 : 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      const py = getRealmGroundHeight(px, pz, seed, islandRadius);
      out.push({ x: px, y: Math.max(0.18, py + 0.08), z: pz });
    }
  };

  // Snap corner turn onto the nearest clean square downtown avenue (0, ±10, ±23)
  const snapAvenue = (v: number) => {
    const avenues = [-23, -10, 0, 10, 23];
    let best = v;
    let bestD = Infinity;
    for (const av of avenues) {
      const d = Math.abs(v - av);
      if (d < bestD && d < 6.5) {
        bestD = d;
        best = av;
      }
    }
    return best;
  };

  const keepIdx = Math.max(0, nodes.findIndex((n) => n.kind === 'keep'));
  const inTree = new Set<number>([keepIdx]);
  const edges: RoadEdge[] = [];

  const pushEdge = (ai: number, bi: number) => {
    const a = nodes[ai];
    const b = nodes[bi];
    const dx = Math.abs(b.doorX - a.doorX);
    const dz = Math.abs(b.doorZ - a.doorZ);
    const dist = dx + dz; // Manhattan distance
    if (dist < 0.25) return;

    const pts: Array<{ x: number; y: number; z: number }> = [];
    // Choose orthogonal L-corner aligned cleanly to square grid avenues
    const xFirst = Math.abs(a.doorX) < Math.abs(b.doorX) ? true : (ai + bi) % 2 === 0;
    const cornerX = xFirst ? snapAvenue(b.doorX) : snapAvenue(a.doorX);
    const cornerZ = xFirst ? snapAvenue(a.doorZ) : snapAvenue(b.doorZ);

    if (Math.abs(a.doorX - b.doorX) < 1.2 || Math.abs(a.doorZ - b.doorZ) < 1.2) {
      sampleSegment(a.doorX, a.doorZ, b.doorX, b.doorZ, pts, false);
    } else {
      sampleSegment(a.doorX, a.doorZ, cornerX, cornerZ, pts, false);
      sampleSegment(cornerX, cornerZ, b.doorX, b.doorZ, pts, pts.length > 0);
    }
    if (pts.length < 2) return;

    edges.push({ fromId: a.id, toId: b.id, points: pts, length: dist });
    adjacency[a.id].push(b.id);
    adjacency[b.id].push(a.id);
  };

  // Prim's MST with Manhattan metric for clean grid streets
  while (inTree.size < nodes.length) {
    let bestA = -1;
    let bestB = -1;
    let bestDist = Infinity;
    for (const aIdx of inTree) {
      for (let bIdx = 0; bIdx < nodes.length; bIdx++) {
        if (inTree.has(bIdx)) continue;
        const d =
          Math.abs(nodes[aIdx].doorX - nodes[bIdx].doorX) +
          Math.abs(nodes[aIdx].doorZ - nodes[bIdx].doorZ);
        if (d < bestDist) {
          bestDist = d;
          bestA = aIdx;
          bestB = bIdx;
        }
      }
    }
    if (bestA < 0 || bestB < 0) break;
    inTree.add(bestB);
    pushEdge(bestA, bestB);
  }

  // Close downtown square blocks with up to 4 short orthogonal cross-street connectors
  let loopsAdded = 0;
  for (let i = 0; i < nodes.length && loopsAdded < 4; i++) {
    for (let j = i + 1; j < nodes.length && loopsAdded < 4; j++) {
      if (adjacency[nodes[i].id].includes(nodes[j].id)) continue;
      const d =
        Math.abs(nodes[i].doorX - nodes[j].doorX) +
        Math.abs(nodes[i].doorZ - nodes[j].doorZ);
      if (d < 22) {
        pushEdge(i, j);
        loopsAdded += 1;
      }
    }
  }

  return { nodes, edges, adjacency };
}

/**
 * Shortest-path BFS over the road graph, returning ordered world waypoints
 * along actual connected roads between two buildings.
 */
export function findRoadWaypoints(
  network: RoadNetwork,
  fromId: string,
  toId: string
): Array<{ x: number; z: number; buildingId?: string }> {
  if (fromId === toId) {
    const n = network.nodes.find((nd) => nd.id === toId);
    return n ? [{ x: n.doorX, z: n.doorZ, buildingId: n.id }] : [];
  }

  const queue: string[] = [fromId];
  const prev = new Map<string, string | null>([[fromId, null]]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === toId) break;
    for (const nxt of network.adjacency[cur] ?? []) {
      if (!prev.has(nxt)) {
        prev.set(nxt, cur);
        queue.push(nxt);
      }
    }
  }

  if (!prev.has(toId)) {
    const dst = network.nodes.find((nd) => nd.id === toId);
    return dst ? [{ x: dst.doorX, z: dst.doorZ, buildingId: dst.id }] : [];
  }

  const chain: string[] = [];
  let cursor: string | null = toId;
  while (cursor) {
    chain.unshift(cursor);
    cursor = prev.get(cursor) ?? null;
  }

  const waypoints: Array<{ x: number; z: number; buildingId?: string }> = [];
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i];
    const b = chain[i + 1];
    const edge = network.edges.find(
      (e) => (e.fromId === a && e.toId === b) || (e.fromId === b && e.toId === a)
    );
    if (!edge) continue;
    const pts = edge.fromId === a ? edge.points : [...edge.points].reverse();
    // Skip duplicate start except first segment
    for (let k = i === 0 ? 0 : 1; k < pts.length; k += 2) {
      waypoints.push({ x: pts[k].x, z: pts[k].z });
    }
    const last = pts[pts.length - 1];
    waypoints.push({ x: last.x, z: last.z, buildingId: b });
  }
  return waypoints;
}

/**
 * Enforces NO wall penetration for exterior walking agents.
 * Allows entering ONLY through the doorway arc of the target building.
 */
export function resolveWallCollision(
  x: number,
  z: number,
  buildings: RealmBuilding[],
  allowDoorBuildingId: string | null,
  agentRadius = 0.42
): { x: number; z: number } {
  let rx = x;
  let rz = z;
  for (const b of buildings) {
    if (b.id === allowDoorBuildingId) continue; // currently passing cleanly through its doorway
    const def = BUILDING_CATALOG[b.kind];
    const solidR = def.radius * 0.72 + agentRadius;
    const dx = rx - b.x;
    const dz = rz - b.z;
    const d = Math.hypot(dx, dz);
    if (d < solidR) {
      const nx = d > 0.001 ? dx / d : 1;
      const nz = d > 0.001 ? dz / d : 0;
      rx = b.x + nx * solidR;
      rz = b.z + nz * solidR;
    }
  }
  return { x: rx, z: rz };
}
