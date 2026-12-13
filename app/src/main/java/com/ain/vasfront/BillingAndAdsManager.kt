// Vasfront (alfa) 1.3 — Opt-In Rewarded Ads (AdMob), Play Billing v7 & Lemon Squeezy MoR Hook (8s Fail-Fast, 0 PII)
package com.ain.vasfront

import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.appcompat.app.AppCompatActivity
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import org.json.JSONObject

class BillingAndAdsManager(
    private val activity: AppCompatActivity,
    private val dispatchToJs: (String, JSONObject) -> Unit
) : PurchasesUpdatedListener {

    companion object {
        private const val FAIL_FAST_MS = 8000L
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var adsInitialized = false
    private var billingClient: BillingClient? = null

    fun initializeAsync() {
        activity.runOnUiThread {
            try {
                MobileAds.initialize(activity) {
                    adsInitialized = true
                }
            } catch (_: Exception) {
                adsInitialized = false
            }
        }
    }

    fun showRewardedAd(placement: String) {
        activity.runOnUiThread {
            var completed = false
            val timeoutRunnable = Runnable {
                if (!completed) {
                    completed = true
                    dispatchToJs(
                        "onVasfrontRewardedAdResult",
                        JSONObject().apply {
                            put("ok", false)
                            put("reason", "timeout_8s")
                            put("placement", placement)
                        }
                    )
                }
            }
            mainHandler.postDelayed(timeoutRunnable, FAIL_FAST_MS)

            try {
                val unitId = BuildConfig.REWARDED_AD_UNIT_ID
                val adRequest = AdRequest.Builder().build()
                RewardedAd.load(
                    activity,
                    unitId,
                    adRequest,
                    object : RewardedAdLoadCallback() {
                        override fun onAdLoaded(ad: RewardedAd) {
                            if (completed) return
                            mainHandler.removeCallbacks(timeoutRunnable)
                            var rewarded = false
                            ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                                override fun onAdDismissedFullScreenContent() {
                                    if (completed) return
                                    completed = true
                                    dispatchToJs(
                                        "onVasfrontRewardedAdResult",
                                        JSONObject().apply {
                                            put("ok", rewarded)
                                            put("rewardCredits", if (rewarded) 150 else 0)
                                            put("placement", placement)
                                        }
                                    )
                                }

                                override fun onAdFailedToShowFullScreenContent(err: AdError) {
                                    if (completed) return
                                    completed = true
                                    dispatchToJs(
                                        "onVasfrontRewardedAdResult",
                                        JSONObject().apply {
                                            put("ok", false)
                                            put("reason", err.message)
                                            put("placement", placement)
                                        }
                                    )
                                }
                            }
                            ad.show(activity) {
                                rewarded = true
                            }
                        }

                        override fun onAdFailedToLoad(err: LoadAdError) {
                            if (completed) return
                            completed = true
                            mainHandler.removeCallbacks(timeoutRunnable)
                            dispatchToJs(
                                "onVasfrontRewardedAdResult",
                                JSONObject().apply {
                                    put("ok", false)
                                    put("reason", err.message)
                                    put("placement", placement)
                                }
                            )
                        }
                    }
                )
            } catch (ex: Exception) {
                if (!completed) {
                    completed = true
                    mainHandler.removeCallbacks(timeoutRunnable)
                    dispatchToJs(
                        "onVasfrontRewardedAdResult",
                        JSONObject().apply {
                            put("ok", false)
                            put("reason", ex.message ?: "ad_error")
                            put("placement", placement)
                        }
                    )
                }
            }
        }
    }

    fun purchaseCosmetic(skuId: String) {
        activity.runOnUiThread {
            var completed = false
            val timeoutRunnable = Runnable {
                if (!completed) {
                    completed = true
                    dispatchToJs(
                        "onVasfrontBillingResult",
                        JSONObject().apply {
                            put("ok", false)
                            put("sku", skuId)
                            put("reason", "billing_timeout_8s")
                        }
                    )
                }
            }
            mainHandler.postDelayed(timeoutRunnable, FAIL_FAST_MS)

            try {
                if (billingClient == null) {
                    billingClient = BillingClient.newBuilder(activity)
                        .setListener(this)
                        .enablePendingPurchases(
                            PendingPurchasesParams.newBuilder()
                                .enableOneTimeProducts()
                                .build()
                        )
                        .build()
                }
                val client = billingClient ?: return@runOnUiThread
                client.startConnection(object : BillingClientStateListener {
                    override fun onBillingSetupFinished(result: BillingResult) {
                        if (completed) return
                        if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                            completed = true
                            mainHandler.removeCallbacks(timeoutRunnable)
                            dispatchToJs(
                                "onVasfrontBillingResult",
                                JSONObject().apply {
                                    put("ok", false)
                                    put("sku", skuId)
                                    put("reason", "play_store_unavailable_${result.responseCode}")
                                }
                            )
                            return
                        }
                        val productList = listOf(
                            QueryProductDetailsParams.Product.newBuilder()
                                .setProductId(skuId)
                                .setProductType(BillingClient.ProductType.INAPP)
                                .build()
                        )
                        val queryParams = QueryProductDetailsParams.newBuilder()
                            .setProductList(productList)
                            .build()
                        client.queryProductDetailsAsync(queryParams) { qRes, detailsList ->
                            if (completed) return@queryProductDetailsAsync
                            mainHandler.removeCallbacks(timeoutRunnable)
                            val details: ProductDetails? = detailsList.firstOrNull()
                            if (qRes.responseCode != BillingClient.BillingResponseCode.OK || details == null) {
                                completed = true
                                dispatchToJs(
                                    "onVasfrontBillingResult",
                                    JSONObject().apply {
                                        put("ok", false)
                                        put("sku", skuId)
                                        put("reason", "sku_not_found")
                                    }
                                )
                                return@queryProductDetailsAsync
                            }
                            completed = true
                            val flowParams = BillingFlowParams.newBuilder()
                                .setProductDetailsParamsList(
                                    listOf(
                                        BillingFlowParams.ProductDetailsParams.newBuilder()
                                            .setProductDetails(details)
                                            .build()
                                    )
                                )
                                .build()
                            client.launchBillingFlow(activity, flowParams)
                        }
                    }

                    override fun onBillingServiceDisconnected() {
                        if (!completed) {
                            completed = true
                            mainHandler.removeCallbacks(timeoutRunnable)
                            dispatchToJs(
                                "onVasfrontBillingResult",
                                JSONObject().apply {
                                    put("ok", false)
                                    put("sku", skuId)
                                    put("reason", "billing_disconnected")
                                }
                            )
                        }
                    }
                })
            } catch (ex: Exception) {
                if (!completed) {
                    completed = true
                    mainHandler.removeCallbacks(timeoutRunnable)
                    dispatchToJs(
                        "onVasfrontBillingResult",
                        JSONObject().apply {
                            put("ok", false)
                            put("sku", skuId)
                            put("reason", ex.message ?: "billing_exception")
                        }
                    )
                }
            }
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        if (result.responseCode == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (p in purchases) {
                if (p.purchaseState == Purchase.PurchaseState.PURCHASED && !p.isAcknowledged) {
                    val ack = AcknowledgePurchaseParams.newBuilder()
                        .setPurchaseToken(p.purchaseToken)
                        .build()
                    billingClient?.acknowledgePurchase(ack) { }
                }
                dispatchToJs(
                    "onVasfrontBillingResult",
                    JSONObject().apply {
                        put("ok", true)
                        put("sku", p.products.firstOrNull() ?: "")
                    }
                )
            }
        } else {
            dispatchToJs(
                "onVasfrontBillingResult",
                JSONObject().apply {
                    put("ok", false)
                    put("reason", "purchase_canceled_or_failed_${result.responseCode}")
                }
            )
        }
    }

    fun openExternalCheckout(urlOverride: String?): Boolean {
        val target = urlOverride?.takeIf { it.startsWith("https://") }
            ?: BuildConfig.LEMON_SQUEEZY_URL
        if (!target.startsWith("https://") || target.contains("[TÖLTENDŐ]")) {
            return false
        }
        return try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(target))
            activity.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun getMonetizationConfigJson(): String {
        return JSONObject().apply {
            put("adsInitialized", adsInitialized)
            put("rewardedAdUnitId", BuildConfig.REWARDED_AD_UNIT_ID)
            put("lemonSqueezyUrl", BuildConfig.LEMON_SQUEEZY_URL)
            put("zeroPayToWin", true)
        }.toString()
    }

    fun destroy() {
        mainHandler.removeCallbacksAndMessages(null)
        billingClient?.endConnection()
        billingClient = null
    }
}
