// Vasfront (alfa) 1.0 — Main Game Loop & Engine Bootstrap
import * as THREE from 'three';
import { VasfrontRenderer } from './renderer.js';
import { BattlefieldWorld } from './world.js';
import { EntityRenderer } from './entities.js';
import { VasfrontSimulation } from './combat.js';
import { CommanderAI } from './ai.js';
import { CameraAndControlSystem } from './cameraAndControls.js';
import { HudController } from './ui.js';
import { ProgressionAndTacticsSystem } from './progression.js';
import { MultiplayerAndLeagueSystem } from './multiplayer.js';
import { MonetizationAndLegalSystem } from './monetization.js';
import { applyDomI18n, setLanguage, t } from './i18n.js';
import { nativeBridge } from './nativeBridge.js';

async function loadRuntimeConfig() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch('./vasfront-config.json', { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) return await res.json();
  } catch {
    clearTimeout(timer);
  }
  return { firebaseDbUrl: '[TÖLTENDŐ]' };
}

async function bootVasfront() {
  applyDomI18n();
  nativeBridge.setKeepScreenOn(true);
  const runtimeConfig = await loadRuntimeConfig();
  window.__VASFRONT_CONFIG__ = runtimeConfig;

  const canvas = document.getElementById('game-canvas');
  const rendererObj = new VasfrontRenderer(canvas);
  const world = new BattlefieldWorld(rendererObj.scene, rendererObj);
  const entities = new EntityRenderer(rendererObj.scene, world);

  let hud = null;
  let controls = null;
  let progression = null;
  let multiplayer = null;
  const sim = new VasfrontSimulation(world, entities, {
    onToast: (key, tone, params) => hud?.pushToast(key, tone, params),
    onBuilt: (nameKey) => hud?.pushToast('msg_built', 'good', { item: t(nameKey) }),
    onUnitReady: (nameKey) => hud?.pushToast('msg_unit_ready', 'good', { item: t(nameKey) }),
    onOreDeposited: (amount) => hud?.pushToast('msg_harvester_deposit', 'good', { amount }),
    onVeterancyUp: (unit) => {
      hud?.pushToast('msg_vet_up', 'good', { stars: '★'.repeat(unit.stars) });
      if (unit.stars >= 3) progression?._advanceQuest('w_vet_3star', 1);
    },
    onMatchEnd: (won) => {
      nativeBridge.vibrate(won ? 'victory' : 'defeat');
      hud?.openModal(won ? 'victory' : 'defeat');
    }
  });

  const ai = new CommanderAI(sim);
  controls = new CameraAndControlSystem(rendererObj, sim, world, {
    onCameraModeChanged: (mode, unit) => hud?.onCameraModeChanged(mode, unit),
    onFpsRecoil: () => hud?.onFpsRecoil(),
    onSelectionChanged: () => hud?.onSelectionChanged(),
    onSpecialTargetPicked: (type, x, z) => hud?.onSpecialTargetPicked(type, x, z)
  });

  hud = new HudController(sim, rendererObj, controls);
  progression = new ProgressionAndTacticsSystem(sim, rendererObj, entities, hud);
  multiplayer = new MultiplayerAndLeagueSystem(sim, progression, hud, controls, runtimeConfig);
  const monetization = new MonetizationAndLegalSystem(sim, entities, progression, hud);

  hud.customModalRenderers.campaign = (titleEl, bodyEl) => progression.renderCampaignModal(titleEl, bodyEl);
  hud.customModalRenderers.command = (titleEl, bodyEl) => progression.renderCommandModal(titleEl, bodyEl);
  hud.customModalRenderers.multiplayer = (titleEl, bodyEl) => multiplayer.renderMultiplayerModal(titleEl, bodyEl);
  hud.customModalRenderers.tournaments = (titleEl, bodyEl) => multiplayer.renderTournamentsModal(titleEl, bodyEl);
  hud.customModalRenderers.workshop = (titleEl, bodyEl) => monetization.renderWorkshopModal(titleEl, bodyEl);
  hud.settingsLegalRenderer = (container) => monetization.renderLegalSection(container);
  hud.customAbilityRenderer = (container) => progression.renderSidebarAbilities(container);
  hud.onSpecialTargetCallback = (type, x, z) => progression.triggerAbility(type, x, z);

  sim.startMatch({ mode: '1v1v1', playerFaction: 'iron_red' });
  const hq = sim.getFactionHQ('iron_red');
  if (hq) controls.focusOn(hq.x, hq.z);
  progression.updateRankChip();
  hud.refreshAll();

  window.addEventListener('resize', () => {
    rendererObj.resize(window.innerWidth, window.innerHeight);
  });

  window.onVasfrontBackPressed = () => {
    const backdrop = document.getElementById('modal-backdrop');
    if (backdrop.classList.contains('open')) {
      hud.closeModal();
      return true;
    }
    if (controls.mode === 'fps' || controls.mode === 'transition_to_fps') {
      controls.exitFps();
      return true;
    }
    return false;
  };

  let lastTime = performance.now();
  let elapsed = 0;
  let fpsSmooth = 60;

  function frame(now) {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += rawDt;
    const instFps = 1 / rawDt;
    fpsSmooth = fpsSmooth * 0.9 + instFps * 0.1;

    sim.step(rawDt);
    ai.update(rawDt);
    progression.update(rawDt);
    multiplayer.step(rawDt);
    controls.update(rawDt);
    world.update(elapsed);
    entities.syncState(sim, rawDt, elapsed, rendererObj.areHeadlightsOn());
    rendererObj.update(rawDt, elapsed);
    hud.update(rawDt, fpsSmooth);
    rendererObj.render();

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Clean public/diagnostic API
  window.__VASFRONT__ = {
    ready: true,
    rendererObj,
    world,
    entities,
    sim,
    ai,
    controls,
    hud,
    progression,
    multiplayer,
    monetization,
    startSkirmish: (opts) => {
      progression.activeCampaignMission = null;
      multiplayer.activeChallenge = null;
      rendererObj.setEnvironment(opts?.timeOfDay || 'day', opts?.weather || 'clear');
      ai.reset();
      sim.startMatch(opts);
      monetization.applySkin(progression.state.activeSkin || 'steel_default', true);
      const fh = sim.getFactionHQ(sim.playerFaction);
      if (fh) controls.focusOn(fh.x, fh.z);
      hud.refreshAll();
    },
    stepSimulation: (ticks, stepDt = 0.05) => {
      for (let i = 0; i < ticks; i++) {
        sim.step(stepDt);
        ai.update(stepDt);
        progression.update(stepDt);
        multiplayer.step(stepDt);
        controls.update(stepDt);
        elapsed += stepDt;
        entities.syncState(sim, stepDt, elapsed, rendererObj.areHeadlightsOn());
      }
    },
    debugPlaceBuilding: (type) => {
      const fh = sim.getFactionHQ(sim.playerFaction);
      if (!fh) return false;
      for (let r = 10; r <= 34; r += 4) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
          const x = fh.x + Math.cos(a) * r;
          const z = fh.z + Math.sin(a) * r;
          if (sim.canPlacePlayerBuilding(type, x, z)) {
            return Boolean(sim.placePlayerBuilding(type, x, z));
          }
        }
      }
      return false;
    },
    debugQueueUnit: (type) => {
      if (!sim.hasBuilding(sim.playerFaction, 'factory')) {
        const fh = sim.getFactionHQ(sim.playerFaction);
        if (fh) {
          if (!sim.hasBuilding(sim.playerFaction, 'refinery')) {
            sim.placeBuilding(sim.playerFaction, 'refinery', fh.x - 14, fh.z - 12, false, true);
          }
          sim.placeBuilding(sim.playerFaction, 'factory', fh.x + 15, fh.z + 12, false, true);
        }
      }
      return sim.queueUnit(sim.playerFaction, type);
    },
    enterFpsOnFirstCombatUnit: () => {
      const u = sim.getPrimarySelectedCombatUnit();
      return u ? controls.enterFps(u) : false;
    },
    enterFpsOnUnit: (unitOrType) => {
      const u = (typeof unitOrType === 'string' || typeof unitOrType === 'number')
        ? sim.units.find((x) => x.alive && x.faction === sim.playerFaction && (x.id === unitOrType || x.type === unitOrType))
        : unitOrType;
      return u ? controls.enterFps(u) : false;
    },
    showMissionBanner: (visible = true) => hud.showMissionBanner(visible),
    exitFps: () => controls.exitFps(),
    fpsFire: () => controls.triggerFpsFire(),
    setQuality: (q) => rendererObj.setQuality(q),
    setLanguage: (lang) => setLanguage(lang),
    setEnvironment: (timeOfDay, weather) => rendererObj.setEnvironment(timeOfDay, weather),
    openModal: (name) => hud.openModal(name),
    selectSettingsTab: (tab) => hud.selectSettingsTab(tab),
    // M2 Progression & Tactical API
    getProgressionState: () => progression.state,
    debugGrantCommanderXp: (xp, pts = 0) => progression.grantCommanderXp(xp, pts),
    purchaseFactionUpgrade: (fid, branch) => progression.purchaseUpgrade(fid, branch, false),
    startCampaignMission: (id) => progression.startCampaignMission(id),
    getActiveFpsUnitVeterancy: () => {
      const u = sim.units.find((x) => x.id === sim.fpsUnitId);
      return u ? u.stars : 0;
    },
    debugGrantUnitXp: (xp) => {
      const u = sim.units.find((x) => x.id === sim.fpsUnitId || (x.alive && x.selected));
      if (u) sim.grantUnitXp(u, xp);
    },
    debugResetSuperweapons: () => {
      for (const ab of Object.values(progression.abilities)) ab.remaining = 0;
    },
    triggerReconDrone: (x, z) => progression.triggerAbility('recon_drone', x, z),
    triggerSuperweapon: (type, x, z) => progression.triggerAbility(type, x, z),
    // M3 Multiplayer, League & Tournament API
    createPrivateRoom: (mode) => multiplayer.createPrivateRoom(mode),
    testMatchmakingFailFast: (timeoutMs) => multiplayer.startMatchmaking('1v1', timeoutMs),
    setCommanderNickname: (nick) => multiplayer.setNickname(nick),
    recordRankedResult: (won, oppElo) => multiplayer.recordRankedResult(won, oppElo),
    startWeeklyChallenge: (id) => {
      const ch = multiplayer.startWeeklyChallenge(id);
      if (id === 'fps_duel') controls.update(0.65);
      return ch;
    },
    getTournamentState: () => multiplayer.activeChallenge,
    // M4 Cosmetics, Monetization & Legal API
    triggerRewardedAdDemo: () => monetization.triggerOptInRewardedAd(),
    applyCosmeticSkin: (id) => monetization.applySkin(id),
    applyMuzzleFx: (id) => monetization.applyMuzzleFx(id),
    applyCommanderBadge: (id) => monetization.applyBadge(id),
    getCosmeticState: () => ({
      credits: progression.state.cosmeticCredits,
      activeSkin: progression.state.activeSkin,
      activeMuzzleFx: progression.state.activeMuzzleFx,
      activeBadge: progression.state.activeBadge,
      zeroPayToWin: true
    }),
    getDiagnostics: () => ({
      webgl2: rendererObj.isWebGL2,
      threeRevision: THREE.REVISION,
      cameraMode: controls.mode,
      quality: rendererObj.quality,
      timeOfDay: rendererObj.timeOfDay,
      weather: rendererObj.weather,
      buildings: sim.buildings.filter((b) => b.alive).length,
      units: sim.units.filter((u) => u.alive).length,
      credits: Math.floor(sim.teams[sim.playerFaction]?.credits || 0),
      rank: progression.state.rank,
      elo: progression.state.elo,
      activeSkin: progression.state.activeSkin
    })
  };

  const promoMode = new URLSearchParams(window.location.search).get('promo');
  if (promoMode === 'fps') {
    window.setTimeout(() => window.__VASFRONT__.enterFpsOnFirstCombatUnit(), 1200);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootVasfront);
} else {
  bootVasfront();
}
