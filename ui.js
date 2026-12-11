// Vasfront 4.0 — Brushed-Titanium C&C Tactical HUD, Gunner Compass, Build Sidebar, Radar Minimap & FPS Touch Joysticks
import { FACTIONS, BUILDINGS, UNITS, WORLD_SIZE, HALF_WORLD } from './config.js';
import { t, getLanguage, toggleLanguage, onLanguageChange } from './i18n.js';
import { audioEngine } from './audio.js';
import { nativeBridge } from './nativeBridge.js';

const COMPASS_CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const COMPASS_PX_PER_DEG = 2.4;

// Tactical SVG silhouettes for Red Alert 2 style sidebar cards
const BUILD_ICONS = {
  power: `<svg viewBox="0 0 64 34"><path d="M12 28 L16 8 L26 8 L30 28 Z M34 28 L38 8 L48 8 L52 28 Z" fill="#2c3948" stroke="#00E5FF" stroke-width="1.5"/><path d="M31 11 L27 20 L32 20 L29 27 L37 17 L32 17 Z" fill="#76FF03"/></svg>`,
  refinery: `<svg viewBox="0 0 64 34"><rect x="8" y="22" width="48" height="7" rx="1" fill="#2b3642" stroke="#FFB300" stroke-width="1.3"/><rect x="14" y="7" width="12" height="15" rx="2" fill="#3a4858" stroke="#00E5FF" stroke-width="1.2"/><rect x="30" y="7" width="12" height="15" rx="2" fill="#3a4858" stroke="#00E5FF" stroke-width="1.2"/><polygon points="48,14 55,21 48,21" fill="#FFB300"/></svg>`,
  factory: `<svg viewBox="0 0 64 34"><path d="M8 28 L8 14 L18 8 L46 8 L56 14 L56 28 Z" fill="#2b3642" stroke="#00E5FF" stroke-width="1.5"/><rect x="20" y="16" width="24" height="12" fill="#0d131c" stroke="#FFB300" stroke-width="1.3"/><line x1="12" y1="6" x2="52" y2="6" stroke="#FFB300" stroke-width="2"/></svg>`,
  tesla: `<svg viewBox="0 0 64 34"><polygon points="22,30 42,30 37,10 27,10" fill="#2d3845" stroke="#00E5FF" stroke-width="1.3"/><ellipse cx="32" cy="22" rx="11" ry="2.6" fill="none" stroke="#FFB300" stroke-width="1.8"/><ellipse cx="32" cy="16" rx="8.5" ry="2.2" fill="none" stroke="#FFB300" stroke-width="1.8"/><circle cx="32" cy="7" r="4.2" fill="#00E5FF"/><path d="M12 10 L24 8 M52 10 L40 8" stroke="#76FF03" stroke-width="1.4"/></svg>`,
  heavy_tank: `<svg viewBox="0 0 64 34"><rect x="10" y="20" width="38" height="9" rx="3" fill="#2b343f" stroke="#00E5FF" stroke-width="1.4"/><polygon points="16,20 22,12 40,12 44,20" fill="#465464" stroke="#F0F6FC" stroke-width="1.2"/><line x1="40" y1="14" x2="58" y2="14" stroke="#00E5FF" stroke-width="2.2"/><line x1="40" y1="17.5" x2="56" y2="17.5" stroke="#00E5FF" stroke-width="2.2"/></svg>`,
  rocket_vehicle: `<svg viewBox="0 0 64 34"><rect x="10" y="20" width="42" height="7" rx="2" fill="#2b343f" stroke="#00E5FF" stroke-width="1.3"/><circle cx="17" cy="28" r="3.2" fill="#4a5868"/><circle cx="31" cy="28" r="3.2" fill="#4a5868"/><circle cx="45" cy="28" r="3.2" fill="#4a5868"/><polygon points="14,19 26,8 38,12 28,20" fill="#465464" stroke="#FF3B30" stroke-width="1.5"/></svg>`,
  helicopter: `<svg viewBox="0 0 64 34"><line x1="12" y1="7" x2="52" y2="7" stroke="#00E5FF" stroke-width="2"/><line x1="32" y1="7" x2="32" y2="13" stroke="#8FA3B8" stroke-width="2"/><path d="M10 18 L24 16 L36 12 L52 18 L46 24 L24 23 Z" fill="#3a4756" stroke="#F0F6FC" stroke-width="1.3"/><line x1="24" y1="27" x2="46" y2="27" stroke="#76FF03" stroke-width="1.6"/></svg>`,
  recon: `<svg viewBox="0 0 64 34"><polygon points="12,23 18,14 42,14 52,20 52,25 12,25" fill="#384554" stroke="#00E5FF" stroke-width="1.4"/><circle cx="20" cy="27" r="3.8" fill="#4f5e6e"/><circle cx="44" cy="27" r="3.8" fill="#4f5e6e"/><line x1="34" y1="14" x2="50" y2="11" stroke="#76FF03" stroke-width="1.8"/></svg>`,
  infantry_squad: `<svg viewBox="0 0 64 34"><circle cx="20" cy="11" r="3.6" fill="#3a4c5e" stroke="#00E5FF" stroke-width="1.2"/><rect x="15" y="16" width="10" height="12" rx="2" fill="#2b3847" stroke="#76FF03" stroke-width="1.2"/><circle cx="34" cy="9" r="3.8" fill="#43586d" stroke="#00E5FF" stroke-width="1.3"/><rect x="29" y="14" width="10" height="14" rx="2" fill="#314152" stroke="#00E5FF" stroke-width="1.3"/><line x1="36" y1="18" x2="50" y2="15" stroke="#F0F6FC" stroke-width="2"/><circle cx="46" cy="12" r="3.2" fill="#3a4c5e" stroke="#00E5FF" stroke-width="1.1"/><rect x="42" y="17" width="8" height="11" rx="2" fill="#2b3847" stroke="#00E5FF" stroke-width="1.1"/></svg>`,
  harvester: `<svg viewBox="0 0 64 34"><rect x="12" y="13" width="26" height="13" rx="2" fill="#3a4756" stroke="#FFB300" stroke-width="1.4"/><polygon points="38,15 50,15 54,25 38,25" fill="#4b5a6b" stroke="#00E5FF" stroke-width="1.2"/><polygon points="16,13 24,8 33,13" fill="#FFB300"/><circle cx="19" cy="28" r="3.5" fill="#4f5e6e"/><circle cx="33" cy="28" r="3.5" fill="#4f5e6e"/><circle cx="46" cy="28" r="3.5" fill="#4f5e6e"/></svg>`
};

export class HudController {
  constructor(sim, rendererObj, controls) {
    this.sim = sim;
    this.rendererObj = rendererObj;
    this.controls = controls;
    this.activeSidebarTab = 'buildings';
    this.radarCtx = document.getElementById('radar-canvas').getContext('2d');
    this.hudTickTimer = 0;
    this.lastCompassDeg = -1;

    this.skirmishDraft = {
      mode: '1v1v1',
      faction: 'iron_red',
      time: 'night',
      weather: 'rain'
    };

    // Extensible modal & tactical hooks for M2/M3/M4
    this.customModalRenderers = {};
    this.customAbilityRenderer = null;
    this.settingsLegalRenderer = null;
    this.activeModalName = null;
    this.activeSettingsTab = 'general';
    this.onSpecialTargetCallback = null;

    this._initFpsCompass();
    this._bindDom();
    this._bindVirtualSticks();
    onLanguageChange(() => {
      this.refreshAll();
      if (this.activeModalName === 'settings' && document.getElementById('modal-backdrop').classList.contains('open')) {
        this.openModal('settings');
      }
    });
    this.refreshAll();
  }

  _initFpsCompass() {
    this.compassTapeEl = document.getElementById('fps-compass-tape');
    this.compassCardinalEl = document.getElementById('fps-compass-cardinal');
    this.compassDegEl = document.getElementById('fps-compass-deg');
    if (!this.compassTapeEl) return;

    const frag = document.createDocumentFragment();
    for (let deg = -180; deg <= 540; deg += 15) {
      const norm = ((deg % 360) + 360) % 360;
      const isMajor = norm % 45 === 0;
      const tick = document.createElement('div');
      tick.className = `fps-compass-tick${isMajor ? ' major' : ''}${norm === 0 ? ' north' : ''}`;
      tick.style.left = `${(deg + 180) * COMPASS_PX_PER_DEG}px`;
      const label = isMajor ? COMPASS_CARDINALS[(norm / 45) % 8] : String(norm).padStart(3, '0');
      tick.innerHTML = `<span class="tick-bar"></span><span>${label}</span>`;
      frag.appendChild(tick);
    }
    this.compassTapeEl.innerHTML = '';
    this.compassTapeEl.appendChild(frag);
  }

  _updateFpsCompass(unit) {
    if (!unit || !this.compassTapeEl) return;
    const deg = ((180 - (unit.turretYaw * 180) / Math.PI) % 360 + 360) % 360;
    const offsetPx = -((deg + 180) * COMPASS_PX_PER_DEG);
    this.compassTapeEl.style.transform = `translate3d(${offsetPx.toFixed(1)}px, 0, 0)`;

    const roundedDeg = Math.round(deg) % 360;
    if (roundedDeg !== this.lastCompassDeg) {
      this.lastCompassDeg = roundedDeg;
      const cardinal = COMPASS_CARDINALS[Math.round(deg / 45) % 8];
      if (this.compassCardinalEl) this.compassCardinalEl.textContent = cardinal;
      if (this.compassDegEl) this.compassDegEl.textContent = `${String(roundedDeg).padStart(3, '0')}°`;
    }
  }

  _bindDom() {
    document.getElementById('btn-lang').addEventListener('click', () => {
      audioEngine.unlock();
      audioEngine.playUi('click');
      toggleLanguage();
    });

    document.getElementById('btn-skirmish').addEventListener('click', () => {
      audioEngine.unlock();
      this.openModal('skirmish');
    });

    document.getElementById('btn-campaign')?.addEventListener('click', () => {
      audioEngine.unlock();
      this.openModal('campaign');
    });

    document.getElementById('btn-command')?.addEventListener('click', () => {
      audioEngine.unlock();
      this.openModal('command');
    });

    document.getElementById('btn-multiplayer')?.addEventListener('click', () => {
      audioEngine.unlock();
      this.openModal('multiplayer');
    });

    document.getElementById('btn-tournaments')?.addEventListener('click', () => {
      audioEngine.unlock();
      this.openModal('tournaments');
    });

    document.getElementById('btn-workshop')?.addEventListener('click', () => {
      audioEngine.unlock();
      this.openModal('workshop');
    });

    document.getElementById('btn-settings').addEventListener('click', () => {
      audioEngine.unlock();
      this.openModal('settings');
    });

    document.getElementById('modal-close').addEventListener('click', () => this.closeModal());
    document.getElementById('modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') this.closeModal();
    });

    document.getElementById('tab-buildings').addEventListener('click', () => {
      this.activeSidebarTab = 'buildings';
      this.renderSidebar();
    });
    document.getElementById('tab-units').addEventListener('click', () => {
      this.activeSidebarTab = 'units';
      this.renderSidebar();
    });

    document.getElementById('btn-select-all').addEventListener('click', () => {
      audioEngine.unlock();
      this.sim.selectAllCombatUnits();
      this.onSelectionChanged();
    });

    document.getElementById('btn-toggle-fps').addEventListener('click', () => {
      audioEngine.unlock();
      if (this.controls.mode === 'fps' || this.controls.mode === 'transition_to_fps') {
        this.controls.exitFps();
      } else {
        const unit = this.sim.getPrimarySelectedCombatUnit();
        if (!unit) {
          this.pushToast('msg_fps_need_unit', 'warn');
          return;
        }
        this.controls.enterFps(unit);
      }
    });

    document.getElementById('fps-fire-btn').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audioEngine.unlock();
      this.controls.triggerFpsFire();
    });

    // Quick environment & quality switches on top bar
    document.getElementById('btn-env-cycle').addEventListener('click', () => {
      audioEngine.unlock();
      const cycles = [
        ['dusk', 'clear'],
        ['day', 'clear'],
        ['night', 'clear'],
        ['night', 'rain'],
        ['day', 'fog']
      ];
      const curIdx = cycles.findIndex(([tm, w]) => tm === this.rendererObj.timeOfDay && w === this.rendererObj.weather);
      const [nt, nw] = cycles[(curIdx + 1) % cycles.length];
      this.rendererObj.setEnvironment(nt, nw);
      this.refreshTopBar();
    });

    // Radar tap-to-jump camera
    const radar = document.getElementById('radar-canvas');
    radar.addEventListener('pointerdown', (e) => {
      const rect = radar.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const nz = (e.clientY - rect.top) / rect.height;
      const wx = nx * WORLD_SIZE - HALF_WORLD;
      const wz = nz * WORLD_SIZE - HALF_WORLD;
      if (this.controls.mode === 'rts') {
        this.controls.focusOn(wx, wz);
      }
    });

    window.addEventListener('resize', () => {
      if (this.controls?.mode === 'fps' || this.controls?.mode === 'transition_to_fps') {
        this._positionWeaponCard();
      }
    });
  }

  _bindVirtualSticks() {
    const bindStick = (elId, outVec) => {
      const zone = document.getElementById(elId);
      const knob = zone.querySelector('.stick-knob');
      let activePid = null;
      const updateStick = (clientX, clientY) => {
        const rect = zone.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.36;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const len = Math.hypot(dx, dy);
        if (len > maxR) {
          dx = (dx / len) * maxR;
          dy = (dy / len) * maxR;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        outVec.x = dx / maxR;
        outVec.y = dy / maxR;
      };
      zone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activePid = e.pointerId;
        zone.classList.add('touch-active');
        zone.setPointerCapture(e.pointerId);
        updateStick(e.clientX, e.clientY);
      });
      zone.addEventListener('pointermove', (e) => {
        if (e.pointerId === activePid) updateStick(e.clientX, e.clientY);
      });
      const reset = (e) => {
        if (e.pointerId !== activePid) return;
        activePid = null;
        zone.classList.remove('touch-active');
        knob.style.transform = 'translate(0px, 0px)';
        outVec.x = 0;
        outVec.y = 0;
      };
      zone.addEventListener('pointerup', reset);
      zone.addEventListener('pointercancel', reset);
    };

    bindStick('fps-move-stick', this.controls.moveStick);
    bindStick('fps-aim-stick', this.controls.aimStick);
  }

  onCameraModeChanged(mode, unit = null) {
    const inFps = mode === 'fps';
    document.getElementById('fps-overlay').classList.toggle('active', inFps);
    document.getElementById('rts-sidebar').classList.toggle('hidden', inFps);
    const btn = document.getElementById('btn-toggle-fps');
    btn.classList.toggle('in-fps', inFps);
    btn.textContent = t(inFps ? 'exit_fps' : 'enter_fps');
    document.getElementById('mode-badge').textContent = t(inFps ? 'mode_fps' : 'mode_rts');
    if (inFps) {
      this.lastCompassDeg = -1;
      this._positionWeaponCard();
      const activeUnit = unit || this.sim.units.find((x) => x.id === this.sim.fpsUnitId && x.alive);
      if (activeUnit) {
        this._updateFpsCompass(activeUnit);
        this._updateWeaponCard(activeUnit);
      }
    }
  }

  _positionWeaponCard() {
    const rw = document.getElementById('radar-wrap');
    const wc = document.getElementById('weapon-card');
    if (!rw || !wc) return;
    const rect = rw.getBoundingClientRect();
    if (rect.bottom > 0) {
      wc.style.top = `${Math.round(rect.bottom + 6)}px`;
    }
  }

  _updateWeaponCard(u) {
    if (!u) return;
    const wName = document.getElementById('weapon-card-name');
    const wAmmo = document.getElementById('weapon-card-ammo');
    const wFill = document.getElementById('weapon-card-fill');
    if (!wName || !wAmmo || !wFill) return;
    const isInf = u.type === 'infantry_squad';
    wName.textContent = isInf ? 'M41A1 VASFRONT' : t(UNITS[u.type].nameKey).toUpperCase();
    if (isInf) {
      const mag = u.magSize || 40;
      const cur = u.ammo ?? mag;
      wAmmo.textContent = `${String(cur).padStart(2, '0')}/${mag}`;
      wFill.style.width = `${Math.round((cur / mag) * 100)}%`;
    } else {
      wAmmo.textContent = '120MM';
      wFill.style.width = `${Math.round((u.hp / Math.max(1, u.maxHp)) * 100)}%`;
    }
  }

  onFpsRecoil() {
    const ch = document.getElementById('fps-crosshair');
    ch.classList.add('recoil');
    setTimeout(() => ch.classList.remove('recoil'), 90);
  }

  onSelectionChanged() {
    const sel = this.sim.units.filter((u) => u.alive && u.selected && u.faction === this.sim.playerFaction);
    const titleEl = document.getElementById('sel-title');
    const subEl = document.getElementById('sel-sub');
    if (sel.length === 0) {
      titleEl.textContent = t('sel_none');
      subEl.textContent = t('sel_hint');
    } else if (sel.length === 1) {
      const u = sel[0];
      titleEl.textContent = `${t(UNITS[u.type].nameKey)} ${'★'.repeat(u.stars)}`;
      subEl.textContent = `HP ${Math.ceil(u.hp)}/${u.maxHp}`;
    } else {
      titleEl.textContent = t('sel_multi', { count: sel.length });
      subEl.textContent = `${sel.filter((u) => u.combatPlayable).length} FPS OK`;
    }
  }

  onSpecialTargetPicked(type, x, z) {
    if (this.onSpecialTargetCallback) {
      return this.onSpecialTargetCallback(type, x, z);
    }
    return false;
  }

  pushToast(keyOrText, tone = 'info', params = {}) {
    const feed = document.getElementById('event-feed');
    const div = document.createElement('div');
    div.className = `event-toast ${tone}`;
    div.textContent = t(keyOrText, params);
    feed.prepend(div);
    while (feed.children.length > 4) feed.lastChild.remove();
    setTimeout(() => div.remove(), 4200);
  }

  showMissionBanner(visible = true) {
    const el = document.getElementById('mission-banner');
    if (el) el.classList.toggle('visible', Boolean(visible));
  }

  refreshAll() {
    this.refreshTopBar();
    this.renderSidebar();
    this.onSelectionChanged();
    this.onCameraModeChanged(this.controls.mode === 'fps' ? 'fps' : 'rts');
  }

  refreshTopBar() {
    const team = this.sim.teams[this.sim.playerFaction];
    if (team) {
      document.getElementById('hud-credits').textContent = `${Math.floor(team.credits)} CR`;
      const pChip = document.getElementById('hud-power-chip');
      const ok = team.powerRatio >= 1.0;
      pChip.className = `stat-chip ${ok ? 'power-ok' : 'power-low'}`;
      document.getElementById('hud-power').textContent = `${team.powerGenerated}/${team.powerUsed}${ok ? '' : ' !'}`;
      const pFill = document.getElementById('radar-power-fill');
      if (pFill) {
        const pct = Math.max(8, Math.min(100, Math.round(team.powerRatio * 75)));
        pFill.style.height = `${pct}%`;
        pFill.classList.toggle('low', !ok);
      }
    }
    const envBtn = document.getElementById('btn-env-cycle');
    envBtn.textContent = `${t('time_' + this.rendererObj.timeOfDay)} • ${t('weather_' + this.rendererObj.weather)}`;
    document.getElementById('btn-lang').textContent = getLanguage().toUpperCase();
    if (this.controls?.mode === 'fps' || this.controls?.mode === 'transition_to_fps') {
      this._positionWeaponCard();
    }
  }

  renderSidebar() {
    const tabB = document.getElementById('tab-buildings');
    const tabU = document.getElementById('tab-units');
    tabB.classList.toggle('active', this.activeSidebarTab === 'buildings');
    tabU.classList.toggle('active', this.activeSidebarTab === 'units');

    const grid = document.getElementById('build-grid');
    grid.innerHTML = '';
    const team = this.sim.teams[this.sim.playerFaction];
    const credits = team?.credits || 0;

    if (this.activeSidebarTab === 'buildings') {
      for (const def of Object.values(BUILDINGS)) {
        if (!def.buildable) continue;
        const hasReq = !def.requires || this.sim.hasBuilding(this.sim.playerFaction, def.requires);
        const canAfford = credits >= def.cost && hasReq;
        const card = document.createElement('button');
        card.className = `build-card ${this.controls.pendingBuildType === def.id ? 'selected' : ''} ${!canAfford ? 'disabled' : ''}`;
        card.innerHTML = `
          <div class="build-icon-wrap">${BUILD_ICONS[def.id] || ''}</div>
          <span class="build-name">${t(def.nameKey)}</span>
          <span class="build-meta"><span>${def.cost} CR</span><span>${def.powerDelta > 0 ? '+' : ''}${def.powerDelta}⚡</span></span>
        `;
        card.addEventListener('click', () => {
          audioEngine.unlock();
          if (!hasReq) {
            this.pushToast('msg_need_' + def.requires, 'warn');
            return;
          }
          if (credits < def.cost) {
            this.pushToast('msg_need_credits', 'warn');
            return;
          }
          const next = this.controls.pendingBuildType === def.id ? null : def.id;
          this.controls.setPendingBuild(next);
          if (next) this.pushToast('place_hint', 'good');
          this.renderSidebar();
        });
        grid.appendChild(card);
      }
    } else {
      const hasFactory = this.sim.hasBuilding(this.sim.playerFaction, 'factory');
      for (const def of Object.values(UNITS)) {
        const canTrain = hasFactory && credits >= def.cost;
        const queued = team?.unitQueue.find((q) => q.type === def.id);
        const pct = queued ? Math.round((queued.progress / queued.duration) * 100) : 0;
        const card = document.createElement('button');
        card.className = `build-card ${!canTrain ? 'disabled' : ''}`;
        card.innerHTML = `
          <div class="build-icon-wrap">${BUILD_ICONS[def.id] || ''}</div>
          <span class="build-name">${t(def.nameKey)}</span>
          <span class="build-meta"><span>${def.cost} CR</span><span>${def.isAir ? 'AIR' : 'GND'}</span></span>
          <div class="build-progress" style="width:${pct}%"></div>
        `;
        card.addEventListener('click', () => {
          audioEngine.unlock();
          this.sim.queueUnit(this.sim.playerFaction, def.id);
          this.renderSidebar();
        });
        grid.appendChild(card);
      }
    }

    const abilitiesBox = document.getElementById('special-abilities');
    if (this.customAbilityRenderer) {
      this.customAbilityRenderer(abilitiesBox);
    }
  }

  openModal(name) {
    this.activeModalName = name;
    const backdrop = document.getElementById('modal-backdrop');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    backdrop.classList.add('open');

    if (this.customModalRenderers[name]) {
      this.customModalRenderers[name](titleEl, bodyEl);
      return;
    }

    if (name === 'skirmish') {
      this._renderSkirmishModal(titleEl, bodyEl);
    } else if (name === 'settings') {
      this._renderSettingsModal(titleEl, bodyEl);
    } else if (name === 'victory' || name === 'defeat') {
      titleEl.textContent = t(name === 'victory' ? 'victory_title' : 'defeat_title');
      bodyEl.innerHTML = `
        <div class="panel-block">
          <div class="v-item-title">${t(name === 'victory' ? 'victory_desc' : 'defeat_desc')}</div>
          <div class="option-row">
            <button id="btn-play-again" class="hud-btn green active">${t('play_again')}</button>
          </div>
        </div>
      `;
      document.getElementById('btn-play-again').addEventListener('click', () => {
        this.closeModal();
        this.openModal('skirmish');
      });
    }
  }

  selectSettingsTab(tab) {
    this.activeSettingsTab = tab === 'legal' ? 'legal' : 'general';
    if (this.activeModalName === 'settings') {
      this._renderSettingsModal(
        document.getElementById('modal-title'),
        document.getElementById('modal-body')
      );
    }
  }

  closeModal() {
    this.activeModalName = null;
    document.getElementById('modal-backdrop').classList.remove('open');
  }

  _renderSkirmishModal(titleEl, bodyEl) {
    titleEl.textContent = t('skirmish_title');
    const d = this.skirmishDraft;
    bodyEl.innerHTML = `
      <div class="panel-block">
        <div class="v-item-desc">${t('skirmish_mode')}</div>
        <div class="option-row">
          <button class="hud-btn ${d.mode === '1v1v1' ? 'active' : ''}" data-sk-mode="1v1v1">${t('skirmish_1v1v1')}</button>
          <button class="hud-btn ${d.mode === '2v2' ? 'active' : ''}" data-sk-mode="2v2">${t('skirmish_2v2')}</button>
        </div>
        <div class="v-item-desc">${t('skirmish_faction')}</div>
        <div class="option-row">
          ${Object.values(FACTIONS).map((f) => `<button class="hud-btn ${d.faction === f.id ? 'active' : ''}" data-sk-fac="${f.id}">${t(f.nameKey)}</button>`).join('')}
        </div>
        <div class="v-item-desc">${t('skirmish_time')} / ${t('skirmish_weather')}</div>
        <div class="option-row">
          ${['day', 'dusk', 'night'].map((tm) => `<button class="hud-btn ${d.time === tm ? 'active' : ''}" data-sk-time="${tm}">${t('time_' + tm)}</button>`).join('')}
          ${['clear', 'rain', 'fog'].map((w) => `<button class="hud-btn ${d.weather === w ? 'active' : ''}" data-sk-weather="${w}">${t('weather_' + w)}</button>`).join('')}
        </div>
        <div class="option-row">
          <button id="btn-launch-skirmish" class="hud-btn green active">${t('skirmish_start')}</button>
        </div>
      </div>
    `;
    bodyEl.querySelectorAll('[data-sk-mode]').forEach((b) => b.addEventListener('click', () => {
      d.mode = b.dataset.skMode;
      this._renderSkirmishModal(titleEl, bodyEl);
    }));
    bodyEl.querySelectorAll('[data-sk-fac]').forEach((b) => b.addEventListener('click', () => {
      d.faction = b.dataset.skFac;
      this._renderSkirmishModal(titleEl, bodyEl);
    }));
    bodyEl.querySelectorAll('[data-sk-time]').forEach((b) => b.addEventListener('click', () => {
      d.time = b.dataset.skTime;
      this._renderSkirmishModal(titleEl, bodyEl);
    }));
    bodyEl.querySelectorAll('[data-sk-weather]').forEach((b) => b.addEventListener('click', () => {
      d.weather = b.dataset.skWeather;
      this._renderSkirmishModal(titleEl, bodyEl);
    }));
    document.getElementById('btn-launch-skirmish').addEventListener('click', () => {
      this.rendererObj.setEnvironment(d.time, d.weather);
      this.sim.startMatch({ mode: d.mode, playerFaction: d.faction });
      const hq = this.sim.getFactionHQ(d.faction);
      if (hq) this.controls.focusOn(hq.x, hq.z);
      this.closeModal();
      this.refreshAll();
    });
  }

  _renderSettingsModal(titleEl, bodyEl) {
    titleEl.textContent = t('settings_title');
    const q = this.rendererObj.quality;
    const aud = audioEngine.enabled;
    const tab = this.activeSettingsTab || 'general';
    bodyEl.innerHTML = `
      <div class="panel-block">
        <div class="option-row">
          <button class="hud-btn ${tab === 'general' ? 'active' : ''}" data-set-tab="general">${t('settings_tab_general')}</button>
          <button class="hud-btn ${tab === 'legal' ? 'active' : ''}" data-set-tab="legal">${t('settings_tab_legal')}</button>
        </div>
      </div>
      ${tab === 'general' ? `
        <div class="panel-block">
          <div class="v-item-desc">${t('settings_quality')}</div>
          <div class="option-row">
            ${['low', 'medium', 'ultra'].map((k) => `<button class="hud-btn ${q === k ? 'active' : ''}" data-qual="${k}">${t('quality_' + k)}</button>`).join('')}
          </div>
          <div class="v-item-desc">${t('settings_audio')}</div>
          <div class="option-row">
            <button id="btn-audio-toggle" class="hud-btn ${aud ? 'green active' : 'danger'}">${aud ? t('settings_on') : t('settings_off')}</button>
            <button id="btn-modal-lang" class="hud-btn">${t('btn_lang')} (${getLanguage().toUpperCase()})</button>
          </div>
        </div>
      ` : `<div id="settings-extra-slot"></div>`}
    `;
    bodyEl.querySelectorAll('[data-set-tab]').forEach((b) => b.addEventListener('click', () => {
      this.selectSettingsTab(b.dataset.setTab);
    }));
    if (tab === 'general') {
      bodyEl.querySelectorAll('[data-qual]').forEach((b) => b.addEventListener('click', () => {
        this.rendererObj.setQuality(b.dataset.qual);
        this._renderSettingsModal(titleEl, bodyEl);
      }));
      document.getElementById('btn-audio-toggle').addEventListener('click', () => {
        audioEngine.setEnabled(!audioEngine.enabled);
        this._renderSettingsModal(titleEl, bodyEl);
      });
      document.getElementById('btn-modal-lang').addEventListener('click', () => {
        toggleLanguage();
        this._renderSettingsModal(titleEl, bodyEl);
      });
    } else if (this.settingsLegalRenderer) {
      this.settingsLegalRenderer(document.getElementById('settings-extra-slot'));
    }
  }

  update(dt, fpsEstimate) {
    if (this.controls.mode === 'fps' || this.controls.mode === 'transition_to_fps') {
      const activeUnit = this.sim.units.find((x) => x.id === this.sim.fpsUnitId && x.alive);
      if (activeUnit) this._updateFpsCompass(activeUnit);
    }

    this.hudTickTimer += dt;
    if (this.hudTickTimer >= 0.2) {
      this.hudTickTimer = 0;
      this.refreshTopBar();
      document.getElementById('hud-fps').textContent = `${Math.round(fpsEstimate)} FPS`;
      const secs = Math.floor(this.sim.matchTime);
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      const rt = document.getElementById('radar-timer');
      if (rt) rt.textContent = `${mm}:${ss}`;

      // Update sidebar build progress cleanly
      if (this.activeSidebarTab === 'units') {
        const team = this.sim.teams[this.sim.playerFaction];
        const cards = document.querySelectorAll('#build-grid .build-card');
        Object.values(UNITS).forEach((def, idx) => {
          const bar = cards[idx]?.querySelector('.build-progress');
          const queued = team?.unitQueue.find((q) => q.type === def.id);
          if (bar) bar.style.width = queued ? `${Math.round((queued.progress / queued.duration) * 100)}%` : '0%';
        });
      }

      const abilitiesBox = document.getElementById('special-abilities');
      if (this.customAbilityRenderer && abilitiesBox) {
        this.customAbilityRenderer(abilitiesBox);
      }

      if (this.controls.mode === 'fps' || this.controls.mode === 'transition_to_fps') {
        const u = this.sim.units.find((x) => x.id === this.sim.fpsUnitId && x.alive);
        if (u) {
          document.getElementById('fps-hp-val').textContent = `${Math.ceil(u.hp)}/${u.maxHp}`;
          document.getElementById('fps-spd-val').textContent = `${Math.round(u.speedNow)} km/h`;
          document.getElementById('fps-wpn-val').textContent = `${t(UNITS[u.type].nameKey)} ${'★'.repeat(u.stars)}`;
          this._updateWeaponCard(u);
        }
      }
      this._drawRadar();
    }
  }

  _drawRadar() {
    const ctx = this.radarCtx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = '#050a10';
    ctx.fillRect(0, 0, w, h);

    // Subtle terrain road cross + SW-NE main avenue + tactical grid
    ctx.strokeStyle = 'rgba(130, 150, 170, 0.16)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.09)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (i / 4) * w;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }

    // Animated rotating tactical radar sweep beam
    const ang = (this.sim.matchTime * 1.65) % (Math.PI * 2);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(ang);
    const sweepGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.72);
    sweepGrad.addColorStop(0, 'rgba(0, 229, 255, 0.22)');
    sweepGrad.addColorStop(1, 'rgba(0, 229, 255, 0.0)');
    ctx.fillStyle = sweepGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, w * 0.72, -0.45, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const toRadar = (wx, wz) => [((wx + HALF_WORLD) / WORLD_SIZE) * w, ((wz + HALF_WORLD) / WORLD_SIZE) * h];

    // Glowing gold ore fields
    ctx.fillStyle = '#ffb300';
    for (const f of this.sim.world.oreFields) {
      if (f.amount <= 0) continue;
      const [rx, ry] = toRadar(f.x, f.z);
      ctx.fillRect(rx - 2.5, ry - 2.5, 5, 5);
    }

    // Buildings
    for (const b of this.sim.buildings) {
      if (!b.alive) continue;
      const [rx, ry] = toRadar(b.x, b.z);
      ctx.fillStyle = FACTIONS[b.faction]?.colorHex || '#fff';
      ctx.fillRect(rx - 3, ry - 3, 6, 6);
    }

    // Units
    for (const u of this.sim.units) {
      if (!u.alive) continue;
      const [rx, ry] = toRadar(u.x, u.z);
      ctx.fillStyle = u.id === this.sim.fpsUnitId ? '#76FF03' : (FACTIONS[u.faction]?.colorHex || '#fff');
      ctx.beginPath();
      ctx.arc(rx, ry, u.id === this.sim.fpsUnitId ? 3.8 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing yellow camera FOV frustum trapezoid (Command & Conquer radar style)
    const activeFpsUnit = (this.controls.mode === 'fps' || this.controls.mode === 'transition_to_fps')
      ? this.sim.units.find((u) => u.id === this.sim.fpsUnitId && u.alive)
      : null;
    ctx.save();
    ctx.beginPath();
    if (activeFpsUnit) {
      const [ux, uy] = toRadar(activeFpsUnit.x, activeFpsUnit.z);
      const fwdX = Math.sin(activeFpsUnit.turretYaw);
      const fwdY = Math.cos(activeFpsUnit.turretYaw);
      const sideX = -fwdY;
      const sideY = fwdX;
      ctx.moveTo(ux + fwdX * 22 + sideX * 14, uy + fwdY * 22 + sideY * 14);
      ctx.lineTo(ux + fwdX * 22 - sideX * 14, uy + fwdY * 22 - sideY * 14);
      ctx.lineTo(ux - sideX * 3, uy - sideY * 3);
      ctx.lineTo(ux + sideX * 3, uy + sideY * 3);
    } else {
      const [cx, cy] = toRadar(this.controls.rtsTarget.x, this.controls.rtsTarget.z);
      ctx.moveTo(cx - 19, cy - 13);
      ctx.lineTo(cx + 19, cy - 13);
      ctx.lineTo(cx + 13, cy + 12);
      ctx.lineTo(cx - 13, cy + 12);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 214, 0, 0.08)';
    ctx.fill();
    ctx.shadowColor = 'rgba(255, 214, 0, 0.90)';
    ctx.shadowBlur = 6;
    ctx.strokeStyle = '#FFE01B';
    ctx.lineWidth = 1.75;
    ctx.stroke();
    ctx.restore();
  }
}
