// Vasfront 4.1 — Core Game Configuration & Constants
export const VASFRONT_VERSION = '4.1';
export const FAIL_FAST_TIMEOUT_MS = 8000;
export const MATCHMAKING_TIMEOUT_MS = 10000;
export const WORLD_SIZE = 200;
export const HALF_WORLD = WORLD_SIZE * 0.5;

export const FACTIONS = {
  iron_red: {
    id: 'iron_red',
    nameKey: 'faction_iron_red',
    colorHex: '#FF3B30',
    colorInt: 0xff3b30,
    secondaryInt: 0x3b1214,
    aiStyle: 'armored_blitz',
    bonuses: { armor: 1.15, damage: 1.08, speed: 0.96, economy: 1.0 }
  },
  blue_alliance: {
    id: 'blue_alliance',
    nameKey: 'faction_blue_alliance',
    colorHex: '#00E5FF',
    colorInt: 0x00e5ff,
    secondaryInt: 0x0d2738,
    aiStyle: 'air_rocket',
    bonuses: { armor: 1.0, damage: 1.05, speed: 1.14, economy: 1.0 }
  },
  gold_consortium: {
    id: 'gold_consortium',
    nameKey: 'faction_gold_consortium',
    colorHex: '#FFB300',
    colorInt: 0xffb300,
    secondaryInt: 0x382a0a,
    aiStyle: 'econ_juggernaut',
    bonuses: { armor: 1.05, damage: 1.0, speed: 1.0, economy: 1.22 }
  }
};

export const BUILDINGS = {
  hq: {
    id: 'hq',
    nameKey: 'bld_hq',
    cost: 0,
    buildTime: 0,
    maxHp: 2200,
    powerDelta: 30,
    radius: 5.4,
    buildable: false,
    requires: null
  },
  power: {
    id: 'power',
    nameKey: 'bld_power',
    cost: 300,
    buildTime: 4.5,
    maxHp: 750,
    powerDelta: 65,
    radius: 3.4,
    buildable: true,
    requires: 'hq'
  },
  refinery: {
    id: 'refinery',
    nameKey: 'bld_refinery',
    cost: 650,
    buildTime: 7.0,
    maxHp: 1100,
    powerDelta: -25,
    radius: 4.6,
    buildable: true,
    requires: 'power',
    spawnsHarvester: true
  },
  factory: {
    id: 'factory',
    nameKey: 'bld_factory',
    cost: 800,
    buildTime: 8.5,
    maxHp: 1350,
    powerDelta: -35,
    radius: 4.8,
    buildable: true,
    requires: 'refinery'
  },
  tesla: {
    id: 'tesla',
    nameKey: 'bld_tesla',
    cost: 550,
    buildTime: 6.0,
    maxHp: 850,
    powerDelta: -40,
    radius: 2.6,
    range: 34,
    damage: 95,
    fireRate: 1.9,
    buildable: true,
    requires: 'power'
  }
};

export const UNITS = {
  heavy_tank: {
    id: 'heavy_tank',
    nameKey: 'unit_heavy_tank',
    cost: 420,
    buildTime: 5.5,
    maxHp: 460,
    speed: 10.5,
    range: 26,
    damage: 78,
    splash: 3.2,
    fireRate: 1.7,
    projectileSpeed: 58,
    projectileType: 'shell',
    isAir: false,
    vision: 32,
    radius: 2.2,
    combatPlayable: true
  },
  rocket_vehicle: {
    id: 'rocket_vehicle',
    nameKey: 'unit_rocket_vehicle',
    cost: 360,
    buildTime: 4.8,
    maxHp: 280,
    speed: 13.0,
    range: 35,
    damage: 52,
    splash: 4.5,
    fireRate: 2.0,
    projectileSpeed: 42,
    projectileType: 'rocket',
    isAir: false,
    vision: 36,
    radius: 1.9,
    combatPlayable: true
  },
  helicopter: {
    id: 'helicopter',
    nameKey: 'unit_helicopter',
    cost: 540,
    buildTime: 6.8,
    maxHp: 310,
    speed: 19.0,
    range: 28,
    damage: 44,
    splash: 2.2,
    fireRate: 0.75,
    projectileSpeed: 64,
    projectileType: 'autocannon',
    isAir: true,
    altitude: 10.5,
    vision: 42,
    radius: 2.2,
    combatPlayable: true
  },
  recon: {
    id: 'recon',
    nameKey: 'unit_recon',
    cost: 220,
    buildTime: 3.0,
    maxHp: 210,
    speed: 18.5,
    range: 21,
    damage: 24,
    splash: 0,
    fireRate: 0.42,
    projectileSpeed: 72,
    projectileType: 'autocannon',
    isAir: false,
    vision: 50,
    radius: 1.6,
    combatPlayable: true
  },
  harvester: {
    id: 'harvester',
    nameKey: 'unit_harvester',
    cost: 450,
    buildTime: 5.5,
    maxHp: 580,
    speed: 9.2,
    range: 0,
    damage: 0,
    splash: 0,
    fireRate: 0,
    projectileSpeed: 0,
    projectileType: null,
    isAir: false,
    vision: 24,
    radius: 2.3,
    carryCapacity: 240,
    combatPlayable: false
  },
  infantry_squad: {
    id: 'infantry_squad',
    nameKey: 'unit_infantry_squad',
    cost: 180,
    buildTime: 2.8,
    maxHp: 240,
    speed: 12.5,
    range: 24,
    damage: 22,
    splash: 0,
    fireRate: 0.18,
    projectileSpeed: 84,
    projectileType: 'bullet',
    isAir: false,
    vision: 34,
    radius: 1.5,
    combatPlayable: true,
    magSize: 40
  }
};

export const QUALITY_PRESETS = {
  low: { pixelRatio: 0.85, shadowSize: 512, shadowType: 'basic', shadows: true, bloom: false, rainCount: 220, planarReflections: false },
  medium: { pixelRatio: 1.15, shadowSize: 512, shadowType: 'pcf', shadows: true, bloom: true, rainCount: 680, planarReflections: false },
  high: { pixelRatio: 1.4, shadowSize: 1024, shadowType: 'pcf', shadows: true, bloom: true, rainCount: 1100, planarReflections: true }
};

export const TIME_PRESETS = {
  day: {
    sunElevation: 48,
    sunIntensity: 2.35,
    ambientIntensity: 0.56,
    fogDensity: 0.0018,
    skyTop: 0x13263d,
    skyHorizon: 0x5d768a,
    sunColor: 0xffe4be,
    stormFactor: 0.42,
    headlights: false
  },
  dusk: {
    sunElevation: 16,
    sunIntensity: 2.35,
    ambientIntensity: 0.44,
    fogDensity: 0.0022,
    skyTop: 0x09101a,
    skyHorizon: 0x5c3829,
    sunColor: 0xff9a44,
    stormFactor: 0.78,
    headlights: false
  },
  night: {
    sunElevation: 36,
    sunIntensity: 1.15,
    ambientIntensity: 0.50,
    fogDensity: 0.0038,
    skyTop: 0x050b14,
    skyHorizon: 0x132030,
    sunColor: 0x7fb4e0,
    stormFactor: 0.92,
    headlights: true
  }
};

export const WEATHER_PRESETS = {
  clear: { rainIntensity: 0, fogMultiplier: 1.0, stormBoost: 0.0 },
  rain: { rainIntensity: 1.0, fogMultiplier: 1.28, stormBoost: 0.45 },
  fog: { rainIntensity: 0, fogMultiplier: 2.2, stormBoost: 0.25 }
};
