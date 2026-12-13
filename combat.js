// Vasfront (alfa) 1.0 — Core RTS + FPS Combat, Economy & ObjectPool Simulation
import { FACTIONS, BUILDINGS, UNITS, HALF_WORLD } from './config.js';
import { audioEngine } from './audio.js';
import { nativeBridge } from './nativeBridge.js';

export class VasfrontSimulation {
  constructor(world, entities, callbacks = {}) {
    this.world = world;
    this.entities = entities;
    this.cb = callbacks;

    this.nextId = 1;
    this.matchTime = 0;
    this.matchActive = false;
    this.matchMode = '1v1v1';
    this.playerFaction = 'iron_red';
    this.activeFactions = [];
    this.difficulty = 1;
    this.fpsUnitId = null;
    this.muzzleFxColorHex = 0xffa726;

    this.teams = {};
    this.buildings = [];
    this.units = [];
    this.projectiles = [];
    this.particles = Array.from({ length: 560 }, () => ({
      alive: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      age: 0, life: 0.5, size: 1, colorHex: 0xffaa00,
      rot: 0, rotSpeed: 0, drag: 1.5, gravity: -6, growRate: 0.9
    }));
    this.particleCursor = 0;

    // External hooks expanded in M2/M3/M4
    this.upgradeModifiersProvider = null;
    this.onUnitKilledHook = null;
    this.onBuildingConstructedHook = null;
    this.onMatchEndedHook = null;
  }

  startMatch({ mode = '1v1v1', playerFaction = 'iron_red', difficulty = 1, customSetup = null } = {}) {
    this.nextId = 1;
    this.matchTime = 0;
    this.matchActive = true;
    this.matchMode = mode;
    this.playerFaction = playerFaction;
    this.difficulty = difficulty;
    this.fpsUnitId = null;
    this.buildings = [];
    this.units = [];
    this.projectiles = [];
    for (const p of this.particles) p.alive = false;

    const allFids = ['iron_red', 'blue_alliance', 'gold_consortium'];
    const enemies = allFids.filter((f) => f !== playerFaction);

    if (mode === '2v2') {
      this.activeFactions = [playerFaction, enemies[0], enemies[1]];
      this.teams = {};
      this.teams[playerFaction] = this._createTeam(playerFaction, 0, 1450);
      this.teams[enemies[0]] = this._createTeam(enemies[0], 0, 1450); // Allied AI
      this.teams[enemies[1]] = this._createTeam(enemies[1], 1, 2000); // Strong Rival Coalition
    } else {
      this.activeFactions = [playerFaction, enemies[0], enemies[1]];
      this.teams = {};
      this.activeFactions.forEach((fid, idx) => {
        this.teams[fid] = this._createTeam(fid, idx, customSetup?.startingCredits || 1350);
      });
    }

    const spawns = this.world.baseSpawns;
    this.activeFactions.forEach((fid, idx) => {
      const sp = spawns[idx % spawns.length];
      this.placeBuilding(fid, 'hq', sp.x, sp.z, false, true);
      this.placeBuilding(fid, 'power', sp.x + 12, sp.z - 4, false, true);
      this.spawnUnit(fid, 'heavy_tank', sp.x - 7, sp.z + 10);
      this.spawnUnit(fid, 'recon', sp.x + 6, sp.z + 11);
      this.spawnUnit(fid, 'infantry_squad', sp.x + 11, sp.z + 5);
      this.spawnUnit(fid, 'harvester', sp.x - 11, sp.z - 6);
    });

    // Select player's starting heavy tank for immediate 1-click BEÜLÉS or RTS orders
    const starterTank = this.units.find((u) => u.faction === playerFaction && u.type === 'heavy_tank');
    if (starterTank) starterTank.selected = true;

    this._recomputePower();
    this.cb.onMatchStarted?.();
  }

  _createTeam(fid, teamGroup, credits) {
    return {
      faction: fid,
      teamGroup,
      credits,
      powerGenerated: 0,
      powerUsed: 0,
      powerRatio: 1,
      buildingQueue: [],
      unitQueue: [],
      battleUpgradesEarned: 0,
      defeated: false
    };
  }

  getFactionModifiers(fid) {
    const base = FACTIONS[fid]?.bonuses || { armor: 1, damage: 1, speed: 1, economy: 1 };
    const extra = this.upgradeModifiersProvider ? this.upgradeModifiersProvider(fid) : null;
    return {
      armor: base.armor * (extra?.armor || 1),
      damage: base.damage * (extra?.damage || 1),
      speed: base.speed * (extra?.speed || 1),
      economy: base.economy * (extra?.economy || 1),
      defense: extra?.defense || 1
    };
  }

  getUnitSpeedMult(fid) {
    return this.getFactionModifiers(fid).speed;
  }

  getFactionHQ(fid) {
    return this.buildings.find((b) => b.alive && b.faction === fid && b.type === 'hq');
  }

  hasBuilding(fid, type) {
    return this.buildings.some((b) => b.alive && b.faction === fid && b.type === type);
  }

  canPlacePlayerBuilding(type, x, z) {
    const def = BUILDINGS[type];
    if (!def) return false;
    const pf = this.playerFaction;
    if (def.requires && !this.hasBuilding(pf, def.requires)) return false;
    // Must build within 42 units of a friendly building
    const nearFriendly = this.buildings.some(
      (b) => b.alive && b.faction === pf && Math.hypot(b.x - x, b.z - z) < 42
    );
    if (!nearFriendly) return false;
    return this.world.canPlaceBuilding(x, z, def.radius, this.buildings);
  }

  placePlayerBuilding(type, x, z) {
    const def = BUILDINGS[type];
    const team = this.teams[this.playerFaction];
    if (!def || !team) return false;
    if (def.requires && !this.hasBuilding(this.playerFaction, def.requires)) {
      this.cb.onToast?.('msg_need_' + def.requires, 'warn');
      return false;
    }
    if (team.credits < def.cost) {
      this.cb.onToast?.('msg_need_credits', 'warn');
      return false;
    }
    if (!this.canPlacePlayerBuilding(type, x, z)) {
      this.cb.onToast?.('msg_place_invalid', 'warn');
      return false;
    }
    return this.placeBuilding(this.playerFaction, type, x, z, true, false);
  }

  placeBuilding(fid, type, x, z, spendCredits = true, instant = false) {
    const def = BUILDINGS[type];
    const team = this.teams[fid];
    if (!def || !team) return false;
    if (spendCredits) {
      if (team.credits < def.cost) return false;
      team.credits -= def.cost;
    }
    const mod = this.getFactionModifiers(fid);
    const maxHp = Math.round(def.maxHp * (type === 'tesla' ? mod.defense : mod.armor));
    const b = {
      id: this.nextId++,
      kind: 'building',
      faction: fid,
      teamGroup: team.teamGroup,
      type,
      x,
      z,
      radius: def.radius,
      hp: maxHp,
      maxHp,
      powerDelta: def.powerDelta,
      range: def.range || 0,
      damage: Math.round((def.damage || 0) * mod.defense),
      fireRate: def.fireRate || 0,
      cooldown: 0,
      powered: true,
      shieldTimer: 0,
      alive: true
    };
    this.buildings.push(b);
    this._recomputePower();

    if (def.spawnsHarvester) {
      this.spawnUnit(fid, 'harvester', x + 4.5, z + 5.5);
    }
    if (!instant && fid === this.playerFaction) {
      audioEngine.playUi('build');
      nativeBridge.vibrate('build');
      this.cb.onBuilt?.(def.nameKey);
    }
    this.onBuildingConstructedHook?.(b);
    return b;
  }

  queueUnit(fid, type) {
    const def = UNITS[type];
    const team = this.teams[fid];
    if (!def || !team) return false;
    if (!this.hasBuilding(fid, 'factory')) {
      if (fid === this.playerFaction) this.cb.onToast?.('msg_need_factory', 'warn');
      return false;
    }
    if (team.credits < def.cost) {
      if (fid === this.playerFaction) this.cb.onToast?.('msg_need_credits', 'warn');
      return false;
    }
    if (team.unitQueue.length >= 5) return false;
    team.credits -= def.cost;
    team.unitQueue.push({
      type,
      progress: 0,
      duration: def.buildTime
    });
    if (fid === this.playerFaction) audioEngine.playUi('click');
    return true;
  }

  spawnUnit(fid, type, x, z) {
    const def = UNITS[type];
    const team = this.teams[fid];
    if (!def || !team) return null;
    const mod = this.getFactionModifiers(fid);
    const maxHp = Math.round(def.maxHp * mod.armor);
    const u = {
      id: this.nextId++,
      kind: 'unit',
      faction: fid,
      teamGroup: team.teamGroup,
      type,
      x: Math.max(-HALF_WORLD + 6, Math.min(HALF_WORLD - 6, x)),
      z: Math.max(-HALF_WORLD + 6, Math.min(HALF_WORLD - 6, z)),
      yaw: Math.random() * Math.PI * 2,
      turretYaw: 0,
      speed: def.speed,
      speedNow: 0,
      range: def.range,
      damage: Math.round(def.damage * mod.damage),
      splash: def.splash,
      fireRate: def.fireRate,
      projectileSpeed: def.projectileSpeed,
      projectileType: def.projectileType,
      isAir: def.isAir,
      altitude: def.altitude || 0,
      radius: def.radius,
      hp: maxHp,
      maxHp,
      cooldown: 0,
      recoilOffset: 0,
      selected: false,
      combatPlayable: def.combatPlayable,
      orderType: 'idle',
      targetPos: null,
      targetUnitId: null,
      // Harvester state
      cargo: 0,
      carryCapacity: def.carryCapacity || 0,
      harvesterState: 'to_ore',
      // Infantry / FPS ammo
      ammo: def.magSize || 0,
      magSize: def.magSize || 0,
      // M2 Veterancy & Tactical buffs
      xp: 0,
      stars: 0,
      shieldTimer: 0,
      markedTimer: 0,
      alive: true
    };
    u.turretYaw = u.yaw;
    this.units.push(u);
    return u;
  }

  _recomputePower() {
    for (const team of Object.values(this.teams)) {
      team.powerGenerated = 0;
      team.powerUsed = 0;
    }
    for (const b of this.buildings) {
      if (!b.alive) continue;
      const team = this.teams[b.faction];
      if (!team) continue;
      if (b.powerDelta >= 0) team.powerGenerated += b.powerDelta;
      else team.powerUsed += -b.powerDelta;
    }
    for (const team of Object.values(this.teams)) {
      team.powerRatio = team.powerUsed === 0 ? 1.5 : team.powerGenerated / team.powerUsed;
    }
    for (const b of this.buildings) {
      if (!b.alive) continue;
      const team = this.teams[b.faction];
      b.powered = team ? team.powerRatio >= 1.0 : true;
    }
  }

  selectUnit(unitId, additive = false) {
    for (const u of this.units) {
      if (!additive) u.selected = false;
      if (u.id === unitId && u.faction === this.playerFaction) u.selected = true;
    }
  }

  selectAllCombatUnits() {
    for (const u of this.units) {
      u.selected = u.alive && u.faction === this.playerFaction && u.combatPlayable;
    }
  }

  getPrimarySelectedCombatUnit() {
    const sel = this.units.find((u) => u.alive && u.selected && u.faction === this.playerFaction && u.combatPlayable);
    if (sel) return sel;
    return this.units.find((u) => u.alive && u.faction === this.playerFaction && u.combatPlayable) || null;
  }

  findUnitNear(x, z, maxDist, factionFilter = null) {
    let best = null;
    let bestD = maxDist;
    for (const u of this.units) {
      if (!u.alive) continue;
      if (factionFilter && u.faction !== factionFilter) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }
    return best;
  }

  findNearestEnemy(x, z, myTeamGroup, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const u of this.units) {
      if (!u.alive || u.teamGroup === myTeamGroup) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }
    for (const b of this.buildings) {
      if (!b.alive || b.teamGroup === myTeamGroup) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  findPriorityEnemyStructure(x, z, myTeamGroup) {
    let best = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (!b.alive || b.teamGroup === myTeamGroup) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  fireFpsUnit(unit, aimPitch = 0) {
    if (!unit || !unit.alive || unit.cooldown > 0 || !unit.projectileType) return false;
    const speedFactor = unit.stars >= 2 ? 0.85 : 1.0;
    unit.cooldown = unit.fireRate * speedFactor;
    unit.recoilOffset = unit.projectileType === 'bullet' ? 0.25 : 0.65;

    if (unit.magSize > 0) {
      unit.ammo = Math.max(0, (unit.ammo ?? unit.magSize) - 1);
      if (unit.ammo <= 0) {
        unit.ammo = unit.magSize;
        unit.cooldown = Math.max(unit.cooldown, 0.55);
      }
    }

    const gy = this.world.getHeightAt(unit.x, unit.z);
    const startY = unit.isAir ? gy + unit.altitude : unit.type === 'infantry_squad' ? gy + 1.56 : gy + 1.55;
    const dx = Math.sin(unit.turretYaw) * Math.cos(aimPitch);
    const dy = Math.sin(aimPitch);
    const dz = Math.cos(unit.turretYaw) * Math.cos(aimPitch);

    const vetBonus = 1 + unit.stars * 0.18;
    const dmg = Math.round(unit.damage * 1.25 * vetBonus);
    const isTank = unit.type === 'heavy_tank';
    const customFx = unit.faction === this.playerFaction && this.muzzleFxColorHex !== 0xffa726;
    const projColor = isTank
      ? (customFx ? this.muzzleFxColorHex : 0xffcc66)
      : (unit.faction === this.playerFaction ? this.muzzleFxColorHex : 0xffaa00);

    this.projectiles.push({
      alive: true,
      ownerUnitId: unit.id,
      faction: unit.faction,
      teamGroup: unit.teamGroup,
      type: unit.projectileType,
      x: unit.x + dx * (isTank ? 3.5 : 2.1),
      y: startY + dy * (isTank ? 1.4 : 1.2),
      z: unit.z + dz * (isTank ? 3.5 : 2.1),
      vx: dx * unit.projectileSpeed,
      vy: dy * unit.projectileSpeed,
      vz: dz * unit.projectileSpeed,
      damage: dmg,
      splash: unit.splash,
      age: 0,
      maxAge: 2.2,
      fromFps: true,
      colorHex: projColor
    });

    if (unit.projectileType === 'bullet') {
      this.spawnParticles(unit.x + dx * 3.8, startY - 0.06, unit.z + dz * 3.8, 3, this.muzzleFxColorHex, 0.40, 'spark');
      this.entities.spawnSmoke?.(unit.x + dx * 4.0, startY - 0.06, unit.z + dz * 4.0, 1, 0.35, 0.16);
      this.entities.spawnFlashLight?.(unit.x + dx * 3.2, startY + 0.1, unit.z + dz * 3.2, 0xffaa44, 8, 0.10, 16);
      audioEngine.playAutocannon(unit.x, startY, unit.z);
      nativeBridge.vibrate('hit');
    } else if (isTank) {
      this._spawnTankCannonBlast(unit, dx, dy, dz, startY, true);
      audioEngine.playCannon(unit.x, startY, unit.z, true);
      nativeBridge.vibrate('cannon');
    } else {
      this.spawnParticles(unit.x + dx * 3.1, startY + 0.12, unit.z + dz * 3.1, 8, this.muzzleFxColorHex, 1.15, 'muzzle');
      this.entities.spawnSmoke?.(unit.x + dx * 3.2, startY + 0.1, unit.z + dz * 3.2, 2, 0.72, 0.35);
      this.entities.spawnFlashLight?.(unit.x + dx * 3.2, startY + 0.4, unit.z + dz * 3.2, this.muzzleFxColorHex, 18, 0.20, 32);
      if (unit.projectileType === 'rocket') audioEngine.playRocket(unit.x, startY, unit.z);
      else if (unit.projectileType === 'autocannon') audioEngine.playAutocannon(unit.x, startY, unit.z);
      else audioEngine.playCannon(unit.x, startY, unit.z, true);
      nativeBridge.vibrate(unit.projectileType === 'rocket' ? 'missile' : 'cannon');
    }
    return true;
  }

  _spawnTankCannonBlast(u, dirX, dirY, dirZ, baseY, isFps = false) {
    const mx = u.x + dirX * 3.55;
    const my = baseY + (isFps ? 0.06 : 0.16) + dirY * 0.8;
    const mz = u.z + dirZ * 3.55;
    const customFx = u.faction === this.playerFaction && this.muzzleFxColorHex !== 0xffa726;
    const coreColor = customFx ? 0xfff8ea : 0xfff3cf;
    const outerColor = customFx ? this.muzzleFxColorHex : 0xff7b1c;
    const midColor = customFx ? this.muzzleFxColorHex : 0xffaa38;

    // Blazing horizontal multi-stage cannon blast plume along barrel axis
    for (let s = 0; s < 5; s++) {
      const forwardDist = s * 0.78;
      const blastCol = s === 0 ? coreColor : s <= 2 ? midColor : outerColor;
      const count = s === 0 ? 4 : 2;
      const scale = 1.48 - s * 0.18;
      for (let c = 0; c < count; c++) {
        const p = this.particles[this.particleCursor];
        this.particleCursor = (this.particleCursor + 1) % this.particles.length;
        p.alive = true;
        p.age = 0;
        p.colorHex = blastCol;
        p.rot = Math.random() * Math.PI * 2;
        p.rotSpeed = (Math.random() - 0.5) * 4.2;
        const spread = 0.26 * scale;
        p.x = mx + dirX * forwardDist + (Math.random() - 0.5) * spread;
        p.y = my + dirY * forwardDist * 0.55 + (Math.random() - 0.5) * spread * 0.65;
        p.z = mz + dirZ * forwardDist + (Math.random() - 0.5) * spread;
        const fwdSpeed = 16.5 - s * 1.9 + Math.random() * 4.5;
        p.vx = dirX * fwdSpeed + (Math.random() - 0.5) * 2.8;
        p.vy = dirY * fwdSpeed * 0.6 + (Math.random() - 0.2) * 1.4;
        p.vz = dirZ * fwdSpeed + (Math.random() - 0.5) * 2.8;
        p.life = 0.15 + Math.random() * 0.11;
        p.size = (0.95 + Math.random() * 0.55) * scale;
        p.drag = 4.2;
        p.gravity = -1.2;
        p.growRate = 0.88;
      }
    }

    // Horizontal forward blast sparks
    for (let i = 0; i < 6; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      p.alive = true;
      p.age = 0;
      p.colorHex = i % 2 === 0 ? 0xffe49e : outerColor;
      p.rot = Math.random() * Math.PI * 2;
      p.rotSpeed = (Math.random() - 0.5) * 6.0;
      p.x = mx + (Math.random() - 0.5) * 0.3;
      p.y = my + (Math.random() - 0.5) * 0.25;
      p.z = mz + (Math.random() - 0.5) * 0.3;
      const sparkSpd = 22 + Math.random() * 14;
      p.vx = dirX * sparkSpd + (Math.random() - 0.5) * 6.0;
      p.vy = dirY * sparkSpd * 0.5 + 1.5 + Math.random() * 4.5;
      p.vz = dirZ * sparkSpd + (Math.random() - 0.5) * 6.0;
      p.life = 0.22 + Math.random() * 0.22;
      p.size = 0.34 + Math.random() * 0.28;
      p.drag = 1.4;
      p.gravity = -14.0;
      p.growRate = -0.30;
    }

    // Billowing dark breech/mantlet & muzzle soot clouds
    this.entities.spawnSmoke?.(u.x + dirX * 1.7, my + 0.22, u.z + dirZ * 1.7, 3, 1.05, 0.58);
    this.entities.spawnSmoke?.(mx + dirX * 1.3, my + 0.14, mz + dirZ * 1.3, 4, 1.25, 0.68);
    // Warm intense muzzle flash PointLight illuminating nearby wet puddles
    this.entities.spawnFlashLight?.(mx + dirX * 1.0, my + 0.4, mz + dirZ * 1.0, 0xff8c22, 28, 0.25, 42);
  }

  spawnOrderPulse(x, z, colorHex) {
    const y = this.world.getHeightAt(x, z);
    this.entities.spawnShockwave(x, y, z, 3.2, colorHex, 0.35);
  }

  spawnParticles(x, y, z, count, colorHex, scale = 1.0, style = 'auto') {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      p.alive = true;
      p.age = 0;
      p.colorHex = colorHex;
      p.rot = Math.random() * Math.PI * 2;
      p.rotSpeed = (Math.random() - 0.5) * 3.4;

      const isMuzzle = style === 'muzzle';
      const isSpark = style === 'spark' || (style === 'auto' && i >= Math.ceil(count * 0.58));

      if (isMuzzle) {
        p.x = x + (Math.random() - 0.5) * 0.45 * scale;
        p.y = y + (Math.random() - 0.5) * 0.35 * scale;
        p.z = z + (Math.random() - 0.5) * 0.45 * scale;
        p.vx = (Math.random() - 0.5) * 8.5 * scale;
        p.vy = (1.2 + Math.random() * 4.5) * scale;
        p.vz = (Math.random() - 0.5) * 8.5 * scale;
        p.life = 0.14 + Math.random() * 0.16;
        p.size = (0.75 + Math.random() * 0.65) * scale;
        p.drag = 3.2;
        p.gravity = -3.0;
        p.growRate = 0.85;
      } else if (isSpark) {
        p.x = x + (Math.random() - 0.5) * 0.6 * scale;
        p.y = y + Math.random() * 0.5 * scale;
        p.z = z + (Math.random() - 0.5) * 0.6 * scale;
        p.vx = (Math.random() - 0.5) * 18.0 * scale;
        p.vy = (5.0 + Math.random() * 11.0) * scale;
        p.vz = (Math.random() - 0.5) * 18.0 * scale;
        p.life = 0.28 + Math.random() * 0.36;
        p.size = (0.45 + Math.random() * 0.55) * scale;
        p.drag = 0.9;
        p.gravity = -19.0;
        p.growRate = -0.25;
      } else {
        // Turbulent buoyant fireball cloud puff (billows upward into mushroom explosions!)
        p.x = x + (Math.random() - 0.5) * 1.1 * scale;
        p.y = y + Math.random() * 0.75 * scale;
        p.z = z + (Math.random() - 0.5) * 1.1 * scale;
        p.vx = (Math.random() - 0.5) * 7.5 * scale;
        p.vy = (2.6 + Math.random() * 6.8) * scale;
        p.vz = (Math.random() - 0.5) * 7.5 * scale;
        p.life = 0.38 + Math.random() * 0.42;
        p.size = (1.2 + Math.random() * 1.15) * scale;
        p.drag = 2.5;
        p.gravity = -2.2;
        p.growRate = 1.25;
      }
    }
  }

  grantUnitXp(unit, baseXp) {
    if (!unit || !unit.alive || unit.stars >= 3) return;
    const mult = unit.id === this.fpsUnitId ? 2.0 : 1.0; // M2: 2x faster veterancy in FPS!
    unit.xp += baseXp * mult;
    const prevStars = unit.stars;
    if (unit.xp >= 300) unit.stars = 3;
    else if (unit.xp >= 160) unit.stars = 2;
    else if (unit.xp >= 65) unit.stars = 1;
    if (unit.stars > prevStars && unit.faction === this.playerFaction) {
      unit.maxHp = Math.round(unit.maxHp * 1.12);
      unit.hp = Math.min(unit.maxHp, unit.hp + 75);
      audioEngine.playUi('build');
      this.cb.onVeterancyUp?.(unit);
    }
  }

  step(dt) {
    if (!this.matchActive) return;
    this.matchTime += dt;

    // 1. Production queues
    for (const [fid, team] of Object.entries(this.teams)) {
      if (team.defeated) continue;
      // Passive base trickle income
      const econMult = this.getFactionModifiers(fid).economy;
      team.credits += 10 * econMult * dt;

      if (team.unitQueue.length > 0) {
        const fac = this.buildings.find((b) => b.alive && b.faction === fid && b.type === 'factory');
        if (fac) {
          const speedMult = team.powerRatio >= 1.0 ? 1.0 : 0.5;
          team.unitQueue[0].progress += dt * speedMult;
          if (team.unitQueue[0].progress >= team.unitQueue[0].duration) {
            const done = team.unitQueue.shift();
            const spawned = this.spawnUnit(fid, done.type, fac.x + (Math.random() - 0.5) * 4, fac.z + 6.5);
            if (fid === this.playerFaction && spawned) {
              audioEngine.playUi('build');
              this.cb.onUnitReady?.(UNITS[done.type].nameKey);
            }
          }
        }
      }
    }

    // 2. Buildings (Tesla defense & buffs)
    for (const b of this.buildings) {
      if (!b.alive) continue;
      if (b.shieldTimer > 0) b.shieldTimer = Math.max(0, b.shieldTimer - dt);
      if (b.type === 'tesla' && b.powered) {
        b.cooldown = Math.max(0, b.cooldown - dt);
        if (b.cooldown <= 0) {
          const target = this.findNearestEnemy(b.x, b.z, b.teamGroup, b.range);
          if (target) {
            b.cooldown = b.fireRate;
            const by = this.world.getHeightAt(b.x, b.z) + 9.45;
            const ty = this.world.getHeightAt(target.x, target.z) + 1.5;
            this.entities.spawnTeslaBolt(b.x, by, b.z, target.x, ty, target.z, 0x66f0ff, 0.34);
            this.spawnParticles(target.x, ty, target.z, 9, 0x38f2ff, 1.05);
            audioEngine.playTesla(b.x, by, b.z);
            this._applyDamage(target, b.damage, b.faction, null);
          }
        }
      }
    }

    // 3. Units AI / Movement / Combat
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.cooldown > 0) u.cooldown = Math.max(0, u.cooldown - dt);
      if (u.recoilOffset > 0) u.recoilOffset = Math.max(0, u.recoilOffset - dt * 2.5);
      if (u.shieldTimer > 0) u.shieldTimer = Math.max(0, u.shieldTimer - dt);
      if (u.markedTimer > 0) u.markedTimer = Math.max(0, u.markedTimer - dt);
      // 3-star self-repair
      if (u.stars >= 3 && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + 12 * dt);
      }

      if (u.type === 'harvester') {
        this._stepHarvester(u, dt);
        continue;
      }

      if (u.id === this.fpsUnitId) {
        continue; // Controlled directly by CameraAndControlSystem
      }

      this._stepCombatUnit(u, dt);
    }

    // 4. Projectiles
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.type === 'shell') p.vy -= 9.5 * dt;

      const gy = this.world.getHeightAt(p.x, p.z);
      let hitEntity = null;
      for (const u of this.units) {
        if (!u.alive || u.teamGroup === p.teamGroup) continue;
        const uy = u.isAir ? this.world.getHeightAt(u.x, u.z) + u.altitude : this.world.getHeightAt(u.x, u.z) + 1.0;
        if (Math.hypot(u.x - p.x, u.z - p.z) < u.radius + 1.2 && Math.abs(uy - p.y) < 3.6) {
          hitEntity = u;
          break;
        }
      }
      if (!hitEntity) {
        for (const b of this.buildings) {
          if (!b.alive || b.teamGroup === p.teamGroup) continue;
          if (Math.hypot(b.x - p.x, b.z - p.z) < b.radius + 1.0 && p.y < gy + 6.5) {
            hitEntity = b;
            break;
          }
        }
      }

      if (hitEntity || p.y <= gy + 0.1 || p.age >= p.maxAge) {
        p.alive = false;
        const owner = this.units.find((u) => u.id === p.ownerUnitId);
        if (hitEntity) {
          this._applyDamage(hitEntity, p.damage, p.faction, owner);
        }
        if (p.splash > 0) {
          for (const u of this.units) {
            if (!u.alive || u.teamGroup === p.teamGroup || u === hitEntity) continue;
            const d = Math.hypot(u.x - p.x, u.z - p.z);
            if (d < p.splash) this._applyDamage(u, p.damage * 0.45, p.faction, owner);
          }
        }
        const iy = Math.max(gy + 0.5, p.y);
        this.spawnParticles(p.x, iy, p.z, 12, p.colorHex || 0xff7722, 1.08);
        this.entities.spawnSmoke?.(p.x, iy + 0.25, p.z, 4, 1.05, 0.72);
        this.entities.spawnFlashLight?.(p.x, iy + 0.6, p.z, 0xff8822, 12, 0.24, 24);
        if (p.splash > 0) {
          this.entities.spawnShockwave(p.x, gy, p.z, Math.min(7.5, p.splash * 0.85), p.colorHex || 0xff8833, 0.32);
        }
        if (p.fromFps && hitEntity) nativeBridge.vibrate('hit');
      }
    }

    // 5. Particles (buoyant fireballs + ballistic sparks with aerodynamic drag)
    for (const fx of this.particles) {
      if (!fx.alive) continue;
      fx.age += dt;
      if (fx.age >= fx.life) {
        fx.alive = false;
        continue;
      }
      const dragFactor = Math.max(0.25, 1 - (fx.drag || 1.2) * dt);
      fx.vx *= dragFactor;
      fx.vz *= dragFactor;
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
      fx.z += fx.vz * dt;
      fx.vy += (fx.gravity !== undefined ? fx.gravity : -12) * dt;
    }

    // Cleanup dead arrays periodically
    if (this.projectiles.length > 160) {
      this.projectiles = this.projectiles.filter((p) => p.alive);
    }

    this._checkVictoryConditions();
  }

  _stepHarvester(u, dt) {
    const ref = this.buildings.find((b) => b.alive && b.faction === u.faction && b.type === 'refinery')
      || this.getFactionHQ(u.faction);
    if (!ref) return;

    const econMult = this.getFactionModifiers(u.faction).economy;
    if (u.harvesterState === 'to_ore') {
      const ore = this.world.getNearestOreField(u.x, u.z);
      if (!ore) return;
      const d = this._moveTowards(u, ore.x, ore.z, dt);
      if (d < 4.5) {
        const res = this.world.mineNearestOre(u.x, u.z, u.carryCapacity);
        u.cargo = Math.round(res.amount * econMult);
        u.harvesterState = 'returning';
      }
    } else {
      const d = this._moveTowards(u, ref.x, ref.z + 3.5, dt);
      if (d < 5.5) {
        if (u.cargo > 0 && this.teams[u.faction]) {
          this.teams[u.faction].credits += u.cargo;
          if (u.faction === this.playerFaction) {
            this.cb.onOreDeposited?.(u.cargo);
          }
          u.cargo = 0;
        }
        u.harvesterState = 'to_ore';
      }
    }
  }

  _stepCombatUnit(u, dt) {
    let target = null;
    if (u.targetUnitId) {
      target = this.units.find((x) => x.id === u.targetUnitId && x.alive)
        || this.buildings.find((x) => x.id === u.targetUnitId && x.alive);
      if (!target) u.targetUnitId = null;
    }

    if (!target) {
      target = this.findNearestEnemy(u.x, u.z, u.teamGroup, u.range + 14);
    }

    if (target) {
      const dist = Math.hypot(target.x - u.x, target.z - u.z);
      const aimAngle = Math.atan2(target.x - u.x, target.z - u.z);
      u.turretYaw = aimAngle;

      if (dist <= u.range) {
        u.speedNow = 0;
        if (u.cooldown <= 0) {
          this._aiFire(u, target);
        }
        return;
      } else if (u.orderType !== 'hold') {
        this._moveTowards(u, target.x, target.z, dt);
        return;
      }
    }

    if (u.targetPos) {
      const d = this._moveTowards(u, u.targetPos.x, u.targetPos.z, dt);
      u.turretYaw = u.yaw;
      if (d < 3.2) {
        u.targetPos = null;
        u.orderType = 'idle';
        u.speedNow = 0;
      }
    } else {
      u.speedNow = 0;
    }
  }

  _moveTowards(u, tx, tz, dt) {
    const dx = tx - u.x;
    const dz = tz - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return dist;

    u.yaw = Math.atan2(dx, dz);
    const spd = u.speed * this.getUnitSpeedMult(u.faction);
    u.speedNow = spd;

    // Gentle separation from nearby units
    let sepX = 0;
    let sepZ = 0;
    for (const other of this.units) {
      if (!other.alive || other === u || other.isAir !== u.isAir) continue;
      const sx = u.x - other.x;
      const sz = u.z - other.z;
      const sd = Math.hypot(sx, sz);
      const minD = u.radius + other.radius + 0.6;
      if (sd > 0.01 && sd < minD) {
        sepX += (sx / sd) * (minD - sd) * 2.0;
        sepZ += (sz / sd) * (minD - sd) * 2.0;
      }
    }

    u.x = Math.max(-HALF_WORLD + 6, Math.min(HALF_WORLD - 6, u.x + ((dx / dist) * spd + sepX) * dt));
    u.z = Math.max(-HALF_WORLD + 6, Math.min(HALF_WORLD - 6, u.z + ((dz / dist) * spd + sepZ) * dt));
    return dist;
  }

  _aiFire(u, target) {
    const speedFactor = u.stars >= 2 ? 0.85 : 1.0;
    u.cooldown = u.fireRate * speedFactor;
    u.recoilOffset = 0.55;

    const gy = this.world.getHeightAt(u.x, u.z);
    const sy = (u.isAir ? gy + u.altitude : gy + 1.45);
    const ty = (target.isAir ? this.world.getHeightAt(target.x, target.z) + target.altitude : this.world.getHeightAt(target.x, target.z) + 1.1);

    const dx = target.x - u.x;
    const dy = ty - sy;
    const dz = target.z - u.z;
    const len = Math.max(0.1, Math.hypot(dx, dy, dz));
    const dirX = dx / len;
    const dirY = dy / len;
    const dirZ = dz / len;

    const vetBonus = 1 + u.stars * 0.16;
    const isTank = u.type === 'heavy_tank';
    const customFx = u.faction === this.playerFaction && this.muzzleFxColorHex !== 0xffa726;
    const tracerColor = isTank
      ? (customFx ? this.muzzleFxColorHex : 0xffcc66)
      : (u.faction === this.playerFaction ? this.muzzleFxColorHex : FACTIONS[u.faction].colorInt);

    this.projectiles.push({
      alive: true,
      ownerUnitId: u.id,
      faction: u.faction,
      teamGroup: u.teamGroup,
      type: u.projectileType,
      x: u.x + dirX * (isTank ? 3.5 : 2.0),
      y: sy,
      z: u.z + dirZ * (isTank ? 3.5 : 2.0),
      vx: dirX * u.projectileSpeed,
      vy: dirY * u.projectileSpeed + (u.projectileType === 'shell' ? 2.8 : 0),
      vz: dirZ * u.projectileSpeed,
      damage: Math.round(u.damage * vetBonus),
      splash: u.splash,
      age: 0,
      maxAge: 2.2,
      fromFps: false,
      colorHex: tracerColor
    });

    if (isTank) {
      this._spawnTankCannonBlast(u, dirX, dirY, dirZ, sy, false);
    } else {
      this.spawnParticles(u.x + dirX * 2.5, sy + 0.12, u.z + dirZ * 2.5, 5, 0xffaa33, 0.82, 'muzzle');
      this.entities.spawnSmoke?.(u.x + dirX * 2.6, sy + 0.10, u.z + dirZ * 2.6, 1, 0.52, 0.24);
      this.entities.spawnFlashLight?.(u.x + dirX * 2.5, sy + 0.4, u.z + dirZ * 2.5, 0xff9933, 9, 0.14, 20);
    }

    if (u.projectileType === 'rocket') audioEngine.playRocket(u.x, sy, u.z);
    else if (u.projectileType === 'autocannon' || u.projectileType === 'bullet') audioEngine.playAutocannon(u.x, sy, u.z);
    else audioEngine.playCannon(u.x, sy, u.z, false);
  }

  _applyDamage(target, amount, attackerFaction, attackerUnit) {
    if (!target || !target.alive || target.shieldTimer > 0) return;
    const mult = target.markedTimer > 0 ? 1.15 : 1.0;
    target.hp -= amount * mult;

    if (attackerUnit) {
      this.grantUnitXp(attackerUnit, 14);
    }

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      const gy = this.world.getHeightAt(target.x, target.z);
      const isBld = target.kind === 'building';
      // Multi-stage UE5 mushroom explosion: incandescent yellow-white core + rolling fiery orange cloud + hot sparks + backlit dark smoke plume
      this.spawnParticles(target.x, gy + 1.4, target.z, isBld ? 24 : 14, 0xff6814, isBld ? 1.95 : 1.38);
      this.spawnParticles(target.x, gy + 2.3, target.z, isBld ? 12 : 7, 0xfff0a0, isBld ? 1.35 : 0.95);
      this.spawnParticles(target.x, gy + 1.8, target.z, isBld ? 14 : 9, 0xffaa28, isBld ? 1.55 : 1.15, 'spark');
      this.entities.spawnSmoke?.(target.x, gy + 1.5, target.z, isBld ? 16 : 10, isBld ? 2.15 : 1.45, 1.0);
      this.entities.spawnFlashLight?.(target.x, gy + 2.8, target.z, 0xff7722, isBld ? 26 : 18, 0.48, 42);
      this.entities.spawnShockwave(target.x, gy, target.z, isBld ? 14 : 7.5, 0xff7722, 0.58);
      this.world.addCrater(target.x, target.z, isBld ? 1.85 : 1.08);
      audioEngine.playExplosion(target.x, gy + 2, target.z, isBld ? 1.4 : 1.0);
      if (target.faction === this.playerFaction) {
        nativeBridge.vibrate('explosion');
      }

      if (attackerUnit) {
        this.grantUnitXp(attackerUnit, 45);
      }
      if (this.teams[attackerFaction]) {
        this.teams[attackerFaction].credits += target.kind === 'building' ? 120 : 45;
        this.teams[attackerFaction].battleUpgradesEarned += 1;
      }

      if (target.kind === 'building') {
        this._recomputePower();
      }
      this.onUnitKilledHook?.(target, attackerFaction, attackerUnit);
    }
  }

  _checkVictoryConditions() {
    if (!this.matchActive) return;
    for (const fid of this.activeFactions) {
      const team = this.teams[fid];
      if (!team || team.defeated) continue;
      const hasStructures = this.buildings.some((b) => b.alive && b.faction === fid);
      if (!hasStructures) {
        team.defeated = true;
      }
    }

    const playerTeam = this.teams[this.playerFaction];
    if (playerTeam?.defeated) {
      this.matchActive = false;
      this.onMatchEndedHook?.(false);
      this.cb.onMatchEnd?.(false);
      return;
    }

    const aliveEnemyTeams = Object.values(this.teams).filter(
      (tm) => !tm.defeated && tm.teamGroup !== playerTeam.teamGroup
    );
    if (aliveEnemyTeams.length === 0) {
      this.matchActive = false;
      this.onMatchEndedHook?.(true);
      this.cb.onMatchEnd?.(true);
    }
  }
}
