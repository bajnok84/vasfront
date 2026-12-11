# Vasfront v4.0 — Turbo Storm PBR Technikai Fejlesztési Napló (2026-12-10)

**Projekt:** `com.ain.vasfront` • **Verzió:** `4.0` (`versionCode = 40000+`) • **Státusz:** M1–M4 ellenőrzött WebGL2 + Android Release kész

## 1. Mit kapott a Vasfront v4.0 a WebGL2 (Three.js r170) motorban?
- **Planáris tócsa-tükröződések és Storm PBR (`renderer.js`, `textures.js`):**
  - 512×256 külön render-pass (`reflectionRT`) projektív Fresnel tükröződéssel és esőcsepp-fodrozódással a bázisközponthoz igazított aszfaltkorzókon.
  - Hideg éjszakai vihar-PMREM (`_buildStormNightEnvRT()`), **AgX / ACES Filmic tone mapping**, animált zivatarfelhős égbolt távoli villámlással, FPS esőlencse vízcseppek (`uRainLens`) és vékony szélfútta eső.
- **Aszfaltkorzó és Katonai Bázis-környezet (`world.js`):**
  - `cloneTiledPBR(2, 30)` sötét, repedezett nedves aszfalt (0 nyúlás), homokzsákok, robbanásfalak, égő harckocsironcsok (`ambientFires`), volumetrikus reflektor-őrtornyok villogó vörös jelzőfénnyel, és kizárólag úton kívüli érckristályok / domboldali viharfenyők.
- **Fegyver- és Egység-upgrade (`cameraAndControls.js`, `entities.js`, `combat.js`):**
  - Új játszható **`infantry_squad` (*Tesla osztag*)** 4 katonával, cián halo gyűrűvel és FPS módban kézbe fogott **M41A1 gépkarabéllyal**: mart fegyveracél + 2×2 karbon szövet (`createRiflePBRTextures()`), nyitott CNC red-dot irányzék, tagolt bal kéz + kesztyű + alkar, és éles cián **`38` OLED tárkijelző**.
  - Lopakodó sötét NATO nehéz tank (`heavy_tank`) vízszintes ágyú-torkolattűzzel és tócsába vetülő fényimpulzussal, vékonyított elektromos-cián Tesla ívek és FBM koromfekete, alul tűz-megvilágított füstplüme (`createTurbulentSmokeTexture()`).
- **Brushed-Titanium C&C HUD (`index.html`, `css/hud.css`, `js/ui.js`):**
  - Jobb felső sarokba emelt szegecselt radar sárga FOV látószög-trapézzal, függőleges energiajelzővel és lőszerkártyával; zöld holografikus `RTS → FPS` ugrás-vizor (`#fps-dive-visor`) és világító `KÜLDETÉS TELJESÍTVE` szalag (`#mission-banner`).

## 2. Mi szükséges az Unreal Engine 5 / natív Vulkan mozis grafikához?
A WebView + WebGL2 + 100% procedurális JavaScript geometria hardveres felső korlátját a következő natív technológiák lépik túl, ha egy későbbi fázisban teljes UE5 szintre szeretnénk ugrani:
1. **Natív C++/Vulkan motorváltás:** Android WebView + WebGL2 helyett natív **Unreal Engine 5.4+ (Mobile Forward/Deferred + Vulkan)** vagy **Godot 4.3+ Forward+/Vulkan Mobile** projekt C++/JNI réteggel.
2. **Előre modellezett, csontváz-riggelt 3D művészeti csomag (GLB/FBX):** Blender / Maya / Quixel Megascans alapú nagy poligonszámú (50k–150k háromszög/egység) karakterek és tankok, normál-beégetéssel (*baking*) és motion-capture csontváz-animációval.
3. **Hardveres PBR & posztprocessz textúra-adatbázis:** Előre gyártott 2K–4K **KTX2 / Basis Universal / ASTC** albedo-, roughness-, AO-, height- és emissive-textúrák (`~150–600 MB` APK/asset-pack méret az offline `<1 MB` procedurális WebGL2 csomag helyett).
4. **Hardveres globális megvilágítás és részecskeszimuláció:** Valódi GPU Shadow Cascades, Screen-Space Reflections (SSR), fizikai távolsági *Volumetric Fog*, GPU *Niagara* folyadék/füst részecskefeldolgozás és Android OpenGL ES 3.2 / Vulkan 1.3 eszközigény.
5. **Felhő/munkaállomás build lánc:** A telefonon/felhő konténerben futó könnyű Gradle CI helyett GPU-s Linux/Windows UE5 cook + NDK build szerver.

## 3. Tesztelés és Adatvédelem
- `node --check` + `verify_vasfront.mjs m1..m4`: összesített 4 mérföldkő automatizált WebGL2/DOM/PII ellenőrzés.
- `jq` / YAML / PII (`RF-5`) audit: 0 hiba, 0 személyes adat.
