// Vasfront 2.0 — Photorealistic War-Torn 3D Battlefield Terrain, Carpathian Horizon Mountains,
// Faceted Gold Crystal Clusters with Rock Pedestals & Ground Glow, Weathered Foliage & Storytelling Props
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
  createVolumetricBeamMaterial
} from './textures.js';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

const ORE_FIELD_SPOTS = [
  { x: -34, z: 62 },
  { x: 34, z: -62 },
  { x: 34, z: 62 },
  { x: -34, z: -62 },
  { x: -64, z: 24 },
  { x: 64, z: -24 },
  { x: -28, z: 32 },
  { x: 28, z: -32 },
  { x: 0, z: 24 },
  { x: 0, z: -24 }
];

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

function buildWeatheredConiferGeometry() {
  // Photorealistic battle-scarred Carpathian conifer: gnarled leaning bark trunk,
  // exposed broken limbs & asymmetric multi-clustered irregular bough canopies (zero toy cones!)
  const parts = [];

  // Slightly crooked tapered bark trunk with root flare
  const lowerTrunk = new THREE.CylinderGeometry(0.20, 0.36, 2.1, 7);
  lowerTrunk.translate(0.03, 1.05, 0.02);
  parts.push(colorizeGeo(lowerTrunk, 0x3b2e23, (x, y, z, c) => {
    const rootDark = 0.56 + smoothstep(0.0, 1.4, y) * 0.44;
    c.multiplyScalar(rootDark);
  }));

  const upperTrunk = new THREE.CylinderGeometry(0.07, 0.20, 2.8, 6);
  upperTrunk.rotateZ(-0.045);
  upperTrunk.rotateX(0.03);
  upperTrunk.translate(0.11, 3.4, 0.07);
  parts.push(colorizeGeo(upperTrunk, 0x362a20, (x, y, z, c) => {
    const sc = 0.82 + 0.18 * Math.sin(y * 3.1 + x * 5.0);
    c.multiplyScalar(sc);
  }));

  // Exposed gnarled branch limbs (including shell-snapped lower stub)
  const limbs = [
    { len: 1.35, r0: 0.08, r1: 0.03, y: 1.55, yaw: 0.4, tilt: 1.22 },
    { len: 1.15, r0: 0.07, r1: 0.025, y: 2.05, yaw: 2.5, tilt: 1.18 },
    { len: 1.25, r0: 0.07, r1: 0.025, y: 2.55, yaw: 4.4, tilt: 1.12 },
    { len: 1.05, r0: 0.06, r1: 0.02, y: 3.15, yaw: 1.2, tilt: 1.05 },
    { len: 0.90, r0: 0.05, r1: 0.02, y: 3.70, yaw: 3.6, tilt: 0.98 }
  ];
  for (const lb of limbs) {
    const b = new THREE.CylinderGeometry(lb.r1, lb.r0, lb.len, 5);
    b.translate(0, lb.len * 0.5, 0);
    b.rotateZ(-lb.tilt);
    b.rotateY(lb.yaw);
    b.translate(0.06, lb.y, 0.04);
    parts.push(colorizeGeo(b, 0x2e241b));
  }

  // 13 irregular jagged foliage bough clusters with wind-swept gaps and scorched olive needles
  const boughs = [
    { x: 0.92, y: 2.05, z: 0.32, rx: 1.15, ry: 0.46, rz: 0.95, col: 0x20311f },
    { x: -0.82, y: 2.20, z: 0.58, rx: 1.05, ry: 0.42, rz: 0.92, col: 0x2c2f1f },
    { x: 0.12, y: 1.98, z: -0.92, rx: 0.98, ry: 0.44, rz: 1.08, col: 0x1b291b },
    { x: -0.58, y: 2.55, z: -0.68, rx: 0.92, ry: 0.44, rz: 0.88, col: 0x223320 },
    { x: 0.72, y: 2.82, z: -0.48, rx: 0.94, ry: 0.46, rz: 0.86, col: 0x1e2e1d },
    { x: -0.78, y: 2.98, z: 0.14, rx: 0.88, ry: 0.44, rz: 0.92, col: 0x253622 },
    { x: 0.26, y: 3.18, z: 0.78, rx: 0.86, ry: 0.44, rz: 0.84, col: 0x2f3121 },
    { x: -0.34, y: 3.55, z: 0.54, rx: 0.78, ry: 0.42, rz: 0.76, col: 0x1e2e1d },
    { x: 0.58, y: 3.68, z: 0.08, rx: 0.76, ry: 0.40, rz: 0.72, col: 0x253823 },
    { x: -0.18, y: 3.92, z: -0.52, rx: 0.72, ry: 0.42, rz: 0.74, col: 0x1d2b1c },
    { x: 0.34, y: 4.32, z: 0.22, rx: 0.62, ry: 0.45, rz: 0.60, col: 0x263824 },
    { x: -0.16, y: 4.68, z: -0.10, rx: 0.50, ry: 0.48, rz: 0.52, col: 0x20311f },
    { x: 0.12, y: 5.18, z: 0.06, rx: 0.34, ry: 0.54, rz: 0.34, col: 0x2a3b26 }
  ];

  boughs.forEach((bg, idx) => {
    const raw = new THREE.IcosahedronGeometry(1.0, 0);
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (g !== raw) raw.dispose();
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      // Organic jagged spruce-bough silhouette (drooping outer tips, irregular clumping)
      const jag = 0.78 + 0.36 * Math.sin(vx * 3.8 + idx * 1.7) * Math.cos(vz * 4.1 - idx * 1.1);
      const droop = (1.0 - Math.max(0, vy)) * 0.24 * Math.hypot(vx, vz);
      pos.setXYZ(i, vx * bg.rx * jag, vy * bg.ry * jag - droop, vz * bg.rz * jag);
    }
    g.rotateY(idx * 1.13);
    g.translate(bg.x, bg.y, bg.z);
    g.computeVertexNormals();
    parts.push(colorizeGeo(g, bg.col, (x, y, z, c) => {
      // Dark interior shadow underneath boughs, slightly lighter top crown tips
      const relY = y - bg.y;
      const shade = THREE.MathUtils.clamp(0.76 + relY * 0.52 + (y - 2.0) * 0.06, 0.48, 1.24);
      c.multiplyScalar(shade);
    }));
  });

  const merged = mergeSimpleGeos(parts);
  return applyTriplanarUVs(merged, 0.5);
}

function buildSplinteredDeadTrunkGeometry() {
  // Artillery-blasted charred dead conifer trunk with jagged sheared splinters & broken limbs
  const parts = [];

  const mainTrunk = new THREE.CylinderGeometry(0.19, 0.34, 2.65, 7);
  mainTrunk.rotateZ(0.06);
  mainTrunk.translate(0, 1.30, 0);
  parts.push(colorizeGeo(mainTrunk, 0x3b332c, (x, y, z, c) => {
    // Mud-dark base -> ash-weathered middle -> charred blackened blast break at top
    const topChar = 1.0 - smoothstep(1.9, 2.7, y) * 0.62;
    const baseMud = 0.65 + smoothstep(0.0, 0.85, y) * 0.35;
    c.multiplyScalar(topChar * baseMud);
  }));

  // Jagged sheared wood splinters jutting from the shattered top
  const splinters = [
    { h: 0.92, r: 0.09, x: -0.14, z: 0.05, rx: 0.08, rz: 0.14 },
    { h: 0.68, r: 0.08, x: -0.02, z: -0.08, rx: -0.15, rz: -0.08 },
    { h: 0.52, r: 0.07, x: -0.22, z: -0.04, rx: 0.06, rz: 0.22 }
  ];
  for (const sp of splinters) {
    const cone = new THREE.ConeGeometry(sp.r, sp.h, 5);
    cone.translate(0, sp.h * 0.5, 0);
    cone.rotateX(sp.rx);
    cone.rotateZ(sp.rz);
    cone.translate(sp.x, 2.52, sp.z);
    parts.push(colorizeGeo(cone, 0x1b1715));
  }

  // Two broken crooked bare limbs
  const limb1 = new THREE.CylinderGeometry(0.025, 0.075, 1.25, 5);
  limb1.translate(0, 0.62, 0);
  limb1.rotateZ(-1.05);
  limb1.rotateY(0.7);
  limb1.translate(-0.08, 1.65, 0.02);
  parts.push(colorizeGeo(limb1, 0x2d2621));

  const limb2 = new THREE.CylinderGeometry(0.02, 0.065, 0.98, 5);
  limb2.translate(0, 0.49, 0);
  limb2.rotateZ(1.18);
  limb2.rotateY(2.2);
  limb2.translate(-0.06, 2.05, -0.02);
  parts.push(colorizeGeo(limb2, 0x241e1a));

  // Snapped fallen trunk piece resting beside roots
  const fallen = new THREE.CylinderGeometry(0.11, 0.17, 1.75, 6);
  fallen.rotateZ(Math.PI * 0.47);
  fallen.rotateY(0.55);
  fallen.translate(0.78, 0.13, 0.42);
  parts.push(colorizeGeo(fallen, 0x2c251f));

  const merged = mergeSimpleGeos(parts);
  return applyTriplanarUVs(merged, 0.65);
}

function buildBarrierGeometry() {
  // Authentic sloped-profile reinforced concrete Jersey barrier (long axis along X, width along Z)
  const profile = new THREE.Shape();
  profile.moveTo(-0.46, 0.0);
  profile.lineTo(0.46, 0.0);
  profile.lineTo(0.46, 0.14);
  profile.lineTo(0.24, 0.36);
  profile.lineTo(0.16, 1.04);
  profile.lineTo(-0.16, 1.04);
  profile.lineTo(-0.24, 0.36);
  profile.lineTo(-0.46, 0.14);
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
  // Rotate so length runs along X and width along Z (matching checkpoint rotation angles)
  extruded.rotateY(Math.PI / 2);

  const geo = extruded.index ? extruded.toNonIndexed() : extruded;
  if (geo !== extruded) extruded.dispose();
  geo.computeVertexNormals();

  // Map clean UVs so concrete hazard stripe aligns cleanly along lower concrete curb
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.abs(norm.getY(i));
    const nx = Math.abs(norm.getX(i));
    if (ny > 0.75) {
      uvs[i * 2] = (x + 1.35) / 2.7;
      uvs[i * 2 + 1] = 0.55 + (z + 0.46) * 0.35;
    } else if (nx > 0.75) {
      uvs[i * 2] = (z + 0.46) / 0.92;
      uvs[i * 2 + 1] = THREE.MathUtils.clamp(y / 1.08, 0.02, 0.98);
    } else {
      uvs[i * 2] = (x + 1.35) / 2.7;
      uvs[i * 2 + 1] = THREE.MathUtils.clamp(y / 1.08, 0.02, 0.98);
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function buildCzechHedgehogGeometry() {
  // Anti-tank Czech hedgehog: 3 crossed riveted steel I-beams anchored firmly on 3 legs
  const parts = [];
  const beamLen = 2.15;
  const tilt = Math.acos(1 / Math.sqrt(3)); // 54.7356 deg — 3 feet sit perfectly coplanar!
  const liftY = (beamLen * 0.5) * Math.cos(tilt); // ~0.62m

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
      // Heavy iron oxide rust near mud-planted legs, worn steel on upper horns
      const rustMix = 1.0 - smoothstep(0.0, 0.65, y);
      c.lerp(new THREE.Color(0x5b3420), rustMix * 0.72);
      const edgeBright = 0.85 + smoothstep(0.75, 1.3, y) * 0.35;
      c.multiplyScalar(edgeBright);
    });
  };

  for (let i = 0; i < 3; i++) {
    parts.push(makeIBeam((i * Math.PI * 2) / 3));
  }

  // Central riveted steel gusset collar joining the 3 crossed beams
  const gusset = new THREE.OctahedronGeometry(0.24, 0);
  gusset.translate(0, liftY, 0);
  parts.push(colorizeGeo(gusset, 0x2a2f36));

  return mergeSimpleGeos(parts);
}

function buildTankWreckGeometry() {
  // Burnt-out destroyed MBT hull with broken tracks, blown crooked turret & drooping shattered cannon
  const parts = [];

  // Sloped armored main hull body (side profile extruded along X width)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.15, 0.28);
  hullShape.lineTo(1.75, 0.28);
  hullShape.lineTo(2.22, 0.68);   // lower nose
  hullShape.lineTo(1.48, 1.08);   // sloped front glacis
  hullShape.lineTo(-1.82, 1.12);  // deck
  hullShape.lineTo(-2.22, 0.82);  // rear engine slope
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
  hull.rotateY(Math.PI / 2); // forward along +Z
  parts.push(colorizeGeo(hull, 0x2a2e34, (x, y, z, c) => {
    // Scorched engine deck & center fire char + oxidized burnt rust patches
    const fireDist = Math.hypot(x * 0.8, z + 0.5);
    const scorch = smoothstep(0.4, 1.9, fireDist);
    c.multiplyScalar(0.38 + scorch * 0.72);
    const rust = smoothstep(0.45, 0.82, Math.sin(x * 2.7 + z * 1.9) * 0.5 + 0.5);
    c.lerp(new THREE.Color(0x522a19), rust * 0.48);
  }));

  // Left & Right armored track sponsons with broken road-wheel silhouettes
  for (const side of [-1, 1]) {
    const sponson = new THREE.BoxGeometry(0.62, 0.74, 4.45);
    sponson.translate(side * 1.38, 0.44, 0);
    parts.push(colorizeGeo(sponson, 0x252120, (x, y, z, c) => {
      const rust = 0.28 + 0.35 * (Math.sin(z * 2.2 + side) * 0.5 + 0.5);
      c.lerp(new THREE.Color(0x4c2918), rust);
    }));

    // 5 road wheel drums along each side
    for (let w = 0; w < 5; w++) {
      const wheel = new THREE.CylinderGeometry(0.28, 0.28, 0.68, 8);
      wheel.rotateZ(Math.PI / 2);
      wheel.translate(side * 1.38, 0.28, -1.6 + w * 0.8);
      parts.push(colorizeGeo(wheel, 0x1c1b1b));
    }

    // Torn side armor skirt hanging crookedly on one flank
    const skirt = new THREE.BoxGeometry(0.09, 0.42, 2.2);
    skirt.rotateZ(side * 0.22);
    skirt.rotateX(side * 0.08);
    skirt.translate(side * 1.72, 0.68, side * 0.45);
    parts.push(colorizeGeo(skirt, 0x332b26));
  }

  // Rear scorched engine louver grilles
  for (let g = 0; g < 3; g++) {
    const louver = new THREE.BoxGeometry(1.5, 0.08, 0.24);
    louver.translate(0, 1.15, -1.55 + g * 0.34);
    parts.push(colorizeGeo(louver, 0x141313));
  }

  // Blown, slewed & tilted turret (offset off turret ring from ammo cook-off!)
  const turretParts = [];
  const turretBody = new THREE.CylinderGeometry(0.95, 1.24, 0.64, 6);
  turretBody.scale(1.06, 1.0, 1.26);
  turretParts.push(colorizeGeo(turretBody, 0x282d33, (x, y, z, c) => {
    const charBottom = 0.42 + smoothstep(-0.32, 0.25, y) * 0.62;
    c.multiplyScalar(charBottom);
    const rust = smoothstep(0.3, 0.85, Math.cos(x * 3.1 - z * 2.2) * 0.5 + 0.5);
    c.lerp(new THREE.Color(0x542c1a), rust * 0.42);
  }));

  // Bustle rack on turret rear
  const bustle = new THREE.BoxGeometry(1.32, 0.34, 0.62);
  bustle.translate(0, 0.06, -1.42);
  turretParts.push(colorizeGeo(bustle, 0x201e1d));

  // Blown open commander hatch ring
  const hatchRing = new THREE.CylinderGeometry(0.32, 0.36, 0.14, 8);
  hatchRing.translate(-0.32, 0.36, -0.25);
  turretParts.push(colorizeGeo(hatchRing, 0x151415));

  const hatchLid = new THREE.CylinderGeometry(0.30, 0.30, 0.06, 8);
  hatchLid.rotateZ(1.15);
  hatchLid.translate(-0.62, 0.48, -0.25);
  turretParts.push(colorizeGeo(hatchLid, 0x3b281d));

  // Drooping shattered main cannon barrel + bore evacuator
  const barrel = new THREE.CylinderGeometry(0.085, 0.125, 2.75, 8);
  barrel.rotateX(Math.PI / 2 + 0.22); // drooping down toward mud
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
  // Fortified perimeter searchlight lattice tower (plinth + 4 truss legs + cross-braces + deck)
  const parts = [];

  // Armored octagonal concrete base plinth
  const plinth = new THREE.CylinderGeometry(1.12, 1.48, 1.05, 8);
  plinth.translate(0, 0.52, 0);
  parts.push(colorizeGeo(plinth, 0x3c424b, (x, y, z, c) => {
    c.multiplyScalar(0.75 + smoothstep(0.0, 1.0, y) * 0.32);
  }));

  // Armored generator cabinet on plinth
  const genBox = new THREE.BoxGeometry(0.82, 0.72, 0.62);
  genBox.translate(0.55, 1.38, 0);
  parts.push(colorizeGeo(genBox, 0x2b323b));

  // 4 tapered steel corner truss legs rising from y=0.95 to y=7.85
  const h = 6.95;
  const botOff = 0.84;
  const topOff = 0.42;
  const corners = [
    [-1, -1], [1, -1], [1, 1], [-1, 1]
  ];
  for (const [cx, cz] of corners) {
    const leg = new THREE.CylinderGeometry(0.065, 0.095, h, 6);
    const dx = cx * (topOff - botOff);
    const dz = cz * (topOff - botOff);
    leg.rotateZ(-Math.atan2(dx, h));
    leg.rotateX(Math.atan2(dz, h));
    leg.translate(cx * (botOff + topOff) * 0.5, 0.95 + h * 0.5, cz * (botOff + topOff) * 0.5);
    parts.push(colorizeGeo(leg, 0x2b333d));
  }

  // Horizontal steel truss rings at 3 heights
  const tiers = [
    { y: 2.75, half: 0.73 },
    { y: 4.85, half: 0.60 },
    { y: 6.95, half: 0.47 }
  ];
  for (const t of tiers) {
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
      colorizeGeo(barN, 0x333c47),
      colorizeGeo(barS, 0x333c47),
      colorizeGeo(barE, 0x333c47),
      colorizeGeo(barW, 0x333c47)
    );
  }

  // Top service platform deck + hazard collar rim
  const deck = new THREE.BoxGeometry(1.36, 0.16, 1.36);
  deck.translate(0, 7.90, 0);
  parts.push(colorizeGeo(deck, 0x39434f));

  const rim = new THREE.BoxGeometry(1.42, 0.07, 1.42);
  rim.translate(0, 7.80, 0);
  parts.push(colorizeGeo(rim, 0x9c741a));

  // Corner safety railing posts on service deck
  for (const [cx, cz] of corners) {
    const post = new THREE.BoxGeometry(0.06, 0.52, 0.06);
    post.translate(cx * 0.62, 8.22, cz * 0.62);
    parts.push(colorizeGeo(post, 0x303842));
  }

  const merged = mergeSimpleGeos(parts);
  return applyTriplanarUVs(merged, 0.45);
}

export class BattlefieldWorld {
  constructor(scene) {
    this.scene = scene;
    this.oreMat = createOreShaderMaterial();
    this.craterTex = createCraterDecalTexture();
    this.concreteTex = createConcreteHazardTextures();
    this.oreGlowTex = createOreGroundGlowTexture();
    this.rockPbr = createRockPBRTextures(2);
    this.searchlightBeamMat = createVolumetricBeamMaterial(0x9be0ff, 0.16);

    this.oreFields = [];
    this.craters = [];
    this.obstacles = [];
    this.searchlights = [];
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
      if (dist < 28) return 0.4;
      if (dist < 38) {
        const t = (dist - 28) / 10;
        const smooth = t * t * (3 - 2 * t);
        return 0.4 * (1 - smooth) + this._rawHillHeight(x, z) * smooth;
      }
    }
    return this._rawHillHeight(x, z);
  }

  _rawHillHeight(x, z) {
    const centerDist = Math.hypot(x, z);
    let centerPlateau = 0;
    if (centerDist < 14) {
      centerPlateau = 2.25;
    } else if (centerDist < 28) {
      const t = (centerDist - 14) / 14;
      const smooth = t * t * (3 - 2 * t);
      centerPlateau = 2.25 * (1 - smooth);
    }

    // Smooth border fade to 0.35 near +/-96 so terrain merges seamlessly into outer skirt (y=0.28)
    const rawEdge = THREE.MathUtils.clamp((96 - Math.max(Math.abs(x), Math.abs(z))) / 18, 0, 1);
    const edgeFade = rawEdge * rawEdge * (3 - 2 * rawEdge);
    // Keep the elevated central command plateau flat-topped so tactical control rings & units sit flush
    const plateauMask = smoothstep(13.5, 25.0, centerDist);
    const reliefMask = edgeFade * plateauMask;

    // Tactical rolling ridges + subtle shell-pocked micro-undulations (fast trig for per-frame queries)
    const ridge1 = Math.sin(x * 0.042 + 0.4) * Math.cos(z * 0.046 - 0.3) * 1.72 * reliefMask;
    const ridge2 = Math.sin((x + z) * 0.082) * 0.46 * reliefMask;
    const ridge3 = Math.cos((x - z) * 0.068 + 0.9) * 0.32 * reliefMask;

    // Dampen shell micro-undulations on the main paved military roads
    const roadDist = Math.min(Math.abs(x), Math.abs(z));
    const roadSmooth = smoothstep(3.4, 7.2, roadDist);
    const micro =
      Math.sin(x * 0.23 + Math.cos(z * 0.19) * 1.35) *
      Math.cos(z * 0.27 - Math.sin(x * 0.17) * 1.15) *
      0.20 * reliefMask * roadSmooth;
    const pockWave = Math.sin(x * 0.165 + 0.5) * Math.sin(z * 0.175 - 0.8) - 0.54;
    const shellPock = pockWave > 0 ? -pockWave * 0.58 * reliefMask * roadSmooth : 0;

    return Math.max(0.16, 0.35 + centerPlateau + ridge1 + ridge2 + ridge3 + micro + shellPock);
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

    // Pass 1: bake exact tactical relief heights and compute mesh normals once
    for (let i = 0; i < vertCount; i++) {
      pos.setY(i, this.getHeightAt(pos.getX(i), pos.getZ(i)));
    }
    geo.computeVertexNormals();

    // Pass 2: rich war-torn vertex-color splatting driven by relief, slope, corridors, ash & ore veins
    const normAttr = geo.attributes.normal;
    const colors = new Float32Array(vertCount * 3);

    for (let i = 0; i < vertCount; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const slope = 1.0 - normAttr.getY(i);

      const nMacro = fbm2(x * 0.032 + 11.3, z * 0.032 - 7.1, 3);
      const nDetail = fbm2(x * 0.11 - 4.2, z * 0.11 + 9.6, 2);

      // Base: weathered dark moss-earth flats & damp mud clay patches
      let r = 0.25 + nMacro * 0.08 + (nDetail - 0.5) * 0.04;
      let g = 0.23 + nMacro * 0.06 + (1 - nDetail) * 0.04;
      let b = 0.18 + nMacro * 0.04;

      // Weathered olive-moss patches on low sheltered flats
      const mossMask = smoothstep(0.46, 0.74, fbm2(x * 0.055 + 3.1, z * 0.055 + 5.7, 2)) * (1.0 - smoothstep(1.3, 2.3, y));
      r = THREE.MathUtils.lerp(r, 0.19, mossMask * 0.55);
      g = THREE.MathUtils.lerp(g, 0.24, mossMask * 0.55);
      b = THREE.MathUtils.lerp(b, 0.15, mossMask * 0.55);

      // Damp slate rock exposed on ridges and steeper slopes
      const rockMask = Math.max(smoothstep(1.75, 2.55, y), smoothstep(0.05, 0.18, slope));
      if (rockMask > 0.001) {
        const rockR = 0.31 + nDetail * 0.08;
        const rockG = 0.31 + nDetail * 0.07;
        const rockB = 0.33 + nDetail * 0.08;
        r = THREE.MathUtils.lerp(r, rockR, rockMask * 0.82);
        g = THREE.MathUtils.lerp(g, rockG, rockMask * 0.82);
        b = THREE.MathUtils.lerp(b, rockB, rockMask * 0.82);
      }

      // Dark wet churned mud ruts along diagonal battle corridors (SW-NE and NW-SE)
      const cDist = Math.hypot(x, z);
      const diagOff = Math.min(Math.abs(x + z), Math.abs(x - z)) * 0.70710678;
      const diagMask = (1.0 - smoothstep(3.4, 7.6, diagOff)) * (1.0 - smoothstep(82, 94, cDist));
      if (diagMask > 0.001) {
        const rutWave = Math.sin(diagOff * 3.8 + nDetail * 2.2) * 0.5 + 0.5;
        const rutDark = 0.64 + rutWave * 0.36;
        const mudR = (0.24 + nDetail * 0.05) * rutDark;
        const mudG = (0.19 + nDetail * 0.04) * rutDark;
        const mudB = (0.13 + nDetail * 0.03) * rutDark;
        r = THREE.MathUtils.lerp(r, mudR, diagMask * 0.88);
        g = THREE.MathUtils.lerp(g, mudG, diagMask * 0.88);
        b = THREE.MathUtils.lerp(b, mudB, diagMask * 0.88);
      }

      // War-torn cross roads: muddy gravel shoulder -> wet broken asphalt with twin tank-tread tracks
      const roadDist = Math.min(Math.abs(x), Math.abs(z));
      const shoulderMask = 1.0 - smoothstep(4.5, 7.0, roadDist);
      const asphaltMask = 1.0 - smoothstep(3.9, 4.9, roadDist);
      if (shoulderMask > 0.001) {
        r = THREE.MathUtils.lerp(r, 0.27 + nDetail * 0.04, shoulderMask * 0.62);
        g = THREE.MathUtils.lerp(g, 0.24 + nDetail * 0.04, shoulderMask * 0.62);
        b = THREE.MathUtils.lerp(b, 0.20 + nDetail * 0.03, shoulderMask * 0.62);
      }
      if (asphaltMask > 0.001) {
        const inTread =
          Math.abs(Math.abs(x) - 2.0) < 0.85 || Math.abs(Math.abs(z) - 2.0) < 0.85;
        const treadDark = inTread ? 0.74 : 0.96 + (nDetail - 0.5) * 0.14;
        r = THREE.MathUtils.lerp(r, 0.19 * treadDark, asphaltMask);
        g = THREE.MathUtils.lerp(g, 0.20 * treadDark, asphaltMask);
        b = THREE.MathUtils.lerp(b, 0.23 * treadDark, asphaltMask);
      }

      // Scorched ash & shell-charred earth near central conflict zone
      if (cDist < 38) {
        const ashAmt = (1.0 - smoothstep(10, 38, cDist)) * (0.58 + nDetail * 0.42);
        r = THREE.MathUtils.lerp(r, 0.135 + nDetail * 0.05, ashAmt * 0.72);
        g = THREE.MathUtils.lerp(g, 0.125 + nDetail * 0.04, ashAmt * 0.72);
        b = THREE.MathUtils.lerp(b, 0.125 + nDetail * 0.04, ashAmt * 0.72);
      }

      // Darken shallow artillery shell-pock depressions for charred crater depth
      const pockWave = Math.sin(x * 0.165 + 0.5) * Math.sin(z * 0.175 - 0.8) - 0.54;
      if (pockWave > 0 && cDist > 14) {
        const pockDark = 1.0 - Math.min(0.38, pockWave * 0.85);
        r *= pockDark;
        g *= pockDark;
        b *= pockDark;
      }

      // Subtle golden mineral staining in the wet mud around each gold ore deposit
      for (let s = 0; s < ORE_FIELD_SPOTS.length; s++) {
        const dx = x - ORE_FIELD_SPOTS[s].x;
        const dz = z - ORE_FIELD_SPOTS[s].z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 90.25) {
          const stain = (1.0 - smoothstep(1.5, 9.5, Math.sqrt(d2))) * 0.55;
          r += 0.095 * stain;
          g += 0.058 * stain;
          b += 0.008 * stain;
        }
      }

      // Blend smoothly at outer playable edge so terrain merges invisibly into outer skirt
      const maxAbs = Math.max(Math.abs(x), Math.abs(z));
      if (maxAbs > 86) {
        const borderBlend = smoothstep(86, 99, maxAbs);
        r = THREE.MathUtils.lerp(r, 0.27, borderBlend);
        g = THREE.MathUtils.lerp(g, 0.25, borderBlend);
        b = THREE.MathUtils.lerp(b, 0.22, borderBlend);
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
      roughness: 0.86,
      metalness: 0.06
    });

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);

    // Outer perimeter textured ground skirt (seamless blend past +/-100 play border!)
    const skirtGeo = new THREE.PlaneGeometry(WORLD_SIZE * 4.5, WORLD_SIZE * 4.5);
    skirtGeo.rotateX(-Math.PI / 2);
    const skirtPbr = createTerrainPBRTextures(63);
    const skirtMat = new THREE.MeshStandardMaterial({
      map: skirtPbr.map,
      normalMap: skirtPbr.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: skirtPbr.roughnessMap,
      color: new THREE.Color().setRGB(0.27, 0.25, 0.22),
      roughness: 0.86,
      metalness: 0.06
    });
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.y = 0.33;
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
      // Asymmetric Alpine envelope: rises cleanly from valley foothills, peaks near mid-back, drops to outer rim
      const envelope = Math.pow(Math.sin(t * Math.PI), 1.15) * (0.72 + 0.42 * smoothstep(0.18, 0.72, t));

      for (let i = 0; i <= thetaSegs; i++) {
        const idx = j * (thetaSegs + 1) + i;
        // Snap i === thetaSegs identically to angle 0 for bit-exact seamless 360-deg closure
        const ang = i === thetaSegs ? 0 : (i / thetaSegs) * Math.PI * 2;
        const x = pos.getX(idx);
        const z = pos.getZ(idx);

        // Multi-octave jagged Alpine/Carpathian ridgelines + deep glacial ravines
        const sx = Math.cos(ang) * r;
        const sz = -Math.sin(ang) * r;
        const ridgePrimary = ridgedFbm2(sx * 0.011 + 4.3, sz * 0.011 - 2.7, 4);
        const ridgeSecondary = ridgedFbm2(sx * 0.029 - 8.1, sz * 0.029 + 5.4, 3);
        const angularPeaks =
          Math.pow(Math.abs(Math.sin(ang * 5.0 + 0.65)), 1.35) * 0.48 +
          Math.pow(Math.abs(Math.cos(ang * 11.0 - 1.2)), 1.5) * 0.32 +
          Math.abs(Math.sin(ang * 23.0 + t * 4.2)) * 0.20;

        // Sharp peak height up to ~38m in far distance, anchored seamlessly below outer skirt at innerR
        const rawHeight = (ridgePrimary * 24.0 + ridgeSecondary * 11.5 + angularPeaks * 13.5) * envelope;
        const y = Math.min(38.0, rawHeight) - 0.65;
        pos.setY(idx, y);

        // Isotropic stratified cliff UV mapping (4.0 * repeat 18 = 72 seamless tiles around circumference)
        uvAttr.setXY(idx, (i / thetaSegs) * 4.0, t * 0.52 + Math.max(0, y) * 0.0024);

        // Vertex color gradient: dark misty valley slate at base -> weathered rocky crags near peaks
        const hNorm = THREE.MathUtils.clamp((y + 0.65) / 36.0, 0, 1);
        const cragFactor = smoothstep(0.32, 0.92, hNorm) * (0.65 + 0.35 * ridgeSecondary);
        const ravineShadow = 0.74 + 0.26 * ridgePrimary;

        // Valley mist slate -> damp mid-cliff basalt -> weathered cold granite/warm rim crags
        let cr = THREE.MathUtils.lerp(0.14, 0.39, cragFactor) * ravineShadow;
        let cg = THREE.MathUtils.lerp(0.16, 0.39, cragFactor) * ravineShadow;
        let cb = THREE.MathUtils.lerp(0.20, 0.43, cragFactor) * ravineShadow;

        // Subtle warm high-altitude weathered scree tint on sharp highest crags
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
    // Fortified octagonal dark concrete base pads
    const padTex = createBasePadTexture();
    const padGeo = new THREE.CylinderGeometry(18.5, 19.6, 0.28, 8);
    const padMat = new THREE.MeshStandardMaterial({
      map: padTex,
      roughness: 0.80,
      metalness: 0.24
    });
    const rimGeo = new THREE.RingGeometry(18.2, 18.65, 8);
    rimGeo.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide
    });

    for (const b of this.baseSpawns) {
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(b.x, 0.24, b.z);
      pad.receiveShadow = true;
      this.group.add(pad);

      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(b.x, 0.41, b.z);
      this.group.add(rim);
    }

    // Central Tactical Control Zone double ring
    const cy = this.getHeightAt(0, 0) + 0.16;
    const outerRingGeo = new THREE.RingGeometry(12.2, 12.85, 48);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.50,
      side: THREE.DoubleSide
    });
    const centerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    centerRing.position.set(0, cy, 0);
    this.group.add(centerRing);

    const innerRingGeo = new THREE.RingGeometry(11.15, 11.42, 48);
    innerRingGeo.rotateX(-Math.PI / 2);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.set(0, cy, 0);
    this.group.add(innerRing);
  }

  _buildOreFields() {
    const clusterGeo = buildCrystalClusterGeometry();
    const pedestalGeo = buildOrePedestalGeometry();
    const pedestalMat = new THREE.MeshStandardMaterial({
      map: this.rockPbr.map,
      normalMap: this.rockPbr.normalMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughnessMap: this.rockPbr.roughnessMap,
      color: 0x5c6068,
      roughness: 0.90,
      metalness: 0.14
    });

    const clustersPerField = 12;
    const totalClusters = ORE_FIELD_SPOTS.length * clustersPerField;
    this.oreInstanced = new THREE.InstancedMesh(clusterGeo, this.oreMat, totalClusters);
    this.oreInstanced.castShadow = true;
    this.oreInstanced.receiveShadow = false;

    this.orePedestalInstanced = new THREE.InstancedMesh(pedestalGeo, pedestalMat, totalClusters);
    this.orePedestalInstanced.castShadow = true;
    this.orePedestalInstanced.receiveShadow = true;

    // Warm golden-amber ground glow decals beneath every crystal cluster + broad field ambient pools
    const glowGeo = new THREE.PlaneGeometry(1, 1);
    glowGeo.rotateX(-Math.PI / 2);
    this.oreGlowMat = new THREE.MeshBasicMaterial({
      map: this.oreGlowTex,
      color: 0xffb838,
      transparent: true,
      opacity: 0.56,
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
        const r = i === 0 ? 0.4 : 2.1 + (i % 4) * 1.45;
        const cx = s.x + Math.cos(ang) * r;
        const cz = s.z + Math.sin(ang) * r;
        const cy = this.getHeightAt(cx, cz);

        dummy.position.set(cx, cy, cz);
        dummy.rotation.set((i % 3 - 1) * 0.08, ang + i * 0.7, (i % 2 - 0.5) * 0.08);
        const sc = i === 0 ? 1.32 : 0.74 + (i % 4) * 0.22;
        dummy.scale.set(sc, sc * (0.95 + (i % 3) * 0.16), sc);
        dummy.updateMatrix();
        this.oreInstanced.setMatrixAt(idx, dummy.matrix);

        // Dark rocky base pedestal anchored at exact cluster position & footprint
        dummy.rotation.set(0, ang + i * 1.1, 0);
        dummy.scale.set(sc * 1.05, sc * 0.92, sc * 1.05);
        dummy.updateMatrix();
        this.orePedestalInstanced.setMatrixAt(idx, dummy.matrix);

        // Soft additive amber ground glow aligned to local terrain slope
        this._getTerrainNormal(cx, cz, norm);
        tiltQ.setFromUnitVectors(UP_AXIS, norm);
        spinQ.setFromAxisAngle(UP_AXIS, ang);
        glowDummy.position.set(cx, cy + 0.09, cz);
        glowDummy.quaternion.copy(tiltQ).multiply(spinQ);
        const glowSize = 4.6 * sc;
        glowDummy.scale.set(glowSize, 1, glowSize);
        glowDummy.updateMatrix();
        this.oreGlowInstanced.setMatrixAt(glowIdx++, glowDummy.matrix);

        field.crystalIndices.push(idx);
        idx++;
      }

      // Broad warm ambient golden ground reflection under the whole ore patch
      const fy = this.getHeightAt(s.x, s.z);
      this._getTerrainNormal(s.x, s.z, norm);
      tiltQ.setFromUnitVectors(UP_AXIS, norm);
      glowDummy.position.set(s.x, fy + 0.07, s.z);
      glowDummy.quaternion.copy(tiltQ);
      glowDummy.scale.set(12.0, 1, 12.0);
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
      color: 0x9aa2ab,
      roughness: 0.88,
      metalness: 0.10
    });
    const rockCoords = [
      [-26, 12], [26, -12], [-22, -22], [22, 22],
      [-48, -6], [48, 6], [10, 44], [-10, -44],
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

    // 1. Weathered war-torn Carpathian conifers & artillery-splintered dead trunks
    const coniferGeo = buildWeatheredConiferGeometry();
    const deadTrunkGeo = buildSplinteredDeadTrunkGeometry();
    const foliageMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.rockPbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.90,
      metalness: 0.03
    });

    const coniferSpots = [];
    const deadSpots = [];
    for (let i = 0; i < 104; i++) {
      const ang = i * 2.39996;
      const rad = 26 + (i % 8) * 8.8;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.abs(x) < 9.5 || Math.abs(z) < 9.5) continue;
      if (Math.abs(x) > 88 || Math.abs(z) > 88) continue;
      if (this.baseSpawns.some((b) => Math.hypot(x - b.x, z - b.z) < 29)) continue;
      if (this.oreFields.some((f) => Math.hypot(x - f.x, z - f.z) < 10)) continue;
      if (this.obstacles.some((ob) => Math.hypot(x - ob.x, z - ob.z) < ob.radius + 3.6)) continue;
      if (Math.abs(x + z) < 13) continue; // Keep SW-NE battle corridor clean

      const sc = 0.85 + (i % 4) * 0.20;
      const distCenter = Math.hypot(x, z);
      // Closer to central war zone -> artillery-blasted splintered dead trunks; outer ridges -> weathered conifers
      if (distCenter < 44 || i % 4 === 0) {
        deadSpots.push([x, z, sc * 0.95, ang]);
      } else {
        coniferSpots.push([x, z, sc, ang]);
      }
    }

    if (coniferSpots.length > 0) {
      const conifers = new THREE.InstancedMesh(coniferGeo, foliageMat, coniferSpots.length);
      conifers.castShadow = true;
      conifers.receiveShadow = true;
      coniferSpots.forEach(([x, z, sc, rot], idx) => {
        const y = this.getHeightAt(x, z);
        dummy.position.set(x, y - 0.12, z);
        dummy.rotation.set((idx % 3 - 1) * 0.05, rot, ((idx + 1) % 3 - 1) * 0.04);
        dummy.scale.set(sc, sc * (0.94 + (idx % 3) * 0.08), sc);
        dummy.updateMatrix();
        conifers.setMatrixAt(idx, dummy.matrix);
      });
      conifers.instanceMatrix.needsUpdate = true;
      this.group.add(conifers);
    }

    if (deadSpots.length > 0) {
      const deadTrunks = new THREE.InstancedMesh(deadTrunkGeo, foliageMat, deadSpots.length);
      deadTrunks.castShadow = true;
      deadTrunks.receiveShadow = true;
      deadSpots.forEach(([x, z, sc, rot], idx) => {
        const y = this.getHeightAt(x, z);
        dummy.position.set(x, y - 0.10, z);
        dummy.rotation.set((idx % 3 - 1) * 0.07, rot, ((idx + 2) % 3 - 1) * 0.06);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        deadTrunks.setMatrixAt(idx, dummy.matrix);
      });
      deadTrunks.instanceMatrix.needsUpdate = true;
      this.group.add(deadTrunks);
    }

    // 2. Reinforced Concrete Jersey Barriers along road checkpoints & tactical approaches
    const barrierGeo = buildBarrierGeometry();
    const barrierMat = new THREE.MeshStandardMaterial({
      map: this.concreteTex.map,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: this.concreteTex.roughnessMap,
      roughness: 0.86,
      metalness: 0.14
    });
    const barrierCoords = [
      [-14, 6.2, 0], [-14, -6.2, 0], [14, 6.2, 0], [14, -6.2, 0],
      [6.2, 14, Math.PI / 2], [-6.2, 14, Math.PI / 2], [6.2, -14, Math.PI / 2], [-6.2, -14, Math.PI / 2],
      [-34, 42, -0.78], [-31, 45, -0.78], [34, -42, -0.78], [31, -45, -0.78],
      [-42, 24, 0.2], [42, -24, 0.2],
      [-28, 6.4, 0.05], [28, -6.4, 0.05], [6.4, 34, Math.PI / 2], [-6.4, -34, Math.PI / 2]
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

    // 3. Anti-Tank Czech Hedgehogs (crossed rusted dark steel I-beams) flanking approaches
    const hedgehogGeo = buildCzechHedgehogGeometry();
    const hedgehogMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.62,
      metalness: 0.78
    });
    const hedgehogCoords = [
      [-17.2, 6.6], [-11.0, 6.6], [17.2, -6.6], [11.0, -6.6],
      [-17.2, -6.6], [17.2, 6.6],
      [6.8, 17.2], [-6.8, -17.2], [-6.8, 17.2], [6.8, -17.2],
      [-36.5, 39.5], [-28.5, 47.5], [36.5, -39.5], [28.5, -47.5],
      [-39.0, 25.5], [-44.5, 22.0], [39.0, -25.5], [44.5, -22.0],
      [-30.5, -6.8], [30.5, 6.8], [-15.5, 28.5], [15.5, -28.5]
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

    // 4. Burnt-out destroyed tank wrecks flanking the central battle valley (war-zone storytelling)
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
      { x: -19, z: 19, yaw: 0.65, rx: 0.09, rz: -0.12 },
      { x: 19, z: -19, yaw: -2.45, rx: -0.08, rz: 0.11 },
      { x: -18, z: -11, yaw: 1.35, rx: 0.11, rz: 0.08 },
      { x: 18, z: 11, yaw: -1.78, rx: -0.10, rz: -0.09 },
      { x: -38, z: -22, yaw: 0.42, rx: 0.07, rz: -0.10 },
      { x: 38, z: 22, yaw: -2.72, rx: -0.09, rz: 0.08 },
      { x: -12, z: 36, yaw: 2.30, rx: 0.08, rz: 0.12 },
      { x: 12, z: -36, yaw: -0.85, rx: -0.07, rz: -0.11 }
    ];
    const wrecks = new THREE.InstancedMesh(wreckGeo, wreckMat, wreckSpecs.length);
    wrecks.castShadow = true;
    wrecks.receiveShadow = true;

    // Charred blast crater decal embedded beneath every burnt-out tank wreck
    const scorchGeo = new THREE.PlaneGeometry(1, 1);
    scorchGeo.rotateX(-Math.PI / 2);
    const scorchMat = new THREE.MeshBasicMaterial({
      map: this.craterTex,
      transparent: true,
      opacity: 0.86,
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
    });
    wrecks.instanceMatrix.needsUpdate = true;
    wreckScorches.instanceMatrix.needsUpdate = true;
    this.group.add(wreckScorches);
    this.group.add(wrecks);

    // 5. Perimeter Searchlight Floodlight Towers near the 4 base outer edges
    //    Projecting dramatic sweeping upward volumetric sky beams into the storm clouds!
    const towerGeo = buildSearchlightTowerGeometry();
    const towerMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.68,
      metalness: 0.52
    });

    const towerCoords = [];
    this.baseSpawns.forEach((b, bIdx) => {
      const sx = Math.sign(b.x);
      const sz = Math.sign(b.z);
      // Positioned cleanly at the outer perimeter behind each fortified base pad (never blocking builds/harvesters)
      towerCoords.push(
        { x: b.x + sx * 22, z: b.z + sz * 3, baseX: b.x, baseZ: b.z, idx: bIdx * 2 },
        { x: b.x + sx * 3, z: b.z + sz * 22, baseX: b.x, baseZ: b.z, idx: bIdx * 2 + 1 }
      );
    });

    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCoords.length);
    towers.castShadow = true;
    towers.receiveShadow = true;

    const drumGeo = new THREE.CylinderGeometry(0.46, 0.36, 0.76, 12);
    drumGeo.translate(0, 0.16, 0);
    const drumMat = new THREE.MeshStandardMaterial({
      color: 0x262e38,
      roughness: 0.45,
      metalness: 0.78
    });
    const lensGeo = new THREE.CircleGeometry(0.42, 12);
    lensGeo.rotateX(-Math.PI / 2);
    lensGeo.translate(0, 0.55, 0);
    const lensMat = new THREE.MeshBasicMaterial({
      color: 0xdcf6ff,
      toneMapped: false
    });
    const beamLen = 54;
    const beamGeo = new THREE.CylinderGeometry(4.6, 0.44, beamLen, 16, 1, true);
    beamGeo.translate(0, 0.52 + beamLen * 0.5, 0);

    towerCoords.forEach((tc, i) => {
      const y = this.getHeightAt(tc.x, tc.z);
      const yawToCenter = Math.atan2(-tc.x, -tc.z);
      dummy.position.set(tc.x, y - 0.05, tc.z);
      dummy.rotation.set(0, yawToCenter, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);

      // Animated searchlight head + upward volumetric storm beam
      const head = new THREE.Group();
      head.position.set(tc.x, y + 8.05, tc.z);
      head.rotation.order = 'YXZ';

      const drum = new THREE.Mesh(drumGeo, drumMat);
      const lens = new THREE.Mesh(lensGeo, lensMat);
      const beam = new THREE.Mesh(beamGeo, this.searchlightBeamMat);
      beam.renderOrder = 4;
      head.add(drum, lens, beam);
      this.group.add(head);

      // Slight cross-angle offset so pairs crisscross dramatically across the storm sky
      const crossOffset = (i % 2 === 0 ? 0.36 : -0.36);
      const baseYaw = yawToCenter + crossOffset;
      const baseTilt = 0.44 + (i % 3) * 0.05;
      head.rotation.set(baseTilt, baseYaw, 0);

      this.searchlights.push({
        head,
        baseYaw,
        baseTilt,
        sweepAmp: 0.24 + (i % 2) * 0.06,
        speed: 0.22 + (i % 4) * 0.045,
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
      this.oreGlowMat.opacity = 0.52 + 0.07 * Math.sin(elapsed * 2.2);
    }
    if (this.searchlightBeamMat?.uniforms?.uTime) {
      this.searchlightBeamMat.uniforms.uTime.value = elapsed;
    }
    for (const sl of this.searchlights) {
      sl.head.rotation.y = sl.baseYaw + Math.sin(elapsed * sl.speed + sl.phase) * sl.sweepAmp;
      sl.head.rotation.x = sl.baseTilt + Math.cos(elapsed * sl.speed * 0.7 + sl.phase) * 0.055;
    }
  }
}
