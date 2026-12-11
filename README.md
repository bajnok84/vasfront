# Vasfront v4.0 — Turbo Storm PBR Hibrid RTS + FPS 3D Háborús Játék

**Csomagazonosító:** `com.ain.vasfront` • **Verzió:** `4.0` (`versionCode = 40000+`) • **Kiadás:** APK (Obtainium/Shizuku + itch.io) + AAB (Google Play) + 100% Offline WebGL2 PBR HTML5

## Újdonságok v4.0 (Turbo Storm PBR & Harci Frissítés)
1. **Valós idejű Víztócsa-tükröződés és Esős Éjszakai PBR (`renderer.js`, `textures.js`):**
   - 512×256 valós idejű planáris tükörkép-renderelés (`reflectionRT` + vágósík + projektív 5-mintás Fresnel elmosás + animált esőcsepp-fodrozódás) az úttest és a bázistér víztócsáin.
   - Dedikált hideg vihar-éjszakai PMREM környezet-térkép (`_buildStormNightEnvRT()`), animált zivatarfelhős égbolt távoli villámlással, **AgX / ACES Filmic tónusleképezés**, szelektív Bloom, és **FPS esőlencse vízcsepp-shader** (`uRainLens`).
2. **Nedves Aszfalt Korzó & Ipari Katona Bázis (`world.js`):**
   - Torzításmentes `cloneTiledPBR(2, 30)` sötét esőáztatta aszfaltutak szaggatott taktikai sávval, beton szegélyekkel, sötét nyolcszögletű bázisparkettával és többrétegű vihar-fenyőkkel a külső dombokon (út-érctisztítás szigorú folyosómaszkkal).
   - Hullámlemezes acél bunkerek meleg borostyán szellőzőkkel, lőszeres homokzsák-állások, moduláris beton robbanásfalak, égő tankroncsok, vörös jelzőfényű őrtornyok lefelé irányított volumetrikus reflektorokkal.
3. **Játszható Páncélozott Gyalogság (`Tesla osztag`), Machined M41A1 Gépkarabély & Stealth MBT (`cameraAndControls.js`, `entities.js`, `combat.js`):**
   - `infantry_squad`: 4 fős páncélozott gyalogsági raj cián kijelölő gyűrűvel, zöld taktikai gyémánt jelzővel, 40-es tárkapacitással és azonnali `BEÜLÉS (FPS)` támogatással.
   - Részletgazdag elsőszemélyű **M41A1 gépkarabély** `createRiflePBRTextures()` (mart fegyveracél + 2×2 karbon szövet), átlátszó CNC reflex red-dot irányzék, éles cián **`38` OLED digitális tárkijelző**, tagolt kesztyűs bal kéz/alkar és többirányú `createMuzzleFlameTexture()` torkolattűz + dinamikus fényimpulzus.
   - Finomhangolt elektromos-cián Tesla villámívek (`0x66f0ff`) és turbulens füstszövet (`createTurbulentSmokeTexture()`) meleg tűzfény-aláfestéssel.
4. **Szálcsiszolt Titán C&C Ipari HUD (`index.html`, `hud.css`, `ui.js`):**
   - Jobb felső sarokba integrált szegecselt radar sárga látómező-trapézzal, szegmentált függőleges energiajelzővel és alatta elhelyezett fegyver/lőszer kártyával.
   - Holografikus zöld **`RTS → FPS`** bevetési ugrás-vizor (`#fps-dive-visor`) és világító zöld **`KÜLDETÉS TELJESÍTVE`** hatszögletű győzelmi szalag.

## Teljes Játékrendszer (M1–M4)
- **M1:** 3 frakció (*Vörös Vas*, *Kék Szövetség*, *Arany Konzorcium*), klasszikus jobb oldali építősáv, valós idejű **BEÜLÉS / KISZÁLLÁS** FPS harci nézet, teljes HU + EN lokalizáció.
- **M2:** 1–50. parancsnoki rangrendszer, 3 frakciós fejlesztési fa, 10 küldetéses hadjárat + Skirmish, 3 csillagos veteránság, időzített Szuperfegyverek.
- **M3:** 0 Ft WebRTC P2P + Firebase Spark szobák (4 jegyű privát kód + 10 mp Fail-Fast bot-kitöltés), 5 osztályos ELO liga, 0 PII heti toplista.
- **M4:** 0 Pay-to-Win Kozmetikai Műhely, opcionális jutalmazott videó + Play Billing / MoR horgonyok, 0 PII és EU AI Act átláthatóság.

## Automata Build (GitHub Actions)
- Workflow: `.github/workflows/build-vasfront.yml`
- Kimenetek: `vasfront-v4.0.apk`, `vasfront-v4.0.aab`, `vasfront-web-v4.0.zip`
- Külső kulcsok sablonja: `local.properties.example` és `app/src/main/assets/vasfront-config.json`
