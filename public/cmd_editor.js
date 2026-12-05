// Universal BASIC instruction parameter schemas, parser, and updater (zero DOM dependencies).

function pNum(key, label, desc, defaultVal, min = -10000, max = 10000, step = 1, optional = false, omitWhenDefault = false) {
  return { key, label, desc, type: 'number', defaultVal, min, max, step, optional, omitWhenDefault };
}

function pColor(key, label, desc, defaultVal = 7, optional = true, omitWhenDefault = false) {
  return { key, label, desc, type: 'color', defaultVal, min: 0, max: 15, step: 1, optional, omitWhenDefault };
}

function pAngle(key, label, desc, defaultVal = 0, optional = true, omitWhenDefault = true) {
  return { key, label, desc, type: 'angle', defaultVal, min: -360, max: 360, step: 5, optional, omitWhenDefault };
}

function pMass(key, label, desc, defaultVal = 1, optional = true) {
  return { key, label, desc, type: 'mass', defaultVal, min: 0, max: 1000, step: 0.1, optional, omitWhenDefault: false };
}

function pBool(key, label, desc, defaultVal = 0, optional = true) {
  return { key, label, desc, type: 'bool01', defaultVal, min: 0, max: 1, step: 1, optional, omitWhenDefault: false };
}

function pText(key, label, desc, defaultVal = '', optional = false) {
  return { key, label, desc, type: 'text', defaultVal, optional, omitWhenDefault: false };
}

const BALL_PARAMS = [
  pNum('id', 'Objekt-ID', 'Unikt nummer (0–63) som identifierar objektet i fysikmotorn.', 0, 0, 63, 1),
  pNum('x', 'Position X', 'Vågrät mittpunkt på grafikskärmen (0 = vänster).', 160, -200, 740, 1),
  pNum('y', 'Position Y', 'Lodrät mittpunkt på grafikskärmen (0 = topp).', 100, -200, 500, 1),
  pNum('r', 'Radie', 'Bollens radie i pixlar (t.ex. 4–60).', 8, 2, 160, 1),
  pMass('mass', 'Massa', '0 = fast/orörlig boll, >0 = påverkas av tyngdkraft och krockar.', 1),
  pColor('color', 'Färg (0–15)', 'Färgindex ur konsolens 16-färgspalett.', 10, true),
  pNum('bounce', 'Studs (elasticitet)', 'Fart som bevaras vid krock (0.0 = ingen studs, 1.0 = full studs).', 0.75, 0, 1, 0.05, true),
  pNum('fric', 'Friktion', 'Ytfriktion mot golv och andra objekt (0.0 = halt, 1.0 = starkt grepp).', 0.2, 0, 1, 0.05, true),
  pAngle('angle', 'Vinkel (grader)', 'Startvinkel i grader (0–359°). Visar rotationsriktning.', 0, true, true),
];

const BOX_PARAMS = [
  pNum('id', 'Objekt-ID', 'Unikt nummer (0–63) som identifierar objektet i fysikmotorn.', 0, 0, 63, 1),
  pNum('x', 'Position X', 'Vågrät mittpunkt på grafikskärmen (0 = vänster).', 160, -200, 740, 1),
  pNum('y', 'Position Y', 'Lodrät mittpunkt på grafikskärmen (0 = topp).', 100, -200, 500, 1),
  pNum('w', 'Bredd', 'Lådans bredd i pixlar.', 24, 4, 640, 1),
  pNum('h', 'Höjd', 'Lådans höjd i pixlar.', 16, 4, 400, 1),
  pMass('mass', 'Massa', '0 = fast vägg/ramp, >0 = rörlig låda som kan falla och tippa.', 0),
  pColor('color', 'Färg (0–15)', 'Färgindex ur konsolens 16-färgspalett.', 6, true),
  pNum('bounce', 'Studs (elasticitet)', 'Fart som bevaras vid krock (0.0 = ingen studs, 1.0 = full studs).', 0.5, 0, 1, 0.05, true),
  pNum('fric', 'Friktion', 'Ytfriktion mot golv och andra objekt (0.0 = halt, 1.0 = starkt grepp).', 0.3, 0, 1, 0.05, true),
  pAngle('angle', 'Vinkel (grader)', 'Lutning/rotation i grader (0–359°). Rörliga block välter vid krock!', 0, true, true),
];

const PHYS_ID_COMMANDS = new Set([
  'PHYSBALL', 'PHYSBOX', 'PHYSROT', 'PHYSOMEGA', 'PHYSANGVEL', 'PHYSTORQUE',
  'PHYSMOVE', 'PHYSDRIVE', 'PHYSSPIN',
  'PHYSENABLE', 'PHYSDEL', 'PHYSPOS', 'PHYSVEL', 'PHYSFORCE',
  'PHYSIMP', 'PHYSPROP', 'SPRDEF', 'SPRROW', 'SPRPIX', 'SPRITE',
]);

export const COMMAND_PARAM_SCHEMAS = {
  PHYSINIT: {
    title: 'PHYSINIT — Initiera 2D-fysikvärld',
    desc: 'Nollställer alla fysikkroppar och sätter världens tyngdkraft i X- och Y-led.',
    params: [
      pNum('gx', 'Tyngdkraft X', 'Vågrät acceleration (px/s²). 0 = ingen sidvind.', 0, -2000, 2000, 10, true),
      pNum('gy', 'Tyngdkraft Y', 'Lodrät acceleration (px/s²). Positivt = nedåt (t.ex. 420). 0 = tyngdlöst.', 420, -2000, 2000, 10, true),
    ],
  },
  PHYSGRAV: {
    title: 'PHYSGRAV — Ändra tyngdkraft',
    desc: 'Ändrar gravitationen i X- och Y-led utan att ta bort befintliga objekt.',
    params: [
      pNum('gx', 'Tyngdkraft X', 'Vågrät acceleration i px/s².', 0, -2000, 2000, 10),
      pNum('gy', 'Tyngdkraft Y', 'Lodrät acceleration i px/s² (positivt = nedåt).', 420, -2000, 2000, 10),
    ],
  },
  PHYSBOUNDS: {
    title: 'PHYSBOUNDS — Världens väggar & golv',
    desc: 'Bestämmer skärmramen som objekt studsar mot (ange 0 som enda värde för att stänga av gränser).',
    params: [
      pNum('x0', 'Vänsterkant (X0)', 'Minsta X-koordinat innan vänster vägg.', 0, -200, 640, 1),
      pNum('y0', 'Överkant (Y0)', 'Minsta Y-koordinat (t.ex. 14 under HUD-raden).', 0, -200, 400, 1, true),
      pNum('x1', 'Högerkant (X1)', 'Största X-koordinat vid höger vägg (upp till 640).', 320, 10, 800, 1, true),
      pNum('y1', 'Golv (Y1)', 'Största Y-koordinat vid golvet (upp till 400).', 200, 10, 600, 1, true),
      pNum('bounce', 'Väggstuds', 'Hur mycket golv och väggar studsar (0.0–1.0).', 0.7, 0, 1, 0.05, true),
    ],
  },
  PHYSMODE: {
    title: 'PHYSMODE — Fysikens kollisionsläge',
    desc: 'Välj om fysiken krockar mot geometri (0), ritade pixlar (1) eller både geometri och pixlar (2).',
    params: [
      pNum('mode', 'Kollisionsläge', '0 = Geometri, 1 = Synliga pixlar, 2 = Hybrid (båda).', 0, 0, 2, 1),
      pNum('bg', 'Bakgrundsfärg (-1 = auto)', 'Färgindex som räknas som luft (-1 använder senaste GCLS-färgen).', -1, -1, 15, 1, true, true),
      pNum('bounce', 'Pixelstuds', 'Elasticitet vid kollision med pixlar (0.0–1.0).', 0.65, 0, 1, 0.05, true, true),
    ],
  },
  PHYSBALL: {
    title: 'PHYSBALL — Fysisk cirkel / boll',
    desc: 'Skapar eller uppdaterar en boll (massa = 0 gör den fast).',
    params: BALL_PARAMS,
  },
  PHYSBOX: {
    title: 'PHYSBOX — Fysisk låda / ramp',
    desc: 'Skapar eller uppdaterar en rektangel eller roterad plattform (OBB).',
    params: BOX_PARAMS,
  },
  PHYSROT: {
    title: 'PHYSROT — Rotera fysikobjekt',
    desc: 'Sätter objektets vinkel direkt i grader.',
    params: [
      pNum('id', 'Objekt-ID', 'Vilket objekt (0–63) som ska roteras.', 0, 0, 63, 1),
      pAngle('angle', 'Vinkel (grader)', 'Ny vinkel i grader.', 0, false, false),
    ],
  },
  PHYSOMEGA: {
    title: 'PHYSOMEGA — Sätt vinkelhastighet',
    desc: 'Ger ett rörligt objekt en direkt rotationshastighet i grader per sekund.',
    params: [
      pNum('id', 'Objekt-ID', 'Vilket objekt (0–63) som ska snurra.', 0, 0, 63, 1),
      pNum('degPerSec', 'Grader / sekund', 'Positiv = medurs, negativ = moturs.', 90, -1440, 1440, 15),
    ],
  },
  PHYSANGVEL: {
    title: 'PHYSANGVEL — Sätt vinkelhastighet',
    desc: 'Ger ett rörligt objekt en direkt rotationshastighet i grader per sekund.',
    params: [
      pNum('id', 'Objekt-ID', 'Vilket objekt (0–63) som ska snurra.', 0, 0, 63, 1),
      pNum('degPerSec', 'Grader / sekund', 'Positiv = medurs, negativ = moturs.', 90, -1440, 1440, 15),
    ],
  },
  PHYSTORQUE: {
    title: 'PHYSTORQUE — Lägg på vridmoment',
    desc: 'Applicerar ett roterande vridmoment på objektet under nästa fysiksteg.',
    params: [
      pNum('id', 'Objekt-ID', 'Vilket objekt (0–63) som påverkas.', 0, 0, 63, 1),
      pNum('torque', 'Vridmoment', 'Styrka och riktning på vridningen.', 5000, -100000, 100000, 500),
    ],
  },
  PHYSMOVE: {
    title: 'PHYSMOVE — Rörelse i riktning & fart',
    desc: 'Ger ett objekt en startfart (rörlig kropp) eller glidrörelse (fast vägg) i vald vinkel och hastighet.',
    params: [
      pNum('id', 'Objekt-ID', 'Vilket objekt (0–63) som ska röra sig.', 0, 0, 63, 1),
      pAngle('dir', 'Riktning (grader)', '0° = höger, 90° = nedåt, 180° = vänster, 270° = uppåt.', 0, false, false),
      pNum('speed', 'Fart (px/s)', 'Hastighet i riktningens pil.', 100, -2000, 2000, 10),
    ],
  },
  PHYSDRIVE: {
    title: 'PHYSDRIVE — Motor / patrullrörelse',
    desc: 'Driver ett objekt med konstant fart i riktning (och studsar fram/tillbaka om sträcka > 0 anges).',
    params: [
      pNum('id', 'Objekt-ID', 'Vilket objekt (0–63) som ska drivas.', 0, 0, 63, 1),
      pAngle('dir', 'Riktning (grader)', '0° = höger, 90° = nedåt, 180° = vänster, 270° = uppåt.', 0, false, false),
      pNum('speed', 'Fart (px/s)', 'Motorns hastighet i px/s (0 = stäng av motor).', 80, -2000, 2000, 10),
      pNum('dist', 'Patrullsträcka (px)', '0 = fortsätt rakt fram, >0 = pendla fram och tillbaka denna sträcka.', 0, 0, 640, 10, true, true),
    ],
  },
  PHYSSPIN: {
    title: 'PHYSSPIN — Kontinuerlig rotation',
    desc: 'Får både rörliga och fasta objekt (t.ex. väderkvarnar eller flippers) att snurra jämnt varje steg.',
    params: [
      pNum('id', 'Objekt-ID', 'Vilket objekt (0–63) som ska snurra.', 0, 0, 63, 1),
      pNum('degPerSec', 'Rotationsfart (grader/s)', 'Positiv = medurs, negativ = moturs, 0 = stanna.', 90, -1440, 1440, 15),
    ],
  },
  PHYSENABLE: {
    title: 'PHYSENABLE — Tänd / släck fysikobjekt',
    desc: 'Aktiverar (1) eller pausar (0) ett objekt under körning.',
    params: [
      pNum('id', 'Objekt-ID', 'Objekt-ID (0–63).', 0, 0, 63, 1),
      pBool('on', 'Aktiv (1/0)', '1 = aktiv i simulering/ritning, 0 = avslagen.', 1, true),
    ],
  },
  PHYSDEL: {
    title: 'PHYSDEL — Ta bort fysikobjekt',
    desc: 'Raderar ett objekt och eventuella anslutna fjädrar ur fysikvärlden.',
    params: [pNum('id', 'Objekt-ID', 'Objekt-ID (0–63) att ta bort.', 0, 0, 63, 1)],
  },
  PHYSPOS: {
    title: 'PHYSPOS — Flytta fysikobjekt',
    desc: 'Flyttar ett objekt direkt till koordinat (X, Y).',
    params: [
      pNum('id', 'Objekt-ID', 'Objekt-ID (0–63).', 0, 0, 63, 1),
      pNum('x', 'Position X', 'Ny X-koordinat.', 160, -200, 520, 1),
      pNum('y', 'Position Y', 'Ny Y-koordinat.', 100, -200, 400, 1),
    ],
  },
  PHYSVEL: {
    title: 'PHYSVEL — Sätt hastighet',
    desc: 'Bestämmer objektets linjära hastighet i px/sekund.',
    params: [
      pNum('id', 'Objekt-ID', 'Objekt-ID (0–63).', 0, 0, 63, 1),
      pNum('vx', 'Hastighet X', 'Fart i sidled (px/s).', 0, -2000, 2000, 10),
      pNum('vy', 'Hastighet Y', 'Fart i höjdled (px/s).', 0, -2000, 2000, 10),
    ],
  },
  PHYSFORCE: {
    title: 'PHYSFORCE — Lägg på kraft',
    desc: 'Applicerar en kontinuerlig kraft under nästa PHYSSTEP.',
    params: [
      pNum('id', 'Objekt-ID', 'Objekt-ID (0–63).', 0, 0, 63, 1),
      pNum('fx', 'Kraft X', 'Kraft i sidled.', 0, -5000, 5000, 25),
      pNum('fy', 'Kraft Y', 'Kraft i höjdled.', 0, -5000, 5000, 25),
    ],
  },
  PHYSIMP: {
    title: 'PHYSIMP — Ge rörelseimpuls',
    desc: 'Ger en omedelbar knuff/hopp (t.ex. -290 i Y för ett hopp).',
    params: [
      pNum('id', 'Objekt-ID', 'Objekt-ID (0–63).', 0, 0, 63, 1),
      pNum('ix', 'Impuls X', 'Knuff i sidled.', 0, -2000, 2000, 10),
      pNum('iy', 'Impuls Y', 'Knuff i höjdled (negativ = uppåt).', -200, -2000, 2000, 10),
    ],
  },
  PHYSPROP: {
    title: 'PHYSPROP — Material & tagg',
    desc: 'Ställer in studs, friktion, luftmotstånd och valfri siffertagg.',
    params: [
      pNum('id', 'Objekt-ID', 'Objekt-ID (0–63).', 0, 0, 63, 1),
      pNum('bounce', 'Studs', 'Elasticitet (0.0–1.0).', 0.7, 0, 1, 0.05),
      pNum('fric', 'Friktion', 'Ytfriktion (0.0–1.0).', 0.2, 0, 1, 0.05),
      pNum('drag', 'Luftmotstånd', 'Dämpning av fart per bildruta (t.ex. 0.005).', 0.005, 0, 1, 0.005, true),
      pNum('tag', 'Tagg', 'Valfritt heltal för spellogik.', 0, -9999, 9999, 1, true),
    ],
  },
  PHYSSPRING: {
    title: 'PHYSSPRING — Fjäder mellan två objekt',
    desc: 'Kopplar ihop två fysikobjekt A och B med en elastisk fjäder.',
    params: [
      pNum('sid', 'Fjäder-ID', 'Platsnummer (0–31).', 0, 0, 31, 1),
      pNum('a', 'Objekt A', 'Första kroppens ID.', 0, 0, 63, 1),
      pNum('b', 'Objekt B', 'Andra kroppens ID.', 1, 0, 63, 1),
      pNum('rest', 'Vilolängd', 'Fjäderns naturliga längd i pixlar.', 40, 2, 320, 2, true),
      pNum('k', 'Styhet (k)', 'Fjäderkonstant (högre = hårdare fjäder).', 60, 0, 2000, 5, true),
      pNum('damp', 'Dämpning', 'Motverkar evig gungning.', 2, 0, 100, 0.5, true),
    ],
  },
  PHYSANCHOR: {
    title: 'PHYSANCHOR — Fästpunkt / pendel',
    desc: 'Hänger upp ett fysikobjekt i en fast punkt (AX, AY) på skärmen.',
    params: [
      pNum('sid', 'Fjäder-ID', 'Platsnummer (0–31).', 0, 0, 31, 1),
      pNum('a', 'Objekt-ID', 'Kroppen som hänger i snöret/fjädern.', 0, 0, 63, 1),
      pNum('ax', 'Ankare X', 'Fästpunktens X-koordinat.', 160, -100, 420, 1),
      pNum('ay', 'Ankare Y', 'Fästpunktens Y-koordinat.', 20, -100, 300, 1),
      pNum('rest', 'Längd', 'Snörets/fjäderns vilolängd i pixlar.', 48, 2, 320, 2, true),
      pNum('k', 'Styhet (k)', 'Fjäderkraft mot vilolängden.', 80, 0, 2000, 5, true),
      pNum('damp', 'Dämpning', 'Svängningsdämpning.', 1.8, 0, 100, 0.2, true),
    ],
  },
  PHYSSTEP: {
    title: 'PHYSSTEP — Stega fysiksimulering',
    desc: 'Simulerar alla kroppar, kollisioner och fjädrar ett tidssteg framåt.',
    params: [
      pNum('dt', 'Tidssteg (sek)', 'Simulerad tid per bildruta (0.033 ≈ 30 FPS).', 0.033, 0.001, 0.1, 0.005, true),
      pNum('substeps', 'Delsteg', 'Antal kollisionsiterationer per bildruta (fler = stabilare staplar).', 4, 1, 16, 1, true),
    ],
  },
  PHYSDRAW: {
    title: 'PHYSDRAW — Rita alla fysikobjekt',
    desc: 'Ritar alla aktiva fjädrar, bollar och roterade lådor på 320×200-skärmen.',
    params: [
      pColor('outline', 'Konturfärg', 'Färgindex för kanter (0–15), eller -1 för inga kanter.', 7, true),
    ],
  },
  GRES: {
    title: 'GRES — Välj grafikskärmens upplösning',
    desc: 'Ställer in bredd och höjd på grafikskärmen (64–640 × 64–400 pixlar).',
    params: [
      pNum('w', 'Bredd (px)', 'Skärmens bredd i pixlar (t.ex. 160, 256, 320, 480 eller 640).', 320, 64, 640, 1, true),
      pNum('h', 'Höjd (px)', 'Skärmens höjd i pixlar (t.ex. 100, 192, 200, 240, 270 eller 400).', 200, 64, 400, 1, true),
    ],
  },
  GFXRES: {
    title: 'GFXRES — Välj grafikskärmens upplösning',
    desc: 'Alias för GRES: ställer in bredd och höjd på grafikskärmen (64–640 × 64–400 px).',
    params: [
      pNum('w', 'Bredd (px)', 'Skärmens bredd i pixlar (64–640).', 320, 64, 640, 1, true),
      pNum('h', 'Höjd (px)', 'Skärmens höjd i pixlar (64–400).', 200, 64, 400, 1, true),
    ],
  },
  GCLS: {
    title: 'GCLS — Rensa grafikskärmen',
    desc: 'Fyller hela grafikskärmen med vald bakgrundsfärg.',
    params: [pColor('color', 'Bakgrundsfärg', 'Färgindex (0–15).', 0, true)],
  },
  COLOR: {
    title: 'COLOR — Standardfärger',
    desc: 'Ställer in förvald ritfärg (förgrund) och bakgrundsfärg.',
    params: [
      pColor('fg', 'Förgrundsfärg', 'Standardfärg för ritkommandon utan eget färgargument.', 7, false),
      pColor('bg', 'Bakgrundsfärg', 'Standardfärg vid CLS/GCLS.', 0, true),
    ],
  },
  PSET: {
    title: 'PSET — Rita pixel',
    desc: 'Sätter en enskild pixel vid koordinat (X, Y).',
    params: [
      pNum('x', 'X', 'Vågrät koordinat (0–319).', 160, -320, 640, 1),
      pNum('y', 'Y', 'Lodrät koordinat (0–199).', 100, -200, 400, 1),
      pColor('color', 'Färg', 'Färgindex (0–15).', 7, true),
    ],
  },
  PLOT: {
    title: 'PLOT — Rita pixel',
    desc: 'Alias för PSET: sätter en enskild pixel vid (X, Y).',
    params: [
      pNum('x', 'X', 'Vågrät koordinat (0–319).', 160, -320, 640, 1),
      pNum('y', 'Y', 'Lodrät koordinat (0–199).', 100, -200, 400, 1),
      pColor('color', 'Färg', 'Färgindex (0–15).', 7, true),
    ],
  },
  PRESET: {
    title: 'PRESET — Sudda pixel',
    desc: 'Ritar med bakgrundsfärgen (eller valfri färg) vid (X, Y).',
    params: [
      pNum('x', 'X', 'Vågrät koordinat.', 160, -320, 640, 1),
      pNum('y', 'Y', 'Lodrät koordinat.', 100, -200, 400, 1),
      pColor('color', 'Färg', 'Valfri färgindex (annars bakgrund).', 0, true),
    ],
  },
  LINE: {
    title: 'LINE — Rita linje',
    desc: 'Ritar en rak linje mellan (X1, Y1) och (X2, Y2).',
    params: [
      pNum('x1', 'Start X1', 'Startpunkt X.', 0, -320, 640, 1),
      pNum('y1', 'Start Y1', 'Startpunkt Y.', 0, -200, 400, 1),
      pNum('x2', 'Slut X2', 'Slutpunkt X.', 319, -320, 640, 1),
      pNum('y2', 'Slut Y2', 'Slutpunkt Y.', 199, -200, 400, 1),
      pColor('color', 'Färg', 'Linjens färg (0–15).', 7, true),
    ],
  },
  RECT: {
    title: 'RECT — Rita rektangelram',
    desc: 'Ritar konturen av en rektangel från övre vänstra hörnet (X, Y).',
    params: [
      pNum('x', 'Vänster X', 'Övre vänstra hörnet X.', 10, -320, 640, 1),
      pNum('y', 'Topp Y', 'Övre vänstra hörnet Y.', 20, -200, 400, 1),
      pNum('w', 'Bredd', 'Rektangelns bredd i pixlar.', 40, 1, 640, 1),
      pNum('h', 'Höjd', 'Rektangelns höjd i pixlar.', 24, 1, 400, 1),
      pColor('color', 'Färg', 'Ramfärg (0–15).', 7, true),
    ],
  },
  FRECT: {
    title: 'FRECT — Rita fylld rektangel',
    desc: 'Ritar en solid fylld rektangel från övre vänstra hörnet (X, Y).',
    params: [
      pNum('x', 'Vänster X', 'Övre vänstra hörnet X.', 0, -320, 640, 1),
      pNum('y', 'Topp Y', 'Övre vänstra hörnet Y.', 0, -200, 400, 1),
      pNum('w', 'Bredd', 'Rektangelns bredd i pixlar.', 320, 1, 640, 1),
      pNum('h', 'Höjd', 'Rektangelns höjd i pixlar.', 13, 1, 400, 1),
      pColor('color', 'Färg', 'Fyllnadsfärg (0–15).', 0, true),
    ],
  },
  CIRCLE: {
    title: 'CIRCLE — Rita cirkelram',
    desc: 'Ritar konturen av en cirkel kring (CX, CY) med radie R.',
    params: [
      pNum('cx', 'Centrum X', 'Mittpunkt X.', 160, -320, 640, 1),
      pNum('cy', 'Centrum Y', 'Mittpunkt Y.', 100, -200, 400, 1),
      pNum('r', 'Radie', 'Cirkelns radie i pixlar.', 16, 0, 400, 1),
      pColor('color', 'Färg', 'Konturfärg (0–15).', 7, true),
    ],
  },
  FCIRCLE: {
    title: 'FCIRCLE — Rita fylld cirkel',
    desc: 'Ritar en solid fylld cirkel kring (CX, CY) med radie R.',
    params: [
      pNum('cx', 'Centrum X', 'Mittpunkt X.', 160, -320, 640, 1),
      pNum('cy', 'Centrum Y', 'Mittpunkt Y.', 100, -200, 400, 1),
      pNum('r', 'Radie', 'Cirkelns radie i pixlar.', 16, 0, 400, 1),
      pColor('color', 'Färg', 'Fyllnadsfärg (0–15).', 10, true),
    ],
  },
  ELLIPSE: {
    title: 'ELLIPSE — Rita ellipsram',
    desc: 'Ritar konturen av en ellips med radier RX och RY.',
    params: [
      pNum('cx', 'Centrum X', 'Mittpunkt X.', 160, -320, 640, 1),
      pNum('cy', 'Centrum Y', 'Mittpunkt Y.', 100, -200, 400, 1),
      pNum('rx', 'Radie X', 'Vågrät radie.', 24, 0, 400, 1),
      pNum('ry', 'Radie Y', 'Lodrät radie.', 12, 0, 400, 1),
      pColor('color', 'Färg', 'Konturfärg (0–15).', 7, true),
    ],
  },
  FELLIPSE: {
    title: 'FELLIPSE — Rita fylld ellips',
    desc: 'Ritar en fylld ellips med radier RX och RY.',
    params: [
      pNum('cx', 'Centrum X', 'Mittpunkt X.', 160, -320, 640, 1),
      pNum('cy', 'Centrum Y', 'Mittpunkt Y.', 100, -200, 400, 1),
      pNum('rx', 'Radie X', 'Vågrät radie.', 24, 0, 400, 1),
      pNum('ry', 'Radie Y', 'Lodrät radie.', 12, 0, 400, 1),
      pColor('color', 'Färg', 'Fyllnadsfärg (0–15).', 9, true),
    ],
  },
  TRI: {
    title: 'TRI — Rita triangelram',
    desc: 'Ritar tre linjer mellan tre hörn (X1,Y1), (X2,Y2) och (X3,Y3).',
    params: [
      pNum('x1', 'Hörn 1 X', 'Första hörnet X.', 160, -320, 640, 1),
      pNum('y1', 'Hörn 1 Y', 'Första hörnet Y.', 60, -200, 400, 1),
      pNum('x2', 'Hörn 2 X', 'Andra hörnet X.', 140, -320, 640, 1),
      pNum('y2', 'Hörn 2 Y', 'Andra hörnet Y.', 110, -200, 400, 1),
      pNum('x3', 'Hörn 3 X', 'Tredje hörnet X.', 180, -320, 640, 1),
      pNum('y3', 'Hörn 3 Y', 'Tredje hörnet Y.', 110, -200, 400, 1),
      pColor('color', 'Färg', 'Färgindex (0–15).', 7, true),
    ],
  },
  FTRI: {
    title: 'FTRI — Rita fylld triangel',
    desc: 'Ritar en fylld triangel mellan tre hörn.',
    params: [
      pNum('x1', 'Hörn 1 X', 'Första hörnet X.', 160, -320, 640, 1),
      pNum('y1', 'Hörn 1 Y', 'Första hörnet Y.', 60, -200, 400, 1),
      pNum('x2', 'Hörn 2 X', 'Andra hörnet X.', 140, -320, 640, 1),
      pNum('y2', 'Hörn 2 Y', 'Andra hörnet Y.', 110, -200, 400, 1),
      pNum('x3', 'Hörn 3 X', 'Tredje hörnet X.', 180, -320, 640, 1),
      pNum('y3', 'Hörn 3 Y', 'Tredje hörnet Y.', 110, -200, 400, 1),
      pColor('color', 'Färg', 'Fyllnadsfärg (0–15).', 12, true),
    ],
  },
  ROTPOLY: {
    title: 'ROTPOLY — Roterad regelbunden polygon',
    desc: 'Ritar en valfri N-hörning roterad med vinkel i radianer.',
    params: [
      pNum('cx', 'Centrum X', 'Mittpunkt X.', 160, -320, 640, 1),
      pNum('cy', 'Centrum Y', 'Mittpunkt Y.', 100, -200, 400, 1),
      pNum('r', 'Radie', 'Avstånd till hörnen.', 20, 1, 400, 1),
      pNum('sides', 'Antal hörn', '3 = triangel, 5 = femhörning, 6 = hexagon (3–32).', 6, 3, 32, 1),
      pNum('ang', 'Vinkel (rad)', 'Rotation i radianer.', 0, -6.28, 6.28, 0.1),
      pColor('color', 'Färg', 'Färgindex (0–15).', 11, true),
      pBool('fill', 'Fylld (1/0)', '1 = fylld polygon, 0 = enbart kontur.', 1, true),
    ],
  },
  FLOOD: {
    title: 'FLOOD — Fyll slutet område',
    desc: 'Fyller sammanhängande pixlar av samma färg utgående från (X, Y).',
    params: [
      pNum('x', 'Start X', 'Startpixel X.', 160, 0, 639, 1),
      pNum('y', 'Start Y', 'Startpixel Y.', 100, 0, 399, 1),
      pColor('color', 'Ny färg', 'Färg att fylla med (0–15).', 9, true),
    ],
  },
  GSCROLL: {
    title: 'GSCROLL — Rulla skärmbild',
    desc: 'Skjuter hela skärmbilden DX, DY pixlar och fyller kanten med färg.',
    params: [
      pNum('dx', 'Skjut X', 'Pixlar vågrätt (+ höger, - vänster).', 0, -640, 640, 1),
      pNum('dy', 'Skjut Y', 'Pixlar lodrätt (+ nedåt, - uppåt).', 0, -400, 400, 1),
      pColor('fill', 'Kantfärg', 'Färg på nya blottade kanter (0–15).', 0, true),
    ],
  },
  GRAD: {
    title: 'GRAD — Vertikal toningsbakgrund',
    desc: 'Ritar en mönstrad retrotone (Bayer 2×2-dithering) mellan rad Y0 och Y1.',
    params: [
      pNum('y0', 'Start Y0', 'Översta raden (0–399).', 14, 0, 399, 1),
      pNum('y1', 'Slut Y1', 'Nedersta raden (0–399).', 185, 0, 399, 1),
      pColor('col1', 'Övre färg', 'Färg upptill (0–15).', 1, false),
      pColor('col2', 'Undre färg', 'Färg nedtill (0–15).', 2, false),
    ],
  },
  CAMERA: {
    title: 'CAMERA — 2D-kameraförskjutning',
    desc: 'Förskjuter alla efterföljande ritkommandon med (-X, -Y).',
    params: [
      pNum('x', 'Kamera X', 'Kamerans X-offset i världen.', 0, -2000, 2000, 4),
      pNum('y', 'Kamera Y', 'Kamerans Y-offset i världen.', 0, -2000, 2000, 4, true),
    ],
  },
  CLIP: {
    title: 'CLIP — Urklippsrektangel',
    desc: 'Begränsar all pixelritning till rutan (X, Y, B, H); lämna tomt för fullskärm.',
    params: [
      pNum('x', 'Vänster X', 'Vänsterkant (0–639).', 0, 0, 639, 1, true),
      pNum('y', 'Topp Y', 'Överkant (0–399).', 0, 0, 399, 1, true),
      pNum('w', 'Bredd', 'Bredd i pixlar.', 320, 0, 640, 1, true),
      pNum('h', 'Höjd', 'Höjd i pixlar.', 200, 0, 400, 1, true),
    ],
  },
  GTEXT: {
    title: 'GTEXT — Pixeltext på skärmen',
    desc: 'Ritar 5×7-pixeltext (ASCII A–Z, 0–9, symboler) vid (X, Y).',
    params: [
      pNum('x', 'Position X', 'Start X.', 8, -320, 640, 1),
      pNum('y', 'Position Y', 'Start Y.', 4, -200, 400, 1),
      pText('text', 'Textsträng', 'Text eller BASIC-uttryck att skriva ut.', 'HEJ!'),
      pColor('color', 'Textfärg', 'Färgindex (0–15).', 7, true),
      pNum('scale', 'Skala', 'Textstorlek (1–6).', 1, 1, 6, 1, true),
    ],
  },
  PALETTE: {
    title: 'PALETTE — Ändra palettfärg',
    desc: 'Ersätter en av de 16 färgerna med egna RGB-värden (0–255).',
    params: [
      pColor('idx', 'Färgplats', 'Palettindex (0–15).', 1, false),
      pNum('r', 'Röd (R)', 'Röd komponent (0–255).', 255, 0, 255, 8),
      pNum('g', 'Grön (G)', 'Grön komponent (0–255).', 255, 0, 255, 8),
      pNum('b', 'Blå (B)', 'Blå komponent (0–255).', 255, 0, 255, 8),
    ],
  },
  SPRDEF: {
    title: 'SPRDEF — Definiera pixel-sprite',
    desc: 'Laddar en sprite (upp till 16×16) med hex-siffror 0–F och punkt "." för transparent.',
    params: [
      pNum('id', 'Sprite-ID', 'Platsnummer (0–31).', 0, 0, 31, 1),
      pNum('w', 'Bredd', 'Antal pixlar bred (1–16).', 8, 1, 16, 1),
      pNum('h', 'Höjd', 'Antal pixlar hög (1–16).', 8, 1, 16, 1),
      pText('data', 'Pixelmönster', 'Hex-tecken (0–9, A–F) + "." för genomskinlig.', '...AA...'),
    ],
  },
  SPRROW: {
    title: 'SPRROW — Sätt rad i sprite',
    desc: 'Definierar en rad av en sprite med hex-tecken (0–F, ".").',
    params: [
      pNum('id', 'Sprite-ID', 'Platsnummer (0–31).', 0, 0, 31, 1),
      pNum('row', 'Rad', 'Radindex (0–15).', 0, 0, 15, 1),
      pText('rowStr', 'Radmönster', 'Hex-tecken för raden.', '..AAAA..'),
    ],
  },
  SPRPIX: {
    title: 'SPRPIX — Sätt enskild pixel i sprite',
    desc: 'Ändrar en pixel (X, Y) i en sprite (-1 = genomskinlig).',
    params: [
      pNum('id', 'Sprite-ID', 'Platsnummer (0–31).', 0, 0, 31, 1),
      pNum('x', 'Pixel X', 'X inom spriten (0–15).', 0, 0, 15, 1),
      pNum('y', 'Pixel Y', 'Y inom spriten (0–15).', 0, 0, 15, 1),
      pNum('col', 'Färg (-1..15)', '0–15 eller -1 för genomskinlig.', 7, -1, 15, 1),
    ],
  },
  SPRITE: {
    title: 'SPRITE — Rita sprite',
    desc: 'Ritar en definierad sprite vid (X, Y) med valfri skala, spegling och rotation.',
    params: [
      pNum('id', 'Sprite-ID', 'Sprite-ID (0–31).', 0, 0, 31, 1),
      pNum('x', 'Position X', 'Vänsterkant X på skärmen.', 100, -320, 640, 1),
      pNum('y', 'Position Y', 'Överkant Y på skärmen.', 80, -200, 400, 1),
      pNum('scale', 'Skala', 'Förstoring (1–8).', 1, 1, 8, 1, true),
      pBool('flipX', 'Spegla X', '1 = spegelvänd vågrätt.', 0, true),
      pBool('flipY', 'Spegla Y', '1 = upp och ner.', 0, true),
      pNum('ang', 'Vinkel (rad)', 'Rotation i radianer (t.ex. T*0.08).', 0, -6.28, 6.28, 0.1, true),
    ],
  },
  PARTICLE: {
    title: 'PARTICLE — Skapa enstaka partikel',
    desc: 'Lägger till en rörlig pixelpartikel med egen fart, livslängd och gravitation.',
    params: [
      pNum('x', 'Start X', 'Startposition X.', 160, -320, 640, 1),
      pNum('y', 'Start Y', 'Startposition Y.', 100, -200, 400, 1),
      pNum('vx', 'Fart X', 'Hastighet X per steg.', 2, -50, 50, 0.5),
      pNum('vy', 'Fart Y', 'Hastighet Y per steg.', -2, -50, 50, 0.5),
      pNum('life', 'Livslängd', 'Antal steg partikeln lever.', 20, 1, 500, 1),
      pColor('col', 'Färg', 'Färgindex (0–15).', 10, true),
      pNum('size', 'Storlek', 'Pixelstorlek (1–6).', 1, 1, 6, 1, true),
      pNum('grav', 'Gravitation', 'Acceleration nedåt per steg.', 0.1, -5, 5, 0.05, true),
    ],
  },
  PBURST: {
    title: 'PBURST — Partikelexplosion / gnistor',
    desc: 'Skjuter ut N gnistor i alla riktningar från (X, Y).',
    params: [
      pNum('x', 'Centrum X', 'Explosionspunkt X.', 160, -320, 640, 1),
      pNum('y', 'Centrum Y', 'Explosionspunkt Y.', 100, -200, 400, 1),
      pNum('n', 'Antal', 'Antal partiklar (1–64).', 12, 1, 64, 1, true),
      pNum('spd', 'Fart', 'Utgångshastighet.', 2.2, 0.1, 30, 0.2, true),
      pNum('life', 'Livslängd', 'Ungefärlig livslängd i steg.', 16, 1, 300, 1, true),
      pColor('c1', 'Startfärg', 'Färg i början (0–15).', 10, true),
      pColor('c2', 'Slutfärg', 'Färg innan den slocknar (0–15).', 8, true),
      pNum('grav', 'Gravitation', 'Acceleration nedåt per steg.', 0.15, -5, 5, 0.05, true),
    ],
  },
  PSTEP: {
    title: 'PSTEP — Stega partiklar',
    desc: 'Uppdaterar positioner och livslängd för alla aktiva partiklar.',
    params: [pNum('dt', 'Tidsfaktor', 'Steglängd (standard 1.0).', 1, 0.1, 5, 0.2, true)],
  },
  VSYNC: {
    title: 'VSYNC — Bildruta & väntetid',
    desc: 'Visar bildbufferten på konsolskärmen och pausar i angivet antal millisekunder.',
    params: [pNum('ms', 'Väntetid (ms)', 'Millisekunder per bildruta (25 ms ≈ 40 FPS, 33 ms ≈ 30 FPS).', 25, 10, 2500, 5, true)],
  },
  FLIP: {
    title: 'FLIP — Bildruta & väntetid',
    desc: 'Alias för VSYNC: visar bilden och pausar MS millisekunder.',
    params: [pNum('ms', 'Väntetid (ms)', 'Millisekunder per bildruta.', 25, 10, 2500, 5, true)],
  },
  SLEEP: {
    title: 'SLEEP — Pausa programmet',
    desc: 'Väntar ett antal sekunder innan nästa sats körs.',
    params: [pNum('sec', 'Sekunder', 'Antal sekunder att vänta (0.1–2.5).', 1, 0.05, 10, 0.1, true)],
  },
  WAIT: {
    title: 'WAIT — Pausa programmet',
    desc: 'Väntar ett antal sekunder innan nästa sats körs.',
    params: [pNum('sec', 'Sekunder', 'Antal sekunder att vänta.', 1, 0.05, 10, 0.1, true)],
  },
  PDRAW: {
    title: 'PDRAW — Rita aktiva partiklar',
    desc: 'Ritar alla levande gnistor och pixelpartiklar skapade av PARTICLE/PBURST på 320×200-skärmen.',
    syntax: 'PDRAW',
    example: 'PSTEP 1 : PDRAW',
    params: [],
  },
  PCLEAR: {
    title: 'PCLEAR — Rensa alla partiklar',
    desc: 'Tar omedelbart bort alla aktiva partiklar från partikelpoolen.',
    syntax: 'PCLEAR',
    example: 'PCLEAR',
    params: [],
  },
  CLS: {
    title: 'CLS — Rensa textterminalen',
    desc: 'Rensar textterminalens skärm och flyttar markören till rad 1, kolumn 1.',
    syntax: 'CLS',
    example: 'CLS : PRINT "KLAR!"',
    params: [],
  },
  END: {
    title: 'END — Avsluta programkörning',
    desc: 'Stoppar programmet rent och återgår till terminalens READY-läge.',
    syntax: 'END',
    example: 'END',
    params: [],
  },
  STOP: {
    title: 'STOP — Pausa programkörning',
    desc: 'Pausar programmet och skriver STOP AT LINE ... (kan återupptas med CONT).',
    syntax: 'STOP',
    example: 'STOP',
    params: [],
  },
  RETURN: {
    title: 'RETURN — Återvänd från subrutin',
    desc: 'Hoppar tillbaka till satsen direkt efter det senaste GOSUB-anropet.',
    syntax: 'RETURN',
    example: 'GOSUB RITA : END',
    params: [],
  },
  FNEND: {
    title: 'FNEND — Avsluta flerradig DEF FN',
    desc: 'Markerar slutet på en flerradig användarfunktion (DEC BASIC-PLUS).',
    syntax: 'FNEND',
    example: 'FNEND',
    params: [],
  },
  RANDOMIZE: {
    title: 'RANDOMIZE — Nytt slumpfrö',
    desc: 'Initierar slumptalsgeneratorn (RND) med ett nytt tidsoberoende frö.',
    syntax: 'RANDOMIZE',
    example: 'RANDOMIZE : PRINT RND(1)',
    params: [],
  },
  RESUME: {
    title: 'RESUME — Återuppta efter fel',
    desc: 'Återgår från en ON ERROR GOTO-rutin till satsen där felet inträffade (eller valfri rad).',
    syntax: 'RESUME [rad]',
    example: 'RESUME',
    infoOnly: true,
    params: [],
  },
  CONT: {
    title: 'CONT — Fortsätt pausat program',
    desc: 'Fortsätter körningen efter STOP eller Ctrl+C.',
    syntax: 'CONT',
    example: 'CONT',
    infoOnly: true,
    params: [],
  },
  NEW: {
    title: 'NEW — Rensa program & variabler',
    desc: 'Raderar allt laddat BASIC-program och nollställer alla variabler.',
    syntax: 'NEW',
    example: 'NEW',
    infoOnly: true,
    params: [],
  },
  CLEAR: {
    title: 'CLEAR — Nollställ variabler',
    desc: 'Nollställer alla numeriska variabler, strängar och arrayer utan att radera koden.',
    syntax: 'CLEAR',
    example: 'CLEAR',
    infoOnly: true,
    params: [],
  },
  RUN: {
    title: 'RUN — Starta programmet',
    desc: 'Nollställer variabler och kör programmet från början eller angiven rad/label.',
    syntax: 'RUN [rad]',
    example: 'RUN',
    infoOnly: true,
    params: [],
  },
  LIST: {
    title: 'LIST — Lista programrader',
    desc: 'Skriver ut programmets källkod i terminalen.',
    syntax: 'LIST [från-till]',
    example: 'LIST',
    infoOnly: true,
    params: [],
  },
  REM: {
    title: 'REM — Kommentar (körs inte)',
    desc: 'Dokumenterar koden; allt efter REM på samma rad ignoreras av tolken. Rader med REM [OFF] används för att tillfälligt stänga av ett objekt.',
    syntax: 'REM valfri kommentar',
    example: 'REM Huvudloop för spel',
    infoOnly: true,
    params: [],
  },
  GOTO: {
    title: 'GOTO — Hoppa till rad eller label',
    desc: 'Flyttar programkörningen direkt till ett radnummer eller en namngiven label (t.ex. GRAFIK:).',
    syntax: 'GOTO mål',
    example: 'GOTO GRAFIK',
    infoOnly: true,
    params: [],
  },
  GOSUB: {
    title: 'GOSUB — Anropa subrutin',
    desc: 'Hoppar till en subrutin vid radnummer eller label och fortsätter efter anropet vid RETURN.',
    syntax: 'GOSUB mål',
    example: 'GOSUB INIT_SCEN',
    infoOnly: true,
    params: [],
  },
  PRINT: {
    title: 'PRINT — Skriv ut i textterminalen',
    desc: 'Skriver text, tal eller uttryck till terminalen. Semikolon (;) packar tätt och komma (,) hoppar till nästa spalt.',
    syntax: 'PRINT [uttryck ...]',
    example: 'PRINT "POÄNG:"; P',
    infoOnly: true,
    params: [],
  },
  INPUT: {
    title: 'INPUT — Läs in svar från användaren',
    desc: 'Pausar programmet, visar valfri frågetext och lagrar inmatade värden i en eller flera variabler.',
    syntax: 'INPUT ["fråga";] var1[, var2]',
    example: 'INPUT "NAMN"; N$',
    infoOnly: true,
    params: [],
  },
  LINPUT: {
    title: 'LINPUT — Läs hel textrad',
    desc: 'Läser en hel textrad inkl. kommatecken direkt till en strängvariabel ($).',
    syntax: 'LINPUT strVar$',
    example: 'LINPUT A$',
    infoOnly: true,
    params: [],
  },
  LET: {
    title: 'LET — Tilldela variabelvärde',
    desc: 'Beräknar ett uttryck och lagrar resultatet i en variabel (nyckelordet LET är valfritt).',
    syntax: '[LET] var = uttryck',
    example: 'X = X + 1',
    infoOnly: true,
    params: [],
  },
  IF: {
    title: 'IF — Villkorssats (IF ... THEN ... ELSE)',
    desc: 'Testar ett logiskt villkor och kör THEN-grenen (sats, rad eller label) om sant, annars ELSE.',
    syntax: 'IF villkor THEN sats|mål [ELSE sats|mål]',
    example: 'IF X > 300 THEN GOTO GAMEOVER',
    infoOnly: true,
    params: [],
  },
  FOR: {
    title: 'FOR — Starta räkneloop',
    desc: 'Upprepar satserna fram till NEXT medan styrvariabeln räknar från start till slut.',
    syntax: 'FOR I = start TO slut [STEP steg]',
    example: 'FOR I = 1 TO 10 STEP 2',
    infoOnly: true,
    params: [],
  },
  NEXT: {
    title: 'NEXT — Nästa steg i FOR-loop',
    desc: 'Ökar räknaren i tillhörande FOR-loop med STEP och hoppar tillbaka om slutvärdet inte passerats.',
    syntax: 'NEXT [var]',
    example: 'NEXT I',
    infoOnly: true,
    params: [],
  },
  WHILE: {
    title: 'WHILE — Villkorsstyrd loop',
    desc: 'Upprepar satsen eller blocket så länge villkoret är sant (≠ 0).',
    syntax: 'WHILE villkor ... NEXT',
    example: 'WHILE K$ <> "Q"',
    infoOnly: true,
    params: [],
  },
  UNTIL: {
    title: 'UNTIL — Loop tills villkor blir sant',
    desc: 'Upprepar satsen eller blocket tills villkoret blir sant.',
    syntax: 'UNTIL villkor',
    example: 'UNTIL X >= 100',
    infoOnly: true,
    params: [],
  },
  ON: {
    title: 'ON — Väljarhopp / felhantering',
    desc: 'Hoppar baserat på index (1, 2, 3...) till en lista av rader/lablar, eller registrerar ON ERROR GOTO.',
    syntax: 'ON expr GOTO|GOSUB mål1, mål2, ...',
    example: 'ON VAL GOTO START, SPEL, SLUT',
    infoOnly: true,
    params: [],
  },
  DIM: {
    title: 'DIM — Allokera array/matris',
    desc: 'Skapar fältvariabler (vektorer eller 2D-matriser) för tal eller strängar.',
    syntax: 'DIM A(n)[, B$(r, k)]',
    example: 'DIM X(20), B$(10, 10)',
    infoOnly: true,
    params: [],
  },
  DATA: {
    title: 'DATA — Lagra fasta värden för READ',
    desc: 'Bäddar in konstanter (tal och strängar) i programmet som läses i ordning med READ.',
    syntax: 'DATA v1, v2, ...',
    example: 'DATA 10, 20, "START"',
    infoOnly: true,
    params: [],
  },
  READ: {
    title: 'READ — Läs värden från DATA',
    desc: 'Hämtar nästa värde från DATA-listan till angivna variabler.',
    syntax: 'READ var1[, var2]',
    example: 'READ X, Y, N$',
    infoOnly: true,
    params: [],
  },
  RESTORE: {
    title: 'RESTORE — Spola om DATA-pekaren',
    desc: 'Återställer READ-pekaren till början av programmets DATA, eller till en viss rad/label.',
    syntax: 'RESTORE [rad|label]',
    example: 'RESTORE DATA_PT',
    infoOnly: true,
    params: [],
  },
  DEF: {
    title: 'DEF — Egen användarfunktion (DEF FN...)',
    desc: 'Definierar en egen BASIC-funktion FNx(arg) på en eller flera rader (avslutas med FNEND).',
    syntax: 'DEF FNA(X) = uttryck',
    example: 'DEF FNR(X) = INT(RND(1) * X)',
    infoOnly: true,
    params: [],
  },
  MAT: {
    title: 'MAT — Matrisoperationer',
    desc: 'Utför hela vektor-/matrisberäkningar: ZER, CON, IDN, TRN, INV, DET samt MAT READ/PRINT/INPUT.',
    syntax: 'MAT C = A + B | MAT INV | MAT PRINT',
    example: 'MAT A = ZER(3, 3)',
    infoOnly: true,
    params: [],
  },
  CHANGE: {
    title: 'CHANGE — Omvandla sträng ↔ ASCII-koder',
    desc: 'Konverterar mellan sträng och numerisk vektor med ASCII-koder (DEC BASIC-PLUS).',
    syntax: 'CHANGE S$ TO A | CHANGE A TO S$',
    example: 'CHANGE A$ TO K',
    infoOnly: true,
    params: [],
  },
  OPEN: {
    title: 'OPEN — Öppna virtuell filkanal',
    desc: 'Öppnar en virtuell fil i webbläsarens filsystem (#ch) för läsning eller skrivning.',
    syntax: 'OPEN namn$ FOR INPUT|OUTPUT AS FILE #ch',
    example: 'OPEN "DATA" FOR OUTPUT AS FILE #1',
    infoOnly: true,
    params: [],
  },
  CLOSE: {
    title: 'CLOSE — Stäng filkanal',
    desc: 'Stänger en öppnad virtuell filkanal #ch.',
    syntax: 'CLOSE #ch',
    example: 'CLOSE #1',
    infoOnly: true,
    params: [],
  },
  GET: {
    title: 'GET — Läs post från virtuell fil',
    desc: 'Läser en postpostition från en öppen virtuell fil (DEC BASIC-PLUS).',
    syntax: 'GET #ch[, RECORD n]',
    example: 'GET #1',
    infoOnly: true,
    params: [],
  },
  PUT: {
    title: 'PUT — Skriv post till virtuell fil',
    desc: 'Skriver aktuell buffert till en virtuell filkanal.',
    syntax: 'PUT #ch[, RECORD n]',
    example: 'PUT #1',
    infoOnly: true,
    params: [],
  },
  RECORD: {
    title: 'RECORD — Ange filpost-variabel',
    desc: 'Binder en virtuell filkanal till en postvariabel (DEC-kompatibel filhantering).',
    syntax: 'RECORD #ch, var',
    example: 'RECORD #1, R$',
    infoOnly: true,
    params: [],
  },
  CHAIN: {
    title: 'CHAIN — Ladda och kör nästa program',
    desc: 'Laddar ett annat BASIC-program ur katalogen och startar körning direkt.',
    syntax: 'CHAIN "NAMN"',
    example: 'CHAIN "DEL2"',
    infoOnly: true,
    params: [],
  },
  OPTION: {
    title: 'OPTION — Dialekt- och indexinställning',
    desc: 'Ställer in t.ex. OPTION BASE 0/1 för arrayindexering.',
    syntax: 'OPTION BASE 0|1',
    example: 'OPTION BASE 1',
    infoOnly: true,
    params: [],
  },
  WIDTH: {
    title: 'WIDTH — Sätt terminalens kolumnbredd',
    desc: 'Ändrar antal tecken per rad i textterminalen (40–132 kolumner).',
    syntax: 'WIDTH kolumner',
    example: 'WIDTH 80',
    infoOnly: true,
    params: [],
  },
  MARGIN: {
    title: 'MARGIN — Sätt terminalens kolumnbredd',
    desc: 'Alias för WIDTH: anger antal kolumner innan automatisk radbrytning.',
    syntax: 'MARGIN kolumner',
    example: 'MARGIN 72',
    infoOnly: true,
    params: [],
  },
};

COMMAND_PARAM_SCHEMAS.REMARK = {
  ...COMMAND_PARAM_SCHEMAS.REM,
  title: 'REMARK — Kommentar (körs inte)',
};

COMMAND_PARAM_SCHEMAS.BOX = {
  ...COMMAND_PARAM_SCHEMAS.RECT,
  title: 'BOX — Rita rektangelram',
};
COMMAND_PARAM_SCHEMAS.RECTF = {
  ...COMMAND_PARAM_SCHEMAS.FRECT,
  title: 'RECTF — Rita fylld rektangel',
};
COMMAND_PARAM_SCHEMAS.CIRCLEF = {
  ...COMMAND_PARAM_SCHEMAS.FCIRCLE,
  title: 'CIRCLEF — Rita fylld cirkel',
};

const PLAIN_NUMBER_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

export function splitBasicStatements(body, baseOffset = 0) {
  const s = String(body || '');
  const stmts = [];
  let inQuote = false;
  let start = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') {
      inQuote = !inQuote;
      continue;
    }
    if (inQuote) continue;
    if (ch === "'") {
      if (i > start) {
        stmts.push({ text: s.slice(start, i), start: baseOffset + start, end: baseOffset + i });
      }
      return stmts;
    }
    if (ch === ':' || ch === '\\') {
      stmts.push({ text: s.slice(start, i), start: baseOffset + start, end: baseOffset + i });
      start = i + 1;
    }
  }
  if (start <= s.length) {
    stmts.push({ text: s.slice(start), start: baseOffset + start, end: baseOffset + s.length });
  }
  return stmts;
}

export function splitBasicArgs(argStr) {
  const s = String(argStr || '').trim();
  if (!s) return [];
  const args = [];
  let depth = 0;
  let inQuote = false;
  let start = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') {
      inQuote = !inQuote;
      continue;
    }
    if (inQuote) continue;
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      args.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  args.push(s.slice(start).trim());
  return args;
}

function unwrapSimpleQuotes(raw) {
  const t = String(raw || '').trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    const inner = t.slice(1, -1);
    if (!inner.includes('"')) {
      return { isSimpleQuote: true, value: inner };
    }
  }
  return { isSimpleQuote: false, value: t };
}

export function parseCommandAtColumn(lineText, colIdx = null) {
  const s = String(lineText || '');
  const lineMatch = s.match(/^(\s*(?:\d+\s+)?)(.*)$/);
  if (!lineMatch) return null;

  const linePrefix = lineMatch[1];
  const numTrim = linePrefix.trim();
  const lineNum = numTrim ? Number(numTrim) : null;
  let body = lineMatch[2];
  let bodyOffset = linePrefix.length;
  let enabled = true;

  const offMatch = body.match(/^(REM\s+\[OFF\]\s+)(.*)$/i);
  if (offMatch) {
    enabled = false;
    bodyOffset += offMatch[1].length;
    body = offMatch[2];
  }

  const stmts = splitBasicStatements(body, bodyOffset);
  const nonEmptyStmts = stmts.filter((st) => st.text.trim().length > 0);
  const isSingleStmt = nonEmptyStmts.length <= 1;

  for (const st of stmts) {
    const leadMatch = st.text.match(/^(\s*)([A-Za-z][A-Za-z0-9_]*)([\s\S]*)$/);
    if (!leadMatch) continue;
    const cmd = leadMatch[2].toUpperCase();
    const rest = leadMatch[3];
    const cmdStart = st.start + leadMatch[1].length;
    const cmdEnd = cmdStart + cmd.length;

    if (cmd === 'REM' || cmd === 'REMARK') {
      if (colIdx === null || (colIdx >= cmdStart && colIdx <= cmdEnd)) {
        return {
          cmd,
          schema: COMMAND_PARAM_SCHEMAS[cmd],
          lineNum,
          enabled,
          isSingleStmt,
          stmtStart: cmdStart,
          stmtEnd: cmdEnd,
          rawArgs: [],
          values: {},
          exprKeys: new Set(),
        };
      }
      break;
    }

    if (rest.trimStart().startsWith('=')) continue;

    const schema = COMMAND_PARAM_SCHEMAS[cmd];
    if (!schema) {
      // Check named label (`GRAFIK:` or `DATA_PT:`)
      const isLabelColon = st.end < s.length && s[st.end] === ':' && rest.trim().length === 0;
      if (isLabelColon) {
        const labelEnd = Math.min(s.length, cmdEnd + 1);
        const labelHit = colIdx === null ? isSingleStmt : colIdx >= cmdStart && colIdx <= labelEnd;
        if (labelHit) {
          return {
            cmd: `${cmd}:`,
            isLabel: true,
            schema: {
              title: `${cmd}: — Namngiven label (hoppmål)`,
              desc: `Markerar en plats i koden som kan nås med GOTO ${cmd}, GOSUB ${cmd}, IF ... THEN ${cmd}, ON ... GOTO eller RESTORE ${cmd}.`,
              syntax: `${cmd}:`,
              example: `GOTO ${cmd}`,
              infoOnly: true,
              params: [],
            },
            lineNum,
            enabled,
            isSingleStmt,
            stmtStart: cmdStart,
            stmtEnd: labelEnd,
            rawArgs: [],
            values: {},
            exprKeys: new Set(),
          };
        }
      }
      continue;
    }

    let hitEnd = cmdEnd;
    if (PHYS_ID_COMMANDS.has(cmd)) {
      const idMatch = rest.match(/^(\s+\d+)/);
      if (idMatch) {
        hitEnd = cmdEnd + idMatch[1].length;
      }
    }

    if (colIdx !== null && (colIdx < cmdStart || colIdx > hitEnd)) {
      continue;
    }

    let argPart = rest.trim();
    if (argPart.startsWith('(') && argPart.endsWith(')')) {
      // Unwrap outer parentheses only if they enclose the whole arg list
      let d = 0;
      let q = false;
      let enclosesAll = true;
      for (let i = 0; i < argPart.length - 1; i++) {
        if (argPart[i] === '"') q = !q;
        else if (!q) {
          if (argPart[i] === '(') d++;
          else if (argPart[i] === ')') {
            d--;
            if (d === 0) {
              enclosesAll = false;
              break;
            }
          }
        }
      }
      if (enclosesAll) {
        argPart = argPart.slice(1, -1).trim();
      }
    }

    const rawArgs = splitBasicArgs(argPart);
    const values = {};
    const exprKeys = new Set();

    for (let i = 0; i < schema.params.length; i++) {
      const p = schema.params[i];
      const raw = i < rawArgs.length ? rawArgs[i] : '';
      if (p.type === 'text') {
        if (!raw) {
          values[p.key] = p.defaultVal;
        } else {
          const uq = unwrapSimpleQuotes(raw);
          if (uq.isSimpleQuote) {
            values[p.key] = uq.value;
          } else {
            exprKeys.add(p.key);
            values[p.key] = raw;
          }
        }
      } else if (!raw) {
        values[p.key] = p.defaultVal;
      } else if (PLAIN_NUMBER_RE.test(raw)) {
        let num = Number(raw);
        if (p.type === 'angle') {
          num = Math.round(num) % 360;
          if (num < 0) num += 360;
        }
        values[p.key] = num;
      } else {
        exprKeys.add(p.key);
        values[p.key] = raw;
      }
    }

    const stmtStart = st.start + leadMatch[1].length;
    let stmtEnd = st.end;
    while (stmtEnd > stmtStart && /\s/.test(s[stmtEnd - 1])) {
      stmtEnd--;
    }

    return {
      cmd,
      schema,
      lineNum,
      enabled,
      isSingleStmt,
      stmtStart,
      stmtEnd,
      rawArgs,
      values,
      exprKeys,
    };
  }

  return null;
}

export function formatCommandStatement(cmd, values, exprKeys = null) {
  const upper = String(cmd || '').toUpperCase();
  const schema = COMMAND_PARAM_SCHEMAS[upper];
  if (!schema) return upper;
  const exprSet = exprKeys instanceof Set ? exprKeys : new Set();

  // Special case: PHYSBOUNDS disabled with 0
  if (upper === 'PHYSBOUNDS' && Number(values.x0) === 0 && values.disabledOnly) {
    return 'PHYSBOUNDS 0';
  }

  let endIdx = schema.params.length - 1;
  while (endIdx >= 0) {
    const p = schema.params[endIdx];
    const v = values[p.key];
    const isExpr = exprSet.has(p.key);
    const isEmpty = v === undefined || v === null || v === '';
    const isOmittedDefault = Boolean(p.omitWhenDefault && !isExpr && Number(v) === Number(p.defaultVal));
    if (p.optional && (isEmpty || isOmittedDefault)) {
      endIdx--;
    } else {
      break;
    }
  }

  if (endIdx < 0) return upper;

  const formatted = [];
  for (let i = 0; i <= endIdx; i++) {
    const p = schema.params[i];
    const v = values[p.key];
    const isExpr = exprSet.has(p.key);
    if (p.type === 'text') {
      const str = v === undefined || v === null ? String(p.defaultVal ?? '') : String(v);
      formatted.push(isExpr ? str : `"${str.replace(/"/g, '')}"`);
    } else if (isExpr) {
      formatted.push(String(v ?? '0'));
    } else {
      let num = Number(v ?? p.defaultVal ?? 0);
      if (!Number.isFinite(num)) num = Number(p.defaultVal ?? 0);
      if (p.type === 'angle') {
        num = Math.round(num) % 360;
        if (num < 0) num += 360;
      }
      if (p.key === 'id' || p.type === 'color' || p.type === 'bool01') {
        num = Math.trunc(num);
      }
      formatted.push(String(num));
    }
  }

  return `${upper} ${formatted.join(', ')}`;
}

export function updateCommandInCode(
  text,
  lineIndex,
  parsedTarget,
  nextValues,
  { enabled = true, nextCmd = null, exprKeys = null } = {}
) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length || !parsedTarget) {
    return { text: String(text || ''), lineText: '' };
  }

  const cmd = nextCmd ? String(nextCmd).toUpperCase() : parsedTarget.cmd;
  const stmtStr = formatCommandStatement(cmd, nextValues, exprKeys || parsedTarget.exprKeys);
  const origLine = lines[lineIndex];

  let nextLine;
  if (parsedTarget.isSingleStmt) {
    const leadMatch = origLine.match(/^(\s*(?:\d+\s+)?)/);
    const prefix = leadMatch ? leadMatch[1] : '';
    nextLine = enabled ? `${prefix}${stmtStr}` : `${prefix}REM [OFF] ${stmtStr}`;
  } else {
    const before = origLine.slice(0, parsedTarget.stmtStart);
    const after = origLine.slice(parsedTarget.stmtEnd);
    const padBefore = before.endsWith(':') || before.endsWith('\\') ? ' ' : '';
    nextLine = `${before}${padBefore}${stmtStr}${after}`;
  }

  lines[lineIndex] = nextLine;
  return { text: lines.join('\n'), lineText: nextLine };
}
