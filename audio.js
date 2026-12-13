// Vasfront (alfa) 1.0 — Procedural 3D Spatial Web Audio Engine
class SpatialAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = localStorage.getItem('vasfront_audio') !== '0';
    this.listenerPos = { x: 0, y: 25, z: 30 };
    this.noiseBuffer = null;
    this.lastPlayedAt = new Map();
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 6;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.65;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    localStorage.setItem('vasfront_audio', this.enabled ? '1' : '0');
    if (this.master) {
      this.master.gain.value = this.enabled ? 0.65 : 0.0;
    }
    if (this.enabled) this.unlock();
  }

  setListener(x, y, z) {
    this.listenerPos.x = x;
    this.listenerPos.y = y;
    this.listenerPos.z = z;
    if (this.ctx?.listener?.positionX) {
      const t = this.ctx.currentTime;
      this.ctx.listener.positionX.setValueAtTime(x, t);
      this.ctx.listener.positionY.setValueAtTime(y, t);
      this.ctx.listener.positionZ.setValueAtTime(z, t);
    }
  }

  _createNoiseBuffer() {
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _canPlay(key, minGapMs = 65) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return false;
    const now = performance.now();
    const prev = this.lastPlayedAt.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayedAt.set(key, now);
    return true;
  }

  _routeSpatial(node, x, y, z, baseGain = 0.45) {
    const dx = (x ?? this.listenerPos.x) - this.listenerPos.x;
    const dy = (y ?? this.listenerPos.y) - this.listenerPos.y;
    const dz = (z ?? this.listenerPos.z) - this.listenerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 140) return null;

    const gain = this.ctx.createGain();
    const att = Math.max(0.04, 1 - dist / 140);
    gain.gain.value = baseGain * att * att;

    if (typeof this.ctx.createPanner === 'function' && x !== undefined) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = 18;
      panner.maxDistance = 140;
      panner.positionX.value = x;
      panner.positionY.value = y ?? 2;
      panner.positionZ.value = z;
      node.connect(panner);
      panner.connect(gain);
    } else {
      node.connect(gain);
    }
    gain.connect(this.master);
    return gain;
  }

  playCannon(x, y, z, isFps = false) {
    if (!this._canPlay('cannon', isFps ? 40 : 90)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isFps ? 165 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(isFps ? 0.85 : 0.45, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(oscGain);
    this._routeSpatial(oscGain, x, y, z, isFps ? 0.9 : 0.55);
    osc.start(now);
    osc.stop(now + 0.3);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.22);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.4, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    noise.connect(filter);
    filter.connect(nGain);
    this._routeSpatial(nGain, x, y, z, isFps ? 0.75 : 0.45);
    noise.start(now);
    noise.stop(now + 0.26);
  }

  playRocket(x, y, z) {
    if (!this._canPlay('rocket', 110)) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.28);
    filter.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    noise.connect(filter);
    filter.connect(g);
    this._routeSpatial(g, x, y, z, 0.5);
    noise.start(now);
    noise.stop(now + 0.36);
  }

  playAutocannon(x, y, z) {
    if (!this._canPlay('autocannon', 75)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    this._routeSpatial(g, x, y, z, 0.32);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playTesla(x, y, z) {
    if (!this._canPlay('tesla', 180)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.linearRampToValueAtTime(1650, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    this._routeSpatial(g, x, y, z, 0.55);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playExplosion(x, y, z, scale = 1.0) {
    if (!this._canPlay('explosion', 90)) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650 * scale, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.95, 0.55 * scale), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    noise.connect(filter);
    filter.connect(g);
    this._routeSpatial(g, x, y, z, 0.72);
    noise.start(now);
    noise.stop(now + 0.62);
  }

  playUi(type = 'click') {
    if (!this._canPlay(`ui_${type}`, 40)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (type === 'build') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(780, now + 0.07);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (type === 'enter_fps') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.22);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'superweapon') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.65);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.9);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, now);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }
}

export const audioEngine = new SpatialAudioEngine();
