// Vasfront 3.0 — WebGL2 PBR Renderer, Real-Time Planar Reflections, War-Storm HDRI PMREM & Rain Streaks
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY_PRESETS, TIME_PRESETS, WEATHER_PRESETS } from './config.js';
import { createSkyDomeMaterial, createCinematicGradeShader } from './textures.js';

const _REFLECT_BIAS = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

export class VasfrontRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const savedQuality = localStorage.getItem('vasfront_quality') || 'medium';
    this.quality = savedQuality === 'ultra' ? 'high' : savedQuality;
    if (!QUALITY_PRESETS[this.quality]) this.quality = 'medium';
    this.timeOfDay = 'night';
    this.weather = 'rain';
    this.shakeAmount = 0;
    this.impactPulse = 0;
    this._frameCount = 0;
    this._fpsSampleStart = null;
    this._fpsSampleFrames = 0;
    this._fpsBelowTargetMs = 0;
    this._fpsGuardActive = false;
    this.sunDir = new THREE.Vector3(0.4, 0.45, -0.7).normalize();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.isWebGL2 = this.renderer.capabilities.isWebGL2;
    this.renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = false;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x162332, 0.0040);

    // Near=0.12 avoids near-plane rifle/cockpit clipping; Far=560 includes 360-deg horizon mountain ring
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.12, 560);
    this.camera.position.set(-45, 52, 18);

    // Real-time planar reflection pass (512x256 FBO) for wet asphalt puddle mirrors
    this.reflectionRT = new THREE.WebGLRenderTarget(512, 256, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true
    });
    this.reflectCamera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.15, 460);
    this.reflectMatrix = new THREE.Matrix4();
    this.reflectionPlaneY = 0.42;
    this.reflectClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(this.reflectionPlaneY - 0.05));
    this.reflectionSurfaces = [];
    this.noReflectObjects = [];
    this._reflFwd = new THREE.Vector3();
    this._reflTarget = new THREE.Vector3();

    this.rainLensTarget = 0.0;
    this.rainLensCurrent = 0.0;
    this._rainLensSteppedInUpdate = false;

    // Procedural HDRI PMREM reflection maps: warm dusk war-storm + cold storm-night (zero beige wash on wet asphalt!)
    this.warStormEnvRT = this._buildWarStormEnvRT();
    this.stormNightEnvRT = this._buildStormNightEnvRT();
    this.envRT = this.timeOfDay === 'night' ? this.stormNightEnvRT : this.warStormEnvRT;
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    // Storm-Cloud GLSL Sky Dome
    this.skyMat = createSkyDomeMaterial();
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), this.skyMat);
    this.scene.add(this.skyDome);

    // Cinematic 3-point atmospheric lighting: Hemisphere + Focused Shadow Sun/Moon + Cool Storm Rim light
    this.hemiLight = new THREE.HemisphereLight(0x88b4da, 0x0f151d, 0.62);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0x8bbbe0, 1.25);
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
    this.rimLight = new THREE.DirectionalLight(0x5da4df, 0.92);
    this.rimLight.position.set(-80, 42, -65);
    this.scene.add(this.rimLight);

    // Post-processing composer: Render -> Calibrated Selective Bloom -> Filmic Grade -> OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        window.innerWidth * (this.quality === 'medium' ? 0.5 : 1),
        window.innerHeight * (this.quality === 'medium' ? 0.5 : 1)
      ),
      0.48,
      0.40,
      0.86
    );
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(createCinematicGradeShader());
    this.baseChromatic = this.gradePass.uniforms?.uChromatic?.value ?? 0.00022;
    this.composer.addPass(this.gradePass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Sleek, fine wind-slanted atmospheric rain streaks visible in both RTS & FPS views
    this.maxRain = 1100;
    const rainVerts = new Float32Array(this.maxRain * 6);
    for (let i = 0; i < this.maxRain; i++) {
      const rx = (Math.random() - 0.5) * 120;
      const ry = Math.random() * 54;
      const rz = (Math.random() - 0.5) * 120;
      const lenMul = 0.78 + (i % 5) * 0.11;
      const idx = i * 6;
      rainVerts[idx] = rx;
      rainVerts[idx + 1] = ry;
      rainVerts[idx + 2] = rz;
      rainVerts[idx + 3] = rx - 0.24 * lenMul;
      rainVerts[idx + 4] = ry - 1.42 * lenMul;
      rainVerts[idx + 5] = rz - 0.09 * lenMul;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainVerts, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0x9ec8e8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.visible = true;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
    this.noReflectObjects.push(this.rainLines);

    this.setQuality(this.quality);
    this.setEnvironment(this.timeOfDay, this.weather);
    this.resize(window.innerWidth, window.innerHeight);
  }

  registerReflectionSurface(mesh, material, planeY = 0.42) {
    this.reflectionPlaneY = planeY;
    this.reflectClipPlane.set(new THREE.Vector3(0, 1, 0), -(planeY - 0.05));
    this.reflectionSurfaces.push({ mesh, material });
    this._syncReflectionSurfaces();
  }

  registerNoReflect(obj) {
    if (obj && !this.noReflectObjects.includes(obj)) {
      this.noReflectObjects.push(obj);
    }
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

  _buildStormNightEnvRT() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x03070d);

    // 1. Cold Midnight Storm-Slate Dome (ZERO warm beige/brown cast on wet charcoal asphalt!)
    const domeGeo = new THREE.SphereGeometry(36, 36, 20);
    const pos = domeGeo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const tmpDir = new THREE.Vector3();
    const moonDir = new THREE.Vector3(0.45, 0.55, -0.70).normalize();

    for (let i = 0; i < pos.count; i++) {
      tmpDir.fromBufferAttribute(pos, i).normalize();
      const y = tmpDir.y;
      const moonAlign = Math.max(0, tmpDir.dot(moonDir));
      let r, g, b;

      if (y >= 0) {
        const skyT = Math.pow(y, 0.52);
        r = THREE.MathUtils.lerp(0.065 + moonAlign * 0.08, 0.015, skyT);
        g = THREE.MathUtils.lerp(0.125 + moonAlign * 0.14, 0.032, skyT);
        b = THREE.MathUtils.lerp(0.215 + moonAlign * 0.22, 0.062, skyT);
      } else {
        const gndT = Math.min(1, -y * 3.0);
        r = THREE.MathUtils.lerp(0.030, 0.012, gndT);
        g = THREE.MathUtils.lerp(0.052, 0.018, gndT);
        b = THREE.MathUtils.lerp(0.082, 0.026, gndT);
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

    // 2. Cold Steel-Blue Storm Horizon Rim Bands (sharp cool reflections on wet puddles & gunmetal edges)
    const moonHorizonStrip = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 30, 3.8, 36, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(0.24, 0.44, 0.72),
        side: THREE.BackSide,
        toneMapped: false
      })
    );
    moonHorizonStrip.position.y = 1.8;
    envScene.add(moonHorizonStrip);

    const counterCloudStrip = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 30, 2.4, 24, 1, true, Math.PI * 0.72, Math.PI * 0.56),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(0.14, 0.28, 0.48),
        side: THREE.BackSide,
        toneMapped: false
      })
    );
    counterCloudStrip.position.y = 1.4;
    envScene.add(counterCloudStrip);

    // 3. Silver-Blue Moonlight Key Reflector Panel (crisp specular highlights along brushed gunmetal & turret armor)
    const moonPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 8),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(2.2, 2.95, 4.1),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    moonPanel.position.set(16, 19, -15);
    moonPanel.lookAt(0, 0, 0);
    envScene.add(moonPanel);

    // 4. Cool Electric-Cyan Storm Rim Panel + Overcast Storm Skylight
    const lightningPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 9),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(0.45, 1.55, 2.65),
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
        color: new THREE.Color().setRGB(0.18, 0.36, 0.62),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    stormSkylight.position.set(-4, 26, -3);
    stormSkylight.lookAt(0, 0, 0);
    envScene.add(stormSkylight);

    // 5. Cold Dark Wet-Slate Ground Disc (zero warm brown/beige upward bounce)
    const wetSlateGround = new THREE.Mesh(
      new THREE.CircleGeometry(32, 28),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(0.012, 0.017, 0.025),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    wetSlateGround.rotation.x = -Math.PI / 2;
    wetSlateGround.position.y = -11;
    envScene.add(wetSlateGround);

    const envRT = pmrem.fromScene(envScene, 0.032);

    envScene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    pmrem.dispose();

    return envRT;
  }

  setQuality(qualityKey) {
    const normalizedQuality = qualityKey === 'ultra' ? 'high' : qualityKey;
    this.quality = normalizedQuality in QUALITY_PRESETS ? normalizedQuality : 'medium';
    const q = QUALITY_PRESETS[this.quality];
    localStorage.setItem('vasfront_quality', this.quality);

    const dpr = this._fpsGuardActive ? 0.95 : Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = q.shadows;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = q.shadowType === 'basic' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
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
    const reflectionWidth = this.quality === 'high' ? 256 : 512;
    const reflectionHeight = this.quality === 'high' ? 128 : 256;
    if (this.reflectionRT.width !== reflectionWidth || this.reflectionRT.height !== reflectionHeight) {
      this.reflectionRT.setSize(reflectionWidth, reflectionHeight);
    }
    this._syncReflectionSurfaces();
    this.resize(window.innerWidth, window.innerHeight);
  }

  _syncReflectionSurfaces() {
    const reflectionsEnabled = QUALITY_PRESETS[this.quality]?.planarReflections && !this._fpsGuardActive;
    const texelSize = new THREE.Vector2(1 / this.reflectionRT.width, 1 / this.reflectionRT.height);
    for (const s of this.reflectionSurfaces) {
      const uniforms = s.material?.uniforms;
      if (uniforms?.uReflectEnabled) uniforms.uReflectEnabled.value = reflectionsEnabled ? 1.0 : 0.0;
      if (uniforms?.uEnvironment) uniforms.uEnvironment.value = this.scene.environment;
      if (uniforms?.uReflectTexel) uniforms.uReflectTexel.value.copy(texelSize);
    }
  }

  setEnvironment(timeOfDay, weather) {
    if (timeOfDay && TIME_PRESETS[timeOfDay]) this.timeOfDay = timeOfDay;
    if (weather && WEATHER_PRESETS[weather]) this.weather = weather;

    const tp = TIME_PRESETS[this.timeOfDay];
    const wp = WEATHER_PRESETS[this.weather];

    // Swap cold storm-night PMREM vs warm dusk war-storm PMREM so wet charcoal asphalt stays cold & crisp at night
    const targetEnv = this.timeOfDay === 'night' ? this.stormNightEnvRT : this.warStormEnvRT;
    if (targetEnv && this.scene.environment !== targetEnv.texture) {
      this.envRT = targetEnv;
      this.scene.environment = targetEnv.texture;
    }
    this._syncReflectionSurfaces();

    const elevRad = THREE.MathUtils.degToRad(tp.sunElevation);
    const azimRad = THREE.MathUtils.degToRad(this.timeOfDay === 'dusk' ? 38 : 35);
    this.sunDir.set(
      Math.cos(elevRad) * Math.sin(azimRad),
      Math.sin(elevRad),
      -Math.cos(elevRad) * Math.cos(azimRad)
    ).normalize();

    this.sunLight.position.copy(this.sunDir).multiplyScalar(115);
    this.sunLight.intensity = tp.sunIntensity * (this.weather === 'rain' ? 0.85 : 1.0);
    this.sunLight.color.setHex(tp.sunColor);

    this.rimLight.intensity = this.timeOfDay === 'night' ? 0.92 : this.timeOfDay === 'dusk' ? 0.68 : 0.56;
    this.rimLight.color.setHex(this.timeOfDay === 'night' ? 0x4ca6e8 : 0x6ea6d6);

    this.hemiLight.intensity = tp.ambientIntensity;
    this.hemiLight.color.setHex(this.timeOfDay === 'night' ? 0x4b749c : this.timeOfDay === 'dusk' ? 0x7c94b2 : 0xb8d0e8);
    this.hemiLight.groundColor.setHex(this.timeOfDay === 'night' ? 0x0f151d : this.timeOfDay === 'dusk' ? 0x2e221b : 0x1e201c);

    this.skyMat.uniforms.uTopColor.value.setHex(tp.skyTop);
    this.skyMat.uniforms.uHorizonColor.value.setHex(tp.skyHorizon);
    this.skyMat.uniforms.uSunColor.value.setHex(tp.sunColor);
    this.skyMat.uniforms.uSunDir.value.copy(this.sunDir);
    this.skyMat.uniforms.uNightFactor.value =
      this.timeOfDay === 'night' ? 1.0 : this.timeOfDay === 'dusk' ? 0.25 : 0.0;
    this.skyMat.uniforms.uStormFactor.value = Math.min(1.0, tp.stormFactor + (wp.stormBoost || 0));

    this.scene.environmentIntensity = this.timeOfDay === 'night' ? 0.72 : this.timeOfDay === 'dusk' ? 0.82 : 0.92;
    this.renderer.toneMappingExposure = this.timeOfDay === 'night' ? 1.12 : this.timeOfDay === 'dusk' ? 1.10 : 1.06;

    if (this.gradePass?.uniforms?.uWarmth) {
      this.gradePass.uniforms.uWarmth.value =
        this.timeOfDay === 'dusk' ? 0.06 : this.timeOfDay === 'day' ? 0.02 : -0.04;
    }

    const wetFactor = wp.rainIntensity > 0 ? 1.0 : this.timeOfDay === 'night' ? 0.55 : 0.32;
    for (const s of this.reflectionSurfaces) {
      if (s.material?.uniforms?.uWetness) {
        s.material.uniforms.uWetness.value = wetFactor;
      }
    }

    this.scene.fog.color.setHex(tp.skyHorizon);
    this.scene.fog.density = tp.fogDensity * wp.fogMultiplier;
    this.rainLines.visible = wp.rainIntensity > 0;
    if (wp.rainIntensity <= 0) {
      this.rainLensTarget = 0.0;
    }
  }

  setRainLens(strength = 0.0) {
    const s = Math.max(0, Math.min(1, Number(strength) || 0));
    const changed = Math.abs(s - this.rainLensTarget) > 0.0001;
    this.rainLensTarget = s;
    if (changed && this.gradePass?.uniforms?.uRainLens) {
      this.rainLensCurrent += (this.rainLensTarget - this.rainLensCurrent) * 0.25;
      if (Math.abs(this.rainLensTarget - this.rainLensCurrent) < 0.002) {
        this.rainLensCurrent = this.rainLensTarget;
      }
      this.gradePass.uniforms.uRainLens.value = this.rainLensCurrent;
    }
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
    this.reflectCamera.aspect = w / h;
    this.reflectCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    const bloomScale = this.quality === 'medium' ? 0.5 : 1;
    this.bloomPass.resolution.set(w * bloomScale, h * bloomScale);
  }

  update(dt, elapsed) {
    this.skyMat.uniforms.uTime.value = elapsed;
    this.skyDome.position.copy(this.camera.position);

    for (const s of this.reflectionSurfaces) {
      if (s.material?.uniforms?.uTime) {
        s.material.uniforms.uTime.value = elapsed;
      }
    }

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
      if (this.gradePass.uniforms.uRainLens) {
        const alpha = 1.0 - Math.exp(-Math.max(0.001, dt) * 9.0);
        this.rainLensCurrent += (this.rainLensTarget - this.rainLensCurrent) * alpha;
        if (Math.abs(this.rainLensTarget - this.rainLensCurrent) < 0.0015) {
          this.rainLensCurrent = this.rainLensTarget;
        }
        this.gradePass.uniforms.uRainLens.value = this.rainLensCurrent;
        this._rainLensSteppedInUpdate = true;
      }
    }

    if (this.rainLines.visible) {
      const posAttr = this.rainLines.geometry.getAttribute('position');
      const arr = posAttr.array;
      const cx = this.camera.position.x;
      const cy = this.camera.position.y;
      const cz = this.camera.position.z;
      const isLowEye = cy < 9.0;
      const span = isLowEye ? 52 : 116;
      const halfSpan = span * 0.52;
      const count = QUALITY_PRESETS[this.quality].rainCount;
      const dx = -10.8 * dt;
      const dy = -63.0 * dt;
      const dz = -4.0 * dt;
      for (let i = 0; i < count; i++) {
        const idx = i * 6;
        arr[idx] += dx;
        arr[idx + 1] += dy;
        arr[idx + 2] += dz;
        arr[idx + 3] += dx;
        arr[idx + 4] += dy;
        arr[idx + 5] += dz;
        const outY = arr[idx + 4] < 0;
        const outH = Math.abs(arr[idx] - cx) > halfSpan || Math.abs(arr[idx + 2] - cz) > halfSpan;
        if (outY || outH) {
          let rx = cx + (Math.random() - 0.5) * span;
          let rz = cz + (Math.random() - 0.5) * span;
          if (isLowEye && Math.hypot(rx - cx, rz - cz) < 1.6) {
            rx += rx >= cx ? 2.2 : -2.2;
          }
          const ry = isLowEye ? 13 + Math.random() * 15 : 32 + Math.random() * 26;
          const lenMul = 0.78 + (i % 5) * 0.11;
          arr[idx] = rx;
          arr[idx + 1] = ry;
          arr[idx + 2] = rz;
          arr[idx + 3] = rx - 0.24 * lenMul;
          arr[idx + 4] = ry - 1.42 * lenMul;
          arr[idx + 5] = rz - 0.09 * lenMul;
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

  _renderPlanarReflection() {
    const q = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.medium;
    if (!q.planarReflections || this._fpsGuardActive || this.reflectionSurfaces.length === 0) {
      for (const s of this.reflectionSurfaces) {
        if (s.material?.uniforms?.uReflectEnabled) {
          s.material.uniforms.uReflectEnabled.value = 0.0;
        }
      }
      return;
    }
    if (this._frameCount % 3 !== 1) return;

    const py = this.reflectionPlaneY;
    if (this.camera.position.y <= py + 0.15) return;

    this.camera.getWorldDirection(this._reflFwd);
    this.reflectCamera.fov = this.camera.fov;
    this.reflectCamera.aspect = this.camera.aspect;
    this.reflectCamera.near = this.camera.near;
    this.reflectCamera.far = this.camera.far;
    this.reflectCamera.updateProjectionMatrix();

    this.reflectCamera.position.set(
      this.camera.position.x,
      2.0 * py - this.camera.position.y,
      this.camera.position.z
    );
    this._reflTarget.set(
      this.camera.position.x + this._reflFwd.x * 12.0,
      2.0 * py - (this.camera.position.y + this._reflFwd.y * 12.0),
      this.camera.position.z + this._reflFwd.z * 12.0
    );
    this.reflectCamera.up.set(0, 1, 0);
    this.reflectCamera.lookAt(this._reflTarget);
    this.reflectCamera.updateMatrixWorld();

    this.reflectMatrix
      .copy(_REFLECT_BIAS)
      .multiply(this.reflectCamera.projectionMatrix)
      .multiply(this.reflectCamera.matrixWorldInverse);

    const savedSurfVis = this.reflectionSurfaces.map((s) => s.mesh.visible);
    const savedNoReflVis = this.noReflectObjects.map((o) => o.visible);
    const prevTarget = this.renderer.getRenderTarget();
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;
    const prevFogDensity = this.scene.fog.density;

    try {
      for (const s of this.reflectionSurfaces) s.mesh.visible = false;
      for (const o of this.noReflectObjects) o.visible = false;

      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.localClippingEnabled = true;
      this.renderer.clippingPlanes = [this.reflectClipPlane];
      this.scene.fog.density = prevFogDensity * 0.72;

      this.renderer.setRenderTarget(this.reflectionRT);
      this.renderer.clear();
      this.renderer.render(this.scene, this.reflectCamera);
    } finally {
      this.renderer.clippingPlanes = [];
      this.renderer.localClippingEnabled = false;
      this.renderer.shadowMap.autoUpdate = prevShadowAuto;
      this.scene.fog.density = prevFogDensity;
      this.renderer.setRenderTarget(prevTarget);
      this.reflectionSurfaces.forEach((s, idx) => {
        s.mesh.visible = savedSurfVis[idx];
        if (s.material?.uniforms) {
          s.material.uniforms.tReflect.value = this.reflectionRT.texture;
          s.material.uniforms.uReflectMatrix.value.copy(this.reflectMatrix);
          s.material.uniforms.uReflectEnabled.value = 1.0;
        }
      });
      this.noReflectObjects.forEach((o, idx) => {
        o.visible = savedNoReflVis[idx];
      });
    }
  }

  render() {
    this._frameCount++;
    this._updateFpsGuard(performance.now());
    this.renderer.shadowMap.needsUpdate = this.renderer.shadowMap.enabled && this._frameCount % 2 === 1;

    if (!this._rainLensSteppedInUpdate && this.gradePass?.uniforms?.uRainLens) {
      this.rainLensCurrent += (this.rainLensTarget - this.rainLensCurrent) * 0.25;
      if (Math.abs(this.rainLensTarget - this.rainLensCurrent) < 0.0015) {
        this.rainLensCurrent = this.rainLensTarget;
      }
      this.gradePass.uniforms.uRainLens.value = this.rainLensCurrent;
    }
    this._rainLensSteppedInUpdate = false;

    this._renderPlanarReflection();
    if (this.quality !== 'low') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _updateFpsGuard(now) {
    if (this._fpsGuardActive) return;
    if (this._fpsSampleStart === null) this._fpsSampleStart = now;
    this._fpsSampleFrames++;

    const sampleDuration = now - this._fpsSampleStart;
    if (sampleDuration < 1000) return;

    const averageFps = this._fpsSampleFrames * 1000 / sampleDuration;
    this._fpsBelowTargetMs = averageFps < 38 ? this._fpsBelowTargetMs + sampleDuration : 0;
    this._fpsSampleStart = now;
    this._fpsSampleFrames = 0;

    if (this._fpsBelowTargetMs >= 3000) {
      this._fpsGuardActive = true;
      const reducedPixelRatio = Math.min(0.95, this.renderer.getPixelRatio());
      this.renderer.setPixelRatio(reducedPixelRatio);
      this.composer.setPixelRatio(reducedPixelRatio);
      this.resize(window.innerWidth, window.innerHeight);
      this._syncReflectionSurfaces();
    }
  }
}
