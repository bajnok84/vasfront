# Vasfront v2.0 — UE5 PBR & VFX Hibrid RTS + FPS 3D Háborús Játék

**Csomagazonosító:** `com.ain.vasfront` • **Verzió:** `2.0` (`versionCode = 20000+`) • **Kiadás:** APK (Obtainium/Shizuku + itch.io) + AAB (Google Play) + 100% Offline WebGL2 PBR HTML5

## Fő Jellemzők (M1–M4 + v2.0 UE5 PBR & VFX Motor)
1. **UE5 PBR & Hibrid RTS ↔ FPS Motor (M1 + v2.0):**
   - Extrudált, éltört keményfelszíni 3D járműmodellek (`ExtrudeGeometry` + 512×512 hegesztett/koptatott PBR fegyveracél): dupla ágyúcsövű nehéz tank döntött lánctalppal/12 futógörgővel és ERA blokkokkal, Apache harci helikopter áttetsző rotor-elmosódással, 6×6 MLRS rakétás, 4×4 felderítő és 6×6 ipari bányász-ércgyűjtő.
   - Monumentális 5-tekercses Tesla-tornyok élő elektromos ívekkel, 360°-os sziklás Kárpátok-típusú hegyvonulat, 160×160 nedves harctéri terep talajfényes arany érckristályokkal, tankroncsokkal és pásztázó keresőfény-tornyokkal.
   - Egyedi **War-Storm HDRI PMREM** környezet-térkép, **Filmic Color Grading + dinamikus robbanás-kromatikus aberráció (`ShaderPass`)**, kalibrált szelektív Bloom és 1 gombos **BEÜLÉS / KISZÁLLÁS** kettős PBR harckocsi-lövegcsővel + élő harci iránytűvel.
2. **Haladás, 10 Küldetéses Hadjárat & GPU Szuperfegyver-VFX (M2 + v2.0):**
   - 1–50. parancsnoki rang, napi/heti küldetések, 3 frakciós fejlesztési fa, 10 küldetéses hadjárat főellenségekkel, 3 csillagos veteránság.
   - GPU kamera-tájolt puha billboard tűzgömb- és gomolygó füstfelhő-shaderek (0 kemény poligongömb), kiégésmentes Hex-Fresnel *Vaspajzs*, plazma *Ioncsapás*, *Villámvihar* és 4-rotoros *Felderítő Drón*.
3. **0 Ft-os Multiplayer & Heti Versenyek (M3):** WebRTC P2P + Firebase Spark jelzés (4 jegyű privát szoba, 10 mp Fail-Fast párosítás + bot-kitöltés), 5 osztályos ELO liga, 0 PII heti toplista és 3 forgó heti kihívás.
4. **0 Pay-to-Win Üzleti Modell (M4):** Kozmetikai Műhely (6 járműfestés, 4 torkolattűz-effekt, 6 jelvény, 10 szintes Szezonbérlet), önkéntes jutalmazott videó + Play Billing v7 / Lemon Squeezy horgonyok, teljes HU + EN lokalizáció, 0 PII és EU AI Act átláthatóság.

## Automata Build (GitHub Actions)
- Workflow: `.github/workflows/build-vasfront.yml`
- Kimenetek: `vasfront-v2.0.apk`, `vasfront-v2.0.aab`, `vasfront-web-v2.0.zip`
- Külső kulcsok sablonja: `local.properties.example` és `app/src/main/assets/vasfront-config.json`
