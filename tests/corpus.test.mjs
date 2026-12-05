import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WasmBasicHarness, STATUS } from './harness.mjs';

const gamesDir = path.resolve('public/games');
const examplesDir = path.resolve('public/examples');
const classicManifest = JSON.parse(fs.readFileSync(path.join(gamesDir, 'manifest.json'), 'utf8'));
const examplesManifest = JSON.parse(fs.readFileSync(path.join(examplesDir, 'manifest.json'), 'utf8'));
const allEntries = [
  ...classicManifest.map((entry) => ({ ...entry, baseDir: gamesDir })),
  ...examplesManifest.map((entry) => ({ ...entry, baseDir: examplesDir })),
];

function chooseInputForPrompt(gameId, tail, turn) {
  const u = tail.toUpperCase();
  if (u.includes('?REDO FROM START')) {
    return turn % 2 === 0 ? '2' : '1';
  }
  if (u.endsWith('?? ') || u.trimEnd().endsWith('??')) {
    return '1';
  }
  if (gameId === 'life') {
    return turn === 0 ? '***' : '';
  }
  if (gameId === 'banner') {
    if (turn === 0) return '1,1';
    return 'HI';
  }
  if (gameId === 'bilspel' || gameId === 'bilpov' || gameId === 'konsoldemo' || gameId === 'fysikdemo') {
    return 'N';
  }
  if (gameId === 'hex') {
    if (turn === 0) return 'N';
    if (u.includes('ANOTHER')) return 'NO';
    return '8,5';
  }
  if (gameId === 'animal') {
    if (u.includes('ARE YOU THINKING')) return turn === 0 ? 'YES' : 'NO';
    if (u.includes('IS IT A')) return 'YES';
    if (u.includes('SWIM')) return 'YES';
    if (turn > 8) return 'NO';
    return 'YES';
  }
  if (gameId === 'basbal' || gameId === 'basbl1') {
    if (u.includes('NAME')) return 'NY';
    if (u.includes('PLAY')) return turn % 2 === 0 ? 'FASTBALL' : 'SWING';
    return 'FASTBALL';
  }
  if (gameId === 'hello') {
    if (u.includes('NAME')) return 'ALICE';
    if (u.includes('PROBLEMS DO YOU HAVE')) return 'JOB';
    if (u.includes('ANY MORE')) return 'NO';
    if (u.includes('MONEY')) return 'YES';
    return 'YES';
  }
  if (gameId === 'mnoply') {
    if (u.includes('PLAYER')) return 'ALICE';
    if (u.includes('QUIT')) return 'QUIT';
    if (u.includes('BUY')) return 'BUY';
    if (u.includes('SELL') || u.includes('HOUSE')) return 'NO';
    return 'ROLL';
  }
  if (gameId === 'salvo') {
    if (u.includes('START') || u.includes('SEE MY SHOTS')) return 'YES';
    return `${(turn % 10) + 1},${Math.floor(turn / 10) + 1}`;
  }
  if (gameId === 'spcwar') {
    if (u.includes('COMMAND')) {
      const cmds = ['1', '2', '7', '1'];
      return cmds[turn % cmds.length];
    }
    return '1';
  }
  if (gameId === '1check') {
    if (u.includes('JUMP FROM')) return '0';
    if (u.includes('TRY AGAIN')) return 'NO';
    return '0';
  }
  if (gameId === 'gomoko') {
    if (u.includes('PLAY AGAIN')) return '0';
    return turn > 4 ? '-1,-1' : '3,3';
  }
  if (gameId === 'words' || gameId === 'word' || gameId === 'hang' || gameId === 'synonm' || gameId === 'letter') {
    const letters = ['E', 'A', 'T', 'S', 'O', 'N', 'R', 'I'];
    if (u.includes('AGAIN') || u.includes('ANOTHER')) return 'NO';
    if (u.includes('LETTER') || u.includes('GUESS')) return letters[turn % letters.length];
    return 'NO';
  }

  // Generic heuristics
  if (u.includes('ANOTHER') || u.includes('AGAIN') || u.includes('PLAY MORE')) {
    return u.includes('1 FOR YES') ? '0' : (u.includes("'Y'") ? 'N' : 'NO');
  }
  if (u.includes('INSTRUCTIONS') || u.includes('DIRECTIONS') || u.includes('RULES') || u.includes('FAMILIAR')) {
    if (u.includes('TYPE A 1') || u.includes('1 FOR YES')) return '0';
    return u.includes("'Y'") || u.includes('Y FOR YES') || u.includes('Y OR N') ? 'N' : 'NO';
  }
  if (u.includes('YES OR NO') || u.includes("'YES' OR 'NO'")) {
    return turn < 2 ? 'YES' : 'NO';
  }
  if (u.includes('(Y OR N)') || u.includes("'Y' FOR YES")) {
    return turn < 2 ? 'Y' : 'N';
  }
  if (u.includes('1 FOR YES, 0 FOR NO')) {
    return turn < 2 ? '1' : '0';
  }
  if (u.includes('NAME') || u.includes('WHO ARE YOU')) {
    return 'PLAYER';
  }
  if (u.includes('COORDINATES') || u.includes('ROW,COL') || u.includes('X,Y')) {
    return '2,2';
  }
  if (u.includes('DISTANCE') && u.includes('ANGLE')) {
    return '45,45,1000';
  }
  if (u.includes(',')) {
    return '1,2';
  }
  // Safe positive numeric fallback (works for menu choices, bets, guesses, counts)
  const nums = ['2', '1', '3', '5', '10', '0'];
  return nums[turn % nums.length];
}

async function runCorpusEntries(label, entries, baseDir) {
  const vm = await WasmBasicHarness.create();
  const failures = [];
  const results = [];

  for (const entry of entries) {
    vm.init();
    vm.setSeed(12345);
    const src = fs.readFileSync(path.join(baseDir, entry.filename), 'utf8');
    const lineCount = vm.loadProgram(src);
    assert.ok(lineCount > 0, `${entry.filename} should load >0 lines`);

    let status = vm.exports.startRun(-1);
    let output = vm.drainOut();
    let ops = 0;
    let turns = 0;
    const maxOps = 150000;
    const maxTurns = 25;

    while (ops < maxOps) {
      if (status === STATUS.RUNNING) {
        const chunk = Math.min(2500, maxOps - ops);
        status = vm.exports.step(chunk);
        ops += chunk;
        output += vm.drainOut();
      } else if (status === STATUS.SLEEPING) {
        status = vm.exports.contRun();
      } else if (status === STATUS.NEED_INPUT) {
        if (turns >= maxTurns) break;
        const reply = chooseInputForPrompt(entry.id, output.slice(-240), turns);
        turns++;
        const len = vm.writeIn(reply);
        status = vm.exports.provideInput(len);
        output += vm.drainOut();
      } else if (status === STATUS.HALTED) {
        const chain = vm.getChainTarget();
        if (chain) {
          const targetFile = allEntries.find(
            (m) => m.id === chain.trim().toLowerCase()
          );
          if (targetFile) {
            const chainSrc = fs.readFileSync(
              path.join(targetFile.baseDir, targetFile.filename),
              'utf8'
            );
            vm.loadProgram(chainSrc);
            status = vm.exports.startRun(-1);
            output += vm.drainOut();
            continue;
          }
        }
        break;
      } else {
        break;
      }
    }

    const row = {
      file: entry.filename,
      lines: lineCount,
      status,
      ops,
      turns,
      outBytes: output.length,
      curLine: vm.exports.getCurrentLine(),
      tail: output.slice(-160).replace(/\r?\n/g, ' | '),
    };
    results.push(row);

    const silentSetupOk = entry.id === 'mnopfl' && status === STATUS.HALTED;
    if (status === STATUS.ERROR || (!silentSetupOk && output.length === 0)) {
      failures.push(row);
    }
  }

  console.log(`\n${label}: ${results.length - failures.length}/${results.length} passed with output and zero errors.`);
  if (failures.length > 0) {
    console.log('\nFailures:');
    for (const f of failures) {
      console.log(`  FAIL ${f.file} (line ${f.curLine}, turns=${f.turns}, ops=${f.ops}, out=${f.outBytes}): ${f.tail}`);
    }
  }

  assert.equal(failures.length, 0, `${failures.length} games failed or produced empty output`);
}

test('All 108 classic programs in public/games/manifest.json load and run without interpreter errors', async () => {
  assert.equal(classicManifest.length, 108, 'Expected strictly 108 classic 1975 programs');
  await runCorpusEntries('Classic 1975 Corpus', classicManifest, gamesDir);
});

test('All custom examples in public/examples/manifest.json load and run without interpreter errors', async () => {
  assert.ok(examplesManifest.length >= 1, 'Expected at least 1 custom example in public/examples/manifest.json');
  await runCorpusEntries('Custom Examples Corpus', examplesManifest, examplesDir);
});
