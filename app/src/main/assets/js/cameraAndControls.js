// Vasfront 2.0 — Smooth RTS <-> FPS Camera Transitions, PBR Tank Cockpit, Suspension Motion & Touch/Desktop Controls
import * as THREE from 'three';
import { HALF_WORLD } from './config.js';
import { audioEngine } from './audio.js';
import { nativeBridge } from './nativeBridge.js';
import {
  createMuzzleFlashTexture,
  createArmorPBRTextures,
  createRiflePBRTextures,
  createMuzzleFlameTexture
} from './textures.js';

export class CameraAndControlSystem {
  constructor(rendererObj, sim, world, uiCallbacks) {
    this.rendererObj = rendererObj;
    this.camera = rendererObj.camera;
    this.canvas = rendererObj.canvas;
    this.sim = sim;
    this.world = world;
    this.ui = uiCallbacks;

    this.mode = 'rts'; // 'rts' | 'transition_to_fps' | 'fps' | 'transition_to_rts'
    this.transitionProgress = 0;
    this.transitionDuration = 0.55;
    this.transStartPos = new THREE.Vector3();
    this.transStartTarget = new THREE.Vector3();

    // RTS Camera Focus
    this.rtsTarget = new THREE.Vector3(-56, 0.4, 52);
    this.rtsDistance = 54;
    this.rtsPitch = 0.86;
    this.rtsYaw = 0.0;

    // FPS Cockpit State
    this.fpsAimPitch = 0.0;
    this.fpsRecoilKick = 0.0;
    this.fpsMuzzleFlashTimer = 0.0;
    this.elapsed = 0.0;
    this.cockpitBobBlend = 0.0;
    this.keys = new Set();
    this.moveStick = { x: 0, y: 0 };
    this.aimStick = { x: 0, y: 0 };

    // Build / Superweapon targeting mode
    this.pendingBuildType = null;
    this.pendingSpecialType = null;

    // Raycaster & pointer state
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.pointers = new Map();
    this.dragMoved = false;
    this.lastTapPos = { x: 0, y: 0 };
    this.prevPinchDist = 0;

    this._createCockpitBarrel();
    this._createRifleCockpit();
    this.transitionDuration = 0.72;
    this._bindInputs();
  }

  _createCockpitBarrel() {
    this.cockpitGroup = new THREE.Group();

    // Real welded gunmetal PBR maps for authentic metallic highlights & edge wear
    const armorTex = createArmorPBRTextures('#3e4752', 'none', 'steel');
    for (const tex of [armorTex.map, armorTex.normalMap, armorTex.roughnessMap, armorTex.metalnessMap]) {
      if (tex) tex.repeat.set(2, 2);
    }

    const gunMetal = new THREE.MeshStandardMaterial({
      color: 0xc2cdd8,
      map: armorTex.map,
      normalMap: armorTex.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: armorTex.roughnessMap,
      metalnessMap: armorTex.metalnessMap,
      metalness: 0.90,
      roughness: 0.34
    });

    const darkArmor = new THREE.MeshStandardMaterial({
      color: 0x626f7e,
      map: armorTex.map,
      normalMap: armorTex.normalMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: armorTex.roughnessMap,
      metalnessMap: armorTex.metalnessMap,
      metalness: 0.84,
      roughness: 0.46
    });

    const wearCollarMat = new THREE.MeshStandardMaterial({
      color: 0xdbe5ef,
      map: armorTex.map,
      normalMap: armorTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: armorTex.roughnessMap,
      metalnessMap: armorTex.metalnessMap,
      metalness: 0.96,
      roughness: 0.24
    });

    const heatVentMat = new THREE.MeshStandardMaterial({
      color: 0x161b22,
      metalness: 0.72,
      roughness: 0.64
    });

    const boreDarkMat = new THREE.MeshStandardMaterial({
      color: 0x07090d,
      metalness: 0.2,
      roughness: 0.95
    });

    const cyanOptic = new THREE.MeshBasicMaterial({ color: 0x00e5ff, toneMapped: false });
    const amberOptic = new THREE.MeshBasicMaterial({ color: 0xffb300, toneMapped: false });

    // Dual heavy tank barrels (right-offset optical commander/gunner view)
    for (const bx of [0.16, 0.46]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.094, 2.55, 18), gunMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(bx, -0.34, -1.65);

      // Reinforced breech shroud & gunmetal wear ring near mantlet
      const breech = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.36, 18), darkArmor);
      breech.rotation.x = Math.PI / 2;
      breech.position.set(bx, -0.34, -0.94);

      const breechWear = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.011, 8, 18), wearCollarMat);
      breechWear.position.set(bx, -0.34, -1.12);

      // Tapered bore evacuator mid-sleeve with machined wear bands
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.110, 0.110, 0.44, 18), darkArmor);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(bx, -0.34, -1.56);

      const sleeveBevelBack = new THREE.Mesh(new THREE.CylinderGeometry(0.110, 0.088, 0.09, 18), gunMetal);
      sleeveBevelBack.rotation.x = Math.PI / 2;
      sleeveBevelBack.position.set(bx, -0.34, -1.30);

      const sleeveBevelFront = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.110, 0.09, 18), gunMetal);
      sleeveBevelFront.rotation.x = Math.PI / 2;
      sleeveBevelFront.position.set(bx, -0.34, -1.82);

      const sleeveBandRear = new THREE.Mesh(new THREE.TorusGeometry(0.111, 0.009, 8, 18), wearCollarMat);
      sleeveBandRear.position.set(bx, -0.34, -1.38);

      const sleeveBandFront = new THREE.Mesh(new THREE.TorusGeometry(0.111, 0.009, 8, 18), wearCollarMat);
      sleeveBandFront.position.set(bx, -0.34, -1.74);

      this.cockpitGroup.add(
        barrel,
        breech,
        breechWear,
        sleeve,
        sleeveBevelBack,
        sleeveBevelFront,
        sleeveBandRear,
        sleeveBandFront
      );

      // Dark thermal heat-vent rings along forward barrel jacket
      for (const vz of [-2.02, -2.22, -2.42, -2.62]) {
        const ventRing = new THREE.Mesh(new THREE.CylinderGeometry(0.083, 0.083, 0.032, 16), heatVentMat);
        ventRing.rotation.x = Math.PI / 2;
        ventRing.position.set(bx, -0.34, vz);
        this.cockpitGroup.add(ventRing);
      }

      // Brushed gunmetal wear collar just behind muzzle brake
      const muzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.078, 0.055, 16), wearCollarMat);
      muzzleCollar.rotation.x = Math.PI / 2;
      muzzleCollar.position.set(bx, -0.34, -2.74);

      // Slotted heavy muzzle brake with recessed blast ports & scorched crown
      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.164, 0.32), darkArmor);
      brake.position.set(bx, -0.34, -2.93);

      const brakeCrown = new THREE.Mesh(new THREE.BoxGeometry(0.194, 0.172, 0.055), wearCollarMat);
      brakeCrown.position.set(bx, -0.34, -3.08);

      const boreCap = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.03, 14), boreDarkMat);
      boreCap.rotation.x = Math.PI / 2;
      boreCap.position.set(bx, -0.34, -3.105);

      this.cockpitGroup.add(muzzleCollar, brake, brakeCrown, boreCap);

      // Twin slotted side vents on each muzzle brake
      for (const sz of [-2.86, -2.97]) {
        const ventSlot = new THREE.Mesh(new THREE.BoxGeometry(0.192, 0.095, 0.044), heatVentMat);
        ventSlot.position.set(bx, -0.34, sz);
        this.cockpitGroup.add(ventSlot);
      }
    }

    // Center-mounted coaxial heavy MG with perforated cooling jacket & heat-vent rings
    const mgHousing = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.082, 0.56), darkArmor);
    mgHousing.position.set(0.31, -0.39, -0.92);

    const mgShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.72, 12), gunMetal);
    mgShroud.rotation.x = Math.PI / 2;
    mgShroud.position.set(0.31, -0.386, -1.42);

    const mgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.46, 10), wearCollarMat);
    mgBarrel.rotation.x = Math.PI / 2;
    mgBarrel.position.set(0.31, -0.386, -1.96);

    const mgTip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.08, 10), heatVentMat);
    mgTip.rotation.x = Math.PI / 2;
    mgTip.position.set(0.31, -0.386, -2.21);

    this.cockpitGroup.add(mgHousing, mgShroud, mgBarrel, mgTip);

    for (const mz of [-1.20, -1.34, -1.48, -1.62]) {
      const mgRing = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.024, 12), heatVentMat);
      mgRing.rotation.x = Math.PI / 2;
      mgRing.position.set(0.31, -0.386, mz);
      this.cockpitGroup.add(mgRing);
    }

    // Armored gun mantlet collar, sloped glacis lip, reinforcement ribs & optical sensors
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.30, 0.48), darkArmor);
    mantlet.position.set(0.31, -0.50, -0.62);

    const mantletLip = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.38), gunMetal);
    mantletLip.position.set(0.31, -0.355, -0.66);
    mantletLip.rotation.x = -0.18;

    const rangefinder = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.22), darkArmor);
    rangefinder.position.set(-0.07, -0.38, -0.74);

    const rfLens = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.038, 0.02), amberOptic);
    rfLens.position.set(-0.07, -0.375, -0.855);

    const ribLeft = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.34), wearCollarMat);
    ribLeft.position.set(0.02, -0.44, -0.70);
    const ribRight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.34), wearCollarMat);
    ribRight.position.set(0.60, -0.44, -0.70);

    const led1 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.016, 0.02), cyanOptic);
    led1.position.set(0.16, -0.345, -0.86);
    const led2 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.016, 0.02), cyanOptic);
    led2.position.set(0.46, -0.345, -0.86);
    this.cockpitGroup.add(mantlet, mantletLip, rangefinder, rfLens, ribLeft, ribRight, led1, led2);

    // 3D Muzzle flash star planes (hidden except during cannon recoil flash!)
    const flashTex = createMuzzleFlashTexture();
    const flashMat = new THREE.MeshBasicMaterial({
      map: flashTex,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    this.muzzleFlashGroup = new THREE.Group();
    this.muzzleFlashGroup.position.set(0.31, -0.34, -3.18);
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 1.52), flashMat);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.90), flashMat);
    f2.rotation.y = Math.PI / 2;
    this.muzzleFlashGroup.add(f1, f2);
    this.muzzleFlashGroup.visible = false;
    this.cockpitGroup.add(this.muzzleFlashGroup);

    this.cockpitGroup.visible = false;
    this.camera.add(this.cockpitGroup);
    this.rendererObj.registerNoReflect?.(this.cockpitGroup);
    if (!this.rendererObj.scene.children.includes(this.camera)) {
      this.rendererObj.scene.add(this.camera);
    }
  }

  _createRifleCockpit() {
    this.rifleCockpitGroup = new THREE.Group();
    this.rifleBasePos = new THREE.Vector3(0.20, -0.142, -0.52);
    this.rifleCockpitGroup.position.copy(this.rifleBasePos);
    this.rifleCockpitGroup.rotation.set(0.03, 0.23, 0.02);

    const riflePbr = createRiflePBRTextures();
    const scaleGeoUvs = (geo, sx = 5.2, sy = 5.2) => {
      const uv = geo.attributes.uv;
      if (!uv) return geo;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
      }
      uv.needsUpdate = true;
      return geo;
    };

    const extrudeSide = (points, width, {
      bevel = 0.004,
      bevelSize = null,
      bevelSegs = 2,
      uvScale = 5.2,
      holes = null,
      x = 0, y = 0, z = 0,
      rx = 0, ry = 0, rz = 0
    } = {}) => {
      const shape = new THREE.Shape();
      shape.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
      shape.closePath();
      if (holes) {
        for (const hPts of holes) {
          const hp = new THREE.Path();
          hp.moveTo(hPts[0][0], hPts[0][1]);
          for (let i = 1; i < hPts.length; i++) hp.lineTo(hPts[i][0], hPts[i][1]);
          hp.closePath();
          shape.holes.push(hp);
        }
      }
      const bSize = bevelSize !== null ? bevelSize : bevel;
      const innerDepth = Math.max(0.003, width - bevel * 2);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: innerDepth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bSize,
        bevelSegments: bevelSegs,
        curveSegments: 6
      });
      geo.translate(0, 0, -innerDepth * 0.5);
      geo.rotateY(-Math.PI / 2); // +shapeX -> +Z, +shapeY -> +Y, depth -> X
      scaleGeoUvs(geo, uvScale, uvScale);
      if (rx) geo.rotateX(rx);
      if (ry) geo.rotateY(ry);
      if (rz) geo.rotateZ(rz);
      geo.translate(x, y, z);
      return geo;
    };

    const extrudeFront = (points, depth, {
      bevel = 0.0025,
      bevelSize = null,
      bevelSegs = 2,
      uvScale = 7.5,
      holes = null,
      x = 0, y = 0, z = 0
    } = {}) => {
      const shape = new THREE.Shape();
      shape.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
      shape.closePath();
      if (holes) {
        for (const hPts of holes) {
          const hp = new THREE.Path();
          hp.moveTo(hPts[0][0], hPts[0][1]);
          for (let i = 1; i < hPts.length; i++) hp.lineTo(hPts[i][0], hPts[i][1]);
          hp.closePath();
          shape.holes.push(hp);
        }
      }
      const bSize = bevelSize !== null ? bevelSize : bevel;
      const innerDepth = Math.max(0.003, depth - bevel * 2);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: innerDepth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bSize,
        bevelSegments: bevelSegs,
        curveSegments: 6
      });
      geo.translate(0, 0, -innerDepth * 0.5);
      scaleGeoUvs(geo, uvScale, uvScale);
      geo.translate(x, y, z);
      return geo;
    };

    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0xaab6c4,
      map: riflePbr.map,
      normalMap: riflePbr.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: riflePbr.roughnessMap,
      roughness: 0.40,
      metalness: 0.82
    });
    const machinedSteelMat = new THREE.MeshStandardMaterial({
      color: 0xc4d0de,
      map: riflePbr.map,
      normalMap: riflePbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: riflePbr.roughnessMap,
      roughness: 0.34,
      metalness: 0.88
    });
    const carbonPolymerMat = new THREE.MeshStandardMaterial({
      color: 0x5c6674,
      map: riflePbr.map,
      normalMap: riflePbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: riflePbr.roughnessMap,
      roughness: 0.54,
      metalness: 0.32
    });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: 0x181f28,
      roughness: 0.58,
      metalness: 0.70
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x262e38,
      roughness: 0.80,
      metalness: 0.08
    });
    const kevlarMat = new THREE.MeshStandardMaterial({
      color: 0x1b222b,
      roughness: 0.90,
      metalness: 0.04
    });
    const knuckleArmorMat = new THREE.MeshStandardMaterial({
      color: 0x3b4654,
      map: riflePbr.map,
      normalMap: riflePbr.normalMap,
      roughnessMap: riflePbr.roughnessMap,
      roughness: 0.38,
      metalness: 0.58
    });

    // 1. Sculpted ExtrudeGeometry Beveled Upper & Lower Receivers + Controls
    const upperGeo = extrudeSide([
      [-0.172, 0.002],
      [0.165, 0.002],
      [0.178, 0.022],
      [0.158, 0.044],
      [-0.168, 0.044]
    ], 0.062, { bevel: 0.0055, bevelSize: 0.0045, bevelSegs: 2, uvScale: 5.5 });
    this.rifleCockpitGroup.add(new THREE.Mesh(upperGeo, gunmetalMat));

    // Brass deflector & beveled left receiver reinforcement rib
    const recRibGeo = extrudeSide([
      [-0.155, 0.006],
      [0.115, 0.006],
      [0.130, 0.036],
      [-0.145, 0.036]
    ], 0.010, { bevel: 0.0025, x: -0.032, uvScale: 6.0 });
    this.rifleCockpitGroup.add(new THREE.Mesh(recRibGeo, machinedSteelMat));

    // Charging handle T-latch at rear upper receiver
    const chargingHandle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.026), machinedSteelMat);
    chargingHandle.position.set(0, 0.034, 0.184);
    this.rifleCockpitGroup.add(chargingHandle);

    // Bolt carrier plate & bolt-catch paddle facing left camera angle
    const boltCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.018, 0.095), machinedSteelMat);
    boltCarrier.position.set(-0.034, 0.020, -0.035);
    this.rifleCockpitGroup.add(boltCarrier);

    const boltCatch = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.018), darkAnodizedMat);
    boltCatch.position.set(-0.035, -0.008, -0.015);
    this.rifleCockpitGroup.add(boltCatch);

    const selectorSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.009, 0.028), machinedSteelMat);
    selectorSwitch.position.set(-0.035, -0.014, 0.088);
    selectorSwitch.rotation.x = -0.35;
    this.rifleCockpitGroup.add(selectorSwitch);

    // Lower receiver with flared magwell collar
    const lowerGeo = extrudeSide([
      [-0.125, -0.046],
      [-0.018, -0.048],
      [0.012, -0.024],
      [0.152, -0.024],
      [0.156, 0.004],
      [-0.122, 0.004]
    ], 0.056, { bevel: 0.005, bevelSize: 0.004, bevelSegs: 2, uvScale: 5.5 });
    this.rifleCockpitGroup.add(new THREE.Mesh(lowerGeo, carbonPolymerMat));

    // Trigger guard bow & machined steel curved trigger
    const guardGeo = extrudeSide([
      [-0.012, -0.024],
      [-0.005, -0.056],
      [0.072, -0.056],
      [0.082, -0.024],
      [0.072, -0.024],
      [0.064, -0.048],
      [0.004, -0.048],
      [-0.003, -0.024]
    ], 0.014, { bevel: 0.0018, bevelSegs: 1 });
    this.rifleCockpitGroup.add(new THREE.Mesh(guardGeo, gunmetalMat));

    const triggerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.008), machinedSteelMat);
    triggerBlade.position.set(0, -0.034, 0.042);
    triggerBlade.rotation.x = 0.28;
    this.rifleCockpitGroup.add(triggerBlade);

    // Ergonomic sculpted pistol grip
    const gripGeo = extrudeSide([
      [0.082, -0.022],
      [0.148, -0.022],
      [0.174, -0.118],
      [0.116, -0.132],
      [0.092, -0.064]
    ], 0.038, { bevel: 0.005, bevelSegs: 2, uvScale: 6.5 });
    this.rifleCockpitGroup.add(new THREE.Mesh(gripGeo, carbonPolymerMat));

    // Curved 38-round polymer/steel tactical magazine + baseplate bumper
    const magGeo = extrudeSide([
      [-0.108, -0.038],
      [-0.032, -0.038],
      [-0.058, -0.172],
      [-0.132, -0.156]
    ], 0.034, { bevel: 0.0035, bevelSegs: 2, uvScale: 6.0 });
    this.rifleCockpitGroup.add(new THREE.Mesh(magGeo, knuckleArmorMat));

    const magBasePad = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.014, 0.078), darkAnodizedMat);
    magBasePad.position.set(0, -0.168, -0.095);
    magBasePad.rotation.x = -0.22;
    this.rifleCockpitGroup.add(magBasePad);

    // Skeletonized adjustable carbine stock (kept strictly clear of camera near=0.12)
    const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.16, 12), gunmetalMat);
    bufferTube.rotation.x = Math.PI / 2;
    bufferTube.position.set(0, 0.012, 0.22);
    this.rifleCockpitGroup.add(bufferTube);

    const stockGeo = extrudeSide([
      [0.165, 0.028],
      [0.312, 0.030],
      [0.320, -0.068],
      [0.275, -0.068],
      [0.205, -0.012],
      [0.165, -0.008]
    ], 0.044, {
      bevel: 0.004,
      bevelSegs: 2,
      uvScale: 5.8,
      holes: [[
        [0.225, -0.002],
        [0.258, -0.026],
        [0.292, -0.026],
        [0.290, 0.004]
      ]]
    });
    this.rifleCockpitGroup.add(new THREE.Mesh(stockGeo, carbonPolymerMat));

    // 2. Perforated Vented Barrel Shroud Revealing Rifled Inner Barrel & Slotted Muzzle Brake
    // Machined rifled inner steel barrel + stainless gas tube + gas block (clearly visible inside vents!)
    const innerBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0155, 0.56, 16), machinedSteelMat);
    innerBarrel.rotation.x = Math.PI / 2;
    innerBarrel.position.set(0, 0.014, -0.43);
    this.rifleCockpitGroup.add(innerBarrel);

    // Barrel fluting ribs
    for (let f = 0; f < 4; f++) {
      const ang = (f * Math.PI) / 2 + Math.PI / 4;
      const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.44, 6), darkAnodizedMat);
      flute.rotation.x = Math.PI / 2;
      flute.position.set(Math.cos(ang) * 0.014, 0.014 + Math.sin(ang) * 0.014, -0.46);
      this.rifleCockpitGroup.add(flute);
    }

    const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.30, 10), machinedSteelMat);
    gasTube.rotation.x = Math.PI / 2;
    gasTube.position.set(0, 0.031, -0.32);
    this.rifleCockpitGroup.add(gasTube);

    const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.030, 0.036), gunmetalMat);
    gasBlock.position.set(0, 0.021, -0.46);
    this.rifleCockpitGroup.add(gasBlock);

    // Top & bottom handguard spine rails + chamfered shroud nose collar
    const topRailSpine = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.010, 0.35), gunmetalMat);
    topRailSpine.position.set(0, 0.041, -0.345);
    this.rifleCockpitGroup.add(topRailSpine);

    const botRailSpine = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.014, 0.33), carbonPolymerMat);
    botRailSpine.position.set(0, -0.017, -0.335);
    this.rifleCockpitGroup.add(botRailSpine);

    // Angled handstop wedge forward of left hand grip
    const handStop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.028), knuckleArmorMat);
    handStop.position.set(0, -0.030, -0.39);
    handStop.rotation.x = -0.35;
    this.rifleCockpitGroup.add(handStop);

    // Left & right perforated M-LOK shroud side plates with open ventilation cutouts
    const shroudHoles = [];
    for (let i = 0; i < 5; i++) {
      const sz = -0.215 - i * 0.062;
      shroudHoles.push([
        [sz + 0.018, -0.003],
        [sz - 0.018, -0.003],
        [sz - 0.022, 0.022],
        [sz + 0.014, 0.022]
      ]);
    }
    const shroudSidePts = [
      [-0.515, -0.016],
      [-0.172, -0.016],
      [-0.172, 0.036],
      [-0.502, 0.036]
    ];
    for (const sideX of [-0.026, 0.026]) {
      const plateGeo = extrudeSide(shroudSidePts, 0.007, {
        bevel: 0.0018,
        bevelSegs: 1,
        uvScale: 6.2,
        holes: shroudHoles,
        x: sideX
      });
      this.rifleCockpitGroup.add(new THREE.Mesh(plateGeo, gunmetalMat));
    }

    // Chamfered shroud front muzzle collar + folding front backup iron sight
    const shroudCapGeo = extrudeFront([
      [-0.027, -0.016],
      [0.027, -0.016],
      [0.030, 0.010],
      [0.020, 0.036],
      [-0.020, 0.036],
      [-0.030, 0.010]
    ], 0.018, {
      bevel: 0.002,
      bevelSegs: 1,
      holes: [[
        [-0.017, -0.002],
        [-0.017, 0.028],
        [0.017, 0.028],
        [0.017, -0.002]
      ]],
      z: -0.512
    });
    this.rifleCockpitGroup.add(new THREE.Mesh(shroudCapGeo, machinedSteelMat));

    const frontSightBase = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.016, 0.026), machinedSteelMat);
    frontSightBase.position.set(0, 0.052, -0.495);
    this.rifleCockpitGroup.add(frontSightBase);

    // Crisp continuous CNC Picatinny top rail teeth
    for (let i = 0; i < 14; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.007, 0.016), machinedSteelMat);
      tooth.position.set(0, 0.048, 0.11 - i * 0.044);
      this.rifleCockpitGroup.add(tooth);
    }

    // Slotted 3-chamber tactical CNC muzzle brake + dark bore crown
    const brakeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0175, 0.078, 12), machinedSteelMat);
    brakeBody.rotation.x = Math.PI / 2;
    brakeBody.position.set(0, 0.014, -0.730);
    this.rifleCockpitGroup.add(brakeBody);

    for (const bz of [-0.706, -0.728, -0.750]) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.014, 0.011), darkAnodizedMat);
      slot.position.set(0, 0.014, bz);
      this.rifleCockpitGroup.add(slot);
    }
    const muzzleCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.012, 12), darkAnodizedMat);
    muzzleCrown.rotation.x = Math.PI / 2;
    muzzleCrown.position.set(0, 0.014, -0.768);
    this.rifleCockpitGroup.add(muzzleCrown);

    // 3. Sleek Chamfered CNC Reflex Red-Dot Optic with Translucent Blue-Cyan Glass & Sharp Red Dot Reticle
    const opticMountGeo = extrudeSide([
      [-0.122, 0.050],
      [-0.040, 0.050],
      [-0.048, 0.064],
      [-0.114, 0.064]
    ], 0.046, { bevel: 0.0025, bevelSegs: 2, uvScale: 7.5 });
    this.rifleCockpitGroup.add(new THREE.Mesh(opticMountGeo, gunmetalMat));

    for (const bx of [-0.104, -0.058]) {
      const clampBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.052, 8), machinedSteelMat);
      clampBolt.rotation.z = Math.PI / 2;
      clampBolt.position.set(0, 0.056, bx);
      this.rifleCockpitGroup.add(clampBolt);
    }

    const cncHoodGeo = extrudeFront([
      [-0.025, -0.016],
      [0.025, -0.016],
      [0.027, 0.012],
      [0.016, 0.025],
      [-0.016, 0.025],
      [-0.027, 0.012]
    ], 0.048, {
      bevel: 0.0025,
      bevelSegs: 2,
      uvScale: 8.0,
      holes: [[
        [-0.019, -0.010],
        [-0.020, 0.009],
        [-0.012, 0.019],
        [0.012, 0.019],
        [0.020, 0.009],
        [0.019, -0.010]
      ]],
      x: 0,
      y: 0.080,
      z: -0.082
    });
    this.rifleCockpitGroup.add(new THREE.Mesh(cncHoodGeo, machinedSteelMat));

    const windageKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10), darkAnodizedMat);
    windageKnob.rotation.z = Math.PI / 2;
    windageKnob.position.set(-0.028, 0.065, -0.082);
    this.rifleCockpitGroup.add(windageKnob);

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1dd8ff,
      emissive: 0x063b52,
      emissiveIntensity: 0.75,
      roughness: 0.06,
      metalness: 0.35,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.028), glassMat);
    lens.position.set(0, 0.083, -0.084);
    this.rifleCockpitGroup.add(lens);

    const redDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0019, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff2218, toneMapped: false })
    );
    redDot.position.set(0, 0.083, -0.081);
    this.rifleCockpitGroup.add(redDot);

    const holoRing = new THREE.Mesh(
      new THREE.RingGeometry(0.0068, 0.0079, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff3b30,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false
      })
    );
    holoRing.position.set(0, 0.083, -0.081);
    this.rifleCockpitGroup.add(holoRing);

    // 4. Flush-Integrated Side-Rail OLED "38" Glowing Cyan Ammo Display (256x128)
    this.ammoCanvas = document.createElement('canvas');
    this.ammoCanvas.width = 256;
    this.ammoCanvas.height = 128;
    this.ammoCtx = this.ammoCanvas.getContext('2d');
    this.ammoTex = new THREE.CanvasTexture(this.ammoCanvas);
    this.ammoTex.colorSpace = THREE.SRGBColorSpace;
    this.rifleAmmoDisplayed = -1;
    this.updateRifleAmmoDisplay(38);

    const screenMount = new THREE.Group();
    screenMount.position.set(-0.068, 0.032, -0.024);
    screenMount.rotation.set(-0.14, -0.34, 0.02);

    const bezelGeo = extrudeFront([
      [-0.038, -0.020],
      [0.038, -0.020],
      [0.041, -0.015],
      [0.041, 0.015],
      [0.035, 0.021],
      [-0.038, 0.021],
      [-0.041, 0.015],
      [-0.041, -0.015]
    ], 0.012, { bevel: 0.002, bevelSegs: 1, uvScale: 8.0 });
    screenMount.add(new THREE.Mesh(bezelGeo, gunmetalMat));

    // Side-rail mounting bracket linking OLED housing flush into left receiver rail (strictly behind screen)
    const railBracket = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.020, 0.018), machinedSteelMat);
    railBracket.position.set(0.034, -0.004, -0.015);
    screenMount.add(railBracket);

    const screenMat = new THREE.MeshBasicMaterial({ map: this.ammoTex, toneMapped: true });
    const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.036), screenMat);
    screenPlane.position.z = 0.0074;
    screenMount.add(screenPlane);
    this.rifleCockpitGroup.add(screenMount);

    // 5. Realistic Articulated Gloved Left Hand + Thumb + Fingers + Armored Knuckle Guard + Kevlar Forearm
    // Trigger hand palm & trigger finger on grip
    const rightPalm = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.062), gloveMat);
    rightPalm.position.set(0.006, -0.068, 0.095);
    rightPalm.rotation.x = 0.30;
    this.rifleCockpitGroup.add(rightPalm);

    const rightTriggerFinger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.032, 4, 8), gloveMat);
    rightTriggerFinger.rotation.x = Math.PI / 2 - 0.12;
    rightTriggerFinger.position.set(-0.016, -0.036, 0.056);
    this.rifleCockpitGroup.add(rightTriggerFinger);

    // Left Kevlar forearm sleeve aligned seamlessly along 3D vector from bottom-left out-of-frame to wrist
    const elbowPos = new THREE.Vector3(-0.185, -0.175, 0.04);
    const wristPos = new THREE.Vector3(-0.044, -0.036, -0.238);
    const armVec = new THREE.Vector3().subVectors(wristPos, elbowPos);
    const armLen = armVec.length();
    const armQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), armVec.clone().normalize());

    const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.046, armLen, 14), kevlarMat);
    leftForearm.position.copy(elbowPos).lerp(wristPos, 0.5);
    leftForearm.quaternion.copy(armQuat);
    this.rifleCockpitGroup.add(leftForearm);

    const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.035, 0.030, 14), knuckleArmorMat);
    wristCuff.position.copy(elbowPos).lerp(wristPos, 0.93);
    wristCuff.quaternion.copy(armQuat);
    this.rifleCockpitGroup.add(wristCuff);

    // Gloved left palm cradling forend handguard
    const leftPalm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.044, 0.088), gloveMat);
    leftPalm.position.set(-0.025, -0.024, -0.292);
    leftPalm.rotation.set(0.06, 0.10, -0.14);
    this.rifleCockpitGroup.add(leftPalm);

    const leftUnderPalm = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.022, 0.082), gloveMat);
    leftUnderPalm.position.set(-0.002, -0.038, -0.295);
    this.rifleCockpitGroup.add(leftUnderPalm);

    // Armored molded carbon knuckle guard over dorsal hand/knuckles
    const knuckleGuardGeo = extrudeSide([
      [-0.332, -0.024],
      [-0.252, -0.022],
      [-0.256, 0.006],
      [-0.326, 0.002]
    ], 0.016, { bevel: 0.003, x: -0.044, uvScale: 8.0 });
    this.rifleCockpitGroup.add(new THREE.Mesh(knuckleGuardGeo, knuckleArmorMat));

    // Articulated left thumb resting forward along the left M-LOK rail
    const thumbProx = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.030, 4, 8), gloveMat);
    thumbProx.rotation.set(1.22, 0.16, 0.35);
    thumbProx.position.set(-0.040, -0.002, -0.268);
    this.rifleCockpitGroup.add(thumbProx);

    const thumbDist = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.024, 4, 8), gloveMat);
    thumbDist.rotation.set(1.48, 0.08, 0.06);
    thumbDist.position.set(-0.038, 0.014, -0.304);
    this.rifleCockpitGroup.add(thumbDist);

    // 4 articulated gloved fingers wrapping around underside and right flank of handguard
    for (let f = 0; f < 4; f++) {
      const fz = -0.264 - f * 0.021;
      const lenScale = f === 3 ? 0.82 : f === 0 ? 0.96 : 1.0;

      const prox = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.030 * lenScale, 4, 8), gloveMat);
      prox.rotation.z = Math.PI / 2 - 0.15;
      prox.position.set(0.006, -0.041, fz);
      this.rifleCockpitGroup.add(prox);

      const distSeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.0078, 0.024 * lenScale, 4, 8), gloveMat);
      distSeg.rotation.z = -0.18;
      distSeg.position.set(0.029, -0.022, fz);
      this.rifleCockpitGroup.add(distSeg);

      const knucklePad = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.015), knuckleArmorMat);
      knucklePad.position.set(-0.038, -0.028, fz);
      this.rifleCockpitGroup.add(knucklePad);
    }

    // 6. Photographic Feathered createMuzzleFlameTexture() Crossed Star Planes + Glowing Spark Core + PointLight(0xff9422, 0, 16)
    const muzzleFlameTex = createMuzzleFlameTexture();
    const rFlashMat = new THREE.MeshBasicMaterial({
      map: muzzleFlameTex,
      color: 0xffb366,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: true
    });

    this.rifleFlashGroup = new THREE.Group();
    this.rifleFlashGroup.position.set(0, 0.014, -0.778);

    const frontStar = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), rFlashMat);
    const sideFlame1 = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.16), rFlashMat);
    sideFlame1.rotation.y = Math.PI / 2;
    sideFlame1.position.z = -0.08;
    const sideFlame2 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.34), rFlashMat);
    sideFlame2.rotation.x = -Math.PI / 2;
    sideFlame2.position.z = -0.08;
    this.rifleFlashGroup.add(frontStar, sideFlame1, sideFlame2);

    const sparkCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.020, 10, 10),
      new THREE.MeshBasicMaterial({
        color: 0xfff4d0,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    this.rifleFlashGroup.add(sparkCore);

    const sparkAura = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 10, 10),
      new THREE.MeshBasicMaterial({
        color: 0xff9422,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: true
      })
    );
    this.rifleFlashGroup.add(sparkAura);

    this.rifleFlashGroup.visible = false;
    this.rifleCockpitGroup.add(this.rifleFlashGroup);

    this.rifleLight = new THREE.PointLight(0xff9422, 0, 16);
    this.rifleLight.position.set(0, 0.08, -1.08);
    this.rifleCockpitGroup.add(this.rifleLight);

    this.rifleCockpitGroup.visible = false;
    this.camera.add(this.rifleCockpitGroup);
    this.rendererObj.registerNoReflect?.(this.rifleCockpitGroup);
  }

  updateRifleAmmoDisplay(ammoVal) {
    const num = Math.max(0, Math.min(99, Math.round(ammoVal)));
    if (num === this.rifleAmmoDisplayed || !this.ammoCtx) return;
    this.rifleAmmoDisplayed = num;
    const ctx = this.ammoCtx;

    // Sharp high-contrast deep OLED background
    ctx.fillStyle = '#02080e';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle micro-scanlines
    ctx.fillStyle = 'rgba(0, 229, 255, 0.06)';
    for (let y = 8; y < 120; y += 8) ctx.fillRect(8, y, 240, 1.5);

    // Crisp outer telemetry frame + corner brackets
    ctx.strokeStyle = num <= 8 ? '#ff4d42' : '#00d8f0';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);

    ctx.fillStyle = '#6cf0ff';
    ctx.fillRect(4, 4, 16, 4);
    ctx.fillRect(4, 4, 4, 16);
    ctx.fillRect(236, 4, 16, 4);
    ctx.fillRect(248, 4, 4, 16);
    ctx.fillRect(4, 120, 16, 4);
    ctx.fillRect(4, 108, 4, 16);
    ctx.fillRect(236, 120, 16, 4);
    ctx.fillRect(248, 108, 4, 16);

    // Header + Mini Battery Indicator
    ctx.fillStyle = '#38d8f0';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('M41A1 // MAG', 16, 26);

    // Battery icon at top-right
    ctx.strokeStyle = '#38d8f0';
    ctx.lineWidth = 2;
    ctx.strokeRect(194, 13, 38, 14);
    ctx.fillStyle = '#38d8f0';
    ctx.fillRect(232, 16, 4, 8);
    ctx.fillStyle = '#5ee822';
    ctx.fillRect(197, 16, 30, 8);

    // Crisp large glowing cyan ammo readout (saturated cyan avoids Bloom washout)
    ctx.shadowColor = num <= 8 ? '#ff3b30' : '#00c8e8';
    ctx.shadowBlur = 7;
    ctx.fillStyle = num <= 8 ? '#ff5248' : '#00ecff';
    ctx.font = '900 72px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(String(num).padStart(2, '0'), 238, 96);
    ctx.textAlign = 'left';
    ctx.shadowBlur = 0;

    // Segmented battery/mag bar along bottom
    const totalSegs = 10;
    const filledSegs = Math.max(0, Math.min(totalSegs, Math.ceil((num / 40) * totalSegs)));
    for (let i = 0; i < totalSegs; i++) {
      const sx = 16 + i * 22;
      ctx.fillStyle = i < filledSegs
        ? (num <= 8 ? '#ff4b42' : '#00d8f0')
        : 'rgba(0, 216, 240, 0.16)';
      ctx.fillRect(sx, 106, 18, 10);
    }

    if (this.ammoTex) this.ammoTex.needsUpdate = true;
  }

  focusOn(x, z) {
    this.rtsTarget.x = THREE.MathUtils.clamp(x, -HALF_WORLD + 10, HALF_WORLD - 10);
    this.rtsTarget.z = THREE.MathUtils.clamp(z, -HALF_WORLD + 10, HALF_WORLD - 10);
  }

  setPendingBuild(buildingType) {
    this.pendingBuildType = buildingType;
    this.pendingSpecialType = null;
    if (!buildingType) {
      this.sim.entities.updatePlacementGhost(false, 0, 0, 1, false);
    }
  }

  setPendingSpecial(specialType) {
    this.pendingSpecialType = specialType;
    this.pendingBuildType = null;
    this.sim.entities.updatePlacementGhost(false, 0, 0, 1, false);
  }

  enterFps(unit) {
    if (!unit || !unit.alive || !unit.combatPlayable) return false;
    this.pendingBuildType = null;
    this.pendingSpecialType = null;
    this.sim.entities.updatePlacementGhost(false, 0, 0, 1, false);

    this.sim.fpsUnitId = unit.id;
    this.fpsAimPitch = 0.02;
    this.transStartPos.copy(this.camera.position);
    this.transStartTarget.copy(this.rtsTarget);
    this.transitionProgress = 0;
    this.mode = 'transition_to_fps';
    if (unit.type === 'infantry_squad') {
      this.updateRifleAmmoDisplay(unit.ammo ?? unit.magSize ?? 38);
    }

    audioEngine.playUi('enter_fps');
    nativeBridge.vibrate('enter_fps');
    this.ui.onCameraModeChanged('fps', unit);
    return true;
  }

  exitFps() {
    if (this.mode === 'rts' && !this.sim.fpsUnitId) return;
    const unit = this.sim.units.find((u) => u.id === this.sim.fpsUnitId);
    if (unit) {
      this.rtsTarget.set(unit.x, this.world.getHeightAt(unit.x, unit.z), unit.z);
    }
    this.sim.fpsUnitId = null;
    this.cockpitBobBlend = 0;
    this.cockpitGroup.visible = false;
    this.cockpitGroup.position.set(0, 0, 0);
    this.cockpitGroup.rotation.set(0, 0, 0);
    this.muzzleFlashGroup.visible = false;
    if (this.rifleCockpitGroup) {
      this.rifleCockpitGroup.visible = false;
      this.rifleFlashGroup.visible = false;
      if (this.rifleLight) this.rifleLight.intensity = 0;
    }
    this.rendererObj.setRainLens?.(0.0);
    const overlay = document.getElementById('fps-overlay');
    if (overlay) overlay.classList.remove('diving');
    const diveVisor = document.getElementById('fps-dive-visor');
    if (diveVisor) diveVisor.style.opacity = '0';
    this.transStartPos.copy(this.camera.position);
    this.transitionProgress = 0;
    this.mode = 'transition_to_rts';

    audioEngine.playUi('click');
    this.ui.onCameraModeChanged('rts', null);
  }

  triggerFpsFire() {
    if (this.mode !== 'fps' && this.mode !== 'transition_to_fps') return false;
    const unit = this.sim.units.find((u) => u.id === this.sim.fpsUnitId && u.alive);
    if (!unit) return false;
    const fired = this.sim.fireFpsUnit(unit, this.fpsAimPitch);
    if (fired) {
      const isInfantry = unit.type === 'infantry_squad';
      if (isInfantry) {
        this.updateRifleAmmoDisplay(unit.ammo ?? 38);
        this.fpsRecoilKick = 0.14;
        this.fpsMuzzleFlashTimer = 0.11;
        if (this.rifleFlashGroup) {
          this.rifleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
          this.rifleFlashGroup.visible = true;
        }
        if (this.rifleLight) this.rifleLight.intensity = 5.5;
        this.rendererObj.addShake(0.14);
        this.rendererObj.triggerImpactPulse?.(0.55);
      } else {
        this.fpsRecoilKick = 0.28;
        this.fpsMuzzleFlashTimer = 0.14;
        this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
        this.muzzleFlashGroup.visible = true;
        this.rendererObj.addShake(0.32);
        this.rendererObj.triggerImpactPulse?.(0.9);
      }
      this.ui._updateWeaponCard?.(unit);
      this.ui.onFpsRecoil();
    }
    return fired;
  }

  _screenToGround(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      hit.y = this.world.getHeightAt(hit.x, hit.z);
      return hit;
    }
    return null;
  }

  _bindInputs() {
    const c = this.canvas;

    c.addEventListener('pointerdown', (e) => {
      audioEngine.unlock();
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.dragMoved = false;
        this.lastTapPos = { x: e.clientX, y: e.clientY };
      } else if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        this.prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    c.addEventListener('pointermove', (e) => {
      if (this.pendingBuildType && this.mode === 'rts') {
        const pt = this._screenToGround(e.clientX, e.clientY);
        if (pt) {
          const valid = this.sim.canPlacePlayerBuilding(this.pendingBuildType, pt.x, pt.z);
          this.sim.entities.updatePlacementGhost(true, pt.x, pt.z, 3.8, valid);
        }
      }

      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.mode === 'fps') {
        const u = this.sim.units.find((x) => x.id === this.sim.fpsUnitId && x.alive);
        if (u) {
          u.turretYaw -= dx * 0.0055;
          this.fpsAimPitch = THREE.MathUtils.clamp(this.fpsAimPitch - dy * 0.004, -0.32, 0.45);
        }
        return;
      }

      if (this.mode !== 'rts') return;

      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.prevPinchDist > 0) {
          this.rtsDistance = THREE.MathUtils.clamp(this.rtsDistance - (dist - this.prevPinchDist) * 0.14, 24, 115);
        }
        this.prevPinchDist = dist;
        this.dragMoved = true;
      } else if (this.pointers.size === 1) {
        if (Math.hypot(e.clientX - this.lastTapPos.x, e.clientY - this.lastTapPos.y) > 7) {
          this.dragMoved = true;
          const panScale = this.rtsDistance * 0.0022;
          this.focusOn(this.rtsTarget.x - dx * panScale, this.rtsTarget.z - dy * panScale);
        }
      }
    });

    const onUp = (e) => {
      const wasTracked = this.pointers.has(e.pointerId);
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.prevPinchDist = 0;
      if (!wasTracked) return;

      if (e.button === 2) {
        this.setPendingBuild(null);
        this.setPendingSpecial(null);
        return;
      }

      if (!this.dragMoved && this.mode === 'rts') {
        const pt = this._screenToGround(e.clientX, e.clientY);
        if (pt) this._handleRtsTap(pt.x, pt.z, e.shiftKey);
      }
    };
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointercancel', onUp);
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    c.addEventListener('wheel', (e) => {
      if (this.mode !== 'rts') return;
      e.preventDefault();
      this.rtsDistance = THREE.MathUtils.clamp(this.rtsDistance + e.deltaY * 0.04, 22, 118);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      this.keys.add(e.code);
      if ((e.code === 'KeyE' || e.code === 'KeyF') && !e.repeat) {
        if (this.mode === 'fps') this.exitFps();
        else if (this.mode === 'rts') {
          const sel = this.sim.getPrimarySelectedCombatUnit();
          if (sel) this.enterFps(sel);
        }
      }
      if (e.code === 'Space' && this.mode === 'fps') {
        e.preventDefault();
        this.triggerFpsFire();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  _handleRtsTap(wx, wz, additive) {
    if (this.pendingSpecialType) {
      const used = this.ui.onSpecialTargetPicked(this.pendingSpecialType, wx, wz);
      if (used) this.setPendingSpecial(null);
      return;
    }

    if (this.pendingBuildType) {
      const ok = this.sim.placePlayerBuilding(this.pendingBuildType, wx, wz);
      if (ok) {
        this.setPendingBuild(null);
      }
      return;
    }

    // 1. Tap friendly unit to select (unless double-tapping ground)
    const tappedFriendly = this.sim.findUnitNear(wx, wz, 4.2, this.sim.playerFaction);
    if (tappedFriendly) {
      this.sim.selectUnit(tappedFriendly.id, additive);
      audioEngine.playUi('click');
      this.ui.onSelectionChanged();
      return;
    }

    // 2. Tap enemy unit or building -> Attack order for selected units
    const tappedEnemy = this.sim.findNearestEnemy(wx, wz, this.sim.teams[this.sim.playerFaction]?.teamGroup ?? 0, 5.2);
    const selected = this.sim.units.filter((u) => u.alive && u.selected && u.faction === this.sim.playerFaction);
    if (tappedEnemy && selected.length > 0) {
      for (const u of selected) {
        u.orderType = 'attack_target';
        u.targetUnitId = tappedEnemy.id;
        u.targetPos = { x: tappedEnemy.x, z: tappedEnemy.z };
      }
      audioEngine.playUi('click');
      this.sim.spawnOrderPulse(tappedEnemy.x, tappedEnemy.z, 0xff3b30);
      return;
    }

    // 3. Tap open ground -> Move formation
    if (selected.length > 0) {
      const cols = Math.ceil(Math.sqrt(selected.length));
      selected.forEach((u, i) => {
        const ox = ((i % cols) - (cols - 1) * 0.5) * 4.5;
        const oz = (Math.floor(i / cols) - (cols - 1) * 0.5) * 4.5;
        u.orderType = 'attack_move';
        u.targetUnitId = null;
        u.targetPos = { x: wx + ox, z: wz + oz };
      });
      audioEngine.playUi('click');
      this.sim.spawnOrderPulse(wx, wz, 0x76ff03);
    }
  }

  _getDesiredFpsCamera(unit) {
    const groundY = this.world.getHeightAt(unit.x, unit.z);
    const isInf = unit.type === 'infantry_squad';
    const y = unit.isAir
      ? groundY + unit.altitude + 0.65
      : (isInf ? groundY + 1.72 : groundY + 2.34);
    // Offset slightly forward along aim so surrounding hulls never clip the lens
    const fwdOff = isInf ? 0.28 : 0.72;
    const pos = new THREE.Vector3(
      unit.x + Math.sin(unit.turretYaw) * fwdOff,
      y,
      unit.z + Math.cos(unit.turretYaw) * fwdOff
    );
    const lookDist = 30;
    const target = new THREE.Vector3(
      pos.x + Math.sin(unit.turretYaw) * Math.cos(this.fpsAimPitch) * lookDist,
      pos.y + Math.sin(this.fpsAimPitch) * lookDist,
      pos.z + Math.cos(unit.turretYaw) * Math.cos(this.fpsAimPitch) * lookDist
    );
    return { pos, target };
  }

  _getDesiredRtsCamera() {
    const ty = this.world.getHeightAt(this.rtsTarget.x, this.rtsTarget.z);
    const target = new THREE.Vector3(this.rtsTarget.x, ty, this.rtsTarget.z);
    const yOff = Math.sin(this.rtsPitch) * this.rtsDistance;
    const zOff = Math.cos(this.rtsPitch) * this.rtsDistance;
    const pos = new THREE.Vector3(target.x, target.y + yOff, target.z + zOff);
    return { pos, target };
  }

  update(dt, elapsed = null) {
    this.elapsed = typeof elapsed === 'number' ? elapsed : this.elapsed + dt;

    // Keyboard RTS pan
    if (this.mode === 'rts') {
      let mx = 0;
      let mz = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      if (mx !== 0 || mz !== 0) {
        this.focusOn(this.rtsTarget.x + mx * dt * 48, this.rtsTarget.z + mz * dt * 48);
      }
    }

    // FPS driving & aiming
    let activeFpsUnit = null;
    if (this.mode === 'fps' || this.mode === 'transition_to_fps') {
      const unit = this.sim.units.find((u) => u.id === this.sim.fpsUnitId && u.alive);
      if (!unit) {
        this.exitFps();
      } else {
        activeFpsUnit = unit;
        let fwd = -this.moveStick.y;
        let turn = this.moveStick.x;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) turn -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) turn += 1;
        fwd = THREE.MathUtils.clamp(fwd, -1, 1);
        turn = THREE.MathUtils.clamp(turn, -1, 1);

        // Aim stick
        if (Math.abs(this.aimStick.x) > 0.05 || Math.abs(this.aimStick.y) > 0.05) {
          unit.turretYaw -= this.aimStick.x * dt * 2.2;
          this.fpsAimPitch = THREE.MathUtils.clamp(this.fpsAimPitch - this.aimStick.y * dt * 1.4, -0.32, 0.45);
        }

        unit.yaw -= turn * dt * 2.3;
        if (unit.isAir) unit.turretYaw = unit.yaw;
        const driveSpeed = unit.speed * (this.sim.getUnitSpeedMult(unit.faction)) * fwd;
        unit.speedNow = Math.abs(driveSpeed);
        unit.x = THREE.MathUtils.clamp(unit.x + Math.sin(unit.yaw) * driveSpeed * dt, -HALF_WORLD + 6, HALF_WORLD - 6);
        unit.z = THREE.MathUtils.clamp(unit.z + Math.cos(unit.yaw) * driveSpeed * dt, -HALF_WORLD + 6, HALF_WORLD - 6);
        unit.orderType = 'manual_fps';
      }
    }

    // Recoil kickback, tank/rifle suspension bob/roll & 3D muzzle flash decay
    if (this.fpsRecoilKick > 0.001) {
      this.fpsRecoilKick *= Math.max(0, 1 - dt * 14);
    }
    if (this.fpsMuzzleFlashTimer > 0) {
      this.fpsMuzzleFlashTimer = Math.max(0, this.fpsMuzzleFlashTimer - dt);
      const isInfFlash = activeFpsUnit?.type === 'infantry_squad';
      const frac = this.fpsMuzzleFlashTimer / (isInfFlash ? 0.11 : 0.14);
      const sc = 0.7 + frac * 0.75;
      this.muzzleFlashGroup.scale.setScalar(sc);
      if (this.rifleFlashGroup) {
        this.rifleFlashGroup.scale.setScalar(0.65 + frac * 0.65);
      }
      if (this.rifleLight) {
        this.rifleLight.intensity = isInfFlash ? frac * 14.0 : 0;
      }
      if (this.fpsMuzzleFlashTimer <= 0) {
        this.muzzleFlashGroup.visible = false;
        if (this.rifleFlashGroup) this.rifleFlashGroup.visible = false;
        if (this.rifleLight) this.rifleLight.intensity = 0;
      }
    } else if (this.rifleLight && this.rifleLight.intensity > 0) {
      this.rifleLight.intensity = 0;
    }

    const movingInFps = Boolean(activeFpsUnit && activeFpsUnit.speedNow > 0.5);
    const targetBob = movingInFps
      ? THREE.MathUtils.clamp(activeFpsUnit.speedNow / Math.max(1, activeFpsUnit.speed || 10), 0.35, 1.0)
      : 0;
    this.cockpitBobBlend += (targetBob - this.cockpitBobBlend) * Math.min(1, dt * 8);

    const bobY = Math.sin(this.elapsed * 9) * 0.025 * this.cockpitBobBlend;
    const swayX = Math.cos(this.elapsed * 4.5) * 0.012 * this.cockpitBobBlend;
    const rollZ = Math.sin(this.elapsed * 4.5) * 0.018 * this.cockpitBobBlend;
    const recoilPitch = this.fpsRecoilKick * 0.08;
    this.cockpitGroup.position.set(swayX, bobY, this.fpsRecoilKick);
    this.cockpitGroup.rotation.set(recoilPitch, 0, rollZ);

    if (this.rifleCockpitGroup && this.rifleBasePos) {
      this.rifleCockpitGroup.position.set(
        this.rifleBasePos.x + swayX * 0.7,
        this.rifleBasePos.y + bobY * 0.65,
        this.rifleBasePos.z + this.fpsRecoilKick * 0.42
      );
      this.rifleCockpitGroup.rotation.set(
        0.03 + this.fpsRecoilKick * 0.32,
        0.23,
        0.02 + rollZ * 0.5
      );
    }

    const overlayEl = document.getElementById('fps-overlay');
    const diveVisorEl = document.getElementById('fps-dive-visor');
    const divePctEl = document.getElementById('dive-pct');

    // Camera positioning / smooth transition + focused dynamic shadow box
    if (this.mode === 'rts') {
      this.cockpitGroup.visible = false;
      if (this.rifleCockpitGroup) this.rifleCockpitGroup.visible = false;
      if (overlayEl) overlayEl.classList.remove('diving');
      if (diveVisorEl) diveVisorEl.style.opacity = '0';
      const { pos, target } = this._getDesiredRtsCamera();
      this.camera.position.lerp(pos, Math.min(1, dt * 12));
      this.camera.lookAt(target);
      this.rendererObj.focusShadowOn?.(target.x, target.z);
      audioEngine.setListener(target.x, 15, target.z);
    } else if (this.mode === 'fps') {
      const unit = this.sim.units.find((u) => u.id === this.sim.fpsUnitId && u.alive);
      if (unit) {
        const isInf = unit.type === 'infantry_squad';
        const { pos, target } = this._getDesiredFpsCamera(unit);
        this.camera.position.copy(pos);
        this.camera.lookAt(target);
        this.cockpitGroup.visible = !isInf;
        if (this.rifleCockpitGroup) this.rifleCockpitGroup.visible = isInf;
        if (isInf) this.updateRifleAmmoDisplay(unit.ammo ?? 38);
        if (overlayEl) overlayEl.classList.remove('diving');
        if (diveVisorEl) diveVisorEl.style.opacity = '0';
        this.rendererObj.focusShadowOn?.(unit.x + Math.sin(unit.turretYaw) * 18, unit.z + Math.cos(unit.turretYaw) * 18);
        audioEngine.setListener(pos.x, pos.y, pos.z);
      }
    } else if (this.mode === 'transition_to_fps') {
      const unit = this.sim.units.find((u) => u.id === this.sim.fpsUnitId && u.alive);
      if (!unit) {
        this.exitFps();
        return;
      }
      this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
      const ease = 1 - Math.pow(1 - this.transitionProgress, 3);
      const { pos, target } = this._getDesiredFpsCamera(unit);
      this.camera.position.lerpVectors(this.transStartPos, pos, ease);
      const curTarget = new THREE.Vector3().lerpVectors(this.transStartTarget, target, ease);
      this.camera.lookAt(curTarget);
      const isInf = unit.type === 'infantry_squad';
      const showNearEnd = this.transitionProgress >= 0.85;
      this.cockpitGroup.visible = showNearEnd && !isInf;
      if (this.rifleCockpitGroup) this.rifleCockpitGroup.visible = showNearEnd && isInf;
      if (overlayEl) overlayEl.classList.toggle('diving', this.transitionProgress < 0.96);
      if (diveVisorEl) {
        const bell = Math.sin(Math.min(1, this.transitionProgress / 0.88) * Math.PI);
        diveVisorEl.style.opacity = bell.toFixed(3);
      }
      if (divePctEl) {
        divePctEl.textContent = `${Math.min(100, Math.round(this.transitionProgress * 115))}%`;
      }
      if (this.transitionProgress >= 1) {
        this.mode = 'fps';
        if (overlayEl) overlayEl.classList.remove('diving');
        if (diveVisorEl) diveVisorEl.style.opacity = '0';
        this.cockpitGroup.visible = !isInf;
        if (this.rifleCockpitGroup) this.rifleCockpitGroup.visible = isInf;
      }
    } else if (this.mode === 'transition_to_rts') {
      this.cockpitGroup.visible = false;
      if (this.rifleCockpitGroup) this.rifleCockpitGroup.visible = false;
      if (overlayEl) overlayEl.classList.remove('diving');
      if (diveVisorEl) diveVisorEl.style.opacity = '0';
      this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
      const ease = 1 - Math.pow(1 - this.transitionProgress, 3);
      const { pos, target } = this._getDesiredRtsCamera();
      this.camera.position.lerpVectors(this.transStartPos, pos, ease);
      this.camera.lookAt(target);
      if (this.transitionProgress >= 1) {
        this.mode = 'rts';
      }
    }

    this.rendererObj.setRainLens?.(this.mode === 'fps' && this.rendererObj.weather === 'rain' ? 0.65 : 0.0);
  }
}
