# BASIC-WASM · 101 BASIC Computer Games (March 1975)

En fullständig **BASIC-tolk kompilerad till WebAssembly** (`public/basic.wasm`) med en **helskärmsklar retroterminal** (VT100/ASR-33) byggd för att köra samtliga program ur David H. Ahls klassiska *101 BASIC Computer Games* (DEC-utgåvan, mars 1975).

**Live-demo (GitHub Pages):** https://joeriks.github.io/basm/

## Snabbstart

```bash
npm install
npm run test       # Hoppar över asc om basic.wasm är uppdaterad + kör alla tester
npm run test:fast  # Kör enbart tester direkt utan WASM-kompilering
npm run bas -- examples/bilspel.bas --watch  # Kör & bevakar .bas lokalt (0 WASM-omladdning)
npm run serve      # Startar lokal webbserver på http://127.0.0.1:8080/ med .bas hot-reload
```

Öppna `http://127.0.0.1:8080/` i webbläsaren och klicka på **⛶ Helskärm** (eller tryck `Alt+Enter` / `F11`) för fullskärmsläge där verktygsfältet automatiskt fälls undan.

## Funktioner i terminalen

- **App-docka & snabb växling (`F1` / `F2` / `F3` / `F4` / `F7`)**: Vänster ikonlist växlar direkt mellan app-lägena **`>_` Terminal** (`F1`), **`🎮` Konsol** (`F4`), **`◫` Split** (`F3`), **`✎` Kod** (`F2`) och **`📁` Filer** (`F7`), samt **`🕹️` Spel** (`Ctrl+K` / `Ctrl+J` för *1975-klassiker* och *Nya exempel*), **`⚙` Inställningar** och **`⛶` Helskärm** (`Alt+Enter` / `F11`). I helskärm fälls både dockan och statuslisten undan automatiskt (för musen till överkanten eller tryck `Ctrl+M` för att visa).
- **Konfigurerbar skärmbredd & auto-skalning**: Välj `72` (ASR-33), `80` (VT100) eller `132` (LA36) kolumner under **⚙ Ställ in** (eller via `WIDTH <kol>` / `MARGIN <kol>` för 40–132 tecken per rad). `Auto`-läget skalar textstorleken automatiskt så att grafiska spel (`3DPLOT`, `DIAMND`, `AMAZIN`, `BOUNCE`, `CALNDR`, `LIFE`, `UGLY`, `BANNER`) aldrig radbryts mitt i en figur, samtidigt som WebAssembly-tolken håller exakt kolumnräkning för `TAB`, `POS` och utskriftszoner.
- **Aktivera autocomplete**: Slå på **Tab-hjälp** under **⚙ Ställ in** (eller skriv `AUTOCOMPLETE ON` / `OFF`) för förslag på kommandon och spelnamn i realtid — t.ex. `OLD R` för att hitta matchande spel. Komplettera med `Tab` / `→`, bläddra med `↑` / `↓` och stäng med `Esc`.
- **4 retroteman**: *Grön VT100* (P31 fosfor), *Bärnsten P3*, *Teletype Papper* (ASR-33) och *Mörk Modern*, samt valfria CRT-skannlinjer och Web Audio-klocka (`CHR$(7)`).
- **Spelbibliotek & nya exempel (`Ctrl+K` / `Ctrl+J`)**: Samlat flikbibliotek (**🕹️ Spel**) med alla 108 klassiska program från *101 BASIC Computer Games* (1975) och egna exempel i `examples/` (`BILSPEL`, `BILPOV`, `KONSOLDEMO`, `FYSIKDEMO`).
- **Snabb lokal `.bas`-utveckling utan WASM-omladdning**: Kör enskilda program i terminalen med `npm run bas -- examples/bilspel.bas --watch` (laddar `basic.wasm` en enda gång), eller spara en `.bas`-fil i `examples/` medan `npm run serve` kör så byggs manifestet om och koden skickas automatiskt in i webbläsarens befintliga WASM-minne (`RELOAD`/`RL` fungerar även manuellt).
- **Redigeringsläge (`F2` / `EDIT`) & Split-läge (`F3` / `SPLIT`)**: Navigera i BASIC-koden med piltangenter (`↑`/`↓`/`←`/`→`, `Home`/`End`, `PageUp`/`PageDown`), markera flera rader med `Shift+pilar` eller musdrag (`Ctrl+A` markerar allt), kopiera/klipp ut/klistra in (`Ctrl+C`/`Ctrl+X`/`Ctrl+V` samt knappar) och rensa all kod med **Rensa kod**. I **Split-läge** visas körläget till vänster och redigeringen till höger (`F6` växlar fokus mellan rutorna). Med **Hotreload** patchar WebAssembly-motorn (`hotReloadProgram`) koden direkt i farten och bevarar variabler, stackar och pågående 2D-fysikkroppar.
- **Textredigerare med filer & mappar (`F7` / `FILES` / `TEXT`)**: Klicka på **📁 Filer** för en fristående text- och kodredigerare med mappträd, sökning, dra-och-släpp mellan mappar, auto-sparning i webbläsaren, filimport/nedladdning samt valfri synk mot en riktig mapp på datorn (`📂 Lokal mapp` och `↻ Uppdatera` för omladdning från disk). Filer som slutar på `.bas` kan laddas och köras direkt i BASIC (`▶ Kör i BASIC` / `F5`).
- **Konsol (`F4` / `CONSOLE` / `GFX`)**: Alternativt split-läge med en konfigurerbar bit-grafik- och 2D-fysikmotor i WebAssembly (`assembly/gfx.ts` & `assembly/physics.ts`) till vänster och kodredigering/Hotreload till höger:
  - **Valbar skärmupplösning (`GRES bredd, höjd` / `GFXW` / `GFXH`)**: Välj mellan flera upplösningar direkt i konsolens verktygsfält (`160×100`, `256×192`, `320×200`, `320×240`, `480×270`, `640×400`) eller ange valfri storlek `64–640 × 64–400` i BASIC med `GRES`/`GFXRES`.
  - **Rita, redigera, rotera & ta bort fysiska 2D-objekt**: Välj **● Boll**, **■ Låda** eller **▬ Vägg** (+ valfri färg i paletten) för att rita nya separata `PHYSBALL`/`PHYSBOX`-objekt på skärmen, eller **✋ Redigera** för att markera, flytta, ändra storlek, rotera med musen/inspektorn och ta bort (`Delete` / **🗑 Ta bort**) synkat i realtid med BASIC-koden. Klicka på valfritt objekt direkt där det befinner sig i scenen (även under rörelse), eller klicka på valfritt kommando/label i kodredigeraren (även kommandon utan parametrar som `PDRAW`, `END`, `GOTO` eller `GRAFIK:`) för att öppna sidopanelen till höger om koden med parametrar och förklaringar. Tänd/släck objekt (`REM [OFF]`) via objektlistan under skärmen.
  - **Aktiviteter på 2D-objekt**: Lägg till rörelse i vald riktning & fart (`PHYSMOVE`), konstant motor/patrull fram och tillbaka (`PHYSDRIVE`), eller kontinuerlig rotation (`PHYSSPIN`) direkt via **⚡ Aktivitet** i inspektorn eller inuti parameterfönstret.
  - **Frivilliga radnummer & namngivna lablar (`GRAFIK:`)**: Du kan skriva BASIC utan radnummer och använda textlablar som `GRAFIK:` + `GOTO GRAFIK`, `GOSUB SUB`, `IF ... THEN`, `ON ... GOTO` och `RESTORE`, samtidigt som klassisk radnumrerad BASIC fungerar precis som vanligt.
  - **Kollisionslägen (`PHYSMODE 0/1/2`)**: Välj mellan **Fysik: Geometri** (`0`, exakt OBB/cirkel-fysik), **Fysik: Pixlar** (`1`, studsa direkt mot ritade pixlar som `LINE`, `FCIRCLE` och `GTEXT`) eller **Fysik: Hybrid** (`2`, både geometriobjekt och pixelterräng) i konsolens verktygsfält.
  - **2D-grafikkommandon**: `GRES`/`GFXRES`, `GCLS`, `COLOR`, `PSET`/`PLOT`, `PRESET`, `LINE`, `RECT`/`FRECT`, `CIRCLE`/`FCIRCLE`, `ELLIPSE`/`FELLIPSE`, `TRI`/`FTRI`, `ROTPOLY`, `FLOOD`, `GSCROLL`, `GRAD`, `CAMERA`, `CLIP`, `SPRDEF`/`SPRROW`/`SPRPIX`/`SPRITE` (skalning, spegling & rotation), `PARTICLE`/`PBURST`/`PSTEP`/`PDRAW`/`PCLEAR`, `GTEXT`, `PALETTE`, `VSYNC`/`FLIP` samt `POINT(x, y)`, `GFXW` och `GFXH`.
  - **2D-fysikmotor**: `PHYSINIT`, `PHYSGRAV`, `PHYSBOUNDS`, `PHYSMODE`, `PHYSBALL`, `PHYSBOX`, `PHYSROT`, `PHYSOMEGA`, `PHYSTORQUE`, `PHYSMOVE`, `PHYSDRIVE`, `PHYSSPIN`, `PHYSENABLE`, `PHYSDEL`, `PHYSPOS`, `PHYSVEL`, `PHYSFORCE`, `PHYSIMP`, `PHYSPROP`, `PHYSSPRING`, `PHYSANCHOR`, `PHYSSTEP`, `PHYSDRAW` samt funktionerna `PHYSX`, `PHYSY`, `PHYSVX`, `PHYSVY`, `PHYSANG`, `PHYSANGVEL`, `PHYSGND`, `PHYSTAG`, `PHYSCOUNT`, `PHYSHIT`, `PHYSRAY`, `RAYX`, `RAYY` och `RAYDIST`.
- **Sidoredigerare (`Ctrl+E`)**: Alternativ källkodsredigerare för större filer, `.bas`-uppladdning/dra-och-släpp och nedladdning som `.bas`.
- **Interaktiva terminalkommandon**:
  - `CATALOG` / `CAT` – Lista inbyggda spel och nya exempel (`CATALOG NYA` för egna)
  - `EDIT` / `ED` / `SPLIT` – Öppna redigeringsläge eller split-läge
  - `OLD <namn>` / `LOAD <namn>` – Ladda ett spel från biblioteket
  - `RUN [rad]`, `LIST [från-till]`, `NEW`, `CONT`, `CLEAR`, `CLS`, `DELETE`, `HELP`
  - `Ctrl+C` – Avbryt pågående körning (`BREAK AT LINE ...`)
  - `Ctrl+L` – Rensa skärmen

## BASIC-dialektstöd i WebAssembly (`assembly/`)

Tolken är skriven från grunden i AssemblyScript och kompileras till `public/basic.wasm` utan externa beroenden:

- **DEC BASIC-PLUS & RSTS/E**: `\` som satsavskiljare, `&` som `PRINT`-förkortning, `!` och `'` som kommentarer, `DEF FN` (enkelradiga & flerradiga med `FNEND`, inklusive `INPUT` inuti funktioner), `CHANGE` (sträng ↔ ASCII-vektor), `PRINT USING` & `IMAGE` / `:`-mallar (`'LLLL`, `'RRRR`, `'CCCC`, `\  \`, `$**##,.##`, `^^^^`), `LEFT`/`RIGHT`/`MID`/`SEG$`/`INSTR`/`POS`/`NUM$`/`CVT$$`, samt efterställda satsmodifierare (`IF`, `UNLESS`, `FOR`, `WHILE`, `UNTIL`, inklusive kedjade modifierare).
- **Matriser (`MAT`)**: `ZER`, `CON`, `IDN`, `RND`, `NUL$`, kopiering, `+`, `-`, `*`, skalär `*`, `TRN`, `INV` (med `DET`), `MAT READ`, `MAT PRINT`, `MAT INPUT` (`NUM`).
- **DEC EduSystem & Dartmouth & HP BASIC**: 3-bokstavsförkortningar (`PRI`, `INP`, `GOT`, `GOS`, `NEX`), sammanskrivna nyckelord (`FORI=1TON-1`, `PTO1STEP-1`), teckenkonstanter (`#A`, `#"Y"`), `INPUT $K` / `INPUT $T(A)` med 8-bitars paritet, `LINPUT`, `ASC(SOH)`, `MIN`/`MAX`, `GOTO ... OF`, `DIM Z$[3]`, `A$[i,j]`, `A=B=0`.
- **Virtuellt filsystem (`vfs.ts`)**: `OPEN ... FOR INPUT|OUTPUT AS FILE #ch`, `CLOSE`, `INPUT #`, `INPUT LINE #`, `PRINT #`, `IF END #ch THEN ...`, `DIM #ch` virtuella arrayer (`mnopfl.bas`/`mnoply.bas`), samt `RECORD`/`GET`/`PUT`/`UNSAVE` (`dogs.bas`) och `CHAIN`.

## Projektstruktur

- `assembly/` – BASIC-tolk i AssemblyScript (`types.ts`, `lexer.ts`, `builtins.ts`, `print_using.ts`, `vfs.ts`, `mat.ts`, `runtime.ts`, `index.ts`)
- `examples/` – Egna nya BASIC-exempel (paketeras separat till `public/examples/`)
- `public/` – WebAssembly-binär (`basic.wasm`), frontend (`index.html`, `styles.css`, `app.js`), klassiskt spelbibliotek (`public/games/`) och nya exempel (`public/examples/`)
- `scripts/` – `audit_corpus.mjs`, `ocr_errata.mjs`, `build_manifest.mjs`, `build_wasm.mjs`, `run_bas.mjs`, `serve.mjs`
- `tests/` – `harness.mjs`, `unit.test.mjs`, `corpus.test.mjs`
- `vendor/101-basic-games/` – Orörd källsamling från `maurymarkowitz/101-BASIC-Computer-Games`

## Upphovsrätt & källor

Programmen i *101 BASIC Computer Games* (Digital Equipment Corp., mars 1975) placerades i **Public Domain** av David H. Ahl. Digitaliseringen kommer från [maurymarkowitz/101-BASIC-Computer-Games](https://github.com/maurymarkowitz/101-BASIC-Computer-Games) (Public Domain). Kända OCR-tryckfel från originalboken/inscanningen dokumenteras och rättas separat i [scripts/ocr_errata.mjs](scripts/ocr_errata.mjs) vid paketering till `public/games/`.
