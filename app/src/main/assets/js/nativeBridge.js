// Vasfront (alfa) 1.3 — Safe Kotlin-JS Haptic, Storage & Commercial Monetization Bridge (0 PII)
const STORAGE_KEY = 'vasfront_profile_v1';

export const nativeBridge = {
  isAndroidNative() {
    return typeof window.VasfrontNative !== 'undefined' && window.VasfrontNative !== null;
  },

  vibrate(profile = 'ui_click') {
    try {
      if (this.isAndroidNative() && typeof window.VasfrontNative.vibrate === 'function') {
        window.VasfrontNative.vibrate(String(profile));
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        const canVibrate = !navigator.userActivation || navigator.userActivation.hasActiveActivation;
        if (canVibrate) {
          const ms = profile === 'explosion' ? [45, 25, 35] : profile === 'cannon' ? 30 : 12;
          navigator.vibrate(ms);
        }
      }
    } catch {
      // Ignore unsupported device vibration errors
    }
  },

  setKeepScreenOn(enabled) {
    try {
      if (this.isAndroidNative() && typeof window.VasfrontNative.setKeepScreenOn === 'function') {
        window.VasfrontNative.setKeepScreenOn(Boolean(enabled));
      }
    } catch {
      // Non-fatal
    }
  },

  saveState(stateObj) {
    const payload = JSON.stringify(stateObj);
    try {
      localStorage.setItem(STORAGE_KEY, payload);
    } catch {
      // Ignore quota errors
    }
    try {
      if (this.isAndroidNative() && typeof window.VasfrontNative.saveProgress === 'function') {
        return Boolean(window.VasfrontNative.saveProgress(payload));
      }
    } catch {
      // Non-fatal
    }
    return true;
  },

  loadState() {
    try {
      if (this.isAndroidNative() && typeof window.VasfrontNative.loadProgress === 'function') {
        const rawNative = window.VasfrontNative.loadProgress();
        if (rawNative && rawNative.length > 2) {
          return JSON.parse(rawNative);
        }
      }
    } catch {
      // Fallback to localStorage
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  showRewardedAd(placement = 'workshop_credits') {
    return new Promise((resolve) => {
      if (this.isAndroidNative() && typeof window.VasfrontNative.showRewardedAd === 'function') {
        const timer = setTimeout(() => resolve({ ok: false, reason: 'bridge_timeout_8s' }), 8500);
        window.onVasfrontRewardedAdResult = (res) => {
          clearTimeout(timer);
          resolve(res || { ok: false, reason: 'empty_result' });
        };
        window.VasfrontNative.showRewardedAd(placement);
      } else {
        resolve({ ok: true, demo: true, rewardCredits: 150, placement });
      }
    });
  },

  purchaseCosmetic(skuId) {
    return new Promise((resolve) => {
      if (this.isAndroidNative() && typeof window.VasfrontNative.purchaseCosmetic === 'function') {
        const timer = setTimeout(() => resolve({ ok: false, reason: 'billing_timeout_8s', sku: skuId }), 8500);
        window.onVasfrontBillingResult = (res) => {
          clearTimeout(timer);
          resolve(res || { ok: false, reason: 'empty_result' });
        };
        window.VasfrontNative.purchaseCosmetic(skuId);
      } else {
        resolve({ ok: false, reason: 'web_demo_only', sku: skuId });
      }
    });
  },

  openExternalCheckout(url) {
    if (this.isAndroidNative() && typeof window.VasfrontNative.openExternalCheckout === 'function') {
      return Boolean(window.VasfrontNative.openExternalCheckout(url || ''));
    }
    if (url && url.startsWith('https://') && !url.includes('[TÖLTENDŐ]')) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    }
    return false;
  },

  getMonetizationConfig() {
    try {
      if (this.isAndroidNative() && typeof window.VasfrontNative.getMonetizationConfig === 'function') {
        return JSON.parse(window.VasfrontNative.getMonetizationConfig());
      }
    } catch {
      // Fallback
    }
    return {
      adsInitialized: false,
      rewardedAdUnitId: window.__VASFRONT_CONFIG__?.rewardedAdUnitId || 'ca-app-pub-3940256099942544/5224354917',
      lemonSqueezyUrl: window.__VASFRONT_CONFIG__?.lemonSqueezyCheckoutUrl || '[TÖLTENDŐ]',
      zeroPayToWin: true
    };
  },

  getDeviceInfo() {
    try {
      if (this.isAndroidNative() && typeof window.VasfrontNative.getDeviceInfo === 'function') {
        return JSON.parse(window.VasfrontNative.getDeviceInfo());
      }
    } catch {
      // Fallback
    }
    return { platform: 'web', versionName: '2.0', versionCode: 20000, piiCollected: false };
  }
};
