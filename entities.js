// Vasfront 3.0 — Storm PBR Units, Infantry Squad, Corrugated Bunkers, Inter-Coil Tesla & GPU Billboard VFX
import * as THREE from 'three';
import { FACTIONS } from './config.js';
import {
  createArmorPBRTextures,
  createConcreteHazardTextures,
  createCorrugatedBunkerPBRTextures,
  createContactShadowTexture,
  createHeadlightGroundTexture,
  createEnergyBoltMaterial,
  createShockwaveMaterial,
  createTurbulentSmokeTexture,
  createFireballTexture,
  createRotorBlurTexture,
  createVolumetricBeamMaterial
} from './textures.js';

const MAX_UNITS_PER_TYPE = 90;
const MAX_ALL_UNITS = 240;
const MAX_PROJECTILES = 220;
const MAX_PARTICLES = 560;
const MAX_SMOKE = 340;

// Subtle stealth NATO gunmetal/slate tint per faction (avoids flat pink/toy washes)
const FACTION_HULL_TINT = {
  iron_red: 0x9ca4ad,
  blue_alliance: 0x8ea0b2,
  gold_consortium: 0xa4a194
};

function mergeColoredParts(parts) {
  let totalVerts = 0;
  const prepared = parts.map(({ geo, color = 0xffffff }) => {
    const ni = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    totalVerts += ni.attributes.position.count;
    return { geo: ni, color: new THREE.Color(color) };
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const { geo, color } of prepared) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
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
      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
    }
    offset += pos.count;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return merged;
}

function scaleUvs(geo, scale = 0.36) {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scale, uv.getY(i) * scale);
  }
  uv.needsUpdate = true;
}

function box(w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, color = 0xbec6ce) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return { geo: g, color };
}

function cyl(rt, rb, h, segs, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, color = 0x8a929c) {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return { geo: g, color };
}

// Extrude a 2D side silhouette [z, y] along vehicle width X (+Z forward, +Y up) with beveled hard-surface edges
function extrudeSideProfile(points, width, {
  bevel = 0.055,
  bevelSize = null,
  bevelSegs = 1,
  uvScale = 0.35,
  x = 0, y = 0, z = 0,
  rx = 0, ry = 0, rz = 0,
  color = 0xbec6ce
} = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const bSize = bevelSize !== null ? bevelSize : bevel;
  const innerDepth = Math.max(0.03, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bSize,
    bevelSegments: bevelSegs,
    curveSegments: 4
  });
  g.translate(0, 0, -innerDepth * 0.5);
  g.rotateY(-Math.PI / 2); // +shapeX -> +Z forward, +shapeY -> +Y up, depth -> X width
  scaleUvs(g, uvScale);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  g.computeVertexNormals();
  return { geo: g, color };
}

// Extrude a 2D top-down silhouette [x, z] along vehicle height Y (+Z forward, +Y up) with beveled stealth facets
function extrudeTopProfile(points, height, {
  bevel = 0.07,
  bevelSize = null,
  bevelSegs = 1,
  uvScale = 0.35,
  x = 0, y = 0, z = 0,
  rx = 0, ry = 0, rz = 0,
  color = 0xbec6ce
} = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], -points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], -points[i][1]);
  }
  shape.closePath();

  const bSize = bevelSize !== null ? bevelSize : bevel;
  const innerDepth = Math.max(0.03, height - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bSize,
    bevelSegments: bevelSegs,
    curveSegments: 4
  });
  g.translate(0, 0, -innerDepth * 0.5);
  g.rotateX(-Math.PI / 2); // shapeX -> X, -shapeY -> +Z forward, depth -> +Y height
  scaleUvs(g, uvScale);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  g.computeVertexNormals();
  return { geo: g, color };
}

// 1. HEAVY TANK (Stealth NATO Charcoal/Slate Dual-Barrel Abrams/Mammoth MBT, +Z forward)
function buildHeavyTankGeometries() {
  const hullParts = [
    // Beveled sloped futuristic main armored chassis (deep NATO charcoal/slate)
    extrudeSideProfile([
      [-2.02, -0.26],
      [1.86, -0.26],
      [2.38, 0.06],
      [2.26, 0.24],
      [1.24, 0.48],
      [-0.42, 0.52],
      [-0.65, 0.62],
      [-2.04, 0.62],
      [-2.20, 0.24]
    ], 2.04, { bevel: 0.075, bevelSegs: 2, color: 0x5c6672 }),

    // Composite upper glacis applique plate + recessed driver periscope prism
    box(1.58, 0.14, 1.12, 0, 0.36, 1.66, 0.22, 0, 0, 0x67727e),
    box(0.46, 0.14, 0.26, 0, 0.50, 1.18, 0.12, 0, 0, 0x163244),
    // Dark stenciled armor trim plates on upper glacis & deck
    box(1.18, 0.03, 0.16, 0, 0.46, 1.50, 0.22, 0, 0, 0x1c2128),
    box(0.56, 0.03, 0.22, -0.58, 0.43, 1.88, 0.22, 0, 0, 0x1b2026),
    box(0.56, 0.03, 0.22, 0.58, 0.43, 1.88, 0.22, 0, 0, 0x1b2026),
    // Front tow shackles
    box(0.14, 0.14, 0.26, -0.62, 0.04, 2.38, 0, 0, 0, 0x2c333c),
    box(0.14, 0.14, 0.26, 0.62, 0.04, 2.38, 0, 0, 0, 0x2c333c),

    // Rear engine deck cooling louver grilles (dark recessed heat vents)
    box(1.52, 0.09, 0.92, 0, 0.68, -1.32, 0, 0, 0, 0x161b22),
    box(1.36, 0.11, 0.14, 0, 0.71, -1.04, 0, 0, 0, 0x2b323b),
    box(1.36, 0.11, 0.14, 0, 0.71, -1.32, 0, 0, 0, 0x2b323b),
    box(1.36, 0.11, 0.14, 0, 0.71, -1.60, 0, 0, 0, 0x2b323b),
    // Armored rear exhaust shrouds & twin muffler pipes
    box(0.56, 0.28, 0.36, -0.66, 0.36, -2.18, 0, 0, 0, 0x2a3038),
    box(0.56, 0.28, 0.36, 0.66, 0.36, -2.18, 0, 0, 0, 0x2a3038),
    cyl(0.11, 0.11, 0.42, 8, -0.66, 0.36, -2.26, Math.PI / 2, 0, 0, 0x14171c),
    cyl(0.11, 0.11, 0.42, 8, 0.66, 0.36, -2.26, Math.PI / 2, 0, 0, 0x14171c)
  ];

  // Trapezoidal track sponsons + dark tracks + 12 road wheels + ERA skirts + dark stenciled trim pockets
  for (const side of [-1, 1]) {
    const sx = side * 1.24;
    // Crisp dark armored track belt silhouette
    hullParts.push(
      extrudeSideProfile([
        [-1.62, -0.52],
        [1.68, -0.52],
        [2.24, 0.04],
        [2.02, 0.28],
        [-1.96, 0.30],
        [-2.18, 0.04]
      ], 0.56, { bevel: 0.025, x: sx, color: 0x13161b })
    );

    // Beveled angled side armor skirt & front mudguard fender hood
    hullParts.push(
      extrudeSideProfile([
        [-2.12, 0.06],
        [2.22, 0.04],
        [2.44, 0.24],
        [1.92, 0.46],
        [-2.04, 0.48],
        [-2.24, 0.28]
      ], 0.24, { bevel: 0.045, x: side * 1.54, color: 0x4d5661 })
    );

    // Upper sponson fender top deck
    hullParts.push(box(0.56, 0.12, 4.10, sx, 0.42, 0.02, 0, 0, 0, 0x48515c));
    // Front sloped headlight mudguard fairing + dark recessed dual headlight housing
    hullParts.push(box(0.64, 0.22, 0.64, sx, 0.32, 2.12, 0.34, 0, 0, 0x525c67));
    hullParts.push(box(0.42, 0.14, 0.10, sx, 0.28, 2.43, 0, 0, 0, 0x14181f));

    // 6 dual road wheels per side (12 total) + dark steel hubs
    for (let w = 0; w < 6; w++) {
      const wz = -1.45 + w * 0.58;
      hullParts.push(cyl(0.28, 0.28, 0.60, 10, sx, -0.26, wz, 0, 0, Math.PI / 2, 0x21262d));
      hullParts.push(cyl(0.14, 0.14, 0.64, 8, sx, -0.26, wz, 0, 0, Math.PI / 2, 0x424a54));
    }
    // Raised front idler wheel & toothed rear drive sprocket
    hullParts.push(cyl(0.24, 0.24, 0.60, 10, sx, 0.04, 1.98, 0, 0, Math.PI / 2, 0x2b313a));
    hullParts.push(cyl(0.12, 0.12, 0.64, 8, sx, 0.04, 1.98, 0, 0, Math.PI / 2, 0x4b535e));
    hullParts.push(cyl(0.26, 0.26, 0.60, 10, sx, 0.06, -1.92, 0, 0, Math.PI / 2, 0x262c34));
    hullParts.push(cyl(0.14, 0.14, 0.65, 8, sx, 0.06, -1.92, 0, 0, Math.PI / 2, 0x4b535e));

    // 6 heavy stealth ERA reactive armor blocks + dark stenciled tactical border trim
    for (let e = 0; e < 6; e++) {
      const ez = -1.62 + e * 0.65;
      hullParts.push(box(0.12, 0.30, 0.56, side * 1.66, 0.24, ez, 0, 0, side * -0.08, 0x3b434d));
      hullParts.push(box(0.03, 0.22, 0.44, side * 1.72, 0.24, ez, 0, 0, side * -0.08, 0x1b2027));
    }
    // Recessed dark bezel housing for slim flank faction tactical light strip
    hullParts.push(box(0.04, 0.08, 0.86, side * 1.73, 0.36, 0.15, 0, 0, 0, 0x14181e));
  }

  // Beveled multi-faceted low-profile Abrams/Mammoth stealth turret
  const turretParts = [
    // Main beveled angular turret body (wide swept front cheeks + tapered rear ammo bustle)
    extrudeTopProfile([
      [-0.64, 1.44],
      [0.64, 1.44],
      [1.18, 0.54],
      [1.12, -0.76],
      [0.86, -1.58],
      [-0.86, -1.58],
      [-1.12, -0.76],
      [-1.18, 0.54]
    ], 0.54, { bevel: 0.085, bevelSize: 0.075, bevelSegs: 2, y: 0.24, color: 0x626c78 }),

    // Raised beveled armored roof deck + ammo blowout panels
    extrudeTopProfile([
      [-0.54, 0.95],
      [0.54, 0.95],
      [0.88, 0.34],
      [0.84, -0.68],
      [0.68, -1.36],
      [-0.68, -1.36],
      [-0.84, -0.68],
      [-0.88, 0.34]
    ], 0.16, { bevel: 0.04, y: 0.54, color: 0x525c67 }),

    // Side turret angled ERA cheek blocks + dark stenciled tactical stencil trim
    box(0.16, 0.32, 0.88, -1.16, 0.24, -0.15, 0, 0.06, 0, 0x3f4752),
    box(0.16, 0.32, 0.88, 1.16, 0.24, -0.15, 0, -0.06, 0, 0x3f4752),
    box(0.04, 0.12, 0.52, -1.24, 0.25, -0.15, 0, 0.06, 0, 0x1b2027),
    box(0.04, 0.12, 0.52, 1.24, 0.25, -0.15, 0, -0.06, 0, 0x1b2027),

    // Rear turret bustle storage rack (armored cage frame + stowage packs)
    box(1.56, 0.07, 0.48, 0, 0.14, -1.78, 0, 0, 0, 0x262d35),
    box(1.56, 0.07, 0.07, 0, 0.44, -2.00, 0, 0, 0, 0x262d35),
    box(0.07, 0.34, 0.48, -0.76, 0.29, -1.78, 0, 0, 0, 0x262d35),
    box(0.07, 0.34, 0.48, 0.76, 0.29, -1.78, 0, 0, 0, 0x262d35),
    box(0.54, 0.26, 0.34, -0.32, 0.30, -1.76, 0, 0, 0, 0x3b4249),
    box(0.46, 0.24, 0.32, 0.34, 0.29, -1.76, 0, 0, 0, 0x323940),

    // Commander cupola + panoramic CITV thermal sight with reflective optic glass
    cyl(0.34, 0.40, 0.22, 10, -0.44, 0.68, -0.18, 0, 0, 0, 0x454e58),
    cyl(0.16, 0.18, 0.28, 8, -0.52, 0.88, 0.24, 0, 0, 0, 0x303740),
    box(0.22, 0.16, 0.18, -0.52, 0.90, 0.34, 0, 0, 0, 0x163d52),

    // Loader hatch + roof-mounted heavy pintle MG
    cyl(0.26, 0.30, 0.18, 8, 0.46, 0.66, -0.18, 0, 0, 0, 0x3d454e),
    box(0.15, 0.22, 0.52, 0.46, 0.84, 0.04, 0, 0, 0, 0x20262e),
    box(0.14, 0.18, 0.22, 0.60, 0.82, -0.02, 0, 0, 0, 0x363d36),
    cyl(0.036, 0.044, 1.05, 6, 0.46, 0.86, 0.66, Math.PI / 2, 0, 0, 0x15191f),

    // Whip radio antenna + armored spring base
    cyl(0.05, 0.06, 0.18, 6, -0.74, 0.68, -1.42, 0, 0, 0, 0x242a31),
    cyl(0.018, 0.032, 2.05, 5, -0.74, 1.68, -1.52, -0.11, 0, 0, 0x2f363e),

    // Twin 4-tube smoke grenade discharger banks on angled turret front cheeks
    box(0.22, 0.18, 0.36, -1.06, 0.34, 0.66, -0.32, -0.35, 0, 0x252b33),
    cyl(0.04, 0.04, 0.26, 6, -1.12, 0.42, 0.78, 1.12, -0.35, 0, 0x161a20),
    cyl(0.04, 0.04, 0.26, 6, -1.00, 0.44, 0.84, 1.12, -0.35, 0, 0x161a20),
    box(0.22, 0.18, 0.36, 1.06, 0.34, 0.66, -0.32, 0.35, 0, 0x252b33),
    cyl(0.04, 0.04, 0.26, 6, 1.12, 0.42, 0.78, 1.12, 0.35, 0, 0x161a20),
    cyl(0.04, 0.04, 0.26, 6, 1.00, 0.44, 0.84, 1.12, 0.35, 0, 0x161a20)
  ];

  // Twin parallel heavy 120mm cannon barrels with bore evacuators & slotted multi-baffle muzzle brakes
  const barrelParts = [
    // Bolted armored gun mantlet collar + coaxial MG port
    box(1.14, 0.44, 0.56, 0, 0.0, 1.12, 0, 0, 0, 0x3b434d),
    box(0.92, 0.30, 0.34, 0, 0.0, 1.44, 0, 0, 0, 0x293038),
    cyl(0.032, 0.032, 0.42, 6, 0, 0.04, 1.56, Math.PI / 2, 0, 0, 0x14181e)
  ];
  for (const bx of [-0.28, 0.28]) {
    barrelParts.push(cyl(0.10, 0.14, 2.75, 10, bx, 0.0, 2.38, Math.PI / 2, 0, 0, 0x3e4752));
    barrelParts.push(cyl(0.17, 0.17, 0.56, 10, bx, 0.0, 2.22, Math.PI / 2, 0, 0, 0x4d5764));
    barrelParts.push(cyl(0.185, 0.185, 0.07, 10, bx, 0.0, 1.94, Math.PI / 2, 0, 0, 0x252b33));
    barrelParts.push(cyl(0.185, 0.185, 0.07, 10, bx, 0.0, 2.50, Math.PI / 2, 0, 0, 0x252b33));
    barrelParts.push(box(0.28, 0.07, 0.48, bx, 0.10, 3.74, 0, 0, 0, 0x222830));
    barrelParts.push(box(0.28, 0.07, 0.48, bx, -0.10, 3.74, 0, 0, 0, 0x222830));
    barrelParts.push(box(0.28, 0.24, 0.08, bx, 0.0, 3.56, 0, 0, 0, 0x2b323b));
    barrelParts.push(box(0.28, 0.24, 0.08, bx, 0.0, 3.76, 0, 0, 0, 0x2b323b));
    barrelParts.push(box(0.28, 0.24, 0.08, bx, 0.0, 3.96, 0, 0, 0, 0x1a1f26));
    barrelParts.push(cyl(0.085, 0.085, 0.50, 8, bx, 0.0, 3.74, Math.PI / 2, 0, 0, 0x0f1217));
  }

  // Recessed slim faction tactical IFF light strips (NO oversized flat salmon + decals!)
  const trimParts = [
    box(0.022, 0.036, 0.74, -1.738, 0.36, 0.15, 0, 0, 0, 0xffffff),
    box(0.022, 0.036, 0.74, 1.738, 0.36, 0.15, 0, 0, 0, 0xffffff),
    box(0.68, 0.032, 0.04, 0, 0.49, 1.48, 0, 0, 0, 0xffffff),
    box(0.64, 0.032, 0.04, 0, 0.45, -2.01, 0, 0, 0, 0xffffff)
  ];

  // Dual warm headlights recessed inside front mudguard housings + rear red tail markers
  const lampParts = [
    box(0.13, 0.085, 0.04, -1.34, 0.28, 2.47, 0, 0, 0, 0xffe2a8),
    box(0.13, 0.085, 0.04, -1.14, 0.28, 2.47, 0, 0, 0, 0xffe2a8),
    box(0.13, 0.085, 0.04, 1.14, 0.28, 2.47, 0, 0, 0, 0xffe2a8),
    box(0.13, 0.085, 0.04, 1.34, 0.28, 2.47, 0, 0, 0, 0xffe2a8),
    box(0.24, 0.08, 0.05, -1.14, 0.34, -2.26, 0, 0, 0, 0xff3b30),
    box(0.24, 0.08, 0.05, 1.14, 0.34, -2.26, 0, 0, 0, 0xff3b30)
  ];

  return {
    hull: mergeColoredParts(hullParts),
    turret: mergeColoredParts(turretParts),
    barrel: mergeColoredParts(barrelParts),
    trim: mergeColoredParts(trimParts),
    lamps: mergeColoredParts(lampParts)
  };
}

// 2. ROCKET VEHICLE (6x6 Armored MLRS Launcher with Detailed Cab, Windshield Louvers & 6-Tube Tilted Pod)
function buildRocketVehicleGeometries() {
  const hullParts = [
    // Beveled armored 6x6 truck chassis & forward cab profile
    extrudeSideProfile([
      [-1.98, -0.10],
      [1.82, -0.10],
      [2.16, 0.22],
      [2.06, 0.62],
      [1.76, 1.24],
      [0.44, 1.24],
      [0.42, 0.56],
      [-1.98, 0.56]
    ], 1.96, { bevel: 0.06, color: 0xa4aeb8 }),

    // Front reinforced bull-bar bumper + headlights
    box(2.12, 0.26, 0.22, 0, 0.14, 2.22, 0, 0, 0, 0x363e47),
    box(0.28, 0.12, 0.08, -0.76, 0.34, 2.18, 0, 0, 0, 0xfff3d0),
    box(0.28, 0.12, 0.08, 0.76, 0.34, 2.18, 0, 0, 0, 0xfff3d0),

    // Recessed reflective armored windshield + horizontal steel blast louvers
    box(1.66, 0.44, 0.14, 0, 0.94, 1.91, -0.36, 0, 0, 0x1e4860),
    box(1.74, 0.055, 0.12, 0, 1.07, 1.92, -0.36, 0, 0, 0x454e58),
    box(1.74, 0.055, 0.12, 0, 0.94, 1.97, -0.36, 0, 0, 0x454e58),
    box(1.74, 0.055, 0.12, 0, 0.81, 2.02, -0.36, 0, 0, 0x454e58),
    box(0.08, 0.46, 0.14, 0, 0.94, 1.96, -0.36, 0, 0, 0x454e58),

    // Cab roof hatch, comms mast & exhaust stack
    cyl(0.26, 0.30, 0.12, 8, -0.38, 1.32, 1.04, 0, 0, 0, 0x5c6670),
    cyl(0.02, 0.03, 1.45, 5, 0.78, 1.94, 0.64, -0.08, 0, 0, 0x424a52),
    cyl(0.09, 0.11, 0.95, 8, -0.92, 1.04, 0.36, 0, 0, 0, 0x333a42),

    // Armored rear hydraulic turntable pedestal + outrigger stabilizer jacks
    cyl(0.76, 0.92, 0.34, 10, 0, 0.66, -0.78, 0, 0, 0, 0x48505a),
    box(0.26, 0.46, 0.26, -1.04, 0.06, -1.86, 0, 0, 0, 0x3b434c),
    box(0.26, 0.46, 0.26, 1.04, 0.06, -1.86, 0, 0, 0, 0x3b434c)
  ];

  // 6 heavy off-road armored wheels + mudguard wheel arches
  for (const side of [-1, 1]) {
    hullParts.push(box(0.22, 0.12, 3.85, side * 1.14, 0.44, -0.02, 0, 0, 0, 0x76808a));
    for (const wz of [-1.36, -0.02, 1.34]) {
      hullParts.push(cyl(0.48, 0.48, 0.44, 12, side * 1.14, -0.08, wz, 0, 0, Math.PI / 2, 0x1c2025));
      hullParts.push(cyl(0.24, 0.24, 0.48, 8, side * 1.14, -0.08, wz, 0, 0, Math.PI / 2, 0x6f7984));
      hullParts.push(cyl(0.11, 0.11, 0.51, 6, side * 1.14, -0.08, wz, 0, 0, Math.PI / 2, 0x3b434d));
    }
  }

  // Beveled 6-tube (2x3) armored MLRS launcher pod with elevation pistons & warhead tips
  const podParts = [
    extrudeSideProfile([
      [-1.24, -0.26],
      [1.14, -0.26],
      [1.24, 0.72],
      [-1.18, 0.76]
    ], 1.64, { bevel: 0.055, color: 0x5c6670 }),
    // Armored top lid & side blast ribs
    box(1.74, 0.12, 2.46, 0, 0.80, -0.04, 0, 0, 0, 0x3e4752),
    cyl(0.08, 0.08, 0.88, 8, -0.78, -0.32, 0.35, 0.65, 0, 0, 0x7a8590),
    cyl(0.08, 0.08, 0.88, 8, 0.78, -0.32, 0.35, 0.65, 0, 0, 0x7a8590)
  ];
  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 1; col++) {
      const rx = col * 0.46;
      const ry = 0.06 + row * 0.42;
      podParts.push(cyl(0.17, 0.17, 2.52, 10, rx, ry, -0.02, Math.PI / 2, 0, 0, 0x262c34));
      podParts.push(cyl(0.19, 0.19, 0.12, 10, rx, ry, 1.22, Math.PI / 2, 0, 0, 0x454e58));
      // Fiery warhead nosecone peeking out front
      podParts.push(cyl(0.035, 0.135, 0.28, 8, rx, ry, 1.32, Math.PI / 2, 0, 0, 0xe85d22));
    }
  }

  const trimParts = [
    box(0.05, 0.09, 1.18, -1.03, 0.84, 1.18, 0, 0, 0, 0xffffff),
    box(0.05, 0.09, 1.18, 1.03, 0.84, 1.18, 0, 0, 0, 0xffffff),
    box(1.60, 0.07, 0.08, 0, 0.58, 2.16, 0, 0, 0, 0xffffff)
  ];

  return {
    hull: mergeColoredParts(hullParts),
    pod: mergeColoredParts(podParts),
    trim: mergeColoredParts(trimParts)
  };
}

// 3. RECON IFV (4x4 Armored Fast Scout with Sloped Wedge Nose & Roof RWS Turret)
function buildReconGeometries() {
  const hullParts = [
    // Beveled angular MRAP/IFV armored wedge chassis
    extrudeSideProfile([
      [-1.56, -0.14],
      [1.36, -0.14],
      [1.76, 0.18],
      [1.22, 0.48],
      [0.64, 0.86],
      [-1.12, 0.86],
      [-1.58, 0.44]
    ], 1.64, { bevel: 0.06, color: 0xa6b0ba }),

    // Recessed reflective armored windshield + side vision slits
    box(1.36, 0.34, 0.16, 0, 0.68, 0.94, -0.56, 0, 0, 0x1d4b64),
    box(1.72, 0.16, 0.58, 0, 0.66, 0.08, 0, 0, 0, 0x1d4b64),
    // Front bull-bar bumper + bright headlights
    box(1.68, 0.22, 0.18, 0, 0.12, 1.80, 0, 0, 0, 0x343c46),
    box(0.24, 0.10, 0.08, -0.58, 0.28, 1.74, 0, 0, 0, 0xfff5d6),
    box(0.24, 0.10, 0.08, 0.58, 0.28, 1.74, 0, 0, 0, 0xfff5d6),

    // Roof Remote Weapon Station (RWS) turret + thermal optic + 25mm autocannon
    cyl(0.32, 0.38, 0.20, 8, 0, 0.96, -0.10, 0, 0, 0, 0x4b5560),
    box(0.46, 0.26, 0.54, 0, 1.14, -0.06, 0, 0, 0, 0x67727e),
    box(0.20, 0.20, 0.24, -0.32, 1.16, 0.02, 0, 0, 0, 0x204d66),
    box(0.18, 0.20, 0.28, 0.32, 1.12, -0.10, 0, 0, 0, 0x3b424c),
    cyl(0.048, 0.064, 1.48, 8, 0, 1.14, 0.86, Math.PI / 2, 0, 0, 0x222830),
    cyl(0.072, 0.072, 0.16, 8, 0, 1.14, 1.58, Math.PI / 2, 0, 0, 0x3a424b),

    // Rear folding scout radar array + dual whip antennas
    box(0.76, 0.16, 0.22, 0, 1.24, -0.88, 0.32, 0, 0, 0x76828e),
    cyl(0.02, 0.03, 1.35, 5, -0.58, 1.45, -1.24, -0.1, 0, 0, 0x454e58),
    cyl(0.02, 0.03, 1.15, 5, 0.58, 1.35, -1.24, -0.1, 0, 0, 0x454e58)
  ];

  // 4 heavy tactical off-road armored wheels + fenders
  for (const side of [-1, 1]) {
    hullParts.push(box(0.24, 0.10, 2.86, side * 0.94, 0.34, 0.0, 0, 0, 0, 0x76808a));
    for (const wz of [-1.04, 1.04]) {
      hullParts.push(cyl(0.44, 0.44, 0.38, 12, side * 0.98, -0.10, wz, 0, 0, Math.PI / 2, 0x1b1f25));
      hullParts.push(cyl(0.22, 0.22, 0.42, 8, side * 0.98, -0.10, wz, 0, 0, Math.PI / 2, 0x76808a));
    }
  }

  const trimParts = [
    box(0.05, 0.08, 1.48, -0.86, 0.38, -0.05, 0, 0, 0, 0xffffff),
    box(0.05, 0.08, 1.48, 0.86, 0.38, -0.05, 0, 0, 0, 0xffffff)
  ];
  return {
    hull: mergeColoredParts(hullParts),
    trim: mergeColoredParts(trimParts)
  };
}

// 4. ATTACK HELICOPTER (Apache / Comanche Stealth Gunship, +Z forward)
function buildHelicopterGeometries() {
  const hullParts = [
    // Sleek aggressive beveled stealth fuselage profile
    extrudeSideProfile([
      [-1.32, -0.34],
      [1.76, -0.44],
      [2.68, -0.20],
      [2.28, 0.04],
      [1.48, 0.40],
      [0.64, 0.62],
      [-0.92, 0.56],
      [-1.44, 0.22]
    ], 1.08, { bevel: 0.07, bevelSegs: 2, color: 0x8a95a0 }),

    // Stepped reflective tandem stealth cockpit canopy (gunner + pilot stations)
    extrudeSideProfile([
      [0.52, 0.12],
      [2.26, -0.02],
      [1.62, 0.38],
      [0.72, 0.64],
      [0.42, 0.58]
    ], 0.84, { bevel: 0.04, y: 0.04, color: 0x1c526e }),
    // Armored cockpit frame mullions
    box(0.88, 0.08, 0.12, 0, 0.38, 1.48, 0.36, 0, 0, 0x3b434d),
    box(0.08, 0.36, 1.65, 0, 0.38, 1.32, 0.22, 0, 0, 0x3b434d),

    // Nose TADS/PNVS FLIR targeting pod + under-chin 30mm M230 chain gun
    cyl(0.20, 0.22, 0.36, 8, 0, -0.22, 2.74, Math.PI / 2, 0, 0, 0x262d36),
    cyl(0.09, 0.09, 0.12, 8, 0.09, -0.20, 2.92, Math.PI / 2, 0, 0, 0x163f54),
    cyl(0.22, 0.24, 0.26, 8, 0, -0.52, 2.02, 0, 0, 0, 0x2c333c),
    cyl(0.048, 0.06, 1.38, 6, 0, -0.60, 2.54, Math.PI / 2, 0, 0, 0x1d2228),

    // Twin side turbine engine nacelles with armored forward intakes & IR-suppressor exhaust shrouds
    extrudeSideProfile([
      [-1.12, 0.02],
      [0.72, 0.04],
      [0.86, 0.44],
      [-0.98, 0.48]
    ], 0.52, { bevel: 0.05, x: -0.78, y: 0.08, color: 0x5c6672 }),
    extrudeSideProfile([
      [-1.12, 0.02],
      [0.72, 0.04],
      [0.86, 0.44],
      [-0.98, 0.48]
    ], 0.52, { bevel: 0.05, x: 0.78, y: 0.08, color: 0x5c6672 }),
    cyl(0.18, 0.16, 0.36, 8, -0.78, 0.34, 0.82, Math.PI / 2, 0, 0, 0x1e242c),
    cyl(0.18, 0.16, 0.36, 8, 0.78, 0.34, 0.82, Math.PI / 2, 0, 0, 0x1e242c),
    box(0.46, 0.24, 0.42, -0.82, 0.32, -1.16, 0, -0.22, 0, 0x2a313a),
    box(0.46, 0.24, 0.42, 0.82, 0.32, -1.16, 0, 0.22, 0, 0x2a313a),

    // Angled anhedral stub weapon wings
    box(1.75, 0.13, 0.92, -1.24, -0.10, 0.28, 0, 0.12, 0.12, 0x74808c),
    box(1.75, 0.13, 0.92, 1.24, -0.10, 0.28, 0, -0.12, -0.12, 0x74808c),

    // Inboard 19-tube Hydra rocket pods + dark perforated front face
    cyl(0.25, 0.25, 1.26, 10, -1.32, -0.36, 0.34, Math.PI / 2, 0, 0, 0x3d4550),
    cyl(0.21, 0.21, 0.08, 10, -1.32, -0.36, 0.98, Math.PI / 2, 0, 0, 0x1a1e24),
    cyl(0.25, 0.25, 1.26, 10, 1.32, -0.36, 0.34, Math.PI / 2, 0, 0, 0x3d4550),
    cyl(0.21, 0.21, 0.08, 10, 1.32, -0.36, 0.98, Math.PI / 2, 0, 0, 0x1a1e24),

    // Outboard quad Hellfire anti-tank missile racks (2 per side)
    box(0.22, 0.26, 0.68, -1.86, -0.32, 0.30, 0, 0, 0, 0x323942),
    box(0.22, 0.26, 0.68, 1.86, -0.32, 0.30, 0, 0, 0, 0x323942),
    cyl(0.062, 0.062, 1.44, 6, -1.96, -0.30, 0.42, Math.PI / 2, 0, 0, 0x262c34),
    cyl(0.062, 0.062, 1.44, 6, -1.78, -0.44, 0.42, Math.PI / 2, 0, 0, 0x262c34),
    cyl(0.04, 0.062, 0.16, 6, -1.96, -0.30, 1.18, Math.PI / 2, 0, 0, 0xe05e24),
    cyl(0.04, 0.062, 0.16, 6, -1.78, -0.44, 1.18, Math.PI / 2, 0, 0, 0xe05e24),
    cyl(0.062, 0.062, 1.44, 6, 1.96, -0.30, 0.42, Math.PI / 2, 0, 0, 0x262c34),
    cyl(0.062, 0.062, 1.44, 6, 1.78, -0.44, 0.42, Math.PI / 2, 0, 0, 0x262c34),
    cyl(0.04, 0.062, 0.16, 6, 1.96, -0.30, 1.18, Math.PI / 2, 0, 0, 0xe05e24),
    cyl(0.04, 0.062, 0.16, 6, 1.78, -0.44, 1.18, Math.PI / 2, 0, 0, 0xe05e24),

    // Tapered stealth tail boom + swept vertical fin + horizontal stabilator
    extrudeSideProfile([
      [-4.12, 0.04],
      [-1.12, -0.22],
      [-1.12, 0.42],
      [-4.04, 0.34]
    ], 0.42, { bevel: 0.04, color: 0x828d98 }),
    extrudeSideProfile([
      [-4.24, 0.14],
      [-3.52, 0.14],
      [-3.94, 1.42],
      [-4.46, 1.38]
    ], 0.16, { bevel: 0.025, color: 0x98a4b0 }),
    box(1.66, 0.10, 0.44, 0, 0.24, -3.72, 0, 0, 0, 0x737e8a),

    // Rotor mast + Longbow millimeter-wave radar dome
    cyl(0.16, 0.24, 0.56, 8, 0, 0.78, 0.06, 0, 0, 0, 0x303740),
    cyl(0.48, 0.44, 0.24, 12, 0, 1.24, 0.06, 0, 0, 0, 0x56606b),

    // Armored landing skids + angled struts
    cyl(0.055, 0.055, 2.55, 6, -0.78, -0.82, 0.35, Math.PI / 2, 0, 0, 0x252b32),
    cyl(0.055, 0.055, 2.55, 6, 0.78, -0.82, 0.35, Math.PI / 2, 0, 0, 0x252b32),
    box(0.08, 0.52, 0.10, -0.62, -0.60, 0.96, 0, 0, -0.45, 0x353c45),
    box(0.08, 0.52, 0.10, 0.62, -0.60, 0.96, 0, 0, 0.45, 0x353c45),
    box(0.08, 0.52, 0.10, -0.62, -0.60, -0.32, 0, 0, -0.45, 0x353c45),
    box(0.08, 0.52, 0.10, 0.62, -0.60, -0.32, 0, 0, 0.45, 0x353c45)
  ];

  // 4-blade swept main rotor + swashplate hub
  const rotorParts = [
    box(6.55, 0.045, 0.22, 0, 0, 0, 0, 0, 0, 0x1b2128),
    box(0.22, 0.045, 6.55, 0, 0, 0, 0, 0, 0, 0x1b2128),
    cyl(0.32, 0.36, 0.18, 10, 0, 0.02, 0, 0, 0, 0, 0x454e58)
  ];

  // 4-blade tail rotor
  const tailRotorParts = [
    box(0.055, 1.38, 0.11, 0, 0, 0, 0, 0, 0, 0x1b2128),
    box(0.055, 0.11, 1.38, 0, 0, 0, 0, 0, 0, 0x1b2128),
    cyl(0.11, 0.11, 0.16, 8, 0, 0, 0, 0, 0, Math.PI / 2, 0x525c66)
  ];

  const trimParts = [
    box(0.10, 0.10, 0.64, -2.15, -0.18, 0.28, 0, 0, 0, 0xffffff),
    box(0.10, 0.10, 0.64, 2.15, -0.18, 0.28, 0, 0, 0, 0xffffff),
    box(0.20, 0.16, 0.56, 0, 1.12, -4.12, 0, 0, 0, 0xffffff)
  ];

  return {
    hull: mergeColoredParts(hullParts),
    rotor: mergeColoredParts(rotorParts),
    tailRotor: mergeColoredParts(tailRotorParts),
    trim: mergeColoredParts(trimParts)
  };
}

// 5. ORE HARVESTER (6x6 Heavy Industrial War-Miner with Ore-Shredder Scoop & Glowing Crystal Cargo Bed)
function buildHarvesterGeometries() {
  const hullParts = [
    // Heavy beveled 6x6 armored chassis & forward industrial cab
    extrudeSideProfile([
      [-2.04, -0.10],
      [1.82, -0.10],
      [2.04, 0.24],
      [1.82, 1.34],
      [0.48, 1.38],
      [0.42, 0.62],
      [-2.04, 0.62]
    ], 2.24, { bevel: 0.065, color: 0x9aa4ae }),

    // Slanted armored blast windshield + horizontal grille visor
    box(1.80, 0.42, 0.18, 0, 1.04, 1.88, -0.22, 0, 0, 0x204a62),
    box(1.88, 0.08, 0.26, 0, 1.28, 1.88, 0, 0, 0, 0x4a535d),
    // Twin vertical industrial exhaust stacks behind cab
    cyl(0.10, 0.12, 1.25, 8, -1.04, 1.38, 0.42, 0, 0, 0, 0x353c45),
    cyl(0.10, 0.12, 1.25, 8, 1.04, 1.38, 0.42, 0, 0, 0, 0x353c45),

    // Articulated front ore-shredder scoop + hydraulic lift arms + toothed rotary mining drum
    box(2.58, 0.42, 0.78, 0, -0.02, 2.26, 0.34, 0, 0, 0x454d56),
    box(0.22, 0.34, 0.92, -1.24, 0.14, 2.16, 0.18, 0, 0, 0x626c76),
    box(0.22, 0.34, 0.92, 1.24, 0.14, 2.16, 0.18, 0, 0, 0x626c76),
    cyl(0.32, 0.32, 2.48, 12, 0, 0.08, 2.52, 0, 0, Math.PI / 2, 0xc79222),
    // Cutting teeth rings on shredder drum
    cyl(0.39, 0.39, 0.12, 8, -0.82, 0.08, 2.52, 0, 0, Math.PI / 2, 0x3c444d),
    cyl(0.39, 0.39, 0.12, 8, 0.0, 0.08, 2.52, 0, 0, Math.PI / 2, 0x3c444d),
    cyl(0.39, 0.39, 0.12, 8, 0.82, 0.08, 2.52, 0, 0, Math.PI / 2, 0x3c444d),

    // Armored rear dump hopper with side retaining ribs
    extrudeSideProfile([
      [-2.06, 0.56],
      [0.34, 0.56],
      [0.38, 1.56],
      [-1.92, 1.48]
    ], 2.42, { bevel: 0.055, color: 0x5c6670 }),
    box(2.54, 0.12, 0.18, 0, 1.12, -0.18, 0, 0, 0, 0x3c444e),
    box(2.54, 0.12, 0.18, 0, 1.12, -0.92, 0, 0, 0, 0x3c444e),
    box(2.54, 0.12, 0.18, 0, 1.12, -1.62, 0, 0, 0, 0x3c444e),

    // Faceted glowing amber-gold ore crystals heaped in the cargo bed
    box(1.94, 0.36, 1.82, 0, 1.50, -0.82, 0.05, 0.08, 0, 0xe8a818),
    cyl(0.04, 0.28, 0.72, 6, -0.45, 1.78, -0.58, 0.18, 0.2, 0.22, 0xffcc2e),
    cyl(0.04, 0.32, 0.84, 6, 0.28, 1.84, -0.88, -0.14, 0.4, -0.18, 0xffd740),
    cyl(0.04, 0.24, 0.64, 6, -0.12, 1.74, -1.24, -0.22, 0.1, 0.12, 0xf5b31a),
    cyl(0.04, 0.22, 0.58, 6, 0.58, 1.72, -0.42, 0.2, -0.3, -0.24, 0xffc424)
  ];

  // 6 massive mining dump-truck wheels + mudguards
  for (const side of [-1, 1]) {
    hullParts.push(box(0.28, 0.12, 3.92, side * 1.36, 0.48, -0.04, 0, 0, 0, 0x707a84));
    for (const wz of [-1.42, -0.02, 1.38]) {
      hullParts.push(cyl(0.54, 0.54, 0.48, 12, side * 1.34, -0.06, wz, 0, 0, Math.PI / 2, 0x1d2127));
      hullParts.push(cyl(0.26, 0.26, 0.52, 8, side * 1.34, -0.06, wz, 0, 0, Math.PI / 2, 0x828c96));
    }
  }

  const trimParts = [
    box(0.06, 0.12, 1.88, -1.29, 1.04, -0.82, 0, 0, 0, 0xffffff),
    box(0.06, 0.12, 1.88, 1.29, 1.04, -0.82, 0, 0, 0, 0xffffff),
    box(1.70, 0.08, 0.08, 0, 0.72, 2.02, 0, 0, 0, 0xffffff)
  ];
  return {
    hull: mergeColoredParts(hullParts),
    trim: mergeColoredParts(trimParts)
  };
}

// 6. ARMORED INFANTRY SQUAD ("Tesla osztag" — 4 Future Soldiers in Tactical Armor + Distinct Visors & Rifle Barrels)
function buildInfantrySquadGeometries() {
  const hullParts = [];
  const trimParts = [];
  const offsets = [
    [-0.58, 0.54, 0.0],
    [0.62, 0.42, 0.08],
    [-0.48, -0.56, -0.06],
    [0.56, -0.48, 0.04]
  ];

  offsets.forEach(([ox, oz, rot]) => {
    const yawCos = Math.cos(rot);
    const yawSin = Math.sin(rot);
    const px = (lx, lz) => ox + lx * yawCos + lz * yawSin;
    const pz = (lx, lz) => oz - lx * yawSin + lz * yawCos;

    // Armored boots & knee-guard greaves
    hullParts.push(box(0.14, 0.54, 0.18, px(-0.11, -0.02), -0.14, pz(-0.11, -0.02), 0, rot, 0, 0x262d36));
    hullParts.push(box(0.14, 0.54, 0.18, px(0.11, 0.04), -0.14, pz(0.11, 0.04), 0, rot, 0, 0x262d36));
    hullParts.push(box(0.15, 0.12, 0.10, px(-0.11, 0.08), -0.04, pz(-0.11, 0.08), 0, rot, 0, 0x3b4552));
    hullParts.push(box(0.15, 0.12, 0.10, px(0.11, 0.14), -0.04, pz(0.11, 0.14), 0, rot, 0, 0x3b4552));

    // Heavy tactical Kevlar/titanium chestplate + shoulder pauldrons + rear power/comms pack
    hullParts.push(box(0.42, 0.52, 0.28, ox, 0.38, oz, 0, rot, 0, 0x4b5764));
    hullParts.push(box(0.30, 0.28, 0.06, px(0, 0.14), 0.42, pz(0, 0.14), 0, rot, 0, 0x323b45));
    hullParts.push(box(0.32, 0.38, 0.14, px(0, -0.18), 0.42, pz(0, -0.18), 0, rot, 0, 0x2f3741));
    hullParts.push(cyl(0.012, 0.018, 0.44, 5, px(-0.11, -0.20), 0.80, pz(-0.11, -0.20), 0, rot, 0, 0x454f5a));
    hullParts.push(box(0.15, 0.16, 0.24, px(-0.25, 0), 0.56, pz(-0.25, 0), 0, rot, 0.18, 0x5c6876));
    hullParts.push(box(0.15, 0.16, 0.24, px(0.25, 0), 0.56, pz(0.25, 0), 0, rot, -0.18, 0x5c6876));

    // Contoured armored helmet + brow shield + distinct glowing cyan visor
    hullParts.push(box(0.25, 0.24, 0.27, ox, 0.78, oz, 0, rot, 0, 0x525e6c));
    hullParts.push(box(0.27, 0.065, 0.14, px(0, 0.10), 0.86, pz(0, 0.10), 0, rot, 0, 0x202730));
    hullParts.push(box(0.28, 0.09, 0.10, px(0, 0.02), 0.78, pz(0, 0.02), 0, rot, 0, 0x2a333e));
    trimParts.push(box(0.20, 0.065, 0.055, px(0, 0.14), 0.79, pz(0, 0.14), 0, rot, 0, 0xffffff));

    // Articulated arms & shoulder-braced tactical assault rifle with prominent steel barrel + brake
    hullParts.push(box(0.09, 0.12, 0.26, px(-0.16, 0.24), 0.42, pz(-0.16, 0.24), 0.18, rot + 0.35, 0, 0x3b444f));
    hullParts.push(box(0.09, 0.12, 0.26, px(0.20, 0.16), 0.42, pz(0.20, 0.16), 0.10, rot - 0.15, 0, 0x3b444f));
    hullParts.push(box(0.085, 0.14, 0.60, px(0.13, 0.34), 0.44, pz(0.13, 0.34), 0.04, rot, 0, 0x1a2028));
    hullParts.push(box(0.05, 0.08, 0.16, px(0.13, 0.30), 0.54, pz(0.13, 0.30), 0, rot, 0, 0x38414b));
    hullParts.push(cyl(0.022, 0.026, 0.44, 8, px(0.13, 0.76), 0.45, pz(0.13, 0.76), Math.PI / 2, rot, 0, 0x5c6774));
    hullParts.push(cyl(0.030, 0.028, 0.09, 8, px(0.13, 1.00), 0.45, pz(0.13, 1.00), Math.PI / 2, rot, 0, 0x262d36));
  });

  return {
    hull: mergeColoredParts(hullParts),
    trim: mergeColoredParts(trimParts)
  };
}

// Helper: Build Razor-Sharp 3D Jagged Electric Lightning Filament Geometry (ZERO white blowout!)
function buildJaggedArcGeometry(pts, radius = 0.08, sides = 5, forkPts = null, forkRadius = 0.045) {
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);
  const segDir = new THREE.Vector3();
  const q = new THREE.Quaternion();

  const appendChain = (chain, rBase) => {
    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i];
      const b = chain[i + 1];
      segDir.subVectors(b, a);
      const len = segDir.length();
      if (len < 0.01) continue;
      segDir.divideScalar(len);
      q.setFromUnitVectors(up, segDir);
      const taper = 0.72 + 0.35 * Math.sin(((i + 0.5) / (chain.length - 1)) * Math.PI);
      const r = rBase * taper;
      const g = new THREE.CylinderGeometry(r * 0.92, r, len * 1.04, sides, 1, true);
      g.applyQuaternion(q);
      g.translate((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
      parts.push({ geo: g, color: 0xffffff });
    }
  };

  appendChain(pts, radius);
  if (forkPts && forkPts.length >= 2) {
    appendChain(forkPts, forkRadius);
  }
  return mergeColoredParts(parts);
}

function generateJaggedPolyline(start, end, segments = 12, jitterAmp = 0.9, seed = 1.0) {
  const pts = [];
  const dir = new THREE.Vector3().subVectors(end, start).normalize();
  const ref = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const ortho = new THREE.Vector3().crossVectors(right, dir).normalize();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    if (i > 0 && i < segments) {
      const env = Math.sin(t * Math.PI);
      const h1 = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
      const h2 = Math.sin(i * 39.346 + seed * 19.137) * 29431.817;
      const rx = ((h1 - Math.floor(h1)) * 2 - 1) * jitterAmp * env;
      const ry = ((h2 - Math.floor(h2)) * 2 - 1) * jitterAmp * env;
      p.addScaledVector(right, rx).addScaledVector(ortho, ry);
    }
    pts.push(p);
  }
  return pts;
}

// GPU Camera-Facing Soft Fireball / Explosion / Plasma Billboard ShaderMaterial
function createFireballBillboardMaterial(fireballTex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: fireballTex }
    },
    vertexShader: `
      attribute float aAlpha;
      attribute float aRot;
      attribute float aAge;

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vAge;

      void main() {
        vUv = uv;
        vAlpha = aAlpha;
        vAge = aAge;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0);
        #endif

        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

        #ifdef USE_INSTANCING
          vec3 instCenter = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float scaleX = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
          float scaleY = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));
        #else
          vec3 instCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float scaleX = 1.0;
          float scaleY = 1.0;
        #endif

        float c = cos(aRot);
        float s = sin(aRot);
        vec2 rotPos = vec2(
          position.x * c - position.y * s,
          position.x * s + position.y * c
        );

        vec3 worldPos = instCenter + camRight * (rotPos.x * scaleX) + camUp * (rotPos.y * scaleY);
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vAge;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float r = length(vUv - vec2(0.5));
        float softEdge = smoothstep(0.50, 0.22, r);
        float alpha = tex.a * softEdge * vAlpha;
        if (alpha < 0.008) discard;

        float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        // Detect cool electric/cyan/green VFX vs warm fiery explosions
        float isCool = smoothstep(0.04, 0.18, max(vColor.g, vColor.b) - vColor.r);

        vec3 warmFlame = tex.rgb * mix(vec3(1.0), vColor * 1.35, 0.42);
        vec3 coolPlasma = vColor * (0.42 + lum * 1.22);
        vec3 baseCol = mix(warmFlame, coolPlasma, isCool);

        // Fresh blasts burn yellow-white (or blue-white); aging fire cools into vivid orange/red embers
        float heat = (1.0 - smoothstep(0.0, 0.72, vAge)) * smoothstep(0.26, 0.90, lum);
        vec3 warmCore = vec3(1.92, 1.68, 1.20);
        vec3 coolCore = vec3(1.38, 1.88, 2.25);
        vec3 coreCol = mix(warmCore, coolCore, isCool);

        vec3 emberTint = mix(vec3(1.0), vec3(1.06, 0.38, 0.12), smoothstep(0.32, 0.95, vAge) * (1.0 - isCool));
        vec3 col = mix(baseCol * emberTint, coreCol, heat * 0.78);
        col *= (1.16 - vAge * 0.34);

        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// GPU Camera-Facing Turbulent Fire-Lit Charcoal Smoke Billboard ShaderMaterial
function createSmokeBillboardMaterial(smokeTex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: smokeTex }
    },
    vertexShader: `
      attribute float aAlpha;
      attribute float aRot;
      attribute float aHeat;

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vHeat;

      void main() {
        vUv = uv;
        vAlpha = aAlpha;
        vHeat = aHeat;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.025, 0.030, 0.038);
        #endif

        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

        #ifdef USE_INSTANCING
          vec3 instCenter = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float scaleX = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
          float scaleY = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));
        #else
          vec3 instCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float scaleX = 1.0;
          float scaleY = 1.0;
        #endif

        float c = cos(aRot);
        float s = sin(aRot);
        vec2 rotPos = vec2(
          position.x * c - position.y * s,
          position.x * s + position.y * c
        );

        vec3 worldPos = instCenter + camRight * (rotPos.x * scaleX) + camUp * (rotPos.y * scaleY);
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vHeat;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float r = length(vUv - vec2(0.5));
        float softEdge = smoothstep(0.50, 0.25, r);
        float alpha = tex.a * softEdge * vAlpha;
        if (alpha < 0.008) discard;

        // Preserve turbulent FBM internal billow contrast across both dark-charcoal & mid-grey smoke textures
        float texLum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        float srgbLum = pow(max(texLum, 0.0001), 0.4545);
        float turb = smoothstep(0.06, 0.58, srgbLum);
        float topShade = 0.62 + 0.48 * clamp(vUv.y, 0.0, 1.0);
        vec3 sootCol = vColor * (0.64 + 0.78 * turb) * topShade;

        // Warm fiery orange (#ff6a18) illumination concentrated at the base near flames
        float baseMask = pow(clamp(1.06 - vUv.y, 0.0, 1.0), 1.55) * smoothstep(0.52, 0.05, r);
        float coreBounce = baseMask * (0.50 + 0.50 * (1.0 - turb * 0.45)) * vHeat;
        sootCol += vec3(1.42, 0.36, 0.030) * coreBounce;

        gl_FragColor = vec4(sootCol, alpha);
      }
    `
  });
}

export class EntityRenderer {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.concreteTex = createConcreteHazardTextures();
    this.concreteMat = new THREE.MeshStandardMaterial({
      map: this.concreteTex.map,
      normalMap: this.concreteTex.normalMap,
      roughnessMap: this.concreteTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.25
    });

    this.bunkerPbr = createCorrugatedBunkerPBRTextures(2);
    this.bunkerMat = new THREE.MeshStandardMaterial({
      map: this.bunkerPbr.map,
      normalMap: this.bunkerPbr.normalMap,
      normalScale: new THREE.Vector2(2.3, 2.3),
      roughnessMap: this.bunkerPbr.roughnessMap,
      color: 0xc4cfdc,
      roughness: 0.44,
      metalness: 0.54
    });

    this.sandbagMat = new THREE.MeshStandardMaterial({
      color: 0x625c4d,
      normalMap: this.concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.94,
      metalness: 0.04
    });

    this.bunkerRibMat = new THREE.MeshStandardMaterial({
      color: 0x2b3440,
      roughness: 0.44,
      metalness: 0.78
    });

    this.contactShadowTex = createContactShadowTexture();
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    this.headlightGroundTex = createHeadlightGroundTexture();
    this.rotorBlurTex = createRotorBlurTexture();
    this.fireballTex = createFireballTexture();
    this.turbulentSmokeTex = createTurbulentSmokeTexture();
    this.softSmokeTex = this.turbulentSmokeTex;

    this.factionMaterials = {};
    this.playerSkinPattern = 'steel';
    this._initFactionMaterials();
    this._initUnitInstancedPools();
    this._initFxPools();
    this._initDynamicLightPool();
    this._initPlacementGhost();

    this.buildingMeshes = new Map();
    this.teslaArcs = [];
    this.shockwaves = [];
    this.ambientArcTimer = 0;
    this.fireSpawnTimer = 0;

    // Reusable scratch objects (zero per-frame GC); YXZ order makes pitch local to heading yaw!
    this._dummy = new THREE.Object3D();
    this._dummy.rotation.order = 'YXZ';
    this._color = new THREE.Color();
    this._shieldLerp = new THREE.Color(0x44f5ff);
    this._up = new THREE.Vector3(0, 1, 0);
    this._dir = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
  }

  _initFactionMaterials() {
    for (const [fid, f] of Object.entries(FACTIONS)) {
      const armor = createArmorPBRTextures('#48525d', f.colorHex, 'steel');
      this.factionMaterials[fid] = new THREE.MeshStandardMaterial({
        map: armor.map,
        normalMap: armor.normalMap,
        roughnessMap: armor.roughnessMap,
        metalnessMap: armor.metalnessMap,
        roughness: 0.42,
        metalness: 0.74
      });
    }
    this.darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x242c36,
      roughness: 0.44,
      metalness: 0.85
    });
    this.copperMat = new THREE.MeshStandardMaterial({
      color: 0xc27a38,
      roughness: 0.26,
      metalness: 0.92
    });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd0e8f5,
      roughness: 0.14,
      metalness: 0.96
    });
    this.rotorMat = new THREE.MeshStandardMaterial({
      color: 0x161b22,
      roughness: 0.38,
      metalness: 0.85,
      vertexColors: true
    });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0x193d54,
      emissive: 0x062436,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.9
    });
  }

  setPlayerArmorSkin(playerFactionId, pattern = 'steel') {
    this.playerSkinPattern = pattern;
    const f = FACTIONS[playerFactionId];
    if (!f) return;
    const armor = createArmorPBRTextures('#48525d', f.colorHex, pattern);
    const mat = this.factionMaterials[playerFactionId];
    if (mat) {
      mat.map?.dispose();
      mat.normalMap?.dispose();
      mat.roughnessMap?.dispose();
      mat.metalnessMap?.dispose();
      mat.map = armor.map;
      mat.normalMap = armor.normalMap;
      mat.roughnessMap = armor.roughnessMap;
      mat.metalnessMap = armor.metalnessMap;
      mat.needsUpdate = true;
    }
    if (this.unitHullMat) {
      const unitArmor = createArmorPBRTextures('#68737e', 'none', pattern);
      this.unitHullMat.map?.dispose();
      this.unitHullMat.normalMap?.dispose();
      this.unitHullMat.roughnessMap?.dispose();
      this.unitHullMat.metalnessMap?.dispose();
      this.unitHullMat.map = unitArmor.map;
      this.unitHullMat.normalMap = unitArmor.normalMap;
      this.unitHullMat.roughnessMap = unitArmor.roughnessMap;
      this.unitHullMat.metalnessMap = unitArmor.metalnessMap;
      this.unitHullMat.needsUpdate = true;
    }
    if (this.tankHullMat) {
      const tankArmor = createArmorPBRTextures(pattern === 'steel' ? '#424b56' : '#68737e', 'none', pattern);
      this.tankHullMat.map?.dispose();
      this.tankHullMat.normalMap?.dispose();
      this.tankHullMat.roughnessMap?.dispose();
      this.tankHullMat.metalnessMap?.dispose();
      this.tankHullMat.map = tankArmor.map;
      this.tankHullMat.normalMap = tankArmor.normalMap;
      this.tankHullMat.roughnessMap = tankArmor.roughnessMap;
      this.tankHullMat.metalnessMap = tankArmor.metalnessMap;
      this.tankHullMat.needsUpdate = true;
    }
  }

  _makeInstanced(geo, mat, count, castShadow = true, receiveShadow = true) {
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;
    im.frustumCulled = false;
    im.count = 0;
    this.group.add(im);
    return im;
  }

  _initUnitInstancedPools() {
    const baseArmor = createArmorPBRTextures('#68737e', 'none', 'steel');
    this.unitHullMat = new THREE.MeshStandardMaterial({
      map: baseArmor.map,
      normalMap: baseArmor.normalMap,
      roughnessMap: baseArmor.roughnessMap,
      metalnessMap: baseArmor.metalnessMap,
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.74
    });

    // Dedicated stealth wet-matte NATO charcoal/slate material for heavy_tank (roughness 0.34, metalness 0.72)
    const tankArmor = createArmorPBRTextures('#424b56', 'none', 'steel');
    this.tankHullMat = new THREE.MeshStandardMaterial({
      map: tankArmor.map,
      normalMap: tankArmor.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: tankArmor.roughnessMap,
      metalnessMap: tankArmor.metalnessMap,
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.72
    });

    this.unitWeaponMat = new THREE.MeshStandardMaterial({
      map: tankArmor.map,
      normalMap: tankArmor.normalMap,
      roughnessMap: tankArmor.roughnessMap,
      metalnessMap: tankArmor.metalnessMap,
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.86
    });

    this.trimMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false
    });

    this.tankTrimMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      toneMapped: true
    });

    this.lampMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false
    });

    const tankG = buildHeavyTankGeometries();
    const rocketG = buildRocketVehicleGeometries();
    const reconG = buildReconGeometries();
    const heliG = buildHelicopterGeometries();
    const harvG = buildHarvesterGeometries();
    const infG = buildInfantrySquadGeometries();

    this.tankHulls = this._makeInstanced(tankG.hull, this.tankHullMat, MAX_UNITS_PER_TYPE);
    this.tankTurrets = this._makeInstanced(tankG.turret, this.tankHullMat, MAX_UNITS_PER_TYPE);
    this.tankBarrels = this._makeInstanced(tankG.barrel, this.unitWeaponMat, MAX_UNITS_PER_TYPE);
    this.tankTrims = this._makeInstanced(tankG.trim, this.tankTrimMat, MAX_UNITS_PER_TYPE, false, false);
    this.tankLamps = this._makeInstanced(tankG.lamps, this.lampMat, MAX_UNITS_PER_TYPE, false, false);

    this.rocketHulls = this._makeInstanced(rocketG.hull, this.unitHullMat, MAX_UNITS_PER_TYPE);
    this.rocketPods = this._makeInstanced(rocketG.pod, this.unitWeaponMat, MAX_UNITS_PER_TYPE);
    this.rocketTrims = this._makeInstanced(rocketG.trim, this.trimMat, MAX_UNITS_PER_TYPE, false, false);

    this.reconHulls = this._makeInstanced(reconG.hull, this.unitHullMat, MAX_UNITS_PER_TYPE);
    this.reconTrims = this._makeInstanced(reconG.trim, this.trimMat, MAX_UNITS_PER_TYPE, false, false);

    this.heliHulls = this._makeInstanced(heliG.hull, this.unitHullMat, MAX_UNITS_PER_TYPE);
    this.heliRotors = this._makeInstanced(heliG.rotor, this.rotorMat, MAX_UNITS_PER_TYPE, false, false);
    this.heliTailRotors = this._makeInstanced(heliG.tailRotor, this.rotorMat, MAX_UNITS_PER_TYPE, false, false);
    this.heliTrims = this._makeInstanced(heliG.trim, this.trimMat, MAX_UNITS_PER_TYPE, false, false);

    // Soft textured motion-blurred helicopter rotor disc (replaces flat grey RingGeometry!)
    const discGeo = new THREE.CircleGeometry(3.38, 28);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      map: this.rotorBlurTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.heliRotorDiscs = this._makeInstanced(discGeo, discMat, MAX_UNITS_PER_TYPE, false, false);

    this.harvesterHulls = this._makeInstanced(harvG.hull, this.unitHullMat, MAX_UNITS_PER_TYPE);
    this.harvesterTrims = this._makeInstanced(harvG.trim, this.trimMat, MAX_UNITS_PER_TYPE, false, false);

    // Armored Infantry Squad pools + Crisp Cyan Ground Ring (opacity 0.72) + Bright Green Tactical Diamond
    this.infantryHulls = this._makeInstanced(infG.hull, this.unitHullMat, MAX_UNITS_PER_TYPE);
    this.infantryTrims = this._makeInstanced(infG.trim, this.trimMat, MAX_UNITS_PER_TYPE, false, false);

    const haloGeo = new THREE.RingGeometry(1.22, 1.44, 32);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    this.infantryHalos = this._makeInstanced(haloGeo, haloMat, MAX_UNITS_PER_TYPE, false, false);

    const diaGeo = new THREE.OctahedronGeometry(0.26, 0);
    diaGeo.scale(0.78, 1.42, 0.78);
    const diaMat = new THREE.MeshBasicMaterial({
      color: 0x76ff03,
      toneMapped: false
    });
    this.infantryDiamonds = this._makeInstanced(diaGeo, diaMat, MAX_UNITS_PER_TYPE, false, false);

    // Crisp tactical selection rings
    const ringGeo = new THREE.RingGeometry(2.45, 2.78, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x76ff03,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      toneMapped: false
    });
    this.selectionRings = this._makeInstanced(ringGeo, ringMat, MAX_ALL_UNITS, false, false);

    // Soft ground-projected headlight pool
    const hlGeo = new THREE.PlaneGeometry(3.8, 9.5);
    hlGeo.rotateX(-Math.PI / 2);
    hlGeo.translate(0, 0, 5.2);
    const hlMat = new THREE.MeshBasicMaterial({
      map: this.headlightGroundTex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    this.headlights = this._makeInstanced(hlGeo, hlMat, MAX_ALL_UNITS, false, false);

    // Health bar quads
    const hpGeo = new THREE.PlaneGeometry(2.8, 0.24);
    this.hpBgs = this._makeInstanced(hpGeo, new THREE.MeshBasicMaterial({ color: 0x0a0e14, side: THREE.DoubleSide }), MAX_ALL_UNITS, false, false);
    this.hpFills = this._makeInstanced(hpGeo, new THREE.MeshBasicMaterial({ color: 0x76ff03, side: THREE.DoubleSide, toneMapped: false }), MAX_ALL_UNITS, false, false);

    // Veterancy stars (gold/cyan rotating chevrons)
    const vetGeo = new THREE.OctahedronGeometry(0.36, 0);
    this.vetBadges = this._makeInstanced(
      vetGeo,
      new THREE.MeshBasicMaterial({ color: 0xffd700, toneMapped: false }),
      MAX_ALL_UNITS,
      false,
      false
    );
  }

  _initFxPools() {
    // Elongated glowing tracer streaks oriented along flight direction
    const projGeo = new THREE.CylinderGeometry(0.10, 0.15, 2.6, 6);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.projectiles = this._makeInstanced(projGeo, projMat, MAX_PROJECTILES, false, false);

    // GPU Camera-Facing Soft Billboard Fireballs, Explosions & Plasma Sparks (ZERO hard polygons!)
    const fireGeo = new THREE.PlaneGeometry(1, 1);
    this.fireAlphaArr = new Float32Array(MAX_PARTICLES);
    this.fireRotArr = new Float32Array(MAX_PARTICLES);
    this.fireAgeArr = new Float32Array(MAX_PARTICLES);
    this.fireAlphaAttr = new THREE.InstancedBufferAttribute(this.fireAlphaArr, 1);
    this.fireRotAttr = new THREE.InstancedBufferAttribute(this.fireRotArr, 1);
    this.fireAgeAttr = new THREE.InstancedBufferAttribute(this.fireAgeArr, 1);
    this.fireAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.fireRotAttr.setUsage(THREE.DynamicDrawUsage);
    this.fireAgeAttr.setUsage(THREE.DynamicDrawUsage);
    fireGeo.setAttribute('aAlpha', this.fireAlphaAttr);
    fireGeo.setAttribute('aRot', this.fireRotAttr);
    fireGeo.setAttribute('aAge', this.fireAgeAttr);

    const fireMat = createFireballBillboardMaterial(this.fireballTex);
    this.particles = this._makeInstanced(fireGeo, fireMat, MAX_PARTICLES, false, false);
    this.particles.renderOrder = 3;
    // Pre-allocate instanceColor so USE_INSTANCING_COLOR compiles cleanly on frame 0
    this.particles.setColorAt(0, new THREE.Color(0xffffff));

    // GPU Camera-Facing Turbulent Fire-Lit Charcoal Smoke Plumes
    const smokeGeo = new THREE.PlaneGeometry(1, 1);
    this.smokeAlphaArr = new Float32Array(MAX_SMOKE);
    this.smokeRotArr = new Float32Array(MAX_SMOKE);
    this.smokeHeatArr = new Float32Array(MAX_SMOKE);
    this.smokeAlphaAttr = new THREE.InstancedBufferAttribute(this.smokeAlphaArr, 1);
    this.smokeRotAttr = new THREE.InstancedBufferAttribute(this.smokeRotArr, 1);
    this.smokeHeatAttr = new THREE.InstancedBufferAttribute(this.smokeHeatArr, 1);
    this.smokeAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.smokeRotAttr.setUsage(THREE.DynamicDrawUsage);
    this.smokeHeatAttr.setUsage(THREE.DynamicDrawUsage);
    smokeGeo.setAttribute('aAlpha', this.smokeAlphaAttr);
    smokeGeo.setAttribute('aRot', this.smokeRotAttr);
    smokeGeo.setAttribute('aHeat', this.smokeHeatAttr);

    const smokeMat = createSmokeBillboardMaterial(this.turbulentSmokeTex);
    this.smokeMeshes = this._makeInstanced(smokeGeo, smokeMat, MAX_SMOKE, false, false);
    this.smokeMeshes.renderOrder = 2;
    this.smokeMeshes.setColorAt(0, new THREE.Color(0x1d232b));

    this.smokePool = Array.from({ length: MAX_SMOKE }, () => ({
      alive: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      age: 0, life: 1.8, size: 1.6,
      rot: 0, rotSpeed: 0,
      heat: 0, shade: 0x1d232b, maxAlpha: 0.78
    }));
    this.smokeCursor = 0;
  }

  _initDynamicLightPool() {
    this.flashLights = [];
    for (let i = 0; i < 6; i++) {
      const light = new THREE.PointLight(0xffaa44, 0, 28, 1.8);
      light.visible = false;
      this.scene.add(light);
      this.flashLights.push({ light, age: 0, duration: 0.25, peak: 8 });
    }
    this.flashCursor = 0;
  }

  spawnFlashLight(x, y, z, colorHex = 0xff9933, peakIntensity = 12, duration = 0.28, distance = 32) {
    const slot = this.flashLights[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % this.flashLights.length;
    slot.light.position.set(x, y, z);
    slot.light.color.setHex(colorHex);
    slot.light.distance = distance;
    slot.light.intensity = peakIntensity;
    slot.light.visible = true;
    slot.age = 0;
    slot.duration = duration;
    slot.peak = peakIntensity;
  }

  spawnSmoke(x, y, z, count = 4, scale = 1.0, heat = 0.0) {
    const baseHeat = heat > 0 ? heat : (scale >= 1.25 ? 0.55 : 0.0);
    const sootPalette = [0x161b22, 0x1c222b, 0x222831, 0x2a3038];
    for (let i = 0; i < count; i++) {
      const s = this.smokePool[this.smokeCursor];
      this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
      s.alive = true;
      s.x = x + (Math.random() - 0.5) * 1.45 * scale;
      s.y = y + Math.random() * 0.85 * scale;
      s.z = z + (Math.random() - 0.5) * 1.45 * scale;
      s.vx = (Math.random() - 0.5) * 2.2 * Math.min(1.8, scale);
      s.vy = (2.1 + Math.random() * 2.9) * Math.min(1.65, Math.max(0.7, scale));
      s.vz = (Math.random() - 0.5) * 2.2 * Math.min(1.8, scale);
      s.age = 0;
      s.life = (1.45 + Math.random() * 1.35) * Math.min(1.45, Math.max(0.75, scale * 0.85));
      s.size = (1.65 + Math.random() * 1.35) * scale;
      s.rot = Math.random() * Math.PI * 2;
      s.rotSpeed = (Math.random() - 0.5) * 0.95;
      s.heat = baseHeat * (0.72 + Math.random() * 0.52);
      // Dense dark charcoal soot clouds (#161b22-#2a3038)
      s.shade = sootPalette[Math.floor(Math.random() * sootPalette.length)];
      s.maxAlpha = baseHeat > 0.35 ? 0.84 : 0.62;
    }
  }

  _initPlacementGhost() {
    const geo = new THREE.CylinderGeometry(3.8, 4.0, 2.2, 16);
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0x76ff03,
      transparent: true,
      opacity: 0.42
    });
    this.placementGhost = new THREE.Mesh(geo, this.ghostMat);
    this.placementGhost.visible = false;
    this.group.add(this.placementGhost);
  }

  updatePlacementGhost(visible, x, z, radius, valid) {
    this.placementGhost.visible = visible;
    if (!visible) return;
    const y = this.world.getHeightAt(x, z);
    this.placementGhost.position.set(x, y + 1.1, z);
    const sc = radius / 3.8;
    this.placementGhost.scale.set(sc, 1, sc);
    this.ghostMat.color.setHex(valid ? 0x76ff03 : 0xff3b30);
  }

  _addSandbagSkirt(sandParts, halfW, halfD, gapFront = 0) {
    const sandBagLen = 1.45;
    const addRun = (x1, z1, x2, z2, alongX) => {
      const span = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
      const count = Math.max(1, Math.round(span / sandBagLen));
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const bx = THREE.MathUtils.lerp(x1, x2, t);
        const bz = THREE.MathUtils.lerp(z1, z2, t);
        if (gapFront > 0 && bz > halfD - 0.5 && Math.abs(bx) < gapFront * 0.5) continue;
        for (let row = 0; row < 2; row++) {
          const w = alongX ? sandBagLen * 0.92 : 0.64;
          const d = alongX ? 0.64 : sandBagLen * 0.92;
          const jitter = ((i + row) % 2 === 0 ? 0.04 : -0.04);
          sandParts.push(
            box(
              w,
              0.34,
              d,
              bx + (alongX ? 0 : jitter),
              0.17 + row * 0.30,
              bz + (alongX ? jitter : 0),
              0,
              ((i + row) % 3 - 1) * 0.04,
              0,
              0xffffff
            )
          );
        }
      }
    };
    addRun(-halfW, -halfD, halfW, -halfD, true);
    addRun(-halfW, halfD, halfW, halfD, true);
    addRun(-halfW, -halfD, -halfW, halfD, false);
    addRun(halfW, -halfD, halfW, halfD, false);
  }

  _addCorrugatedRibs(ribParts, span, height, wallOff, axis = 'z', count = 5) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : (i / (count - 1) - 0.5) * span;
      if (axis === 'z') {
        ribParts.push(box(0.18, height, 0.16, t, wallOff.y, wallOff.pos, 0, 0, 0, 0xffffff));
      } else {
        ribParts.push(box(0.16, height, 0.18, wallOff.pos, wallOff.y, t, 0, 0, 0, 0xffffff));
      }
    }
  }

  _addRecessedAmberSlit(g, ribParts, w, h, x, y, z, rotY = 0, mullions = 3, glowMat = null) {
    const m4 = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z);
    const pushPart = (part) => {
      part.geo.applyMatrix4(m4);
      ribParts.push(part);
    };

    pushPart(box(w + 0.36, h + 0.24, 0.18, 0, 0, 0, 0, 0, 0, 0xffffff));
    pushPart(box(w + 0.44, 0.12, 0.32, 0, h * 0.5 + 0.08, 0.08, 0.18, 0, 0, 0xffffff));
    pushPart(box(w + 0.38, 0.10, 0.24, 0, -h * 0.5 - 0.06, 0.05, 0, 0, 0, 0xffffff));

    for (let m = 0; m < mullions; m++) {
      const mx = mullions === 1 ? 0 : ((m + 1) / (mullions + 1) - 0.5) * w;
      pushPart(box(0.10, h + 0.06, 0.14, mx, 0, 0.10, 0, 0, 0, 0xffffff));
    }

    const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, 0.06), glowMat);
    glass.position.set(x + Math.sin(rotY) * 0.07, y, z + Math.cos(rotY) * 0.07);
    glass.rotation.y = rotY;
    g.add(glass);
  }

  _addRoofVentsAndAntennas(ribParts, vents = [], antennas = []) {
    for (const [vx, vy, vz, scale = 1] of vents) {
      ribParts.push(box(0.95 * scale, 0.44 * scale, 0.85 * scale, vx, vy + 0.22 * scale, vz, 0, 0, 0, 0xffffff));
      ribParts.push(cyl(0.32 * scale, 0.32 * scale, 0.14 * scale, 10, vx, vy + 0.46 * scale, vz, 0, 0, 0, 0xffffff));
      ribParts.push(box(0.98 * scale, 0.16 * scale, 0.62 * scale, vx, vy + 0.22 * scale, vz, 0, 0, 0, 0xffffff));
    }
    for (const [ax, ay, az, h = 2.4] of antennas) {
      ribParts.push(cyl(0.09, 0.12, 0.26, 6, ax, ay + 0.13, az, 0, 0, 0, 0xffffff));
      ribParts.push(cyl(0.018, 0.038, h, 5, ax, ay + 0.26 + h * 0.5, az, 0, 0, 0, 0xffffff));
    }
  }

  _createBuildingMesh(b) {
    const g = new THREE.Group();
    const sandParts = [];
    const ribParts = [];
    const f = FACTIONS[b.faction];
    const armorMat = this.bunkerMat || this.factionMaterials[b.faction] || this.concreteMat;
    const glowMat = new THREE.MeshBasicMaterial({ color: f.colorInt });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x00d8f0,
      emissive: 0x00e5ff,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.3
    });
    const warmGlow = new THREE.MeshStandardMaterial({
      color: 0xffa62b,
      emissive: 0xff7e14,
      emissiveIntensity: 1.48,
      roughness: 0.25,
      metalness: 0.15
    });
    const redBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xff2a22,
      toneMapped: false
    });

    // Grounded Contact AO Shadow Skirt flush beneath building plinth
    const aoSpan = Math.max(8.5, b.radius * 2.65);
    const aoQuad = new THREE.Mesh(new THREE.PlaneGeometry(aoSpan, aoSpan), this.contactShadowMat);
    aoQuad.rotation.x = -Math.PI / 2;
    aoQuad.position.y = 0.03;
    aoQuad.userData.noShadow = true;
    aoQuad.renderOrder = 1;
    g.add(aoQuad);

    if (b.type === 'hq') {
      // Fortified multi-tier corrugated concrete/steel Command Bunker + sandbag skirt + recessed amber slits + comms mast
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.0, 1.35, 10.0), this.concreteMat);
      plinth.position.y = 0.68;
      this._addSandbagSkirt(sandParts, 5.25, 5.25, 3.2);

      const lowerBunker = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.3, 8.6), armorMat);
      lowerBunker.position.y = 2.45;
      this._addCorrugatedRibs(ribParts, 6.4, 2.35, { y: 2.45, pos: 4.32 }, 'z', 5);
      this._addCorrugatedRibs(ribParts, 6.4, 2.35, { y: 2.45, pos: -4.32 }, 'z', 5);
      this._addCorrugatedRibs(ribParts, 6.4, 2.35, { y: 2.45, pos: 4.32 }, 'x', 5);
      this._addCorrugatedRibs(ribParts, 6.4, 2.35, { y: 2.45, pos: -4.32 }, 'x', 5);

      const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.75, 6.0), armorMat);
      upperDeck.position.y = 4.35;
      ribParts.push(box(6.2, 0.22, 6.2, 0, 5.28, 0, 0, 0, 0, 0xffffff));

      // Recessed warm amber-lit bunker slits on lower walls & bridge + cyan tactical bridge slits
      this._addRecessedAmberSlit(g, ribParts, 4.6, 0.30, 0, 2.58, 4.34, 0, 3, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 4.6, 0.30, 0, 2.58, -4.34, Math.PI, 3, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 3.8, 0.30, 4.34, 2.58, 0, Math.PI / 2, 2, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 3.8, 0.30, -4.34, 2.58, 0, -Math.PI / 2, 2, warmGlow);

      this._addRecessedAmberSlit(g, ribParts, 3.8, 0.32, 0, 4.35, 3.04, 0, 2, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 3.8, 0.32, 0, 4.35, -3.04, Math.PI, 2, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 3.4, 0.28, 3.04, 4.35, 0, Math.PI / 2, 2, cyanGlow);
      this._addRecessedAmberSlit(g, ribParts, 3.4, 0.28, -3.04, 4.35, 0, -Math.PI / 2, 2, cyanGlow);

      // Corner armored buttresses
      for (const sx of [-4.1, 4.1]) {
        for (const sz of [-4.1, 4.1]) {
          ribParts.push(box(1.35, 3.3, 1.35, sx, 2.05, sz, 0, 0, 0, 0xffffff));
        }
      }

      // Rooftop cooling fans & dual comms whip antennas
      this._addRoofVentsAndAntennas(
        ribParts,
        [[1.65, 5.38, 1.4, 1.15], [1.65, 5.38, -1.3, 0.95]],
        [[2.2, 5.38, -2.2, 2.8], [2.4, 5.38, 2.2, 2.1]]
      );

      // Rotating radar comms mast + red warning beacon
      const tower = new THREE.Group();
      tower.position.set(-1.6, 5.38, -1.4);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.72, 2.7, 8), this.darkSteelMat);
      mast.position.y = 1.35;
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.25, 0.6, 12, 1, true), armorMat);
      dish.rotation.z = Math.PI * 0.36;
      dish.position.set(0.35, 2.55, 0);
      const feed = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), cyanGlow);
      feed.position.set(0.9, 2.75, 0);
      const redOrb = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 8), redBeaconMat);
      redOrb.position.set(0, 2.95, 0);
      redOrb.userData.noShadow = true;
      tower.add(mast, dish, feed, redOrb);
      g.userData.radarTower = tower;
      g.userData.beaconMat = redBeaconMat;

      const factionStrip = new THREE.Mesh(new THREE.BoxGeometry(8.72, 0.16, 8.72), glowMat);
      factionStrip.position.y = 1.48;
      g.add(plinth, lowerBunker, upperDeck, tower, factionStrip);
    } else if (b.type === 'power') {
      // Corrugated Bunker Power Generator House + Twin Hyperbolic Reactors + Sandbag Skirt + Recessed Amber Louvers
      const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.0, 6.4), this.concreteMat);
      base.position.y = 0.5;
      this._addSandbagSkirt(sandParts, 3.85, 3.45, 0);

      for (const tx of [-1.65, 1.65]) {
        const lowerT = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.55, 2.8, 14), armorMat);
        lowerT.position.set(tx, 2.4, -0.4);
        const upperT = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.02, 1.85, 14), this.darkSteelMat);
        upperT.position.set(tx, 4.7, -0.4);
        const collar = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.12, 8, 16), this.bunkerRibMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(tx, 5.6, -0.4);
        const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.08, 6, 16), cyanGlow);
        rimGlow.rotation.x = Math.PI / 2;
        rimGlow.position.set(tx, 3.8, -0.4);
        g.add(lowerT, upperT, collar, rimGlow);
      }

      const turbineHouse = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 2.8), armorMat);
      turbineHouse.position.set(0, 2.0, 1.45);
      this._addCorrugatedRibs(ribParts, 4.8, 2.24, { y: 2.0, pos: 2.87 }, 'z', 4);
      this._addRecessedAmberSlit(g, ribParts, 3.4, 0.34, 0, 2.1, 2.87, 0, 3, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 1.8, 0.30, -2.82, 2.1, 1.45, -Math.PI / 2, 2, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 1.8, 0.30, 2.82, 2.1, 1.45, Math.PI / 2, 2, warmGlow);
      this._addRoofVentsAndAntennas(ribParts, [[-1.7, 3.1, 1.45, 0.85], [1.7, 3.1, 1.45, 0.85]], [[2.4, 3.1, 2.4, 2.2]]);

      const coreTube = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 3.3, 12), cyanGlow);
      coreTube.position.set(0, 2.85, 1.45);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.16, 0.16), glowMat);
      strip.position.set(0, 1.08, 3.12);
      g.add(base, turbineHouse, coreTube, strip);
    } else if (b.type === 'refinery') {
      // Industrial corrugated steel bunker smelter, twin storage silos, sandbag skirt, amber blast bay & chimney
      const pad = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.95, 8.4), this.concreteMat);
      pad.position.y = 0.48;
      this._addSandbagSkirt(sandParts, 4.85, 4.45, 3.4);

      for (const sx of [-2.2, 1.2]) {
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.62, 4.8, 14), armorMat);
        silo.position.set(sx, 3.2, -1.45);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(1.55, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), this.darkSteelMat);
        cap.position.set(sx, 5.6, -1.45);
        const band = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.1, 6, 16), this.copperMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(sx, 3.6, -1.45);
        g.add(silo, cap, band);
      }
      const pipeBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 3.8, 8), this.darkSteelMat);
      pipeBridge.rotation.z = Math.PI / 2;
      pipeBridge.position.set(-0.5, 4.4, -1.45);

      const smelter = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.65, 3.4), armorMat);
      smelter.position.set(0, 2.1, 1.85);
      this._addCorrugatedRibs(ribParts, 6.6, 2.68, { y: 2.1, pos: 3.57 }, 'z', 5);
      this._addRecessedAmberSlit(g, ribParts, 4.0, 0.48, 0, 2.18, 3.57, 0, 4, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 2.2, 0.32, -3.82, 2.2, 1.85, -Math.PI / 2, 2, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 2.2, 0.32, 3.82, 2.2, 1.85, Math.PI / 2, 2, warmGlow);
      this._addRoofVentsAndAntennas(ribParts, [[-2.4, 3.42, 1.85, 1.05], [2.2, 3.42, 1.85, 1.05]], [[-3.4, 3.42, 3.1, 2.5]]);

      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 4.6, 10), this.darkSteelMat);
      chimney.position.set(3.2, 4.6, -2.2);
      const redOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), redBeaconMat);
      redOrb.position.set(3.2, 7.0, -2.2);
      redOrb.userData.noShadow = true;
      g.userData.beaconMat = redBeaconMat;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.16, 0.16), glowMat);
      strip.position.set(0, 3.35, 3.56);
      g.add(pad, pipeBridge, smelter, chimney, redOrb, strip);
    } else if (b.type === 'factory') {
      // Heavy Corrugated Quonset War Factory Bunker + Ribbed Structural Arches + Sandbag Skirt + Amber Bay Slits
      const pad = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.0, 9.0), this.concreteMat);
      pad.position.y = 0.50;
      this._addSandbagSkirt(sandParts, 5.15, 4.75, 4.2);

      const wallL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.7, 7.2), armorMat);
      wallL.position.set(-3.1, 2.8, -0.3);
      const wallR = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.7, 7.2), armorMat);
      wallR.position.set(3.1, 2.8, -0.3);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.7, 1.8), armorMat);
      backWall.position.set(0, 2.8, -3.1);

      this._addCorrugatedRibs(ribParts, 6.2, 3.74, { y: 2.8, pos: -4.12 }, 'x', 5);
      this._addCorrugatedRibs(ribParts, 6.2, 3.74, { y: 2.8, pos: 4.12 }, 'x', 5);
      this._addCorrugatedRibs(ribParts, 7.0, 3.74, { y: 2.8, pos: -4.02 }, 'z', 5);

      // Arched corrugated bunker roof + protruding 3D steel I-beam ribs
      const archRoof = new THREE.Mesh(
        new THREE.CylinderGeometry(3.7, 3.7, 7.4, 14, 1, false, 0, Math.PI),
        armorMat
      );
      archRoof.rotation.z = Math.PI / 2;
      archRoof.rotation.y = Math.PI / 2;
      archRoof.scale.set(1.12, 0.65, 1.0);
      archRoof.position.set(0, 4.4, -0.3);

      for (const rz of [-3.2, -1.6, 0.0, 1.6, 3.0]) {
        const archRibGeo = new THREE.TorusGeometry(3.72, 0.14, 6, 14, Math.PI);
        archRibGeo.scale(1.12, 0.65, 1.0);
        archRibGeo.translate(0, 4.4, rz);
        ribParts.push({ geo: archRibGeo, color: 0xffffff });
      }

      // Warm interior assembly bay glow + recessed armored side bunker slits
      const bayLight = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.7), warmGlow);
      bayLight.position.set(0, 2.35, -2.12);
      this._addRecessedAmberSlit(g, ribParts, 4.6, 0.34, -4.12, 2.9, -0.3, -Math.PI / 2, 4, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 4.6, 0.34, 4.12, 2.9, -0.3, Math.PI / 2, 4, warmGlow);
      this._addRecessedAmberSlit(g, ribParts, 4.8, 0.32, 0, 2.8, -4.02, Math.PI, 3, warmGlow);

      const gantry = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.55, 0.9), this.darkSteelMat);
      gantry.position.set(0, 5.75, 1.4);
      this._addRoofVentsAndAntennas(ribParts, [[-2.6, 5.95, 1.4, 0.85]], [[-3.8, 6.0, 1.4, 2.6]]);

      const redOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), redBeaconMat);
      redOrb.position.set(3.8, 6.2, 1.4);
      redOrb.userData.noShadow = true;
      g.userData.beaconMat = redBeaconMat;
      const gateStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 0.18), glowMat);
      gateStrip.position.set(0, 4.5, 3.35);
      g.add(pad, wallL, wallR, backWall, archRoof, bayLight, gantry, redOrb, gateStrip);
    } else if (b.type === 'tesla') {
      // MONUMENTAL TESLA COIL (Sandbag Perimeter, 5 Tiered Copper Coils, Slender Jagged 3D Internal Arcs)
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 3.15, 1.65, 8), this.concreteMat);
      plinth.position.y = 0.82;
      const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.48, 0.65, 8), this.darkSteelMat);
      upperPlinth.position.y = 1.92;
      this._addSandbagSkirt(sandParts, 3.05, 3.05, 0);

      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 3.65, 1.02), this.darkSteelMat);
        leg.position.set(Math.cos(ang) * 1.62, 2.25, Math.sin(ang) * 1.62);
        leg.rotation.y = -ang;
        leg.rotation.z = 0.36;
        g.add(leg);
      }

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.15, 7.95, 12), armorMat);
      spire.position.y = 5.15;
      g.add(plinth, upperPlinth, spire);

      const coilHeights = [2.85, 4.15, 5.45, 6.72, 7.95];
      const coilRadii = [1.82, 1.60, 1.38, 1.16, 0.94];
      coilHeights.forEach((cy, idx) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(coilRadii[idx], 0.16, 10, 22), this.copperMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = cy;

        const steelClamp = new THREE.Mesh(new THREE.TorusGeometry(coilRadii[idx] * 0.94, 0.06, 8, 22), this.darkSteelMat);
        steelClamp.rotation.x = Math.PI / 2;
        steelClamp.position.y = cy - 0.14;

        const glowRing = new THREE.Mesh(new THREE.TorusGeometry(coilRadii[idx] * 0.82, 0.055, 8, 22), cyanGlow);
        glowRing.rotation.x = Math.PI / 2;
        glowRing.position.y = cy + 0.34;

        g.add(ring, steelClamp, glowRing);
      });

      // Tamed slender jagged 3D electric blue-cyan filaments inside Tesla spire
      const internalCoreMat = new THREE.MeshBasicMaterial({
        color: 0x66f0ff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: true
      });
      const internalAuraMat = new THREE.MeshBasicMaterial({
        color: 0x00a8ff,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: true
      });
      const internalArcsGroup = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2;
        const pts = generateJaggedPolyline(
          new THREE.Vector3(Math.cos(ang) * 1.45, 2.95, Math.sin(ang) * 1.45),
          new THREE.Vector3(Math.cos(ang + 0.35) * 0.52, 8.95, Math.sin(ang + 0.35) * 0.52),
          10,
          0.32,
          k + 1.5
        );
        const coreArc = new THREE.Mesh(buildJaggedArcGeometry(pts, 0.042, 4), internalCoreMat);
        const auraArc = new THREE.Mesh(buildJaggedArcGeometry(pts, 0.10, 4), internalAuraMat);
        coreArc.userData.noShadow = true;
        auraArc.userData.noShadow = true;
        internalArcsGroup.add(auraArc, coreArc);
      }
      g.add(internalArcsGroup);
      g.userData.internalCoreMat = internalCoreMat;
      g.userData.internalAuraMat = internalAuraMat;
      g.userData.internalArcsGroup = internalArcsGroup;

      const orbGroup = new THREE.Group();
      orbGroup.position.y = 9.45;
      const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.88, 16, 16), this.chromeMat);
      const auraOrb = new THREE.Mesh(
        new THREE.SphereGeometry(1.16, 14, 14),
        new THREE.MeshBasicMaterial({
          color: 0x00a8ff,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: true
        })
      );
      auraOrb.userData.noShadow = true;

      const corona1 = new THREE.Mesh(new THREE.TorusGeometry(1.30, 0.045, 6, 22), cyanGlow);
      corona1.userData.noShadow = true;
      const corona2 = new THREE.Mesh(new THREE.TorusGeometry(1.40, 0.04, 6, 22), cyanGlow);
      corona2.rotation.x = Math.PI / 2;
      corona2.userData.noShadow = true;
      orbGroup.add(coreOrb, auraOrb, corona1, corona2);

      // Calibrated electric blue PointLight bounces onto wet puddles underneath coil without washing out
      const teslaLight = new THREE.PointLight(0x00b4ff, 3.6, 24, 1.6);
      teslaLight.position.set(0, 8.2, 0);
      g.add(teslaLight);
      g.userData.teslaLight = teslaLight;

      const factionCollar = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.64, 0.20, 8), glowMat);
      factionCollar.position.y = 1.66;

      g.userData.teslaOrb = orbGroup;
      g.userData.corona1 = corona1;
      g.userData.corona2 = corona2;
      g.add(orbGroup, factionCollar);
    }

    if (sandParts.length > 0) {
      g.add(new THREE.Mesh(mergeColoredParts(sandParts), this.sandbagMat));
    }
    if (ribParts.length > 0) {
      g.add(new THREE.Mesh(mergeColoredParts(ribParts), this.bunkerRibMat));
    }

    g.traverse((ch) => {
      if (ch.isMesh) {
        const noShadow = Boolean(ch.userData.noShadow || ch.material?.transparent);
        ch.castShadow = !noShadow;
        ch.receiveShadow = !noShadow;
      }
    });

    const y = this.world.getHeightAt(b.x, b.z);
    g.position.set(b.x, y, b.z);
    this.group.add(g);
    this.buildingMeshes.set(b.id, g);
    return g;
  }

  _disposeBuildingMesh(mesh) {
    const sharedMats = new Set([
      this.concreteMat,
      this.bunkerMat,
      this.sandbagMat,
      this.bunkerRibMat,
      this.contactShadowMat,
      this.darkSteelMat,
      this.copperMat,
      this.chromeMat,
      this.glassMat,
      ...Object.values(this.factionMaterials)
    ]);
    const disposedMats = new Set();
    mesh.traverse((ch) => {
      if (ch.isMesh) {
        ch.geometry?.dispose();
        if (ch.material && !sharedMats.has(ch.material) && !disposedMats.has(ch.material)) {
          disposedMats.add(ch.material);
          ch.material.dispose?.();
        }
      }
    });
  }

  spawnTeslaBolt(x1, y1, z1, x2, y2, z2, colorHex = 0x66f0ff, duration = 0.28) {
    const start = new THREE.Vector3(x1, y1, z1);
    const end = new THREE.Vector3(x2, y2, z2);
    const dist = Math.max(0.5, start.distanceTo(end));

    // Sharp jagged electric blue-cyan filament (0x66f0ff core + 0x00a8ff thin aura, radius 0.10-0.18)
    const segs = Math.max(8, Math.min(18, Math.round(dist * 0.7)));
    const amp = Math.min(1.35, Math.max(0.32, dist * 0.055));
    const seed = Math.random() * 100.0;
    const pts = generateJaggedPolyline(start, end, segs, amp, seed);

    // Subtle secondary crackling fork off mid-span
    const midIdx = Math.floor(pts.length * 0.45);
    const branchStart = pts[midIdx];
    const branchEnd = new THREE.Vector3()
      .lerpVectors(branchStart, end, 0.42)
      .add(new THREE.Vector3((Math.random() - 0.5) * 2.8, (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.8));
    const forkPts = generateJaggedPolyline(branchStart, branchEnd, 4, amp * 0.45, seed + 17.3);

    const isGreenAccent = colorHex === 0x76ff03;
    const coreColor = isGreenAccent ? 0xa4ff66 : 0x66f0ff;
    const auraColor = isGreenAccent ? 0x3ad800 : 0x00a8ff;

    const coreGeo = buildJaggedArcGeometry(pts, 0.068, 5, forkPts, 0.036);
    const auraGeo = buildJaggedArcGeometry(pts, 0.145, 5, forkPts, 0.085);

    const coreMat = new THREE.MeshBasicMaterial({
      color: coreColor,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: true
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: auraColor,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: true
    });

    const arcGroup = new THREE.Group();
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    arcGroup.add(auraMesh, coreMesh);
    this.group.add(arcGroup);
    this.teslaArcs.push({
      mesh: arcGroup,
      coreMesh,
      auraMesh,
      coreMat,
      auraMat,
      age: 0,
      duration,
      seed
    });

    this.spawnFlashLight(x2, y2 + 1.2, z2, auraColor, 8.5, Math.min(0.28, duration), 24);
  }

  spawnShockwave(x, y, z, maxScale = 16, colorHex = 0x00e5ff, duration = 0.65) {
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    const mat = createShockwaveMaterial(colorHex);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.35, z);
    this.group.add(mesh);
    this.shockwaves.push({ mesh, mat, age: 0, duration, maxScale });
  }

  syncState(sim, dt, elapsed, headlightsOn) {
    const dummy = this._dummy;
    const color = this._color;

    // 0. Continuous courtyard burning wreck flames, fiery-underlit dark charcoal smoke & rising sparks
    this.fireSpawnTimer += dt;
    if (this.fireSpawnTimer >= 0.095 && this.world?.ambientFires?.length) {
      this.fireSpawnTimer = 0;
      for (const af of this.world.ambientFires) {
        const p = sim.particles[sim.particleCursor];
        sim.particleCursor = (sim.particleCursor + 1) % sim.particles.length;
        p.alive = true;
        p.age = 0;
        p.x = af.x + (Math.random() - 0.5) * 1.5;
        p.y = af.y + Math.random() * 0.4;
        p.z = af.z + (Math.random() - 0.5) * 1.5;
        p.vx = (Math.random() - 0.5) * 1.2;
        p.vy = 2.6 + Math.random() * 2.2;
        p.vz = (Math.random() - 0.5) * 1.2;
        p.life = 0.42 + Math.random() * 0.25;
        p.size = 1.40 + Math.random() * 0.80;
        p.colorHex = Math.random() > 0.35 ? 0xff6a18 : 0xffb840;
        p.rot = Math.random() * Math.PI * 2;
        p.rotSpeed = (Math.random() - 0.5) * 2.5;
        p.drag = 1.8;
        p.gravity = 1.5;
        p.growRate = 0.65;

        // Crisp rising ember sparks from burning wrecks
        for (let sp = 0; sp < 2; sp++) {
          const sk = sim.particles[sim.particleCursor];
          sim.particleCursor = (sim.particleCursor + 1) % sim.particles.length;
          sk.alive = true;
          sk.age = 0;
          sk.x = af.x + (Math.random() - 0.5) * 1.3;
          sk.y = af.y + 0.4 + Math.random() * 0.6;
          sk.z = af.z + (Math.random() - 0.5) * 1.3;
          sk.vx = (Math.random() - 0.5) * 2.8;
          sk.vy = 5.4 + Math.random() * 5.8;
          sk.vz = (Math.random() - 0.5) * 2.8;
          sk.life = 0.52 + Math.random() * 0.45;
          sk.size = 0.22 + Math.random() * 0.18;
          sk.colorHex = Math.random() > 0.38 ? 0xff9d28 : 0xffe07a;
          sk.rot = Math.random() * Math.PI * 2;
          sk.rotSpeed = (Math.random() - 0.5) * 6.0;
          sk.drag = 0.75;
          sk.gravity = -1.6;
          sk.growRate = -0.32;
        }

        if (Math.random() < 0.85) {
          this.spawnSmoke(af.x, af.y + 0.9, af.z, 1, 1.56, 1.0);
        }
      }
    }

    // 1. Buildings sync + live Tesla arcs & roof beacon flashes
    const activeIds = new Set();
    const activeTeslas = [];
    for (const b of sim.buildings) {
      if (!b.alive) continue;
      activeIds.add(b.id);
      let mesh = this.buildingMeshes.get(b.id);
      if (!mesh) mesh = this._createBuildingMesh(b);

      if (mesh.userData.radarTower) {
        mesh.userData.radarTower.rotation.y += dt * 1.4;
      }
      if (mesh.userData.beaconMat) {
        const pulse = Math.sin(elapsed * 3.8 + b.id) > 0.15 ? 1.0 : 0.16;
        mesh.userData.beaconMat.color.setRGB(pulse * 1.4, pulse * 0.14, pulse * 0.12);
      }
      if (mesh.userData.teslaOrb) {
        const s = b.powered ? 0.96 + Math.sin(elapsed * 9 + b.id) * 0.12 : 0.50;
        mesh.userData.teslaOrb.scale.setScalar(s);
        mesh.userData.teslaOrb.rotation.y += dt * 2.8;
        if (mesh.userData.teslaLight) {
          mesh.userData.teslaLight.intensity = b.powered ? 3.4 + Math.sin(elapsed * 11 + b.id) * 0.8 : 0;
        }
        if (mesh.userData.corona1) {
          mesh.userData.corona1.rotation.x += dt * (b.powered ? 5.2 : 0.8);
          mesh.userData.corona1.rotation.y += dt * (b.powered ? 3.4 : 0.5);
        }
        if (mesh.userData.corona2) {
          mesh.userData.corona2.rotation.z -= dt * (b.powered ? 6.1 : 0.9);
          mesh.userData.corona2.rotation.y -= dt * (b.powered ? 2.6 : 0.4);
        }
        const flicker = 0.65 + 0.35 * Math.sin(elapsed * 26 + b.id * 1.7);
        if (mesh.userData.internalCoreMat) {
          mesh.userData.internalCoreMat.opacity = b.powered ? 0.88 * flicker : 0.0;
        }
        if (mesh.userData.internalAuraMat) {
          mesh.userData.internalAuraMat.opacity = b.powered ? 0.28 * flicker : 0.0;
        }
        if (mesh.userData.internalArcsGroup) {
          mesh.userData.internalArcsGroup.visible = b.powered;
          mesh.userData.internalArcsGroup.rotation.y += dt * 2.4;
        }
        if (b.powered) activeTeslas.push(b);
      }
      if (b.shieldTimer > 0) {
        mesh.scale.setScalar(1.0 + Math.sin(elapsed * 10) * 0.015);
      } else {
        mesh.scale.setScalar(1);
      }
    }

    // Periodic crackling electric lightning arcs between nearby Tesla Towers
    this.ambientArcTimer += dt;
    if (this.ambientArcTimer >= 0.32 && activeTeslas.length >= 2) {
      this.ambientArcTimer = 0;
      for (let i = 0; i < activeTeslas.length; i++) {
        const a = activeTeslas[i];
        for (let j = i + 1; j < activeTeslas.length; j++) {
          const b = activeTeslas[j];
          if (a.faction !== b.faction) continue;
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d < 42) {
            const ya = this.world.getHeightAt(a.x, a.z) + 9.45;
            const yb = this.world.getHeightAt(b.x, b.z) + 9.45;
            this.spawnTeslaBolt(a.x, ya, a.z, b.x, yb, b.z, 0x66f0ff, 0.36);
            break;
          }
        }
      }
    }

    for (const [id, mesh] of this.buildingMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(mesh);
        this._disposeBuildingMesh(mesh);
        this.buildingMeshes.delete(id);
      }
    }

    let fpsUnit = null;
    if (sim.fpsUnitId) {
      fpsUnit = sim.units.find((u) => u.id === sim.fpsUnitId && u.alive) || null;
    }

    // 2. Units InstancedMesh sync
    let tankIdx = 0;
    let rocketIdx = 0;
    let reconIdx = 0;
    let heliIdx = 0;
    let harvIdx = 0;
    let infIdx = 0;
    let selIdx = 0;
    let hlIdx = 0;
    let hpIdx = 0;
    let vetIdx = 0;

    for (const u of sim.units) {
      if (!u.alive) continue;

      const factionBright = FACTIONS[u.faction]?.colorInt ?? 0xffffff;
      const hullTint = FACTION_HULL_TINT[u.faction] ?? 0x9ca4ad;
      color.setHex(hullTint);
      if (u.shieldTimer > 0) color.lerp(this._shieldLerp, 0.45);

      const groundY = this.world.getHeightAt(u.x, u.z);
      const y = u.isAir ? groundY + u.altitude + Math.sin(elapsed * 4.5 + u.id) * 0.35 : groundY + 0.56;

      if (!u.isAir && u.hp < u.maxHp * 0.36 && Math.random() < dt * 2.2) {
        if (!fpsUnit || u.id !== fpsUnit.id) {
          this.spawnSmoke(u.x, y + 0.9, u.z, 1, 0.65, 0.3);
        }
      }

      const hideInFps = Boolean(
        fpsUnit && (
          u.id === fpsUnit.id ||
          (!u.isAir && Math.hypot(u.x - fpsUnit.x, u.z - fpsUnit.z) < 4.5)
        )
      );

      if (!hideInFps) {
        if (u.type === 'heavy_tank' && tankIdx < MAX_UNITS_PER_TYPE) {
          dummy.position.set(u.x, y, u.z);
          dummy.rotation.set(0, u.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.tankHulls.setMatrixAt(tankIdx, dummy.matrix);
          this.tankHulls.setColorAt(tankIdx, color);
          this.tankLamps.setMatrixAt(tankIdx, dummy.matrix);

          this.tankTrims.setMatrixAt(tankIdx, dummy.matrix);
          this.tankTrims.setColorAt(tankIdx, this._color.setHex(factionBright));

          dummy.position.set(u.x, y + 0.56, u.z);
          dummy.rotation.set(0, u.turretYaw, 0);
          dummy.updateMatrix();
          this.tankTurrets.setMatrixAt(tankIdx, dummy.matrix);
          this.tankTurrets.setColorAt(tankIdx, this._color.setHex(hullTint));

          const recoil = u.recoilOffset || 0;
          dummy.position.set(
            u.x - Math.sin(u.turretYaw) * recoil,
            y + 0.80,
            u.z - Math.cos(u.turretYaw) * recoil
          );
          dummy.rotation.set(0, u.turretYaw, 0);
          dummy.updateMatrix();
          this.tankBarrels.setMatrixAt(tankIdx, dummy.matrix);
          tankIdx++;
        } else if (u.type === 'rocket_vehicle' && rocketIdx < MAX_UNITS_PER_TYPE) {
          dummy.position.set(u.x, y, u.z);
          dummy.rotation.set(0, u.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.rocketHulls.setMatrixAt(rocketIdx, dummy.matrix);
          this.rocketHulls.setColorAt(rocketIdx, color);
          this.rocketTrims.setMatrixAt(rocketIdx, dummy.matrix);
          this.rocketTrims.setColorAt(rocketIdx, this._color.setHex(factionBright));

          dummy.position.set(u.x - Math.sin(u.yaw) * 0.78, y + 0.96, u.z - Math.cos(u.yaw) * 0.78);
          dummy.rotation.set(-0.30, u.turretYaw, 0);
          dummy.updateMatrix();
          this.rocketPods.setMatrixAt(rocketIdx, dummy.matrix);
          rocketIdx++;
        } else if (u.type === 'recon' && reconIdx < MAX_UNITS_PER_TYPE) {
          dummy.position.set(u.x, y - 0.02, u.z);
          dummy.rotation.set(0, u.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.reconHulls.setMatrixAt(reconIdx, dummy.matrix);
          this.reconHulls.setColorAt(reconIdx, color);
          this.reconTrims.setMatrixAt(reconIdx, dummy.matrix);
          this.reconTrims.setColorAt(reconIdx, this._color.setHex(factionBright));
          reconIdx++;
        } else if (u.type === 'helicopter' && heliIdx < MAX_UNITS_PER_TYPE) {
          const tiltFwd = u.speedNow > 1 ? 0.16 : 0.04;
          dummy.position.set(u.x, y, u.z);
          dummy.rotation.set(tiltFwd, u.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.heliHulls.setMatrixAt(heliIdx, dummy.matrix);
          this.heliHulls.setColorAt(heliIdx, color);
          this.heliTrims.setMatrixAt(heliIdx, dummy.matrix);
          this.heliTrims.setColorAt(heliIdx, this._color.setHex(factionBright));

          dummy.position.set(u.x, y + 1.02, u.z);
          dummy.rotation.set(tiltFwd, u.yaw, 0);
          dummy.rotateY(elapsed * 26 + u.id);
          dummy.updateMatrix();
          this.heliRotors.setMatrixAt(heliIdx, dummy.matrix);

          dummy.position.set(u.x, y + 1.01, u.z);
          dummy.rotation.set(tiltFwd, u.yaw, 0);
          dummy.rotateY(elapsed * 14 + u.id);
          dummy.updateMatrix();
          this.heliRotorDiscs.setMatrixAt(heliIdx, dummy.matrix);

          const tailDist = 4.08;
          dummy.position.set(
            u.x - Math.sin(u.yaw) * tailDist + Math.cos(u.yaw) * 0.18,
            y + 0.78 + Math.sin(tiltFwd) * tailDist,
            u.z - Math.cos(u.yaw) * tailDist - Math.sin(u.yaw) * 0.18
          );
          dummy.rotation.set(0, u.yaw, 0);
          dummy.rotateX(elapsed * 36 + u.id);
          dummy.updateMatrix();
          this.heliTailRotors.setMatrixAt(heliIdx, dummy.matrix);
          heliIdx++;
        } else if (u.type === 'harvester' && harvIdx < MAX_UNITS_PER_TYPE) {
          dummy.position.set(u.x, y + 0.06, u.z);
          dummy.rotation.set(0, u.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.harvesterHulls.setMatrixAt(harvIdx, dummy.matrix);
          this.harvesterHulls.setColorAt(harvIdx, color);
          this.harvesterTrims.setMatrixAt(harvIdx, dummy.matrix);
          this.harvesterTrims.setColorAt(harvIdx, this._color.setHex(factionBright));
          harvIdx++;
        } else if (u.type === 'infantry_squad' && infIdx < MAX_UNITS_PER_TYPE) {
          const strideBob = u.speedNow > 0.5 ? Math.abs(Math.sin(elapsed * 12 + u.id)) * 0.12 : 0;
          dummy.position.set(u.x, groundY + 0.42 + strideBob, u.z);
          dummy.rotation.set(0, u.turretYaw, 0);
          dummy.scale.set(1.18, 1.18, 1.18);
          dummy.updateMatrix();
          this.infantryHulls.setMatrixAt(infIdx, dummy.matrix);
          this.infantryHulls.setColorAt(infIdx, color);
          this.infantryTrims.setMatrixAt(infIdx, dummy.matrix);
          this.infantryTrims.setColorAt(infIdx, this._color.setHex(0x00e5ff));

          // Glowing cyan squad tactical ground halo ring + bright green tactical overhead diamond
          dummy.position.set(u.x, groundY + 0.11, u.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.infantryHalos.setMatrixAt(infIdx, dummy.matrix);

          dummy.position.set(u.x, groundY + 2.38 + Math.sin(elapsed * 3.5 + u.id) * 0.14, u.z);
          dummy.rotation.set(0, elapsed * 2.2, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.infantryDiamonds.setMatrixAt(infIdx, dummy.matrix);
          infIdx++;
        }

        // Selection ring
        if (u.selected && selIdx < MAX_ALL_UNITS) {
          dummy.position.set(u.x, groundY + 0.14, u.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.selectionRings.setMatrixAt(selIdx, dummy.matrix);
          selIdx++;
        }

        // Soft ground-projected headlight pool on combat vehicles (not infantry squads)
        if (headlightsOn && !u.isAir && u.type !== 'infantry_squad' && hlIdx < MAX_ALL_UNITS) {
          dummy.position.set(u.x + Math.sin(u.yaw) * 1.9, groundY + 0.12, u.z + Math.cos(u.yaw) * 1.9);
          dummy.rotation.set(0, u.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.headlights.setMatrixAt(hlIdx, dummy.matrix);
          hlIdx++;
        }

        // Health bars (when damaged or selected)
        if ((u.hp < u.maxHp || u.selected) && hpIdx < MAX_ALL_UNITS) {
          const ratio = Math.max(0.02, u.hp / u.maxHp);
          dummy.position.set(u.x, y + 2.65, u.z);
          dummy.rotation.set(-0.6, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.hpBgs.setMatrixAt(hpIdx, dummy.matrix);

          dummy.position.set(u.x - (1 - ratio) * 1.4, y + 2.66, u.z + 0.01);
          dummy.scale.set(ratio, 1, 1);
          dummy.updateMatrix();
          this.hpFills.setMatrixAt(hpIdx, dummy.matrix);
          this._color.setHex(ratio > 0.5 ? 0x76ff03 : ratio > 0.25 ? 0xffb300 : 0xff3b30);
          this.hpFills.setColorAt(hpIdx, this._color);
          hpIdx++;
        }

        // Veterancy Badges (1-3 stars)
        if (u.stars > 0 && vetIdx < MAX_ALL_UNITS) {
          for (let s = 0; s < u.stars && vetIdx < MAX_ALL_UNITS; s++) {
            const offset = (s - (u.stars - 1) * 0.5) * 0.85;
            dummy.position.set(u.x + offset, y + 3.25, u.z);
            dummy.rotation.set(0, elapsed * 2.8, 0);
            dummy.scale.setScalar(u.stars === 3 ? 1.15 : 0.85);
            dummy.updateMatrix();
            this.vetBadges.setMatrixAt(vetIdx, dummy.matrix);
            this._color.setHex(u.stars === 3 ? 0xffd700 : 0x00e5ff);
            this.vetBadges.setColorAt(vetIdx, this._color);
            vetIdx++;
          }
        }
      }
    }

    const updateCounts = (mesh, count, hasColor = false) => {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (hasColor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    updateCounts(this.tankHulls, tankIdx, true);
    updateCounts(this.tankTurrets, tankIdx, true);
    updateCounts(this.tankBarrels, tankIdx, false);
    updateCounts(this.tankTrims, tankIdx, true);
    updateCounts(this.tankLamps, tankIdx, false);

    updateCounts(this.rocketHulls, rocketIdx, true);
    updateCounts(this.rocketPods, rocketIdx, false);
    updateCounts(this.rocketTrims, rocketIdx, true);

    updateCounts(this.reconHulls, reconIdx, true);
    updateCounts(this.reconTrims, reconIdx, true);

    updateCounts(this.heliHulls, heliIdx, true);
    updateCounts(this.heliRotors, heliIdx, false);
    updateCounts(this.heliTailRotors, heliIdx, false);
    updateCounts(this.heliRotorDiscs, heliIdx, false);
    updateCounts(this.heliTrims, heliIdx, true);

    updateCounts(this.harvesterHulls, harvIdx, true);
    updateCounts(this.harvesterTrims, harvIdx, true);

    updateCounts(this.infantryHulls, infIdx, true);
    updateCounts(this.infantryTrims, infIdx, true);
    updateCounts(this.infantryHalos, infIdx, false);
    updateCounts(this.infantryDiamonds, infIdx, false);

    updateCounts(this.selectionRings, selIdx, false);
    updateCounts(this.headlights, hlIdx, false);
    updateCounts(this.hpBgs, hpIdx, false);
    updateCounts(this.hpFills, hpIdx, true);
    updateCounts(this.vetBadges, vetIdx, true);

    // 3. Elongated Glowing Tracer Projectiles oriented along velocity vector
    let pIdx = 0;
    for (const p of sim.projectiles) {
      if (!p.alive || pIdx >= MAX_PROJECTILES) continue;
      this._dir.set(p.vx, p.vy, p.vz);
      if (this._dir.lengthSq() > 0.001) {
        this._dir.normalize();
        this._quat.setFromUnitVectors(this._up, this._dir);
      } else {
        this._quat.identity();
      }
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(this._quat);
      const lenScale = p.type === 'rocket' ? 1.65 : p.type === 'shell' ? 1.85 : 0.95;
      const thickScale = p.type === 'rocket' ? 1.35 : p.type === 'shell' ? 1.24 : 0.65;
      dummy.scale.set(thickScale, lenScale, thickScale);
      dummy.updateMatrix();
      this.projectiles.setMatrixAt(pIdx, dummy.matrix);
      this._color.setHex(p.colorHex || 0xffbb33).multiplyScalar(1.75);
      this.projectiles.setColorAt(pIdx, this._color);
      pIdx++;

      // Emit soft rocket contrail smoke
      if (p.type === 'rocket' && Math.random() < 0.45) {
        this.spawnSmoke(p.x, p.y, p.z, 1, 0.55, 0.2);
      }
    }
    updateCounts(this.projectiles, pIdx, true);

    // 4. GPU-Billboarded Soft Fireball, Explosion & Spark Particles
    let fxIdx = 0;
    for (const fx of sim.particles) {
      if (!fx.alive || fxIdx >= MAX_PARTICLES) continue;
      const ageNorm = Math.min(1, Math.max(0, fx.age / Math.max(0.01, fx.life)));
      const grow = fx.growRate !== undefined ? fx.growRate : 0.95;
      const sc = Math.max(0.18, fx.size * (0.65 + ageNorm * grow));

      // Quick fiery flash-in, smooth luminous decay
      const fadeIn = Math.min(1, ageNorm * 9.0);
      const fadeOut = Math.pow(1 - ageNorm, 1.25);
      let alpha = fadeIn * fadeOut * 0.95;

      // Softly attenuate particles directly inside FPS camera lens so cockpit stays sharp
      if (fpsUnit) {
        const distFps = Math.hypot(fx.x - fpsUnit.x, fx.z - fpsUnit.z);
        if (distFps < 2.2) alpha *= Math.max(0.15, distFps / 2.2);
      }

      dummy.position.set(fx.x, fx.y, fx.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.particles.setMatrixAt(fxIdx, dummy.matrix);
      this._color.setHex(fx.colorHex || 0xff8822);
      this.particles.setColorAt(fxIdx, this._color);

      this.fireAlphaArr[fxIdx] = alpha;
      this.fireRotArr[fxIdx] = (fx.rot || 0) + fx.age * (fx.rotSpeed || 1.2);
      this.fireAgeArr[fxIdx] = ageNorm;
      fxIdx++;
    }
    updateCounts(this.particles, fxIdx, true);
    this.fireAlphaAttr.needsUpdate = true;
    this.fireRotAttr.needsUpdate = true;
    this.fireAgeAttr.needsUpdate = true;

    // 5. GPU-Billboarded Turbulent Fire-Lit Charcoal Smoke Plumes
    let sIdx = 0;
    for (const s of this.smokePool) {
      if (!s.alive) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.alive = false;
        continue;
      }
      if (sIdx >= MAX_SMOKE) continue;

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      // Gentle atmospheric drag + persistent rising thermal buoyancy
      const drag = Math.max(0.4, 1 - dt * 0.85);
      s.vx *= drag;
      s.vz *= drag;
      s.vy = Math.max(0.75, s.vy * Math.max(0.65, 1 - dt * 0.55));

      const p = Math.min(1, s.age / s.life);
      const sc = s.size * (0.68 + p * 1.95);
      const fadeIn = Math.min(1, p / 0.16);
      const fadeOut = Math.pow(1 - p, 1.38);
      let alpha = fadeIn * fadeOut * s.maxAlpha;

      // Prevent muzzle smoke right on top of the FPS camera from obscuring gunner vision
      if (fpsUnit) {
        const distFps = Math.hypot(s.x - fpsUnit.x, s.z - fpsUnit.z);
        if (distFps < 3.2) alpha *= Math.max(0.08, (distFps - 0.6) / 2.6);
      }

      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(Math.max(0.25, sc));
      dummy.updateMatrix();
      this.smokeMeshes.setMatrixAt(sIdx, dummy.matrix);
      this._color.setHex(s.shade);
      this.smokeMeshes.setColorAt(sIdx, this._color);

      this.smokeAlphaArr[sIdx] = alpha;
      this.smokeRotArr[sIdx] = s.rot + s.age * s.rotSpeed;
      // Warm orange base illumination lingers smoothly near flame base before cooling
      this.smokeHeatArr[sIdx] = s.heat * Math.max(0, 1 - p * 2.1);
      sIdx++;
    }
    updateCounts(this.smokeMeshes, sIdx, true);
    this.smokeAlphaAttr.needsUpdate = true;
    this.smokeRotAttr.needsUpdate = true;
    this.smokeHeatAttr.needsUpdate = true;

    // 6. Dynamic PointLight combat flashes
    for (const slot of this.flashLights) {
      if (!slot.light.visible) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.light.visible = false;
        slot.light.intensity = 0;
      } else {
        const k = 1 - slot.age / slot.duration;
        slot.light.intensity = slot.peak * k * k;
      }
    }

    // 7. Tamed sharp crackling Tesla lightning filaments & shockwaves
    for (let i = this.teslaArcs.length - 1; i >= 0; i--) {
      const arc = this.teslaArcs[i];
      arc.age += dt;
      const lifeFade = Math.max(0, 1 - arc.age / arc.duration);
      const crackle = 0.68 + 0.32 * Math.sin(elapsed * 92 + arc.seed);
      arc.coreMat.opacity = 0.94 * lifeFade * crackle;
      arc.auraMat.opacity = 0.34 * lifeFade * crackle;
      if (arc.age >= arc.duration) {
        this.group.remove(arc.mesh);
        arc.coreMesh.geometry.dispose();
        arc.auraMesh.geometry.dispose();
        arc.coreMat.dispose();
        arc.auraMat.dispose();
        this.teslaArcs.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const t = Math.min(1, sw.age / sw.duration);
      sw.mat.uniforms.uProgress.value = t;
      sw.mesh.scale.setScalar(1 + t * sw.maxScale);
      if (sw.age >= sw.duration) {
        this.group.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }
}
