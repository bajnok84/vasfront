# Vasfront (alfa) 1.3 — ProGuard / R8 Keep Rules
-keepattributes *Annotation*
-keepattributes JavascriptInterface

-keepclassmembers class com.ain.vasfront.VasfrontJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class com.ain.vasfront.VasfrontJsBridge { *; }
-keep class com.ain.vasfront.BillingAndAdsManager { *; }
-keep class com.google.android.gms.ads.** { *; }
-keep class com.android.billingclient.api.** { *; }
