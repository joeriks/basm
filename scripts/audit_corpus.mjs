import fs from 'node:fs';
import path from 'node:path';

const corpusDir = path.resolve('vendor/101-basic-games');

function collectBasFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '.git') continue;
      results.push(...collectBasFiles(full));
    } else if (entry.isFile() && /\.(bas|txt)$/i.test(entry.name) && !/readme|notes|license/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

const files = collectBasFiles(corpusDir);
console.log(`Found ${files.length} program files in ${corpusDir}`);
for (const f of files) {
  console.log(`  - ${path.relative(corpusDir, f)}`);
}

const fnCalls = new Map();
const lineStarters = new Map();
const checks = {
  right: [],
  segMidLeftPosInstr: [],
  rnd: [],
  printUsingImageColon: [],
  mat: [],
  change: [],
  brackets: [],
  multiAssignOrRelExpr: [],
  modifiers: [],
  backslashSep: [],
  ampPrint: [],
  bangComment: [],
  hashUsage: [],
  tabUsage: [],
  defFnEnd: [],
  fileIo: [],
  gotoOf: [],
  singleQuote: [],
  nonNumericLines: [],
  packedOrWeird: [],
  extendRandomSleepWait: [],
};

function pushSample(arr, file, line, max = 200) {
  if (arr.length < max) {
    arr.push(`${file}: ${line}`);
  }
}

for (const filePath of files) {
  const rel = path.relative(corpusDir, filePath);
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const m = line.match(/^(\d+)\s*(.*)$/);
    if (!m) {
      pushSample(checks.nonNumericLines, rel, line, 100);
      continue;
    }

    const body = m[2];
    const starterMatch = body.match(/^([:\\&!'?]|[A-Za-z][A-Za-z0-9$.]*)/);
    if (starterMatch) {
      const k = starterMatch[1].toUpperCase();
      lineStarters.set(k, (lineStarters.get(k) || 0) + 1);
    }

    // Collect function-like calls XXX( or XXX$(
    const fnRegex = /\b([A-Za-z][A-Za-z0-9]*\$?)\s*\(/g;
    let fm;
    while ((fm = fnRegex.exec(body)) !== null) {
      const name = fm[1].toUpperCase();
      fnCalls.set(name, (fnCalls.get(name) || 0) + 1);
    }

    const upper = body.toUpperCase();
    // Skip pure REM lines for syntax checks (still keep track of REM)
    const isRem = /^REM\b/.test(upper);

    if (!isRem) {
      if (/\bRIGHT\$?\s*\(/i.test(body)) pushSample(checks.right, rel, line, 120);
      if (/\b(SEG|MID|LEFT|POS|INSTR)\$?\s*\(/i.test(body)) pushSample(checks.segMidLeftPosInstr, rel, line, 120);
      if (/\bRND\b/i.test(body)) pushSample(checks.rnd, rel, line, 120);
      if (/\bUSING\b|\bIMAGE\b|^:/i.test(body)) pushSample(checks.printUsingImageColon, rel, line, 150);
      if (/\bMAT\b/i.test(body)) pushSample(checks.mat, rel, line, 150);
      if (/\bCHANGE\b/i.test(body)) pushSample(checks.change, rel, line, 100);
      if (/\[|\]/.test(body)) pushSample(checks.brackets, rel, line, 120);
      if (/=\s*[A-Za-z][A-Za-z0-9$%]*\s*=|^[A-Za-z][A-Za-z0-9$%]*\s*,\s*[A-Za-z][A-Za-z0-9$%]*\s*=|\([^)]*[=<>][^)]*\)\s*[*+\-/]/.test(body)) {
        pushSample(checks.multiAssignOrRelExpr, rel, line, 100);
      }
      if (/\bUNLESS\b|\S+\s+(IF|FOR|WHILE|UNTIL)\b/i.test(body) && !/^(IF|FOR|WHILE|UNTIL|ON)\b/i.test(body)) {
        pushSample(checks.modifiers, rel, line, 150);
      }
      if (/\\/.test(body)) pushSample(checks.backslashSep, rel, line, 80);
      if (/(^|[\\:])\s*&/.test(body)) pushSample(checks.ampPrint, rel, line, 80);
      if (/!/.test(body)) pushSample(checks.bangComment, rel, line, 80);
      if (/#/.test(body)) pushSample(checks.hashUsage, rel, line, 120);
      if (/\bTAB\s*\(/i.test(body)) pushSample(checks.tabUsage, rel, line, 80);
      if (/\b(DEF|FNEND|FN\s*END)\b/i.test(body)) pushSample(checks.defFnEnd, rel, line, 120);
      if (/\b(OPEN|CLOSE|FILES|FILE|LINPUT|INPUT\s+LINE|IF\s+END|CHAIN)\b/i.test(body)) pushSample(checks.fileIo, rel, line, 120);
      if (/\b(GOTO|GO\s+TO|GOSUB|GO\s+SUB)\b.*\bOF\b/i.test(body)) pushSample(checks.gotoOf, rel, line, 100);
      if (/'/.test(body)) pushSample(checks.singleQuote, rel, line, 100);
      if (/\b(EXTEND|RANDOM|RANDOMIZE|SLEEP|WAIT|ON\s+ERROR|RESUME|OPTION|BASE|SYS|PEEK|POKE|CALL)\b/i.test(body)) {
        pushSample(checks.extendRandomSleepWait, rel, line, 120);
      }
      if (/\b(FOR[A-Z]|NEXT[A-Z]|GOTO\d|THEN\d|PRINTUSING|DEFFN|GOSUB\d)\b/i.test(body)) {
        pushSample(checks.packedOrWeird, rel, line, 100);
      }
    }
  }
}

console.log('\n=== LINE STARTERS (sorted by frequency) ===');
for (const [k, v] of [...lineStarters.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${k}: ${v}`);
}

console.log('\n=== IDENTIFIER( / ARRAY( / FUNCTION( NAMES ===');
for (const [k, v] of [...fnCalls.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${k}: ${v}`);
}

for (const [section, items] of Object.entries(checks)) {
  console.log(`\n=== CHECK: ${section} (${items.length} samples) ===`);
  for (const item of items) {
    console.log(`  ${item}`);
  }
}
