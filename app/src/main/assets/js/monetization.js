// Vasfront (alfa) 1.3 — 0 Pay-to-Win Cosmetic Workshop, Season Pass, Opt-In Ads, Billing/MoR & 0-PII/EU AI Act Legal
import { extendDictionary, t, getLanguage } from './i18n.js';
import { nativeBridge } from './nativeBridge.js';
import { audioEngine } from './audio.js';

extendDictionary(
  {
    btn_workshop: 'Műhely',
    workshop_title: 'Kozmetikai Műhely (0 Pay-to-Win)',
    ws_zero_p2w: '100% 0 Pay-to-Win garancia: minden festés, effekt és bérlet kizárólag vizuális!',
    ws_tab_skins: 'Járműfestések',
    ws_tab_fx: 'Torkolattűz & Jelvény',
    ws_tab_pass: 'Szezonbérlet & Bolt',
    ws_credits: 'Kozmetikai Kredit',
    ws_unlock: 'Feloldás',
    ws_equip: 'Felszerelés',
    ws_equipped: 'Aktív',
    ws_watch_ad: 'Jutalmazott Videó (+150 KK, önkéntes)',
    ws_play_billing: 'Google Play Kozmetikai Csomag (490 Ft)',
    ws_lemon_squeezy: 'Lemon Squeezy MoR Webes Csomag',
    ws_cfg_note: 'Külső fizetési/hirdetési kulcsok forráskódon kívül:',
    ws_ad_ok: '+150 Kozmetikai Kredit jóváírva!',
    ws_ad_fail: 'Hirdetés nem érhető el (8 mp Fail-Fast) — offline játék zavartalan.',
    ws_billing_info: 'Play Billing válasz: {reason}',
    ws_lemon_unconfigured: 'Lemon Squeezy URL még [TÖLTENDŐ] a vasfront-config.json-ban.',
    settings_tab_general: 'Általános & Grafika',
    settings_tab_legal: 'Adatvédelem (0 PII) & EU AI Act',
    legal_title: 'Adatvédelmi Nyilatkozat (0 PII) & EU AI Act Átláthatóság'
  },
  {
    btn_workshop: 'Workshop',
    workshop_title: 'Cosmetic Workshop (0 Pay-to-Win)',
    ws_zero_p2w: '100% 0 Pay-to-Win guarantee: all skins, FX and passes are strictly visual only!',
    ws_tab_skins: 'Vehicle Skins',
    ws_tab_fx: 'Muzzle FX & Badges',
    ws_tab_pass: 'Season Pass & Store',
    ws_credits: 'Cosmetic Credits',
    ws_unlock: 'Unlock',
    ws_equip: 'Equip',
    ws_equipped: 'Equipped',
    ws_watch_ad: 'Opt-In Rewarded Video (+150 CC)',
    ws_play_billing: 'Google Play Cosmetic Pack ($1.49)',
    ws_lemon_squeezy: 'Lemon Squeezy MoR Web Pack',
    ws_cfg_note: 'External billing/ad keys stored outside source:',
    ws_ad_ok: '+150 Cosmetic Credits granted!',
    ws_ad_fail: 'Rewarded ad unavailable (8s Fail-Fast) — offline play unaffected.',
    ws_billing_info: 'Play Billing result: {reason}',
    ws_lemon_unconfigured: 'Lemon Squeezy URL is still [TÖLTENDŐ] in vasfront-config.json.',
    settings_tab_general: 'General & Graphics',
    settings_tab_legal: 'Privacy (0 PII) & EU AI Act',
    legal_title: 'Privacy Policy (0 PII) & EU AI Act Transparency'
  }
);

export const VEHICLE_SKINS = [
  { id: 'steel_default', pattern: 'steel', nameHu: 'Szabvány Acél', nameEn: 'Standard Steel', cost: 0, color: '#5c6773' },
  { id: 'desert_storm', pattern: 'desert', nameHu: 'Sivatagi Vihar', nameEn: 'Desert Storm', cost: 120, color: '#b49a73' },
  { id: 'cyber_cyan', pattern: 'cyber', nameHu: 'Kiber Cián', nameEn: 'Cyber Cyan', cost: 150, color: '#00E5FF' },
  { id: 'gold_armor', pattern: 'gold', nameHu: 'Arany Páncél', nameEn: 'Gold Armor', cost: 220, color: '#FFB300' },
  { id: 'arctic_camo', pattern: 'arctic', nameHu: 'Sarkvidéki Álcázás', nameEn: 'Arctic Camo', cost: 180, color: '#cfdbe6' },
  { id: 'volcanic_red', pattern: 'volcanic', nameHu: 'Vulkáni Parázs', nameEn: 'Volcanic Ember', cost: 250, color: '#FF3B30' }
];

export const MUZZLE_FX = [
  { id: 'classic_orange', nameHu: 'Klasszikus Láng', nameEn: 'Classic Orange', cost: 0, hex: 0xffa726, css: '#ffa726' },
  { id: 'cyber_cyan', nameHu: 'Plazma Cián', nameEn: 'Plasma Cyan', cost: 110, hex: 0x00e5ff, css: '#00E5FF' },
  { id: 'uv_green', nameHu: 'UV Zöld Ion', nameEn: 'UV Green Ion', cost: 140, hex: 0x76ff03, css: '#76FF03' },
  { id: 'crimson_thermite', nameHu: 'Termit Vörös', nameEn: 'Crimson Thermite', cost: 190, hex: 0xff3b30, css: '#FF3B30' }
];

export const COMMANDER_BADGES = [
  { id: 'badge_recruit', nameHu: 'Vasfront Pajzs', nameEn: 'Vasfront Shield', cost: 0, color: '#00E5FF', shape: 'M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6z' },
  { id: 'badge_iron', nameHu: 'Vörös Ék', nameEn: 'Iron Wedge', cost: 90, color: '#FF3B30', shape: 'M12 2l9 18H3z' },
  { id: 'badge_eagle', nameHu: 'Acél Szárny', nameEn: 'Steel Wing', cost: 120, color: '#76FF03', shape: 'M2 12l10-8 10 8-10 4z' },
  { id: 'badge_titan', nameHu: 'Titán Hatszög', nameEn: 'Titan Hex', cost: 160, color: '#00E5FF', shape: 'M12 2l8.5 5v10L12 22l-8.5-5V7z' },
  { id: 'badge_solar', nameHu: 'Arany Csillag', nameEn: 'Solar Star', cost: 200, color: '#FFB300', shape: 'M12 2l2.9 6.2L22 9.2l-5 4.8 1.2 7-6.2-3.4L5.8 21 7 14 2 9.2l7.1-1z' },
  { id: 'badge_omega', nameHu: 'Omega Korona', nameEn: 'Omega Crown', cost: 260, color: '#F0F6FC', shape: 'M3 18h18v3H3zm1-3L2 6l6 4 4-6 4 6 6-4-2 9z' }
];

const SEASON_TIERS = Array.from({ length: 10 }, (_, idx) => ({
  tier: idx + 1,
  xpReq: (idx + 1) * 120,
  freeRewardHu: `+${(idx + 1) * 40} Kozmetikai Kredit`,
  freeRewardEn: `+${(idx + 1) * 40} Cosmetic Credits`,
  premiumRewardHu: idx % 2 === 0 ? 'Exkluzív Parancsnoki Jelvény' : 'Különleges Torkolattűz',
  premiumRewardEn: idx % 2 === 0 ? 'Exclusive Commander Badge' : 'Custom Muzzle Tracer FX'
}));

export class MonetizationAndLegalSystem {
  constructor(sim, entities, progression, hud) {
    this.sim = sim;
    this.entities = entities;
    this.progression = progression;
    this.hud = hud;
    this.lastActionMsg = '';

    // Apply saved cosmetics immediately on startup
    this.applySkin(this.progression.state.activeSkin || 'steel_default', true);
    this.applyMuzzleFx(this.progression.state.activeMuzzleFx || 'classic_orange', true);
    this.applyBadge(this.progression.state.activeBadge || 'badge_recruit', true);
  }

  _isHu() {
    return getLanguage() !== 'en';
  }

  applySkin(skinId, silent = false) {
    const skin = VEHICLE_SKINS.find((s) => s.id === skinId);
    if (!skin) return false;
    const st = this.progression.state;
    if (!st.unlockedSkins.includes(skinId)) {
      if (st.cosmeticCredits < skin.cost) return false;
      st.cosmeticCredits -= skin.cost;
      st.unlockedSkins.push(skinId);
    }
    st.activeSkin = skinId;
    this.entities.setPlayerArmorSkin(this.sim.playerFaction, skin.pattern);
    this.progression.save();
    if (!silent) audioEngine.playUi('build');
    return true;
  }

  applyMuzzleFx(fxId, silent = false) {
    const fx = MUZZLE_FX.find((f) => f.id === fxId);
    if (!fx) return false;
    const st = this.progression.state;
    if (!st.unlockedMuzzleFx.includes(fxId)) {
      if (st.cosmeticCredits < fx.cost) return false;
      st.cosmeticCredits -= fx.cost;
      st.unlockedMuzzleFx.push(fxId);
    }
    st.activeMuzzleFx = fxId;
    this.sim.muzzleFxColorHex = fx.hex;
    this.progression.save();
    if (!silent) audioEngine.playUi('build');
    return true;
  }

  applyBadge(badgeId, silent = false) {
    const badge = COMMANDER_BADGES.find((b) => b.id === badgeId);
    if (!badge) return false;
    const st = this.progression.state;
    if (!st.unlockedBadges.includes(badgeId)) {
      if (st.cosmeticCredits < badge.cost) return false;
      st.cosmeticCredits -= badge.cost;
      st.unlockedBadges.push(badgeId);
    }
    st.activeBadge = badgeId;
    this.progression.save();
    this._renderHudBadge(badge);
    if (!silent) audioEngine.playUi('build');
    return true;
  }

  _renderHudBadge(badge) {
    const slot = document.getElementById('hud-badge-slot');
    if (!slot || !badge) return;
    slot.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" style="vertical-align:middle"><path d="${badge.shape}" fill="${badge.color}"/></svg>`;
  }

  async triggerOptInRewardedAd() {
    const res = await nativeBridge.showRewardedAd('workshop_credits');
    if (res && res.ok) {
      this.progression.state.cosmeticCredits += res.rewardCredits || 150;
      this.progression.save();
      this.lastActionMsg = t('ws_ad_ok');
      audioEngine.playUi('build');
      return { ok: true, credits: this.progression.state.cosmeticCredits };
    }
    this.lastActionMsg = t('ws_ad_fail');
    return { ok: false, reason: res?.reason || 'unavailable' };
  }

  async triggerPlayBilling(skuId = 'vasfront_cosmetic_pack_01') {
    const res = await nativeBridge.purchaseCosmetic(skuId);
    if (res && res.ok) {
      this.progression.state.premiumPass = true;
      this.progression.state.cosmeticCredits += 600;
      this.progression.save();
    }
    this.lastActionMsg = t('ws_billing_info', { reason: res?.reason || 'OK' });
    return res;
  }

  triggerLemonSqueezyCheckout() {
    const cfg = nativeBridge.getMonetizationConfig();
    const ok = nativeBridge.openExternalCheckout(cfg.lemonSqueezyUrl);
    if (!ok) {
      this.lastActionMsg = t('ws_lemon_unconfigured');
    }
    return ok;
  }

  renderWorkshopModal(titleEl, bodyEl, tab = 'skins') {
    titleEl.textContent = t('workshop_title');
    const st = this.progression.state;
    const isHu = this._isHu();
    const cfg = nativeBridge.getMonetizationConfig();

    bodyEl.innerHTML = `
      <div class="panel-block">
        <div class="option-row" style="justify-content:space-between">
          <span style="color:var(--uv-green);font-weight:700">${t('ws_zero_p2w')}</span>
          <strong style="color:var(--gold);font-family:var(--font-mono)">${t('ws_credits')}: ${st.cosmeticCredits} CC</strong>
        </div>
        ${this.lastActionMsg ? `<div class="v-item-desc" style="color:var(--cyan)">${this.lastActionMsg}</div>` : ''}
        <div class="option-row">
          <button class="hud-btn ${tab === 'skins' ? 'active' : ''}" data-ws-tab="skins">${t('ws_tab_skins')}</button>
          <button class="hud-btn ${tab === 'fx' ? 'active' : ''}" data-ws-tab="fx">${t('ws_tab_fx')}</button>
          <button class="hud-btn ${tab === 'pass' ? 'active' : ''}" data-ws-tab="pass">${t('ws_tab_pass')}</button>
        </div>
      </div>
      <div id="ws-tab-slot"></div>
    `;

    const slot = document.getElementById('ws-tab-slot');
    if (tab === 'skins') {
      slot.innerHTML = `<div class="v-list">${VEHICLE_SKINS.map((sk) => {
        const unlocked = st.unlockedSkins.includes(sk.id);
        const equipped = st.activeSkin === sk.id;
        return `
          <div class="v-item" style="border-left:4px solid ${sk.color}">
            <div class="v-item-info">
              <div class="v-item-title">${isHu ? sk.nameHu : sk.nameEn}</div>
              <div class="v-item-desc">${unlocked ? '✓' : `${sk.cost} CC`} • 0 Pay-to-Win</div>
            </div>
            <button class="hud-btn ${equipped ? 'active' : unlocked || st.cosmeticCredits >= sk.cost ? 'green' : 'disabled'}" data-skin-id="${sk.id}">
              ${equipped ? t('ws_equipped') : unlocked ? t('ws_equip') : `${t('ws_unlock')} (${sk.cost})`}
            </button>
          </div>
        `;
      }).join('')}</div>`;
      slot.querySelectorAll('[data-skin-id]').forEach((b) => {
        b.addEventListener('click', () => {
          this.applySkin(b.dataset.skinId);
          this.renderWorkshopModal(titleEl, bodyEl, 'skins');
        });
      });
    } else if (tab === 'fx') {
      slot.innerHTML = `
        <div class="v-list" style="margin-bottom:8px">
          ${MUZZLE_FX.map((fx) => {
            const unlocked = st.unlockedMuzzleFx.includes(fx.id);
            const equipped = st.activeMuzzleFx === fx.id;
            return `
              <div class="v-item" style="border-left:4px solid ${fx.css}">
                <div class="v-item-info">
                  <div class="v-item-title">${isHu ? fx.nameHu : fx.nameEn}</div>
                  <div class="v-item-desc">${unlocked ? '✓' : `${fx.cost} CC`}</div>
                </div>
                <button class="hud-btn ${equipped ? 'active' : unlocked || st.cosmeticCredits >= fx.cost ? 'green' : 'disabled'}" data-fx-id="${fx.id}">
                  ${equipped ? t('ws_equipped') : unlocked ? t('ws_equip') : `${t('ws_unlock')} (${fx.cost})`}
                </button>
              </div>
            `;
          }).join('')}
        </div>
        <div class="v-list">
          ${COMMANDER_BADGES.map((bd) => {
            const unlocked = st.unlockedBadges.includes(bd.id);
            const equipped = st.activeBadge === bd.id;
            return `
              <div class="v-item">
                <div class="option-row">
                  <svg width="22" height="22" viewBox="0 0 24 24"><path d="${bd.shape}" fill="${bd.color}"/></svg>
                  <div class="v-item-info">
                    <div class="v-item-title">${isHu ? bd.nameHu : bd.nameEn}</div>
                    <div class="v-item-desc">${unlocked ? '✓' : `${bd.cost} CC`}</div>
                  </div>
                </div>
                <button class="hud-btn ${equipped ? 'active' : unlocked || st.cosmeticCredits >= bd.cost ? 'green' : 'disabled'}" data-badge-id="${bd.id}">
                  ${equipped ? t('ws_equipped') : unlocked ? t('ws_equip') : `${t('ws_unlock')} (${bd.cost})`}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
      slot.querySelectorAll('[data-fx-id]').forEach((b) => b.addEventListener('click', () => {
        this.applyMuzzleFx(b.dataset.fxId);
        this.renderWorkshopModal(titleEl, bodyEl, 'fx');
      }));
      slot.querySelectorAll('[data-badge-id]').forEach((b) => b.addEventListener('click', () => {
        this.applyBadge(b.dataset.badgeId);
        this.renderWorkshopModal(titleEl, bodyEl, 'fx');
      }));
    } else {
      slot.innerHTML = `
        <div class="panel-block" style="margin-bottom:8px">
          <div class="option-row">
            <button id="ws-btn-ad" class="hud-btn green active">${t('ws_watch_ad')}</button>
            <button id="ws-btn-billing" class="hud-btn gold">${t('ws_play_billing')}</button>
            <button id="ws-btn-lemon" class="hud-btn">${t('ws_lemon_squeezy')}</button>
          </div>
          <div class="v-item-desc">${t('ws_cfg_note')} AdMob=${cfg.rewardedAdUnitId} | LemonSqueezy=${cfg.lemonSqueezyUrl}</div>
        </div>
        <div class="v-list">
          ${SEASON_TIERS.map((tr) => {
            const reached = (st.seasonXp || 0) >= tr.xpReq;
            return `
              <div class="v-item" style="${reached ? 'border-color:var(--uv-green)' : ''}">
                <div class="v-item-info">
                  <div class="v-item-title">Szezon ${tr.tier}/10 (${tr.xpReq} XP)</div>
                  <div class="v-item-desc">Ingyenes: ${isHu ? tr.freeRewardHu : tr.freeRewardEn} • Bérlet: ${isHu ? tr.premiumRewardHu : tr.premiumRewardEn}</div>
                </div>
                <span style="color:${reached ? 'var(--uv-green)' : 'var(--text-muted)'}">${reached ? '✓' : '○'}</span>
              </div>
            `;
          }).join('')}
        </div>
      `;
      document.getElementById('ws-btn-ad').addEventListener('click', async () => {
        await this.triggerOptInRewardedAd();
        this.renderWorkshopModal(titleEl, bodyEl, 'pass');
      });
      document.getElementById('ws-btn-billing').addEventListener('click', async () => {
        await this.triggerPlayBilling();
        this.renderWorkshopModal(titleEl, bodyEl, 'pass');
      });
      document.getElementById('ws-btn-lemon').addEventListener('click', () => {
        this.triggerLemonSqueezyCheckout();
        this.renderWorkshopModal(titleEl, bodyEl, 'pass');
      });
    }

    bodyEl.querySelectorAll('[data-ws-tab]').forEach((b) => {
      b.addEventListener('click', () => this.renderWorkshopModal(titleEl, bodyEl, b.dataset.wsTab));
    });
  }

  renderLegalSection(container) {
    if (!container) return;
    const isHu = this._isHu();
    container.innerHTML = `
      <div id="legal-content-box" class="panel-block" style="margin-top:8px">
        <strong style="color:var(--cyan)">${t('legal_title')}</strong>
        ${isHu ? `
          <div class="v-item-desc"><strong>1. Adatvédelem (0 PII):</strong> A Vasfront semmilyen személyazonosításra alkalmas adatot (0 PII: nincs név, email, telefonszám, GPS, IMEI vagy reklámazonosító gyűjtés) nem kér és nem továbbít. A hadjárat- és ranghaladás helyben tárolódik; az online ranglistán kizárólag az általad megadott névtelen parancsnoki becenév jelenik meg. A jutalmazott videók kizárólag önkéntes, gombnyomásra induló horgonyok.</div>
          <div class="v-item-desc"><strong>2. EU AI Act (2024/1689, 50. cikk) Átláthatóság:</strong> A játék 3D grafikai és textúra-elemei, taktikai AI-parancsnokai és bizonyos kód-/dokumentációs elemei mesterséges intelligencia segítségével, emberi szakmai felügyelet mellett készültek. A harci AI 100%-ban offline, determinisztikus szabályrendszeren fut az eszközödön; biometrikus azonosítás vagy felhasználói profilalkotás nincs.</div>
        ` : `
          <div class="v-item-desc"><strong>1. Privacy Policy (0 PII):</strong> Vasfront collects zero personally identifiable information (0 PII: no real names, emails, phone numbers, GPS, device IDs, or tracking profiles). Progress is stored locally on your device; online leaderboards display only your chosen anonymous commander nickname. Rewarded ads are strictly opt-in and user-initiated.</div>
          <div class="v-item-desc"><strong>2. EU AI Act (Regulation 2024/1689 Art. 50) Transparency:</strong> Procedural visual assets, code/documentation scaffolding, and tactical battle commanders were authored with AI assistance under human review. In-game tactical bots run 100% offline on-device with zero biometric processing or behavioral profiling.</div>
        `}
      </div>
    `;
  }
}
