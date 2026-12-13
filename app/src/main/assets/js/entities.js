// Vasfront 2.0 — UE5-Grade Extruded Hard-Surface Vehicles, Monumental Tesla Coils & GPU Soft Billboard VFX
import * as THREE from 'three';
import { FACTIONS } from './config.js';
import {
  createArmorPBRTextures,
  createConcreteHazardTextures,
  createHeadlightGroundTexture,
  createEnergyBoltMaterial,
  createShockwaveMaterial,
  createSoftSmokeTexture,
  createFireballTexture,
  createRotorBlurTexture,
  createVolumetricBeamMaterial
} from './textures.js';

const MAX_UNITS_PER_TYPE = 90;
const MAX_ALL_UNITS = 240;
const MAX_PROJECTILES = 220;
const MAX_PARTICLES = 560;
const MAX_SMOKE = 340;

// Subtle military steel tint per faction (keeps photorealistic dark gunmetal instead of flat toy colors)
const FACTION_HULL_TINT = {
  iron_red: 0xc2a29b,
  blue_alliance: 0x9cb2c2,
  gold_consortium: 0xc0b28e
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

// 1. HEAVY TANK (Feature Graphic Dual-Barrel Abrams/Mammoth Hybrid, +Z forward)
function buildHeavyTankGeometries() {
  const hullParts = [
    // Beveled sloped futuristic main armored chassis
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
    ], 2.04, { bevel: 0.075, bevelSegs: 2, color: 0xa6b0ba }),

    // Composite upper glacis applique plate + recessed driver periscope prism
    box(1.58, 0.14, 1.12, 0, 0.36, 1.66, 0.22, 0, 0, 0xbec8d2),
    box(0.46, 0.14, 0.26, 0, 0.50, 1.18, 0.12, 0, 0, 0x1d4a63),
    // Front tow shackles
    box(0.14, 0.14, 0.26, -0.62, 0.04, 2.38, 0, 0, 0, 0x4b535c),
    box(0.14, 0.14, 0.26, 0.62, 0.04, 2.38, 0, 0, 0, 0x4b535c),

    // Rear engine deck cooling louver grilles (dark recessed heat vents)
    box(1.52, 0.09, 0.92, 0, 0.68, -1.32, 0, 0, 0, 0x222830),
    box(1.36, 0.11, 0.14, 0, 0.71, -1.04, 0, 0, 0, 0x434c56),
    box(1.36, 0.11, 0.14, 0, 0.71, -1.32, 0, 0, 0, 0x434c56),
    box(1.36, 0.11, 0.14, 0, 0.71, -1.60, 0, 0, 0, 0x434c56),
    // Armored rear exhaust shrouds & twin muffler pipes
    box(0.56, 0.28, 0.36, -0.66, 0.36, -2.18, 0, 0, 0, 0x444c56),
    box(0.56, 0.28, 0.36, 0.66, 0.36, -2.18, 0, 0, 0, 0x444c56),
    cyl(0.11, 0.11, 0.42, 8, -0.66, 0.36, -2.26, Math.PI / 2, 0, 0, 0x1c2026),
    cyl(0.11, 0.11, 0.42, 8, 0.66, 0.36, -2.26, Math.PI / 2, 0, 0, 0x1c2026)
  ];

  // Trapezoidal track sponsons (angled front & rear track slopes) + 12 road wheels + drive sprockets + ERA skirts
  for (const side of [-1, 1]) {
    const sx = side * 1.24;
    // Trapezoidal track belt silhouette (real tank track profile, NOT rectangular box!)
    hullParts.push(
      extrudeSideProfile([
        [-1.62, -0.52],
        [1.68, -0.52],
        [2.24, 0.04],
        [2.02, 0.28],
        [-1.96, 0.30],
        [-2.18, 0.04]
      ], 0.56, { bevel: 0.025, x: sx, color: 0x1f2329 })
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
      ], 0.24, { bevel: 0.045, x: side * 1.54, color: 0x909aa4 })
    );

    // Upper sponson fender top deck
    hullParts.push(box(0.56, 0.12, 4.10, sx, 0.42, 0.02, 0, 0, 0, 0x86909a));
    // Front sloped headlight mudguard fairing
    hullParts.push(box(0.64, 0.22, 0.64, sx, 0.32, 2.12, 0.34, 0, 0, 0x9ba5af));

    // 6 dual road wheels per side (12 total) + steel hubs
    for (let w = 0; w < 6; w++) {
      const wz = -1.45 + w * 0.58;
      hullParts.push(cyl(0.28, 0.28, 0.60, 10, sx, -0.26, wz, 0, 0, Math.PI / 2, 0x3b424b));
      hullParts.push(cyl(0.14, 0.14, 0.64, 8, sx, -0.26, wz, 0, 0, Math.PI / 2, 0x6c7682));
    }
    // Raised front idler wheel & toothed rear drive sprocket
    hullParts.push(cyl(0.24, 0.24, 0.60, 10, sx, 0.04, 1.98, 0, 0, Math.PI / 2, 0x4c545e));
    hullParts.push(cyl(0.12, 0.12, 0.64, 8, sx, 0.04, 1.98, 0, 0, Math.PI / 2, 0x76808a));
    hullParts.push(cyl(0.26, 0.26, 0.60, 10, sx, 0.06, -1.92, 0, 0, Math.PI / 2, 0x454d57));
    hullParts.push(cyl(0.14, 0.14, 0.65, 8, sx, 0.06, -1.92, 0, 0, Math.PI / 2, 0x76808a));

    // 6 heavy ERA reactive armor blocks along each side skirt
    for (let e = 0; e < 6; e++) {
      const ez = -1.62 + e * 0.65;
      hullParts.push(box(0.12, 0.30, 0.56, side * 1.66, 0.24, ez, 0, 0, side * -0.08, 0x77818c));
    }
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
    ], 0.54, { bevel: 0.085, bevelSize: 0.075, bevelSegs: 2, y: 0.24, color: 0xb6c0ca }),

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
    ], 0.16, { bevel: 0.04, y: 0.54, color: 0x9fa9b3 }),

    // Side turret angled ERA cheek blocks
    box(0.16, 0.32, 0.88, -1.16, 0.24, -0.15, 0, 0.06, 0, 0x7f8994),
    box(0.16, 0.32, 0.88, 1.16, 0.24, -0.15, 0, -0.06, 0, 0x7f8994),

    // Rear turret bustle storage rack (armored cage frame + stowage packs)
    box(1.56, 0.07, 0.48, 0, 0.14, -1.78, 0, 0, 0, 0x3b434d),
    box(1.56, 0.07, 0.07, 0, 0.44, -2.00, 0, 0, 0, 0x3b434d),
    box(0.07, 0.34, 0.48, -0.76, 0.29, -1.78, 0, 0, 0, 0x3b434d),
    box(0.07, 0.34, 0.48, 0.76, 0.29, -1.78, 0, 0, 0, 0x3b434d),
    box(0.54, 0.26, 0.34, -0.32, 0.30, -1.76, 0, 0, 0, 0x5c646c),
    box(0.46, 0.24, 0.32, 0.34, 0.29, -1.76, 0, 0, 0, 0x4d565e),

    // Commander cupola + panoramic CITV thermal sight with reflective optic glass
    cyl(0.34, 0.40, 0.22, 10, -0.44, 0.68, -0.18, 0, 0, 0, 0x737d87),
    cyl(0.16, 0.18, 0.28, 8, -0.52, 0.88, 0.24, 0, 0, 0, 0x4b545e),
    box(0.22, 0.16, 0.18, -0.52, 0.90, 0.34, 0, 0, 0, 0x1e5c78),

    // Loader hatch + roof-mounted heavy pintle MG
    cyl(0.26, 0.30, 0.18, 8, 0.46, 0.66, -0.18, 0, 0, 0, 0x626c76),
    box(0.15, 0.22, 0.52, 0.46, 0.84, 0.04, 0, 0, 0, 0x2c333c),
    box(0.14, 0.18, 0.22, 0.60, 0.82, -0.02, 0, 0, 0, 0x4a5248),
    cyl(0.036, 0.044, 1.05, 6, 0.46, 0.86, 0.66, Math.PI / 2, 0, 0, 0x1f242a),

    // Whip radio antenna + armored spring base
    cyl(0.05, 0.06, 0.18, 6, -0.74, 0.68, -1.42, 0, 0, 0, 0x353c44),
    cyl(0.018, 0.032, 2.05, 5, -0.74, 1.68, -1.52, -0.11, 0, 0, 0x474f58),

    // Twin 4-tube smoke grenade discharger banks on angled turret front cheeks
    box(0.22, 0.18, 0.36, -1.06, 0.34, 0.66, -0.32, -0.35, 0, 0x343b44),
    cyl(0.04, 0.04, 0.26, 6, -1.12, 0.42, 0.78, 1.12, -0.35, 0, 0x22272e),
    cyl(0.04, 0.04, 0.26, 6, -1.00, 0.44, 0.84, 1.12, -0.35, 0, 0x22272e),
    box(0.22, 0.18, 0.36, 1.06, 0.34, 0.66, -0.32, 0.35, 0, 0x343b44),
    cyl(0.04, 0.04, 0.26, 6, 1.12, 0.42, 0.78, 1.12, 0.35, 0, 0x22272e),
    cyl(0.04, 0.04, 0.26, 6, 1.00, 0.44, 0.84, 1.12, 0.35, 0, 0x22272e)
  ];

  // Twin parallel heavy 120mm cannon barrels with bore evacuators & slotted multi-baffle muzzle brakes
  const barrelParts = [
    // Bolted armored gun mantlet collar + coaxial MG port
    box(1.14, 0.44, 0.56, 0, 0.0, 1.12, 0, 0, 0, 0x56606b),
    box(0.92, 0.30, 0.34, 0, 0.0, 1.44, 0, 0, 0, 0x3c444e),
    cyl(0.032, 0.032, 0.42, 6, 0, 0.04, 1.56, Math.PI / 2, 0, 0, 0x1d2228)
  ];
  for (const bx of [-0.28, 0.28]) {
    // Tapered heavy cannon barrel + thermal shroud
    barrelParts.push(cyl(0.10, 0.14, 2.75, 10, bx, 0.0, 2.38, Math.PI / 2, 0, 0, 0x4b5560));
    // Stepped bore evacuator (fume extractor) with clamping rings
    barrelParts.push(cyl(0.17, 0.17, 0.56, 10, bx, 0.0, 2.22, Math.PI / 2, 0, 0, 0x6b7682));
    barrelParts.push(cyl(0.185, 0.185, 0.07, 10, bx, 0.0, 1.94, Math.PI / 2, 0, 0, 0x3a424c));
    barrelParts.push(cyl(0.185, 0.185, 0.07, 10, bx, 0.0, 2.50, Math.PI / 2, 0, 0, 0x3a424c));
    // Slotted heavy muzzle brake (upper/lower plates + dual blast baffle dividers)
    barrelParts.push(box(0.28, 0.07, 0.48, bx, 0.10, 3.74, 0, 0, 0, 0x2c333b));
    barrelParts.push(box(0.28, 0.07, 0.48, bx, -0.10, 3.74, 0, 0, 0, 0x2c333b));
    barrelParts.push(box(0.28, 0.24, 0.08, bx, 0.0, 3.56, 0, 0, 0, 0x3a424c));
    barrelParts.push(box(0.28, 0.24, 0.08, bx, 0.0, 3.76, 0, 0, 0, 0x3a424c));
    barrelParts.push(box(0.28, 0.24, 0.08, bx, 0.0, 3.96, 0, 0, 0, 0x242a32));
    barrelParts.push(cyl(0.085, 0.085, 0.50, 8, bx, 0.0, 3.74, Math.PI / 2, 0, 0, 0x161a20));
  }

  // Emissive tactical faction trim (signature Feature Graphic side glowing cross + front hull accents!)
  const trimParts = [
    // Left side glowing tactical LED cross (+)
    box(0.05, 0.07, 1.16, -1.76, 0.24, 0.20, 0, 0, 0, 0xffffff),
    box(0.05, 0.44, 0.07, -1.76, 0.24, 0.20, 0, 0, 0, 0xffffff),
    // Right side glowing tactical LED cross (+)
    box(0.05, 0.07, 1.16, 1.76, 0.24, 0.20, 0, 0, 0, 0xffffff),
    box(0.05, 0.44, 0.07, 1.76, 0.24, 0.20, 0, 0, 0, 0xffffff),
    // Front glacis tactical light bar
    box(1.16, 0.055, 0.09, 0, 0.51, 1.48, 0, 0, 0, 0xffffff)
  ];

  // Crisp twin dual-pod front LED headlights (Feature Graphic look) + red rear taillights
  const lampParts = [
    box(0.14, 0.10, 0.07, -1.34, 0.28, 2.47, 0, 0, 0, 0xfff6dc),
    box(0.14, 0.10, 0.07, -1.14, 0.28, 2.47, 0, 0, 0, 0xfff6dc),
    box(0.14, 0.10, 0.07, 1.14, 0.28, 2.47, 0, 0, 0, 0xfff6dc),
    box(0.14, 0.10, 0.07, 1.34, 0.28, 2.47, 0, 0, 0, 0xfff6dc),
    // Rear red tail markers
    box(0.24, 0.09, 0.07, -1.14, 0.34, -2.26, 0, 0, 0, 0xff453a),
    box(0.24, 0.09, 0.07, 1.14, 0.34, -2.26, 0, 0, 0, 0xff453a)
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

// GPU Camera-Facing Soft Billowing Smoke Billboard ShaderMaterial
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
          vColor = vec3(0.22, 0.24, 0.27);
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
        float softEdge = smoothstep(0.50, 0.16, r);
        float alpha = tex.a * softEdge * vAlpha;
        if (alpha < 0.006) discard;

        // Soft volumetric sky-top lighting vs shadowed smoke belly
        float topShade = 0.58 + 0.52 * clamp(vUv.y, 0.0, 1.0);
        vec3 smokeCol = vColor * tex.rgb * topShade;

        // Warm backlit fireball glow inside fresh mushroom explosion smoke plumes
        float coreGlow = smoothstep(0.44, 0.04, r) * vHeat;
        smokeCol += vec3(1.38, 0.50, 0.10) * coreGlow * 0.85;

        gl_FragColor = vec4(smokeCol, alpha);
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

    this.headlightGroundTex = createHeadlightGroundTexture();
    this.rotorBlurTex = createRotorBlurTexture();
    this.fireballTex = createFireballTexture();
    this.softSmokeTex = createSoftSmokeTexture();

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
      color: 0x262e38,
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

    this.unitWeaponMat = new THREE.MeshStandardMaterial({
      map: baseArmor.map,
      normalMap: baseArmor.normalMap,
      roughnessMap: baseArmor.roughnessMap,
      metalnessMap: baseArmor.metalnessMap,
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.86
    });

    this.trimMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false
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

    this.tankHulls = this._makeInstanced(tankG.hull, this.unitHullMat, MAX_UNITS_PER_TYPE);
    this.tankTurrets = this._makeInstanced(tankG.turret, this.unitHullMat, MAX_UNITS_PER_TYPE);
    this.tankBarrels = this._makeInstanced(tankG.barrel, this.unitWeaponMat, MAX_UNITS_PER_TYPE);
    this.tankTrims = this._makeInstanced(tankG.trim, this.trimMat, MAX_UNITS_PER_TYPE, false, false);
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

    // GPU Camera-Facing Soft Billowing Smoke Plumes (ZERO polygonal spheres in FPS/RTS!)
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

    const smokeMat = createSmokeBillboardMaterial(this.softSmokeTex);
    this.smokeMeshes = this._makeInstanced(smokeGeo, smokeMat, MAX_SMOKE, false, false);
    this.smokeMeshes.renderOrder = 2;
    this.smokeMeshes.setColorAt(0, new THREE.Color(0x3a4048));

    this.smokePool = Array.from({ length: MAX_SMOKE }, () => ({
      alive: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      age: 0, life: 1.8, size: 1.6,
      rot: 0, rotSpeed: 0,
      heat: 0, shade: 0x383e46, maxAlpha: 0.58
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
    for (let i = 0; i < count; i++) {
      const s = this.smokePool[this.smokeCursor];
      this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
      s.alive = true;
      s.x = x + (Math.random() - 0.5) * 1.6 * scale;
      s.y = y + Math.random() * 0.9 * scale;
      s.z = z + (Math.random() - 0.5) * 1.6 * scale;
      s.vx = (Math.random() - 0.5) * 2.4 * Math.min(1.8, scale);
      s.vy = (2.1 + Math.random() * 3.1) * Math.min(1.65, Math.max(0.7, scale));
      s.vz = (Math.random() - 0.5) * 2.4 * Math.min(1.8, scale);
      s.age = 0;
      s.life = (1.35 + Math.random() * 1.35) * Math.min(1.45, Math.max(0.75, scale * 0.85));
      s.size = (1.55 + Math.random() * 1.35) * scale;
      s.rot = Math.random() * Math.PI * 2;
      s.rotSpeed = (Math.random() - 0.5) * 0.95;
      s.heat = baseHeat * (0.65 + Math.random() * 0.55);
      // Darker soot-charcoal for heavy explosions, lighter grey for muzzle/rocket wisps
      s.shade = baseHeat > 0.35
        ? (Math.random() > 0.45 ? 0x26292e : 0x34373c)
        : (Math.random() > 0.5 ? 0x454c54 : 0x373d45);
      s.maxAlpha = baseHeat > 0.35 ? 0.68 : 0.44;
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

  _createBuildingMesh(b) {
    const g = new THREE.Group();
    const f = FACTIONS[b.faction];
    const armorMat = this.factionMaterials[b.faction] || this.concreteMat;
    const glowMat = new THREE.MeshBasicMaterial({ color: f.colorInt });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x00d8f0,
      emissive: 0x00e5ff,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.3
    });
    const warmGlow = new THREE.MeshStandardMaterial({
      color: 0xd98a18,
      emissive: 0xff9810,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.2
    });

    if (b.type === 'hq') {
      // Fortified multi-tier command citadel
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.5, 9.8), this.concreteMat);
      plinth.position.y = 0.75;
      const lowerBunker = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.1, 8.2), armorMat);
      lowerBunker.position.y = 2.4;
      const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.8, 5.8), this.darkSteelMat);
      upperDeck.position.y = 4.2;

      // Glowing command slit windows
      const winF = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.36, 5.95), cyanGlow);
      winF.position.y = 4.2;
      const winS = new THREE.Mesh(new THREE.BoxGeometry(5.95, 0.36, 4.6), cyanGlow);
      winS.position.y = 4.2;

      // Corner armored buttresses
      for (const sx of [-3.9, 3.9]) {
        for (const sz of [-3.9, 3.9]) {
          const butt = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.2, 1.3), this.darkSteelMat);
          butt.position.set(sx, 2.0, sz);
          g.add(butt);
        }
      }

      // Rotating radar comms mast + dish
      const tower = new THREE.Group();
      tower.position.set(-1.6, 5.2, -1.4);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 2.6, 8), this.darkSteelMat);
      mast.position.y = 1.3;
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.25, 0.6, 12, 1, true), armorMat);
      dish.rotation.z = Math.PI * 0.36;
      dish.position.set(0.35, 2.55, 0);
      const feed = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), cyanGlow);
      feed.position.set(0.9, 2.75, 0);
      tower.add(mast, dish, feed);
      g.userData.radarTower = tower;

      // Faction perimeter LED trim & rooftop helipad ring
      const hRing = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.65, 20), warmGlow);
      hRing.rotation.x = -Math.PI / 2;
      hRing.position.set(1.4, 5.13, 1.4);
      const factionStrip = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.24, 8.5), glowMat);
      factionStrip.position.y = 1.55;

      g.add(plinth, lowerBunker, upperDeck, winF, winS, tower, hRing, factionStrip);
    } else if (b.type === 'power') {
      // Twin hyperbolic cooling towers + central glowing fusion reactor core
      const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.1, 6.0), this.concreteMat);
      base.position.y = 0.55;

      for (const tx of [-1.65, 1.65]) {
        const lowerT = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.55, 2.8, 14), armorMat);
        lowerT.position.set(tx, 2.45, -0.4);
        const upperT = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.02, 1.85, 14), armorMat);
        upperT.position.set(tx, 4.75, -0.4);
        const collar = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.12, 8, 16), this.darkSteelMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(tx, 5.65, -0.4);
        const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.08, 6, 16), cyanGlow);
        rimGlow.rotation.x = Math.PI / 2;
        rimGlow.position.set(tx, 3.85, -0.4);
        g.add(lowerT, upperT, collar, rimGlow);
      }

      const turbineHouse = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 2.6), this.darkSteelMat);
      turbineHouse.position.set(0, 2.0, 1.45);
      const coreTube = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 3.4, 12), cyanGlow);
      coreTube.position.set(0, 2.85, 1.45);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.2, 0.2), glowMat);
      strip.position.set(0, 1.15, 2.95);
      g.add(base, turbineHouse, coreTube, strip);
    } else if (b.type === 'refinery') {
      // Industrial ore smelter, twin storage silos, pipe bridge & docking bay
      const pad = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.0, 8.2), this.concreteMat);
      pad.position.y = 0.5;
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

      const smelter = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.6, 3.2), this.darkSteelMat);
      smelter.position.set(0, 2.1, 1.85);
      const furnaceGlow = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.72, 0.3), warmGlow);
      furnaceGlow.position.set(0, 2.2, 3.45);
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 4.2, 10), this.darkSteelMat);
      chimney.position.set(3.2, 4.4, -2.2);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.22, 0.22), glowMat);
      strip.position.set(0, 3.35, 3.45);
      g.add(pad, pipeBridge, smelter, furnaceGlow, chimney, strip);
    } else if (b.type === 'factory') {
      // Heavy War Factory armored assembly hangar + gantry crane + open bay
      const pad = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.1, 8.8), this.concreteMat);
      pad.position.y = 0.55;
      const wallL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.6, 6.8), armorMat);
      wallL.position.set(-3.1, 2.8, -0.4);
      const wallR = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.6, 6.8), armorMat);
      wallR.position.set(3.1, 2.8, -0.4);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.6, 1.6), armorMat);
      backWall.position.set(0, 2.8, -3.1);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.75, 7.2), this.darkSteelMat);
      roof.position.set(0, 4.85, -0.4);

      // Rooftop gantry crane rails & bridge
      const gantry = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.55, 0.9), this.darkSteelMat);
      gantry.position.set(0, 5.65, 1.2);
      // Warm interior assembly bay glow
      const bayLight = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.6), warmGlow);
      bayLight.position.set(0, 2.35, -2.25);
      const gateStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 0.28), glowMat);
      gateStrip.position.set(0, 4.5, 3.25);
      g.add(pad, wallL, wallR, backWall, roof, gantry, bayLight, gateStrip);
    } else if (b.type === 'tesla') {
      // MONUMENTAL TESLA COIL (Feature Graphic Icon: 5 Tiered Rings, Internal Plasma Arcs, Twin Corona & Volumetric Searchlight!)
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 3.15, 1.65, 8), this.concreteMat);
      plinth.position.y = 0.82;
      const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.48, 0.65, 8), this.darkSteelMat);
      upperPlinth.position.y = 1.92;

      // 4 heavy angled steel buttress legs with bolted reinforcement ribs
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 3.65, 1.02), this.darkSteelMat);
        leg.position.set(Math.cos(ang) * 1.62, 2.25, Math.sin(ang) * 1.62);
        leg.rotation.y = -ang;
        leg.rotation.z = 0.36;
        g.add(leg);
      }

      // Tapered armored conductor core spire
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.15, 7.95, 12), armorMat);
      spire.position.y = 5.15;
      g.add(plinth, upperPlinth, spire);

      // 5 tiered copper/steel induction rings + glowing cyan insulator coils
      const coilHeights = [2.85, 4.15, 5.45, 6.72, 7.95];
      const coilRadii = [1.82, 1.60, 1.38, 1.16, 0.94];
      coilHeights.forEach((cy, idx) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(coilRadii[idx], 0.16, 10, 22), this.copperMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = cy;

        const steelClamp = new THREE.Mesh(new THREE.TorusGeometry(coilRadii[idx] * 0.94, 0.06, 8, 22), this.darkSteelMat);
        steelClamp.rotation.x = Math.PI / 2;
        steelClamp.position.y = cy - 0.14;

        const glowRing = new THREE.Mesh(new THREE.TorusGeometry(coilRadii[idx] * 0.82, 0.075, 8, 22), cyanGlow);
        glowRing.rotation.x = Math.PI / 2;
        glowRing.position.y = cy + 0.34;

        g.add(ring, steelClamp, glowRing);
      });

      // Internal glowing vertical plasma arcs crackling up through the 5 induction rings!
      const internalArcMat = createEnergyBoltMaterial(0x38f2ff);
      const internalArcsGroup = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI;
        const arcRibbon = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 6.45, 1, 8), internalArcMat);
        arcRibbon.position.y = 5.55;
        arcRibbon.rotation.y = ang;
        arcRibbon.userData.noShadow = true;
        internalArcsGroup.add(arcRibbon);
      }
      g.add(internalArcsGroup);
      g.userData.internalArcMat = internalArcMat;
      g.userData.internalArcsGroup = internalArcsGroup;

      // Top high-voltage chrome & plasma sphere + spinning twin orthogonal corona rings
      const orbGroup = new THREE.Group();
      orbGroup.position.y = 9.45;
      const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.88, 16, 16), this.chromeMat);
      const auraOrb = new THREE.Mesh(
        new THREE.SphereGeometry(1.16, 14, 14),
        new THREE.MeshBasicMaterial({
          color: 0x38f2ff,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      auraOrb.userData.noShadow = true;

      const corona1 = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.055, 6, 22), cyanGlow);
      corona1.userData.noShadow = true;
      const corona2 = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.05, 6, 22), cyanGlow);
      corona2.rotation.x = Math.PI / 2;
      corona2.userData.noShadow = true;
      orbGroup.add(coreOrb, auraOrb, corona1, corona2);

      // Base flank tactical searchlight housing + upward volumetric spotlight beam (Feature Graphic god-rays!)
      const spotPivot = new THREE.Group();
      spotPivot.position.set(2.15, 1.42, 1.35);
      spotPivot.rotation.y = 0.65;

      const spotHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.55, 10), this.darkSteelMat);
      spotHousing.rotation.z = -0.46;
      const spotLens = new THREE.Mesh(new THREE.CircleGeometry(0.26, 12), cyanGlow);
      spotLens.position.set(0.14, 0.25, 0);
      spotLens.rotation.x = -Math.PI / 2;
      spotLens.rotation.y = 0.46;
      spotLens.userData.noShadow = true;

      const beamMat = createVolumetricBeamMaterial(0x70d6ff, 0.14);
      const beamGeo = new THREE.CylinderGeometry(3.2, 0.30, 23.0, 16, 1, true);
      beamGeo.translate(0, 11.5, 0);
      const spotBeam = new THREE.Mesh(beamGeo, beamMat);
      spotBeam.rotation.z = -0.46;
      spotBeam.position.set(0.10, 0.18, 0);
      spotBeam.userData.noShadow = true;
      spotBeam.renderOrder = 2;

      spotPivot.add(spotHousing, spotLens, spotBeam);
      g.add(spotPivot);

      const factionCollar = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.64, 0.24, 8), glowMat);
      factionCollar.position.y = 1.66;

      g.userData.teslaOrb = orbGroup;
      g.userData.corona1 = corona1;
      g.userData.corona2 = corona2;
      g.userData.spotPivot = spotPivot;
      g.userData.spotBeamMat = beamMat;
      g.add(orbGroup, factionCollar);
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

  spawnTeslaBolt(x1, y1, z1, x2, y2, z2, colorHex = 0x00e5ff, duration = 0.28) {
    const start = new THREE.Vector3(x1, y1, z1);
    const end = new THREE.Vector3(x2, y2, z2);
    const dist = Math.max(0.5, start.distanceTo(end));

    // Crossed X-planes so lightning looks thick & electric from EVERY camera angle (RTS & FPS!)
    const width = Math.min(2.6, Math.max(1.1, dist * 0.09));
    const g1 = new THREE.PlaneGeometry(width, dist, 1, 10);
    const g2 = new THREE.PlaneGeometry(width, dist, 1, 10);
    g2.rotateY(Math.PI / 2);
    const merged = mergeColoredParts([{ geo: g1 }, { geo: g2 }]);

    const mat = createEnergyBoltMaterial(colorHex);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    mesh.rotateX(Math.PI / 2);
    this.group.add(mesh);
    this.teslaArcs.push({ mesh, mat, age: 0, duration });

    this.spawnFlashLight(x2, y2 + 1.2, z2, colorHex, 14, Math.min(0.32, duration), 30);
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

    // 1. Buildings sync + live Tesla internal plasma arcs, twin corona & volumetric spotlight beams!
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
      if (mesh.userData.teslaOrb) {
        const s = b.powered ? 0.94 + Math.sin(elapsed * 9 + b.id) * 0.12 : 0.50;
        mesh.userData.teslaOrb.scale.setScalar(s);
        mesh.userData.teslaOrb.rotation.y += dt * 2.8;
        if (mesh.userData.corona1) {
          mesh.userData.corona1.rotation.x += dt * (b.powered ? 5.2 : 0.8);
          mesh.userData.corona1.rotation.y += dt * (b.powered ? 3.4 : 0.5);
        }
        if (mesh.userData.corona2) {
          mesh.userData.corona2.rotation.z -= dt * (b.powered ? 6.1 : 0.9);
          mesh.userData.corona2.rotation.y -= dt * (b.powered ? 2.6 : 0.4);
        }
        if (mesh.userData.internalArcMat?.uniforms) {
          mesh.userData.internalArcMat.uniforms.uTime.value = elapsed + b.id * 1.7;
          mesh.userData.internalArcMat.uniforms.uAlpha.value = b.powered
            ? 0.58 + 0.28 * Math.sin(elapsed * 14 + b.id)
            : 0.0;
        }
        if (mesh.userData.internalArcsGroup) {
          mesh.userData.internalArcsGroup.visible = b.powered;
          mesh.userData.internalArcsGroup.rotation.y += dt * 1.6;
        }
        if (mesh.userData.spotPivot) {
          mesh.userData.spotPivot.rotation.y = 0.65 + Math.sin(elapsed * 0.42 + b.id * 1.9) * 0.45;
        }
        if (mesh.userData.spotBeamMat?.uniforms) {
          if (mesh.userData.spotBeamMat.uniforms.uTime) {
            mesh.userData.spotBeamMat.uniforms.uTime.value = elapsed;
          }
          if (mesh.userData.spotBeamMat.uniforms.uOpacity) {
            mesh.userData.spotBeamMat.uniforms.uOpacity.value = b.powered ? 0.14 : 0.02;
          }
        }
        if (b.powered) activeTeslas.push(b);
      }
      if (b.shieldTimer > 0) {
        mesh.scale.setScalar(1.0 + Math.sin(elapsed * 10) * 0.015);
      } else {
        mesh.scale.setScalar(1);
      }
    }

    // Periodic ambient arc between nearby friendly Tesla Towers (signature Feature Graphic look!)
    this.ambientArcTimer += dt;
    if (this.ambientArcTimer >= 0.42 && activeTeslas.length >= 2) {
      this.ambientArcTimer = 0;
      for (let i = 0; i < activeTeslas.length; i++) {
        const a = activeTeslas[i];
        for (let j = i + 1; j < activeTeslas.length; j++) {
          const b = activeTeslas[j];
          if (a.faction !== b.faction) continue;
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d < 36) {
            const ya = this.world.getHeightAt(a.x, a.z) + 9.45;
            const yb = this.world.getHeightAt(b.x, b.z) + 9.45;
            this.spawnTeslaBolt(a.x, ya, a.z, b.x, yb, b.z, 0x38f2ff, 0.36);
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

    // Determine FPS vehicle position so nearby units never clip into FPS cockpit lens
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
    let selIdx = 0;
    let hlIdx = 0;
    let hpIdx = 0;
    let vetIdx = 0;

    for (const u of sim.units) {
      if (!u.alive) continue;

      const factionBright = FACTIONS[u.faction]?.colorInt ?? 0xffffff;
      const hullTint = FACTION_HULL_TINT[u.faction] ?? 0xb8c0c8;
      color.setHex(hullTint);
      if (u.shieldTimer > 0) color.lerp(this._shieldLerp, 0.45);

      const groundY = this.world.getHeightAt(u.x, u.z);
      const y = u.isAir ? groundY + u.altitude + Math.sin(elapsed * 4.5 + u.id) * 0.35 : groundY + 0.56;

      // Subtle rising dark engine-damage smoke on heavily damaged vehicles
      if (!u.isAir && u.hp < u.maxHp * 0.36 && Math.random() < dt * 2.2) {
        if (!fpsUnit || u.id !== fpsUnit.id) {
          this.spawnSmoke(u.x, y + 0.9, u.z, 1, 0.65, 0.3);
        }
      }

      // Hide driven vehicle AND any unit overlapping directly inside the FPS camera near-zone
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

          // Main 4-blade rotor + textured motion-blur rotor disc aligned with tilted mast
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

          // Spinning 4-blade tail rotor aligned on the swept vertical tail fin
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

        // Soft ground-projected headlight pool at night/rain only
        if (headlightsOn && !u.isAir && hlIdx < MAX_ALL_UNITS) {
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
      const lenScale = p.type === 'rocket' ? 1.55 : p.type === 'shell' ? 1.3 : 0.9;
      const thickScale = p.type === 'rocket' ? 1.35 : p.type === 'shell' ? 1.15 : 0.65;
      dummy.scale.set(thickScale, lenScale, thickScale);
      dummy.updateMatrix();
      this.projectiles.setMatrixAt(pIdx, dummy.matrix);
      this._color.setHex(p.colorHex || 0xffbb33).multiplyScalar(1.65);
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

    // 5. GPU-Billboarded Soft Billowing Battlefield Smoke Plumes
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
      // Backlit fiery glow fades smoothly as the mushroom smoke cloud rises and cools
      this.smokeHeatArr[sIdx] = s.heat * Math.max(0, 1 - p * 2.6);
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

    // 7. Tesla lightning arcs & shockwaves
    for (let i = this.teslaArcs.length - 1; i >= 0; i--) {
      const arc = this.teslaArcs[i];
      arc.age += dt;
      arc.mat.uniforms.uTime.value = elapsed;
      arc.mat.uniforms.uAlpha.value = Math.max(0, 1 - arc.age / arc.duration);
      if (arc.age >= arc.duration) {
        this.group.remove(arc.mesh);
        arc.mesh.geometry.dispose();
        arc.mat.dispose();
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
