import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function createStoneTexture(baseHex: string, mortarHex: string, maxAniso = 4): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(baseHex);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const shade = 0.88 + (((r * 17 + c * 31 + 100) % 19) / 19) * 0.22;
      const col = base.clone().multiplyScalar(shade);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Modern architectural board-formed concrete panel texture.
 */
export function createConcretePanelTexture(baseHex = '#E5E4DE', maxAniso = 4): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(baseHex);
  const rows = 4;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shade = 0.94 + hash2d(c, r) * 0.1;
      ctx.fillStyle = `#${base.clone().multiplyScalar(shade).getHexString()}`;
      ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
      // subtle tie-rod dots
      ctx.fillStyle = 'rgba(70,78,90,0.22)';
      ctx.fillRect(c * cw + 7, r * rh + 7, 2.5, 2.5);
      ctx.fillRect((c + 1) * cw - 9, r * rh + 7, 2.5, 2.5);
      ctx.fillRect(c * cw + 7, (r + 1) * rh - 9, 2.5, 2.5);
      ctx.fillRect((c + 1) * cw - 9, (r + 1) * rh - 9, 2.5, 2.5);
    }
  }
  // Fine surface grain
  for (let i = 0; i < 650; i++) {
    const x = (hash2d(i, 1.3) * 256) | 0;
    const y = (hash2d(i, 7.9) * 256) | 0;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(40,48,60,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(85,95,110,0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * rh);
    ctx.lineTo(256, i * rh);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i * cw, 0);
    ctx.lineTo(i * cw, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Modern residential condo facade window-grid texture (albedo + emissive glow map).
 */
export function createCondoFacadeTextures(maxAniso = 4): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const [cMap, ctxM] = makeCanvas(512);
  const [cEm, ctxE] = makeCanvas(512);

  // Dark slate architectural mullions base
  ctxM.fillStyle = '#2B3544';
  ctxM.fillRect(0, 0, 512, 512);
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, 512, 512);

  const floors = 6;
  const units = 4;
  const fh = 512 / floors;
  const uw = 512 / units;

  for (let r = 0; r < floors; r++) {
    // Concrete floor slab band
    ctxM.fillStyle = '#DCDCD6';
    ctxM.fillRect(0, r * fh, 512, 13);

    for (let c = 0; c < units; c++) {
      const n = hash2d(c + 3, r * 1.7 + 1);
      const wx = c * uw + 10;
      const wy = r * fh + 16;
      const ww = uw - 20;
      const wh = fh - 22;

      // Subtle interior curtain/glass gradient
      const skyRefl = ctxM.createLinearGradient(wx, wy, wx, wy + wh);
      if (n > 0.34) {
        // Warm occupied condo unit
        skyRefl.addColorStop(0, '#96BFD8');
        skyRefl.addColorStop(0.45, '#D7BA8B');
        skyRefl.addColorStop(1, '#6C5943');
        ctxM.fillStyle = skyRefl;
        ctxM.fillRect(wx, wy, ww, wh);

        // Warm interior glow in emissive map
        const emGrad = ctxE.createLinearGradient(wx, wy, wx, wy + wh);
        const brightness = 0.55 + (n - 0.34) * 0.65;
        emGrad.addColorStop(0, `rgba(255, 226, 170, ${brightness * 0.45})`);
        emGrad.addColorStop(0.55, `rgba(248, 189, 104, ${brightness})`);
        emGrad.addColorStop(1, `rgba(205, 135, 65, ${brightness * 0.65})`);
        ctxE.fillStyle = emGrad;
        ctxE.fillRect(wx, wy, ww, wh);
      } else {
        // Cool unlit sky-reflective glass
        skyRefl.addColorStop(0, '#6F9DBE');
        skyRefl.addColorStop(0.5, '#3D627E');
        skyRefl.addColorStop(1, '#26394A');
        ctxM.fillStyle = skyRefl;
        ctxM.fillRect(wx, wy, ww, wh);
      }

      // Curtains silhouette on sides
      ctxM.fillStyle = 'rgba(240, 236, 226, 0.32)';
      ctxM.fillRect(wx, wy, ww * 0.14, wh);
      ctxM.fillRect(wx + ww * 0.86, wy, ww * 0.14, wh);

      // Vertical sliding glass mullion
      ctxM.fillStyle = '#242D3A';
      ctxM.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      ctxE.fillStyle = '#000000';
      ctxE.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);

      // Horizontal balcony handrail hint
      ctxM.fillStyle = 'rgba(220, 232, 242, 0.4)';
      ctxM.fillRect(wx, wy + wh * 0.62, ww, 3);
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const emissiveMap = new THREE.CanvasTexture(cEm);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;

  return { map, emissiveMap };
}

export function createTimberTexture(baseHex = '#8A5B39', maxAniso = 4): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(baseHex);
  for (let i = 0; i < 8; i++) {
    const y = i * 32;
    const shade = 0.85 + ((i * 13) % 7) * 0.04;
    ctx.fillStyle = `#${base.clone().multiplyScalar(shade).getHexString()}`;
    ctx.fillRect(0, y + 1, 256, 30);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, 256, 2);
    ctx.fillStyle = 'rgba(255,240,210,0.08)';
    for (let g = 0; g < 6; g++) {
      ctx.fillRect((g * 43 + i * 19) % 240, y + 6 + g * 3, 28, 1.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Realistic fibrous tree bark texture + linear bump map (deep vertical ridges, knots, subtle moss).
 */
export function createBarkTextures(baseHex = '#5B402D', maxAniso = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [cMap, ctxM] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  const base = new THREE.Color(baseHex);
  ctxM.fillStyle = baseHex;
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#7A7A7A';
  ctxB.fillRect(0, 0, size, size);

  // Vertical bark furrows and ridge plates
  for (let i = 0; i < 96; i++) {
    const x = (i / 96) * size + (hash2d(i, 2.1) - 0.5) * 4;
    const w = 2.5 + hash2d(i, 5.7) * 5.5;
    const dark = hash2d(i, 9.3) < 0.45;
    const shade = dark ? 0.52 + hash2d(i, 3.1) * 0.2 : 1.0 + hash2d(i, 6.2) * 0.28;
    const col = base.clone().multiplyScalar(shade);

    ctxM.strokeStyle = `#${col.getHexString()}`;
    ctxM.lineWidth = w;
    ctxM.beginPath();
    let py = 0;
    ctxM.moveTo(x, py);
    while (py < size) {
      py += 20;
      const sway = (hash2d(i, py * 0.13) - 0.5) * 6.5;
      ctxM.lineTo(x + sway, py);
    }
    ctxM.stroke();

    const bv = dark ? 35 : 210;
    ctxB.strokeStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.lineWidth = w;
    ctxB.beginPath();
    py = 0;
    ctxB.moveTo(x, py);
    while (py < size) {
      py += 20;
      const sway = (hash2d(i, py * 0.13) - 0.5) * 6.5;
      ctxB.lineTo(x + sway, py);
    }
    ctxB.stroke();
  }

  // Subtle horizontal knots & moss flecks
  for (let k = 0; k < 28; k++) {
    const kx = hash2d(k, 11.4) * size;
    const ky = hash2d(k, 17.8) * size;
    const kr = 3 + hash2d(k, 4.4) * 5;
    ctxM.fillStyle = k % 4 === 0 ? 'rgba(72, 108, 56, 0.35)' : 'rgba(28, 18, 12, 0.38)';
    ctxM.beginPath();
    ctxM.ellipse(kx, ky, kr * 1.4, kr * 0.65, 0, 0, Math.PI * 2);
    ctxM.fill();
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.5, 2.2);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.5, 2.2);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

/**
 * Rich mottled organic leaf & needle foliage texture + bump map so canopies look realistic instead of smooth plastic.
 */
export function createLeafCanopyTextures(primaryHex: string, secondaryHex: string, maxAniso = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [cMap, ctxM] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  const c1 = new THREE.Color(primaryHex);
  const c2 = new THREE.Color(secondaryHex);
  const cHi = c2.clone().offsetHSL(0.02, 0.05, 0.14);
  const cDark = c1.clone().multiplyScalar(0.62);

  ctxM.fillStyle = `#${cDark.getHexString()}`;
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#303030';
  ctxB.fillRect(0, 0, size, size);

  // Layer 520 crisp overlapping leaves/tufts for rich dappled depth
  for (let i = 0; i < 520; i++) {
    const x = hash2d(i, 3.7) * size;
    const y = hash2d(i, 8.2) * size;
    const r = 5 + hash2d(i, 12.6) * 11;
    const ang = hash2d(i, 19.1) * Math.PI * 2;
    const t = i / 520;
    const col = t < 0.35 ? cDark.clone().lerp(c1, t / 0.35) : t < 0.78 ? c1.clone().lerp(c2, (t - 0.35) / 0.43) : c2.clone().lerp(cHi, (t - 0.78) / 0.22);

    ctxM.fillStyle = `#${col.getHexString()}`;
    ctxM.beginPath();
    ctxM.ellipse(x, y, r * 1.18, r * 0.68, ang, 0, Math.PI * 2);
    ctxM.fill();

    const bv = Math.round(70 + t * 175);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.beginPath();
    ctxB.ellipse(x, y, r * 1.1, r * 0.62, ang, 0, Math.PI * 2);
    ctxB.fill();
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.5, 1.5);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.5, 1.5);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

/**
 * Subtle high-frequency terrain grass/soil micro-detail map multiplied with terrain vertex colors.
 */
export function createTerrainMicroTexture(maxAniso = 4): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#E8E8E8';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = hash2d(i, 4.1) * size;
    const y = hash2d(i, 15.3) * size;
    const v = 205 + ((hash2d(i, 2.9) * 48) | 0);
    const sz = 1.5 + hash2d(i, 7.1) * 4.2;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, sz, sz * 1.3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Modern asphalt road texture with aggregate grain & subtle center dashed lane line.
 */
export function createAsphaltRoadTexture(maxAniso = 4): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#525A66';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1400; i++) {
    const x = hash2d(i, 6.4) * size;
    const y = hash2d(i, 12.1) * size;
    const v = 68 + ((hash2d(i, 1.8) * 34) | 0);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Crisp dashed center divider
  ctx.fillStyle = 'rgba(241, 245, 249, 0.58)';
  for (let y = 8; y < size; y += 44) {
    ctx.fillRect(size * 0.5 - 3, y, 6, 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createAwningTexture(colorHex: string, maxAniso = 4): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  const stripes = 8;
  const sw = 128 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorHex : '#F8F2E4';
    ctx.fillRect(i * sw, 0, sw, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 14, 22, 0.48)');
  grad.addColorStop(0.55, 'rgba(10, 14, 22, 0.2)');
  grad.addColorStop(1, 'rgba(10, 14, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createSkyGradientTexture(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.56, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWaterBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const w =
        Math.sin(u * 4 + Math.cos(v * 3) * 0.9) * 0.35 +
        Math.cos(v * 5 - Math.sin(u * 2) * 0.8) * 0.3 +
        Math.sin((u + v) * 7) * 0.2 +
        Math.cos((u - v) * 9) * 0.15;
      const val = Math.max(0, Math.min(255, Math.round(128 + w * 96)));
      const idx = (y * size + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

export function createFoamRingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const x = (i * 53) % 256;
    const r = 10 + ((i * 19) % 22);
    const grad = ctx.createRadialGradient(x, 128, 2, x, 128, r);
    grad.addColorStop(0, 'rgba(240, 252, 255, 0.58)');
    grad.addColorStop(1, 'rgba(240, 252, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, 128 - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
