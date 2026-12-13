# Vasfront v2.0 — UE5 PBR & VFX Motor Fejlesztés & 4 Rétegű Autonóm Audit

- **Csomagazonosító:** `com.ain.vasfront`
- **Verzió:** `v2.0` (`versionCode = 20000 + GITHUB_RUN_NUMBER`)
- **Dátum:** 2026-12-10
- **Architektúra:** Natív Android Kotlin héj + 100% offline GPU-gyorsított Three.js r170 WebGL2 PBR & GLSL motor (`InstancedMesh` + objektum-pooling), 0 Ft stack, 0 PII, 0 Pay-to-Win.

## 1. UE5-szintű Vizuális & Render Motor Újítások (v1.5 → v2.0)

- **Procedurális 512×512 PBR textúrák & egyedi GLSL shaderek (`textures.js`):**
  - 512×512 nedves háborús sár/repedezett föld PBR textúrák (`createTerrainPBRTextures`, `repeat = 14`), 512×512 hegesztett/koptatott fegyveracél PBR páncél (`createArmorPBRTextures`), 512×512 beton és alap-platform textúrák (`createBasePadTexture`, `createConcreteHazardTextures`), 256×256 bazalt sziklatextúra (`createRockPBRTextures`).
  - Lágy, 0-keményszélű 256×256 fBM füst- (`createSoftSmokeTexture`), tűzgömb- (`createFireballTexture`), forgási rotor-elmosódás (`createRotorBlurTexture`) és arany érc-talajfény (`createOreGroundGlowTexture`) sprite textúrák.
  - Fejlett GLSL anyagok: rétegzett viharfelhős égbolt, Voronoi belső csillogású arany érckristály, többszörösen elágazó Tesla-villám, áttetsző Hex-Fresnel `Vaspajzs` kupola, koncentrált örvénylő `Ioncsapás` plazmaoszlop, volumetrikus keresőfény-sugár (`createVolumetricBeamMaterial`) és HDR filmes utófeldolgozás (`createCinematicGradeShader`).
- **Háborús Csatatér & 360°-os Hegyvonulat (`world.js`):**
  - 160×160 szegmenses nedves harctéri domborzat kerekített lánctalp-nyomokkal, kráterekkel, érc-talaj elszíneződéssel és láthatatlan textúrasűrűségű külső terepszoknyával (`repeat = 63`).
  - 360°-os sziklás Kárpátok-típusú hegyvonulat a távoli horizonton (`innerR = 162..335`), 7-ágú arany érckristály-telepek vulkanikus sziklatalapzaton, organikus harctéri fenyők, csonkolt fatörzsek, beton barikádok, acél sündisznó tankcsapdák, 8 kiégett tankroncs és 8 lassan pásztázó keresőfény-torony.
- **Extrudált Járművek, Monumentális Tesla & GPU Billboard VFX (`entities.js`, `combat.js`, `progression.js`):**
  - Kemény poligonális robbanásgömbök teljes cseréje GPU kamera-tájolt puha billboard tűzgömb- (`MAX_PARTICLES = 560`) és gomolygó füstfelhő- (`MAX_SMOKE = 340`) instanced shaderekre.
  - `THREE.ExtrudeGeometry` (éltöréssel) ferde páncéltestű dupla ágyúcsövű nehéz tank (trapéz lánctalp, 12 futógörgő, ERA blokkok, füstelszívó dob, torkolatfék, LED jelzés), Apache harci helikopter (rakétakonténerek, áttetsző rotor-korong, farokrotor), 6×6 MLRS rakétás, 4×4 felderítő IFV és 6×6 ipari bányász-ércgyűjtő.
  - 5-tekercses monumentális Tesla-tornyok élő elektromos ívekkel és alap-reflektorral; kiégésmentes plazma `Ioncsapás` sötét örvénygallérral és 8 sugárirányú villámnyúlvánnyal.
- **War-Storm HDRI, Filmic Grading & PBR FPS Optika (`renderer.js`, `cameraAndControls.js`, `hud.css`, `index.html`, `ui.js`, `config.js`, `nativeBridge.js`, `app/build.gradle.kts`):**
  - Egyedi War-Storm HDRI PMREM környezet-térkép, `EffectComposer` + `UnrealBloomPass` + `ShaderPass(createCinematicGradeShader)` dinamikus robbanás-kromatikus pulzussal (`triggerImpactPulse`), PBR textúrázott kettős FPS harckocsi-ágyúcsövek mozgás közbeni rugózással, görgetősáv-mentes HUD, SVG sziluett-ikonok és élő azimut iránytű (`#fps-compass`).

## 2. Modulzáró 4 Rétegű Autonóm Audit (v2.0)

1. **1. réteg (Működés & Teszt):**
   - `node --check` minden JS modulon: 0 hiba.
   - Headless Chromium WebGL2 (`verify_vasfront.mjs`) M1, M2, M3 és M4 teljes futása: `VERIFICATION PASSED` (0 JS/konzolhiba).
   - 225 képkockás élő WebGL2 PBR előzetes (`vasfront_preview_15s.mp4`, 15.00 mp, H.264 + AAC, 4,5 MB) mind a 4 kulcskockája vizuálisan ellenőrizve.
2. **2. réteg (Integráció & Verziószinkron):**
   - Egységes `v2.0` / `versionCode = 20000 + GITHUB_RUN_NUMBER` az `app/build.gradle.kts`, `config.js`, `nativeBridge.js`, `index.html` és `README.md` fájlokban.
   - Érvényes `vasfront-config.json` (`jq`), érvényes és 0-TAB `.github/workflows/build-vasfront.yml` (`ruby -ryaml`).
3. **3. réteg (RF-1–RF-7 & Biztonság):**
   - 0 Ft stack, 0 Pay-to-Win, `[TÖLTENDŐ]` külső kulcsok, `android:usesCleartextTraffic="false"`, `rg` 0-PII ellenőrzés 0 találattal.
4. **4. réteg (UI & Cél-megfelelés):**
   - AIn paletta (`#0A0E14`, `#121822`, `#00E5FF`, `#76FF03`, `#F0F6FC`, `#FF3B30`), 0 vízszintes görgetősáv, teljes HU + EN lokalizáció, Android 14–16 fekvő Immersive mód.
