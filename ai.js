// Vasfront (alfa) 1.0 — 3 Distinct Faction AI Commanders + Friendly FPS Autopilot AI
import { FACTIONS, BUILDINGS } from './config.js';

export class CommanderAI {
  constructor(sim) {
    this.sim = sim;
    this.timers = {};
    this.waveCounters = {};
  }

  reset() {
    this.timers = {};
    this.waveCounters = {};
  }

  update(dt) {
    // 1. Friendly Autopilot AI when Player is driving in FPS mode!
    if (this.sim.fpsUnitId) {
      this._updateFriendlyAutopilot(dt);
    }

    // 2. Rival & Allied AI Factions
    for (const fid of this.sim.activeFactions) {
      if (fid === this.sim.playerFaction) continue;
      const team = this.sim.teams[fid];
      if (!team || team.defeated) continue;

      this.timers[fid] = (this.timers[fid] || 0) + dt;
      if (this.timers[fid] < 2.2) continue;
      this.timers[fid] = 0;

      this._runFactionDoctrine(fid, team);
    }
  }

  _updateFriendlyAutopilot(dt) {
    this.timers._friendly = (this.timers._friendly || 0) + dt;
    if (this.timers._friendly < 1.2) return;
    this.timers._friendly = 0;

    const pf = this.sim.playerFaction;
    const hq = this.sim.getFactionHQ(pf);
    const fpsUnit = this.sim.units.find((u) => u.id === this.sim.fpsUnitId && u.alive);

    for (const u of this.sim.units) {
      if (!u.alive || u.faction !== pf || u.id === this.sim.fpsUnitId || u.type === 'harvester') continue;
      if (u.orderType === 'idle' || !u.targetPos) {
        // Defend base or support near FPS player!
        const nearestThreat = this.sim.findNearestEnemy(u.x, u.z, u.teamGroup, 42);
        if (nearestThreat) {
          u.orderType = 'attack_move';
          u.targetPos = { x: nearestThreat.x, z: nearestThreat.z };
        } else if (fpsUnit && Math.hypot(u.x - fpsUnit.x, u.z - fpsUnit.z) > 26) {
          u.orderType = 'attack_move';
          u.targetPos = { x: fpsUnit.x + (Math.random() - 0.5) * 14, z: fpsUnit.z + (Math.random() - 0.5) * 14 };
        } else if (hq) {
          u.orderType = 'move';
          u.targetPos = { x: hq.x + (Math.random() - 0.5) * 22, z: hq.z + (Math.random() - 0.5) * 22 };
        }
      }
    }
  }

  _runFactionDoctrine(fid, team) {
    const hq = this.sim.getFactionHQ(fid);
    if (!hq) return;

    const style = FACTIONS[fid]?.aiStyle || 'armored_blitz';
    const blds = this.sim.buildings.filter((b) => b.alive && b.faction === fid);
    const powerCount = blds.filter((b) => b.type === 'power').length;
    const refCount = blds.filter((b) => b.type === 'refinery').length;
    const facCount = blds.filter((b) => b.type === 'factory').length;
    const teslaCount = blds.filter((b) => b.type === 'tesla').length;

    // Economy & Base Build Order per AI personality
    if (team.powerRatio < 1.05 || powerCount === 0) {
      this._tryAiBuild(fid, 'power', hq);
    } else if (refCount === 0 || (style === 'econ_juggernaut' && refCount < 2)) {
      this._tryAiBuild(fid, 'refinery', hq);
    } else if (facCount === 0) {
      this._tryAiBuild(fid, 'factory', hq);
    } else if (teslaCount < (style === 'armored_blitz' ? 3 : 2) && team.credits >= BUILDINGS.tesla.cost) {
      this._tryAiBuild(fid, 'tesla', hq);
    }

    // Production Queue
    if (facCount > 0 && team.unitQueue.length < 2) {
      const units = this.sim.units.filter((u) => u.alive && u.faction === fid);
      const combatUnits = units.filter((u) => u.type !== 'harvester');
      const maxArmy = 14 + this.sim.difficulty * 3;
      if (combatUnits.length < maxArmy) {
        let pick = 'heavy_tank';
        const r = Math.random();
        if (style === 'armored_blitz') {
          pick = r < 0.58 ? 'heavy_tank' : r < 0.85 ? 'rocket_vehicle' : 'recon';
        } else if (style === 'air_rocket') {
          pick = r < 0.48 ? 'helicopter' : r < 0.82 ? 'rocket_vehicle' : 'recon';
        } else {
          pick = r < 0.4 ? 'heavy_tank' : r < 0.72 ? 'helicopter' : 'rocket_vehicle';
        }
        this.sim.queueUnit(fid, pick);
      }
    }

    // Attack waves
    const combatUnits = this.sim.units.filter((u) => u.alive && u.faction === fid && u.type !== 'harvester');
    const waveSize = Math.max(3, 5 - Math.floor(this.sim.difficulty * 0.5));

    // Immediate base defense if enemies near HQ
    const baseThreat = this.sim.findNearestEnemy(hq.x, hq.z, team.teamGroup, 38);
    if (baseThreat) {
      for (const u of combatUnits) {
        u.orderType = 'attack_move';
        u.targetPos = { x: baseThreat.x, z: baseThreat.z };
      }
      return;
    }

    // Coordinate offensive wave
    const idleSquad = combatUnits.filter((u) => u.orderType === 'idle');
    if (idleSquad.length >= waveSize) {
      const enemyTarget = this.sim.findPriorityEnemyStructure(hq.x, hq.z, team.teamGroup);
      if (enemyTarget) {
        const flankAngle = style === 'air_rocket' ? 0.55 : style === 'econ_juggernaut' ? -0.45 : 0;
        for (const u of idleSquad) {
          u.orderType = 'attack_move';
          u.targetPos = {
            x: enemyTarget.x + Math.sin(flankAngle) * 14 + (Math.random() - 0.5) * 10,
            z: enemyTarget.z + Math.cos(flankAngle) * 14 + (Math.random() - 0.5) * 10
          };
        }
      }
    }
  }

  _tryAiBuild(fid, type, hq) {
    const team = this.sim.teams[fid];
    const def = BUILDINGS[type];
    if (!team || !def || team.credits < def.cost) return false;
    for (let attempt = 0; attempt < 12; attempt++) {
      const ang = (attempt / 12) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 12 + (attempt % 3) * 6;
      const bx = hq.x + Math.cos(ang) * dist;
      const bz = hq.z + Math.sin(ang) * dist;
      if (this.sim.world.canPlaceBuilding(bx, bz, def.radius, this.sim.buildings)) {
        return this.sim.placeBuilding(fid, type, bx, bz, true);
      }
    }
    return false;
  }
}
