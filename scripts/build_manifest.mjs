import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyOcrErrata } from './ocr_errata.mjs';

const EXTRA_GAME_META = {
  'bilspel.bas': {
    title: 'BILSPEL',
    description: 'Enkelt bilspel: styr + med piltangenter/WASD runt en X-bana med svängar',
    dialect: 'BASIC-WASM (INKEY$)',
  },
};

export function buildManifest({ quiet = false } = {}) {
  const vendorDir = path.resolve('vendor/101-basic-games');
  const extrasDir = path.resolve('games');
  const outDir = path.resolve('public/games');

  fs.mkdirSync(outDir, { recursive: true });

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

  const sources = [];
  if (fs.existsSync(vendorDir)) {
    for (const file of fs.readdirSync(vendorDir)) {
      if (file.toLowerCase().endsWith('.bas')) {
        sources.push({ file, dir: vendorDir, isExtra: false });
      }
    }
  }
  if (fs.existsSync(extrasDir)) {
    for (const file of fs.readdirSync(extrasDir)) {
      if (file.toLowerCase().endsWith('.bas')) {
        sources.push({ file, dir: extrasDir, isExtra: true });
      }
    }
  }
  sources.sort((a, b) => a.file.localeCompare(b.file));

  const manifest = [];
  let totalPatchedFiles = 0;

  for (const { file, dir, isExtra } of sources) {
    const srcPath = path.join(dir, file);
    const dstPath = path.join(outDir, file);
    const rawOrig = fs.readFileSync(srcPath, 'utf8');
    const { text: raw, patchCount } = isExtra
      ? { text: rawOrig, patchCount: 0 }
      : applyOcrErrata(file, rawOrig);
    if (patchCount > 0) totalPatchedFiles++;
    fs.writeFileSync(dstPath, raw, 'utf8');

    const base = file.replace(/\.bas$/i, '');
    const key = base.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const extraMeta = EXTRA_GAME_META[file.toLowerCase()] || null;
    const meta = extraMeta || metaByName.get(key) || null;
    const lineCount = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).length;

    manifest.push({
      id: base.toLowerCase(),
      filename: file,
      title: meta ? meta.title : base.toUpperCase(),
      description: meta ? meta.description : `1975 BASIC program (${file})`,
      page: meta && meta.page ? meta.page : null,
      dialect: meta ? meta.dialect : 'DEC BASIC',
      lines: lineCount,
      bytes: Buffer.byteLength(raw, 'utf8'),
    });
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  if (!quiet) {
    console.log(
      `Bundled ${manifest.length} BASIC programs into public/games/manifest.json (OCR errata applied to ${totalPatchedFiles} files)`
    );
  }
  return manifest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  buildManifest();
}
