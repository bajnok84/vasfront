// Vasfront (alfa) 1.3 — App Gradle build configuration (Commercial Release Ready)
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val localProps = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}

fun propOrEnv(envKey: String, propKey: String, fallback: String = ""): String {
    return System.getenv(envKey)?.takeIf { it.isNotBlank() }
        ?: localProps.getProperty(propKey)?.takeIf { it.isNotBlank() }
        ?: fallback
}

fun escapeBuildConfig(raw: String): String =
    raw.replace("\\", "\\\\").replace("\"", "\\\"")

val ciRunNumber = System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 0
val admobAppId = propOrEnv(
    "VASFRONT_ADMOB_APP_ID",
    "vasfront.admob.appId",
    "ca-app-pub-3940256099942544~3347511713"
)
val rewardedAdUnitId = propOrEnv(
    "VASFRONT_REWARDED_AD_UNIT_ID",
    "vasfront.admob.rewardedUnitId",
    "ca-app-pub-3940256099942544/5224354917"
)
val lemonSqueezyUrl = propOrEnv(
    "VASFRONT_LEMON_SQUEEZY_URL",
    "vasfront.lemonsqueezy.checkoutUrl",
    "[TÖLTENDŐ]"
)

android {
    namespace = "com.ain.vasfront"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.ain.vasfront"
        minSdk = 26
        targetSdk = 35
        versionCode = 20000 + ciRunNumber
        versionName = "2.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        manifestPlaceholders["admobAppId"] = admobAppId
        buildConfigField("String", "REWARDED_AD_UNIT_ID", "\"${escapeBuildConfig(rewardedAdUnitId)}\"")
        buildConfigField("String", "LEMON_SQUEEZY_URL", "\"${escapeBuildConfig(lemonSqueezyUrl)}\"")
    }

    val keystorePath = propOrEnv("VASFRONT_KEYSTORE_FILE", "vasfront.keystore.file")
    val keystoreFile = if (keystorePath.isNotBlank()) rootProject.file(keystorePath) else null
    val hasReleaseKeystore = keystoreFile != null && keystoreFile.exists()

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                storeFile = keystoreFile
                storePassword = propOrEnv("VASFRONT_KEYSTORE_PASSWORD", "vasfront.keystore.password")
                keyAlias = propOrEnv("VASFRONT_KEY_ALIAS", "vasfront.key.alias", "vasfront")
                keyPassword = propOrEnv("VASFRONT_KEY_PASSWORD", "vasfront.key.password")
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = if (hasReleaseKeystore) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }

    androidResources {
        noCompress += listOf("js", "json", "css", "html", "glsl")
    }

    packaging {
        resources {
            excludes += setOf(
                "META-INF/LICENSE*",
                "META-INF/NOTICE*",
                "META-INF/DEPENDENCIES"
            )
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.android.gms:play-services-ads:23.6.0")
    implementation("com.android.billingclient:billing-ktx:7.1.1")
}
