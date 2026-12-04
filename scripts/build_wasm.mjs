import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const wasmPath = path.resolve('public/basic.wasm');
const asconfigPath = path.resolve('asconfig.json');
const assemblyDir = path.resolve('assembly');
const force = process.argv.includes('--force');

function getNewestSourceMtime() {
  let newest = 0;
  if (fs.existsSync(asconfigPath)) {
    newest = Math.max(newest, fs.statSync(asconfigPath).mtimeMs);
  }
  if (fs.existsSync(assemblyDir)) {
    for (const entry of fs.readdirSync(assemblyDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.ts')) {
        const st = fs.statSync(path.join(assemblyDir, entry.name));
        newest = Math.max(newest, st.mtimeMs);
      }
    }
  }
  return newest;
}

if (!force && fs.existsSync(wasmPath)) {
  const wasmMtime = fs.statSync(wasmPath).mtimeMs;
  const srcMtime = getNewestSourceMtime();
  if (wasmMtime >= srcMtime) {
    console.log('public/basic.wasm is up to date (skipping AssemblyScript compile)');
    process.exit(0);
  }
}

const ascJs = path.resolve('node_modules/assemblyscript/bin/asc.js');
const result = fs.existsSync(ascJs)
  ? spawnSync(process.execPath, [ascJs, 'assembly/index.ts', '--config', 'asconfig.json', '--target', 'release'], {
      stdio: 'inherit',
    })
  : spawnSync('asc', ['assembly/index.ts', '--config', 'asconfig.json', '--target', 'release'], {
      stdio: 'inherit',
      shell: true,
    });

process.exit(result.status ?? 1);
