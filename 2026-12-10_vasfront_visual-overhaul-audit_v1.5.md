# Vasfront v1.5 — AAA Vizuális Újraépítés & 4 Rétegű Autonóm Audit

- **Projekt:** `com.ain.vasfront` (`Vasfront`)
- **Verzió:** `v1.5` (`versionCode = 10500 + GITHUB_RUN_NUMBER`)
- **Dátum:** 2026-12-10
- **Kiadási fókusz:** A korábbi blokk-primitív prototípus-látvány teljes cseréje fotorealisztikus procedurális PBR harci járművekre, monumentális épületekre, drámai csatatérre, GLSL szuperfegyver-effektekre és ikonozott Red Alert 2 taktikai HUD-ra — 100% offline WebGL2, 0 Ft stack, 0 PII.

## 1. Javított vizuális hiányosságok (v1.3 → v1.5)

- **Járműmodellek (`entities.js`):** A sima egyszínű doboz-primitívek helyett kézzel egyesített (`mergeColoredParts`) többalkatrészes 3D `InstancedMesh` katonai modellek:
  - Nehéz tank: ferde elülső páncéllemez, lánctalpak 12 futógörgővel, reaktív páncél-blokkok (ERA), alacsony profilú torony kupolával, rádióantennával, koaxiális géppuskával és **dupla ágyúcsővel** (füstelszívó dob + torkolatfék).
  - Rakétás jármű: 6×6 páncélozott alváz + döntött 6 csöves MLRS kilövőkonténer robbanófejekkel.
  - Harci helikopter: Apache/Comanche jellegű lopakodó törzs, csonkszárnyak rakétakonténerekkel, 4 lapátos főrotor + áttetsző forgási korong + külön forgó farokrotor.
  - Felderítő & Ércgyűjtő: 4×4 páncélos buggy radarral és 6×6 ipari bányateherautó aranyérc-platóval.
  - Sötét fegyveracél PBR test + külön ragyogó frakció-LED taktikai csíkok (`#FF3B30`, `#00E5FF`, `#FFB300`).
- **Fényszórók:** A zavaró, szürke 3D kúpok törölve; helyettük elülső LED lámpalencsék + talajra vetített puha fényfolt (kizárólag éjszaka/esőben).
- **Épületek:** Monumentális, 4-tekercses Tesla-torony forgó plazmakoronával és szövetséges tornyok közötti élő villámívekkel; hiperboloid iker hűtőtornyos Erőmű; tárolósilós Ércfinomító; daruhidas Hadiüzem; erődített Főhadiszállás forgó parabolával.
- **Csatatér (`world.js` & `textures.js`):** 128×128 szegmenses, többrétegű háborús föld/sár/aszfalt terep, 360°-os távoli 3D hegyvonulat a horizonton (`innerR = 162..320`), 120 többágú fazettált arany érckristály-klaszter, harctéri fenyők, beton barikádok és lágy alfa-maszkos égett kráterdecalok (0 z-fighting).
- **Égbolt, Fények & Szuperfegyverek (`renderer.js`, `progression.js`, `combat.js`):**
  - fBM viharfelhős GLSL égbolt (alkonyatkor 0 csillag-artefakt, éjszaka felhőrésekben csillagok).
  - Kamerakövető szűkített árnyék-frustum (`d = 72`), ACES + kalibrált szelektív Bloom (`threshold = 0.88`), dőlt `LineSegments` esőcsíkok.
  - Új Hex-Fresnel GLSL Vaspajzs kupola, 3 rétegű örvénylő GLSL Plazma Ioncsapás, 3D keresztezett X-síkú Tesla-villámok, 4-rotoros pásztázó felderítő drón, nyomjelző lövedékek, tűzgömb + gomolygó füst + 4 dinamikus `PointLight` harci villanás.
- **FPS Nézet (`cameraAndControls.js`):** Kettős nehéz harckocsi-lövegcső 3D torkolattűz-csillaggal, visszarúgással, `near = 0.15`, és közeli szomszédos egységek kamera-belógásának kizárásával.
- **HUD (`hud.css`, `index.html`, `ui.js`):** Felső sáv túlcsordulás és vízszintes görgetősáv 100%-ban megszüntetve; jobb oldali Red Alert 2 építősáv minden épülethez és egységhez egyedi vektoros SVG sziluett-ikonnal; forgó radarpásztázó a taktikai radaron.

## 2. Modulzáró 4 Rétegű Autonóm Audit (v1.5)

- **1. réteg (Működés & Teszt):** Minden JS modul `node --check` 0 hiba; WebGL2 + Three.js r170 headless Chromium M1–M4 verifikáció 0 JS/konzolhibával; 8 mp / 10 mp Fail-Fast időkorlátok érintetlenül megmaradtak.
- **2. réteg (Integráció & Verziószinkron):** Monoton növekvő verzió minden rétegben (`v1.5`, `versionCode = 10500 + GITHUB_RUN_NUMBER`); `vasfront-config.json` érvényes JSON; `.github/workflows/build-vasfront.yml` érvényes YAML, 0 TAB.
- **3. réteg (RF-1–RF-7 & Biztonság):** 0 Ft stack, 0 PII, `[TÖLTENDŐ]` külső kulcsok, `usesCleartextTraffic="false"`, 0 Pay-to-Win.
- **4. réteg (UI & Cél-megfelelés):** AIn paletta (`#0A0E14`, `#121822`, `#00E5FF`, `#76FF03`, `#F0F6FC`, `#FF3B30`), 0 görgetősáv, valós renderelt 15 mp-es előzetes videó kulcskockákon ellenőrizve.
