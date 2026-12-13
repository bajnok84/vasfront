// Vasfront 2.0 — Commander Rank (1-50), Quests, 3-Faction Tech Trees, 10-Mission Campaign & Calibrated Superweapon VFX
import * as THREE from 'three';
import { FACTIONS, FAIL_FAST_TIMEOUT_MS } from './config.js';
import { extendDictionary, t, getLanguage } from './i18n.js';
import { nativeBridge } from './nativeBridge.js';
import { audioEngine } from './audio.js';
import { createShieldDomeMaterial, createIonBeamMaterial, createVolumetricBeamMaterial } from './textures.js';

extendDictionary(
  {
    btn_campaign: 'Hadjárat',
    btn_command: 'Parancs',
    campaign_title: 'Hadjárat (10 Küldetés)',
    command_title: 'Parancsnoki Központ & Fejlesztések',
    rank_label: 'Rang',
    up_points: 'Fejlesztési pont',
    battle_pts: 'Csata-TP',
    tab_quests: 'Napi / Heti Küldetések',
    tab_upgrades: '3 Frakció Fejlesztési Fa',
    tab_cloud: 'Felhő Szinkron',
    quest_daily: 'Napi küldetés',
    quest_weekly: 'Heti küldetés',
    quest_claim: 'Begyűjtés',
    quest_claimed: 'Begyűjtve',
    upg_armor: 'Páncélzat',
    upg_firepower: 'Tűzerő',
    upg_speed: 'Sebesség',
    upg_economy: 'Erőforrás-termelés',
    upg_defense: 'Bázisvédelem',
    upg_buy: 'Fejlesztés (1 pt)',
    upg_max: 'MAX SZINT',
    mission_boss: 'FŐELLENSÉG',
    mission_locked: 'Zárolt',
    mission_launch: 'Küldetés Indítása',
    mission_completed: 'Teljesítve',
    cloud_sync_btn: 'Felhős Mentés (8 mp Fail-Fast)',
    cloud_not_configured: 'Felhő végpont nincs beállítva ([TÖLTENDŐ]) — helyi mentés aktív.',
    cloud_timeout: 'Időtúllépés (8 mp Fail-Fast) — helyi mentés megőrizve.',
    cloud_ok: 'Felhős szinkron sikeres!',
    sw_iron_shield: 'Vaspajzs',
    sw_lightning_storm: 'Villámvihar',
    sw_ion_strike: 'Ioncsapás',
    sw_recon_drone: 'Felderítő Drón',
    sw_pick_target: 'Kattints/koppints a célpontra a térképen!',
    sw_activated: 'Aktiválva: {name}',
    msg_vet_up: 'Veterán előléptetés! ({stars})',
    boss_alert: 'FIGYELEM: Főellenség erőd észlelve — {name}!'
  },
  {
    btn_campaign: 'Campaign',
    btn_command: 'Command HQ',
    campaign_title: 'Campaign (10 Missions)',
    command_title: 'Commander HQ & Tech Trees',
    rank_label: 'Rank',
    up_points: 'Upgrade Points',
    battle_pts: 'Battle UP',
    tab_quests: 'Daily / Weekly Quests',
    tab_upgrades: '3-Faction Tech Tree',
    tab_cloud: 'Cloud Save',
    quest_daily: 'Daily Quest',
    quest_weekly: 'Weekly Quest',
    quest_claim: 'Claim',
    quest_claimed: 'Claimed',
    upg_armor: 'Armor Plating',
    upg_firepower: 'Firepower',
    upg_speed: 'Mobility',
    upg_economy: 'Ore Economy',
    upg_defense: 'Base Defense',
    upg_buy: 'Upgrade (1 pt)',
    upg_max: 'MAXED',
    mission_boss: 'BOSS BASE',
    mission_locked: 'Locked',
    mission_launch: 'Deploy Mission',
    mission_completed: 'Cleared',
    cloud_sync_btn: 'Cloud Sync (8s Fail-Fast)',
    cloud_not_configured: 'Cloud endpoint unconfigured ([TÖLTENDŐ]) — offline save active.',
    cloud_timeout: 'Timeout (8s Fail-Fast) — local save kept safe.',
    cloud_ok: 'Cloud sync complete!',
    sw_iron_shield: 'Iron Shield',
    sw_lightning_storm: 'Lightning Storm',
    sw_ion_strike: 'Ion Strike',
    sw_recon_drone: 'Recon Drone',
    sw_pick_target: 'Tap target coordinates on the battlefield!',
    sw_activated: 'Deployed: {name}',
    msg_vet_up: 'Veteran Promoted! ({stars})',
    boss_alert: 'ALERT: Boss Fortress Detected — {name}!'
  }
);

export const CAMPAIGN_MISSIONS = [
  { id: 1, titleHu: '1. Határőrség', titleEn: '1. Border Outpost', mode: '1v1v1', playerFaction: 'iron_red', difficulty: 1, timeOfDay: 'day', weather: 'clear', boss: null, startCredits: 1600, xpReward: 180 },
  { id: 2, titleHu: '2. Vörös Konvoj', titleEn: '2. Red Convoy', mode: '1v1v1', playerFaction: 'blue_alliance', difficulty: 1, timeOfDay: 'dusk', weather: 'clear', boss: null, startCredits: 1500, xpReward: 210 },
  { id: 3, titleHu: '3. Vas-Citadella (Főellenség)', titleEn: '3. Iron Citadel (Boss)', mode: '2v2', playerFaction: 'blue_alliance', difficulty: 2, timeOfDay: 'night', weather: 'clear', boss: { faction: 'iron_red', nameHu: 'Vas-Citadella', nameEn: 'Iron Citadel', extraTeslas: 3, extraTanks: 3 }, startCredits: 1700, xpReward: 320 },
  { id: 4, titleHu: '4. Acél-híd', titleEn: '4. Steel Bridge', mode: '1v1v1', playerFaction: 'gold_consortium', difficulty: 2, timeOfDay: 'day', weather: 'fog', boss: null, startCredits: 1500, xpReward: 250 },
  { id: 5, titleHu: '5. Viharzóna', titleEn: '5. Storm Zone', mode: '1v1v1', playerFaction: 'iron_red', difficulty: 2, timeOfDay: 'dusk', weather: 'rain', boss: null, startCredits: 1500, xpReward: 270 },
  { id: 6, titleHu: '6. Vihar-Központ (Főellenség)', titleEn: '6. Storm Core (Boss)', mode: '2v2', playerFaction: 'iron_red', difficulty: 3, timeOfDay: 'night', weather: 'rain', boss: { faction: 'blue_alliance', nameHu: 'Vihar-Központ', nameEn: 'Storm Core', extraTeslas: 4, extraHelis: 4 }, startCredits: 1750, xpReward: 380 },
  { id: 7, titleHu: '7. Arany Sivatag', titleEn: '7. Golden Desert', mode: '1v1v1', playerFaction: 'iron_red', difficulty: 3, timeOfDay: 'day', weather: 'clear', boss: null, startCredits: 1450, xpReward: 300 },
  { id: 8, titleHu: '8. Arany Monolit (Főellenség)', titleEn: '8. Gold Monolith (Boss)', mode: '2v2', playerFaction: 'blue_alliance', difficulty: 3, timeOfDay: 'dusk', weather: 'fog', boss: { faction: 'gold_consortium', nameHu: 'Arany Monolit', nameEn: 'Gold Monolith', extraTeslas: 4, extraTanks: 4 }, startCredits: 1800, xpReward: 420 },
  { id: 9, titleHu: '9. Három Fronton', titleEn: '9. Three Fronts', mode: '1v1v1', playerFaction: 'gold_consortium', difficulty: 4, timeOfDay: 'night', weather: 'clear', boss: null, startCredits: 1650, xpReward: 460 },
  { id: 10, titleHu: '10. Omega Parancsnokság (Végső Főellenség)', titleEn: '10. Omega Command (Final Boss)', mode: '2v2', playerFaction: 'iron_red', difficulty: 4, timeOfDay: 'night', weather: 'rain', boss: { faction: 'gold_consortium', nameHu: 'Omega Parancsnokság', nameEn: 'Omega Command', extraTeslas: 5, extraTanks: 4, extraHelis: 3 }, startCredits: 2100, xpReward: 700 }
];

const UPGRADE_BRANCHES = ['armor', 'firepower', 'speed', 'economy', 'defense'];

// High-contrast swirling cyan storm-cloud opening for Orbital Ion Strike (prevents white screen blowout)
function createIonCloudVortexMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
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
      uniform float uAlpha;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv - vec2(0.5);
        float r = length(p) * 2.0;
        if (r > 1.0) discard;

        float ang = atan(p.y, p.x);
        float swirl1 = 0.5 + 0.5 * sin(ang * 4.0 + r * 11.0 - uTime * 5.2);
        float swirl2 = 0.5 + 0.5 * sin(ang * 7.0 - r * 15.0 + uTime * 3.8);
        float clouds = swirl1 * 0.62 + swirl2 * 0.38;

        // Dark stormy outer cloud collar framing a razor-crisp glowing cyan vortex eye
        float outerMask = smoothstep(1.0, 0.34, r);
        float eyeGlow = smoothstep(0.54, 0.08, r);
        float ringRim = smoothstep(0.42, 0.24, r) * smoothstep(0.06, 0.20, r);

        vec3 darkStorm = vec3(0.04, 0.08, 0.13);
        vec3 cyanVortex = vec3(0.10, 0.72, 1.02);
        vec3 hotEye = vec3(0.75, 1.18, 1.38);

        vec3 col = mix(darkStorm, cyanVortex, clamp(eyeGlow * 0.78 + clouds * ringRim * 0.72, 0.0, 1.0));
        col = mix(col, hotEye, smoothstep(0.22, 0.02, r) * 0.82);

        float alpha = (outerMask * (0.58 + clouds * 0.30) + eyeGlow * 0.32) * smoothstep(1.0, 0.76, r) * 0.84 * uAlpha;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `
  });
}

export class ProgressionAndTacticsSystem {
  constructor(sim, rendererObj, entities, hud) {
    this.sim = sim;
    this.rendererObj = rendererObj;
    this.entities = entities;
    this.hud = hud;

    this.state = this._loadInitialProfile();
    this.activeCampaignMission = null;
    this.cloudStatusMsg = '';

    // Tactical Superweapons & Recon Drone cooldowns
    this.abilities = {
      recon_drone: { id: 'recon_drone', cooldown: 45, remaining: 8, icon: '🛸' },
      iron_shield: { id: 'iron_shield', cooldown: 75, remaining: 15, icon: '🛡️' },
      lightning_storm: { id: 'lightning_storm', cooldown: 95, remaining: 25, icon: '⚡' },
      ion_strike: { id: 'ion_strike', cooldown: 115, remaining: 35, icon: 'Orb' }
    };
    this.activeBeams = [];
    this.activeShieldDomes = [];
    this.activeDrones = [];

    this._wireSimulationHooks();
  }

  _defaultProfile() {
    const trees = {};
    for (const fid of Object.keys(FACTIONS)) {
      trees[fid] = { armor: 0, firepower: 0, speed: 0, economy: 0, defense: 0 };
    }
    return {
      xp: 0,
      rank: 1,
      upgradePoints: 2,
      highestCampaignCleared: 0,
      factionTrees: trees,
      quests: this._generateQuests(),
      nickname: 'Parancsnok',
      elo: 1050,
      wins: 0,
      losses: 0,
      cosmeticCredits: 300,
      unlockedSkins: ['steel_default'],
      activeSkin: 'steel_default',
      unlockedMuzzleFx: ['classic_orange'],
      activeMuzzleFx: 'classic_orange',
      unlockedBadges: ['badge_recruit'],
      activeBadge: 'badge_recruit',
      seasonXp: 0,
      premiumPass: false,
      weeklyScores: { blitzkrieg: 0, fps_duel: 0, wave_survival: 0 }
    };
  }

  _generateQuests() {
    return [
      { id: 'd_fps_kills', scope: 'daily', titleHu: 'Semmisíts meg 3 ellenséget FPS nézetből', titleEn: 'Destroy 3 enemies in FPS mode', goal: 3, progress: 0, xp: 120, pts: 1, claimed: false },
      { id: 'd_build_ref', scope: 'daily', titleHu: 'Építs 2 Ércfinomítót', titleEn: 'Construct 2 Ore Refineries', goal: 2, progress: 0, xp: 100, pts: 1, claimed: false },
      { id: 'd_superweapon', scope: 'daily', titleHu: 'Vess be 1 Szuperfegyvert vagy Drónt', titleEn: 'Deploy 1 Superweapon or Drone', goal: 1, progress: 0, xp: 110, pts: 1, claimed: false },
      { id: 'w_win_matches', scope: 'weekly', titleHu: 'Nyerj 5 csatát (Hadjárat vagy Skirmish)', titleEn: 'Win 5 Battles (Campaign or Skirmish)', goal: 5, progress: 0, xp: 380, pts: 3, claimed: false },
      { id: 'w_vet_3star', scope: 'weekly', titleHu: 'Érj el 3 csillagos veterán egységet', titleEn: 'Promote a unit to 3-Star Veteran', goal: 1, progress: 0, xp: 300, pts: 2, claimed: false },
      { id: 'w_kill_25', scope: 'weekly', titleHu: 'Pusztíts el 25 ellenséges egységet', titleEn: 'Destroy 25 enemy units', goal: 25, progress: 0, xp: 450, pts: 3, claimed: false }
    ];
  }

  _loadInitialProfile() {
    const saved = nativeBridge.loadState();
    const def = this._defaultProfile();
    if (!saved) return def;
    return {
      ...def,
      ...saved,
      factionTrees: { ...def.factionTrees, ...(saved.factionTrees || {}) },
      quests: Array.isArray(saved.quests) && saved.quests.length ? saved.quests : def.quests,
      weeklyScores: { ...def.weeklyScores, ...(saved.weeklyScores || {}) }
    };
  }

  save() {
    nativeBridge.saveState(this.state);
  }

  _wireSimulationHooks() {
    this.sim.upgradeModifiersProvider = (fid) => {
      const tree = this.state.factionTrees[fid] || {};
      return {
        armor: 1 + (tree.armor || 0) * 0.14,
        damage: 1 + (tree.firepower || 0) * 0.15,
        speed: 1 + (tree.speed || 0) * 0.11,
        economy: 1 + (tree.economy || 0) * 0.16,
        defense: 1 + (tree.defense || 0) * 0.2
      };
    };

    this.sim.onUnitKilledHook = (target, attackerFaction, attackerUnit) => {
      if (attackerFaction === this.sim.playerFaction && target.faction !== this.sim.playerFaction) {
        this._advanceQuest('w_kill_25', 1);
        if (attackerUnit?.id === this.sim.fpsUnitId) {
          this._advanceQuest('d_fps_kills', 1);
        }
        this.grantCommanderXp(target.kind === 'building' ? 40 : 20, 0);
      }
    };

    this.sim.onBuildingConstructedHook = (b) => {
      if (b.faction === this.sim.playerFaction && b.type === 'refinery') {
        this._advanceQuest('d_build_ref', 1);
      }
    };

    this.sim.onMatchEndedHook = (won) => {
      if (won) {
        this.state.wins += 1;
        this._advanceQuest('w_win_matches', 1);
        if (this.activeCampaignMission) {
          if (this.activeCampaignMission.id > this.state.highestCampaignCleared) {
            this.state.highestCampaignCleared = this.activeCampaignMission.id;
          }
          this.grantCommanderXp(this.activeCampaignMission.xpReward, 2);
          this.activeCampaignMission = null;
        } else {
          this.grantCommanderXp(180, 1);
        }
      } else {
        this.state.losses += 1;
        this.grantCommanderXp(45, 0);
      }
      this.save();
    };
  }

  _advanceQuest(id, delta) {
    for (const q of this.state.quests) {
      if (q.id === id && q.progress < q.goal) {
        q.progress = Math.min(q.goal, q.progress + delta);
      }
    }
    this.save();
  }

  claimQuest(id) {
    const q = this.state.quests.find((x) => x.id === id);
    if (!q || q.claimed || q.progress < q.goal) return false;
    q.claimed = true;
    this.grantCommanderXp(q.xp, q.pts);
    audioEngine.playUi('build');
    this.save();
    return true;
  }

  xpForNextRank(rank) {
    return Math.round(180 * Math.pow(1.16, rank - 1));
  }

  grantCommanderXp(xpAmount, bonusPoints = 0) {
    this.state.xp += xpAmount;
    this.state.upgradePoints += bonusPoints;
    this.state.seasonXp = (this.state.seasonXp || 0) + Math.round(xpAmount * 0.5);

    while (this.state.rank < 50) {
      const req = this.xpForNextRank(this.state.rank);
      if (this.state.xp >= req) {
        this.state.xp -= req;
        this.state.rank += 1;
        this.state.upgradePoints += 1;
      } else {
        break;
      }
    }
    this.save();
    this.updateRankChip();
  }

  purchaseUpgrade(factionId, branch, useBattlePoint = false) {
    const tree = this.state.factionTrees[factionId];
    if (!tree || !UPGRADE_BRANCHES.includes(branch)) return false;
    if (tree[branch] >= 3) return false;

    if (useBattlePoint) {
      const team = this.sim.teams[this.sim.playerFaction];
      if (!team || team.battleUpgradesEarned < 2) return false;
      team.battleUpgradesEarned -= 2;
    } else {
      if (this.state.upgradePoints < 1) return false;
      this.state.upgradePoints -= 1;
    }

    tree[branch] += 1;
    // Propagate bonus immediately to active units/buildings of this faction!
    for (const u of this.sim.units) {
      if (!u.alive || u.faction !== factionId) continue;
      if (branch === 'armor') {
        const boost = Math.round(u.maxHp * 0.14);
        u.maxHp += boost;
        u.hp += boost;
      } else if (branch === 'firepower') {
        u.damage = Math.round(u.damage * 1.15);
      }
    }
    for (const b of this.sim.buildings) {
      if (!b.alive || b.faction !== factionId) continue;
      if (branch === 'defense' && b.type === 'tesla') {
        b.damage = Math.round(b.damage * 1.2);
      }
    }
    audioEngine.playUi('build');
    this.save();
    this.updateRankChip();
    return true;
  }

  startCampaignMission(missionId) {
    const m = CAMPAIGN_MISSIONS.find((x) => x.id === missionId) || CAMPAIGN_MISSIONS[0];
    this.activeCampaignMission = m;
    this.rendererObj.setEnvironment(m.timeOfDay, m.weather);
    this.sim.startMatch({
      mode: m.mode,
      playerFaction: m.playerFaction,
      difficulty: m.difficulty,
      customSetup: { startingCredits: m.startCredits }
    });

    if (m.boss) {
      const bf = m.boss.faction;
      const hq = this.sim.getFactionHQ(bf);
      if (hq) {
        hq.maxHp = Math.round(hq.maxHp * 1.65);
        hq.hp = hq.maxHp;
        const tCount = m.boss.extraTeslas || 2;
        for (let i = 0; i < tCount; i++) {
          const ang = (i / tCount) * Math.PI * 2;
          this.sim.placeBuilding(bf, 'tesla', hq.x + Math.cos(ang) * 14, hq.z + Math.sin(ang) * 14, false, true);
        }
        this.sim.placeBuilding(bf, 'factory', hq.x - 14, hq.z + 10, false, true);
        for (let i = 0; i < (m.boss.extraTanks || 0); i++) {
          this.sim.spawnUnit(bf, 'heavy_tank', hq.x + (i - 1) * 5, hq.z + 16);
        }
        for (let i = 0; i < (m.boss.extraHelis || 0); i++) {
          this.sim.spawnUnit(bf, 'helicopter', hq.x + (i - 1) * 6, hq.z - 14);
        }
      }
      const bossName = getLanguage() === 'en' ? m.boss.nameEn : m.boss.nameHu;
      this.hud.pushToast('boss_alert', 'warn', { name: bossName });
    }

    const fh = this.sim.getFactionHQ(m.playerFaction);
    if (fh) this.hud.controls.focusOn(fh.x, fh.z);
    this.hud.refreshAll();
    return m;
  }

  triggerAbility(type, wx, wz) {
    const ab = this.abilities[type];
    if (!ab || ab.remaining > 0) return false;
    ab.remaining = ab.cooldown;

    const gy = this.sim.world.getHeightAt(wx, wz);
    const pf = this.sim.playerFaction;
    const myGroup = this.sim.teams[pf]?.teamGroup ?? 0;

    if (type === 'recon_drone') {
      // Tactical 4-rotor military recon UAV with volumetric cyan optical scanning cone
      const droneMesh = new THREE.Group();
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x222933, metalness: 0.85, roughness: 0.35 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, toneMapped: false });
      const core = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 1.55), darkMat);
      const arm1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.16), darkMat);
      arm1.rotation.y = Math.PI / 4;
      const arm2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.16), darkMat);
      arm2.rotation.y = -Math.PI / 4;
      const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), glowMat);
      sensor.position.y = -0.22;

      const scanMat = createVolumetricBeamMaterial(0x00e5ff, 0.18);
      const scanCone = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 5.8, 14.5, 20, 1, true), scanMat);
      scanCone.position.y = -7.35;
      droneMesh.add(core, arm1, arm2, sensor, scanCone);

      const rotors = [];
      for (const [rx, rz] of [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.05, 6, 14), glowMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(rx, 0.14, rz);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.09), darkMat);
        blade.position.set(rx, 0.14, rz);
        droneMesh.add(ring, blade);
        rotors.push(blade);
      }
      droneMesh.position.set(wx - 28, gy + 16, wz - 28);
      this.rendererObj.scene.add(droneMesh);
      this.activeDrones.push({
        mesh: droneMesh,
        rotors,
        scanMat,
        sx: wx - 28,
        sz: wz - 28,
        ex: wx + 28,
        ez: wz + 28,
        age: 0,
        duration: 10
      });

      for (const u of this.sim.units) {
        if (u.alive && u.teamGroup !== myGroup && Math.hypot(u.x - wx, u.z - wz) <= 34) {
          u.markedTimer = 15;
        }
      }
      this.entities.spawnShockwave(wx, gy, wz, 22, 0x00e5ff, 0.8);
      audioEngine.playUi('enter_fps');
    } else if (type === 'iron_shield') {
      // Translucent Hex-Grid Fresnel GLSL Energy Shield Dome (buildings & Tesla towers remain crisply visible inside!)
      const domeGroup = new THREE.Group();
      const domeMat = createShieldDomeMaterial(0x00e5ff);
      const domeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(18.5, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.5),
        domeMat
      );
      const baseRingMat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const baseRing = new THREE.Mesh(new THREE.RingGeometry(17.9, 19.0, 48), baseRingMat);
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.22;
      domeGroup.add(domeMesh, baseRing);
      domeGroup.position.set(wx, gy, wz);
      this.rendererObj.scene.add(domeGroup);
      this.activeShieldDomes.push({ mesh: domeGroup, mat: domeMat, baseRingMat, age: 0, duration: 12 });

      this.entities.spawnShockwave(wx, gy, wz, 20, 0x00e5ff, 0.7);
      this.entities.spawnFlashLight?.(wx, gy + 5, wz, 0x00e5ff, 16, 0.55, 40);

      for (const u of this.sim.units) {
        if (u.alive && u.teamGroup === myGroup && Math.hypot(u.x - wx, u.z - wz) <= 22) {
          u.shieldTimer = 12;
        }
      }
      for (const b of this.sim.buildings) {
        if (b.alive && b.teamGroup === myGroup && Math.hypot(b.x - wx, b.z - wz) <= 22) {
          b.shieldTimer = 12;
        }
      }
      audioEngine.playUi('superweapon');
      nativeBridge.vibrate('superweapon');
    } else if (type === 'lightning_storm') {
      for (let i = 0; i < 12; i++) {
        const lx = wx + (Math.random() - 0.5) * 26;
        const lz = wz + (Math.random() - 0.5) * 26;
        const ly = this.sim.world.getHeightAt(lx, lz);
        this.entities.spawnTeslaBolt(
          lx + (Math.random() - 0.5) * 6,
          ly + 56,
          lz + (Math.random() - 0.5) * 6,
          lx,
          ly,
          lz,
          i % 3 === 0 ? 0x76ff03 : 0x38f2ff,
          0.85
        );
        this.sim.spawnParticles(lx, ly + 1.2, lz, 9, 0x38f2ff, 1.35);
        this.entities.spawnSmoke?.(lx, ly + 1.0, lz, 2, 1.15, 0.45);
      }
      for (const u of this.sim.units) {
        if (u.alive && u.teamGroup !== myGroup && Math.hypot(u.x - wx, u.z - wz) <= 24) {
          this.sim._applyDamage(u, 220, pf, null);
        }
      }
      for (const b of this.sim.buildings) {
        if (b.alive && b.teamGroup !== myGroup && Math.hypot(b.x - wx, b.z - wz) <= 24) {
          this.sim._applyDamage(b, 260, pf, null);
        }
      }
      this.entities.spawnShockwave(wx, gy, wz, 26, 0x76ff03, 0.8);
      this.entities.spawnFlashLight?.(wx, gy + 8, wz, 0x38f2ff, 24, 0.6, 56);
      this.rendererObj.addShake(0.8);
      this.rendererObj.triggerImpactPulse?.(0.75);
      audioEngine.playExplosion(wx, gy + 5, wz, 1.8);
      nativeBridge.vibrate('superweapon');
    } else if (type === 'ion_strike') {
      // Calibrated Orbital Ion Strike Plasma Pillar (Feature Graphic: razor-sharp blue-white pillar + cyan storm vortex, ZERO whiteout!)
      const beamGroup = new THREE.Group();
      const outerMat = createIonBeamMaterial();
      const outerPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(1.55, 2.45, 115, 24, 1, true),
        outerMat
      );
      outerPillar.position.y = 57;

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xa4f4ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: true
      });
      const innerCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.70, 115, 16, 1, true),
        coreMat
      );
      innerCore.position.y = 57;

      // Ground plasma impact flare + high-contrast swirling storm-cloud vortex eye
      const flareMat = new THREE.MeshBasicMaterial({
        color: 0x22d8ff,
        transparent: true,
        opacity: 0.60,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: true
      });
      const groundFlare = new THREE.Mesh(new THREE.RingGeometry(1.0, 6.8, 32), flareMat);
      groundFlare.rotation.x = -Math.PI / 2;
      groundFlare.position.y = 0.45;

      const vortexMat = createIonCloudVortexMaterial();
      const skyVortex = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), vortexMat);
      skyVortex.rotation.x = -Math.PI / 2;
      skyVortex.position.y = 60;

      beamGroup.add(outerPillar, innerCore, groundFlare, skyVortex);
      beamGroup.position.set(wx, gy, wz);
      this.rendererObj.scene.add(beamGroup);
      this.activeBeams.push({
        mesh: beamGroup,
        outerPillar,
        innerCore,
        groundFlare,
        skyVortex,
        outerMat,
        coreMat,
        flareMat,
        vortexMat,
        age: 0,
        duration: 1.75
      });

      // Radial ground lightning tendrils + 2 vertical plasma arcs hugging the orbital beam!
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + 0.25;
        const dist = 12 + (i % 2) * 5;
        const tx = wx + Math.cos(ang) * dist;
        const tz = wz + Math.sin(ang) * dist;
        this.entities.spawnTeslaBolt(
          wx,
          gy + 10.5,
          wz,
          tx,
          this.sim.world.getHeightAt(tx, tz) + 0.5,
          tz,
          0x38f2ff,
          0.95
        );
      }
      for (const side of [-1, 1]) {
        this.entities.spawnTeslaBolt(
          wx + side * 2.1,
          gy + 58,
          wz - side * 1.8,
          wx - side * 2.8,
          gy + 0.5,
          wz + side * 2.4,
          0x66f5ff,
          1.15
        );
      }

      this.entities.spawnShockwave(wx, gy, wz, 30, 0x00e5ff, 0.95);
      this.entities.spawnShockwave(wx, gy + 0.3, wz, 15, 0x8ef5ff, 0.58);
      this.sim.spawnParticles(wx, gy + 2.2, wz, 26, 0x38f2ff, 1.85);
      this.sim.spawnParticles(wx, gy + 1.8, wz, 16, 0xff7a22, 1.55);
      this.entities.spawnSmoke?.(wx, gy + 2.0, wz, 14, 2.0, 0.85);
      this.entities.spawnFlashLight?.(wx, gy + 9, wz, 0x28d8ff, 24, 0.85, 62);
      this.sim.world.addCrater(wx, wz, 2.8);

      for (const u of this.sim.units) {
        if (u.alive && u.teamGroup !== myGroup && Math.hypot(u.x - wx, u.z - wz) <= 22) {
          this.sim._applyDamage(u, 380, pf, null);
        }
      }
      for (const b of this.sim.buildings) {
        if (b.alive && b.teamGroup !== myGroup && Math.hypot(b.x - wx, b.z - wz) <= 22) {
          this.sim._applyDamage(b, 480, pf, null);
        }
      }
      this.rendererObj.addShake(1.05);
      this.rendererObj.triggerImpactPulse?.(1.15);
      audioEngine.playUi('superweapon');
      audioEngine.playExplosion(wx, gy + 4, wz, 2.0);
      nativeBridge.vibrate('superweapon');
    }

    this._advanceQuest('d_superweapon', 1);
    this.hud.pushToast('sw_activated', 'good', { name: t('sw_' + type) });
    return true;
  }

  async syncCloudProgress(firebaseDbUrl) {
    if (!firebaseDbUrl || firebaseDbUrl.includes('[TÖLTENDŐ]')) {
      this.cloudStatusMsg = t('cloud_not_configured');
      return { ok: false, reason: 'unconfigured', message: this.cloudStatusMsg };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FAIL_FAST_TIMEOUT_MS);
    try {
      const safeNick = (this.state.nickname || 'Commander').replace(/[^a-zA-Z0-9_-]/g, '_');
      const url = `${firebaseDbUrl.replace(/\/$/, '')}/profiles/${safeNick}.json`;
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: safeNick,
          rank: this.state.rank,
          xp: this.state.xp,
          highestCampaignCleared: this.state.highestCampaignCleared,
          elo: this.state.elo,
          updatedAt: Date.now()
        }),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      this.cloudStatusMsg = t('cloud_ok');
      return { ok: true, message: this.cloudStatusMsg };
    } catch {
      clearTimeout(timer);
      this.cloudStatusMsg = t('cloud_timeout');
      return { ok: false, reason: 'timeout_or_network', message: this.cloudStatusMsg };
    }
  }

  update(dt) {
    // Cooldowns
    for (const ab of Object.values(this.abilities)) {
      if (ab.remaining > 0) ab.remaining = Math.max(0, ab.remaining - dt);
    }

    // 3D Ion Beams (calibrated tight plasma column + swirling storm-cloud eye)
    for (let i = this.activeBeams.length - 1; i >= 0; i--) {
      const b = this.activeBeams[i];
      b.age += dt;
      const ratio = Math.max(0, 1 - b.age / b.duration);
      const fadeIn = Math.min(1, b.age * 10);
      b.outerMat.uniforms.uTime.value += dt;
      b.outerMat.uniforms.uAlpha.value = ratio * fadeIn * 0.92;
      b.coreMat.opacity = ratio * fadeIn * 0.72;
      b.flareMat.opacity = ratio * fadeIn * 0.60;

      // Keep pillar razor-sharp and tight — narrows cleanly as strike dissipates
      const pillarPulse = (0.88 + Math.sin(b.age * 32) * 0.08) * (0.35 + ratio * 0.65);
      b.outerPillar.scale.set(pillarPulse, 1, pillarPulse);
      b.outerPillar.rotation.y += dt * 4.2;
      b.innerCore.scale.set(pillarPulse, 1, pillarPulse);
      b.groundFlare.scale.setScalar(0.85 + (1 - ratio) * 0.75);

      if (b.vortexMat?.uniforms) {
        b.vortexMat.uniforms.uTime.value += dt;
        b.vortexMat.uniforms.uAlpha.value = Math.min(1, b.age * 5) * ratio;
      }
      if (b.skyVortex) {
        const vScale = 0.85 + (1 - ratio) * 0.35;
        b.skyVortex.scale.setScalar(vScale);
      }

      if (b.age >= b.duration) {
        this.rendererObj.scene.remove(b.mesh);
        const disposedMats = new Set();
        b.mesh.traverse((ch) => {
          if (ch.isMesh) {
            ch.geometry?.dispose();
            if (ch.material && !disposedMats.has(ch.material)) {
              disposedMats.add(ch.material);
              ch.material.dispose?.();
            }
          }
        });
        this.activeBeams.splice(i, 1);
      }
    }

    // 3D Hex-Grid Fresnel Iron Shield Domes
    for (let i = this.activeShieldDomes.length - 1; i >= 0; i--) {
      const s = this.activeShieldDomes[i];
      s.age += dt;
      s.mesh.rotation.y += dt * 0.35;
      const fadeOut = s.age > s.duration - 1.5 ? Math.max(0, (s.duration - s.age) / 1.5) : 1.0;
      if (s.mat?.uniforms) {
        s.mat.uniforms.uTime.value += dt;
        s.mat.uniforms.uAlpha.value = fadeOut;
      }
      if (s.baseRingMat) {
        s.baseRingMat.opacity = 0.68 * fadeOut;
      }
      if (s.age >= s.duration) {
        this.rendererObj.scene.remove(s.mesh);
        s.mesh.traverse((ch) => {
          if (ch.isMesh) {
            ch.geometry?.dispose();
            ch.material?.dispose();
          }
        });
        this.activeShieldDomes.splice(i, 1);
      }
    }

    // 3D Recon Drones
    for (let i = this.activeDrones.length - 1; i >= 0; i--) {
      const d = this.activeDrones[i];
      d.age += dt;
      const p = Math.min(1, d.age / d.duration);
      const nx = d.sx + (d.ex - d.sx) * p;
      const nz = d.sz + (d.ez - d.sz) * p;
      d.mesh.position.set(nx, this.sim.world.getHeightAt(nx, nz) + 15, nz);
      d.mesh.rotation.y += dt * 1.4;
      if (d.rotors) {
        for (const r of d.rotors) r.rotation.y += dt * 32;
      }
      if (d.scanMat?.uniforms?.uTime) {
        d.scanMat.uniforms.uTime.value += dt;
      }
      if (d.age >= d.duration) {
        this.rendererObj.scene.remove(d.mesh);
        const disposedMats = new Set();
        d.mesh.traverse((ch) => {
          if (ch.isMesh) {
            ch.geometry?.dispose();
            if (ch.material && !disposedMats.has(ch.material)) {
              disposedMats.add(ch.material);
              ch.material.dispose?.();
            }
          }
        });
        this.activeDrones.splice(i, 1);
      }
    }
  }

  updateRankChip() {
    const chip = document.getElementById('hud-rank-chip');
    if (chip) {
      const pts = this.state.upgradePoints > 0 ? ` • ${this.state.upgradePoints}PT` : '';
      chip.textContent = `R${this.state.rank} • ${this.state.xp}XP${pts}`;
    }
  }

  renderSidebarAbilities(container) {
    if (!container) return;
    if (container.children.length !== Object.keys(this.abilities).length) {
      container.innerHTML = '';
      for (const ab of Object.values(this.abilities)) {
        const btn = document.createElement('button');
        btn.dataset.abilityId = ab.id;
        btn.innerHTML = `<span class="ab-name"></span><span class="ab-cd" style="font-family:var(--font-mono)"></span>`;
        btn.addEventListener('click', () => {
          audioEngine.unlock();
          const cur = this.abilities[ab.id];
          if (!cur || cur.remaining > 0) return;
          const picked = this.hud.controls.pendingSpecialType === ab.id;
          this.hud.controls.setPendingSpecial(picked ? null : ab.id);
          if (!picked) this.hud.pushToast('sw_pick_target', 'good');
          this.renderSidebarAbilities(container);
        });
        container.appendChild(btn);
      }
    }
    for (const btn of container.children) {
      const ab = this.abilities[btn.dataset.abilityId];
      if (!ab) continue;
      const ready = ab.remaining <= 0;
      const picked = this.hud.controls.pendingSpecialType === ab.id;
      btn.className = `ability-btn ${ready ? 'ready' : 'locked'} ${picked ? 'active' : ''}`;
      btn.querySelector('.ab-name').textContent = t('sw_' + ab.id);
      const cdEl = btn.querySelector('.ab-cd');
      cdEl.style.color = ready ? 'var(--uv-green)' : 'var(--gold)';
      cdEl.textContent = ready ? 'READY' : Math.ceil(ab.remaining) + 's';
    }
  }

  renderCampaignModal(titleEl, bodyEl) {
    titleEl.textContent = t('campaign_title');
    bodyEl.innerHTML = `
      <div class="v-list">
        ${CAMPAIGN_MISSIONS.map((m) => {
          const unlocked = m.id <= this.state.highestCampaignCleared + 1;
          const cleared = m.id <= this.state.highestCampaignCleared;
          const title = document.documentElement.lang === 'en' ? m.titleEn : m.titleHu;
          return `
            <div class="v-item">
              <div class="v-item-info">
                <div class="v-item-title">${title} ${m.boss ? `<span style="color:var(--alert-red)">[${t('mission_boss')}]</span>` : ''}</div>
                <div class="v-item-desc">${m.mode} • ${t('time_' + m.timeOfDay)} / ${t('weather_' + m.weather)} • +${m.xpReward} XP ${cleared ? '• ✓ ' + t('mission_completed') : ''}</div>
              </div>
              <button class="hud-btn ${unlocked ? 'green active' : 'disabled'}" ${!unlocked ? 'disabled' : ''} data-mission="${m.id}">
                ${unlocked ? t('mission_launch') : t('mission_locked')}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    bodyEl.querySelectorAll('[data-mission]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.mission);
        this.hud.closeModal();
        this.startCampaignMission(id);
      });
    });
  }

  renderCommandModal(titleEl, bodyEl, activeTab = 'quests') {
    titleEl.textContent = t('command_title');
    const reqXp = this.xpForNextRank(this.state.rank);
    const team = this.sim.teams[this.sim.playerFaction];
    const battlePts = Math.floor((team?.battleUpgradesEarned || 0) / 2);

    bodyEl.innerHTML = `
      <div class="panel-block">
        <div class="option-row" style="justify-content:space-between">
          <strong>${t('rank_label')} ${this.state.rank}/50 • ${this.state.xp}/${reqXp} XP</strong>
          <span style="color:var(--uv-green);font-family:var(--font-mono)">${t('up_points')}: ${this.state.upgradePoints} | ${t('battle_pts')}: ${battlePts}</span>
        </div>
        <div class="option-row">
          <button class="hud-btn ${activeTab === 'quests' ? 'active' : ''}" data-cmd-tab="quests">${t('tab_quests')}</button>
          <button class="hud-btn ${activeTab === 'upgrades' ? 'active' : ''}" data-cmd-tab="upgrades">${t('tab_upgrades')}</button>
          <button class="hud-btn ${activeTab === 'cloud' ? 'active' : ''}" data-cmd-tab="cloud">${t('tab_cloud')}</button>
        </div>
      </div>
      <div id="cmd-tab-content"></div>
    `;

    const slot = document.getElementById('cmd-tab-content');
    if (activeTab === 'quests') {
      slot.innerHTML = `<div class="v-list">${this.state.quests.map((q) => {
        const qTitle = document.documentElement.lang === 'en' ? q.titleEn : q.titleHu;
        const done = q.progress >= q.goal;
        return `
          <div class="v-item">
            <div class="v-item-info">
              <div class="v-item-title">${qTitle}</div>
              <div class="v-item-desc">${t('quest_' + q.scope)} • ${q.progress}/${q.goal} • +${q.xp} XP, +${q.pts} PT</div>
            </div>
            <button class="hud-btn ${q.claimed ? '' : done ? 'green active' : 'disabled'}" data-claim-q="${q.id}" ${(!done || q.claimed) ? 'disabled' : ''}>
              ${q.claimed ? t('quest_claimed') : t('quest_claim')}
            </button>
          </div>
        `;
      }).join('')}</div>`;
      slot.querySelectorAll('[data-claim-q]').forEach((b) => {
        b.addEventListener('click', () => {
          this.claimQuest(b.dataset.claimQ);
          this.renderCommandModal(titleEl, bodyEl, 'quests');
        });
      });
    } else if (activeTab === 'upgrades') {
      slot.innerHTML = Object.values(FACTIONS).map((f) => {
        const tree = this.state.factionTrees[f.id];
        return `
          <div class="panel-block" style="margin-bottom:8px;border-color:${f.colorHex}">
            <strong style="color:${f.colorHex}">${t(f.nameKey)}</strong>
            <div class="v-list">
              ${UPGRADE_BRANCHES.map((br) => {
                const lvl = tree[br] || 0;
                return `
                  <div class="v-item">
                    <div class="v-item-info">
                      <div class="v-item-title">${t('upg_' + br)} (Lv ${lvl}/3)</div>
                      <div class="v-item-desc">${'■'.repeat(lvl)}${'□'.repeat(3 - lvl)}</div>
                    </div>
                    <div class="option-row">
                      <button class="hud-btn ${lvl < 3 && this.state.upgradePoints > 0 ? 'green' : 'disabled'}" data-upg-f="${f.id}" data-upg-b="${br}" data-upg-battle="0" ${lvl >= 3 ? 'disabled' : ''}>
                        ${lvl >= 3 ? t('upg_max') : t('upg_buy')}
                      </button>
                      ${f.id === this.sim.playerFaction && lvl < 3 ? `<button class="hud-btn gold" data-upg-f="${f.id}" data-upg-b="${br}" data-upg-battle="1">Battle UP (2)</button>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }).join('');
      slot.querySelectorAll('[data-upg-f]').forEach((b) => {
        b.addEventListener('click', () => {
          this.purchaseUpgrade(b.dataset.upgF, b.dataset.upgB, b.dataset.upgBattle === '1');
          this.renderCommandModal(titleEl, bodyEl, 'upgrades');
        });
      });
    } else {
      slot.innerHTML = `
        <div class="panel-block">
          <div class="v-item-desc">${this.cloudStatusMsg || t('cloud_not_configured')}</div>
          <div class="option-row">
            <button id="btn-cloud-sync" class="hud-btn active">${t('cloud_sync_btn')}</button>
          </div>
        </div>
      `;
      document.getElementById('btn-cloud-sync').addEventListener('click', async () => {
        await this.syncCloudProgress(window.__VASFRONT_CONFIG__?.firebaseDbUrl || '[TÖLTENDŐ]');
        this.renderCommandModal(titleEl, bodyEl, 'cloud');
      });
    }

    bodyEl.querySelectorAll('[data-cmd-tab]').forEach((b) => {
      b.addEventListener('click', () => this.renderCommandModal(titleEl, bodyEl, b.dataset.cmdTab));
    });
  }
}
