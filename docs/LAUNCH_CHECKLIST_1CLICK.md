# Vasfront v1.3 — 1-Klikk INDÍT Publikálási Ellenőrzőlista (Táblázatmentes)

1. **GitHub repó feltöltés:** Hozz létre egy új repót (pl. `bajnok84/vasfront`) és másold bele a teljes `vasfront/` mappát (`.github/workflows/build-vasfront.yml` fájllal együtt).
2. **GitHub Secrets beállítása (opcionális éles kiadáshoz):**
   - `VASFRONT_KEYSTORE_BASE64`: Saját Play/Obtainium `.jks` kulcs Base64-ben (`[TÖLTENDŐ]` — hiányában a CI automatikusan teszt aláírást generál).
   - `VASFRONT_KEYSTORE_PASSWORD` / `VASFRONT_KEY_ALIAS` / `VASFRONT_KEY_PASSWORD`: A kulcs adatai (`[TÖLTENDŐ]`).
   - `VASFRONT_ADMOB_APP_ID` és `VASFRONT_REWARDED_AD_UNIT_ID`: Éles AdMob azonosítók (`[TÖLTENDŐ]` — alapértelmezettként Google teszt ID fut).
   - `VASFRONT_LEMON_SQUEEZY_URL`: Opcionális MoR pénztár link (`[TÖLTENDŐ]`).
3. **1-klikk Automata Build indítása:** GitHubon nyisd meg az **Actions → Vasfront Release Build → Run workflow** gombot! Pár percen belül elkészül a `vasfront-v1.3.apk`, a `vasfront-v1.3.aab` és a `vasfront-web-v1.3.zip`.
4. **Obtainium / Shizuku telepítés telefonra:** Add hozzá az Obtainiumban a GitHub repó URL-t (`https://github.com/bajnok84/vasfront`) — minden új kiadás automatikusan frissül a telefonodon!
5. **itch.io publikálás (0 Ft):** Töltsd fel a `vasfront-web-v1.3.zip` (HTML5 böngészős játék) és `vasfront-v1.3.apk` fájlokat a `STORE_LISTING_ITCHIO_HU_EN.md` szövegével + `vasfront_icon.png` / `vasfront_feature_graphic.png` képekkel.
6. **Google Play Console feltöltés:** Töltsd fel a `vasfront-v1.3.aab` csomagot, másold be a `STORE_LISTING_GOOGLE_PLAY_HU_EN.md` szöveget, add meg a `PRIVACY_POLICY_HU_EN.md` linkjét és jelöld az „Adatgyűjtés nincs (0 PII)” opciót.
