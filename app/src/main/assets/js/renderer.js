// Vasfront 2.0 — WebGL2 PBR Renderer, War-Storm HDRI PMREM, Filmic Post-Processing & Slanted Rain Streaks
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY_PRESETS, TIME_PRESETS, WEATHER_PRESETS } from './config.js';
import { createSkyDomeMaterial, createCinematicGradeShader } from './textures.js';

export class VasfrontRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = localStorage.getItem('vasfront_quality') || 'medium';
    if (!QUALITY_PRESETS[this.quality]) this.quality = 'medium';
    this.timeOfDay = 'dusk';
    this.weather = 'clear';
    this.shakeAmount = 0;
    this.impactPulse = 0;
    this.sunDir = new THREE.Vector3(0.4, 0.45, -0.7).normalize();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality !== 'low',
      powerPreference: 'high-performance',
      stencil: false
    });
    this.isWebGL2 = this.renderer.capabilities.isWebGL2;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x5c3829, 0.0022);

    // Near=0.15 avoids near-plane cockpit clipping; Far=560 includes 360-deg horizon mountain ring
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.15, 560);
    this.camera.position.set(-45, 52, 18);

    // Procedural War-Storm HDRI PMREM reflection map (storm-blue sky, amber battle horizon, cyan lightning, dark mud)
    this.envRT = this._buildWarStormEnvRT();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.82;

    // Storm-Cloud GLSL Sky Dome
    this.skyMat = createSkyDomeMaterial();
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), this.skyMat);
    this.scene.add(this.skyDome);

    // Cinematic 3-point atmospheric lighting: Hemisphere + Focused Shadow Sun + Cool Storm Rim light
    this.hemiLight = new THREE.HemisphereLight(0xa4c2dd, 0x26211c, 0.56);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb46e, 2.35);
    this.sunLight.position.set(70, 95, 50);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 72;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool steel rim light from opposite horizon to carve dark armored silhouettes
    this.rimLight = new THREE.DirectionalLight(0x5da4df, 0.72);
    this.rimLight.position.set(-80, 42, -65);
    this.scene.add(this.rimLight);

    // Post-processing composer: Render -> Calibrated Selective Bloom -> Filmic Grade -> OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.44, // UE5 selective glow — high threshold keeps bright roofs/beams from washing out white
      0.38,
      0.90
    );
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(createCinematicGradeShader());
    this.baseChromatic = this.gradePass.uniforms?.uChromatic?.value ?? 0.0008;
    this.composer.addPass(this.gradePass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Realistic slanted rain streaks using LineSegments (replaces square snow-like Points!)
    this.maxRain = 850;
    const rainVerts = new Float32Array(this.maxRain * 6);
    for (let i = 0; i < this.maxRain; i++) {
      const rx = (Math.random() - 0.5) * 140;
      const ry = Math.random() * 68;
      const rz = (Math.random() - 0.5) * 140;
      const idx = i * 6;
      rainVerts[idx] = rx;
      rainVerts[idx + 1] = ry;
      rainVerts[idx + 2] = rz;
      rainVerts[idx + 3] = rx - 0.45;
      rainVerts[idx + 4] = ry - 2.35;
      rainVerts[idx + 5] = rz - 0.15;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainVerts, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xaad8ff,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    this.setQuality(this.quality);
    this.setEnvironment(this.timeOfDay, this.weather);
    this.resize(window.innerWidth, window.innerHeight);
  }

  _buildWarStormEnvRT() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x060b12);

    // 1. Vertex-colored HDR War-Storm Sky/Horizon/Mud Dome (kept well inside PMREM far=100)
    const domeGeo = new THREE.SphereGeometry(36, 36, 20);
    const pos = domeGeo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const tmpDir = new THREE.Vector3();
    const fireDir = new THREE.Vector3(0.55, 0.08, -0.83).normalize();

    for (let i = 0; i < pos.count; i++) {
      tmpDir.fromBufferAttribute(pos, i).normalize();
      const y = tmpDir.y;
      const fireAlign = Math.max(0, tmpDir.dot(fireDir));
      let r, g, b;

      if (y >= 0) {
        // Upper dark storm-blue dome fading down into brooding gunmetal clouds & glowing amber horizon
        const skyT = Math.pow(y, 0.55);
        r = THREE.MathUtils.lerp(0.75 + fireAlign * 0.85, 0.055, skyT);
        g = THREE.MathUtils.lerp(0.32 + fireAlign * 0.36, 0.105, skyT);
        b = THREE.MathUtils.lerp(0.14 + (1 - fireAlign) * 0.14, 0.21, skyT);
      } else {
        // Dark muddy wet ground with subtle battle-fire horizon bounce near y=0
        const gndT = Math.min(1, -y * 3.2);
        r = THREE.MathUtils.lerp(0.24 + fireAlign * 0.18, 0.042, gndT);
        g = THREE.MathUtils.lerp(0.13 + fireAlign * 0.08, 0.036, gndT);
        b = THREE.MathUtils.lerp(0.08, 0.030, gndT);
      }

      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    domeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const domeMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      toneMapped: false
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // 2. Glowing amber-orange battle horizon strip (rich warm metallic edge highlights on barrels & hulls)
    const primaryStrip = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 30, 4.2, 36, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(2.6, 1.05, 0.26),
        side: THREE.BackSide,
        toneMapped: false
      })
    );
    primaryStrip.position.y = 1.6;
    envScene.add(primaryStrip);

    const counterStrip = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 30, 2.2, 24, 1, true, Math.PI * 0.72, Math.PI * 0.56),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(1.35, 0.52, 0.16),
        side: THREE.BackSide,
        toneMapped: false
      })
    );
    counterStrip.position.y = 1.1;
    envScene.add(counterStrip);

    // 3. Intense solar/battle-fire key reflector panel (sharp golden-amber specular glints on armor)
    const amberPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 7),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(5.2, 2.35, 0.78),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    amberPanel.position.set(15, 7.5, -18);
    amberPanel.lookAt(0, 0, 0);
    envScene.add(amberPanel);

    // 4. Cool cyan lightning reflector panel + storm skylight (crisp steel-blue & cyan rim reflections)
    const lightningPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 9),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(0.55, 2.35, 3.85),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    lightningPanel.position.set(-18, 15, 14);
    lightningPanel.lookAt(0, 0, 0);
    envScene.add(lightningPanel);

    const stormSkylight = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 14),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(0.32, 0.78, 1.32),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    stormSkylight.position.set(-4, 26, -3);
    stormSkylight.lookAt(0, 0, 0);
    envScene.add(stormSkylight);

    // 5. Dark muddy ground plane so lower tank bellies & barrels stay grounded and contrasty
    const mudGround = new THREE.Mesh(
      new THREE.CircleGeometry(32, 28),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(0.038, 0.032, 0.026),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    mudGround.rotation.x = -Math.PI / 2;
    mudGround.position.y = -11;
    envScene.add(mudGround);

    const envRT = pmrem.fromScene(envScene, 0.035);

    envScene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    pmrem.dispose();

    return envRT;
  }

  setQuality(qualityKey) {
    const q = QUALITY_PRESETS[qualityKey] || QUALITY_PRESETS.medium;
    this.quality = qualityKey in QUALITY_PRESETS ? qualityKey : 'medium';
    localStorage.setItem('vasfront_quality', this.quality);

    const dpr = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = q.shadows;
    this.sunLight.castShadow = q.shadows;
    if (this.sunLight.shadow.mapSize.width !== q.shadowSize) {
      this.sunLight.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.bloomPass.enabled = q.bloom;
    this.gradePass.enabled = q.bloom;
    this.rainLines.geometry.setDrawRange(0, q.rainCount * 2);
    this.resize(window.innerWidth, window.innerHeight);
  }

  setEnvironment(timeOfDay, weather) {
    if (timeOfDay && TIME_PRESETS[timeOfDay]) this.timeOfDay = timeOfDay;
    if (weather && WEATHER_PRESETS[weather]) this.weather = weather;

    const tp = TIME_PRESETS[this.timeOfDay];
    const wp = WEATHER_PRESETS[this.weather];

    const elevRad = THREE.MathUtils.degToRad(tp.sunElevation);
    const azimRad = THREE.MathUtils.degToRad(this.timeOfDay === 'dusk' ? 38 : 35);
    this.sunDir.set(
      Math.cos(elevRad) * Math.sin(azimRad),
      Math.sin(elevRad),
      -Math.cos(elevRad) * Math.cos(azimRad)
    ).normalize();

    this.sunLight.position.copy(this.sunDir).multiplyScalar(115);
    this.sunLight.intensity = tp.sunIntensity * (this.weather === 'rain' ? 0.78 : 1.0);
    this.sunLight.color.setHex(tp.sunColor);

    this.rimLight.intensity = this.timeOfDay === 'night' ? 0.85 : this.timeOfDay === 'dusk' ? 0.68 : 0.56;
    this.rimLight.color.setHex(this.timeOfDay === 'night' ? 0x3098dc : 0x6ea6d6);

    this.hemiLight.intensity = tp.ambientIntensity;
    this.hemiLight.color.setHex(this.timeOfDay === 'night' ? 0x1a324f : this.timeOfDay === 'dusk' ? 0x7c94b2 : 0xb8d0e8);
    this.hemiLight.groundColor.setHex(this.timeOfDay === 'dusk' ? 0x2e221b : 0x1e201c);

    this.skyMat.uniforms.uTopColor.value.setHex(tp.skyTop);
    this.skyMat.uniforms.uHorizonColor.value.setHex(tp.skyHorizon);
    this.skyMat.uniforms.uSunColor.value.setHex(tp.sunColor);
    this.skyMat.uniforms.uSunDir.value.copy(this.sunDir);
    this.skyMat.uniforms.uNightFactor.value =
      this.timeOfDay === 'night' ? 1.0 : this.timeOfDay === 'dusk' ? 0.25 : 0.0;
    this.skyMat.uniforms.uStormFactor.value = Math.min(1.0, tp.stormFactor + (wp.stormBoost || 0));

    this.scene.environmentIntensity = this.timeOfDay === 'night' ? 0.48 : this.timeOfDay === 'dusk' ? 0.82 : 0.92;
    this.renderer.toneMappingExposure = this.timeOfDay === 'night' ? 1.04 : this.timeOfDay === 'dusk' ? 1.10 : 1.06;

    if (this.gradePass?.uniforms?.uWarmth) {
      this.gradePass.uniforms.uWarmth.value =
        this.timeOfDay === 'dusk' ? 0.06 : this.timeOfDay === 'day' ? 0.02 : -0.05;
    }

    this.scene.fog.color.setHex(tp.skyHorizon);
    this.scene.fog.density = tp.fogDensity * wp.fogMultiplier;
    this.rainLines.visible = wp.rainIntensity > 0;
  }

  areHeadlightsOn() {
    return Boolean(TIME_PRESETS[this.timeOfDay]?.headlights || this.weather === 'rain');
  }

  focusShadowOn(x, z) {
    this.sunLight.target.position.set(x, 0, z);
    this.sunLight.position.set(
      x + this.sunDir.x * 115,
      this.sunDir.y * 115,
      z + this.sunDir.z * 115
    );
    this.sunLight.target.updateMatrixWorld();
  }

  addShake(amount) {
    this.shakeAmount = Math.min(1.4, this.shakeAmount + amount);
    if (amount >= 0.6) {
      this.triggerImpactPulse(Math.min(1.0, amount * 0.65));
    }
  }

  triggerImpactPulse(strength = 1.0) {
    const s = Math.max(0, Math.min(2.0, Number(strength) || 0));
    this.impactPulse = Math.min(1.5, Math.max(this.impactPulse, s));
    if (this.gradePass?.uniforms?.uChromatic) {
      this.gradePass.uniforms.uChromatic.value = this.baseChromatic + this.impactPulse * 0.0055;
    }
  }

  resize(width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  update(dt, elapsed) {
    this.skyMat.uniforms.uTime.value = elapsed;
    this.skyDome.position.copy(this.camera.position);

    if (this.impactPulse > 0.0005) {
      this.impactPulse *= Math.exp(-dt * 8.5);
      if (this.impactPulse < 0.0005) this.impactPulse = 0;
    }

    if (this.gradePass?.uniforms) {
      if (this.gradePass.uniforms.uTime) {
        this.gradePass.uniforms.uTime.value = elapsed;
      }
      if (this.gradePass.uniforms.uChromatic) {
        this.gradePass.uniforms.uChromatic.value = this.baseChromatic + this.impactPulse * 0.0055;
      }
    }

    if (this.rainLines.visible) {
      const posAttr = this.rainLines.geometry.getAttribute('position');
      const arr = posAttr.array;
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      const count = QUALITY_PRESETS[this.quality].rainCount;
      for (let i = 0; i < count; i++) {
        const idx = i * 6;
        const dy = -68 * dt;
        const dx = -14 * dt;
        arr[idx] += dx;
        arr[idx + 1] += dy;
        arr[idx + 3] += dx;
        arr[idx + 4] += dy;
        if (arr[idx + 4] < 0) {
          const rx = cx + (Math.random() - 0.5) * 140;
          const ry = 46 + Math.random() * 26;
          const rz = cz + (Math.random() - 0.5) * 140;
          arr[idx] = rx;
          arr[idx + 1] = ry;
          arr[idx + 2] = rz;
          arr[idx + 3] = rx - 0.45;
          arr[idx + 4] = ry - 2.35;
          arr[idx + 5] = rz - 0.15;
        }
      }
      posAttr.needsUpdate = true;
    }

    if (this.shakeAmount > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmount;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmount * 0.7;
      this.shakeAmount *= Math.max(0, 1 - dt * 11);
    }
  }

  render() {
    if (this.bloomPass.enabled || this.gradePass.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
