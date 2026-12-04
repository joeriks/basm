import fs from 'node:fs';
import path from 'node:path';
import { applyOcrErrata } from './ocr_errata.mjs';

const vendorDir = path.resolve('vendor/101-basic-games');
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

const files = fs
  .readdirSync(vendorDir)
  .filter((f) => f.toLowerCase().endsWith('.bas'))
  .sort((a, b) => a.localeCompare(b));

const manifest = [];
let totalPatchedFiles = 0;
for (const file of files) {
  const srcPath = path.join(vendorDir, file);
  const dstPath = path.join(outDir, file);
  const rawOrig = fs.readFileSync(srcPath, 'utf8');
  const { text: raw, patchCount } = applyOcrErrata(file, rawOrig);
  if (patchCount > 0) totalPatchedFiles++;
  fs.writeFileSync(dstPath, raw, 'utf8');

  const base = file.replace(/\.bas$/i, '');
  const key = base.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const meta = metaByName.get(key) || metaByName.get(key.replace(/^3DPLOT$/, '3DPLOT')) || null;
  const lineCount = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).length;

  manifest.push({
    id: base.toLowerCase(),
    filename: file,
    title: meta ? meta.title : base.toUpperCase(),
    description: meta ? meta.description : `1975 BASIC program (${file})`,
    page: meta ? meta.page : null,
    dialect: meta ? meta.dialect : 'DEC BASIC',
    lines: lineCount,
    bytes: Buffer.byteLength(raw, 'utf8'),
  });
}

fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
console.log(`Bundled ${manifest.length} BASIC programs into public/games/manifest.json (OCR errata applied to ${totalPatchedFiles} files)`);
