// Vasfront (alfa) 1.0 — Full HU + EN Localization Dictionary
const DICT = {
  hu: {
    app_title: 'VASFRONT',
    credits: 'Kredit',
    power: 'Energia',
    low_power: 'ALACSONY ENERGIA',
    mode_rts: 'RTS',
    mode_fps: 'FPS',
    enter_fps: 'BEÜLÉS (FPS)',
    exit_fps: 'KISZÁLLÁS (RTS)',
    tab_buildings: 'Épületek',
    tab_units: 'Egységek',
    tab_tactical: 'Taktikai Rendszerek',
    btn_skirmish: 'Csata',
    btn_pause: 'Menü',
    btn_settings: 'Opciók',
    btn_lang: 'HU / EN',
    faction_iron_red: 'Vörös Vas',
    faction_blue_alliance: 'Kék Szövetség',
    faction_gold_consortium: 'Arany Konzorcium',
    bld_hq: 'Főhadiszállás',
    bld_power: 'Erőmű',
    bld_refinery: 'Ércfinomító',
    bld_factory: 'Hadiüzem',
    bld_tesla: 'Tesla-torony',
    unit_heavy_tank: 'Nehéz tank',
    unit_rocket_vehicle: 'Rakétás jármű',
    unit_helicopter: 'Harci helikopter',
    unit_recon: 'Felderítő',
    unit_harvester: 'Ércgyűjtő',
    unit_infantry_squad: 'Tesla osztag',
    quality_low: 'Alacsony',
    quality_medium: 'Közepes',
    quality_ultra: 'Ultra',
    time_day: 'Nappal',
    time_dusk: 'Alkonyat',
    time_night: 'Éjszaka',
    weather_clear: 'Tiszta',
    weather_rain: 'Eső',
    weather_fog: 'Köd',
    radar_label: 'TAKTIKAI RADAR',
    sel_none: 'Nincs kijelölve',
    sel_hint: 'Koppints egységre vagy a térképre',
    sel_multi: '{count} egység kijelölve',
    place_hint: 'Kattints/koppints a zöld területre az építéshez (jobb klikk: mégse)',
    fps_fire: 'TŰZ!',
    fps_hp: 'ÁLLAPOT',
    fps_speed: 'SEB.',
    fps_weapon: 'FEGYVER',
    fps_ammo: 'LŐSZER',
    fps_ai_guard: 'SEREG AI: VÉDEKEZIK & HARCOL',
    dive_engaging: 'TAKTIKAI KAPCSOLAT',
    mission_complete: 'KÜLDETÉS TELJESÍTVE',
    skirmish_title: 'Csata Indítása',
    skirmish_mode: 'Játékmód',
    skirmish_1v1v1: '1v1v1 (3 csapat)',
    skirmish_2v2: '2v2 (Szövetséges AI)',
    skirmish_faction: 'Saját frakció',
    skirmish_time: 'Napszak',
    skirmish_weather: 'Időjárás',
    skirmish_start: 'Csata Indítása',
    settings_title: 'Grafika, Hang & Rendszer',
    settings_quality: 'Grafikai minőség',
    settings_audio: '3D Hang',
    settings_on: 'Bekapcsolva',
    settings_off: 'Némítva',
    close: 'Bezárás',
    victory_title: 'GYŐZELEM!',
    victory_desc: 'Minden ellenséges parancsnokság megsemmisült.',
    defeat_title: 'VERESÉG',
    defeat_desc: 'A főhadiszállásod elpusztult.',
    play_again: 'Újra',
    msg_need_credits: 'Nincs elég kredit!',
    msg_need_factory: 'Előbb építs Hadiüzemet!',
    msg_need_power: 'Előbb építs Erőművet!',
    msg_need_refinery: 'Előbb építs Ércfinomítót!',
    msg_built: 'Elkészült: {item}',
    msg_unit_ready: 'Bevetésre kész: {item}',
    msg_place_invalid: 'Érvénytelen építési hely!',
    msg_fps_need_unit: 'Jelölj ki egy harci járművet a BEÜLÉS-hez!',
    msg_harvester_deposit: '+{amount} kredit finomítva!',
    msg_under_attack: 'Figyelem: bázis támadás alatt!',
    coming_soon_m2: 'Hadjárat & Szuperfegyverek (M2)',
    coming_soon_m3: 'Multiplayer & Ligák (M3)',
    coming_soon_m4: 'Kozmetikai Műhely (M4)'
  },
  en: {
    app_title: 'VASFRONT',
    credits: 'Credits',
    power: 'Power',
    low_power: 'LOW POWER',
    mode_rts: 'RTS',
    mode_fps: 'FPS',
    enter_fps: 'ENTER FPS',
    exit_fps: 'EXIT FPS',
    tab_buildings: 'Buildings',
    tab_units: 'Units',
    tab_tactical: 'Tactical Systems',
    btn_skirmish: 'Battle',
    btn_pause: 'Menu',
    btn_settings: 'Options',
    btn_lang: 'HU / EN',
    faction_iron_red: 'Iron Red',
    faction_blue_alliance: 'Blue Alliance',
    faction_gold_consortium: 'Gold Consortium',
    bld_hq: 'Command HQ',
    bld_power: 'Power Plant',
    bld_refinery: 'Ore Refinery',
    bld_factory: 'War Factory',
    bld_tesla: 'Tesla Tower',
    unit_heavy_tank: 'Heavy Tank',
    unit_rocket_vehicle: 'Rocket Vehicle',
    unit_helicopter: 'Attack Helicopter',
    unit_recon: 'Recon Buggy',
    unit_harvester: 'Ore Harvester',
    unit_infantry_squad: 'Tesla Squad',
    quality_low: 'Low',
    quality_medium: 'Medium',
    quality_ultra: 'Ultra',
    time_day: 'Day',
    time_dusk: 'Dusk',
    time_night: 'Night',
    weather_clear: 'Clear',
    weather_rain: 'Rain',
    weather_fog: 'Fog',
    radar_label: 'TACTICAL RADAR',
    sel_none: 'No selection',
    sel_hint: 'Tap a unit or map to command',
    sel_multi: '{count} units selected',
    place_hint: 'Tap green terrain to place building (right-click: cancel)',
    fps_fire: 'FIRE!',
    fps_hp: 'HULL',
    fps_speed: 'SPD',
    fps_weapon: 'WEAPON',
    fps_ammo: 'AMMO',
    fps_ai_guard: 'ARMY AI: AUTOPILOT ACTIVE',
    dive_engaging: 'TACTICAL UPLINK',
    mission_complete: 'MISSION ACCOMPLISHED',
    skirmish_title: 'Start Battle',
    skirmish_mode: 'Match Mode',
    skirmish_1v1v1: '1v1v1 (3 Factions)',
    skirmish_2v2: '2v2 (Allied AI)',
    skirmish_faction: 'Your Faction',
    skirmish_time: 'Time of Day',
    skirmish_weather: 'Weather',
    skirmish_start: 'Launch Battle',
    settings_title: 'Graphics, Audio & System',
    settings_quality: 'Graphics Quality',
    settings_audio: '3D Audio',
    settings_on: 'Enabled',
    settings_off: 'Muted',
    close: 'Close',
    victory_title: 'VICTORY!',
    victory_desc: 'All rival command bases destroyed.',
    defeat_title: 'DEFEAT',
    defeat_desc: 'Your Command HQ has fallen.',
    play_again: 'Play Again',
    msg_need_credits: 'Insufficient credits!',
    msg_need_factory: 'Build a War Factory first!',
    msg_need_power: 'Build a Power Plant first!',
    msg_need_refinery: 'Build an Ore Refinery first!',
    msg_built: 'Construction complete: {item}',
    msg_unit_ready: 'Unit ready: {item}',
    msg_place_invalid: 'Cannot deploy here!',
    msg_fps_need_unit: 'Select a combat unit to Enter FPS!',
    msg_harvester_deposit: '+{amount} credits refined!',
    msg_under_attack: 'Warning: Base under attack!',
    coming_soon_m2: 'Campaign & Superweapons (M2)',
    coming_soon_m3: 'Multiplayer & Leagues (M3)',
    coming_soon_m4: 'Cosmetic Workshop (M4)'
  }
};

let currentLang = localStorage.getItem('vasfront_lang') === 'en' ? 'en' : 'hu';
const listeners = new Set();

export function getLanguage() {
  return currentLang;
}

export function setLanguage(lang) {
  currentLang = lang === 'en' ? 'en' : 'hu';
  localStorage.setItem('vasfront_lang', currentLang);
  document.documentElement.lang = currentLang;
  applyDomI18n();
  listeners.forEach((fn) => fn(currentLang));
}

export function toggleLanguage() {
  setLanguage(currentLang === 'hu' ? 'en' : 'hu');
}

export function onLanguageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function extendDictionary(extraHu, extraEn) {
  Object.assign(DICT.hu, extraHu);
  Object.assign(DICT.en, extraEn);
}

export function t(key, params = {}) {
  const str = DICT[currentLang]?.[key] ?? DICT.hu[key] ?? key;
  return str.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}

export function applyDomI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
}
