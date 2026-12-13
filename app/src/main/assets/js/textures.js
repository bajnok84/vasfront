// Vasfront 2.0 — UE5-Grade Procedural PBR Texture Generator & Custom GLSL Shaders
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Fast Deterministic Integer Hash, Periodic Noise, Voronoi & Packed Pixel Utils
// ---------------------------------------------------------------------------

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 4;

// Reusable 512x512 height scratch buffer eliminates GC churn during boot
const _scratchHeights = new Float32Array(512 * 512);

// Precomputed 1D bilinear lookup tables (zero division/masking per pixel in 512x512 & 256x256 loops)
const _lut128to512 = (() => {
  const i0 = new Int32Array(512);
  const i1 = new Int32Array(512);
  const t = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    const s = i >> 2;
    i0[i] = s & 127;
    i1[i] = (s + 1) & 127;
    t[i] = (i & 3) * 0.25;
  }
  return { i0, i1, t };
})();

const _lut64to256 = (() => {
  const i0 = new Int32Array(256);
  const i1 = new Int32Array(256);
  const t = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const s = i >> 2;
    i0[i] = s & 63;
    i1[i] = (s + 1) & 63;
    t[i] = (i & 3) * 0.25;
  }
  return { i0, i1, t };
})();

function hash2i(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0x7fffffff) * 4.656612875245797e-10;
}

function parseHexColor(hex, fallback = [72, 80, 90]) {
  if (typeof hex !== 'string') return fallback;
  let h = hex.trim();
  if (h.startsWith('#')) h = h.slice(1);
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16) || fallback[0],
      parseInt(h[1] + h[1], 16) || fallback[1],
      parseInt(h[2] + h[2], 16) || fallback[2]
    ];
  }
  if (h.length >= 6) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return fallback;
}

// Fast seamlessly tileable multi-octave value noise field (quintic C2 interpolation)
function buildPeriodicNoiseField(size, baseFreq = 4, octaves = 4, seed = 0, persistence = 0.5) {
  const out = new Float32Array(size * size);
  const ix0 = new Int32Array(size);
  const ix1 = new Int32Array(size);
  const ux = new Float32Array(size);

  let amp = 1.0;
  let norm = 0.0;
  let freq = baseFreq;

  for (let o = 0; o < octaves; o++) {
    const grid = new Float32Array(freq * freq);
    const oSeed = seed + o * 97 + 13;
    for (let gy = 0; gy < freq; gy++) {
      const row = gy * freq;
      for (let gx = 0; gx < freq; gx++) {
        grid[row + gx] = hash2i(gx, gy, oSeed);
      }
    }

    const scale = freq / size;
    for (let i = 0; i < size; i++) {
      const f = i * scale;
      const i0 = f | 0;
      const t = f - i0;
      ix0[i] = i0 % freq;
      ix1[i] = (i0 + 1) % freq;
      ux[i] = t * t * t * (t * (t * 6 - 15) + 10);
    }

    for (let y = 0; y < size; y++) {
      const r0 = ix0[y] * freq;
      const r1 = ix1[y] * freq;
      const vy = ux[y];
      const rowOff = y * size;
      for (let x = 0; x < size; x++) {
        const x0 = ix0[x];
        const x1 = ix1[x];
        const vx = ux[x];
        const a = grid[r0 + x0];
        const b = grid[r0 + x1];
        const c = grid[r1 + x0];
        const d = grid[r1 + x1];
        const ab = a + (b - a) * vx;
        out[rowOff + x] += (ab + (c + (d - c) * vx - ab) * vy) * amp;
      }
    }

    norm += amp;
    amp *= persistence;
    freq *= 2;
  }

  const invNorm = 1.0 / norm;
  for (let i = 0; i < out.length; i++) out[i] *= invNorm;
  return out;
}

// Fast branchless tileable Voronoi F2-F1 edge distance field (pre-padded periodic lattice)
function buildTileableVoronoiEdge(size, cells, seed = 0) {
  const pad = cells + 2;
  const px = new Float32Array(pad * pad);
  const py = new Float32Array(pad * pad);

  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const rx = 0.14 + hash2i(cx, cy, seed + 17) * 0.72;
      const ry = 0.14 + hash2i(cx, cy, seed + 53) * 0.72;
      for (let wy = -1; wy <= 1; wy++) {
        const pyIdx = cy + 1 + wy * cells;
        if (pyIdx < 0 || pyIdx >= pad) continue;
        for (let wx = -1; wx <= 1; wx++) {
          const pxIdx = cx + 1 + wx * cells;
          if (pxIdx < 0 || pxIdx >= pad) continue;
          const idx = pyIdx * pad + pxIdx;
          px[idx] = cx + wx * cells + rx;
          py[idx] = cy + wy * cells + ry;
        }
      }
    }
  }

  const out = new Float32Array(size * size);
  const scale = cells / size;

  for (let y = 0; y < size; y++) {
    const fy = y * scale;
    const cy1 = (fy | 0) + 1;
    const rA = (cy1 - 1) * pad;
    const rB = cy1 * pad;
    const rC = (cy1 + 1) * pad;
    const rowOff = y * size;

    for (let x = 0; x < size; x++) {
      const fx = x * scale;
      const cx1 = (fx | 0) + 1;
      let d1 = 99.0;
      let d2 = 99.0;

      for (let row = 0; row < 3; row++) {
        const base = (row === 0 ? rA : row === 1 ? rB : rC) + cx1 - 1;
        for (let ox = 0; ox < 3; ox++) {
          const idx = base + ox;
          const dx = px[idx] - fx;
          const dy = py[idx] - fy;
          const dist2 = dx * dx + dy * dy;
          if (dist2 < d1) {
            d2 = d1;
            d1 = dist2;
          } else if (dist2 < d2) {
            d2 = dist2;
          }
        }
      }
      out[rowOff + x] = Math.sqrt(d2) - Math.sqrt(d1);
    }
  }
  return out;
}

function createCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

// Fast central-difference tangent-space normal map (OpenGL +Y up for Three.js flipY=true)
function heightToNormalCanvas(heightData, size, strength = 3.2) {
  const c = createCanvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const u32 = IS_LITTLE_ENDIAN ? new Uint32Array(img.data.buffer) : null;
  const d = img.data;
  const mask = size - 1;
  const s = strength * 2.4;

  for (let y = 0; y < size; y++) {
    const rowM = ((y - 1) & mask) * size;
    const row0 = y * size;
    const rowP = ((y + 1) & mask) * size;

    for (let x = 0; x < size; x++) {
      const dx = (heightData[row0 + ((x + 1) & mask)] - heightData[row0 + ((x - 1) & mask)]) * s;
      const dy = (heightData[rowP + x] - heightData[rowM + x]) * s;
      const inv = 127.5 / Math.sqrt(dx * dx + dy * dy + 1.0);
      let r = (-dx * inv + 128.0) | 0;
      let g = (dy * inv + 128.0) | 0;
      let b = (inv + 128.0) | 0;
      if (r < 0) r = 0; else if (r > 255) r = 255;
      if (g < 0) g = 0; else if (g > 255) g = 255;
      if (b < 0) b = 0; else if (b > 255) b = 255;
      if (u32) {
        u32[row0 + x] = 0xff000000 | (b << 16) | (g << 8) | r;
      } else {
        const p = (row0 + x) << 2;
        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeTexture(canvas, srgb = false, repeat = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSpriteTexture(canvas, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Canvas caches so repeat calls (terrain skirt, rocks, multi-faction armor) return in <1ms
const _cache = {
  terrain: null,
  basePad: null,
  armorShared: null,
  armorByKey: new Map(),
  concrete: null,
  crater: null,
  headlight: null,
  muzzleFlash: null,
  softSmoke: null,
  fireball: null,
  rotorBlur: null,
  oreGlow: null,
  rock: null
};

// ---------------------------------------------------------------------------
// 1. War-Torn Wet Earth & Mud Puddle Terrain PBR (512x512)
// ---------------------------------------------------------------------------

export function createTerrainPBRTextures(repeat = 22) {
  if (!_cache.terrain) {
    const size = 512;
    const albedoC = createCanvas(size);
    const roughC = createCanvas(size);
    const aCtx = albedoC.getContext('2d');
    const rCtx = roughC.getContext('2d');
    const aImg = aCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const aU32 = IS_LITTLE_ENDIAN ? new Uint32Array(aImg.data.buffer) : null;
    const rU32 = IS_LITTLE_ENDIAN ? new Uint32Array(rImg.data.buffer) : null;
    const aData = aImg.data;
    const rData = rImg.data;
    const heights = _scratchHeights;

    const macro = buildPeriodicNoiseField(128, 4, 4, 101, 0.54);
    const detail = buildPeriodicNoiseField(128, 16, 3, 211, 0.52);
    const cracks = buildTileableVoronoiEdge(128, 12, 409);
    const { i0: lx0, i1: lx1, t: ltx } = _lut128to512;

    for (let y = 0; y < size; y++) {
      const rowOff = y << 9;
      const pyHalf = y >> 1;
      const r0 = lx0[y] << 7;
      const r1 = lx1[y] << 7;
      const ty = ltx[y];

      for (let x = 0; x < size; x++) {
        const idx = rowOff + x;
        const x0 = lx0[x];
        const x1 = lx1[x];
        const tx = ltx[x];

        const m0 = macro[r0 + x0] + (macro[r0 + x1] - macro[r0 + x0]) * tx;
        const m = m0 + (macro[r1 + x0] + (macro[r1 + x1] - macro[r1 + x0]) * tx - m0) * ty;

        const d0 = detail[r0 + x0] + (detail[r0 + x1] - detail[r0 + x0]) * tx;
        const dt = d0 + (detail[r1 + x0] + (detail[r1 + x1] - detail[r1 + x0]) * tx - d0) * ty;

        const c0 = cracks[r0 + x0] + (cracks[r0 + x1] - cracks[r0 + x0]) * tx;
        const ck = c0 + (cracks[r1 + x0] + (cracks[r1 + x1] - cracks[r1 + x0]) * tx - c0) * ty;

        // SMI-safe integer micro-grit & pebble hash (zero heap boxing!)
        let h1 = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 442913;
        h1 = Math.imul(h1 ^ (h1 >>> 13), 1274126177);
        const fineGrit = ((h1 ^ (h1 >>> 16)) & 1023) * 0.0009775171;

        let h2 = Math.imul(x >> 1, 374761393) + Math.imul(pyHalf, 668265263) + 751621;
        h2 = Math.imul(h2 ^ (h2 >>> 13), 1274126177);
        const pebbleSeed = ((h2 ^ (h2 >>> 16)) & 1023) * 0.0009775171;

        // Wet mud puddle basins & damp collar (inlined smoothstep)
        const basin = m + (dt - 0.5) * 0.14;
        let tp = (basin - 0.24) * 7.6923;
        tp = tp <= 0 ? 0 : tp >= 1 ? 1 : tp * tp * (3 - 2 * tp);
        const puddle = 1.0 - tp;

        let td = (basin - 0.32) * 5.5556;
        td = td <= 0 ? 0 : td >= 1 ? 1 : td * td * (3 - 2 * td);
        const dampHalo = 1.0 - td;

        let tz = (m - 0.46) * 4.5455;
        tz = tz <= 0 ? 0 : tz >= 1 ? 1 : tz * tz * (3 - 2 * tz);

        let tc = (ck - 0.015) * 12.5;
        tc = tc <= 0 ? 0 : tc >= 1 ? 1 : tc * tc * (3 - 2 * tc);
        const crackLine = (1.0 - tc) * tz;

        const pebble = pebbleSeed > 0.905 ? (pebbleSeed - 0.905) * 7.2 * (1.0 - puddle * 0.85) : 0.0;

        // Subtle damp hollows without repeating deep stamped dimples per tile
        let hh = (m * 0.52 + dt * 0.30 + pebble * 0.24 - crackLine * 0.22 + (fineGrit - 0.5) * 0.085) * (1.0 - puddle * 0.25) + 0.28 * puddle;
        heights[idx] = hh < 0 ? 0 : hh > 1 ? 1 : hh;

        const slopeBright = (m - 0.5) * 46 + (dt - 0.5) * 34 + (fineGrit - 0.5) * 14;
        const wetDark = (1.0 - dampHalo * 0.26 - puddle * 0.18) * (1.0 - crackLine * 0.48);

        let ar = ((96 + slopeBright + pebble * 36) * wetDark + puddle * 6 + 0.5) | 0;
        let ag = ((86 + slopeBright * 0.92 + pebble * 34) * wetDark + puddle * 10 + 0.5) | 0;
        let ab = ((74 + slopeBright * 0.78 + pebble * 32) * wetDark + puddle * 16 + 0.5) | 0;
        if (ar < 0) ar = 0; else if (ar > 255) ar = 255;
        if (ag < 0) ag = 0; else if (ag > 255) ag = 255;
        if (ab < 0) ab = 0; else if (ab > 255) ab = 255;

        let rough = (192 + (dt - 0.5) * 46 + (fineGrit - 0.5) * 22 + crackLine * 32 - dampHalo * 42) * (1.0 - puddle) + (152 + fineGrit * 26) * puddle;
        let rb = (rough + 0.5) | 0;
        if (rb < 142) rb = 142; else if (rb > 250) rb = 250;

        if (aU32) {
          aU32[idx] = 0xff000000 | (ab << 16) | (ag << 8) | ar;
          rU32[idx] = 0xff000000 | (rb << 16) | (rb << 8) | rb;
        } else {
          const p = idx << 2;
          aData[p] = ar; aData[p + 1] = ag; aData[p + 2] = ab; aData[p + 3] = 255;
          rData[p] = rb; rData[p + 1] = rb; rData[p + 2] = rb; rData[p + 3] = 255;
        }
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const normC = heightToNormalCanvas(heights, size, 2.8);
    _cache.terrain = { albedoC, normC, roughC };
  }

  return {
    map: makeTexture(_cache.terrain.albedoC, true, repeat),
    normalMap: makeTexture(_cache.terrain.normC, false, repeat),
    roughnessMap: makeTexture(_cache.terrain.roughC, false, repeat)
  };
}

// ---------------------------------------------------------------------------
// 2. Weathered Military Concrete Base Pad Texture (512x512)
// ---------------------------------------------------------------------------

export function createBasePadTexture() {
  if (!_cache.basePad) {
    const size = 512;
    const c = createCanvas(size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const u32 = IS_LITTLE_ENDIAN ? new Uint32Array(img.data.buffer) : null;
    const d = img.data;

    const macro = buildPeriodicNoiseField(128, 4, 4, 701, 0.55);
    const fine = buildPeriodicNoiseField(128, 24, 2, 733, 0.5);
    const slabTones = new Float32Array(16);
    for (let i = 0; i < 16; i++) slabTones[i] = (hash2i(i & 3, i >> 2, 757) - 0.5) * 14;
    const { i0: lx0, i1: lx1, t: ltx } = _lut128to512;

    for (let y = 0; y < size; y++) {
      const slabRow = (y >> 7) << 2;
      const ly = y & 127;
      const dY = ly < 127 - ly ? ly : 127 - ly;
      const r0 = lx0[y] << 7;
      const r1 = lx1[y] << 7;
      const ty = ltx[y];
      const rowOff = y << 9;

      for (let x = 0; x < size; x++) {
        const lx = x & 127;
        const idx = rowOff + x;
        const x0 = lx0[x];
        const x1 = lx1[x];
        const tx = ltx[x];

        const m0 = macro[r0 + x0] + (macro[r0 + x1] - macro[r0 + x0]) * tx;
        const m = m0 + (macro[r1 + x0] + (macro[r1 + x1] - macro[r1 + x0]) * tx - m0) * ty;

        const f0 = fine[r0 + x0] + (fine[r0 + x1] - fine[r0 + x0]) * tx;
        const fn = f0 + (fine[r1 + x0] + (fine[r1 + x1] - fine[r1 + x0]) * tx - f0) * ty;

        let hg = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 1109293;
        hg = Math.imul(hg ^ (hg >>> 13), 1274126177);
        const grit = ((hg ^ (hg >>> 16)) & 1023) * 0.0009775171;

        const slabTone = slabTones[slabRow + (x >> 7)];
        const n = (m - 0.5) * 24 + (fn - 0.5) * 18 + (grit - 0.5) * 9;

        const dX = lx < 127 - lx ? lx : 127 - lx;
        const edgeDist = dX < dY ? dX : dY;
        const seamGrime = edgeDist < 16 ? (1.0 - edgeDist * 0.0625) * 12 : 0;

        let r = (45 + slabTone + n - seamGrime + 0.5) | 0;
        let g = (51 + slabTone + n - seamGrime + 0.5) | 0;
        let b = (59 + slabTone + n - seamGrime * 0.9 + 0.5) | 0;

        if (edgeDist < 2) {
          r = 12; g = 15; b = 19;
        } else if ((edgeDist === 2 || edgeDist === 3) && (lx === 2 || ly === 2)) {
          r += 16; g += 18; b += 20;
        }
        if (r < 0) r = 0; else if (r > 255) r = 255;
        if (g < 0) g = 0; else if (g > 255) g = 255;
        if (b < 0) b = 0; else if (b > 255) b = 255;

        if (u32) {
          u32[idx] = 0xff000000 | (b << 16) | (g << 8) | r;
        } else {
          const p = idx << 2;
          d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // Oil stains, hydraulic drips & dark tread scuffs
    for (let i = 0; i < 28; i++) {
      const ox = hash2i(i, 3, 809) * size;
      const oy = hash2i(i, 9, 821) * size;
      const rad = 14 + hash2i(i, 15, 829) * 34;
      const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, rad);
      if (i % 3 === 0) {
        g.addColorStop(0, 'rgba(10, 11, 14, 0.54)');
        g.addColorStop(0.55, 'rgba(22, 19, 16, 0.24)');
        g.addColorStop(1, 'rgba(12, 14, 18, 0.0)');
      } else {
        g.addColorStop(0, 'rgba(20, 24, 28, 0.34)');
        g.addColorStop(1, 'rgba(20, 24, 28, 0.0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ox, oy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Recessed industrial drainage grates
    const grates = [
      { x: 18, y: 18, w: 92, h: 28 },
      { x: 274, y: 274, w: 92, h: 28 },
      { x: 146, y: 402, w: 92, h: 28 }
    ];
    for (const gr of grates) {
      ctx.fillStyle = '#181e24';
      ctx.fillRect(gr.x - 3, gr.y - 3, gr.w + 6, gr.h + 6);
      ctx.strokeStyle = 'rgba(165, 180, 196, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(gr.x - 2, gr.y - 2, gr.w + 4, gr.h + 4);
      ctx.fillStyle = '#07090c';
      ctx.fillRect(gr.x, gr.y, gr.w, gr.h);
      for (let bx = gr.x + 5; bx < gr.x + gr.w - 3; bx += 7) {
        ctx.fillStyle = '#39434e';
        ctx.fillRect(bx, gr.y + 2, 3, gr.h - 4);
        ctx.fillStyle = 'rgba(195, 210, 224, 0.28)';
        ctx.fillRect(bx, gr.y + 2, 1, gr.h - 4);
      }
      ctx.fillStyle = '#2d353e';
      ctx.fillRect(gr.x, gr.y + (gr.h >> 1) - 1, gr.w, 3);
    }

    // Hairline stress cracks from slab corners
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.lineWidth = 1.25;
    for (let i = 0; i < 12; i++) {
      let cx = (i % 4) * 128 + (hash2i(i, 21, 853) - 0.5) * 14;
      let cy = Math.floor(i / 4) * 128 + (hash2i(i, 29, 863) - 0.5) * 14;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (hash2i(i * 11 + s, 37, 877) - 0.5) * 26;
        cy += (hash2i(i * 11 + s, 43, 883) - 0.5) * 26;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Worn stenciled alignment corner ticks
    ctx.strokeStyle = 'rgba(205, 165, 72, 0.22)';
    ctx.lineWidth = 2;
    for (let py = 0; py < size; py += 256) {
      for (let px = 0; px < size; px += 256) {
        ctx.beginPath();
        ctx.moveTo(px + 10, py + 24);
        ctx.lineTo(px + 10, py + 10);
        ctx.lineTo(px + 24, py + 10);
        ctx.stroke();
      }
    }

    _cache.basePad = c;
  }

  return makeTexture(_cache.basePad, true, 3);
}

// ---------------------------------------------------------------------------
// 3. UE5 Hard-Surface Military Gunmetal Armor PBR (512x512)
//    Modular targeted passes keep total generation <35ms while hitting full 512px crispness!
// ---------------------------------------------------------------------------

function getArmorSharedData() {
  if (_cache.armorShared) return _cache.armorShared;

  const size = 512;
  const total = size * size;
  const macro = buildPeriodicNoiseField(128, 4, 4, 907, 0.55);
  const wearNoise = buildPeriodicNoiseField(128, 16, 2, 977, 0.55);
  const { i0: lx0, i1: lx1, t: ltx } = _lut128to512;

  const heights = _scratchHeights;
  // Compact single-stream packed surface transfer: [mul(0=void,128=1.0), add(128=0), bare(0..255), mud(0..255)]
  const surfBuf = new Uint8Array(total * 4);
  const roughRaw = new Uint8Array(total);
  const metalRaw = new Uint8Array(total);

  // Pass A: Ultra-clean branchless base rolled-steel & oxidation field (512x512)
  for (let y = 0; y < size; y++) {
    const r0 = lx0[y] << 7;
    const r1 = lx1[y] << 7;
    const ty = ltx[y];
    const rowOff = y << 9;

    for (let x = 0; x < size; x++) {
      const idx = rowOff + x;
      const x0 = lx0[x];
      const x1 = lx1[x];
      const tx = ltx[x];

      const m0 = macro[r0 + x0] + (macro[r0 + x1] - macro[r0 + x0]) * tx;
      const m = m0 + (macro[r1 + x0] + (macro[r1 + x1] - macro[r1 + x0]) * tx - m0) * ty;
      const gr = wearNoise[r0 + x0];

      let hb = Math.imul(x >> 2, 374761393) + Math.imul(y, 668265263) + 1732153;
      hb = Math.imul(hb ^ (hb >>> 13), 1274126177);
      const brush = ((hb ^ (hb >>> 16)) & 1023) * 0.0009775171 - 0.5;

      heights[idx] = 0.58 + (m - 0.5) * 0.06 + (gr - 0.5) * 0.06 + brush * 0.045;

      let addB = (128 + (m - 0.5) * 26 + (gr - 0.5) * 14 + brush * 10) | 0;
      if (addB < 0) addB = 0; else if (addB > 255) addB = 255;

      let rb = (128 + (m - 0.5) * 54 + (gr - 0.5) * 28) | 0;
      let mb = (196 + (m - 0.5) * 36 + (gr - 0.5) * 18) | 0;
      if (rb < 54) rb = 54; else if (rb > 235) rb = 235;
      if (mb < 120) mb = 120; else if (mb > 240) mb = 240;

      const sp = idx << 2;
      surfBuf[sp] = 128;
      surfBuf[sp + 1] = addB;
      surfBuf[sp + 2] = 0;
      surfBuf[sp + 3] = 0;
      roughRaw[idx] = rb;
      metalRaw[idx] = mb;
    }
  }

  // Helper to stamp a seam & noise-broken gleaming bare-metal edge wear along a rectangular panel border
  const stampSeamPixel = (idx) => {
    const sp = idx << 2;
    surfBuf[sp] = 31; // 0.24x dark recessed weld seam
    heights[idx] = 0.09;
    roughRaw[idx] = 228;
    metalRaw[idx] = 68;
  };
  const stampEdgeWear = (idx, band, wn) => {
    const score = wn * 0.8 + band * 0.48;
    if (score <= 0.38) return;
    let t = (score - 0.38) * 2.7778;
    if (t > 1) t = 1;
    const w = t * t * (3 - 2 * t) * band * 0.92;
    const wb = (w * 255) | 0;
    const sp = idx << 2;
    if (wb > surfBuf[sp + 2]) {
      surfBuf[sp + 2] = wb;
      roughRaw[idx] = (roughRaw[idx] + (54 - roughRaw[idx]) * w) | 0;
      metalRaw[idx] = (metalRaw[idx] + (248 - metalRaw[idx]) * w) | 0;
    }
  };

  // Pass B: Welded 128px armor plate seams + metallic edge wear (touches ONLY pixels near seams!)
  for (let p = 0; p < size; p += 128) {
    for (let i = 0; i < size; i++) {
      // Horizontal seam strips around y = p
      for (let off = -8; off <= 8; off++) {
        const y = (p + off) & 511;
        const dist = off < 0 ? -off : off;
        const idx = (y << 9) + i;
        if (dist <= 1) {
          stampSeamPixel(idx);
        } else {
          if (dist === 2) heights[idx] = 0.70;
          const wn = wearNoise[((y >> 2) << 7) + (i >> 2)];
          stampEdgeWear(idx, 1.0 - (dist - 2) * 0.15, wn);
        }
      }
      // Vertical seam strips around x = p
      for (let off = -8; off <= 8; off++) {
        const x = (p + off) & 511;
        const dist = off < 0 ? -off : off;
        const idx = (i << 9) + x;
        if (dist <= 1) {
          stampSeamPixel(idx);
        } else {
          if (dist === 2) heights[idx] = 0.70;
          const wn = wearNoise[((i >> 2) << 7) + (x >> 2)];
          stampEdgeWear(idx, 1.0 - (dist - 2) * 0.15, wn);
        }
      }
    }
  }

  // Recessed bolted access hatch (278..362, 150..234)
  for (let x = 278; x <= 362; x++) {
    for (let off = 0; off <= 6; off++) {
      const topIdx = ((150 + off) << 9) + x;
      const botIdx = ((234 - off) << 9) + x;
      if (off <= 1) { stampSeamPixel(topIdx); stampSeamPixel(botIdx); }
      else {
        stampEdgeWear(topIdx, 1.0 - (off - 2) * 0.2, wearNoise[((150 >> 2) << 7) + (x >> 2)]);
        stampEdgeWear(botIdx, 1.0 - (off - 2) * 0.2, wearNoise[((234 >> 2) << 7) + (x >> 2)]);
      }
    }
  }
  for (let y = 150; y <= 234; y++) {
    for (let off = 0; off <= 6; off++) {
      const lIdx = (y << 9) + (278 + off);
      const rIdx = (y << 9) + (362 - off);
      if (off <= 1) { stampSeamPixel(lIdx); stampSeamPixel(rIdx); }
      else {
        stampEdgeWear(lIdx, 1.0 - (off - 2) * 0.2, wearNoise[((y >> 2) << 7) + (278 >> 2)]);
        stampEdgeWear(rIdx, 1.0 - (off - 2) * 0.2, wearNoise[((y >> 2) << 7) + (362 >> 2)]);
      }
    }
  }

  // Pass C: Twin recessed air-intake cooling louver grilles + soot blowback beneath vents
  const grilles = [[24, 24], [408, 280]];
  for (let g = 0; g < 2; g++) {
    const gx0 = grilles[g][0];
    const gy0 = grilles[g][1];
    for (let dy = 0; dy <= 80; dy++) {
      const y = gy0 + dy;
      const slot = dy % 11;
      for (let dx = 0; dx <= 80; dx++) {
        const x = gx0 + dx;
        const idx = (y << 9) + x;
        const sp = idx << 2;
        if (dx < 2 || dx > 78 || dy < 2 || dy > 78) {
          stampSeamPixel(idx);
        } else if (slot >= 1 && slot <= 5) {
          surfBuf[sp] = 0; // dark recessed air-intake void
          surfBuf[sp + 2] = 0;
          heights[idx] = 0.04;
          roughRaw[idx] = 242;
          metalRaw[idx] = 36;
        } else if (slot === 6 || slot === 7) {
          surfBuf[sp] = 152;
          surfBuf[sp + 1] = Math.min(255, surfBuf[sp + 1] + 28);
          surfBuf[sp + 2] = Math.max(surfBuf[sp + 2], 148);
          heights[idx] = 0.82;
          roughRaw[idx] = 72;
          metalRaw[idx] = 238;
        }
      }
    }
    // Exhaust/intake soot streaks below louvers
    for (let dy = 1; dy < 42; dy++) {
      const y = (gy0 + 80 + dy) & 511;
      const fade = (1.0 - dy / 42) * 0.55;
      for (let dx = 2; dx < 78; dx++) {
        const x = gx0 + dx;
        const wn = wearNoise[((y >> 2) << 7) + (x >> 2)];
        if (wn <= 0.34) continue;
        const oil = fade * Math.min(1.0, (wn - 0.34) * 2.5);
        const idx = (y << 9) + x;
        const sp = idx << 2;
        surfBuf[sp] = (surfBuf[sp] * (1.0 - oil * 0.58)) | 0;
        roughRaw[idx] = (roughRaw[idx] * (1.0 - oil * 0.35) + 84 * (oil * 0.35)) | 0;
        metalRaw[idx] = (metalRaw[idx] * (1.0 - oil * 0.35)) | 0;
      }
    }
  }

  // Pass D: Rivets along panel perimeters + downward oil/soot drip streaks
  for (let py = 0; py < size; py += 128) {
    for (let px = 0; px < size; px += 128) {
      const pts = [];
      for (let r = 18; r <= 110; r += 23) pts.push(px + r, py + 11, px + r, py + 117);
      for (let r = 36; r <= 92; r += 28) pts.push(px + 11, py + r, px + 117, py + r);
      for (let k = 0; k < pts.length; k += 2) {
        const rx = pts[k];
        const ry = pts[k + 1];
        for (let oy = -4; oy <= 5; oy++) {
          const y = (ry + oy) & 511;
          for (let ox = -4; ox <= 4; ox++) {
            const d2 = ox * ox + oy * oy;
            if (d2 > 14.5) continue;
            const idx = (y << 9) + ((rx + ox) & 511);
            const sp = idx << 2;
            if (d2 <= 5.5) {
              surfBuf[sp] = 158;
              surfBuf[sp + 1] = Math.min(255, surfBuf[sp + 1] + 34);
              heights[idx] = 0.96;
              roughRaw[idx] = 68;
              metalRaw[idx] = 242;
            } else if (oy >= 0 && heights[idx] < 0.90) {
              surfBuf[sp] = (surfBuf[sp] * 0.45) | 0;
              heights[idx] = 0.34;
              roughRaw[idx] = 215;
              metalRaw[idx] = 95;
            }
          }
        }
        // Oil/rust weep streak below ~35% of rivets
        if (hash2i(rx, ry, 1103) > 0.65) {
          const dripLen = 14 + Math.floor(hash2i(rx, ry, 1109) * 34);
          for (let dy = 4; dy < dripLen; dy++) {
            const oil = (1.0 - dy / dripLen) * 0.62;
            const y = (ry + dy) & 511;
            for (let ox = -1; ox <= 1; ox++) {
              const idx = (y << 9) + ((rx + ox) & 511);
              const sp = idx << 2;
              if (surfBuf[sp] === 0) continue;
              const o = ox === 0 ? oil : oil * 0.45;
              surfBuf[sp] = (surfBuf[sp] * (1.0 - o * 0.56)) | 0;
              roughRaw[idx] = (roughRaw[idx] * (1.0 - o * 0.35) + 84 * (o * 0.35)) | 0;
            }
          }
        }
      }
    }
  }

  // Pass E: Glancing bare-metal battle scratches across armor plates
  for (let i = 0; i < 42; i++) {
    const sx = hash2i(i, 7, 1013) * size;
    const sy = hash2i(i, 13, 1019) * size;
    const len = 18 + hash2i(i, 19, 1021) * 68;
    const ang = (hash2i(i, 23, 1031) - 0.5) * 1.45;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const wide = hash2i(i, 31, 1033) > 0.45;
    const steps = Math.ceil(len * 1.3);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = Math.round(sx + dx * len * t) & 511;
      const py = Math.round(sy + dy * len * t) & 511;
      const w = Math.sin(t * Math.PI) * 0.92;
      const wb = (w * 255) | 0;
      const idx = (py << 9) + px;
      const sp = idx << 2;
      if (surfBuf[sp] > 35 && wb > surfBuf[sp + 2]) {
        surfBuf[sp + 2] = wb;
        heights[idx] = Math.max(0.05, heights[idx] - w * 0.16);
        roughRaw[idx] = (roughRaw[idx] + (52 - roughRaw[idx]) * w) | 0;
        metalRaw[idx] = (metalRaw[idx] + (250 - metalRaw[idx]) * w) | 0;
      }
      if (wide) {
        const idx2 = (py << 9) + ((px + 1) & 511);
        const sp2 = idx2 << 2;
        const wb2 = (wb * 0.58) | 0;
        if (surfBuf[sp2] > 35 && wb2 > surfBuf[sp2 + 2]) surfBuf[sp2 + 2] = wb2;
      }
    }
  }

  // Pass F: Lower hull battlefield mud & dust splatter (ONLY rows y = 416..511!)
  for (let y = 416; y < size; y++) {
    const mudBase = (y - 416) * 0.0104167;
    const r0 = lx0[y] << 7;
    const r1 = lx1[y] << 7;
    const ty = ltx[y];
    const rowOff = y << 9;
    for (let x = 0; x < size; x++) {
      const x0 = lx0[x];
      const x1 = lx1[x];
      const tx = ltx[x];
      const w0 = wearNoise[r0 + x0] + (wearNoise[r0 + x1] - wearNoise[r0 + x0]) * tx;
      const wn = w0 + (wearNoise[r1 + x0] + (wearNoise[r1 + x1] - wearNoise[r1 + x0]) * tx - w0) * ty;
      let tm = (wn + mudBase * 0.45 - 0.22) * 2.0;
      if (tm <= 0) continue;
      if (tm > 1) tm = 1;
      let mud = mudBase * 1.35 * tm * tm * (3 - 2 * tm);
      if (mud > 1) mud = 1;
      const idx = rowOff + x;
      const sp = idx << 2;
      surfBuf[sp + 3] = (mud * 255) | 0;
      roughRaw[idx] = (roughRaw[idx] + (242 - roughRaw[idx]) * mud * 0.85) | 0;
      metalRaw[idx] = Math.max(20, (metalRaw[idx] * (1.0 - mud * 0.85)) | 0);
    }
  }

  // Bake shared steel roughness & metalness canvases + normal canvas once
  const steelRoughC = createCanvas(size);
  const steelMetalC = createCanvas(size);
  const rCtx = steelRoughC.getContext('2d');
  const mCtx = steelMetalC.getContext('2d');
  const rImg = rCtx.createImageData(size, size);
  const mImg = mCtx.createImageData(size, size);
  const rU32 = IS_LITTLE_ENDIAN ? new Uint32Array(rImg.data.buffer) : null;
  const mU32 = IS_LITTLE_ENDIAN ? new Uint32Array(mImg.data.buffer) : null;
  const rd = rImg.data;
  const md = mImg.data;

  for (let i = 0; i < total; i++) {
    const rb = roughRaw[i];
    const mb = metalRaw[i];
    if (rU32) {
      rU32[i] = 0xff000000 | (rb << 16) | (rb << 8) | rb;
      mU32[i] = 0xff000000 | (mb << 16) | (mb << 8) | mb;
    } else {
      const p = i << 2;
      rd[p] = rb; rd[p + 1] = rb; rd[p + 2] = rb; rd[p + 3] = 255;
      md[p] = mb; md[p + 1] = mb; md[p + 2] = mb; md[p + 3] = 255;
    }
  }

  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  const normC = heightToNormalCanvas(heights, size, 3.8);

  _cache.armorShared = { size, surfBuf, roughRaw, metalRaw, steelRoughC, steelMetalC, normC };
  return _cache.armorShared;
}

export function createArmorPBRTextures(baseHex = '#48505a', accentHex = '#00E5FF', pattern = 'steel') {
  const cacheKey = `${baseHex}|${accentHex}|${pattern}`;
  let cached = _cache.armorByKey.get(cacheKey);

  if (!cached) {
    const shared = getArmorSharedData();
    const { size, surfBuf, roughRaw, metalRaw, steelRoughC, steelMetalC, normC } = shared;

    const albedoC = createCanvas(size);
    const aCtx = albedoC.getContext('2d');
    const isCustomPattern =
      pattern === 'desert' ||
      pattern === 'arctic' ||
      pattern === 'cyber' ||
      pattern === 'gold' ||
      pattern === 'volcanic';

    let roughDelta = 0;
    let metalDelta = 0;
    let aImg;

    if (isCustomPattern) {
      if (pattern === 'desert') {
        roughDelta = 30;
        metalDelta = -48;
        aCtx.fillStyle = '#7b674c';
        aCtx.fillRect(0, 0, size, size);
        aCtx.fillStyle = '#a48f6c';
        for (let i = 0; i < 24; i++) {
          aCtx.beginPath();
          aCtx.ellipse(
            hash2i(i, 3, 1301) * size,
            hash2i(i, 7, 1307) * size,
            44 + hash2i(i, 11, 1319) * 48,
            20 + hash2i(i, 17, 1321) * 26,
            hash2i(i, 23, 1327) * Math.PI,
            0,
            Math.PI * 2
          );
          aCtx.fill();
        }
        aCtx.fillStyle = '#4c4031';
        for (let i = 0; i < 16; i++) {
          aCtx.beginPath();
          aCtx.ellipse(
            hash2i(i, 31, 1361) * size,
            hash2i(i, 37, 1367) * size,
            36 + hash2i(i, 41, 1373) * 32,
            16 + hash2i(i, 43, 1381) * 18,
            hash2i(i, 47, 1399) * Math.PI,
            0,
            Math.PI * 2
          );
          aCtx.fill();
        }
      } else if (pattern === 'arctic') {
        roughDelta = 16;
        metalDelta = -31;
        aCtx.fillStyle = '#92a3b2';
        aCtx.fillRect(0, 0, size, size);
        aCtx.fillStyle = '#cad7e3';
        for (let i = 0; i < 18; i++) {
          const px = hash2i(i, 5, 1409) * size;
          const py = hash2i(i, 11, 1423) * size;
          aCtx.beginPath();
          aCtx.moveTo(px, py);
          aCtx.lineTo(px + 86, py + 14);
          aCtx.lineTo(px + 62, py + 58);
          aCtx.lineTo(px - 18, py + 44);
          aCtx.closePath();
          aCtx.fill();
        }
        aCtx.fillStyle = '#475664';
        for (let i = 0; i < 12; i++) {
          aCtx.fillRect(hash2i(i, 19, 1427) * size, hash2i(i, 29, 1429) * size, 54, 24);
        }
      } else if (pattern === 'cyber') {
        roughDelta = -24;
        metalDelta = 28;
        aCtx.fillStyle = '#16202b';
        aCtx.fillRect(0, 0, size, size);
        aCtx.strokeStyle = '#00E5FF';
        aCtx.lineWidth = 4;
        aCtx.strokeRect(20, 20, 472, 472);
        aCtx.strokeRect(96, 96, 320, 320);
        aCtx.beginPath();
        aCtx.moveTo(20, 256);
        aCtx.lineTo(96, 256);
        aCtx.moveTo(416, 256);
        aCtx.lineTo(492, 256);
        aCtx.moveTo(256, 20);
        aCtx.lineTo(256, 96);
        aCtx.moveTo(256, 416);
        aCtx.lineTo(256, 492);
        aCtx.stroke();
      } else if (pattern === 'gold') {
        roughDelta = -48;
        metalDelta = 46;
        aCtx.fillStyle = '#85651e';
        aCtx.fillRect(0, 0, size, size);
        const gg = aCtx.createLinearGradient(0, 0, size, size);
        gg.addColorStop(0, 'rgba(225, 178, 62, 0.55)');
        gg.addColorStop(0.5, 'rgba(130, 92, 22, 0.25)');
        gg.addColorStop(1, 'rgba(235, 192, 76, 0.55)');
        aCtx.fillStyle = gg;
        aCtx.fillRect(0, 0, size, size);
        aCtx.fillStyle = '#cfa032';
        aCtx.fillRect(0, 192, size, 128);
      } else {
        roughDelta = 8;
        metalDelta = -4;
        aCtx.fillStyle = '#22181a';
        aCtx.fillRect(0, 0, size, size);
        aCtx.strokeStyle = '#FF3B30';
        aCtx.lineWidth = 6;
        aCtx.beginPath();
        aCtx.moveTo(0, 84);
        aCtx.lineTo(size, 428);
        aCtx.moveTo(0, 428);
        aCtx.lineTo(size, 84);
        aCtx.stroke();
      }
      aImg = aCtx.getImageData(0, 0, size, size);
    } else {
      aImg = aCtx.createImageData(size, size);
    }

    const [baseR, baseG, baseB] = parseHexColor(baseHex, [72, 80, 90]);
    const hasAccent = Boolean(accentHex && accentHex !== 'none');
    const [accR, accG, accB] = hasAccent ? parseHexColor(accentHex, [0, 229, 255]) : [0, 0, 0];
    const aU32 = IS_LITTLE_ENDIAN ? new Uint32Array(aImg.data.buffer) : null;
    const ad = aImg.data;

    const plateShifts = new Float32Array(16);
    for (let i = 0; i < 16; i++) plateShifts[i] = (hash2i(i & 3, i >> 2, 1451) - 0.5) * 14;
    const louverRGBA = 0xff110d0a | 0;

    for (let y = 0; y < size; y++) {
      const rowOff = y << 9;
      const pyRow = (y >> 7) << 2;
      const inAccent = hasAccent && y >= 466 && y < 478;

      for (let x = 0; x < size; x++) {
        const idx = rowOff + x;
        const sp = idx << 2;
        const mulB = surfBuf[sp];
        if (mulB === 0) {
          if (aU32) aU32[idx] = louverRGBA;
          else { ad[sp] = 10; ad[sp + 1] = 13; ad[sp + 2] = 17; ad[sp + 3] = 255; }
          continue;
        }

        let r, g, b;
        if (isCustomPattern) {
          r = ad[sp]; g = ad[sp + 1]; b = ad[sp + 2];
        } else {
          const ps = plateShifts[pyRow + (x >> 7)];
          r = baseR + ps; g = baseG + ps; b = baseB + ps * 1.05;
        }

        if (inAccent) {
          r = r * 0.24 + accR * 0.76;
          g = g * 0.24 + accG * 0.76;
          b = b * 0.24 + accB * 0.76;
        }

        const mul = mulB * 0.0078125;
        const add = surfBuf[sp + 1] - 128;
        r = (r + add) * mul;
        g = (g + add) * mul;
        b = (b + add * 1.04) * mul;

        const bareB = surfBuf[sp + 2];
        if (bareB > 8) {
          const bw = bareB * 0.003921569;
          r += (192 - r) * bw;
          g += (204 - g) * bw;
          b += (216 - b) * bw;
        }

        const mudB = surfBuf[sp + 3];
        if (mudB > 3) {
          const mw = mudB * 0.003058824;
          r += (64 - r) * mw;
          g += (51 - g) * mw;
          b += (38 - b) * mw;
        }

        let ri = (r + 0.5) | 0;
        let gi = (g + 0.5) | 0;
        let bi = (b + 0.5) | 0;
        if (ri < 0) ri = 0; else if (ri > 255) ri = 255;
        if (gi < 0) gi = 0; else if (gi > 255) gi = 255;
        if (bi < 0) bi = 0; else if (bi > 255) bi = 255;

        if (aU32) {
          aU32[idx] = 0xff000000 | (bi << 16) | (gi << 8) | ri;
        } else {
          ad[sp] = ri; ad[sp + 1] = gi; ad[sp + 2] = bi; ad[sp + 3] = 255;
        }
      }
    }
    aCtx.putImageData(aImg, 0, 0);

    let roughC = steelRoughC;
    let metalC = steelMetalC;
    if (isCustomPattern && (roughDelta !== 0 || metalDelta !== 0)) {
      roughC = createCanvas(size);
      metalC = createCanvas(size);
      const rCtx = roughC.getContext('2d');
      const mCtx = metalC.getContext('2d');
      const rImg = rCtx.createImageData(size, size);
      const mImg = mCtx.createImageData(size, size);
      const rU32 = IS_LITTLE_ENDIAN ? new Uint32Array(rImg.data.buffer) : null;
      const mU32 = IS_LITTLE_ENDIAN ? new Uint32Array(mImg.data.buffer) : null;
      const rd = rImg.data;
      const md = mImg.data;
      const total = size * size;
      for (let i = 0; i < total; i++) {
        let rc = roughRaw[i] + roughDelta;
        let mc = metalRaw[i] + metalDelta;
        if (rc < 42) rc = 42; else if (rc > 248) rc = 248;
        if (mc < 20) mc = 20; else if (mc > 252) mc = 252;
        if (rU32) {
          rU32[i] = 0xff000000 | (rc << 16) | (rc << 8) | rc;
          mU32[i] = 0xff000000 | (mc << 16) | (mc << 8) | mc;
        } else {
          const p = i << 2;
          rd[p] = rc; rd[p + 1] = rc; rd[p + 2] = rc; rd[p + 3] = 255;
          md[p] = mc; md[p + 1] = mc; md[p + 2] = mc; md[p + 3] = 255;
        }
      }
      rCtx.putImageData(rImg, 0, 0);
      mCtx.putImageData(mImg, 0, 0);
    }

    cached = { albedoC, normC, roughC, metalC };
    _cache.armorByKey.set(cacheKey, cached);
  }

  return {
    map: makeTexture(cached.albedoC, true, 1),
    normalMap: makeTexture(cached.normC, false, 1),
    roughnessMap: makeTexture(cached.roughC, false, 1),
    metalnessMap: makeTexture(cached.metalC, false, 1)
  };
}

// ---------------------------------------------------------------------------
// 4. Reinforced Concrete & Worn Hazard Stripes PBR (512x512)
// ---------------------------------------------------------------------------

export function createConcreteHazardTextures() {
  if (!_cache.concrete) {
    const size = 512;
    const albedoC = createCanvas(size);
    const roughC = createCanvas(size);
    const aCtx = albedoC.getContext('2d');
    const rCtx = roughC.getContext('2d');
    const aImg = aCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const aU32 = IS_LITTLE_ENDIAN ? new Uint32Array(aImg.data.buffer) : null;
    const rU32 = IS_LITTLE_ENDIAN ? new Uint32Array(rImg.data.buffer) : null;
    const ad = aImg.data;
    const rd = rImg.data;
    const heights = _scratchHeights;

    const macro = buildPeriodicNoiseField(128, 4, 4, 1601, 0.54);
    const detail = buildPeriodicNoiseField(128, 24, 2, 1637, 0.52);
    const cracks = buildTileableVoronoiEdge(128, 10, 1663);
    const { i0: lx0, i1: lx1, t: ltx } = _lut128to512;

    for (let y = 0; y < size; y++) {
      const rowOff = y << 9;
      const inHazard = y >= 452;
      const onHazardBorder = y >= 449 && y <= 452;
      const dripFactor = y < 190 ? 1.0 - y * 0.0052632 : 0.0;
      const dyTie = (y & 127) - 64;
      const dyTie2 = dyTie * dyTie;

      const r0 = lx0[y] << 7;
      const r1 = lx1[y] << 7;
      const ty = ltx[y];
      const streakRow = ((y >> 4) & 127) << 7;

      for (let x = 0; x < size; x++) {
        const idx = rowOff + x;
        const x0 = lx0[x];
        const x1 = lx1[x];
        const tx = ltx[x];

        const m0 = macro[r0 + x0] + (macro[r0 + x1] - macro[r0 + x0]) * tx;
        const m = m0 + (macro[r1 + x0] + (macro[r1 + x1] - macro[r1 + x0]) * tx - m0) * ty;

        const d0 = detail[r0 + x0] + (detail[r0 + x1] - detail[r0 + x0]) * tx;
        const dt = d0 + (detail[r1 + x0] + (detail[r1 + x1] - detail[r1 + x0]) * tx - d0) * ty;

        const c0 = cracks[r0 + x0] + (cracks[r0 + x1] - cracks[r0 + x0]) * tx;
        const ck = c0 + (cracks[r1 + x0] + (cracks[r1 + x1] - cracks[r1 + x0]) * tx - c0) * ty;

        let hp = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 2441987;
        hp = Math.imul(hp ^ (hp >>> 13), 1274126177);
        const pit = ((hp ^ (hp >>> 16)) & 1023) > 978 ? 1.0 : 0.0;

        const lx = x & 127;
        const onFormSeam = !inHazard && (lx <= 1 || lx >= 126);
        const dxTie = lx - 64;
        const tieDist2 = dxTie * dxTie + dyTie2;
        const inTieHole = !inHazard && y < 420 && tieDist2 < 30.25;

        let tc = (ck - 0.008) * 23.81;
        tc = tc <= 0 ? 0 : tc >= 1 ? 1 : tc * tc * (3 - 2 * tc);
        let tm = (m - 0.42) * 4.1667;
        tm = tm <= 0 ? 0 : tm >= 1 ? 1 : tm * tm * (3 - 2 * tm);
        const crackLine = (1.0 - tc) * tm;

        let runoff = 0.0;
        if (dripFactor > 0.0) {
          let tr = (detail[streakRow + x0] - 0.52) * 3.846;
          if (tr > 0) {
            if (tr > 1) tr = 1;
            runoff = dripFactor * tr * tr * (3 - 2 * tr) * 0.42;
          }
        }

        let r = 64 + (m - 0.5) * 30 + (dt - 0.5) * 24 - pit * 22;
        let g = 70 + (m - 0.5) * 30 + (dt - 0.5) * 23 - pit * 22;
        let b = 78 + (m - 0.5) * 28 + (dt - 0.5) * 21 - pit * 20;

        let rough = 205 + (dt - 0.5) * 38 + pit * 25;
        let h = 0.58 + (m - 0.5) * 0.16 + (dt - 0.5) * 0.22 - pit * 0.25 - crackLine * 0.34;

        if (onFormSeam) {
          r *= 0.42; g *= 0.42; b *= 0.44;
          h = 0.16; rough = 235;
        }
        if (inTieHole) {
          const td = Math.sqrt(tieDist2) * 0.1818;
          const k = 0.35 + td * 0.45;
          r *= k; g *= k; b *= k + 0.02;
          h = 0.15 + td * 0.3;
        }
        if (onHazardBorder) {
          r *= 0.36; g *= 0.36; b *= 0.36;
          h = 0.28;
        }
        if (inHazard) {
          const isBlack = ((x + (y - 452)) % 52) < 26;
          let tw = (dt * 0.65 + m * 0.35 - 0.56) * 4.1667;
          tw = tw <= 0 ? 0 : tw >= 1 ? 1 : tw * tw * (3 - 2 * tw);
          const paintAmt = 0.86 * (1.0 - tw * 0.68);
          r += ((isBlack ? 24 : 218) - r) * paintAmt;
          g += ((isBlack ? 28 : 154) - g) * paintAmt;
          b += ((isBlack ? 34 : 22) - b) * paintAmt;
          rough = 166 + tw * 56 + (dt - 0.5) * 24;
        }

        const cDark = 1.0 - crackLine * 0.56;
        let ar = (r * cDark * (1.0 - runoff) + 0.5) | 0;
        let ag = (g * cDark * (1.0 - runoff * 0.96) + 0.5) | 0;
        let ab = (b * cDark * (1.0 - runoff * 0.92) + 0.5) | 0;
        if (ar < 0) ar = 0; else if (ar > 255) ar = 255;
        if (ag < 0) ag = 0; else if (ag > 255) ag = 255;
        if (ab < 0) ab = 0; else if (ab > 255) ab = 255;

        let rb = (rough - runoff * 58 + 0.5) | 0;
        if (rb < 110) rb = 110; else if (rb > 248) rb = 248;

        if (aU32) {
          aU32[idx] = 0xff000000 | (ab << 16) | (ag << 8) | ar;
          rU32[idx] = 0xff000000 | (rb << 16) | (rb << 8) | rb;
        } else {
          const p = idx << 2;
          ad[p] = ar; ad[p + 1] = ag; ad[p + 2] = ab; ad[p + 3] = 255;
          rd[p] = rb; rd[p + 1] = rb; rd[p + 2] = rb; rd[p + 3] = 255;
        }

        heights[idx] = h < 0 ? 0 : h > 1 ? 1 : h;
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const normC = heightToNormalCanvas(heights, size, 3.2);
    _cache.concrete = { albedoC, normC, roughC };
  }

  return {
    map: makeTexture(_cache.concrete.albedoC, true, 1),
    normalMap: makeTexture(_cache.concrete.normC, false, 1),
    roughnessMap: makeTexture(_cache.concrete.roughC, false, 1)
  };
}

// ---------------------------------------------------------------------------
// 5. Soft Organic Blast Crater Decal Texture (256x256)
// ---------------------------------------------------------------------------

export function createCraterDecalTexture() {
  if (!_cache.crater) {
    const size = 256;
    const c = createCanvas(size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const u32 = IS_LITTLE_ENDIAN ? new Uint32Array(img.data.buffer) : null;
    const d = img.data;

    const fbm = buildPeriodicNoiseField(64, 6, 3, 1721, 0.55);
    const rayNoise = buildPeriodicNoiseField(64, 12, 2, 1747, 0.55);
    const { i0: lx0, i1: lx1, t: ltx } = _lut64to256;
    const invHalf = 2.0 / size;

    for (let y = 0; y < size; y++) {
      const ny = y * invHalf - 1.0;
      const r0 = lx0[y] << 6;
      const r1 = lx1[y] << 6;
      const ty = ltx[y];
      const rowOff = y << 8;

      for (let x = 0; x < size; x++) {
        const nx = x * invHalf - 1.0;
        const r2 = nx * nx + ny * ny;
        const idx = rowOff + x;
        if (r2 >= 0.9409) continue;

        const r = Math.sqrt(r2);
        const x0 = lx0[x];
        const x1 = lx1[x];
        const tx = ltx[x];
        const n0 = fbm[r0 + x0] + (fbm[r0 + x1] - fbm[r0 + x0]) * tx;
        const n = n0 + (fbm[r1 + x0] + (fbm[r1 + x1] - fbm[r1 + x0]) * tx - n0) * ty;

        let hg = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 271931;
        hg = Math.imul(hg ^ (hg >>> 13), 1274126177);
        const debris = ((hg ^ (hg >>> 16)) & 255) * 0.0039216;

        const invR = r > 0.001 ? 1.0 / r : 0.0;
        const rays = rayNoise[((((ny * invR * 18.0 + 32.0) | 0) & 63) << 6) + (((nx * invR * 18.0 + 32.0) | 0) & 63)];
        const rayPeak = rays * rays;

        let ts0 = (r - 0.14) * 1.4286;
        ts0 = ts0 <= 0 ? 0 : ts0 >= 1 ? 1 : ts0 * ts0 * (3 - 2 * ts0);
        const rWarp = r + (n - 0.5) * 0.22 - rayPeak * 0.16 * ts0;

        let tPit = (rWarp - 0.05) * 2.564;
        tPit = tPit <= 0 ? 0 : tPit >= 1 ? 1 : tPit * tPit * (3 - 2 * tPit);
        const pit = 1.0 - tPit;

        let tRimA = (rWarp - 0.30) * 5.0;
        tRimA = tRimA <= 0 ? 0 : tRimA >= 1 ? 1 : tRimA * tRimA * (3 - 2 * tRimA);
        let tRimB = (rWarp - 0.52) * 3.333;
        tRimB = tRimB <= 0 ? 0 : tRimB >= 1 ? 1 : tRimB * tRimB * (3 - 2 * tRimB);
        const rim = tRimA * (1.0 - tRimB);

        let tEdge = (r + (n - 0.5) * 0.14 - 0.52) * 2.381;
        tEdge = tEdge <= 0 ? 0 : tEdge >= 1 ? 1 : tEdge * tEdge * (3 - 2 * tEdge);
        const edgeFade = 1.0 - tEdge;

        let emberCore = 0.0;
        if (rWarp < 0.24 && n > 0.44) {
          let tE = rWarp * 4.167;
          tE = tE <= 0 ? 0 : tE >= 1 ? 1 : tE * tE * (3 - 2 * tE);
          let tN = (n - 0.44) * 2.5;
          tN = tN >= 1 ? 1 : tN * tN * (3 - 2 * tN);
          emberCore = (1.0 - tE) * tN;
        }

        let tScA = (r - 0.22) * 2.0;
        tScA = tScA <= 0 ? 0 : tScA >= 1 ? 1 : tScA * tScA * (3 - 2 * tScA);
        let tScB = (r - 0.68) * 3.846;
        tScB = tScB <= 0 ? 0 : tScB >= 1 ? 1 : tScB * tScB * (3 - 2 * tScB);
        const scorch = rayPeak * tScA * (1.0 - tScB);
        const sMul = 1.0 - scorch * 0.62;

        const rimTone = rim * (36 + n * 28 + debris * 20);
        let cr = ((16 + rimTone - pit * 5 + emberCore * 235) * sMul + 0.5) | 0;
        let cg = ((14 + rimTone * 0.78 - pit * 4 + emberCore * 94) * sMul + 0.5) | 0;
        let cb = ((12 + rimTone * 0.56 - pit * 3 + emberCore * 14) * sMul + 0.5) | 0;
        let ca = ((pit * 0.94 + rim * 0.68 + scorch * 0.52) * edgeFade * 255 + 0.5) | 0;
        if (cr < 0) cr = 0; else if (cr > 255) cr = 255;
        if (cg < 0) cg = 0; else if (cg > 255) cg = 255;
        if (cb < 0) cb = 0; else if (cb > 255) cb = 255;
        if (ca < 0) ca = 0; else if (ca > 255) ca = 255;

        if (u32) u32[idx] = (ca << 24) | (cb << 16) | (cg << 8) | cr;
        else { const p = idx << 2; d[p] = cr; d[p + 1] = cg; d[p + 2] = cb; d[p + 3] = ca; }
      }
    }

    ctx.putImageData(img, 0, 0);
    _cache.crater = c;
  }

  return makeSpriteTexture(_cache.crater, true);
}

// ---------------------------------------------------------------------------
// 6. Realistic Forward Headlight Ground Beam Pool (256x256)
// ---------------------------------------------------------------------------

export function createHeadlightGroundTexture() {
  if (!_cache.headlight) {
    const size = 256;
    const c = createCanvas(size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const u32 = IS_LITTLE_ENDIAN ? new Uint32Array(img.data.buffer) : null;
    const d = img.data;

    for (let y = 0; y < size; y++) {
      const v = 1.0 - y / 255.0;
      let tB = (v - 0.01) * 7.692;
      tB = tB <= 0 ? 0 : tB >= 1 ? 1 : tB * tB * (3 - 2 * tB);
      let tD = (v - 0.05) * 1.0753;
      tD = tD <= 0 ? 0 : tD >= 1 ? 1 : tD * tD * (3 - 2 * tD);
      const vMul = tB * Math.pow(1.0 - tD, 1.45);
      if (vMul <= 0.0002) continue;

      const halfWidth = 0.16 + v * 0.72;
      const invNarrow = 1.0 / (halfWidth * 0.56);
      const invWide = 1.0 / (halfWidth * 0.92);
      const sep = 0.13 + v * 0.08;
      const rowOff = y << 8;

      for (let x = 0; x < size; x++) {
        const u = (x / 255.0) * 2.0 - 1.0;
        const au = u < 0 ? -u : u;
        if (au >= 0.99) continue;

        const dl = (u + sep) * invNarrow;
        const dr = (u - sep) * invNarrow;
        const dw = u * invWide;
        let tS = (au - 0.76) * 4.348;
        tS = tS <= 0 ? 0 : tS >= 1 ? 1 : tS * tS * (3 - 2 * tS);
        const intensity = ((Math.exp(-dl * dl) + Math.exp(-dr * dr)) * 0.50 + Math.exp(-dw * dw) * 0.42) * vMul * (1.0 - tS);
        const hot = intensity * 1.35 > 1.0 ? 1.0 : intensity * 1.35;

        const cr = (192 + hot * 63) | 0;
        const cg = (226 + hot * 26) | 0;
        const cb = (255 - hot * 30) | 0;
        let ca = (intensity * 242 + 0.5) | 0;
        if (ca > 255) ca = 255;

        const idx = rowOff + x;
        if (u32) u32[idx] = (ca << 24) | (cb << 16) | (cg << 8) | cr;
        else { const p = idx << 2; d[p] = cr; d[p + 1] = cg; d[p + 2] = cb; d[p + 3] = ca; }
      }
    }

    ctx.putImageData(img, 0, 0);
    _cache.headlight = c;
  }

  return makeSpriteTexture(_cache.headlight, true);
}

// ---------------------------------------------------------------------------
// 7. Intense Multi-Spike Cannon Muzzle Flash Texture (256x256)
// ---------------------------------------------------------------------------

export function createMuzzleFlashTexture() {
  if (!_cache.muzzleFlash) {
    const size = 256;
    const c = createCanvas(size);
    const ctx = c.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, cx * 0.96);
    g.addColorStop(0.0, 'rgba(255, 255, 248, 1.0)');
    g.addColorStop(0.14, 'rgba(255, 232, 145, 0.98)');
    g.addColorStop(0.32, 'rgba(255, 155, 36, 0.82)');
    g.addColorStop(0.58, 'rgba(235, 72, 10, 0.34)');
    g.addColorStop(0.84, 'rgba(150, 28, 4, 0.08)');
    g.addColorStop(1.0, 'rgba(90, 12, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    ctx.globalCompositeOperation = 'lighter';
    const spikes = 10;
    for (let i = 0; i < spikes; i++) {
      const ang = (i / spikes) * Math.PI * 2 + (hash2i(i, 5, 1801) - 0.5) * 0.24;
      const len = cx * (i % 2 === 0 ? 0.92 : 0.64) * (0.82 + hash2i(i, 11, 1811) * 0.22);
      const wid = i % 2 === 0 ? 11.5 : 7.0;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      const sg = ctx.createLinearGradient(0, 0, len, 0);
      sg.addColorStop(0.0, 'rgba(255, 252, 228, 0.95)');
      sg.addColorStop(0.35, 'rgba(255, 188, 64, 0.72)');
      sg.addColorStop(0.75, 'rgba(255, 86, 16, 0.24)');
      sg.addColorStop(1.0, 'rgba(255, 40, 0, 0.0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, -wid);
      ctx.quadraticCurveTo(len * 0.38, -wid * 0.26, len, 0);
      ctx.quadraticCurveTo(len * 0.38, wid * 0.26, 0, wid);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, cx * 0.30);
    core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    core.addColorStop(0.55, 'rgba(255, 240, 175, 0.85)');
    core.addColorStop(1.0, 'rgba(255, 165, 45, 0.0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';

    _cache.muzzleFlash = c;
  }

  return makeSpriteTexture(_cache.muzzleFlash, true);
}

// ---------------------------------------------------------------------------
// 8. NEW: Organic Multi-Puff Soft Smoke Sprite Texture (256x256)
// ---------------------------------------------------------------------------

export function createSoftSmokeTexture() {
  if (!_cache.softSmoke) {
    const size = 256;
    const c = createCanvas(size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const u32 = IS_LITTLE_ENDIAN ? new Uint32Array(img.data.buffer) : null;
    const d = img.data;

    const fbm1 = buildPeriodicNoiseField(64, 4, 4, 1901, 0.56);
    const fbm2 = buildPeriodicNoiseField(64, 8, 3, 1933, 0.52);
    const { i0: lx0, i1: lx1, t: ltx } = _lut64to256;

    // 7 organic overlapping cloud billows smoothly blended via soft additive accumulation (ZERO creases!)
    const puffs = [
      [0.0, 0.0, 2.56, 0.88],
      [-0.25, -0.14, 3.85, 0.68],
      [0.26, -0.11, 4.10, 0.64],
      [-0.19, 0.22, 4.35, 0.62],
      [0.21, 0.20, 4.60, 0.60],
      [0.02, -0.27, 5.10, 0.56],
      [-0.03, 0.27, 5.40, 0.50]
    ];

    const invHalf = 2.0 / size;
    for (let y = 0; y < size; y++) {
      const ny = y * invHalf - 1.0;
      const r0 = lx0[y] << 6;
      const r1 = lx1[y] << 6;
      const ty = ltx[y];
      const rowOff = y << 8;

      for (let x = 0; x < size; x++) {
        const nx = x * invHalf - 1.0;
        const rad2 = nx * nx + ny * ny;
        if (rad2 >= 0.9216) continue;

        const x0 = lx0[x];
        const x1 = lx1[x];
        const tx = ltx[x];

        const a1 = fbm1[r0 + x0] + (fbm1[r0 + x1] - fbm1[r0 + x0]) * tx;
        const n1 = a1 + (fbm1[r1 + x0] + (fbm1[r1 + x1] - fbm1[r1 + x0]) * tx - a1) * ty;

        const a2 = fbm2[r0 + x0] + (fbm2[r0 + x1] - fbm2[r0 + x0]) * tx;
        const n2 = a2 + (fbm2[r1 + x0] + (fbm2[r1 + x1] - fbm2[r1 + x0]) * tx - a2) * ty;

        const wx = nx + (n1 - 0.5) * 0.28;
        const wy = ny + (n2 - 0.5) * 0.28;

        let sum = 0.0;
        for (let k = 0; k < 7; k++) {
          const pf = puffs[k];
          const dx = wx - pf[0];
          const dy = wy - pf[1];
          const pd2 = (dx * dx + dy * dy) * pf[2];
          if (pd2 < 1.0) {
            const fall = 1.0 - pd2;
            sum += fall * fall * pf[3];
          }
        }
        // Smooth Beer-Lambert optical saturation eliminates any sharp intersection lines between puffs
        const density = 1.0 - Math.exp(-sum * 1.42);

        const wisp = density * (0.64 + n1 * 0.44 + (n2 - 0.5) * 0.20);
        let tw = (wisp - 0.06) * 1.25;
        tw = tw <= 0 ? 0 : tw >= 1 ? 1 : tw * tw * (3 - 2 * tw);

        let borderFade = 1.0;
        if (rad2 > 0.3025) {
          let tb = (Math.sqrt(rad2) - 0.55) * 2.5641;
          tb = tb <= 0 ? 0 : tb >= 1 ? 1 : tb * tb * (3 - 2 * tb);
          borderFade = 1.0 - tb;
        }
        const ca = (tw * borderFade * 238 + 0.5) | 0;
        if (ca <= 0) continue;

        // Soft 3D top-left backlit smoke shading (no sharp creases)
        let topLight = 0.50 - ny * 0.32 - nx * 0.16 + (n1 - 0.5) * 0.36 + (n2 - 0.5) * 0.16 + density * 0.14;
        if (topLight < 0) topLight = 0; else if (topLight > 1) topLight = 1;
        const lum = 108 + topLight * 124;
        const cr = (lum * 1.01) | 0;
        const cg = lum | 0;
        const cb = (lum * 0.99) | 0;

        const idx = rowOff + x;
        if (u32) u32[idx] = (ca << 24) | (cb << 16) | (cg << 8) | cr;
        else { const p = idx << 2; d[p] = cr; d[p + 1] = cg; d[p + 2] = cb; d[p + 3] = ca; }
      }
    }

    ctx.putImageData(img, 0, 0);
    _cache.softSmoke = c;
  }

  return makeSpriteTexture(_cache.softSmoke, true);
}

// ---------------------------------------------------------------------------
// 9. NEW: Turbulent Fiery Explosion Fireball Sprite Texture (256x256)
// ---------------------------------------------------------------------------

export function createFireballTexture() {
  if (!_cache.fireball) {
    const size = 256;
    const c = createCanvas(size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const u32 = IS_LITTLE_ENDIAN ? new Uint32Array(img.data.buffer) : null;
    const d = img.data;

    const turb = buildPeriodicNoiseField(64, 6, 3, 2003, 0.56);
    const wisps = buildPeriodicNoiseField(64, 12, 3, 2039, 0.52);
    const { i0: lx0, i1: lx1, t: ltx } = _lut64to256;
    const invHalf = 2.0 / size;

    for (let y = 0; y < size; y++) {
      const ny = y * invHalf - 1.0;
      const r0 = lx0[y] << 6;
      const r1 = lx1[y] << 6;
      const ty = ltx[y];
      const rowOff = y << 8;

      for (let x = 0; x < size; x++) {
        const nx = x * invHalf - 1.0;
        const rad2 = nx * nx + ny * ny;
        if (rad2 >= 0.9216) continue;

        const rad = Math.sqrt(rad2);
        const x0 = lx0[x];
        const x1 = lx1[x];
        const tx = ltx[x];

        const a1 = turb[r0 + x0] + (turb[r0 + x1] - turb[r0 + x0]) * tx;
        const n1 = a1 + (turb[r1 + x0] + (turb[r1 + x1] - turb[r1 + x0]) * tx - a1) * ty;

        const a2 = wisps[r0 + x0] + (wisps[r0 + x1] - wisps[r0 + x0]) * tx;
        const n2 = a2 + (wisps[r1 + x0] + (wisps[r1 + x1] - wisps[r1 + x0]) * tx - a2) * ty;

        const dist = rad + (n1 - 0.5) * 0.42 + (n2 - 0.5) * 0.20;
        let tc = (dist - 0.02) * 1.1111;
        tc = tc <= 0 ? 0 : tc >= 1 ? 1 : tc * tc * (3 - 2 * tc);
        const ridge = 1.0 - Math.abs(n1 * 2.0 - 1.0);
        let temp = (1.0 - tc) * (0.72 + ridge * 0.42 + (n2 - 0.5) * 0.22);
        if (temp <= 0.04) continue;
        if (temp > 1.0) temp = 1.0;

        let r, g, b;
        if (temp > 0.78) {
          const t = (temp - 0.78) * 4.54545;
          r = 255; g = (212 + t * 43) | 0; b = (90 + t * 145) | 0;
        } else if (temp > 0.50) {
          const t = (temp - 0.50) * 3.57143;
          r = (248 + t * 7) | 0; g = (104 + t * 108) | 0; b = (14 + t * 76) | 0;
        } else if (temp > 0.22) {
          const t = (temp - 0.22) * 3.57143;
          r = (115 + t * 133) | 0; g = (24 + t * 80) | 0; b = (10 + t * 4) | 0;
        } else {
          const t = temp * 4.54545;
          r = (34 + t * 81) | 0; g = (16 + t * 8) | 0; b = (14 - t * 4) | 0;
        }

        let ta = (temp - 0.04) * 2.6316;
        ta = ta >= 1 ? 1 : ta * ta * (3 - 2 * ta);
        let edgeFade = 1.0;
        if (rad > 0.58) {
          let te = (rad - 0.58) * 2.7778;
          te = te >= 1 ? 1 : te * te * (3 - 2 * te);
          edgeFade = 1.0 - te;
        }
        const ca = (ta * edgeFade * 255 + 0.5) | 0;
        if (ca <= 0) continue;

        const idx = rowOff + x;
        if (u32) u32[idx] = (ca << 24) | (b << 16) | (g << 8) | r;
        else { const p = idx << 2; d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = ca; }
      }
    }

    ctx.putImageData(img, 0, 0);
    _cache.fireball = c;
  }

  return makeSpriteTexture(_cache.fireball, true);
}

// ---------------------------------------------------------------------------
// 10. NEW: Radial Motion-Blurred 4-Blade Helicopter Rotor Texture (256x256)
// ---------------------------------------------------------------------------

export function createRotorBlurTexture() {
  if (!_cache.rotorBlur) {
    const size = 256;
    const half = size >> 1;
    const c = createCanvas(size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const u32 = IS_LITTLE_ENDIAN ? new Uint32Array(img.data.buffer) : null;
    const d = img.data;
    const invHalf = 2.0 / size;
    const twoPi = Math.PI * 2;
    const invTwoPi = 1.0 / twoPi;
    const maxI = size - 1;

    // 4-fold rotational symmetry with periodic Gaussian-feathered motion blur (ZERO sharp seam!)
    for (let y = 0; y < half; y++) {
      const ny = (y + 0.5) * invHalf - 1.0;
      for (let x = 0; x < half; x++) {
        const nx = (x + 0.5) * invHalf - 1.0;
        const r2 = nx * nx + ny * ny;
        if (r2 >= 0.9801) continue;

        const r = Math.sqrt(r2);
        const theta = Math.atan2(ny, nx);
        // Periodic wrapped phase in [0, 1) per blade quadrant, shifted so blade peak is at 0.22 with soft leading ramp
        let phase = (theta * 4.0 - r * 0.45) % twoPi;
        if (phase < 0) phase += twoPi;
        const u = phase * invTwoPi; // 0..1

        // Smooth asymmetric motion-blur streak (continuous at u=0 and u=1!)
        let dLead = u - 0.18;
        if (dLead < -0.5) dLead += 1.0;
        else if (dLead > 0.5) dLead -= 1.0;
        const sigma = dLead < 0 ? 0.085 : 0.24; // tighter leading edge, longer trailing motion blur
        const streak = Math.exp(-(dLead * dLead) / (2.0 * sigma * sigma));

        const rings = 0.5 + 0.5 * Math.sin(r * 42.0);
        let tHub = (r - 0.05) * 14.286;
        tHub = tHub <= 0 ? 0 : tHub >= 1 ? 1 : tHub * tHub * (3 - 2 * tHub);
        const hub = 1.0 - tHub;

        let tOut = (r - 0.82) * 6.25;
        tOut = tOut <= 0 ? 0 : tOut >= 1 ? 1 : tOut * tOut * (3 - 2 * tOut);
        const outerFade = 1.0 - tOut;

        let innerCut = (r - 0.06) * 10.0;
        innerCut = innerCut <= 0 ? 0 : innerCut >= 1 ? 1 : innerCut * innerCut * (3 - 2 * innerCut);

        let tipBand = 0.0;
        if (r > 0.82 && r < 0.95) {
          let ta = (r - 0.82) * 20.0; ta = ta >= 1 ? 1 : ta * ta * (3 - 2 * ta);
          let tb = (r - 0.90) * 20.0; tb = tb <= 0 ? 0 : tb >= 1 ? 1 : tb * tb * (3 - 2 * tb);
          tipBand = ta * (1.0 - tb) * (0.25 + streak * 0.75);
        }

        let cr = 24 + rings * 14 + streak * 26 + hub * 34;
        let cg = 29 + rings * 15 + streak * 28 + hub * 38;
        let cb = 36 + rings * 16 + streak * 32 + hub * 44;
        if (tipBand > 0.01) {
          const tw = tipBand * 0.52;
          cr += (225 - cr) * tw;
          cg += (178 - cg) * tw;
          cb += (46 - cb) * tw;
        }

        const discAlpha = (0.05 + streak * 0.46 + rings * 0.04) * innerCut * outerFade + tipBand * 0.20;
        const aVal = hub * 0.86 > discAlpha ? hub * 0.86 : discAlpha;
        const ca = aVal >= 1 ? 255 : (aVal * 255 + 0.5) | 0;
        const ri = cr > 255 ? 255 : cr | 0;
        const gi = cg > 255 ? 255 : cg | 0;
        const bi = cb > 255 ? 255 : cb | 0;

        const i0 = (y << 8) + x;
        const i1 = (x << 8) + (maxI - y);
        const i2 = ((maxI - y) << 8) + (maxI - x);
        const i3 = ((maxI - x) << 8) + y;

        if (u32) {
          const packed = (ca << 24) | (bi << 16) | (gi << 8) | ri;
          u32[i0] = packed; u32[i1] = packed; u32[i2] = packed; u32[i3] = packed;
        } else {
          for (const id of [i0, i1, i2, i3]) {
            const p = id << 2;
            d[p] = ri; d[p + 1] = gi; d[p + 2] = bi; d[p + 3] = ca;
          }
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    _cache.rotorBlur = c;
  }

  return makeSpriteTexture(_cache.rotorBlur, true);
}

// ---------------------------------------------------------------------------
// 11. NEW: Soft Warm Amber-Gold Ore Ground Glow Decal Texture (128x128)
// ---------------------------------------------------------------------------

export function createOreGroundGlowTexture() {
  if (!_cache.oreGlow) {
    const size = 128;
    const c = createCanvas(size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const u32 = IS_LITTLE_ENDIAN ? new Uint32Array(img.data.buffer) : null;
    const d = img.data;

    const fbm = buildPeriodicNoiseField(64, 4, 3, 2111, 0.5);
    const invHalf = 2.0 / size;

    for (let y = 0; y < size; y++) {
      const ny = y * invHalf - 1.0;
      const r0 = ((y >> 1) & 63) << 6;
      const rowOff = y << 7;

      for (let x = 0; x < size; x++) {
        const nx = x * invHalf - 1.0;
        const r2 = nx * nx + ny * ny;
        if (r2 >= 0.9409) continue;

        const r = Math.sqrt(r2);
        const n = fbm[r0 + ((x >> 1) & 63)];
        let tr = r * 1.0417;
        tr = tr >= 1 ? 1 : tr * tr * (3 - 2 * tr);
        const radial = Math.pow(1.0 - tr, 2.15);
        const glow = radial * (0.84 + n * 0.28);

        const cg = (132 + radial * 78) | 0;
        const cb = (14 + radial * 54) | 0;
        let ca = (glow * 219 + 0.5) | 0;
        if (ca > 255) ca = 255;

        const idx = rowOff + x;
        if (u32) u32[idx] = (ca << 24) | (cb << 16) | (cg << 8) | 255;
        else { const p = idx << 2; d[p] = 255; d[p + 1] = cg; d[p + 2] = cb; d[p + 3] = ca; }
      }
    }

    ctx.putImageData(img, 0, 0);
    _cache.oreGlow = c;
  }

  return makeSpriteTexture(_cache.oreGlow, true);
}

// ---------------------------------------------------------------------------
// 12. NEW: Stratified Dark Basalt / Cliff Mountain Rock PBR (256x256)
// ---------------------------------------------------------------------------

export function createRockPBRTextures(repeat = 2) {
  if (!_cache.rock) {
    const size = 256;
    const albedoC = createCanvas(size);
    const roughC = createCanvas(size);
    const aCtx = albedoC.getContext('2d');
    const rCtx = roughC.getContext('2d');
    const aImg = aCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const aU32 = IS_LITTLE_ENDIAN ? new Uint32Array(aImg.data.buffer) : null;
    const rU32 = IS_LITTLE_ENDIAN ? new Uint32Array(rImg.data.buffer) : null;
    const ad = aImg.data;
    const rd = rImg.data;
    const heights = _scratchHeights;

    const macro = buildPeriodicNoiseField(64, 4, 4, 2203, 0.56);
    const fine = buildPeriodicNoiseField(64, 16, 2, 2237, 0.54);
    const fractures = buildTileableVoronoiEdge(64, 7, 2269);
    const { i0: lx0, i1: lx1, t: ltx } = _lut64to256;
    const invSize = 1.0 / size;
    const twoPi = Math.PI * 2.0;

    for (let y = 0; y < size; y++) {
      const v5 = y * invSize * 5.0;
      const r0 = lx0[y] << 6;
      const r1 = lx1[y] << 6;
      const ty = ltx[y];
      const rowOff = y << 8;

      for (let x = 0; x < size; x++) {
        const idx = rowOff + x;
        const x0 = lx0[x];
        const x1 = lx1[x];
        const tx = ltx[x];

        const m0 = macro[r0 + x0] + (macro[r0 + x1] - macro[r0 + x0]) * tx;
        const m = m0 + (macro[r1 + x0] + (macro[r1 + x1] - macro[r1 + x0]) * tx - m0) * ty;

        const f0 = fine[r0 + x0] + (fine[r0 + x1] - fine[r0 + x0]) * tx;
        const f = f0 + (fine[r1 + x0] + (fine[r1 + x1] - fine[r1 + x0]) * tx - f0) * ty;

        // Smooth bilinear domain-warped fracture lookup -> razor-crisp rugged cliff crevices even close up!
        const wfx = x * 0.25 + (m - 0.5) * 20.0 + (f - 0.5) * 6.0;
        const wfy = y * 0.25 + (f - 0.5) * 14.0 - (m - 0.5) * 10.0;
        const wix = Math.floor(wfx);
        const wiy = Math.floor(wfy);
        const wtx = wfx - wix;
        const wty = wfy - wiy;
        const wx0 = wix & 63;
        const wx1 = (wix + 1) & 63;
        const wr0 = (wiy & 63) << 6;
        const wr1 = ((wiy + 1) & 63) << 6;
        const fr0 = fractures[wr0 + wx0] + (fractures[wr0 + wx1] - fractures[wr0 + wx0]) * wtx;
        const fr = fr0 + (fractures[wr1 + wx0] + (fractures[wr1 + wx1] - fractures[wr1 + wx0]) * wtx - fr0) * wty;

        let hg = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 3307549;
        hg = Math.imul(hg ^ (hg >>> 13), 1274126177);
        const microGrit = (((hg ^ (hg >>> 16)) & 1023) * 0.0009775171 - 0.5) * 0.095;

        // Tilted, warped sedimentary & basalt cliff strata bands
        const strata = 0.5 + 0.5 * Math.sin((v5 + x * invSize * 2.0 + (m - 0.5) * 2.1 + (f - 0.5) * 0.65) * twoPi);
        let ts = (strata - 0.22) * 1.7857;
        ts = ts <= 0 ? 0 : ts >= 1 ? 1 : ts * ts * (3 - 2 * ts);

        // Razor-thin natural rock fracture crevices
        let tc = (fr - 0.008) * 16.129;
        tc = tc <= 0 ? 0 : tc >= 1 ? 1 : tc * tc * (3 - 2 * tc);
        const crevice = (1.0 - tc) * (0.45 + 0.55 * m);

        // Ridged alpine rock crags (1 - |2*noise - 1|)
        const crag = 1.0 - Math.abs(m * 2.0 - 1.0);
        let h = crag * 0.36 + ts * 0.28 + f * 0.26 - crevice * 0.26 + microGrit;
        if (h < 0) h = 0; else if (h > 1) h = 1;
        heights[idx] = h;

        let ridge = (h - 0.52) * 2.7778;
        ridge = ridge <= 0 ? 0 : ridge >= 1 ? 1 : ridge * ridge * (3 - 2 * ridge);

        let vein = (strata - 0.60) * 3.3333;
        vein = (vein <= 0 ? 0 : vein >= 1 ? 1 : vein * vein * (3 - 2 * vein)) * (1.0 - crevice * 0.7);

        const occ = 1.0 - crevice * 0.44;
        let ar = ((44 + m * 24 + f * 20 + ridge * 28 + vein * 18) * occ + 0.5) | 0;
        let ag = ((48 + m * 22 + f * 19 + ridge * 26 + vein * 12) * occ + 0.5) | 0;
        let ab = ((55 + m * 20 + f * 18 + ridge * 25 + vein * 4) * occ + 0.5) | 0;
        if (ar < 0) ar = 0; else if (ar > 255) ar = 255;
        if (ag < 0) ag = 0; else if (ag > 255) ag = 255;
        if (ab < 0) ab = 0; else if (ab > 255) ab = 255;

        let rb = (212 + (f - 0.5) * 44 - crevice * 42 - vein * 18 + 0.5) | 0;
        if (rb < 132) rb = 132; else if (rb > 248) rb = 248;

        if (aU32) {
          aU32[idx] = 0xff000000 | (ab << 16) | (ag << 8) | ar;
          rU32[idx] = 0xff000000 | (rb << 16) | (rb << 8) | rb;
        } else {
          const p = idx << 2;
          ad[p] = ar; ad[p + 1] = ag; ad[p + 2] = ab; ad[p + 3] = 255;
          rd[p] = rb; rd[p + 1] = rb; rd[p + 2] = rb; rd[p + 3] = 255;
        }
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const normC = heightToNormalCanvas(heights, size, 4.2);
    _cache.rock = { albedoC, normC, roughC };
  }

  return {
    map: makeTexture(_cache.rock.albedoC, true, repeat),
    normalMap: makeTexture(_cache.rock.normC, false, repeat),
    roughnessMap: makeTexture(_cache.rock.roughC, false, repeat)
  };
}

// ---------------------------------------------------------------------------
// 13. Custom GLSL Shader: Layered 3D-Lit Storm Cloud Sky Dome
// ---------------------------------------------------------------------------

export function createSkyDomeMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x16283f) },
      uHorizonColor: { value: new THREE.Color(0x7c9eb8) },
      uSunColor: { value: new THREE.Color(0xffb46b) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.45, -0.7).normalize() },
      uNightFactor: { value: 0.0 },
      uStormFactor: { value: 0.35 },
      uTime: { value: 0.0 }
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uNightFactor;
      uniform float uStormFactor;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise2(p);
          p = rot * p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      float starHash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sDir = normalize(uSunDir);
        float sunAmt = max(dot(dir, sDir), 0.0);

        // Deep stormy atmospheric gradient
        vec3 col = mix(uHorizonColor, uTopColor, pow(max(h, 0.0001), 0.54));

        // Distant war-torn battlefield fiery amber horizon glow
        float azimVar = 0.55 + 0.45 * noise2(vec2(atan(dir.z, dir.x) * 2.4 + 1.1, uTime * 0.02));
        float battleBand = exp(-abs(dir.y) * 10.5) * azimVar;
        vec3 fireHaze = mix(vec3(0.95, 0.44, 0.16), vec3(0.24, 0.14, 0.09), uNightFactor);
        col += fireHaze * battleBand * (0.28 + uStormFactor * 0.18);
        col += uSunColor * exp(-abs(dir.y) * 8.0) * (0.24 - uNightFactor * 0.16);

        // Mie forward scattering & sun/moon disc behind storm deck
        col += uSunColor * pow(max(sunAmt, 0.0001), 8.0) * (0.46 - uNightFactor * 0.26);
        col += (uSunColor * 1.45 + vec3(0.32)) * smoothstep(0.9962, 0.9994, sunAmt) * (1.0 - uNightFactor * 0.52);

        // Two-layer volumetric-feeling 3D-lit storm clouds
        float cloudCover = 0.0;
        if (dir.y > 0.008) {
          float horFade = smoothstep(0.008, 0.17, dir.y);
          vec2 sunProj = normalize(sDir.xz + vec2(0.0001, 0.0001));

          // High windswept storm veil
          vec2 uvHigh = dir.xz / (dir.y + 0.34);
          float driftH = uTime * 0.009;
          float highC = fbm(uvHigh * 1.85 + vec2(driftH * 1.4, -driftH * 0.6));
          float highDens = smoothstep(0.42 - uStormFactor * 0.12, 0.80, highC) * horFade * 0.52;
          vec3 highCol = mix(
            mix(vec3(0.18, 0.22, 0.28), vec3(0.05, 0.08, 0.13), uNightFactor),
            mix(uHorizonColor * 1.1 + uSunColor * 0.32, vec3(0.18, 0.30, 0.44), uNightFactor),
            clamp(pow(max(sunAmt, 0.0001), 2.5) * 0.75 + 0.25, 0.0, 1.0)
          );
          col = mix(col, highCol, highDens);

          // Heavy brooding lower storm cloud deck with directional 3D self-shadowing
          vec2 uvLow = dir.xz / (dir.y + 0.19);
          float drift = uTime * 0.015;
          vec2 pLow = uvLow * 1.18 + vec2(drift, drift * 0.45);
          float cBase = fbm(pLow);
          float cDetail = fbm(pLow * 2.15 - vec2(drift * 1.6, -drift * 0.55));
          float c = cBase * 0.68 + cDetail * 0.32;

          // Directional offset sample toward sun/horizon yields 3D lit ridges & dark shadowed bellies
          float cLitSample = fbm(pLow + sunProj * 0.16);
          float lightDiff = clamp((c - cLitSample) * 3.8 + 0.36, 0.0, 1.0);

          float density = smoothstep(0.38 - uStormFactor * 0.16, 0.76, c) * horFade;
          cloudCover = clamp(density + highDens * 0.55, 0.0, 1.0);

          // Brooding charcoal-slate bellies + silver-blue edges + fiery amber cloud undersides near horizon
          vec3 darkBelly = mix(vec3(0.075, 0.098, 0.135), vec3(0.020, 0.032, 0.055), uNightFactor);
          vec3 silverRim = mix(vec3(0.46, 0.56, 0.66), vec3(0.16, 0.30, 0.46), uNightFactor);
          vec3 amberUnder = mix(vec3(0.95, 0.46, 0.16), vec3(0.20, 0.14, 0.12), uNightFactor);

          float underLit = exp(-dir.y * 5.2) * (1.0 - smoothstep(0.42, 0.82, cBase)) * (0.45 + 0.55 * azimVar);
          float sunEdge = pow(max(sunAmt, 0.0001), 3.2) * (1.0 - density * 0.45);
          vec3 cloudCol = mix(darkBelly, silverRim, clamp(lightDiff * 0.58 + sunEdge * 0.52, 0.0, 1.0));
          cloudCol = mix(cloudCol, amberUnder, clamp(underLit * (0.68 - uNightFactor * 0.42), 0.0, 0.72));

          // Localized intermittent storm sheet lightning illuminating cloud pockets from within
          float pulseA = sin(uTime * 1.9 + 0.7) * sin(uTime * 5.3 + 1.4) * sin(uTime * 11.7);
          float flash = smoothstep(0.84, 0.99, pulseA) * smoothstep(0.20, 0.85, uStormFactor);
          float boltPocket = smoothstep(0.54, 0.82, cBase) * smoothstep(0.50, 0.78, noise2(uvLow * 0.85 + vec2(floor(uTime * 0.7), 2.3)));
          cloudCol += vec3(0.42, 0.84, 1.25) * flash * boltPocket * 1.15;

          col = mix(col, cloudCol, density * 0.92);
        }

        // Crisp stars ONLY when uNightFactor > 0.65 and peeking through cloud breaks
        if (uNightFactor > 0.65 && h > 0.08) {
          float s = starHash(floor(dir * 310.0));
          float twinkle = 0.68 + 0.32 * sin(uTime * 2.8 + s * 64.0);
          float nightMask = smoothstep(0.65, 0.98, uNightFactor);
          float star = smoothstep(0.9968, 0.9996, s) * twinkle * nightMask * (1.0 - cloudCover * 0.90);
          vec3 starCol = mix(vec3(0.76, 0.90, 1.0), vec3(1.0, 0.94, 0.82), fract(s * 37.0));
          col += starCol * star * 1.35;
        }

        // Below-horizon fog continuity
        if (dir.y < 0.0) {
          col = mix(uHorizonColor * 0.42, uTopColor * 0.22, clamp(-dir.y * 4.5, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 14. Custom GLSL Shader: Faceted Internal-Refraction Amber-Gold Ore Crystals
// ---------------------------------------------------------------------------

export function createOreShaderMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 }
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        mat3 instNormMat = mat3(modelMatrix) * mat3(instanceMatrix);
        vNormal = normalize(instNormMat * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      // Lightweight 2D Voronoi cellular refraction pattern inside crystal volume
      float crystalVoronoi(vec2 p) {
        vec2 n = floor(p);
        vec2 f = fract(p);
        float md = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash22(n + g);
            vec2 r = g + 0.15 + 0.70 * o - f;
            float d = dot(r, r);
            if (d < md) {
              md2 = md;
              md = d;
            } else if (d < md2) {
              md2 = d;
            }
          }
        }
        return clamp(sqrt(md2) - sqrt(md), 0.0, 1.0);
      }

      void main() {
        vec3 smoothN = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);

        // Crisp geometric crystal facet normal blended with vertex normal
        vec3 rawFace = cross(dFdx(vWorldPos), dFdy(vWorldPos));
        float faceLen = length(rawFace);
        vec3 faceN = faceLen > 0.00001 ? (rawFace / faceLen) : smoothN;
        if (dot(faceN, smoothN) < 0.0) faceN = -faceN;
        vec3 n = normalize(mix(smoothN, faceN, 0.72));

        // Dual directional lights (warm dusk key + cool storm fill) for crisp facet contrast
        vec3 keyDir = normalize(vec3(0.45, 0.84, 0.32));
        vec3 rimDir = normalize(vec3(-0.62, 0.48, -0.58));
        float ndl = max(dot(n, keyDir), 0.0);
        float rimNdl = max(dot(n, rimDir), 0.0);

        vec3 hVec = normalize(keyDir + v);
        float specSharp = pow(max(dot(n, hVec), 0.0001), 46.0);
        float specBroad = pow(max(dot(n, hVec), 0.0001), 12.0);
        float fresnel = pow(max(1.0 - max(dot(n, v), 0.0), 0.0001), 2.5);

        // Simulated internal crystal refraction & Voronoi mineral planes
        vec3 refr = refract(-v, n, 0.62);
        vec2 internalUv = vLocalPos.xz * 2.4 + refr.xz * 1.15 + vec2(vLocalPos.y * 0.85, -vLocalPos.y * 0.65);
        float cellEdge = 1.0 - smoothstep(0.02, 0.24, crystalVoronoi(internalUv + uTime * 0.04));
        float shimmerWave = 0.5 + 0.5 * sin(vLocalPos.y * 5.2 + dot(vWorldPos.xz, vec2(0.55, 0.42)) - uTime * 2.4);
        float internalGlow = cellEdge * (0.45 + 0.55 * shimmerWave);

        // Vertical subsurface translucency (deep honey amber base -> luminous golden tips)
        float tipGlow = smoothstep(0.30, 2.25, vLocalPos.y);
        float pulse = 0.90 + 0.10 * sin(uTime * 2.4 + vWorldPos.x * 0.42 + vWorldPos.z * 0.36);

        // Rich saturated amber-gold palette tuned for selective Bloom (warm aura, zero white blowout)
        vec3 deepHoney = vec3(0.24, 0.075, 0.004);
        vec3 amberCore = vec3(0.84, 0.44, 0.015);
        vec3 liquidGold = vec3(1.08, 0.68, 0.065);
        vec3 specGlint = vec3(1.32, 0.96, 0.28);

        vec3 col = mix(deepHoney, amberCore, clamp(ndl * 0.78 + rimNdl * 0.22 + 0.14, 0.0, 1.0));
        col = mix(col, liquidGold, clamp(tipGlow * 0.50 + fresnel * 0.36 + internalGlow * 0.32, 0.0, 1.0));
        col += vec3(0.98, 0.62, 0.05) * (specBroad * 0.22 + internalGlow * 0.18);
        col += specGlint * specSharp * 0.72;
        col *= pulse;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 15. Custom GLSL Shader: Jagged Multi-Forked High-Voltage Tesla Arc
// ---------------------------------------------------------------------------

export function createEnergyBoltMaterial(colorHex = 0x00e5ff) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uColor: { value: new THREE.Color(colorHex) },
      uAlpha: { value: 1.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uAlpha;
      varying vec2 vUv;

      float tri(float x) {
        return abs(fract(x) * 2.0 - 1.0) * 2.0 - 1.0;
      }

      float boltOffset(float y, float t, float seed) {
        float snapT = floor(t * 24.0) * 0.37 + t * 2.4;
        return tri(y * 3.8 + snapT + seed) * 0.14
             + tri(y * 9.4 - snapT * 1.4 + seed * 2.1) * 0.068
             + tri(y * 23.0 + snapT * 2.1 + seed * 3.7) * 0.028;
      }

      void main() {
        float endTaper = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
        float edgeMask = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));

        float mainX = 0.5 + boltOffset(vUv.y, uTime, 0.0) * endTaper;
        float mainDist = abs(vUv.x - mainX);

        float secX = 0.5 + boltOffset(vUv.y * 1.15 + 0.4, uTime * 1.18, 1.9) * 1.32 * endTaper;
        float secDist = abs(vUv.x - secX);

        float forkEnv = smoothstep(0.18, 0.45, vUv.y) * (1.0 - smoothstep(0.55, 0.88, vUv.y));
        float forkDrift = (vUv.y - 0.35) * 0.65 * sign(sin(floor(uTime * 12.0) * 3.1 + 0.5));
        float forkX = mainX + forkDrift + boltOffset(vUv.y * 1.7, uTime * 1.35, 4.3) * 0.65;
        float forkDist = abs(vUv.x - forkX);

        float core = 1.0 - smoothstep(0.0, 0.055, mainDist);
        float innerGlow = 1.0 - smoothstep(0.015, 0.16, mainDist);
        float outerHalo = (1.0 - smoothstep(0.04, 0.42, mainDist)) * 0.68;
        float branch = (1.0 - smoothstep(0.0, 0.05, secDist)) * 0.72 + (1.0 - smoothstep(0.02, 0.15, secDist)) * 0.36;
        float fork = (1.0 - smoothstep(0.0, 0.042, forkDist)) * forkEnv * 0.62;

        float flicker = 0.82 + 0.18 * sin(uTime * 72.0 + vUv.y * 18.0);
        vec3 col = uColor * (outerHalo * 1.35 + innerGlow * 1.15 + branch * 1.1 + fork * 1.2)
                 + vec3(1.85, 2.35, 2.75) * (core * 0.95 + branch * 0.25);
        col *= flicker;

        float alpha = clamp((core + innerGlow * 0.72 + outerHalo * 0.55 + branch * 0.52 + fork * 0.5) * edgeMask, 0.0, 1.0) * uAlpha;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 16. Custom GLSL Shader: Translucent Hex-Grid Fresnel Iron Shield Dome
// ---------------------------------------------------------------------------

export function createShieldDomeMaterial(colorHex = 0x00e5ff) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uColor: { value: new THREE.Color(colorHex) },
      uAlpha: { value: 1.0 }
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uAlpha;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      float hexDist(vec2 p) {
        p = abs(p);
        return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
      }

      vec2 hexPattern(vec2 uv) {
        vec2 r = vec2(1.0, 1.7320508);
        vec2 h = r * 0.5;
        vec2 a = mod(uv, r) - h;
        vec2 b = mod(uv - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        vec2 id = uv - gv;
        float d = 0.5 - hexDist(gv);
        float line = 1.0 - smoothstep(0.018, 0.058, d);
        float cellRand = fract(sin(dot(floor(id * 2.0 + 0.5), vec2(127.1, 311.7))) * 43758.5453);
        return vec2(line, cellRand);
      }

      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float facing = abs(dot(n, v));
        float fresnel = pow(max(1.0 - facing, 0.0001), 2.8);

        // Seamless integer-wrapped spherical hex coordinates (24 exact columns, zero back seam)
        vec3 d = normalize(vLocalPos);
        float azim = atan(d.z, d.x) / 6.2831853 + 0.5;
        float polar = acos(clamp(d.y, 0.0, 1.0)) / 1.5707963;
        vec2 suv = vec2(azim * 24.0, polar * 10.392305);
        vec2 hp = hexPattern(suv);
        float apexFade = 1.0 - smoothstep(0.92, 0.995, d.y);
        float hexLine = hp.x * apexFade;
        float cellPulse = (0.5 + 0.5 * sin(uTime * 2.8 + hp.y * 18.0)) * apexFade;

        // Crisp rising energy scanline + luminous ground contact ring
        float scanWave = sin(vLocalPos.y * 0.52 - uTime * 3.4);
        float scan = smoothstep(0.86, 0.99, scanWave);
        float baseRim = 1.0 - smoothstep(0.0, 2.2, vLocalPos.y);

        // Ultra-clear center interior so buildings & Tesla coils inside remain crisply visible
        float centerVeil = 0.032 + cellPulse * 0.025;
        float rimGlow = fresnel * 0.72;
        float hexVis = hexLine * (0.14 + fresnel * 0.76 + scan * 0.52 + baseRim * 0.35);
        float intensity = centerVeil + rimGlow + hexVis + scan * 0.24 + baseRim * 0.72;

        vec3 col = mix(
          uColor * 1.15,
          vec3(0.75, 1.55, 1.95),
          clamp(baseRim * 0.45 + scan * 0.45 + fresnel * 0.32, 0.0, 1.0)
        );
        gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.84) * uAlpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 17. Custom GLSL Shader: Structured Orbital Ion Strike Plasma Pillar
// ---------------------------------------------------------------------------

export function createIonBeamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uAlpha: { value: 1.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float facing = abs(dot(n, v));

        float edgeMask = pow(max(facing, 0.0001), 1.45);
        float tightCore = pow(max(facing, 0.0001), 3.8);

        float s1 = 0.5 + 0.5 * sin(vUv.x * 18.8495 + vUv.y * 26.0 + uTime * 20.0);
        float s2 = 0.5 + 0.5 * sin(vUv.x * 31.4159 - vUv.y * 38.0 + uTime * 30.0);
        float helix1 = pow(max(s1, 0.0001), 4.5);
        float helix2 = pow(max(s2, 0.0001), 5.5);

        float ripple = 0.86 + 0.14 * sin(vUv.y * 65.0 + uTime * 42.0);

        float bottomFade = smoothstep(0.0, 0.05, vUv.y);
        float topFade = 1.0 - smoothstep(0.62, 1.0, vUv.y);
        float groundFlare = (1.0 - smoothstep(0.02, 0.22, vUv.y)) * 0.45;
        float vFade = bottomFade * topFade;

        vec3 deepCobalt = vec3(0.02, 0.36, 1.02);
        vec3 vividCyan = vec3(0.12, 0.84, 1.38);
        vec3 hotCore = vec3(1.52, 2.08, 2.48);

        float plasmaEnergy = clamp(tightCore * 0.88 + helix1 * 0.42 + helix2 * 0.28 + groundFlare, 0.0, 1.0);
        vec3 col = mix(deepCobalt, vividCyan, smoothstep(0.08, 0.62, plasmaEnergy));
        col = mix(col, hotCore, smoothstep(0.58, 0.96, tightCore + helix1 * 0.22));
        col *= ripple;

        float alpha = (tightCore * 0.78 + (helix1 * 0.36 + helix2 * 0.24) * edgeMask + edgeMask * 0.16) * vFade * uAlpha;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 18. Custom GLSL Shader: Expanding Tactical / Blast Shockwave Ring
// ---------------------------------------------------------------------------

export function createShockwaveMaterial(colorHex = 0x00e5ff) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uProgress: { value: 0.0 },
      uColor: { value: new THREE.Color(colorHex) }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - vec2(0.5);
        float dist = length(p) * 2.0;
        float ang = atan(p.y, p.x);

        float streak = 0.86 + 0.14 * sin(ang * 18.0 + uProgress * 9.0);
        float ring1 = smoothstep(0.64, 0.87, dist) * (1.0 - smoothstep(0.90, 0.995, dist));
        float ring2 = smoothstep(0.42, 0.56, dist) * (1.0 - smoothstep(0.58, 0.70, dist)) * 0.42;
        float lifeFade = pow(max(1.0 - clamp(uProgress, 0.0, 1.0), 0.0001), 1.35);

        float alpha = clamp((ring1 + ring2) * streak * lifeFade, 0.0, 1.0);
        vec3 col = mix(uColor * 1.65, vec3(1.85, 2.15, 2.35), ring1 * 0.42);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 19. NEW Custom GLSL Shader: Volumetric Searchlight God-Ray Beam
// ---------------------------------------------------------------------------

export function createVolumetricBeamMaterial(colorHex = 0x8ed8ff, opacity = 0.22) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vViewPos = mvPos.xyz;
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;

      void main() {
        vec3 n = normalize(vViewNormal);
        vec3 v = normalize(-vViewPos);

        // Soft volumetric Fresnel edge dissolution (zero sharp cone borders)
        float edgeFade = pow(max(abs(dot(n, v)), 0.0001), 2.2);

        // Smooth emitter-lens entry (0..0.12) & skyward atmospheric dissipation (0.15..1.0)
        float vFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.15, 1.0, vUv.y));

        // Subtle drifting atmospheric dust motes & volumetric haze shafts
        float shaft = 0.88 + 0.12 * sin(vUv.x * 12.56637 + uTime * 0.45);
        float dust = 0.84 + 0.16 * sin(vWorldPos.y * 0.55 - uTime * 1.15 + vWorldPos.x * 0.22)
                                 * cos(vWorldPos.z * 0.28 + uTime * 0.65);

        float sourceBoost = 1.0 + (1.0 - smoothstep(0.0, 0.35, vUv.y)) * 0.45;
        vec3 col = uColor * sourceBoost;
        float alpha = clamp(edgeFade * vFade * shaft * dust * uOpacity, 0.0, 1.0);

        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 20. NEW Post-Processing ShaderPass Object: Filmic Cinematic Grade Shader
// ---------------------------------------------------------------------------

export function createCinematicGradeShader() {
  return {
    name: 'CinematicGradeShader',
    uniforms: {
      tDiffuse: { value: null },
      uVignette: { value: 0.32 },
      uChromatic: { value: 0.00022 },
      uContrast: { value: 1.07 },
      uWarmth: { value: 0.04 },
      uTime: { value: 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uVignette;
      uniform float uChromatic;
      uniform float uContrast;
      uniform float uWarmth;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        // 1. Radial lens chromatic aberration (razor-sharp center, subtle combat shockwave fringe at edges)
        vec2 fromCenter = vUv - vec2(0.5);
        float r2 = dot(fromCenter, fromCenter);
        vec2 caOffset = fromCenter * (uChromatic * (1.0 + r2 * 3.6));

        vec4 baseSample = texture2D(tDiffuse, vUv);
        float rChan = texture2D(tDiffuse, clamp(vUv + caOffset, 0.001, 0.999)).r;
        float gChan = baseSample.g;
        float bChan = texture2D(tDiffuse, clamp(vUv - caOffset, 0.001, 0.999)).b;
        vec3 col = max(vec3(rChan, gChan, bChan), vec3(0.0));

        // 2. Linear-HDR-safe filmic S-curve contrast around 18% photographic mid-grey (preserves HDR before OutputPass ACES)
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float pLuma = luma / (1.0 + luma);
        float contrastAmt = clamp(uContrast, 0.75, 1.45);
        vec3 pivoted = pow(max(col / 0.18, vec3(0.00001)), vec3(contrastAmt)) * 0.18;
        float curveWeight = 0.62 / (1.0 + luma * 0.55);
        col = mix(col, pivoted, curveWeight);

        // 3. Subtle cinematic split-toning: cool storm-teal shadows & warm amber highlights (adapts to night uWarmth < 0)
        float shadowMask = pow(max(1.0 - pLuma, 0.0001), 2.4);
        float highlightMask = smoothstep(0.16, 0.74, pLuma);
        vec3 tealShadowTint = vec3(0.955, 1.005, 1.055);
        col = mix(col, col * tealShadowTint, shadowMask * 0.42);

        vec3 warmGain = vec3(
          1.0 + uWarmth * 1.15,
          1.0 + uWarmth * 0.30,
          1.0 - uWarmth * 1.05
        );
        col = mix(col, col * warmGain, highlightMask * 0.68);

        // 4. Radial cinematic lens vignette
        vec2 vigPos = fromCenter * vec2(2.0, 1.84);
        float vigDist = dot(vigPos, vigPos);
        float vig = 1.0 - smoothstep(0.42, 1.68, vigDist) * clamp(uVignette, 0.0, 0.85);
        col *= vig;

        // 5. Micro film grain (luminance-scaled so dark shadows stay clean and crisp)
        float grainSeed = dot(vUv * vec2(1280.0, 720.0) + fract(uTime * 13.7) * 97.0, vec2(12.9898, 78.233));
        float grain = fract(sin(grainSeed) * 43758.5453) - 0.5;
        col += grain * (0.003 + 0.011 * (col / (1.0 + col)));

        gl_FragColor = vec4(max(col, vec3(0.0)), baseSample.a);
      }
    `
  };
}
