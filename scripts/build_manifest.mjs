import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyOcrErrata } from './ocr_errata.mjs';

const EXAMPLE_META = {
  'bilspel.bas': {
    title: 'BILSPEL',
    description: 'Enkelt bilspel: styr + med piltangenter/WASD runt en X-bana med svängar',
    dialect: 'BASIC-WASM (INKEY$)',
  },
  'bilpov.bas': {
    title: 'BILPOV',
    description: 'POV-bilspel i 3D-perspektiv: svängar, mottrafik, hastighet och ratt i enkel ASCII',
    dialect: 'BASIC-WASM (INKEY$)',
  },
  'konsoldemo.bas': {
    title: 'KONSOLDEMO',
    description: '320×200 bit-grafik konsoldemo: rymdflygning, planet, stjärnor och kristaller',
    dialect: 'BASIC-WASM (GFX 320×200)',
  },
  'fysikdemo.bas': {
    title: 'FYSIKDEMO',
    description: 'Interaktiv 2D-fysik och avancerad grafik: tyngdkraft, studsar, fjädrar, sprites och partiklar',
    dialect: 'BASIC-WASM (GFX+PHYS 320×200)',
  },
};

function cleanStaleBasFiles(dir, keepSet) {
  if (!fs.existsSync(dir)) return;
  for (const existing of fs.readdirSync(dir)) {
    if (existing.toLowerCase().endsWith('.bas') && !keepSet.has(existing.toLowerCase())) {
      fs.unlinkSync(path.join(dir, existing));
    }
  }
}

export function buildManifest({ quiet = false } = {}) {
  const vendorDir = path.resolve('vendor/101-basic-games');
  const examplesDir = path.resolve('examples');
  const classicOutDir = path.resolve('public/games');
  const examplesOutDir = path.resolve('public/examples');

  fs.mkdirSync(classicOutDir, { recursive: true });
  fs.mkdirSync(examplesOutDir, { recursive: true });

  // Parse metadata table from vendor README.md
  const metaByName = new Map();
  const readmePath = path.join(vendorDir, 'README.md');
  if (fs.existsSync(readmePath)) {
    const lines = fs.readFileSync(readmePath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*([^|]*)\s*$/);
      if (m && m[1] !== 'Name' && !m[1].startsWith('-')) {
        const key = m[1].trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        metaByName.set(key, {
          title: m[1].trim(),
          description: m[2].trim(),
          page: Number(m[3]),
          dialect: m[4].trim() || 'DEC BASIC',
        });
      }
    }
  }

  // 1) Classic 101 BASIC Computer Games (1975) -> public/games/
  const classicFiles = fs.existsSync(vendorDir)
    ? fs
        .readdirSync(vendorDir)
        .filter((f) => f.toLowerCase().endsWith('.bas'))
        .sort((a, b) => a.localeCompare(b))
    : [];

  const classicManifest = [];
  const classicKeep = new Set();
  let totalPatchedFiles = 0;

  for (const file of classicFiles) {
    classicKeep.add(file.toLowerCase());
    const srcPath = path.join(vendorDir, file);
    const dstPath = path.join(classicOutDir, file);
    const rawOrig = fs.readFileSync(srcPath, 'utf8');
    const { text: raw, patchCount } = applyOcrErrata(file, rawOrig);
    if (patchCount > 0) totalPatchedFiles++;
    fs.writeFileSync(dstPath, raw, 'utf8');

    const base = file.replace(/\.bas$/i, '');
    const key = base.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const meta = metaByName.get(key) || null;
    const lineCount = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).length;

    classicManifest.push({
      id: base.toLowerCase(),
      filename: file,
      library: 'classic',
      path: `./games/${file}`,
      title: meta ? meta.title : base.toUpperCase(),
      description: meta ? meta.description : `1975 BASIC program (${file})`,
      page: meta && meta.page ? meta.page : null,
      dialect: meta ? meta.dialect : 'DEC BASIC',
      lines: lineCount,
      bytes: Buffer.byteLength(raw, 'utf8'),
    });
  }
  cleanStaleBasFiles(classicOutDir, classicKeep);
  fs.writeFileSync(
    path.join(classicOutDir, 'manifest.json'),
    JSON.stringify(classicManifest, null, 2),
    'utf8'
  );

  // 2) New custom examples (examples/) -> public/examples/
  const exampleFiles = fs.existsSync(examplesDir)
    ? fs
        .readdirSync(examplesDir)
        .filter((f) => f.toLowerCase().endsWith('.bas'))
        .sort((a, b) => a.localeCompare(b))
    : [];

  const examplesManifest = [];
  const examplesKeep = new Set();

  for (const file of exampleFiles) {
    examplesKeep.add(file.toLowerCase());
    const srcPath = path.join(examplesDir, file);
    const dstPath = path.join(examplesOutDir, file);
    const raw = fs.readFileSync(srcPath, 'utf8');
    fs.writeFileSync(dstPath, raw, 'utf8');

    const base = file.replace(/\.bas$/i, '');
    const meta = EXAMPLE_META[file.toLowerCase()] || null;
    const lineCount = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).length;

    examplesManifest.push({
      id: base.toLowerCase(),
      filename: file,
      library: 'examples',
      path: `./examples/${file}`,
      title: meta ? meta.title : base.toUpperCase(),
      description: meta ? meta.description : `Nytt BASIC-exempel (${file})`,
      page: null,
      dialect: meta ? meta.dialect : 'BASIC-WASM',
      lines: lineCount,
      bytes: Buffer.byteLength(raw, 'utf8'),
    });
  }
  cleanStaleBasFiles(examplesOutDir, examplesKeep);
  fs.writeFileSync(
    path.join(examplesOutDir, 'manifest.json'),
    JSON.stringify(examplesManifest, null, 2),
    'utf8'
  );

  if (!quiet) {
    console.log(
      `Bundled ${classicManifest.length} classic programs into public/games/manifest.json (OCR errata applied to ${totalPatchedFiles} files) and ${examplesManifest.length} custom examples into public/examples/manifest.json`
    );
  }
  return { classicManifest, examplesManifest };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  buildManifest();
}
