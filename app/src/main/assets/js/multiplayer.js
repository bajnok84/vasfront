// Vasfront (alfa) 1.2 — Serverless 0 Ft WebRTC P2P + Firebase Spark Signaling, 5-Tier Leagues & Weekly Challenges
import { FAIL_FAST_TIMEOUT_MS, MATCHMAKING_TIMEOUT_MS } from './config.js';
import { extendDictionary, t, getLanguage } from './i18n.js';
import { audioEngine } from './audio.js';

extendDictionary(
  {
    btn_multiplayer: 'Online',
    btn_tournaments: 'Kihívás',
    mp_title: 'Többjátékos (0 Ft WebRTC P2P) & Liga',
    tourn_title: 'Heti Forgó Kihívás-Bajnokságok',
    mp_tab_lobby: 'Szobák & Párosítás',
    mp_tab_league: '5 Osztályos Liga & Toplista',
    mp_nick_label: 'Parancsnoki becenév (0 PII)',
    mp_nick_save: 'Becenév mentése',
    mp_create_room: '4 jegyű privát szoba',
    mp_join_room: 'Csatlakozás kóddal',
    mp_room_code: 'Szobakód',
    mp_quick_1v1: 'Gyors 1v1 (10 mp)',
    mp_quick_2v2: 'Gyors 2v2 (10 mp)',
    mp_bot_fill: 'Azonnali Bot-kitöltés',
    mp_status_idle: 'Készen áll WebRTC P2P jelzésre (Firebase Spark / Offline Bot fallback).',
    mp_status_room: 'Privát P2P szoba nyitva — Kód: {code}. Várakozás ellenfélre...',
    mp_status_searching: 'Párosítás folyamatban ({mode})... Fail-Fast: {sec} mp',
    mp_status_timeout: '10 mp Fail-Fast lejárt (nincs élő peer / [TÖLTENDŐ] Firebase). Bot-kitöltés kész!',
    mp_status_bot_launched: 'Meccs elindítva AI Bot-kitöltéssel ({mode})!',
    league_bronze: 'Bronz',
    league_silver: 'Ezüst',
    league_gold: 'Arany',
    league_titan: 'Titán',
    league_supreme: 'Főparancsnok',
    league_elo: 'ELO pontszám',
    league_record: 'Győzelem / Vereség',
    lb_weekly: 'Globális Heti Ranglista (0 PII)',
    lb_sync: 'Toplista Frissítése (8 mp Fail-Fast)',
    tourn_featured: 'Kiemelt heti bajnokság',
    tourn_start: 'Kihívás Indítása',
    tourn_blitzkrieg: '5 perces Villámháború',
    tourn_blitzkrieg_desc: '300 mp időlimit, 2× ércbevétel, maximális pusztítási pontszám.',
    tourn_fps_duel: 'Csak FPS Tank-párbaj',
    tourn_fps_duel_desc: 'Azonnali belső tank nézet! Bónusz pontok pontos találatokért.',
    tourn_wave_survival: 'Végtelen Hullám-túlélés',
    tourn_wave_survival_desc: 'Egyre erősebb ellenséges hullámok, hullámonkénti szorzóval.',
    tourn_top_score: 'Heti legjobb pontszám',
    tourn_hud_blitz: 'VILLÁM {sec}s • {score} PT',
    tourn_hud_duel: 'FPS PÁRBAJ • {score} PT',
    tourn_hud_wave: 'HULLÁM #{wave} • {score} PT',
    tourn_wave_incoming: 'Új ellenséges hullám közeleg: #{wave}!'
  },
  {
    btn_multiplayer: 'Online & League',
    btn_tournaments: 'Weekly Cup',
    mp_title: 'Multiplayer (0 Ft WebRTC P2P) & League',
    tourn_title: 'Weekly Rotating Challenge Tournaments',
    mp_tab_lobby: 'Rooms & Matchmaking',
    mp_tab_league: '5-Tier League & Leaderboard',
    mp_nick_label: 'Commander Nickname (0 PII)',
    mp_nick_save: 'Save Nickname',
    mp_create_room: '4-Digit Private Room',
    mp_join_room: 'Join by Code',
    mp_room_code: 'Room Code',
    mp_quick_1v1: 'Quick 1v1 (10s)',
    mp_quick_2v2: 'Quick 2v2 (10s)',
    mp_bot_fill: 'Instant Bot-Fill',
    mp_status_idle: 'Ready for WebRTC P2P signaling (Firebase Spark / Offline Bot fallback).',
    mp_status_room: 'Private P2P room open — Code: {code}. Waiting for peer...',
    mp_status_searching: 'Matchmaking ({mode})... Fail-Fast: {sec}s',
    mp_status_timeout: '10s Fail-Fast elapsed (no live peer / [TÖLTENDŐ] Firebase). Bot-fill ready!',
    mp_status_bot_launched: 'Match launched with AI Bot-Fill ({mode})!',
    league_bronze: 'Bronze',
    league_silver: 'Silver',
    league_gold: 'Gold',
    league_titan: 'Titan',
    league_supreme: 'Supreme Commander',
    league_elo: 'ELO Rating',
    league_record: 'Wins / Losses',
    lb_weekly: 'Global Weekly Leaderboard (0 PII)',
    lb_sync: 'Sync Leaderboard (8s Fail-Fast)',
    tourn_featured: 'Featured Weekly Cup',
    tourn_start: 'Start Challenge',
    tourn_blitzkrieg: '5-Min Blitzkrieg',
    tourn_blitzkrieg_desc: '300s countdown, 2x ore yield, maximize destruction score.',
    tourn_fps_duel: 'FPS Tank Duel Only',
    tourn_fps_duel_desc: 'Locked inside Heavy Tank FPS cockpit! Bonus points per hit.',
    tourn_wave_survival: 'Endless Wave Survival',
    tourn_wave_survival_desc: 'Escalating enemy waves with wave survival score multiplier.',
    tourn_top_score: 'Weekly Top Score',
    tourn_hud_blitz: 'BLITZ {sec}s • {score} PT',
    tourn_hud_duel: 'FPS DUEL • {score} PT',
    tourn_hud_wave: 'WAVE #{wave} • {score} PT',
    tourn_wave_incoming: 'Incoming enemy wave #{wave}!'
  }
);

export const LEAGUE_TIERS = [
  { id: 'bronze', nameKey: 'league_bronze', minElo: 0, color: '#CD7F32' },
  { id: 'silver', nameKey: 'league_silver', minElo: 1100, color: '#C0C8D4' },
  { id: 'gold', nameKey: 'league_gold', minElo: 1350, color: '#FFB300' },
  { id: 'titan', nameKey: 'league_titan', minElo: 1600, color: '#00E5FF' },
  { id: 'supreme', nameKey: 'league_supreme', minElo: 1900, color: '#76FF03' }
];

const CHALLENGE_DEFS = [
  { id: 'blitzkrieg', nameKey: 'tourn_blitzkrieg', descKey: 'tourn_blitzkrieg_desc' },
  { id: 'fps_duel', nameKey: 'tourn_fps_duel', descKey: 'tourn_fps_duel_desc' },
  { id: 'wave_survival', nameKey: 'tourn_wave_survival', descKey: 'tourn_wave_survival_desc' }
];

export function getIsoWeekKey() {
  const d = new Date();
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d - firstThu) / 86400000 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export class MultiplayerAndLeagueSystem {
  constructor(sim, progression, hud, controls, runtimeConfig = {}) {
    this.sim = sim;
    this.progression = progression;
    this.hud = hud;
    this.controls = controls;
    this.config = runtimeConfig;

    this.roomCode = null;
    this.connectionStatus = 'idle';
    this.statusMessage = t('mp_status_idle');
    this.peerConn = null;
    this.dataChannel = null;
    this.matchmakingTimer = null;
    this.botFillAvailable = false;
    this.pendingMode = '1v1';

    this.activeChallenge = null; // { id, remainingTime, wave, waveTimer, score }
    this.leaderboardCache = this._buildDefaultLeaderboard();

    this._wrapKillScoring();
  }

  _buildDefaultLeaderboard() {
    const nick = this.progression.state.nickname || 'Parancsnok';
    return [
      { nickname: 'ViharKapitany', elo: 1940, score: 5400 },
      { nickname: 'AcelOzor_HU', elo: 1680, score: 4200 },
      { nickname: 'KiberTank99', elo: 1410, score: 3150 },
      { nickname: nick, elo: this.progression.state.elo || 1050, score: this._bestWeeklyScore(), isSelf: true },
      { nickname: 'Pancelos_01', elo: 1020, score: 1400 }
    ].sort((a, b) => b.elo - a.elo);
  }

  _bestWeeklyScore() {
    const ws = this.progression.state.weeklyScores || {};
    return Math.max(ws.blitzkrieg || 0, ws.fps_duel || 0, ws.wave_survival || 0);
  }

  _wrapKillScoring() {
    const prevKill = this.sim.onUnitKilledHook;
    this.sim.onUnitKilledHook = (target, attackerFaction, attackerUnit) => {
      prevKill?.(target, attackerFaction, attackerUnit);
      if (this.activeChallenge && attackerFaction === this.sim.playerFaction && target.faction !== this.sim.playerFaction) {
        const bonus = attackerUnit?.id === this.sim.fpsUnitId ? 150 : 90;
        this.activeChallenge.score += target.kind === 'building' ? 240 : bonus;
        const key = this.activeChallenge.id;
        if (this.activeChallenge.score > (this.progression.state.weeklyScores[key] || 0)) {
          this.progression.state.weeklyScores[key] = this.activeChallenge.score;
          this.progression.save();
        }
      }
    };
  }

  getLeagueForElo(elo) {
    let tier = LEAGUE_TIERS[0];
    for (const l of LEAGUE_TIERS) {
      if (elo >= l.minElo) tier = l;
    }
    return tier;
  }

  setNickname(rawNick) {
    // Enforce 0 PII: short alphanumeric/underscore commander handle only
    const clean = String(rawNick || 'Parancsnok')
      .replace(/[^a-zA-Z0-9_\-áéíóöőúüűÁÉÍÓÖŐÚÜŰ]/g, '')
      .slice(0, 18) || 'Parancsnok';
    this.progression.state.nickname = clean;
    this.progression.save();
    this.leaderboardCache = this._buildDefaultLeaderboard();
    return clean;
  }

  recordRankedResult(won, opponentElo = 1200) {
    const myElo = this.progression.state.elo || 1050;
    const expected = 1 / (1 + Math.pow(10, (opponentElo - myElo) / 400));
    const score = won ? 1 : 0;
    const nextElo = Math.max(400, Math.round(myElo + 32 * (score - expected)));
    this.progression.state.elo = nextElo;
    if (won) this.progression.state.wins += 1;
    else this.progression.state.losses += 1;
    this.progression.save();
    this.leaderboardCache = this._buildDefaultLeaderboard();
    return {
      elo: nextElo,
      tier: this.getLeagueForElo(nextElo)
    };
  }

  async _firebaseFetch(path, method = 'GET', bodyObj = null) {
    const base = this.config.firebaseDbUrl;
    if (!base || base.includes('[TÖLTENDŐ]')) {
      return { ok: false, reason: 'unconfigured' };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FAIL_FAST_TIMEOUT_MS);
    try {
      const url = `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
      const res = await fetch(url, {
        method,
        headers: bodyObj ? { 'Content-Type': 'application/json' } : undefined,
        body: bodyObj ? JSON.stringify(bodyObj) : undefined,
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
      const data = await res.json().catch(() => null);
      return { ok: true, data };
    } catch {
      clearTimeout(timer);
      return { ok: false, reason: 'timeout' };
    }
  }

  createPrivateRoom(mode = '1v1') {
    this._cleanupPeer();
    const code = String(Math.floor(1000 + Math.random() * 9000));
    this.roomCode = code;
    this.pendingMode = mode;
    this.connectionStatus = 'hosting';
    this.botFillAvailable = true;
    this.statusMessage = t('mp_status_room', { code });

    // Prepare WebRTC RTCPeerConnection + DataChannel cleanly when supported
    if (typeof RTCPeerConnection === 'function') {
      try {
        this.peerConn = new RTCPeerConnection({
          iceServers: this.config.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }]
        });
        this.dataChannel = this.peerConn.createDataChannel('vasfront-sync', { ordered: true });
        this.dataChannel.onmessage = (ev) => this._onPeerData(ev.data);
        this.peerConn.createOffer()
          .then((offer) => this.peerConn.setLocalDescription(offer))
          .then(() => this._firebaseFetch(`rooms/${code}.json`, 'PUT', {
            mode,
            hostNick: this.progression.state.nickname,
            offerSdp: this.peerConn.localDescription?.sdp || '',
            createdAt: Date.now()
          }))
          .catch(() => {});
      } catch {
        // Non-fatal in headless test environments
      }
    }
    return { code, mode, status: this.connectionStatus };
  }

  async joinPrivateRoom(codeInput) {
    const code = String(codeInput || '').replace(/\D/g, '').slice(0, 4);
    if (code.length !== 4) {
      this.statusMessage = t('mp_status_timeout');
      this.botFillAvailable = true;
      return { ok: false, reason: 'invalid_code' };
    }
    this.roomCode = code;
    const roomRes = await this._firebaseFetch(`rooms/${code}.json`, 'GET');
    if (!roomRes.ok || !roomRes.data) {
      this.connectionStatus = 'timeout';
      this.botFillAvailable = true;
      this.statusMessage = t('mp_status_timeout');
      return { ok: false, reason: roomRes.reason || 'room_not_found' };
    }
    this.connectionStatus = 'connected';
    return { ok: true, code };
  }

  startMatchmaking(mode = '1v1', customTimeoutMs = MATCHMAKING_TIMEOUT_MS) {
    this._cleanupPeer();
    this.pendingMode = mode;
    this.connectionStatus = 'searching';
    this.botFillAvailable = false;
    let remainingMs = customTimeoutMs;
    this.statusMessage = t('mp_status_searching', { mode, sec: Math.ceil(remainingMs / 1000) });

    return new Promise((resolve) => {
      // Kick off Firebase queue lookup with strict 8s Fail-Fast
      this._firebaseFetch(`queue/${mode}.json`, 'GET').catch(() => {});

      const started = Date.now();
      this.matchmakingTimer = setInterval(() => {
        const elapsed = Date.now() - started;
        remainingMs = Math.max(0, customTimeoutMs - elapsed);
        this.statusMessage = t('mp_status_searching', { mode, sec: Math.ceil(remainingMs / 1000) });
        const liveEl = document.getElementById('mp-status-line');
        if (liveEl) liveEl.textContent = this.statusMessage;
        if (remainingMs <= 0) {
          clearInterval(this.matchmakingTimer);
          this.matchmakingTimer = null;
          this.connectionStatus = 'timeout';
          this.botFillAvailable = true;
          this.statusMessage = t('mp_status_timeout');
          if (liveEl) liveEl.textContent = this.statusMessage;
          resolve({ timedOut: true, botFillReady: true, mode });
        }
      }, 200);
    });
  }

  launchWithBotFill(mode = this.pendingMode || '1v1') {
    this._cleanupPeer();
    this.activeChallenge = null;
    const simMode = mode === '2v2' ? '2v2' : '1v1v1';
    this.sim.startMatch({ mode: simMode, playerFaction: 'iron_red', difficulty: 2 });
    const hq = this.sim.getFactionHQ('iron_red');
    if (hq) this.controls.focusOn(hq.x, hq.z);
    this.statusMessage = t('mp_status_bot_launched', { mode });
    this.hud.closeModal();
    this.hud.refreshAll();
    this.hud.pushToast('mp_status_bot_launched', 'good', { mode });
    return true;
  }

  _onPeerData(raw) {
    try {
      const msg = JSON.parse(raw);
      if (msg.type === 'ping') {
        this.dataChannel?.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
      }
    } catch {
      // Ignore malformed packets
    }
  }

  _cleanupPeer() {
    if (this.matchmakingTimer) {
      clearInterval(this.matchmakingTimer);
      this.matchmakingTimer = null;
    }
    try { this.dataChannel?.close(); } catch {}
    try { this.peerConn?.close(); } catch {}
    this.dataChannel = null;
    this.peerConn = null;
  }

  async syncWeeklyLeaderboard() {
    const wk = getIsoWeekKey();
    const res = await this._firebaseFetch(`leaderboards/${wk}.json`, 'GET');
    if (res.ok && res.data && typeof res.data === 'object') {
      const rows = Object.values(res.data).slice(0, 20);
      if (rows.length > 0) {
        this.leaderboardCache = rows.sort((a, b) => (b.elo || 0) - (a.elo || 0));
        return { ok: true, source: 'firebase' };
      }
    }
    this.leaderboardCache = this._buildDefaultLeaderboard();
    return { ok: false, source: 'offline_cache' };
  }

  getFeaturedChallengeId() {
    const weekNum = Number(getIsoWeekKey().split('-W')[1] || 1);
    return CHALLENGE_DEFS[weekNum % CHALLENGE_DEFS.length].id;
  }

  startWeeklyChallenge(challengeId) {
    this._cleanupPeer();
    this.progression.activeCampaignMission = null;
    const pf = 'iron_red';

    if (challengeId === 'blitzkrieg') {
      this.sim.startMatch({ mode: '1v1v1', playerFaction: pf, difficulty: 2, customSetup: { startingCredits: 2200 } });
      this.activeChallenge = { id: 'blitzkrieg', remainingTime: 300, wave: 1, waveTimer: 0, score: 0 };
    } else if (challengeId === 'fps_duel') {
      this.sim.startMatch({ mode: '1v1v1', playerFaction: pf, difficulty: 2, customSetup: { startingCredits: 1600 } });
      this.activeChallenge = { id: 'fps_duel', remainingTime: 180, wave: 1, waveTimer: 20, score: 0 };
      const tank = this.sim.getPrimarySelectedCombatUnit();
      if (tank) this.controls.enterFps(tank);
    } else {
      this.sim.startMatch({ mode: '1v1v1', playerFaction: pf, difficulty: 2, customSetup: { startingCredits: 2000 } });
      this.activeChallenge = { id: 'wave_survival', remainingTime: 9999, wave: 1, waveTimer: 22, score: 100 };
    }

    const hq = this.sim.getFactionHQ(pf);
    if (hq && challengeId !== 'fps_duel') this.controls.focusOn(hq.x, hq.z);
    this.hud.closeModal();
    this.hud.refreshAll();
    this._updateTournamentHudChip();
    return this.activeChallenge;
  }

  step(dt) {
    if (!this.activeChallenge || !this.sim.matchActive) {
      this._updateTournamentHudChip();
      return;
    }

    const ch = this.activeChallenge;
    if (ch.id === 'blitzkrieg') {
      ch.remainingTime = Math.max(0, ch.remainingTime - dt);
      // 2x economy trickle in Blitzkrieg
      if (this.sim.teams[this.sim.playerFaction]) {
        this.sim.teams[this.sim.playerFaction].credits += 12 * dt;
      }
      if (ch.remainingTime <= 0) {
        this.sim.matchActive = false;
        this.hud.openModal('victory');
      }
    } else if (ch.id === 'wave_survival' || ch.id === 'fps_duel') {
      ch.waveTimer -= dt;
      if (ch.waveTimer <= 0) {
        ch.wave += 1;
        ch.waveTimer = 25;
        ch.score += ch.wave * 120;
        if (ch.score > (this.progression.state.weeklyScores[ch.id] || 0)) {
          this.progression.state.weeklyScores[ch.id] = ch.score;
          this.progression.save();
        }
        const enemyFid = this.sim.activeFactions.find((f) => f !== this.sim.playerFaction) || 'blue_alliance';
        const enemyHq = this.sim.getFactionHQ(enemyFid);
        const pfHq = this.sim.getFactionHQ(this.sim.playerFaction);
        if (enemyHq && pfHq) {
          const count = Math.min(6, 1 + ch.wave);
          for (let i = 0; i < count; i++) {
            const type = ch.id === 'fps_duel' ? 'heavy_tank' : (i % 3 === 0 ? 'helicopter' : i % 2 === 0 ? 'rocket_vehicle' : 'heavy_tank');
            const u = this.sim.spawnUnit(enemyFid, type, enemyHq.x + (i - 1) * 4, enemyHq.z);
            if (u) {
              u.orderType = 'attack_move';
              u.targetPos = { x: pfHq.x, z: pfHq.z };
            }
          }
          this.hud.pushToast('tourn_wave_incoming', 'warn', { wave: ch.wave });
        }
      }
    }
    this._updateTournamentHudChip();
  }

  _updateTournamentHudChip() {
    const slot = document.getElementById('top-extra-chips');
    if (!slot) return;
    if (!this.activeChallenge) {
      slot.innerHTML = '';
      return;
    }
    const ch = this.activeChallenge;
    let label = '';
    if (ch.id === 'blitzkrieg') {
      label = t('tourn_hud_blitz', { sec: Math.ceil(ch.remainingTime), score: ch.score });
    } else if (ch.id === 'fps_duel') {
      label = t('tourn_hud_duel', { score: ch.score });
    } else {
      label = t('tourn_hud_wave', { wave: ch.wave, score: ch.score });
    }
    slot.innerHTML = `<div class="stat-chip" style="border-color:var(--gold);color:var(--gold)">${label}</div>`;
  }

  renderMultiplayerModal(titleEl, bodyEl, tab = 'lobby') {
    titleEl.textContent = t('mp_title');
    const elo = this.progression.state.elo || 1050;
    const tier = this.getLeagueForElo(elo);
    const nick = this.progression.state.nickname || 'Parancsnok';

    bodyEl.innerHTML = `
      <div class="panel-block">
        <div class="option-row">
          <button class="hud-btn ${tab === 'lobby' ? 'active' : ''}" data-mp-tab="lobby">${t('mp_tab_lobby')}</button>
          <button class="hud-btn ${tab === 'league' ? 'active' : ''}" data-mp-tab="league">${t('mp_tab_league')}</button>
        </div>
      </div>
      <div id="mp-tab-slot"></div>
    `;

    const slot = document.getElementById('mp-tab-slot');
    if (tab === 'lobby') {
      slot.innerHTML = `
        <div class="panel-block">
          <div class="v-item-desc">${t('mp_nick_label')}</div>
          <div class="option-row">
            <input id="mp-nick-input" class="input-tech" value="${nick}" maxlength="18" />
            <button id="mp-nick-btn" class="hud-btn green">${t('mp_nick_save')}</button>
          </div>
          <div class="v-item-desc" id="mp-status-line" style="color:var(--cyan)">${this.statusMessage}</div>
          <div class="option-row">
            <button id="mp-host-room" class="hud-btn active">${t('mp_create_room')}</button>
            <input id="mp-join-code" class="input-tech" placeholder="1234" maxlength="4" style="width:84px" value="${this.roomCode || ''}" />
            <button id="mp-join-btn" class="hud-btn">${t('mp_join_room')}</button>
          </div>
          <div class="option-row">
            <button id="mp-q-1v1" class="hud-btn gold">${t('mp_quick_1v1')}</button>
            <button id="mp-q-2v2" class="hud-btn gold">${t('mp_quick_2v2')}</button>
            <button id="mp-bot-fill" class="hud-btn green active">${t('mp_bot_fill')}</button>
          </div>
        </div>
      `;

      document.getElementById('mp-nick-btn').addEventListener('click', () => {
        this.setNickname(document.getElementById('mp-nick-input').value);
        this.renderMultiplayerModal(titleEl, bodyEl, 'lobby');
      });
      document.getElementById('mp-host-room').addEventListener('click', () => {
        audioEngine.playUi('click');
        this.createPrivateRoom('1v1');
        this.renderMultiplayerModal(titleEl, bodyEl, 'lobby');
      });
      document.getElementById('mp-join-btn').addEventListener('click', async () => {
        await this.joinPrivateRoom(document.getElementById('mp-join-code').value);
        this.renderMultiplayerModal(titleEl, bodyEl, 'lobby');
      });
      document.getElementById('mp-q-1v1').addEventListener('click', async () => {
        this.startMatchmaking('1v1', MATCHMAKING_TIMEOUT_MS).then(() => {
          const st = document.getElementById('mp-status-line');
          if (st) st.textContent = this.statusMessage;
        });
        this.renderMultiplayerModal(titleEl, bodyEl, 'lobby');
      });
      document.getElementById('mp-q-2v2').addEventListener('click', async () => {
        this.startMatchmaking('2v2', MATCHMAKING_TIMEOUT_MS).then(() => {
          const st = document.getElementById('mp-status-line');
          if (st) st.textContent = this.statusMessage;
        });
        this.renderMultiplayerModal(titleEl, bodyEl, 'lobby');
      });
      document.getElementById('mp-bot-fill').addEventListener('click', () => {
        this.launchWithBotFill(this.pendingMode);
      });
    } else {
      slot.innerHTML = `
        <div class="panel-block">
          <div class="option-row" style="justify-content:space-between">
            <strong style="color:${tier.color}">${t(tier.nameKey)} • ${elo} ELO</strong>
            <span>${t('league_record')}: ${this.progression.state.wins}/${this.progression.state.losses}</span>
          </div>
          <div class="v-item-desc">${t('lb_weekly')} (${getIsoWeekKey()})</div>
          <div class="v-list">
            ${this.leaderboardCache.map((row, idx) => `
              <div class="v-item" style="${row.isSelf ? 'border-color:var(--uv-green)' : ''}">
                <div class="v-item-info">
                  <div class="v-item-title">#${idx + 1} ${row.nickname}</div>
                  <div class="v-item-desc">${t(this.getLeagueForElo(row.elo).nameKey)}</div>
                </div>
                <span style="font-family:var(--font-mono);color:var(--cyan)">${row.elo} ELO</span>
              </div>
            `).join('')}
          </div>
          <div class="option-row">
            <button id="mp-sync-lb" class="hud-btn">${t('lb_sync')}</button>
          </div>
        </div>
      `;
      document.getElementById('mp-sync-lb').addEventListener('click', async () => {
        await this.syncWeeklyLeaderboard();
        this.renderMultiplayerModal(titleEl, bodyEl, 'league');
      });
    }

    bodyEl.querySelectorAll('[data-mp-tab]').forEach((b) => {
      b.addEventListener('click', () => this.renderMultiplayerModal(titleEl, bodyEl, b.dataset.mpTab));
    });
  }

  renderTournamentsModal(titleEl, bodyEl) {
    titleEl.textContent = t('tourn_title');
    const featured = this.getFeaturedChallengeId();
    bodyEl.innerHTML = `
      <div class="v-list">
        ${CHALLENGE_DEFS.map((c) => {
          const isFeatured = c.id === featured;
          const top = this.progression.state.weeklyScores[c.id] || 0;
          return `
            <div class="v-item" style="${isFeatured ? 'border-color:var(--gold)' : ''}">
              <div class="v-item-info">
                <div class="v-item-title">${t(c.nameKey)} ${isFeatured ? `<span style="color:var(--gold)">[${t('tourn_featured')}]</span>` : ''}</div>
                <div class="v-item-desc">${t(c.descKey)} • ${t('tourn_top_score')}: ${top}</div>
              </div>
              <button class="hud-btn green active" data-tourn-id="${c.id}">${t('tourn_start')}</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    bodyEl.querySelectorAll('[data-tourn-id]').forEach((b) => {
      b.addEventListener('click', () => this.startWeeklyChallenge(b.dataset.tournId));
    });
  }
}
