// Vasfront 2.0 — Smooth RTS <-> FPS Camera Transitions, PBR Tank Cockpit, Suspension Motion & Touch/Desktop Controls
import * as THREE from 'three';
import { HALF_WORLD } from './config.js';
import { audioEngine } from './audio.js';
import { nativeBridge } from './nativeBridge.js';
import { createMuzzleFlashTexture, createArmorPBRTextures } from './textures.js';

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
    if (!this.rendererObj.scene.children.includes(this.camera)) {
      this.rendererObj.scene.add(this.camera);
    }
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
      this.fpsRecoilKick = 0.28;
      this.fpsMuzzleFlashTimer = 0.14;
      this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
      this.muzzleFlashGroup.visible = true;
      this.rendererObj.addShake(0.32);
      this.rendererObj.triggerImpactPulse?.(0.9);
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
    const y = (unit.isAir ? groundY + unit.altitude : groundY + 0.56) + (unit.isAir ? 0.65 : 1.78);
    // Offset slightly forward along turret aim so surrounding hulls never clip the lens
    const pos = new THREE.Vector3(
      unit.x + Math.sin(unit.turretYaw) * 0.72,
      y,
      unit.z + Math.cos(unit.turretYaw) * 0.72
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

    // Recoil kickback, tank suspension bob/roll & 3D muzzle flash decay
    if (this.fpsRecoilKick > 0.001) {
      this.fpsRecoilKick *= Math.max(0, 1 - dt * 14);
    }
    if (this.fpsMuzzleFlashTimer > 0) {
      this.fpsMuzzleFlashTimer = Math.max(0, this.fpsMuzzleFlashTimer - dt);
      const sc = 0.7 + (this.fpsMuzzleFlashTimer / 0.14) * 0.75;
      this.muzzleFlashGroup.scale.setScalar(sc);
      if (this.fpsMuzzleFlashTimer <= 0) this.muzzleFlashGroup.visible = false;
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

    // Camera positioning / smooth transition + focused dynamic shadow box
    if (this.mode === 'rts') {
      const { pos, target } = this._getDesiredRtsCamera();
      this.camera.position.lerp(pos, Math.min(1, dt * 12));
      this.camera.lookAt(target);
      this.rendererObj.focusShadowOn?.(target.x, target.z);
      audioEngine.setListener(target.x, 15, target.z);
    } else if (this.mode === 'fps') {
      const unit = this.sim.units.find((u) => u.id === this.sim.fpsUnitId && u.alive);
      if (unit) {
        const { pos, target } = this._getDesiredFpsCamera(unit);
        this.camera.position.copy(pos);
        this.camera.lookAt(target);
        this.cockpitGroup.visible = true;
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
      if (this.transitionProgress >= 1) {
        this.mode = 'fps';
        this.cockpitGroup.visible = true;
      }
    } else if (this.mode === 'transition_to_rts') {
      this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
      const ease = 1 - Math.pow(1 - this.transitionProgress, 3);
      const { pos, target } = this._getDesiredRtsCamera();
      this.camera.position.lerpVectors(this.transStartPos, pos, ease);
      this.camera.lookAt(target);
      if (this.transitionProgress >= 1) {
        this.mode = 'rts';
      }
    }
  }
}
