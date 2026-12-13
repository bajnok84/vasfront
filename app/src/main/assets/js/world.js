// Vasfront 4.0 — Rainy Storm Base Compound, Wet Asphalt Planar Reflections,
// Modular Blast Walls, Sandbag Emplacements, Downward Volumetric Floodlights & Battle Storytelling Props
import * as THREE from 'three';
import { WORLD_SIZE, HALF_WORLD } from './config.js';
import {
  createTerrainPBRTextures,
  createBasePadTexture,
  createConcreteHazardTextures,
  createCraterDecalTexture,
  createOreShaderMaterial,
  createOreGroundGlowTexture,
  createRockPBRTextures,
  createVolumetricBeamMaterial,
  createWetAsphaltPBRTextures,
  createCorrugatedBunkerPBRTextures,
  createContactShadowTexture,
  createWetPuddleOverlayMaterial
} from './textures.js';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

// Every ore field strictly satisfies Math.abs(x + z) > 18 && Math.abs(x) > 12 && Math.abs(z) > 12
// so zero yellow crystal clusters ever poke through the asphalt avenues.
const ORE_FIELD_SPOTS = [
  { x: -34, z: 62 },
  { x: 34, z: -62 },
  { x: 34, z: 62 },
  { x: -34, z: -62 },
  { x: -64, z: 24 },
  { x: 64, z: -24 },
  { x: -56, z: 15 },
  { x: 56, z: -15 },
  { x: -18, z: -34 },
  { x: 18, z: 34 }
];

function cloneTiledPBR(basePbr, repeatX, repeatY) {
  const cloneTex = (tex) => {
    if (!tex) return null;
    const t = tex.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.colorSpace = tex.colorSpace;
    t.anisotropy = Math.max(8, tex.anisotropy || 8);
    t.needsUpdate = true;
    return t;
  };
  return {
    map: cloneTex(basePbr.map),
    normalMap: cloneTex(basePbr.normalMap),
    roughnessMap: cloneTex(basePbr.roughnessMap)
  };
}

function createConvoyDashTexture() {
  const w = 64;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const vy = y / (h - 1);
    const endFade = Math.sin(vy * Math.PI);
    const endMask = THREE.MathUtils.clamp(endFade * 3.2, 0, 1);
    for (let x = 0; x < w; x++) {
      const vx = Math.abs(x / (w - 1) - 0.5) * 2.0;
      const edgeMask = 1.0 - smoothstep(0.62, 0.98, vx);
      const chip = valueNoise2(x * 0.28 + 3.1, y * 0.16 - 1.7);
      const scuff = valueNoise2(x * 0.11 - 5.2, y * 0.24 + 4.4);
      const wear = chip < 0.28 ? 0.18 : (0.58 + 0.42 * scuff);
      const alpha = THREE.MathUtils.clamp(endMask * edgeMask * wear * 0.72, 0, 1);
      const idx = (y * w + x) * 4;
      const tone = 0.78 + scuff * 0.22;
      d[idx] = Math.round(176 * tone);
      d[idx + 1] = Math.round(142 * tone);
      d[idx + 2] = Math.round(68 * tone);
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function hash2(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function ridgedFbm2(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2(x * freq, z * freq);
    const r = 1.0 - Math.abs(n * 2.0 - 1.0);
    sum += r * r * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mergeSimpleGeos(geos) {
  let totalVerts = 0;
  let hasColor = false;
  const nonIndexed = geos.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g.clone();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    if (ni.attributes.color) hasColor = true;
    totalVerts += ni.attributes.position.count;
    return ni;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
  let offset = 0;

  for (const g of nonIndexed) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const col = g.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);
      if (uv) {
        uvs[i2] = uv.getX(i);
        uvs[i2 + 1] = uv.getY(i);
      }
      if (colors) {
        if (col) {
          colors[i3] = col.getX(i);
          colors[i3 + 1] = col.getY(i);
          colors[i3 + 2] = col.getZ(i);
        } else {
          colors[i3] = 1;
          colors[i3 + 1] = 1;
          colors[i3 + 2] = 1;
        }
      }
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return merged;
}

function colorizeGeo(geo, hex, shadeFn = null) {
  const ni = geo.index ? geo.toNonIndexed() : geo;
  if (ni !== geo) geo.dispose();
  const pos = ni.attributes.position;
  const base = new THREE.Color(hex);
  const arr = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    tmp.copy(base);
    if (shadeFn) {
      shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i), tmp);
    }
    arr[i * 3] = tmp.r;
    arr[i * 3 + 1] = tmp.g;
    arr[i * 3 + 2] = tmp.b;
  }
  ni.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return ni;
}

function applyTriplanarUVs(geo, scale = 0.25) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    let u, v;
    if (ny >= nx && ny >= nz) {
      u = x * scale;
      v = z * scale;
    } else if (nx >= nz) {
      u = z * scale;
      v = y * scale;
    } else {
      u = x * scale;
      v = y * scale;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function buildCrystalClusterGeometry() {
  // Monumental 7-shard faceted hexagonal amber-gold crystal cluster (sharp flat facet normals)
  const shards = [];
  const specs = [
    { h: 3.15, r: 0.48, x: 0.0, z: 0.0, rx: 0.05, ry: 0.2, rz: -0.04, sx: 1.08, sz: 0.92 },
    { h: 2.48, r: 0.37, x: 0.46, z: 0.27, rx: 0.24, ry: 0.9, rz: -0.32, sx: 1.0, sz: 0.88 },
    { h: 2.28, r: 0.35, x: -0.44, z: 0.33, rx: 0.28, ry: 1.7, rz: 0.30, sx: 0.94, sz: 1.06 },
    { h: 2.04, r: 0.33, x: 0.29, z: -0.46, rx: -0.34, ry: 2.4, rz: -0.22, sx: 1.05, sz: 0.90 },
    { h: 1.82, r: 0.30, x: -0.43, z: -0.34, rx: -0.28, ry: 3.1, rz: 0.36, sx: 0.92, sz: 1.04 },
    { h: 1.42, r: 0.25, x: 0.72, z: -0.09, rx: -0.10, ry: 0.5, rz: -0.54, sx: 1.0, sz: 0.86 },
    { h: 1.32, r: 0.24, x: -0.68, z: 0.06, rx: 0.14, ry: 2.0, rz: 0.56, sx: 0.90, sz: 1.05 }
  ];

  for (const s of specs) {
    const shaftRaw = new THREE.CylinderGeometry(s.r * 0.62, s.r * 1.04, s.h * 0.68, 6);
    shaftRaw.translate(0, s.h * 0.34, 0);
    const shaft = shaftRaw.toNonIndexed();
    shaftRaw.dispose();
    shaft.computeVertexNormals();

    const tipRaw = new THREE.ConeGeometry(s.r * 0.62, s.h * 0.36, 6);
    tipRaw.translate(0, s.h * 0.68 + s.h * 0.18, 0);
    const tip = tipRaw.toNonIndexed();
    tipRaw.dispose();
    tip.computeVertexNormals();

    const spike = mergeSimpleGeos([shaft, tip]);
    spike.scale(s.sx, 1.0, s.sz);
    spike.rotateY(s.ry);
    spike.rotateX(s.rx);
    spike.rotateZ(s.rz);
    spike.translate(s.x, -0.18, s.z);
    shards.push(spike);
  }
  return mergeSimpleGeos(shards);
}

function buildOrePedestalGeometry() {
  // Dark shattered volcanic basalt rock collar anchoring each gold crystal cluster in the mud
  const parts = [];
  const core = new THREE.DodecahedronGeometry(1.08, 0);
  core.scale(1.18, 0.40, 1.12);
  core.translate(0, 0.06, 0);
  parts.push(core);

  const wedges = [
    { r: 0.60, x: 0.86, z: 0.24, sx: 1.25, sy: 0.54, sz: 0.92, ry: 0.4, rz: -0.22 },
    { r: 0.56, x: -0.82, z: 0.36, sx: 1.15, sy: 0.50, sz: 0.96, ry: 1.5, rz: 0.26 },
    { r: 0.54, x: 0.26, z: -0.88, sx: 1.08, sy: 0.52, sz: 1.20, ry: 2.3, rx: -0.24 },
    { r: 0.50, x: -0.56, z: -0.74, sx: 1.12, sy: 0.46, sz: 0.96, ry: 3.1, rx: -0.20 }
  ];
  for (const w of wedges) {
    const g = new THREE.DodecahedronGeometry(w.r, 0);
    g.scale(w.sx, w.sy, w.sz);
    if (w.rx) g.rotateX(w.rx);
    if (w.rz) g.rotateZ(w.rz);
    g.rotateY(w.ry);
    g.translate(w.x, 0.02, w.z);
    parts.push(g);
  }

  const merged = mergeSimpleGeos(parts);
  const pos = merged.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const crag = (Math.sin(x * 3.9 + z * 2.7) * Math.cos(y * 5.2)) * 0.11;
    pos.setXYZ(i, x + crag, Math.max(-0.28, y + crag * 0.65), z - crag * 0.8);
  }
  merged.computeVertexNormals();
  return applyTriplanarUVs(merged, 0.38);
}

function buildRockClusterGeometry() {
  // Stratified jagged basalt boulder outcrop with flanking crags and talus scree
  const parts = [];
  const p1 = new THREE.DodecahedronGeometry(2.05, 1);
  p1.scale(1.26, 0.82, 1.06);
  p1.translate(0, 0.12, 0);
  parts.push(p1);

  const p2 = new THREE.DodecahedronGeometry(1.48, 1);
  p2.scale(1.12, 0.96, 0.92);
  p2.rotateY(0.7);
  p2.translate(1.45, -0.26, 0.86);
  parts.push(p2);

  const p3 = new THREE.DodecahedronGeometry(1.28, 1);
  p3.scale(0.98, 0.72, 1.22);
  p3.rotateY(1.9);
  p3.translate(-1.32, -0.38, -0.78);
  parts.push(p3);

  const p4 = new THREE.DodecahedronGeometry(0.95, 0);
  p4.scale(1.25, 0.56, 0.95);
  p4.rotateY(2.6);
  p4.translate(-1.05, -0.78, 1.25);
  parts.push(p4);

  const p5 = new THREE.DodecahedronGeometry(0.82, 0);
  p5.scale(1.15, 0.48, 1.1);
  p5.rotateY(0.4);
  p5.translate(1.25, -0.82, -1.15);
  parts.push(p5);

  const merged = mergeSimpleGeos(parts);
  const pos = merged.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const macro = Math.sin(x * 1.9 + z * 1.6) * Math.cos(y * 2.5) * 0.24;
    const strata = Math.sin(y * 5.4 + x * 0.8) * 0.09;
    pos.setXYZ(i, x + macro + strata, y + Math.abs(macro) * 0.48, z - macro * 0.82 + strata * 0.6);
  }
  merged.computeVertexNormals();
  return applyTriplanarUVs(merged, 0.24);
}

function buildStormConiferGeometry() {
  // Multi-tier storm conifer (8+ radial segments throughout, zero 5-sided cones!):
  // gnarled dark wet bark trunk, exposed branches & dense irregular multi-tier dark pine foliage
  const parts = [];

  // Root flare & lower wet bark trunk (10 radial segments)
  const rootFlare = new THREE.CylinderGeometry(0.28, 0.48, 0.85, 10);
  rootFlare.translate(0.02, 0.42, 0.01);
  parts.push(colorizeGeo(rootFlare, 0x1a1410, (x, y, z, c) => {
    c.multiplyScalar(0.72 + smoothstep(0.0, 0.8, y) * 0.28);
  }));

  const lowerTrunk = new THREE.CylinderGeometry(0.18, 0.34, 2.35, 10);
  lowerTrunk.translate(0.03, 1.15, 0.02);
  parts.push(colorizeGeo(lowerTrunk, 0x221b15, (x, y, z, c) => {
    const bark = 0.72 + smoothstep(0.0, 1.5, y) * 0.28 + 0.08 * Math.sin(y * 5.2 + x * 9.0);
    c.multiplyScalar(bark);
  }));

  const upperTrunk = new THREE.CylinderGeometry(0.06, 0.18, 3.05, 8);
  upperTrunk.rotateZ(-0.04);
  upperTrunk.rotateX(0.025);
  upperTrunk.translate(0.10, 3.72, 0.06);
  parts.push(colorizeGeo(upperTrunk, 0x1e1812, (x, y, z, c) => {
    const sc = 0.80 + 0.18 * Math.sin(y * 3.4 + x * 6.0);
    c.multiplyScalar(sc);
  }));

  // Exposed dark wet bark branch limbs (8 radial segments)
  const limbs = [
    { len: 1.45, r0: 0.075, r1: 0.025, y: 1.75, yaw: 0.35, tilt: 1.24 },
    { len: 1.32, r0: 0.07, r1: 0.025, y: 2.15, yaw: 2.45, tilt: 1.20 },
    { len: 1.38, r0: 0.07, r1: 0.022, y: 2.65, yaw: 4.35, tilt: 1.14 },
    { len: 1.18, r0: 0.06, r1: 0.02, y: 3.18, yaw: 1.15, tilt: 1.08 },
    { len: 1.02, r0: 0.05, r1: 0.018, y: 3.72, yaw: 3.55, tilt: 1.02 },
    { len: 0.85, r0: 0.045, r1: 0.015, y: 4.28, yaw: 5.45, tilt: 0.96 }
  ];
  for (const lb of limbs) {
    const b = new THREE.CylinderGeometry(lb.r1, lb.r0, lb.len, 8);
    b.translate(0, lb.len * 0.5, 0);
    b.rotateZ(-lb.tilt);
    b.rotateY(lb.yaw);
    b.translate(0.06, lb.y, 0.04);
    parts.push(colorizeGeo(b, 0x1b1510));
  }

  // 18 irregular multi-tier dark storm-pine bough clusters (smooth detail-1 organic foliage, zero cones!)
  const boughs = [
    { x: 1.02, y: 2.05, z: 0.36, rx: 1.22, ry: 0.44, rz: 0.98, col: 0x101c14 },
    { x: -0.94, y: 2.18, z: 0.62, rx: 1.12, ry: 0.42, rz: 0.95, col: 0x152319 },
    { x: 0.14, y: 1.98, z: -1.04, rx: 1.06, ry: 0.44, rz: 1.14, col: 0x0d1711 },
    { x: -0.68, y: 2.48, z: -0.78, rx: 1.02, ry: 0.42, rz: 0.94, col: 0x132017 },
    { x: 0.84, y: 2.75, z: -0.56, rx: 0.98, ry: 0.44, rz: 0.90, col: 0x101c14 },
    { x: -0.88, y: 2.94, z: 0.16, rx: 0.94, ry: 0.42, rz: 0.96, col: 0x16241a },
    { x: 0.32, y: 3.12, z: 0.86, rx: 0.92, ry: 0.44, rz: 0.88, col: 0x18251b },
    { x: -0.44, y: 3.42, z: 0.62, rx: 0.84, ry: 0.40, rz: 0.82, col: 0x0f1a13 },
    { x: 0.68, y: 3.58, z: 0.14, rx: 0.82, ry: 0.40, rz: 0.78, col: 0x152319 },
    { x: -0.22, y: 3.82, z: -0.62, rx: 0.78, ry: 0.40, rz: 0.80, col: 0x0e1812 },
    { x: 0.48, y: 4.08, z: -0.36, rx: 0.70, ry: 0.40, rz: 0.68, col: 0x142118 },
    { x: -0.52, y: 4.24, z: 0.24, rx: 0.68, ry: 0.38, rz: 0.66, col: 0x111d15 },
    { x: 0.26, y: 4.52, z: 0.32, rx: 0.58, ry: 0.42, rz: 0.58, col: 0x16241a },
    { x: -0.20, y: 4.78, z: -0.18, rx: 0.52, ry: 0.42, rz: 0.50, col: 0x101c14 },
    { x: 0.22, y: 5.05, z: -0.06, rx: 0.42, ry: 0.44, rz: 0.42, col: 0x18261c },
    { x: -0.08, y: 5.32, z: 0.12, rx: 0.34, ry: 0.46, rz: 0.34, col: 0x132017 },
    { x: 0.10, y: 5.60, z: 0.04, rx: 0.25, ry: 0.48, rz: 0.25, col: 0x19281d },
    { x: 0.08, y: 5.88, z: 0.05, rx: 0.16, ry: 0.42, rz: 0.16, col: 0x15241a }
  ];

  boughs.forEach((bg, idx) => {
    const raw = new THREE.IcosahedronGeometry(1.0, 1);
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (g !== raw) raw.dispose();
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const jag = 0.78 + 0.34 * Math.sin(vx * 3.9 + idx * 1.7) * Math.cos(vz * 4.2 - idx * 1.1);
      const droop = (1.0 - Math.max(0, vy)) * 0.26 * Math.hypot(vx, vz);
      pos.setXYZ(i, vx * bg.rx * jag, vy * bg.ry * jag - droop, vz * bg.rz * jag);
    }
    g.rotateY(idx * 1.17);
    g.translate(bg.x, bg.y, bg.z);
    g.computeVertexNormals();
    parts.push(colorizeGeo(g, bg.col, (x, y, z, c) => {
      const relY = y - bg.y;
      const shade = THREE.MathUtils.clamp(0.72 + relY * 0.56 + (y - 2.0) * 0.05, 0.44, 1.22);
      c.multiplyScalar(shade);
    }));
  });

  const merged = mergeSimpleGeos(parts);
  return applyTriplanarUVs(merged, 0.5);
}

function buildBarrierGeometry() {
  // Authentic sloped-profile reinforced concrete Jersey barrier with crisp lower hazard chevron band
  const profile = new THREE.Shape();
  profile.moveTo(-0.46, 0.0);
  profile.lineTo(0.46, 0.0);
  profile.lineTo(0.46, 0.15);
  profile.lineTo(0.24, 0.38);
  profile.lineTo(0.16, 1.04);
  profile.lineTo(-0.16, 1.04);
  profile.lineTo(-0.24, 0.38);
  profile.lineTo(-0.46, 0.15);
  profile.closePath();

  const extruded = new THREE.ExtrudeGeometry(profile, {
    depth: 2.62,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03
  });
  extruded.translate(0, 0.03, -1.31);
  extruded.rotateY(Math.PI / 2);

  const geo = extruded.index ? extruded.toNonIndexed() : extruded;
  if (geo !== extruded) extruded.dispose();
  geo.computeVertexNormals();

  // Map lower apron (y <= 0.22) cleanly to concrete hazard chevron strip (v in 0.015..0.11)
  // and upper sloped faces cleanly to poured concrete formwork region (v in 0.16..0.96)
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.abs(norm.getY(i));
    const nx = Math.abs(norm.getX(i));
    let v;
    if (ny > 0.78) {
      v = 0.55 + (z + 0.46) * 0.32;
    } else if (y <= 0.20) {
      v = THREE.MathUtils.lerp(0.015, 0.105, THREE.MathUtils.clamp(y / 0.20, 0, 1));
    } else {
      v = THREE.MathUtils.lerp(0.18, 0.95, THREE.MathUtils.clamp((y - 0.20) / 0.88, 0, 1));
    }
    const u = nx > 0.75 ? (z + 0.46) / 0.92 : (x + 1.35) / 2.7;
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function buildSandbagEmplacementGeometry() {
  // U-shaped 4-course staggered military sandbag bunker parapet + internal ammo crates & duckboard
  const parts = [];

  const addBag = (x, y, z, yaw, pitch = 0) => {
    const g = new THREE.SphereGeometry(1.0, 8, 5);
    g.scale(0.43, 0.135, 0.235);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      // Slight flat-bottom settle and pinched bag ends
      const pinch = 1.0 - 0.18 * Math.pow(Math.abs(px) / 0.43, 2);
      pos.setXYZ(i, px, py < -0.05 ? -0.09 : py * pinch, pz * pinch);
    }
    g.computeVertexNormals();
    g.rotateX(pitch);
    g.rotateY(yaw);
    g.translate(x, y, z);
    const toneSeed = Math.sin(x * 7.3 + z * 5.1 + y * 11.7);
    const baseHex = toneSeed > 0.25 ? 0x454836 : toneSeed < -0.25 ? 0x363a2c : 0x3e4232;
    parts.push(colorizeGeo(g, baseHex, (vx, vy, vz, c) => {
      const mud = 0.62 + smoothstep(0.0, 0.45, vy) * 0.42;
      c.multiplyScalar(mud);
    }));
  };

  // Front parapet (along X at z = 0.85, 4 staggered courses)
  for (let row = 0; row < 4; row++) {
    const y = 0.11 + row * 0.21;
    const count = row % 2 === 0 ? 5 : 4;
    const startX = -((count - 1) * 0.78) * 0.5;
    for (let i = 0; i < count; i++) {
      const bx = startX + i * 0.78;
      const jitter = Math.sin(row * 3.1 + i * 1.9) * 0.04;
      addBag(bx, y, 0.86 + jitter, jitter * 1.6, jitter * 0.5);
    }
  }

  // Left & right angled flank wings (4 staggered courses)
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      const y = 0.11 + row * 0.21;
      const count = row % 2 === 0 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const bz = 0.35 - i * 0.76 - (row % 2) * 0.36;
        const jitter = Math.cos(row * 2.7 + i * 2.1 + side) * 0.03;
        addBag(side * 1.76 + jitter, y, bz, Math.PI * 0.5 + side * 0.14 + jitter, 0);
      }
    }
  }

  // Wet wooden firing duckboard inside bay
  const pallet = new THREE.BoxGeometry(2.4, 0.08, 1.35);
  pallet.translate(0, 0.04, -0.05);
  parts.push(colorizeGeo(pallet, 0x26201a));

  // Two dark steel ammunition crates tucked behind parapet
  const crate1 = new THREE.BoxGeometry(0.68, 0.34, 0.42);
  crate1.rotateY(0.18);
  crate1.translate(-0.72, 0.25, 0.16);
  parts.push(colorizeGeo(crate1, 0x263129));

  const crate2 = new THREE.BoxGeometry(0.56, 0.28, 0.38);
  crate2.rotateY(-0.24);
  crate2.translate(0.68, 0.22, 0.22);
  parts.push(colorizeGeo(crate2, 0x222a2e));

  const merged = mergeSimpleGeos(parts);
  return applyTriplanarUVs(merged, 0.75);
}

function buildShippingContainerGeometry() {
  // Detailed 20ft ISO corrugated military cargo container (2.6m x 2.5m x 6.2m)
  // Vertex colors modulate brightness so per-instance setColorAt paints crisp dark tactical hues
  const parts = [];

  // Main corrugated shell
  const shell = new THREE.BoxGeometry(2.50, 2.40, 6.08);
  shell.translate(0, 1.25, 0);
  const niShell = shell.index ? shell.toNonIndexed() : shell;
  if (niShell !== shell) shell.dispose();
  niShell.computeVertexNormals();
  // Map longitudinal UVs so horizontal steel ribs run lengthwise along walls & crosswise across roof
  const sPos = niShell.attributes.position;
  const sNorm = niShell.attributes.normal;
  const sUv = new Float32Array(sPos.count * 2);
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const y = sPos.getY(i);
    const z = sPos.getZ(i);
    const nx = Math.abs(sNorm.getX(i));
    const ny = Math.abs(sNorm.getY(i));
    if (ny > 0.75) {
      sUv[i * 2] = (x + 1.25) * 0.48;
      sUv[i * 2 + 1] = (z + 3.04) * 0.48;
    } else if (nx > 0.75) {
      sUv[i * 2] = (z + 3.04) * 0.45;
      sUv[i * 2 + 1] = y * 0.45;
    } else {
      sUv[i * 2] = (x + 1.25) * 0.45;
      sUv[i * 2 + 1] = y * 0.45;
    }
  }
  niShell.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
  parts.push(colorizeGeo(niShell, 0xf2f4f7, (x, y, z, c) => {
    const grime = 0.74 + smoothstep(0.05, 1.35, y) * 0.26;
    c.multiplyScalar(grime);
  }));

  // Structural corner steel posts & top/bottom side rails
  const postCoords = [
    [-1.26, -3.05], [1.26, -3.05], [-1.26, 3.05], [1.26, 3.05]
  ];
  for (const [px, pz] of postCoords) {
    const post = new THREE.BoxGeometry(0.14, 2.52, 0.14);
    post.translate(px, 1.26, pz);
    parts.push(colorizeGeo(post, 0x626b75));
  }
  for (const sx of [-1.26, 1.26]) {
    const topRail = new THREE.BoxGeometry(0.12, 0.13, 6.22);
    topRail.translate(sx, 2.46, 0);
    const botRail = new THREE.BoxGeometry(0.14, 0.15, 6.22);
    botRail.translate(sx, 0.075, 0);
    parts.push(colorizeGeo(topRail, 0x646e78), colorizeGeo(botRail, 0x565f68));
  }
  for (const sz of [-3.05, 3.05]) {
    const topHdr = new THREE.BoxGeometry(2.62, 0.13, 0.14);
    topHdr.translate(0, 2.46, sz);
    const botSill = new THREE.BoxGeometry(2.62, 0.15, 0.14);
    botSill.translate(0, 0.075, sz);
    parts.push(colorizeGeo(topHdr, 0x646e78), colorizeGeo(botSill, 0x565f68));
  }

  // Cargo end door vertical steel locking bars on +Z end
  for (const lx of [-0.52, -0.18, 0.18, 0.52]) {
    const bar = new THREE.CylinderGeometry(0.028, 0.028, 2.18, 8);
    bar.translate(lx, 1.25, 3.08);
    parts.push(colorizeGeo(bar, 0x7c8691));
  }

  return mergeSimpleGeos(parts);
}

function buildCurbSegmentGeometry() {
  // Low chamfered dark wet concrete road curb (5.2m long along Z, 0.42m wide, 0.17m tall)
  const profile = new THREE.Shape();
  profile.moveTo(-0.21, 0.0);
  profile.lineTo(0.21, 0.0);
  profile.lineTo(0.21, 0.12);
  profile.lineTo(0.13, 0.17);
  profile.lineTo(-0.15, 0.17);
  profile.lineTo(-0.21, 0.10);
  profile.closePath();

  const extruded = new THREE.ExtrudeGeometry(profile, {
    depth: 5.2,
    bevelEnabled: false
  });
  extruded.translate(0, 0, -2.6);
  const geo = extruded.index ? extruded.toNonIndexed() : extruded;
  if (geo !== extruded) extruded.dispose();
  geo.computeVertexNormals();

  // Map cleanly to poured concrete zone (v in 0.24..0.90) — zero hazard stripe on road curbs
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = (pos.getZ(i) + 2.6) * 0.35;
    uvs[i * 2 + 1] = THREE.MathUtils.lerp(0.26, 0.88, THREE.MathUtils.clamp((pos.getY(i) + pos.getX(i) + 0.21) / 0.62, 0, 1));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function buildCzechHedgehogGeometry() {
  // Anti-tank Czech hedgehog: 3 crossed riveted steel I-beams anchored firmly on 3 legs
  const parts = [];
  const beamLen = 2.15;
  const tilt = Math.acos(1 / Math.sqrt(3));
  const liftY = (beamLen * 0.5) * Math.cos(tilt);

  const makeIBeam = (yaw) => {
    const web = new THREE.BoxGeometry(0.055, beamLen, 0.16);
    const flangeA = new THREE.BoxGeometry(0.165, beamLen, 0.038);
    flangeA.translate(0, 0, 0.08);
    const flangeB = new THREE.BoxGeometry(0.165, beamLen, 0.038);
    flangeB.translate(0, 0, -0.08);
    const beam = mergeSimpleGeos([web, flangeA, flangeB]);
    beam.rotateZ(tilt);
    beam.rotateY(yaw);
    beam.translate(0, liftY, 0);
    return colorizeGeo(beam, 0x3b434c, (x, y, z, c) => {
      const rustMix = 1.0 - smoothstep(0.0, 0.65, y);
      c.lerp(new THREE.Color(0x5b3420), rustMix * 0.72);
      const edgeBright = 0.85 + smoothstep(0.75, 1.3, y) * 0.35;
      c.multiplyScalar(edgeBright);
    });
  };

  for (let i = 0; i < 3; i++) {
    parts.push(makeIBeam((i * Math.PI * 2) / 3));
  }

  const gusset = new THREE.OctahedronGeometry(0.24, 0);
  gusset.translate(0, liftY, 0);
  parts.push(colorizeGeo(gusset, 0x2a2f36));

  return mergeSimpleGeos(parts);
}

function buildTankWreckGeometry() {
  // Burnt-out destroyed MBT hull with broken tracks, blown crooked turret & drooping shattered cannon
  const parts = [];

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.15, 0.28);
  hullShape.lineTo(1.75, 0.28);
  hullShape.lineTo(2.22, 0.68);
  hullShape.lineTo(1.48, 1.08);
  hullShape.lineTo(-1.82, 1.12);
  hullShape.lineTo(-2.22, 0.82);
  hullShape.closePath();

  const hull = new THREE.ExtrudeGeometry(hullShape, {
    depth: 2.25,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.05,
    bevelThickness: 0.05
  });
  hull.translate(0, 0, -1.125);
  hull.rotateY(Math.PI / 2);
  parts.push(colorizeGeo(hull, 0x2a2e34, (x, y, z, c) => {
    const fireDist = Math.hypot(x * 0.8, z + 0.5);
    const scorch = smoothstep(0.4, 1.9, fireDist);
    c.multiplyScalar(0.38 + scorch * 0.72);
    const rust = smoothstep(0.45, 0.82, Math.sin(x * 2.7 + z * 1.9) * 0.5 + 0.5);
    c.lerp(new THREE.Color(0x522a19), rust * 0.48);
  }));

  for (const side of [-1, 1]) {
    const sponson = new THREE.BoxGeometry(0.62, 0.74, 4.45);
    sponson.translate(side * 1.38, 0.44, 0);
    parts.push(colorizeGeo(sponson, 0x252120, (x, y, z, c) => {
      const rust = 0.28 + 0.35 * (Math.sin(z * 2.2 + side) * 0.5 + 0.5);
      c.lerp(new THREE.Color(0x4c2918), rust);
    }));

    for (let w = 0; w < 5; w++) {
      const wheel = new THREE.CylinderGeometry(0.28, 0.28, 0.68, 8);
      wheel.rotateZ(Math.PI / 2);
      wheel.translate(side * 1.38, 0.28, -1.6 + w * 0.8);
      parts.push(colorizeGeo(wheel, 0x1c1b1b));
    }

    const skirt = new THREE.BoxGeometry(0.09, 0.42, 2.2);
    skirt.rotateZ(side * 0.22);
    skirt.rotateX(side * 0.08);
    skirt.translate(side * 1.72, 0.68, side * 0.45);
    parts.push(colorizeGeo(skirt, 0x332b26));
  }

  for (let g = 0; g < 3; g++) {
    const louver = new THREE.BoxGeometry(1.5, 0.08, 0.24);
    louver.translate(0, 1.15, -1.55 + g * 0.34);
    parts.push(colorizeGeo(louver, 0x141313));
  }

  const turretParts = [];
  const turretBody = new THREE.CylinderGeometry(0.95, 1.24, 0.64, 8);
  turretBody.scale(1.06, 1.0, 1.26);
  turretParts.push(colorizeGeo(turretBody, 0x282d33, (x, y, z, c) => {
    const charBottom = 0.42 + smoothstep(-0.32, 0.25, y) * 0.62;
    c.multiplyScalar(charBottom);
    const rust = smoothstep(0.3, 0.85, Math.cos(x * 3.1 - z * 2.2) * 0.5 + 0.5);
    c.lerp(new THREE.Color(0x542c1a), rust * 0.42);
  }));

  const bustle = new THREE.BoxGeometry(1.32, 0.34, 0.62);
  bustle.translate(0, 0.06, -1.42);
  turretParts.push(colorizeGeo(bustle, 0x201e1d));

  const hatchRing = new THREE.CylinderGeometry(0.32, 0.36, 0.14, 8);
  hatchRing.translate(-0.32, 0.36, -0.25);
  turretParts.push(colorizeGeo(hatchRing, 0x151415));

  const hatchLid = new THREE.CylinderGeometry(0.30, 0.30, 0.06, 8);
  hatchLid.rotateZ(1.15);
  hatchLid.translate(-0.62, 0.48, -0.25);
  turretParts.push(colorizeGeo(hatchLid, 0x3b281d));

  const barrel = new THREE.CylinderGeometry(0.085, 0.125, 2.75, 8);
  barrel.rotateX(Math.PI / 2 + 0.22);
  barrel.translate(0, -0.26, 2.15);
  turretParts.push(colorizeGeo(barrel, 0x23272d));

  const evac = new THREE.CylinderGeometry(0.155, 0.155, 0.48, 8);
  evac.rotateX(Math.PI / 2 + 0.22);
  evac.translate(0, -0.18, 1.82);
  turretParts.push(colorizeGeo(evac, 0x382820));

  const turret = mergeSimpleGeos(turretParts);
  turret.rotateY(0.68);
  turret.rotateX(0.14);
  turret.rotateZ(-0.22);
  turret.translate(0.14, 1.40, -0.14);
  parts.push(turret);

  const merged = mergeSimpleGeos(parts);
  return applyTriplanarUVs(merged, 0.4);
}

function buildSearchlightTowerGeometry() {
  // Tall fortified perimeter lattice watchtower (plinth + 4 8-seg truss legs + X-bracing + ladder + deck + yoke)
  const parts = [];

  const plinth = new THREE.CylinderGeometry(1.12, 1.48, 1.05, 8);
  plinth.translate(0, 0.52, 0);
  parts.push(colorizeGeo(plinth, 0x313842, (x, y, z, c) => {
    c.multiplyScalar(0.74 + smoothstep(0.0, 1.0, y) * 0.30);
  }));

  const genBox = new THREE.BoxGeometry(0.84, 0.74, 0.64);
  genBox.translate(0.55, 1.38, 0);
  parts.push(colorizeGeo(genBox, 0x242b34));

  const h = 6.95;
  const botOff = 0.84;
  const topOff = 0.42;
  const corners = [
    [-1, -1], [1, -1], [1, 1], [-1, 1]
  ];
  for (const [cx, cz] of corners) {
    const leg = new THREE.CylinderGeometry(0.065, 0.095, h, 8);
    const dx = cx * (topOff - botOff);
    const dz = cz * (topOff - botOff);
    leg.rotateZ(-Math.atan2(dx, h));
    leg.rotateX(Math.atan2(dz, h));
    leg.translate(cx * (botOff + topOff) * 0.5, 0.95 + h * 0.5, cz * (botOff + topOff) * 0.5);
    parts.push(colorizeGeo(leg, 0x27303a));
  }

  // Horizontal steel truss rings + diagonal X-brace struts
  const tiers = [
    { y: 1.02, half: 0.83 },
    { y: 2.75, half: 0.73 },
    { y: 4.85, half: 0.60 },
    { y: 6.95, half: 0.47 }
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const t = tiers[ti];
    if (ti > 0) {
      const span = t.half * 2.0;
      const barN = new THREE.BoxGeometry(span, 0.08, 0.08);
      barN.translate(0, t.y, -t.half);
      const barS = new THREE.BoxGeometry(span, 0.08, 0.08);
      barS.translate(0, t.y, t.half);
      const barE = new THREE.BoxGeometry(0.08, 0.08, span);
      barE.translate(t.half, t.y, 0);
      const barW = new THREE.BoxGeometry(0.08, 0.08, span);
      barW.translate(-t.half, t.y, 0);
      parts.push(
        colorizeGeo(barN, 0x2f3843),
        colorizeGeo(barS, 0x2f3843),
        colorizeGeo(barE, 0x2f3843),
        colorizeGeo(barW, 0x2f3843)
      );

      // Diagonal truss X-bracing between tiers[ti - 1] and tiers[ti]
      const prev = tiers[ti - 1];
      const midY = (prev.y + t.y) * 0.5;
      const midH = (prev.half + t.half) * 0.5;
      const dy = t.y - prev.y;
      const diagLen = Math.hypot(dy, prev.half + t.half) * 0.94;
      const diagTilt = Math.atan2(prev.half + t.half, dy);
      for (const s of [-1, 1]) {
        const dNS = new THREE.BoxGeometry(0.045, diagLen, 0.045);
        dNS.rotateZ(s * diagTilt);
        dNS.translate(0, midY, s * midH);
        const dEW = new THREE.BoxGeometry(0.045, diagLen, 0.045);
        dEW.rotateX(s * diagTilt);
        dEW.translate(s * midH, midY, 0);
        parts.push(colorizeGeo(dNS, 0x252d36), colorizeGeo(dEW, 0x252d36));
      }
    }
  }

  // Vertical access ladder rungs along -Z face
  for (let r = 0; r < 14; r++) {
    const ry = 1.25 + r * 0.46;
    const f = (ry - 0.95) / h;
    const zOff = -THREE.MathUtils.lerp(botOff, topOff, f) - 0.06;
    const rung = new THREE.BoxGeometry(0.36, 0.035, 0.035);
    rung.translate(0, ry, zOff);
    parts.push(colorizeGeo(rung, 0x3b444f));
  }

  // Top service platform deck + muted hazard collar + safety railing bars
  const deck = new THREE.BoxGeometry(1.42, 0.16, 1.42);
  deck.translate(0, 7.90, 0);
  parts.push(colorizeGeo(deck, 0x333d49));

  const rim = new THREE.BoxGeometry(1.48, 0.07, 1.48);
  rim.translate(0, 7.80, 0);
  parts.push(colorizeGeo(rim, 0x7c5b16));

  for (const [cx, cz] of corners) {
    const post = new THREE.BoxGeometry(0.06, 0.56, 0.06);
    post.translate(cx * 0.65, 8.24, cz * 0.65);
    parts.push(colorizeGeo(post, 0x2c343e));
  }
  for (const s of [-0.65, 0.65]) {
    const railX = new THREE.BoxGeometry(1.34, 0.045, 0.045);
    railX.translate(0, 8.48, s);
    const railZ = new THREE.BoxGeometry(0.045, 0.045, 1.34);
    railZ.translate(s, 8.48, 0);
    parts.push(colorizeGeo(railX, 0x323b46), colorizeGeo(railZ, 0x323b46));
  }

  // Central floodlight mounting pedestal yoke on deck
  const yoke = new THREE.CylinderGeometry(0.11, 0.16, 0.36, 8);
  yoke.translate(0, 8.14, 0);
  parts.push(colorizeGeo(yoke, 0x222933));

  const merged = mergeSimpleGeos(parts);
  return applyTriplanarUVs(merged, 0.45);
}

function buildBlastWallGeometry() {
  // Modular sloped reinforced concrete perimeter blast wall with steel I-beam buttresses & security rail
  const parts = [];
  const base = new THREE.BoxGeometry(8.4, 0.55, 2.2);
  base.translate(0, 0.27, 0);
  parts.push(colorizeGeo(base, 0x2c333c));

  const wallShape = new THREE.Shape();
  wallShape.moveTo(-0.92, 0.4);
  wallShape.lineTo(0.92, 0.4);
  wallShape.lineTo(0.54, 3.25);
  wallShape.lineTo(-0.54, 3.25);
  wallShape.closePath();

  const mainWall = new THREE.ExtrudeGeometry(wallShape, {
    depth: 7.9,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 1
  });
  mainWall.translate(0, 0, -3.95);
  mainWall.rotateY(Math.PI / 2);
  parts.push(colorizeGeo(mainWall, 0x3d4652, (x, y, z, c) => {
    const rainGrime = smoothstep(0.4, 2.6, y);
    c.multiplyScalar(0.66 + rainGrime * 0.34);
  }));

  const cap = new THREE.BoxGeometry(8.2, 0.26, 1.34);
  cap.translate(0, 3.36, 0);
  parts.push(colorizeGeo(cap, 0x242b34));

  // Exterior gunmetal steel I-beam buttress ribs
  for (const bx of [-3.4, -1.15, 1.15, 3.4]) {
    const rib = new THREE.BoxGeometry(0.28, 3.05, 1.76);
    rib.translate(bx, 1.72, 0);
    parts.push(colorizeGeo(rib, 0x1e242c));
  }

  // Top perimeter security stanchions + tension wire rail
  for (const sx of [-3.6, -1.2, 1.2, 3.6]) {
    const post = new THREE.BoxGeometry(0.08, 0.46, 0.08);
    post.rotateX(0.22);
    post.translate(sx, 3.68, 0.42);
    parts.push(colorizeGeo(post, 0x272f38));
  }
  const rail = new THREE.BoxGeometry(8.0, 0.04, 0.04);
  rail.translate(0, 3.86, 0.46);
  parts.push(colorizeGeo(rail, 0x36404a));

  const merged = mergeSimpleGeos(parts);
  // Map UVs strictly into poured-concrete region (v in 0.16..0.95) so formwork seams align without misplaced hazard stripes
  const pos = merged.attributes.position;
  const norm = merged.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const u = ny > 0.7 ? (x + 4.2) * 0.25 : nx > 0.7 ? (z + 1.1) * 0.45 : (x + 4.2) * 0.25;
    const v = ny > 0.7 ? 0.35 + (z + 1.1) * 0.24 : THREE.MathUtils.lerp(0.18, 0.94, THREE.MathUtils.clamp(y / 3.55, 0, 1));
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

export class BattlefieldWorld {
  constructor(scene, rendererObj = null) {
    this.scene = scene;
    this.rendererObj = rendererObj;
    this.oreMat = createOreShaderMaterial();
    this.craterTex = createCraterDecalTexture();
    this.concreteTex = createConcreteHazardTextures();
    this.oreGlowTex = createOreGroundGlowTexture();
    this.rockPbr = createRockPBRTextures(2);
    this.wetAsphaltPbr = createWetAsphaltPBRTextures(2, 30);
    this.bunkerWallPbr = createCorrugatedBunkerPBRTextures(2);
    this.contactShadowTex = createContactShadowTexture();
    this.searchlightBeamMat = createVolumetricBeamMaterial(0xc8ecff, 0.17);

    this.oreFields = [];
    this.craters = [];
    this.obstacles = [];
    this.searchlights = [];
    this.beaconMeshes = [];
    this.ambientFires = [];
    this.puddleMat = null;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.baseSpawns = [
      { x: -64, z: 62 },  // SW
      { x: 64, z: -62 },  // NE
      { x: 64, z: 62 },   // SE
      { x: -64, z: -62 }  // NW (used in 2v2 / campaign)
    ];

    this._buildTerrain();
    this._buildHorizonMountains();
    this._buildRoadsAndMarkers();
    this._buildOreFields();
    this._buildObstacles();
    this._buildBattlefieldProps();
  }

  getHeightAt(x, z) {
    for (const b of this.baseSpawns) {
      const dist = Math.hypot(x - b.x, z - b.z);
      if (dist < 29) return 0.4;
      if (dist < 39) {
        const t = (dist - 29) / 10;
        const smooth = t * t * (3 - 2 * t);
        return 0.4 * (1 - smooth) + this._rawHillHeight(x, z) * smooth;
      }
    }
    return this._rawHillHeight(x, z);
  }

  _rawHillHeight(x, z) {
    const centerDist = Math.hypot(x, z);
    // Keep paved military compound corridors (cross axes + SW-NE diagonal avenue + curbs + central plaza) flush at 0.40 for wet asphalt planar puddles
    const axisDist = Math.min(Math.abs(x), Math.abs(z));
    const diagDist = Math.abs(x + z) * 0.70710678;
    const roadDist = Math.min(axisDist, diagDist, Math.max(0, centerDist - 12));
    const roadMask = smoothstep(6.6, 14.5, roadDist);

    const rawEdge = THREE.MathUtils.clamp((96 - Math.max(Math.abs(x), Math.abs(z))) / 18, 0, 1);
    const edgeFade = rawEdge * rawEdge * (3 - 2 * rawEdge);
    const reliefMask = edgeFade * roadMask;

    const ridge1 = Math.sin(x * 0.042 + 0.4) * Math.cos(z * 0.046 - 0.3) * 1.85 * reliefMask;
    const ridge2 = Math.sin((x + z) * 0.082) * 0.52 * reliefMask;
    const ridge3 = Math.cos((x - z) * 0.068 + 0.9) * 0.36 * reliefMask;

    const micro =
      Math.sin(x * 0.23 + Math.cos(z * 0.19) * 1.35) *
      Math.cos(z * 0.27 - Math.sin(x * 0.17) * 1.15) *
      0.18 * reliefMask;
    const pockWave = Math.sin(x * 0.165 + 0.5) * Math.sin(z * 0.175 - 0.8) - 0.54;
    const shellPock = pockWave > 0 ? -pockWave * 0.52 * reliefMask : 0;

    return Math.max(0.18, 0.40 + ridge1 + ridge2 + ridge3 + micro + shellPock);
  }

  _getTerrainNormal(x, z, target = new THREE.Vector3()) {
    const eps = 0.65;
    const hL = this.getHeightAt(x - eps, z);
    const hR = this.getHeightAt(x + eps, z);
    const hD = this.getHeightAt(x, z - eps);
    const hU = this.getHeightAt(x, z + eps);
    return target.set(hL - hR, 2 * eps, hD - hU).normalize();
  }

  _buildTerrain() {
    const segs = 160;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const vertCount = pos.count;

    // Pass 1: bake tactical relief heights and compute mesh normals
    for (let i = 0; i < vertCount; i++) {
      pos.setY(i, this.getHeightAt(pos.getX(i), pos.getZ(i)));
    }
    geo.computeVertexNormals();

    // Pass 2: cold rain-soaked war-torn concrete, wet slate earth & scorched battle ash splatting
    const normAttr = geo.attributes.normal;
    const colors = new Float32Array(vertCount * 3);

    for (let i = 0; i < vertCount; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const slope = 1.0 - normAttr.getY(i);

      const nMacro = fbm2(x * 0.032 + 11.3, z * 0.032 - 7.1, 3);
      const nDetail = fbm2(x * 0.11 - 4.2, z * 0.11 + 9.6, 2);

      // Cold wet dark slate-earth base palette
      let r = 0.16 + nMacro * 0.06 + (nDetail - 0.5) * 0.03;
      let g = 0.18 + nMacro * 0.06 + (1 - nDetail) * 0.03;
      let b = 0.21 + nMacro * 0.07;

      // Subtle cold damp olive-slate vegetation patches away from paved avenues
      const mossMask = smoothstep(0.46, 0.74, fbm2(x * 0.055 + 3.1, z * 0.055 + 5.7, 2)) * (1.0 - smoothstep(1.3, 2.3, y));
      r = THREE.MathUtils.lerp(r, 0.15, mossMask * 0.45);
      g = THREE.MathUtils.lerp(g, 0.19, mossMask * 0.45);
      b = THREE.MathUtils.lerp(b, 0.17, mossMask * 0.45);

      // Wet dark granite rock on ridges and steeper slopes
      const rockMask = Math.max(smoothstep(1.45, 2.35, y), smoothstep(0.05, 0.18, slope));
      if (rockMask > 0.001) {
        const rockR = 0.22 + nDetail * 0.07;
        const rockG = 0.24 + nDetail * 0.07;
        const rockB = 0.28 + nDetail * 0.08;
        r = THREE.MathUtils.lerp(r, rockR, rockMask * 0.84);
        g = THREE.MathUtils.lerp(g, rockG, rockMask * 0.84);
        b = THREE.MathUtils.lerp(b, rockB, rockMask * 0.84);
      }

      // Dark wet asphalt along main diagonal & cross military corridors
      const cDist = Math.hypot(x, z);
      const diagOff = Math.abs(x + z) * 0.70710678;
      const roadDist = Math.min(Math.abs(x), Math.abs(z), diagOff);
      const shoulderMask = 1.0 - smoothstep(5.5, 8.8, roadDist);
      const asphaltMask = 1.0 - smoothstep(4.2, 6.0, roadDist);
      if (shoulderMask > 0.001) {
        r = THREE.MathUtils.lerp(r, 0.17 + nDetail * 0.03, shoulderMask * 0.65);
        g = THREE.MathUtils.lerp(g, 0.19 + nDetail * 0.03, shoulderMask * 0.65);
        b = THREE.MathUtils.lerp(b, 0.22 + nDetail * 0.04, shoulderMask * 0.65);
      }
      if (asphaltMask > 0.001) {
        r = THREE.MathUtils.lerp(r, 0.13 + nDetail * 0.03, asphaltMask);
        g = THREE.MathUtils.lerp(g, 0.15 + nDetail * 0.03, asphaltMask);
        b = THREE.MathUtils.lerp(b, 0.18 + nDetail * 0.04, asphaltMask);
      }

      // Scorched ash near central courtyard battle damage
      if (cDist < 34) {
        const ashAmt = (1.0 - smoothstep(10, 34, cDist)) * (0.45 + nDetail * 0.35);
        r = THREE.MathUtils.lerp(r, 0.11 + nDetail * 0.03, ashAmt * 0.55);
        g = THREE.MathUtils.lerp(g, 0.12 + nDetail * 0.03, ashAmt * 0.55);
        b = THREE.MathUtils.lerp(b, 0.14 + nDetail * 0.03, ashAmt * 0.55);
      }

      // Blend smoothly at outer playable edge so terrain merges invisibly into outer skirt
      const maxAbs = Math.max(Math.abs(x), Math.abs(z));
      if (maxAbs > 86) {
        const borderBlend = smoothstep(86, 99, maxAbs);
        r = THREE.MathUtils.lerp(r, 0.18, borderBlend);
        g = THREE.MathUtils.lerp(g, 0.20, borderBlend);
        b = THREE.MathUtils.lerp(b, 0.23, borderBlend);
      }

      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const pbr = createTerrainPBRTextures(14);
    const mat = new THREE.MeshStandardMaterial({
      map: pbr.map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: pbr.roughnessMap,
      vertexColors: true,
      roughness: 0.68,
      metalness: 0.14
    });

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);

    // Outer perimeter textured ground skirt (seamless cold slate blend past +/-100 border)
    const skirtGeo = new THREE.PlaneGeometry(WORLD_SIZE * 4.5, WORLD_SIZE * 4.5);
    skirtGeo.rotateX(-Math.PI / 2);
    const skirtPbr = createTerrainPBRTextures(63);
    const skirtMat = new THREE.MeshStandardMaterial({
      map: skirtPbr.map,
      normalMap: skirtPbr.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: skirtPbr.roughnessMap,
      color: new THREE.Color().setRGB(0.18, 0.20, 0.23),
      roughness: 0.72,
      metalness: 0.10
    });
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.y = 0.37;
    skirt.receiveShadow = true;
    this.group.add(skirt);
  }

  _buildHorizonMountains() {
    // Photorealistic textured 360-degree Carpathian / Alpine jagged mountain range
    // FAR outside the +/-100 playable area & bases (innerR=162 > diagonal 141.4, outerR=335)
    const thetaSegs = 192;
    const phiSegs = 14;
    const innerR = 162;
    const outerR = 335;
    const ringGeo = new THREE.RingGeometry(innerR, outerR, thetaSegs, phiSegs);
    ringGeo.rotateX(-Math.PI / 2);

    const pos = ringGeo.attributes.position;
    const uvAttr = ringGeo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);

    for (let j = 0; j <= phiSegs; j++) {
      const t = j / phiSegs;
      const r = innerR + (outerR - innerR) * t;
      const envelope = Math.pow(Math.sin(t * Math.PI), 1.15) * (0.72 + 0.42 * smoothstep(0.18, 0.72, t));

      for (let i = 0; i <= thetaSegs; i++) {
        const idx = j * (thetaSegs + 1) + i;
        const ang = i === thetaSegs ? 0 : (i / thetaSegs) * Math.PI * 2;
        const sx = Math.cos(ang) * r;
        const sz = -Math.sin(ang) * r;
        const ridgePrimary = ridgedFbm2(sx * 0.011 + 4.3, sz * 0.011 - 2.7, 4);
        const ridgeSecondary = ridgedFbm2(sx * 0.029 - 8.1, sz * 0.029 + 5.4, 3);
        const angularPeaks =
          Math.pow(Math.abs(Math.sin(ang * 5.0 + 0.65)), 1.35) * 0.48 +
          Math.pow(Math.abs(Math.cos(ang * 11.0 - 1.2)), 1.5) * 0.32 +
          Math.abs(Math.sin(ang * 23.0 + t * 4.2)) * 0.20;

        const rawHeight = (ridgePrimary * 24.0 + ridgeSecondary * 11.5 + angularPeaks * 13.5) * envelope;
        const y = Math.min(38.0, rawHeight) - 0.65;
        pos.setY(idx, y);

        uvAttr.setXY(idx, (i / thetaSegs) * 4.0, t * 0.52 + Math.max(0, y) * 0.0024);

        const hNorm = THREE.MathUtils.clamp((y + 0.65) / 36.0, 0, 1);
        const cragFactor = smoothstep(0.32, 0.92, hNorm) * (0.65 + 0.35 * ridgeSecondary);
        const ravineShadow = 0.74 + 0.26 * ridgePrimary;

        let cr = THREE.MathUtils.lerp(0.14, 0.39, cragFactor) * ravineShadow;
        let cg = THREE.MathUtils.lerp(0.16, 0.39, cragFactor) * ravineShadow;
        let cb = THREE.MathUtils.lerp(0.20, 0.43, cragFactor) * ravineShadow;

        const peakRim = smoothstep(0.68, 0.98, hNorm);
        cr += peakRim * 0.07;
        cg += peakRim * 0.045;
        cb += peakRim * 0.025;

        colors[idx * 3] = cr;
        colors[idx * 3 + 1] = cg;
        colors[idx * 3 + 2] = cb;
      }
    }

    ringGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    ringGeo.computeVertexNormals();

    const mtRockPbr = createRockPBRTextures(18);
    const mtMat = new THREE.MeshStandardMaterial({
      map: mtRockPbr.map,
      normalMap: mtRockPbr.normalMap,
      normalScale: new THREE.Vector2(1.85, 1.85),
      roughnessMap: mtRockPbr.roughnessMap,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.05
    });
    const mountains = new THREE.Mesh(ringGeo, mtMat);
    mountains.receiveShadow = false;
    mountains.castShadow = false;
    this.group.add(mountains);
  }

  _buildRoadsAndMarkers() {
    // 1. Dark Wet Asphalt Avenues with Isotropic UV Repeats (zero plank-like stretching!)
    const roadNsPbr = cloneTiledPBR(this.wetAsphaltPbr, 2, 30);
    const roadEwPbr = cloneTiledPBR(this.wetAsphaltPbr, 30, 2);
    const plazaPbr = cloneTiledPBR(this.wetAsphaltPbr, 5, 5);
    const padPbr = cloneTiledPBR(this.wetAsphaltPbr, 6, 6);

    const roadMat = new THREE.MeshStandardMaterial({
      map: roadNsPbr.map,
      normalMap: roadNsPbr.normalMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: roadNsPbr.roughnessMap,
      color: 0x4b5563,
      roughness: 0.34,
      metalness: 0.28
    });
    const roadEWMat = new THREE.MeshStandardMaterial({
      map: roadEwPbr.map,
      normalMap: roadEwPbr.normalMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: roadEwPbr.roughnessMap,
      color: 0x4b5563,
      roughness: 0.34,
      metalness: 0.28
    });
    const plazaMat = new THREE.MeshStandardMaterial({
      map: plazaPbr.map,
      normalMap: plazaPbr.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: plazaPbr.roughnessMap,
      color: 0x46505e,
      roughness: 0.36,
      metalness: 0.28
    });

    // Paved cross streets (North-South & East-West) + SW-NE main armored assault boulevard
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 184), roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(0, 0.406, 0);
    roadNS.receiveShadow = true;
    this.group.add(roadNS);

    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(184, 11.6), roadEWMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.set(0, 0.407, 0);
    roadEW.receiveShadow = true;
    this.group.add(roadEW);

    const roadDiag = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 186), roadMat);
    roadDiag.rotation.x = -Math.PI / 2;
    roadDiag.rotation.z = -Math.PI / 4;
    roadDiag.position.set(0, 0.408, 0);
    roadDiag.receiveShadow = true;
    this.group.add(roadDiag);

    // Subtle weathered dashed tactical convoy center-lane stripes (under puddle reflection sheet)
    const dashTex = createConvoyDashTexture();
    const dashGeo = new THREE.PlaneGeometry(0.26, 2.5);
    dashGeo.rotateX(-Math.PI / 2);
    const dashMat = new THREE.MeshStandardMaterial({
      map: dashTex,
      transparent: true,
      opacity: 0.68,
      roughness: 0.56,
      metalness: 0.10,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const dashTransforms = [];
    for (let s = 17; s <= 88.5; s += 5.5) {
      dashTransforms.push({ x: 0, z: s, yaw: 0 });
      dashTransforms.push({ x: 0, z: -s, yaw: 0 });
      dashTransforms.push({ x: s, z: 0, yaw: Math.PI / 2 });
      dashTransforms.push({ x: -s, z: 0, yaw: Math.PI / 2 });
    }
    for (let s = 17; s <= 66.5; s += 5.5) {
      dashTransforms.push({ x: s * Math.SQRT1_2, z: -s * Math.SQRT1_2, yaw: -Math.PI / 4 });
      dashTransforms.push({ x: -s * Math.SQRT1_2, z: s * Math.SQRT1_2, yaw: -Math.PI / 4 });
    }
    const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, dashTransforms.length);
    dashMesh.receiveShadow = true;
    const markDummy = new THREE.Object3D();
    dashTransforms.forEach((dt, idx) => {
      markDummy.position.set(dt.x, 0.413, dt.z);
      markDummy.rotation.set(0, dt.yaw, 0);
      markDummy.scale.set(1, 1, 1);
      markDummy.updateMatrix();
      dashMesh.setMatrixAt(idx, markDummy.matrix);
    });
    dashMesh.instanceMatrix.needsUpdate = true;
    this.group.add(dashMesh);

    // Low dark wet concrete road curbs along avenues (clear of central intersection & octagonal base courtyards)
    const curbGeo = buildCurbSegmentGeometry();
    const curbMat = new THREE.MeshStandardMaterial({
      map: this.concreteTex.map,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: this.concreteTex.roughnessMap,
      color: 0x262e38,
      roughness: 0.44,
      metalness: 0.20
    });
    const curbTransforms = [];
    for (let s = 18.5; s <= 84.5; s += 5.5) {
      for (const side of [-1, 1]) {
        curbTransforms.push({ x: side * 5.98, z: s, yaw: 0 });
        curbTransforms.push({ x: side * 5.98, z: -s, yaw: 0 });
        curbTransforms.push({ x: s, z: side * 5.98, yaw: Math.PI / 2 });
        curbTransforms.push({ x: -s, z: side * 5.98, yaw: Math.PI / 2 });
      }
    }
    for (let s = 19.0; s <= 63.0; s += 5.5) {
      for (const side of [-1, 1]) {
        curbTransforms.push({
          x: (s + side * 6.38) * Math.SQRT1_2,
          z: (-s + side * 6.38) * Math.SQRT1_2,
          yaw: -Math.PI / 4
        });
        curbTransforms.push({
          x: (-s + side * 6.38) * Math.SQRT1_2,
          z: (s + side * 6.38) * Math.SQRT1_2,
          yaw: -Math.PI / 4
        });
      }
    }
    const curbMesh = new THREE.InstancedMesh(curbGeo, curbMat, curbTransforms.length);
    curbMesh.castShadow = true;
    curbMesh.receiveShadow = true;
    curbTransforms.forEach((ct, idx) => {
      markDummy.position.set(ct.x, 0.40, ct.z);
      markDummy.rotation.set(0, ct.yaw, 0);
      markDummy.scale.set(1, 1, 1);
      markDummy.updateMatrix();
      curbMesh.setMatrixAt(idx, markDummy.matrix);
    });
    curbMesh.instanceMatrix.needsUpdate = true;
    this.group.add(curbMesh);

    // Fortified octagonal concrete compound courtyards at each faction spawn
    const padTex = createBasePadTexture();
    const padGeo = new THREE.CylinderGeometry(20.5, 21.4, 0.14, 8);
    const padMat = new THREE.MeshStandardMaterial({
      map: padPbr.map,
      normalMap: padPbr.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: padPbr.roughnessMap,
      aoMap: padTex,
      aoMapIntensity: 0.35,
      color: 0x46505e,
      roughness: 0.36,
      metalness: 0.28
    });
    const trimGeo = new THREE.RingGeometry(20.2, 20.6, 8);
    trimGeo.rotateX(-Math.PI / 2);
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1b232d,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.58,
      metalness: 0.22,
      side: THREE.DoubleSide
    });

    for (const b of this.baseSpawns) {
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(b.x, 0.34, b.z);
      pad.receiveShadow = true;
      this.group.add(pad);

      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.position.set(b.x, 0.412, b.z);
      trim.receiveShadow = true;
      this.group.add(trim);
    }

    // Subtle steel tarmac markings at center courtyard intersection
    const cy = 0.415;
    const centerPlaza = new THREE.Mesh(new THREE.CircleGeometry(14.5, 32), plazaMat);
    centerPlaza.rotation.x = -Math.PI / 2;
    centerPlaza.position.set(0, 0.410, 0);
    centerPlaza.receiveShadow = true;
    this.group.add(centerPlaza);

    const outerRingGeo = new THREE.RingGeometry(12.2, 12.65, 48);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x2c485c,
      transparent: true,
      opacity: 0.20,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const centerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    centerRing.position.set(0, cy, 0);
    this.group.add(centerRing);

    // 2. Real-Time Planar Reflection Wet Puddle Sheet (auto-clips cleanly under raised hills via depthTest)
    const puddleGeo = new THREE.PlaneGeometry(188, 188);
    puddleGeo.rotateX(-Math.PI / 2);
    this.puddleMat = createWetPuddleOverlayMaterial(
      this.rendererObj?.reflectionRT?.texture || null,
      this.rendererObj?.reflectMatrix || null,
      this.rendererObj?.scene?.environment || null
    );
    const puddleMesh = new THREE.Mesh(puddleGeo, this.puddleMat);
    puddleMesh.position.set(0, 0.422, 0);
    puddleMesh.renderOrder = 1;
    this.group.add(puddleMesh);
    if (this.rendererObj?.registerReflectionSurface) {
      this.rendererObj.registerReflectionSurface(puddleMesh, this.puddleMat, 0.422);
    }
  }

  _buildOreFields() {
    const clusterGeo = buildCrystalClusterGeometry();
    const pedestalGeo = buildOrePedestalGeometry();
    const pedestalMat = new THREE.MeshStandardMaterial({
      map: this.rockPbr.map,
      normalMap: this.rockPbr.normalMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughnessMap: this.rockPbr.roughnessMap,
      color: 0x3b4048,
      roughness: 0.90,
      metalness: 0.14
    });

    const clustersPerField = 10;
    const totalClusters = ORE_FIELD_SPOTS.length * clustersPerField;
    this.oreInstanced = new THREE.InstancedMesh(clusterGeo, this.oreMat, totalClusters);
    this.oreInstanced.castShadow = true;
    this.oreInstanced.receiveShadow = false;

    this.orePedestalInstanced = new THREE.InstancedMesh(pedestalGeo, pedestalMat, totalClusters);
    this.orePedestalInstanced.castShadow = true;
    this.orePedestalInstanced.receiveShadow = true;

    const glowGeo = new THREE.PlaneGeometry(1, 1);
    glowGeo.rotateX(-Math.PI / 2);
    this.oreGlowMat = new THREE.MeshBasicMaterial({
      map: this.oreGlowTex,
      color: 0xd99226,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.oreGlowInstanced = new THREE.InstancedMesh(
      glowGeo,
      this.oreGlowMat,
      totalClusters + ORE_FIELD_SPOTS.length
    );
    this.oreGlowInstanced.renderOrder = 2;

    const dummy = new THREE.Object3D();
    const glowDummy = new THREE.Object3D();
    const norm = new THREE.Vector3();
    const tiltQ = new THREE.Quaternion();
    const spinQ = new THREE.Quaternion();
    let idx = 0;
    let glowIdx = 0;

    for (const s of ORE_FIELD_SPOTS) {
      const field = {
        id: idx,
        x: s.x,
        z: s.z,
        amount: 6500,
        maxAmount: 6500,
        crystalIndices: []
      };

      for (let i = 0; i < clustersPerField; i++) {
        const ang = (i / clustersPerField) * Math.PI * 2 + (i % 3) * 0.25;
        const r = i === 0 ? 0.4 : 1.9 + (i % 4) * 1.35;
        const cx = s.x + Math.cos(ang) * r;
        const cz = s.z + Math.sin(ang) * r;
        const cy = this.getHeightAt(cx, cz);

        dummy.position.set(cx, cy - 0.12, cz);
        dummy.rotation.set((i % 3 - 1) * 0.08, ang + i * 0.7, (i % 2 - 0.5) * 0.08);
        const sc = i === 0 ? 0.92 : 0.55 + (i % 4) * 0.14;
        dummy.scale.set(sc, sc * 0.48, sc);
        dummy.updateMatrix();
        this.oreInstanced.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(cx, cy, cz);
        dummy.rotation.set(0, ang + i * 1.1, 0);
        dummy.scale.set(sc * 1.1, sc * 0.72, sc * 1.1);
        dummy.updateMatrix();
        this.orePedestalInstanced.setMatrixAt(idx, dummy.matrix);

        this._getTerrainNormal(cx, cz, norm);
        tiltQ.setFromUnitVectors(UP_AXIS, norm);
        spinQ.setFromAxisAngle(UP_AXIS, ang);
        glowDummy.position.set(cx, cy + 0.09, cz);
        glowDummy.quaternion.copy(tiltQ).multiply(spinQ);
        const glowSize = 3.2 * sc;
        glowDummy.scale.set(glowSize, 1, glowSize);
        glowDummy.updateMatrix();
        this.oreGlowInstanced.setMatrixAt(glowIdx++, glowDummy.matrix);

        field.crystalIndices.push(idx);
        idx++;
      }

      const fy = this.getHeightAt(s.x, s.z);
      this._getTerrainNormal(s.x, s.z, norm);
      tiltQ.setFromUnitVectors(UP_AXIS, norm);
      glowDummy.position.set(s.x, fy + 0.07, s.z);
      glowDummy.quaternion.copy(tiltQ);
      glowDummy.scale.set(8.5, 1, 8.5);
      glowDummy.updateMatrix();
      this.oreGlowInstanced.setMatrixAt(glowIdx++, glowDummy.matrix);

      this.oreFields.push(field);
    }

    this.oreInstanced.instanceMatrix.needsUpdate = true;
    this.orePedestalInstanced.instanceMatrix.needsUpdate = true;
    this.oreGlowInstanced.instanceMatrix.needsUpdate = true;
    this.group.add(this.orePedestalInstanced);
    this.group.add(this.oreInstanced);
    this.group.add(this.oreGlowInstanced);
  }

  _buildObstacles() {
    const rockGeo = buildRockClusterGeometry();
    const rockMat = new THREE.MeshStandardMaterial({
      map: this.rockPbr.map,
      normalMap: this.rockPbr.normalMap,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: this.rockPbr.roughnessMap,
      color: 0x76808a,
      roughness: 0.88,
      metalness: 0.12
    });
    const rockCoords = [
      [-26, 12], [26, -12], [-22, -22], [22, 22],
      [-48, -10], [48, 10], [12, 44], [-12, -44],
      [-78, 12], [78, -12], [18, -76], [-18, 76]
    ];
    this.rockInstanced = new THREE.InstancedMesh(rockGeo, rockMat, rockCoords.length);
    this.rockInstanced.castShadow = true;
    this.rockInstanced.receiveShadow = true;
    const dummy = new THREE.Object3D();
    rockCoords.forEach(([x, z], i) => {
      const y = this.getHeightAt(x, z);
      dummy.position.set(x, y + 0.85, z);
      dummy.rotation.set(0, i * 1.15, 0);
      const sc = 0.95 + (i % 3) * 0.28;
      dummy.scale.set(sc, sc * 0.9, sc);
      dummy.updateMatrix();
      this.rockInstanced.setMatrixAt(i, dummy.matrix);
      this.obstacles.push({ x, z, radius: 3.1 * sc });
    });
    this.rockInstanced.instanceMatrix.needsUpdate = true;
    this.group.add(this.rockInstanced);
  }

  _buildBattlefieldProps() {
    const dummy = new THREE.Object3D();
    const norm = new THREE.Vector3();
    const tiltQ = new THREE.Quaternion();
    const spinQ = new THREE.Quaternion();

    // 1. Dark multi-tier storm conifers ONLY on outer hills (dist > 44 from any road axis, diagonal, or base)
    const coniferGeo = buildStormConiferGeometry();
    const foliageMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.rockPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.78,
      metalness: 0.06
    });

    const coniferSpots = [];
    for (let i = 0; i < 260; i++) {
      const ang = i * 2.39996323;
      const ringT = (i % 12) / 11;
      const rad = 102 + ringT * 48;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.abs(x) <= 44 || Math.abs(z) <= 44) continue;
      if (Math.abs(x + z) * Math.SQRT1_2 <= 44) continue;
      if (this.baseSpawns.some((b) => Math.hypot(x - b.x, z - b.z) <= 44)) continue;
      if (this.oreFields.some((f) => Math.hypot(x - f.x, z - f.z) < 12)) continue;
      if (this.obstacles.some((ob) => Math.hypot(x - ob.x, z - ob.z) < ob.radius + 4.0)) continue;
      if (Math.hypot(x, z) > 152) continue;

      const sc = 1.05 + (i % 5) * 0.14;
      coniferSpots.push([x, z, sc, ang]);
    }

    if (coniferSpots.length > 0) {
      const conifers = new THREE.InstancedMesh(coniferGeo, foliageMat, coniferSpots.length);
      conifers.castShadow = true;
      conifers.receiveShadow = true;
      coniferSpots.forEach(([x, z, sc, rot], idx) => {
        const y = Math.max(Math.abs(x), Math.abs(z)) > HALF_WORLD ? 0.37 : this.getHeightAt(x, z);
        dummy.position.set(x, y - 0.14, z);
        dummy.rotation.set((idx % 3 - 1) * 0.04, rot, ((idx + 1) % 3 - 1) * 0.03);
        dummy.scale.set(sc, sc * (0.95 + (idx % 3) * 0.10), sc);
        dummy.updateMatrix();
        conifers.setMatrixAt(idx, dummy.matrix);
      });
      conifers.instanceMatrix.needsUpdate = true;
      this.group.add(conifers);
    }

    // 2. Modular Sloped Concrete Compound Blast Walls + Ground Contact AO Shadows
    const wallGeo = buildBlastWallGeometry();
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.concreteTex.map,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: this.concreteTex.roughnessMap,
      color: 0xb2bcc6,
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.22
    });
    const wallCoords = [
      // Player SW compound outer flank & boulevard perimeter walls (leaves main NE road gate wide open!)
      [-55, 83, 0], [-46, 83, 0], [-39, 77, 0.72],
      [-85, 66, Math.PI / 2], [-85, 57, Math.PI / 2], [-79, 46, -0.72],
      [-64, 38, 0.15], [-34, 56, -0.78], [-23, 45, -0.78],
      // Central & NE fortified checkpoint bastions
      [55, -83, 0], [46, -83, 0], [85, -66, Math.PI / 2], [85, -57, Math.PI / 2], [79, -46, -0.72],
      [64, -38, 0.15], [34, -56, -0.78], [23, -45, -0.78],
      [-24, 9.5, 0], [24, -9.5, 0]
    ];
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, wallCoords.length);
    walls.castShadow = true;
    walls.receiveShadow = true;

    const wallAoGeo = new THREE.PlaneGeometry(9.6, 3.6);
    wallAoGeo.rotateX(-Math.PI / 2);
    const aoMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const wallAos = new THREE.InstancedMesh(wallAoGeo, aoMat, wallCoords.length);
    wallCoords.forEach(([x, z, rot], i) => {
      const y = this.getHeightAt(x, z);
      dummy.position.set(x, y - 0.04, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      walls.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 0.03, z);
      dummy.rotation.set(0, rot, 0);
      dummy.updateMatrix();
      wallAos.setMatrixAt(i, dummy.matrix);
    });
    walls.instanceMatrix.needsUpdate = true;
    wallAos.instanceMatrix.needsUpdate = true;
    this.group.add(wallAos, walls);

    // 3. Dark Corrugated Steel Military ISO Shipping Containers near supply bays
    const containerGeo = buildShippingContainerGeometry();
    const containerMat = new THREE.MeshStandardMaterial({
      map: this.bunkerWallPbr.map,
      normalMap: this.bunkerWallPbr.normalMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughnessMap: this.bunkerWallPbr.roughnessMap,
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.58
    });
    const containerCoords = [
      [-74, 38, 0.2], [-71, 41, 0.2], [-41, 72, -1.45],
      [74, -38, 0.2], [71, -41, 0.2], [41, -72, -1.45],
      [-26, -13, 0.3], [26, 13, 0.3]
    ];
    const containerPalette = [0x47534b, 0x3b4551, 0x4b463d, 0x36404a];
    const containers = new THREE.InstancedMesh(containerGeo, containerMat, containerCoords.length);
    containers.castShadow = true;
    containers.receiveShadow = true;
    const cTint = new THREE.Color();
    containerCoords.forEach(([x, z, rot], i) => {
      dummy.position.set(x, this.getHeightAt(x, z), z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      containers.setMatrixAt(i, dummy.matrix);
      cTint.setHex(containerPalette[i % containerPalette.length]);
      containers.setColorAt(i, cTint);
    });
    containers.instanceMatrix.needsUpdate = true;
    if (containers.instanceColor) containers.instanceColor.needsUpdate = true;
    this.group.add(containers);

    // 4. Fortified Military Sandbag Emplacements at checkpoint corners & compound flanks
    const sandbagGeo = buildSandbagEmplacementGeometry();
    const sandbagMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.rockPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
      metalness: 0.05
    });
    const sandbagCoords = [
      [-13, -17.5, 0.78], [13, 17.5, -2.36],
      [-18.5, 30, 2.36], [18.5, -30, -0.78],
      [-42, 58, 2.36], [42, -58, -0.78],
      [-54, 41, 2.52], [54, -41, -0.62],
      [-62, 84, 3.05], [62, -84, -0.09],
      [-85, 42, 1.57], [85, -42, -1.57]
    ];
    const sandbags = new THREE.InstancedMesh(sandbagGeo, sandbagMat, sandbagCoords.length);
    sandbags.castShadow = true;
    sandbags.receiveShadow = true;
    sandbagCoords.forEach(([x, z, rot], i) => {
      dummy.position.set(x, this.getHeightAt(x, z) - 0.02, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1.06, 1.06, 1.06);
      dummy.updateMatrix();
      sandbags.setMatrixAt(i, dummy.matrix);
    });
    sandbags.instanceMatrix.needsUpdate = true;
    this.group.add(sandbags);

    // 5. Reinforced Concrete Jersey Barriers with Hazard Chevrons along road checkpoints
    const barrierGeo = buildBarrierGeometry();
    const barrierMat = new THREE.MeshStandardMaterial({
      map: this.concreteTex.map,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: this.concreteTex.roughnessMap,
      color: 0xaab4c0,
      roughness: 0.64,
      metalness: 0.16
    });
    const barrierCoords = [
      [-18.2, 7.6, 0], [16, 7.6, 0], [-16, -7.6, 0], [18.2, -7.6, 0],
      [7.6, 16, Math.PI / 2], [7.6, -18.2, Math.PI / 2], [-7.6, 18.2, Math.PI / 2], [-7.6, -16, Math.PI / 2],
      [-34.5, 46.5, -0.78], [-31.5, 49.5, -0.78], [34.5, -46.5, -0.78], [31.5, -49.5, -0.78],
      [-49, 38, 0.08], [49, -38, 0.08], [-42, 69, -0.78], [42, -69, -0.78]
    ];
    const barriers = new THREE.InstancedMesh(barrierGeo, barrierMat, barrierCoords.length);
    barriers.castShadow = true;
    barriers.receiveShadow = true;
    barrierCoords.forEach(([x, z, rot], i) => {
      dummy.position.set(x, this.getHeightAt(x, z) - 0.02, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barriers.setMatrixAt(i, dummy.matrix);
    });
    barriers.instanceMatrix.needsUpdate = true;
    this.group.add(barriers);

    // 6. Anti-Tank Czech Hedgehogs flanking approaches (strictly off paved road lanes)
    const hedgehogGeo = buildCzechHedgehogGeometry();
    const hedgehogMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.58,
      metalness: 0.80
    });
    const hedgehogCoords = [
      [-21.0, 7.6], [-19.5, -8.2], [19.5, 8.2], [21.0, -7.6],
      [8.2, 19.5], [-7.6, 21.0], [7.6, -21.0], [-8.2, -19.5],
      [-38, 49], [-28, 40], [38, -49], [28, -40],
      [-46.0, 27.5], [46.0, -27.5]
    ];
    const hedgehogs = new THREE.InstancedMesh(hedgehogGeo, hedgehogMat, hedgehogCoords.length);
    hedgehogs.castShadow = true;
    hedgehogs.receiveShadow = true;
    hedgehogCoords.forEach(([x, z], i) => {
      const y = this.getHeightAt(x, z);
      dummy.position.set(x, y - 0.04, z);
      dummy.rotation.set((i % 3 - 1) * 0.05, i * 0.92, ((i + 1) % 3 - 1) * 0.05);
      const sc = 0.88 + (i % 3) * 0.11;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      hedgehogs.setMatrixAt(i, dummy.matrix);
    });
    hedgehogs.instanceMatrix.needsUpdate = true;
    this.group.add(hedgehogs);

    // 7. Burnt-out destroyed tank wrecks + scorch craters + continuous ambient battlefield fires
    const wreckGeo = buildTankWreckGeometry();
    const wreckMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.concreteTex.roughnessMap,
      roughness: 0.74,
      metalness: 0.60
    });
    const wreckSpecs = [
      { x: -25, z: 36, yaw: 0.65, rx: 0.09, rz: -0.12, burning: true },
      { x: -14.5, z: 26, yaw: 1.35, rx: 0.11, rz: 0.08, burning: true },
      { x: 14.5, z: -26, yaw: -2.45, rx: -0.08, rz: 0.11, burning: true },
      { x: -45, z: 24, yaw: 0.42, rx: 0.07, rz: -0.10, burning: true },
      { x: 18, z: 12, yaw: -1.78, rx: -0.10, rz: -0.09, burning: false },
      { x: 38, z: 22, yaw: -2.72, rx: -0.09, rz: 0.08, burning: false },
      { x: -14, z: 44, yaw: 2.30, rx: 0.08, rz: 0.12, burning: false },
      { x: 14, z: -40, yaw: -0.85, rx: -0.07, rz: -0.11, burning: false }
    ];
    const wrecks = new THREE.InstancedMesh(wreckGeo, wreckMat, wreckSpecs.length);
    wrecks.castShadow = true;
    wrecks.receiveShadow = true;

    const scorchGeo = new THREE.PlaneGeometry(1, 1);
    scorchGeo.rotateX(-Math.PI / 2);
    const scorchMat = new THREE.MeshBasicMaterial({
      map: this.craterTex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const wreckScorches = new THREE.InstancedMesh(scorchGeo, scorchMat, wreckSpecs.length);

    wreckSpecs.forEach((w, i) => {
      const y = this.getHeightAt(w.x, w.z);
      dummy.position.set(w.x, y - 0.16, w.z);
      dummy.rotation.set(w.rx, w.yaw, w.rz);
      dummy.scale.set(1.0, 1.0, 1.0);
      dummy.updateMatrix();
      wrecks.setMatrixAt(i, dummy.matrix);

      this._getTerrainNormal(w.x, w.z, norm);
      tiltQ.setFromUnitVectors(UP_AXIS, norm);
      spinQ.setFromAxisAngle(UP_AXIS, w.yaw);
      dummy.position.set(w.x, y + 0.07, w.z);
      dummy.quaternion.copy(tiltQ).multiply(spinQ);
      dummy.scale.set(6.8, 1, 6.8);
      dummy.updateMatrix();
      wreckScorches.setMatrixAt(i, dummy.matrix);

      if (w.burning) {
        const fireLight = new THREE.PointLight(0xff6b1a, 7.5, 26, 1.7);
        fireLight.position.set(w.x, y + 2.4, w.z);
        this.group.add(fireLight);
        this.ambientFires.push({
          x: w.x,
          y: y + 1.15,
          z: w.z,
          light: fireLight,
          baseIntensity: 7.5,
          phase: i * 1.9
        });
      }
    });
    wrecks.instanceMatrix.needsUpdate = true;
    wreckScorches.instanceMatrix.needsUpdate = true;
    this.group.add(wreckScorches, wrecks);

    // 8. Tall Lattice Watchtowers with Sleek Downward Volumetric Floodlights & Blinking Red Aircraft Beacons
    const towerGeo = buildSearchlightTowerGeometry();
    const towerMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.56,
      metalness: 0.64
    });

    const towerCoords = [
      { x: -52, z: 81 },
      { x: -84, z: 53 },
      { x: -38, z: 52 },
      { x: -24, z: 56 },
      { x: -10.5, z: 23 },
      { x: 52, z: -81 },
      { x: 84, z: -53 },
      { x: 38, z: -52 },
      { x: 24, z: -56 },
      { x: 10.5, z: -23 },
      { x: 44, z: 46 },
      { x: -44, z: -46 }
    ];

    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCoords.length);
    towers.castShadow = true;
    towers.receiveShadow = true;

    // Cylindrical floodlight housing + bright lens aligned along +Y beam direction
    const drumGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.72, 12);
    const drumMat = new THREE.MeshStandardMaterial({
      color: 0x202731,
      roughness: 0.40,
      metalness: 0.82
    });
    const lensGeo = new THREE.CircleGeometry(0.28, 16);
    lensGeo.rotateX(-Math.PI / 2);
    const lensMat = new THREE.MeshBasicMaterial({
      color: 0xf4fbff,
      toneMapped: false
    });
    const beamLen = 22.5;
    // CylinderGeometry UV.y=0 is bottom (r=0.30 at lens mouth), UV.y=1 is top (r=3.1 hitting wet pavement)
    const beamGeo = new THREE.CylinderGeometry(3.1, 0.30, beamLen, 20, 1, true);
    beamGeo.translate(0, 0.36 + beamLen * 0.5, 0);

    const mastGeo = new THREE.CylinderGeometry(0.035, 0.055, 2.2, 8);
    mastGeo.translate(0, 1.1, 0);
    const beaconGeo = new THREE.SphereGeometry(0.18, 12, 12);

    towerCoords.forEach((tc, i) => {
      const y = this.getHeightAt(tc.x, tc.z);
      const yawToStreet = Math.atan2(-tc.x * 0.55, -tc.z * 0.55);
      dummy.position.set(tc.x, y - 0.05, tc.z);
      dummy.rotation.set(0, yawToStreet, 0);
      dummy.scale.set(1.06, 1.12, 1.06);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);

      // Searchlight floodlight pod + downward diagonal volumetric light cone hitting wet streets
      const head = new THREE.Group();
      head.position.set(tc.x, y + 9.15, tc.z);
      head.rotation.order = 'YXZ';

      const drum = new THREE.Mesh(drumGeo, drumMat);
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(0, 0.365, 0);

      const beam = new THREE.Mesh(beamGeo, this.searchlightBeamMat);
      beam.renderOrder = 4;
      head.add(drum, lens, beam);
      this.group.add(head);

      const mast = new THREE.Mesh(mastGeo, drumMat);
      mast.position.set(tc.x, y + 9.15, tc.z);
      this.group.add(mast);

      const beaconMat = new THREE.MeshBasicMaterial({
        color: 0xff2a22,
        toneMapped: false
      });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(tc.x, y + 11.40, tc.z);
      beacon.userData.phase = i * 0.85;
      this.group.add(beacon);
      this.beaconMeshes.push(beacon);

      const baseYaw = yawToStreet + (i % 2 === 0 ? 0.24 : -0.24);
      const baseTilt = 2.00 + (i % 3) * 0.04; // Downward oblique floodlight beam angle onto wet concrete
      head.rotation.set(baseTilt, baseYaw, 0);

      this.searchlights.push({
        head,
        baseYaw,
        baseTilt,
        sweepAmp: 0.20 + (i % 2) * 0.06,
        speed: 0.20 + (i % 4) * 0.04,
        phase: i * 1.45
      });
    });

    towers.instanceMatrix.needsUpdate = true;
    this.group.add(towers);
  }

  mineNearestOre(x, z, requestAmount) {
    let best = null;
    let bestDist = Infinity;
    for (const f of this.oreFields) {
      if (f.amount <= 0) continue;
      const d = Math.hypot(f.x - x, f.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    if (!best) return { amount: 0, field: null };
    const mined = Math.min(best.amount, requestAmount);
    best.amount -= mined;
    return { amount: mined, field: best };
  }

  getNearestOreField(x, z) {
    let best = null;
    let bestDist = Infinity;
    for (const f of this.oreFields) {
      if (f.amount <= 0) continue;
      const d = Math.hypot(f.x - x, f.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    return best;
  }

  addCrater(x, z, scale = 1.0) {
    if (this.craters.length > 42) {
      const old = this.craters.shift();
      this.group.remove(old);
      old.geometry.dispose();
      old.material.dispose();
    }
    const size = 4.2 * scale;
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: this.craterTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(geo, mat);
    const norm = this._getTerrainNormal(x, z);
    const tiltQ = new THREE.Quaternion().setFromUnitVectors(UP_AXIS, norm);
    const spinQ = new THREE.Quaternion().setFromAxisAngle(UP_AXIS, Math.random() * Math.PI * 2);
    mesh.position.set(x, this.getHeightAt(x, z) + 0.08, z);
    mesh.quaternion.copy(tiltQ).multiply(spinQ);
    this.group.add(mesh);
    this.craters.push(mesh);
  }

  canPlaceBuilding(x, z, radius, existingBuildings) {
    if (Math.abs(x) > HALF_WORLD - 12 || Math.abs(z) > HALF_WORLD - 12) return false;
    for (const ob of this.obstacles) {
      if (Math.hypot(x - ob.x, z - ob.z) < radius + ob.radius + 1.2) return false;
    }
    for (const b of existingBuildings) {
      if (!b.alive) continue;
      if (Math.hypot(x - b.x, z - b.z) < radius + b.radius + 2.2) return false;
    }
    return true;
  }

  update(elapsed) {
    if (this.oreMat?.uniforms?.uTime) {
      this.oreMat.uniforms.uTime.value = elapsed;
    }
    if (this.oreGlowMat) {
      this.oreGlowMat.opacity = 0.25 + 0.05 * Math.sin(elapsed * 2.2);
    }
    if (this.searchlightBeamMat?.uniforms?.uTime) {
      this.searchlightBeamMat.uniforms.uTime.value = elapsed;
    }
    for (const sl of this.searchlights) {
      sl.head.rotation.y = sl.baseYaw + Math.sin(elapsed * sl.speed + sl.phase) * sl.sweepAmp;
      sl.head.rotation.x = sl.baseTilt + Math.cos(elapsed * sl.speed * 0.7 + sl.phase) * 0.04;
    }
    for (const af of this.ambientFires) {
      const flicker = 0.72 + 0.36 * Math.sin(elapsed * 14.5 + af.phase) + 0.18 * Math.cos(elapsed * 23.0 + af.phase);
      af.light.intensity = af.baseIntensity * flicker;
    }
    for (const bm of this.beaconMeshes) {
      const pulse = Math.sin(elapsed * 3.4 + (bm.userData.phase || 0)) > 0.15 ? 1.0 : 0.18;
      bm.material.color.setRGB(pulse * 1.4, pulse * 0.14, pulse * 0.12);
    }
  }
}
