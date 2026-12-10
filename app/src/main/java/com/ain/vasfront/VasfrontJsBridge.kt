// Vasfront (alfa) 1.3 — Native Kotlin-JS Haptic, Storage & Commercial Monetization Bridge (0 PII)
package com.ain.vasfront

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject

class VasfrontJsBridge(
    private val activity: AppCompatActivity,
    private val billingAndAds: BillingAndAdsManager,
    private val onToggleWakeLock: (Boolean) -> Unit
) {
    private val prefs by lazy {
        activity.getSharedPreferences("vasfront_local_state", Context.MODE_PRIVATE)
    }

    private val vibrator: Vibrator? by lazy {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val mgr = activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            mgr?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }

    @JavascriptInterface
    fun vibrate(profile: String) {
        val vib = vibrator ?: return
        if (!vib.hasVibrator()) return

        val (timings, amplitudes) = when (profile) {
            "cannon" -> longArrayOf(0, 42) to intArrayOf(0, 220)
            "missile" -> longArrayOf(0, 22, 24, 30) to intArrayOf(0, 140, 0, 190)
            "hit" -> longArrayOf(0, 28) to intArrayOf(0, 165)
            "explosion" -> longArrayOf(0, 65, 35, 45) to intArrayOf(0, 255, 0, 180)
            "enter_fps" -> longArrayOf(0, 20, 30, 35) to intArrayOf(0, 130, 0, 210)
            "build" -> longArrayOf(0, 18, 25, 22) to intArrayOf(0, 110, 0, 150)
            "superweapon" -> longArrayOf(0, 80, 40, 90, 40, 60) to intArrayOf(0, 255, 0, 255, 0, 200)
            "victory" -> longArrayOf(0, 35, 45, 55, 45, 75) to intArrayOf(0, 160, 0, 210, 0, 255)
            "defeat" -> longArrayOf(0, 95, 55, 95) to intArrayOf(0, 200, 0, 150)
            else -> longArrayOf(0, 14) to intArrayOf(0, 90)
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vib.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1))
            } else {
                @Suppress("DEPRECATION")
                vib.vibrate(timings, -1)
            }
        } catch (_: SecurityException) {
            // Ignore device policy restrictions
        }
    }

    @JavascriptInterface
    fun setKeepScreenOn(enabled: Boolean) {
        onToggleWakeLock(enabled)
    }

    @JavascriptInterface
    fun saveProgress(json: String): Boolean {
        return try {
            prefs.edit().putString("profile_json", json).apply()
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun loadProgress(): String {
        return prefs.getString("profile_json", "") ?: ""
    }

    @JavascriptInterface
    fun showRewardedAd(placement: String) {
        billingAndAds.showRewardedAd(placement)
    }

    @JavascriptInterface
    fun purchaseCosmetic(skuId: String) {
        billingAndAds.purchaseCosmetic(skuId)
    }

    @JavascriptInterface
    fun openExternalCheckout(urlOverride: String): Boolean {
        return billingAndAds.openExternalCheckout(urlOverride)
    }

    @JavascriptInterface
    fun getMonetizationConfig(): String {
        return billingAndAds.getMonetizationConfigJson()
    }

    @JavascriptInterface
    fun getDeviceInfo(): String {
        return JSONObject().apply {
            put("platform", "android")
            put("versionName", BuildConfig.VERSION_NAME)
            put("versionCode", BuildConfig.VERSION_CODE)
            put("sdkInt", Build.VERSION.SDK_INT)
            put("piiCollected", false)
        }.toString()
    }
}
