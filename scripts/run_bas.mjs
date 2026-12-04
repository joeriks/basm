import fs from 'node:fs';
import path from 'node:path';
import { WasmBasicHarness, STATUS } from '../tests/harness.mjs';

function parseArgs(argv) {
  const opts = {
    target: '',
    inputs: [],
    keys: [],
    watch: false,
    maxOps: 150000,
    seed: 12345,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--watch' || a === '-w') {
      opts.watch = true;
    } else if (a === '--input' || a === '-i') {
      const val = argv[++i] ?? '';
      opts.inputs.push(...String(val).split('|'));
    } else if (a === '--keys' || a === '-k') {
      const val = argv[++i] ?? '';
      opts.keys.push(...String(val).split(',').filter(Boolean));
    } else if (a === '--max-ops') {
      opts.maxOps = Number(argv[++i]) || 150000;
    } else if (a === '--seed') {
      opts.seed = Number(argv[++i]) || 12345;
    } else if (!a.startsWith('-') && !opts.target) {
      opts.target = a;
    }
  }
  return opts;
}

function resolveBasPath(target) {
  if (!target) return null;
  const direct = path.resolve(target);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;

  const clean = target.toLowerCase().replace(/\.bas$/i, '');
  const candidates = [
    path.resolve('examples', `${clean}.bas`),
    path.resolve('public/examples', `${clean}.bas`),
    path.resolve('public/games', `${clean}.bas`),
    path.resolve('vendor/101-basic-games', `${clean}.bas`),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function keyTokenToCode(tok) {
  const s = tok.trim();
  const u = s.toUpperCase();
  if (u === 'UP' || u === 'ARROWUP') return 87;
  if (u === 'DOWN' || u === 'ARROWDOWN') return 83;
  if (u === 'LEFT' || u === 'ARROWLEFT') return 65;
  if (u === 'RIGHT' || u === 'ARROWRIGHT') return 68;
  if (u === 'ENTER' || u === 'CR') return 13;
  return u.charCodeAt(0);
}

function runOnce(vm, filePath, opts) {
  const t0 = performance.now();
  const src = fs.readFileSync(filePath, 'utf8');
  vm.init();
  vm.setSeed(opts.seed);
  const lines = vm.loadProgram(src);

  let st = vm.exports.startRun(-1);
  let out = vm.drainOut();
  let inputIdx = 0;
  let keyIdx = 0;
  let ops = 0;

  while (ops < opts.maxOps) {
    if (st === STATUS.RUNNING) {
      const chunk = Math.min(2000, opts.maxOps - ops);
      st = vm.exports.step(chunk);
      ops += chunk;
      out += vm.drainOut();
    } else if (st === STATUS.SLEEPING) {
      if (keyIdx < opts.keys.length && typeof vm.exports.pushKey === 'function') {
        vm.exports.pushKey(keyTokenToCode(opts.keys[keyIdx++]));
      }
      st = vm.exports.contRun();
      out += vm.drainOut();
    } else if (st === STATUS.NEED_INPUT) {
      if (inputIdx >= opts.inputs.length) break;
      const len = vm.writeIn(opts.inputs[inputIdx++]);
      st = vm.exports.provideInput(len);
      out += vm.drainOut();
    } else {
      break;
    }
  }

  const ms = (performance.now() - t0).toFixed(1);
  const label = path.relative(process.cwd(), filePath);
  console.log(`\n=== ${label} (${lines} lines, status=${st}, ops=${ops}, ${ms}ms, zero WASM reload) ===`);
  if (out) process.stdout.write(out.endsWith('\n') ? out : out + '\n');
  if (st === STATUS.ERROR) {
    process.exitCode = 1;
  }
}

const opts = parseArgs(process.argv.slice(2));
const filePath = resolveBasPath(opts.target);
if (!filePath) {
  console.error('Usage: node scripts/run_bas.mjs <file.bas|gameId> [--input "a|b"] [--keys "S,D,Q"] [--watch]');
  process.exit(1);
}

const tBoot = performance.now();
const vm = await WasmBasicHarness.create();
console.log(`Loaded public/basic.wasm once in ${(performance.now() - tBoot).toFixed(1)}ms`);

runOnce(vm, filePath, opts);

if (opts.watch) {
  console.log(`\nWatching ${path.relative(process.cwd(), filePath)} (re-running without WASM reload)...`);
  let timer = null;
  fs.watch(filePath, () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      process.exitCode = 0;
      runOnce(vm, filePath, opts);
    }, 50);
  });
}
