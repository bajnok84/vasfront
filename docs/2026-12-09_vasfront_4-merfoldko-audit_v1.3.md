# Vasfront (alfa) 1.3 — 4 Mérföldköves Autonóm 4 Rétegű Audit Jelentés

**Csomag:** `com.ain.vasfront` • **Verziósorozat:** `v1.0` (`10000`) → `v1.1` (`10100`) → `v1.2` (`10200`) → `v1.3` (`10300`)  
**Dátum:** 2026-12-09 • **Költség:** 0 Ft • **Adattűzfal / PII:** 0 PII (100% tiszta)

---

## Mérföldkő 1 (`v1.0`) — Alap RTS ↔ FPS 3D Harci Motor
- **1. réteg (Kód, logika, Fail-Fast):** Minden JS modul (`node --check`) és WebGL2/Three.js r170 futás hiba nélkül ellenőrizve (`InstancedMesh`, `ObjectPool`, `ACESFilmicToneMapping`, `PCFSoftShadowMap`, `PMREMGenerator`, `UnrealBloomPass`).
- **2. réteg (Integráció & Android):** Natív Kotlin `WebViewAssetLoader` (`https://appassets.androidplatform.net`), `VasfrontJsBridge` haptikus profilok, `WakeLock`, fekvő Immersive mód, GitHub Actions YAML + `bash -n` 0 hibával.
- **3. réteg (RF-1–RF-7 szűrő):** 0 sor kód chatbe, 0 PII, 0 Ft stack.
- **4. réteg (UI & Cél):** Egységes AIn–Zik paletta, HU+EN nyelvváltó, 3 frakció AI, automata ércgyűjtő, sima 1 gombos BEÜLÉS/KISZÁLLÁS FPS harc.
- **Önjavítás (Auto-Fix):** Javítva a lefordítatlan toast kulcs (`t(nameKey)`), az oldalsáv kártyaigazítása, a külső terepszoknya, az inline SVG favicon (404 megszüntetve) és a `navigator.vibrate` aktiválási őr.
- **Státusz:** `Modulzáró 4/4 audit: OK` (Drive: `vasfront-v1.0-M1.zip`).

## Mérföldkő 2 (`v1.1`) — Szintek, Fejlesztések, 10 Küldetéses Hadjárat & Újítások
- **1. réteg (Kód & logika):** 1–50. rangrendszer XP-görbével, napi/heti küldetések, 3 frakciós fejlesztési fa, 10 küldetéses hadjárat + 4 főellenség-erőd, 8 mp `AbortController` Fail-Fast felhőszinkron.
- **2. réteg (Integráció):** Élő stat-frissítés aktív és új egységekre, 3 csillagos veteránság (FPS-ben 2× XP, 3D arany/cián jelzés), *Vaspajzs*, *Villámvihar*, *Ioncsapás* és *Felderítő Drón*.
- **3. réteg (RF szűrő):** Felhővégpont forráskódon kívül (`[TÖLTENDŐ]`), 0 PII.
- **4. réteg (UI & Cél):** Headless Chrome M2 verifikáció 0 hibával, minden szuperfegyver és 3★ veterán vizuálisan ellenőrizve.
- **Státusz:** `Modulzáró 4/4 audit: OK` (Drive: `vasfront-v1.1-M2.zip`).

## Mérföldkő 3 (`v1.2`) — 0 Ft-os Multiplayer, Ligák & Heti Versenyek
- **1. réteg (Kód & logika):** WebRTC P2P (`RTCPeerConnection` + `RTCDataChannel`) + Firebase Spark jelzés, 4 jegyű privát szobakód, 10 mp Fail-Fast gyorspárosítás + azonnali AI bot-kitöltés.
- **2. réteg (Integráció):** 5 osztályos liga (*Bronz* → *Főparancsnok*), K=32 ELO, heti forgó kihívások (*5 perces Villámháború*, *FPS Tank-párbaj*, *Végtelen Hullám-túlélés*).
- **3. réteg (RF szűrő):** Heti toplista kizárólag parancsnoki becenévvel (0 PII), konfiguráció `vasfront-config.json`-ba kiszervezve.
- **4. réteg (UI & Cél):** Chrome M3 teszt (privát szoba, 10 mp Fail-Fast timeout, ELO, 3 bajnokságmód) 0 hibával.
- **Státusz:** `Modulzáró 4/4 audit: OK` (Drive: `vasfront-v1.2-M3.zip`).

## Mérföldkő 4 (`v1.3`) — Piaci & Monetizációs Csomag (Fehér-Üzem)
- **1. réteg (Kód & logika):** `BillingAndAdsManager.kt` (Google Play Billing v7 `PendingPurchasesParams`, AdMob teszt jutalmazott videó 8 mp Fail-Fasttal, HTTPS Lemon Squeezy MoR horgony).
- **2. réteg (Integráció):** Élő 3D PBR járműfestés-frissítés (`unitHullMat` + `factionMaterials`), torkolattűz-effektek, SVG jelvények, 10 szintes Szezonbérlet, ProGuard szabályok, `APPLICATION_ID` placeholder.
- **3. réteg (RF szűrő):** 100% 0 Pay-to-Win, 0 beégetett kulcs (`local.properties.example` + GitHub Secrets), 0 PII és EU AI Act (50. cikk) nyilatkozat HU+EN nyelven az appban és fájlban is.
- **4. réteg (UI & Cél):** Chrome M4 teszt 0 hibával, áruházi leírások (Google Play + itch.io), 1-klikk publikálási lista és AIn–Zik promóciós képek (`vasfront_icon`, `vasfront_feature_graphic`) elkészítve.
- **Státusz:** `Modulzáró 4/4 audit: OK` (Drive: `vasfront-v1.3-M4-release-ready.zip` + `vasfront-web-v1.3-itchio.zip`).
