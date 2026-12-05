import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WasmBasicHarness, STATUS, HOTRELOAD } from './harness.mjs';
import {
  isProgramEditCommand,
  isFullscreenActive,
  canEditProgram,
  shouldBlockTerminalSubmission,
  shouldBlockTerminalPaste,
} from '../public/edit_guard.js';
import {
  clampTermCols,
  computeTerminalGeometry,
  parseWidthCommand,
} from '../public/terminal_grid.js';
import {
  getAutocompleteSuggestions,
  computeTabCompletion,
  parseAutocompleteCommand,
} from '../public/autocomplete.js';
import {
  TerminalCodeEditor,
  computeNextLineNumber,
  countUnnumberedCodeLines,
  clampSplitPercent,
  EDITOR_HOT_RELOAD_DEBOUNCE_MS,
  shouldAutoRunOnHotReload,
} from '../public/terminal_editor.js';
import {
  DEFAULT_PHYSICS_SCENE_STARTER,
  PHYSICS_PARAM_SCHEMA,
  parsePhysicsObjectsFromCode,
  allocateNextPhysicsId,
  insertPhysicsObjectIntoCode,
  updatePhysicsObjectInCode,
  togglePhysicsObjectInCode,
  setAllPhysicsObjectsEnabled,
  removePhysicsObjectFromCode,
  hitTestPhysicsObjects,
  getPhysicsObjectClickTarget,
  parseObjectActivitiesFromCode,
  formatObjectActivityLine,
  insertObjectActivityIntoCode,
  removeObjectActivityFromCode,
  getPhysicsModeFromCode,
  setPhysicsModeInCode,
  getGfxResolutionFromCode,
  setGfxResolutionInCode,
} from '../public/scene_sync.js';
import {
  COMMAND_PARAM_SCHEMAS,
  parseCommandAtColumn,
  formatCommandStatement,
  updateCommandInCode,
} from '../public/cmd_editor.js';
import {
  createDefaultWorkspaceFS,
  serializeWorkspaceFS,
  deserializeWorkspaceFS,
  isBasicFileName,
  getNodePath,
  getChildren,
  createFolder,
  createFile,
  renameNode,
  deleteNode,
  moveNode,
  updateFileContent,
  getWordAndLineStats,
} from '../public/workspace_fs.js';

test('Arithmetic, precedence, scientific notation, and relational operators', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(`
10 PRINT -2^2; 2^-3; 2**3; 1.5E2; .5
20 A=B=0: C,D=7
30 PRINT A; B; C; D
40 PRINT (3=3); (3#4); (3<>3); (4>2 AND 5>=5); (2 MIN 9); (2 MAX 9)
50 END
`);
  assert.equal(res.status, STATUS.HALTED);
  assert.match(res.output, /-4\s+0\.125\s+8\s+150\s+0\.5/);
  assert.match(res.output, /0\s+0\s+7\s+7/);
  assert.match(res.output, /-1\s+-1\s+0\s+-1\s+2\s+9/);
});

test('PRINT zones, TAB, SPC, SPA, LIN, and backslash/ampersand DEC syntax', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(`
10 &"HI";\\&"THERE";:PRINT "A","B"
20 PRINT TAB(5);"X";TAB(10);"Y"
30 PRINT "1";SPC(3);"2";SPA(2);"3"
40 PRINT "TOP":PRINT LIN(2);"BOT"
50 END
`);
  assert.equal(res.status, STATUS.HALTED);
  const lines = res.output.split('\n');
  assert.equal(lines[0], 'HITHEREA      B');
  assert.equal(lines[1], '     X    Y');
  assert.equal(lines[2], '1   2  3');
  assert.equal(lines[3], 'TOP');
  assert.equal(lines[4], '');
  assert.equal(lines[5], '');
  assert.equal(lines[6], 'BOT');
});

test('PRINT USING and IMAGE line templates', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(`
10 PRINT USING "###.##", 12.345
20 PRINT USING "YOU'RE BEHIND $**##,.##", 123.4
30 PRINT USING "'LLLL 'RRRR 'CCCC", "AB", "CD", "EF"
40 PRINT USING "\\   \\ ! &", "HELLO", "WORLD", "ALL"
50 PRINT USING 100, 7, "RED", "BLUE"
60 END
100 IMAGE ## ! \\   \\
`);
  assert.equal(res.status, STATUS.HALTED);
  const lines = res.output.replace(/\n$/, '').split('\n');
  assert.equal(lines[0], ' 12.35');
  assert.equal(lines[1], "YOU'RE BEHIND $*123.40");
  assert.equal(lines[2], 'AB       CD  EF  ');
  assert.equal(lines[3], 'HELLO W ALL');
  assert.equal(lines[4], ' 7 R BLUE ');
});

test('PRINT USING overflow and colon image line', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(`
10 PRINT USING "###", 12345
20 PRINT USING 100, 4, 5
30 END
100 : # / #
`);
  assert.equal(res.status, STATUS.HALTED);
  const lines = res.output.trim().split('\n');
  assert.equal(lines[0], '%12345');
  assert.equal(lines[1], ' 4 / 5');
});

test('MAT matrix operations, DET, INV, TRN, MAT READ, MAT INPUT, NUM', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(
    `
10 DIM A(2,2), B(2,2), C(2,2), V(5)
20 DATA 4, 7, 2, 6
30 MAT READ A
40 MAT B = INV(A)
50 PRINT INT(DET*100+.5)/100
60 MAT C = A * B
70 PRINT INT(C(1,1)*1000+.5)/1000; INT(C(1,2)*1000+.5)/1000; INT(C(2,2)*1000+.5)/1000
80 MAT C = TRN(A)
90 PRINT C(1,2); C(2,1)
100 MAT B = CON(2,2): MAT B = (3) * B
110 PRINT B(2,2)
120 MAT INPUT V
130 PRINT NUM; V(1); V(3)
140 END
`,
    ['10,20,30']
  );
  assert.equal(res.status, STATUS.HALTED);
  assert.match(res.output, /\b10\b/);
  assert.match(res.output, /1\s+0\s+1/);
  assert.match(res.output, /2\s+7/);
  assert.match(res.output, /\b3\b/);
  assert.match(res.output, /3\s+10\s+30/);
});

test('CHANGE string <-> ASCII array conversion', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(`
10 A$ = "ABC"
20 CHANGE A$ TO A
30 PRINT A(0); A(1); A(2); A(3)
40 A(1) = 90
50 CHANGE A TO B$
60 PRINT B$
70 END
`);
  assert.equal(res.status, STATUS.HALTED);
  assert.match(res.output, /3\s+65\s+66\s+67/);
  assert.match(res.output, /ZBC/);
});

test('DEC RIGHT/RIGHT$, NUM$, MID$ assignment, INSTR, POS, HP A$[i,j], ASC(SOH)', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(`
10 P$ = "\\AFISH"
20 PRINT RIGHT$(P$, 3)
30 X$ = NUM$(5)
40 PRINT "["; MID$(X$, 2, LEN(X$)-2); "]"
50 S$ = "HELLO"
60 MID$(S$, 2, 2) = "AI"
70 PRINT S$
80 PRINT INSTR(1, "ABCD", "C"); POS("ABCD", "B", 1)
90 A$ = "ABCDEF": PRINT A$[2,4]
100 PRINT ASC(SOH); ASC(A)
110 END
`);
  assert.equal(res.status, STATUS.HALTED);
  const lines = res.output.trim().split('\n');
  assert.equal(lines[0], 'FISH');
  assert.equal(lines[1], '[5]');
  assert.equal(lines[2], 'HAILO');
  assert.match(lines[3], /3\s+2/);
  assert.equal(lines[4], 'BCD');
  assert.match(lines[5], /1\s+65/);
});

test('Single-line and multi-line DEF FN with INPUT inside DEF FN', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(
    `
10 DEF FNS(X) = X*X + 1
20 PRINT FNS(4)
30 R = FNASK("ENTER YES")
40 PRINT "GOT="; R
50 END
100 DEF FNASK(P$)
110 PRINT P$;: INPUT A$
120 IF LEFT$(A$,1)="Y" THEN FNASK = 42 ELSE FNASK = 99
130 FNEND
`,
    ['YES']
  );
  assert.equal(res.status, STATUS.HALTED);
  assert.match(res.output, /17/);
  assert.match(res.output, /GOT=\s*42/);
});

test('FOR/NEXT, zero-trip, nested, GOTO OF, ON GOSUB, and resumable statement modifiers', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(
    `
10 S=0: FOR I=1 TO 0: S=999: NEXT I: PRINT "ZERO=";S
20 FOR I=1 TO 3: FOR J=1 TO 2: PRINT I*10+J;: NEXT J, I: PRINT
30 INPUT X(I) FOR I=1 TO 3
40 PRINT X(I); IF X(I)>10 FOR I=1 TO 3
50 PRINT
60 K=2: GOTO K OF 100, 110
100 PRINT "BAD": END
110 PRINT "OK" UNLESS K<>2
120 END
`,
    ['5', '20', '30']
  );
  assert.equal(res.status, STATUS.HALTED);
  assert.match(res.output, /ZERO=\s*0/);
  assert.match(res.output, /11\s+12\s+21\s+22\s+31\s+32/);
  assert.match(res.output, /20\s+30/);
  assert.match(res.output, /OK/);
});

test('INPUT multi-value, continuation ??, bad number ?REDO FROM START, LINPUT, and #Y', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(
    `
10 INPUT "TWO"; A, B
20 PRINT A+B
30 LINPUT N$
40 PRINT N$(0); N$(1); N$(2)
50 INPUT $K
60 PRINT K=#Y
70 END
`,
    ['notnum', '10', '25', 'JONASW', 'Y']
  );
  assert.equal(res.status, STATUS.HALTED);
  assert.match(res.output, /\?REDO FROM START/);
  assert.match(res.output, /\?\?/);
  assert.match(res.output, /35/);
  assert.match(res.output, /6\s*JONASW/);
  assert.match(res.output, /-1/);
});

test('STOP + CONT, ON ERROR GOTO + RESUME, VFS OPEN/PRINT#/INPUT#/IF END#/RECORD/GET/PUT', async () => {
  const vm = await WasmBasicHarness.create();
  vm.loadProgram(`
10 OPEN "TEST.DAT" FOR OUTPUT AS FILE #1
20 PRINT #1, "ALPHA"
30 PRINT #1, "BETA"
40 CLOSE #1
50 OPEN "TEST.DAT" FOR INPUT AS FILE #2
60 IF END #2 THEN 100
70 INPUT #2, S$
80 PRINT S$
90 GOTO 70
100 CLOSE #2
110 RECORD V: OPEN 8, "SCORES"
120 V=77: PUT 8, 110, 3
130 V=0: GET 8, 110, 3: PRINT "REC="; V
140 STOP
150 PRINT "RESUMED"
160 END
`);
  let st = vm.exports.startRun(-1);
  while (st === STATUS.RUNNING) st = vm.exports.step(1000);
  let out = vm.drainOut();
  assert.equal(st, STATUS.STOPPED, `Unexpected status ${st}, output: ${out}`);
  assert.match(out, /ALPHA\nBETA\nREC=\s*77/);
  assert.match(out, /STOP AT LINE 140/);

  st = vm.exports.contRun();
  while (st === STATUS.RUNNING) st = vm.exports.step(1000);
  out = vm.drainOut();
  assert.equal(st, STATUS.HALTED);
  assert.match(out, /RESUMED/);
});

test('REPL commands: line editing, LIST, RUN, NEW, immediate statements', async () => {
  const vm = await WasmBasicHarness.create();
  vm.evalLine('10 PRINT "ONE"');
  vm.evalLine('20 PRINT "TWO"');
  vm.evalLine('15 PRINT "MID"');
  vm.evalLine('20'); // delete line 20
  const listed = vm.evalLine('LIST');
  assert.equal(listed.out.trim(), '10 PRINT "ONE"\n15 PRINT "MID"');

  let r = vm.evalLine('RUN');
  while (r.status === STATUS.RUNNING) {
    r.status = vm.exports.step(1000);
    r.out += vm.drainOut();
  }
  assert.equal(r.out.trim(), 'ONE\nMID');

  const imm = vm.evalLine('PRINT 6*7');
  assert.equal(imm.out.trim(), '42');
});

test('Fullscreen edit guard blocks program editing outside fullscreen and allows gameplay INPUT', () => {
  assert.equal(isProgramEditCommand('10 PRINT "HI"'), true);
  assert.equal(isProgramEditCommand('  10'), true);
  assert.equal(isProgramEditCommand('NEW'), true);
  assert.equal(isProgramEditCommand('scratch'), true);
  assert.equal(isProgramEditCommand('DELETE 10-50'), true);
  assert.equal(isProgramEditCommand('DEL 20'), true);
  assert.equal(isProgramEditCommand('DELETE10'), true);

  assert.equal(isProgramEditCommand('RUN'), false);
  assert.equal(isProgramEditCommand('LIST'), false);
  assert.equal(isProgramEditCommand('CATALOG'), false);
  assert.equal(isProgramEditCommand('OLD HAMURABI'), false);
  assert.equal(isProgramEditCommand('PRINT 2+2'), false);
  assert.equal(isProgramEditCommand('CLS'), false);
  assert.equal(isProgramEditCommand('HELP'), false);
  assert.equal(isProgramEditCommand('CONT'), false);
  assert.equal(isProgramEditCommand('DELIVERY'), false);

  assert.equal(canEditProgram(false), true);
  assert.equal(canEditProgram(true), true);

  assert.equal(
    shouldBlockTerminalSubmission({
      status: STATUS.IDLE,
      needInputStatus: STATUS.NEED_INPUT,
      line: '10 PRINT "HI"',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalSubmission({
      status: STATUS.IDLE,
      needInputStatus: STATUS.NEED_INPUT,
      line: 'NEW',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalSubmission({
      status: STATUS.IDLE,
      needInputStatus: STATUS.NEED_INPUT,
      line: 'RUN',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalSubmission({
      status: STATUS.NEED_INPUT,
      needInputStatus: STATUS.NEED_INPUT,
      line: '10',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalSubmission({
      status: STATUS.NEED_INPUT,
      needInputStatus: STATUS.NEED_INPUT,
      line: '5,3',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalSubmission({
      status: STATUS.IDLE,
      needInputStatus: STATUS.NEED_INPUT,
      line: '10 PRINT "HI"',
      isFullscreen: true,
    }),
    false
  );

  assert.equal(
    shouldBlockTerminalPaste({
      status: STATUS.IDLE,
      needInputStatus: STATUS.NEED_INPUT,
      text: 'LIST\n10 PRINT 1\nRUN',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalPaste({
      status: STATUS.IDLE,
      needInputStatus: STATUS.NEED_INPUT,
      text: '10 PRINT 1',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalPaste({
      status: STATUS.IDLE,
      needInputStatus: STATUS.NEED_INPUT,
      text: 'LIST\nRUN',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalPaste({
      status: STATUS.NEED_INPUT,
      needInputStatus: STATUS.NEED_INPUT,
      text: '10',
      isFullscreen: false,
    }),
    false
  );
  assert.equal(
    shouldBlockTerminalPaste({
      status: STATUS.IDLE,
      needInputStatus: STATUS.NEED_INPUT,
      text: '10 PRINT 1\n20 END',
      isFullscreen: true,
    }),
    false
  );

  assert.equal(isFullscreenActive({}, {}), false);
  assert.equal(isFullscreenActive({}, {}, true), true);
  assert.equal(isFullscreenActive({ fullscreenElement: {} }, {}), true);
  assert.equal(isFullscreenActive({ webkitFullscreenElement: {} }, {}), true);
  assert.equal(isFullscreenActive({ mozFullScreenElement: {} }, {}), true);
  assert.equal(isFullscreenActive({ msFullscreenElement: {} }, {}), true);
  assert.equal(
    isFullscreenActive(
      {},
      { matchMedia: (q) => ({ matches: q === '(display-mode: fullscreen)' }) }
    ),
    true
  );
  assert.equal(
    isFullscreenActive(
      {},
      { innerWidth: 1920, innerHeight: 1080, screen: { width: 1920, height: 1080 } }
    ),
    true
  );
  assert.equal(
    isFullscreenActive(
      {},
      { innerWidth: 1920, innerHeight: 940, screen: { width: 1920, height: 1080 } }
    ),
    false
  );
});

test('WASM terminal width wrapping, print zones, and TAB clamping', async () => {
  const vm = await WasmBasicHarness.create();
  assert.equal(vm.exports.getTerminalCols(), 80);
  assert.equal(vm.exports.getTerminalRows(), 24);

  vm.exports.setTerminalSize(72, 24);
  assert.equal(vm.exports.getTerminalCols(), 72);
  assert.equal(vm.exports.getTerminalRows(), 24);

  // Continuous string longer than 72 chars wraps at exact column 72
  const wrapRes = vm.runProgram(`
10 FOR I=1 TO 75: PRINT "X";: NEXT I
20 PRINT: P0=POS(0): PRINT "POS="; P0
30 FOR I=1 TO 73: PRINT "Y";: NEXT I
40 P1=POS(0): PRINT ":POS="; P1
50 END
`);
  assert.equal(wrapRes.status, STATUS.HALTED);
  const wrapLines = wrapRes.output.split('\n');
  assert.equal(wrapLines[0], 'X'.repeat(72));
  assert.equal(wrapLines[1], 'XXX');
  assert.equal(wrapLines[2], 'POS= 0 ');
  assert.equal(wrapLines[3], 'Y'.repeat(72));
  assert.equal(wrapLines[4], 'Y:POS= 1 ');

  // TAB beyond termCols stays on the current line at termCols - 1 (keeps plots aligned)
  vm.exports.setTerminalSize(72, 24);
  const tabRes = vm.runProgram(`
10 PRINT TAB(80);"*"
20 END
`);
  assert.equal(tabRes.status, STATUS.HALTED);
  const tabLine = tabRes.output.split('\n')[0];
  assert.equal(tabLine.length, 72);
  assert.equal(tabLine, ' '.repeat(71) + '*');

  // Print zones adapt to 132-col wide teleprinter vs 72-col
  vm.exports.setTerminalSize(132, 24);
  const wideZoneRes = vm.runProgram(`
10 PRINT "A","B","C","D","E","F","G"
20 END
`);
  assert.equal(wideZoneRes.status, STATUS.HALTED);
  const wideLines = wideZoneRes.output.trimEnd().split('\n');
  assert.equal(wideLines.length, 1);
  assert.equal(wideLines[0].includes('G'), true);
});

test('Terminal grid geometry auto-fits font size and parses WIDTH/MARGIN commands', () => {
  assert.equal(clampTermCols(30), 40);
  assert.equal(clampTermCols(72), 72);
  assert.equal(clampTermCols(200), 132);
  assert.equal(clampTermCols('abc'), 80);

  // Narrow viewport auto-shrinks font so all 80 columns fit without horizontal overflow
  const narrow = computeTerminalGeometry({
    viewportWidth: 640,
    viewportHeight: 480,
    cols: 80,
  });
  assert.equal(narrow.cols, 80);
  assert.equal(narrow.overflowsWidth, false);
  assert.equal(narrow.visibleCols >= 80, true);
  assert.equal(narrow.fontSize < 16, true);

  // Fullscreen 1920x1080 fits 132 columns comfortably at readable scale with >=24 rows
  const wide = computeTerminalGeometry({
    viewportWidth: 1920,
    viewportHeight: 1080,
    cols: 132,
  });
  assert.equal(wide.cols, 132);
  assert.equal(wide.overflowsWidth, false);
  assert.equal(wide.rows >= 24, true);

  // Large manual font size reports horizontal overflow cleanly
  const manual = computeTerminalGeometry({
    viewportWidth: 800,
    viewportHeight: 600,
    cols: 132,
    manualFontPx: 24,
  });
  assert.equal(manual.fontSize, 24);
  assert.equal(manual.overflowsWidth, true);

  assert.deepEqual(parseWidthCommand('LIST'), { isWidthCmd: false });
  assert.deepEqual(parseWidthCommand('WIDTH'), { isWidthCmd: true, cols: null });
  assert.deepEqual(parseWidthCommand('WIDTH 72'), { isWidthCmd: true, cols: 72 });
  assert.deepEqual(parseWidthCommand('margin 132'), { isWidthCmd: true, cols: 132 });
  assert.equal(Boolean(parseWidthCommand('WIDTH 20').error), true);
  assert.equal(Boolean(parseWidthCommand('WIDTH ABC').error), true);
});

test('Autocomplete matches commands, OLD/LOAD game filenames, and computes Tab completions', () => {
  const sampleManifest = [
    { id: 'reverse', filename: 'reverse.bas', title: 'REVERSE', description: 'Reverse numbers' },
    { id: 'rocket', filename: 'rocket.bas', title: 'ROCKET', description: 'Apollo landing' },
    { id: 'rocksp', filename: 'rocksp.bas', title: 'ROCKSP', description: 'Rock scissors paper' },
    { id: 'rockt1', filename: 'rockt1.bas', title: 'ROCKT1', description: 'Lunar landing 1' },
    { id: 'rockt2', filename: 'rockt2.bas', title: 'ROCKT2', description: 'Lunar landing 2' },
    { id: 'roulet', filename: 'roulet.bas', title: 'ROULET', description: 'Roulette' },
    { id: 'rusrou', filename: 'rusrou.bas', title: 'RUSROU', description: 'Russian roulette' },
    { id: 'hmrabi', filename: 'hmrabi.bas', title: 'HMRABI', description: 'Sumeria' },
  ];

  // OLD R matches all R* games sorted cleanly
  const rMatches = getAutocompleteSuggestions('OLD R', sampleManifest);
  assert.deepEqual(
    rMatches.map((m) => m.value),
    ['OLD REVERSE', 'OLD ROCKET', 'OLD ROCKSP', 'OLD ROCKT1', 'OLD ROCKT2', 'OLD ROULET', 'OLD RUSROU']
  );

  // OLD ROC extends to common prefix OLD ROCK via Tab, and single match completes immediately
  const rocMatches = getAutocompleteSuggestions('OLD ROC', sampleManifest);
  assert.deepEqual(computeTabCompletion('OLD ROC', rocMatches, 0), {
    nextValue: 'OLD ROCK',
    accepted: false,
  });
  const rocksMatches = getAutocompleteSuggestions('OLD ROCKS', sampleManifest);
  assert.deepEqual(computeTabCompletion('OLD ROCKS', rocksMatches, 0), {
    nextValue: 'OLD ROCKSP',
    accepted: true,
  });

  // LOAD preserves LOAD verb
  const loadH = getAutocompleteSuggestions('LOAD H', sampleManifest);
  assert.deepEqual(loadH.map((m) => m.value), ['LOAD HMRABI']);

  // Bare command prefixes & argument presets
  assert.deepEqual(
    getAutocompleteSuggestions('O', sampleManifest).map((m) => m.value),
    ['OLD ']
  );
  assert.deepEqual(
    getAutocompleteSuggestions('CA', sampleManifest).map((m) => m.value),
    ['CATALOG', 'CAT']
  );
  assert.deepEqual(
    getAutocompleteSuggestions('WI', sampleManifest).map((m) => m.value),
    ['WIDTH ']
  );
  assert.deepEqual(
    getAutocompleteSuggestions('WIDTH 7', sampleManifest).map((m) => m.value),
    ['WIDTH 72']
  );
  assert.deepEqual(
    getAutocompleteSuggestions('AUTOCOMPLETE O', sampleManifest).map((m) => m.value),
    ['AUTOCOMPLETE ON', 'AUTOCOMPLETE OFF']
  );
  assert.deepEqual(getAutocompleteSuggestions('10 PRINT', sampleManifest), []);

  // Command parser
  assert.deepEqual(parseAutocompleteCommand('AUTOCOMPLETE'), { isCmd: true, enabled: null });
  assert.deepEqual(parseAutocompleteCommand('autocomplete on'), { isCmd: true, enabled: true });
  assert.deepEqual(parseAutocompleteCommand('AUTOCOMPLETE PÅ'), { isCmd: true, enabled: true });
  assert.deepEqual(parseAutocompleteCommand('autocomplete off'), { isCmd: true, enabled: false });
  assert.deepEqual(parseAutocompleteCommand('AUTOCOMPLETE AV'), { isCmd: true, enabled: false });
  assert.equal(Boolean(parseAutocompleteCommand('AUTOCOMPLETE MAYBE').error), true);
  assert.deepEqual(parseAutocompleteCommand('RUN'), { isCmd: false });
});

test('HORSES (horses.bas) runs full race, formats odds, accepts valid bets, and prints payouts', async () => {
  const vm = await WasmBasicHarness.create();
  const src = fs.readFileSync('public/games/horses.bas', 'utf8');
  vm.loadProgram(src);

  const inputs = ['4,1,100,0'];
  let idx = 0;
  let st = vm.exports.startRun(-1);
  let out = vm.drainOut();
  let ops = 0;

  while (ops < 150000) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(2000);
      ops += 2000;
      out += vm.drainOut();
    } else if (st === STATUS.SLEEPING) {
      st = vm.exports.contRun();
      out += vm.drainOut();
    } else if (st === STATUS.NEED_INPUT) {
      assert.ok(idx < inputs.length, `Unexpected extra input prompt: ${out.slice(-200)}`);
      const len = vm.writeIn(inputs[idx++]);
      st = vm.exports.provideInput(len);
      out += vm.drainOut();
    } else {
      break;
    }
  }

  assert.equal(st, STATUS.STOPPED, `Unexpected final status ${st}, tail: ${out.slice(-200)}`);
  assert.match(out, /8 COALTOWN\s+30 :1/);
  assert.equal(out.includes('HORSE NO. OR WIN-PLACE-SHOW IN ERROR'), false);
  assert.match(out, /POS\.  HORSE   LENGTHS BEHIND\n 1 [^\n0]+\n 2 /);
  assert.equal(out.includes('$2 MUTUELS PAID:'), true);
  assert.match(out, /\d+\.\d0/);
  assert.match(out, /YOUR TOTAL (WINNINGS|LOSSES) AMOUNT TO \$/);

  // Explicit check for `IF cond THEN lineNum \ fallback` vs `IF cond THEN stmt \ stmt2`
  vm.init();
  const ifSep = vm.runProgram(`
10 A=0: IF A=0 THEN 30 \\ PRINT "SKIP";
20 GOTO 40
30 B=5: IF B=0 THEN 40 \\ PRINT "FALLTHROUGH";
40 C=0: IF C=1 THEN PRINT "NO1"; \\ PRINT "NO2";
50 D=1: IF D=1 GOTO 70 \\ PRINT "SKIP2";
60 GOTO 80
70 PRINT "OK"
80 END
`);
  assert.equal(ifSep.status, STATUS.HALTED);
  assert.equal(ifSep.output.trim(), 'FALLTHROUGHOK');
});

test('INKEY$ non-blocking key queue and flicker-free CLS work in WASM', async () => {
  const vm = await WasmBasicHarness.create();
  vm.loadProgram(`
10 PRINT "PRE";
20 CLS
30 PRINT "WAIT"
40 STOP
50 A$=INKEY$
60 B$=INKEY$
70 C$=INKEY$
80 PRINT "[";A$;B$;C$;"]"
90 END
`);
  let st = vm.exports.startRun(-1);
  let out1 = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(1000);
    out1 += vm.drainOut();
  }
  assert.equal(st, STATUS.STOPPED);
  assert.equal(out1.includes('PRE'), false);
  assert.equal(out1.startsWith('WAIT\nSTOP AT LINE 40'), true);

  vm.exports.pushKey(87); // 'W'
  vm.exports.pushKey(68); // 'D'
  st = vm.exports.contRun();
  let out2 = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(1000);
    out2 += vm.drainOut();
  }
  assert.equal(st, STATUS.HALTED);
  assert.equal(out2.trim(), '[WD]');
});

test('BILSPEL (examples/bilspel.bas) renders X-bordered track, steers + with keys, and detects crashes', async () => {
  const vm = await WasmBasicHarness.create();
  const src = fs.readFileSync('public/examples/bilspel.bas', 'utf8');
  vm.loadProgram(src);

  // 1) Steer down then right around the first bend and quit with 'Q'
  const keys = ['S', 'D', 'Q'];
  let keyIdx = 0;
  let st = vm.exports.startRun(-1);
  let allFrames = vm.drainOut();
  let lastFrame = allFrames;
  let ops = 0;

  while (ops < 50000) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(2000);
      ops += 2000;
      const chunkOut = vm.drainOut();
      if (chunkOut) {
        allFrames += chunkOut;
        lastFrame = chunkOut;
      }
    } else if (st === STATUS.SLEEPING) {
      if (keyIdx < keys.length) {
        vm.exports.pushKey(keys[keyIdx++].charCodeAt(0));
      }
      st = vm.exports.contRun();
      const chunkOut = vm.drainOut();
      if (chunkOut) {
        allFrames += chunkOut;
        lastFrame = chunkOut;
      }
    } else {
      break;
    }
  }

  assert.equal(st, STATUS.HALTED);
  assert.match(lastFrame, /TACK FOR ATT DU SPELADE BILSPEL!/);
  assert.equal(allFrames.includes('XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX'), true);
  assert.equal(allFrames.includes('X        | +'), true);
  assert.equal(allFrames.includes('X        |  +'), true);

  // 2) Let car drive straight until hitting right X wall, then decline replay ('N')
  vm.init();
  vm.loadProgram(src);
  st = vm.exports.startRun(-1);
  let crashOut = vm.drainOut();
  ops = 0;
  let sentReply = false;
  while (ops < 100000) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(2000);
      ops += 2000;
      crashOut += vm.drainOut();
    } else if (st === STATUS.SLEEPING) {
      st = vm.exports.contRun();
      crashOut += vm.drainOut();
    } else if (st === STATUS.NEED_INPUT && !sentReply) {
      sentReply = true;
      const len = vm.writeIn('N');
      st = vm.exports.provideInput(len);
      crashOut += vm.drainOut();
    } else {
      break;
    }
  }

  assert.equal(st, STATUS.HALTED);
  assert.match(crashOut, /KRASCH! DU KORDE IN I BARRIAREN \(X\)!/);
  assert.equal(vm.bells > 0, true);
});

test('Classic 1975 library and custom examples library have separate manifests and paths', () => {
  const classicManifest = JSON.parse(fs.readFileSync('public/games/manifest.json', 'utf8'));
  const examplesManifest = JSON.parse(fs.readFileSync('public/examples/manifest.json', 'utf8'));

  assert.equal(classicManifest.length, 108);
  assert.equal(classicManifest.some((e) => e.id === 'bilspel'), false);
  assert.equal(fs.existsSync('public/games/bilspel.bas'), false);
  assert.equal(classicManifest.every((e) => e.library === 'classic' && e.path === `./games/${e.filename}`), true);

  assert.ok(examplesManifest.length >= 4);
  const bilspel = examplesManifest.find((e) => e.id === 'bilspel');
  assert.ok(bilspel);
  assert.equal(bilspel.library, 'examples');
  assert.equal(bilspel.path, './examples/bilspel.bas');
  assert.equal(fs.existsSync('public/examples/bilspel.bas'), true);

  const bilpov = examplesManifest.find((e) => e.id === 'bilpov');
  assert.ok(bilpov);
  assert.equal(bilpov.library, 'examples');
  assert.equal(bilpov.path, './examples/bilpov.bas');
  assert.equal(fs.existsSync('public/examples/bilpov.bas'), true);

  const konsoldemo = examplesManifest.find((e) => e.id === 'konsoldemo');
  assert.ok(konsoldemo);
  assert.equal(konsoldemo.library, 'examples');
  assert.equal(konsoldemo.path, './examples/konsoldemo.bas');
  assert.equal(fs.existsSync('public/examples/konsoldemo.bas'), true);

  const fysikdemo = examplesManifest.find((e) => e.id === 'fysikdemo');
  assert.ok(fysikdemo);
  assert.equal(fysikdemo.library, 'examples');
  assert.equal(fysikdemo.path, './examples/fysikdemo.bas');
  assert.equal(fs.existsSync('public/examples/fysikdemo.bas'), true);

  const acBil = getAutocompleteSuggestions('OLD B', [...classicManifest, ...examplesManifest]);
  const bilHit = acBil.find((s) => s.label === 'BILSPEL');
  const povHit = acBil.find((s) => s.label === 'BILPOV');
  assert.ok(bilHit);
  assert.ok(povHit);
  assert.equal(bilHit.detail.startsWith('[NYA EXEMPEL] '), true);
  assert.equal(povHit.detail.startsWith('[NYA EXEMPEL] '), true);
});

test('BILPOV (examples/bilpov.bas) renders 3D POV road, cockpit, steers, accelerates, and exits cleanly', async () => {
  const vm = await WasmBasicHarness.create();
  const src = fs.readFileSync('public/examples/bilpov.bas', 'utf8');
  vm.loadProgram(src);

  const keys = ['W', 'D', 'A', 'S', 'Q'];
  let keyIdx = 0;
  let st = vm.exports.startRun(-1);
  let allFrames = vm.drainOut();
  let lastFrame = allFrames;
  let ops = 0;

  while (ops < 80000) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(2000);
      ops += 2000;
      const chunkOut = vm.drainOut();
      if (chunkOut) {
        allFrames += chunkOut;
        lastFrame = chunkOut;
      }
    } else if (st === STATUS.SLEEPING) {
      if (keyIdx < keys.length) {
        vm.exports.pushKey(keys[keyIdx++].charCodeAt(0));
      }
      st = vm.exports.contRun();
      const chunkOut = vm.drainOut();
      if (chunkOut) {
        allFrames += chunkOut;
        lastFrame = chunkOut;
      }
    } else {
      break;
    }
  }

  assert.equal(st, STATUS.HALTED);
  assert.match(lastFrame, /TACK FOR ATT DU SPELADE BILPOV!/);
  assert.equal(allFrames.includes('POV RACER  FART:'), true);
  assert.equal(allFrames.includes('KM/H  VARV:1/3'), true);
  assert.equal(allFrames.includes('[  -O- ]'), true);
  assert.equal(allFrames.includes('[  O-->]'), true);
  assert.equal(allFrames.includes('[<--O  ]'), true);
  assert.equal(allFrames.includes('/==============================================================\\'), true);
  const maxLineLen = Math.max(...allFrames.split(/\r?\n/).map((line) => line.length));
  assert.ok(maxLineLen <= 64, `Expected all POV frame lines <= 64 chars, got ${maxLineLen}`);
});

test('TerminalCodeEditor navigates with arrows, edits text, adds numbered lines, and runs in WASM', async () => {
  // Empty init
  const emptyEd = new TerminalCodeEditor('');
  assert.deepEqual(emptyEd.lines, ['10 ']);
  assert.equal(emptyEd.row, 0);
  assert.equal(emptyEd.col, 3);
  assert.equal(emptyEd.dirty, false);

  // Helpers
  assert.equal(computeNextLineNumber(['10 PRINT 1', '20 END'], 0), 15);
  assert.equal(computeNextLineNumber(['10 PRINT 1', '20 END'], 1), 30);
  assert.equal(computeNextLineNumber(['10 PRINT 1', '11 END'], 0), null);
  assert.equal(countUnnumberedCodeLines(['10 PRINT 1', 'PRINT 2', '', '20 END']), 1);
  assert.equal(clampSplitPercent(10), 25);
  assert.equal(clampSplitPercent(90), 75);
  assert.equal(clampSplitPercent(50), 50);
  assert.equal(clampSplitPercent('abc'), 50);
  assert.ok(EDITOR_HOT_RELOAD_DEBOUNCE_MS > 0);
  assert.equal(
    shouldAutoRunOnHotReload({ hotReloadEnabled: true, workspaceMode: 'split', loadedLineCount: 2 }),
    true
  );
  assert.equal(
    shouldAutoRunOnHotReload({ hotReloadEnabled: true, workspaceMode: 'console', loadedLineCount: 2 }),
    true
  );
  assert.equal(
    shouldAutoRunOnHotReload({ hotReloadEnabled: false, workspaceMode: 'split', loadedLineCount: 2 }),
    false
  );
  assert.equal(
    shouldAutoRunOnHotReload({ hotReloadEnabled: true, workspaceMode: 'edit', loadedLineCount: 2 }),
    false
  );
  assert.equal(
    shouldAutoRunOnHotReload({ hotReloadEnabled: true, workspaceMode: 'split', loadedLineCount: 0 }),
    false
  );

  // Navigation, preferredCol, editing, auto-numbered Enter, Backspace/Delete, Tab, Ctrl+D
  const ed = new TerminalCodeEditor('10 LET A=1\n20 END');
  ed.handleKey({ key: 'ArrowDown' });
  assert.equal(ed.row, 1);
  ed.handleKey({ key: 'ArrowRight' });
  assert.equal(ed.col, 1);
  ed.handleKey({ key: 'ArrowUp' });
  assert.equal(ed.row, 0);
  assert.equal(ed.col, 1);

  ed.handleKey({ key: 'End' });
  assert.equal(ed.col, 10);
  // Press Enter at end of line 10 before line 20 -> inserts "15 "
  ed.handleKey({ key: 'Enter' });
  assert.equal(ed.row, 1);
  assert.equal(ed.lines[1], '15 ');
  assert.equal(ed.col, 3);

  ed.insertText('LET A=A+41');
  assert.equal(ed.lines[1], '15 LET A=A+41');

  // Insert line below 20 END -> "30 "
  ed.handleKey({ key: 'ArrowDown' });
  ed.insertLineBelow();
  assert.equal(ed.row, 3);
  assert.equal(ed.lines[3], '30 ');
  ed.insertText('PRINT "SUM=";A');

  // Mid-line edit + Backspace + Delete
  ed.setCursor(0, 9);
  ed.handleKey({ key: 'Delete' });
  ed.handleKey({ key: '5' });
  assert.equal(ed.lines[0], '10 LET A=5');

  // Move line 20 (currently row 2: "20 END") below 30 so END comes last via Ctrl+D + paste
  ed.setCursor(2, 0);
  ed.handleKey({ key: 'd', ctrlKey: true });
  assert.equal(ed.lines.length, 3);
  ed.setCursor(2, ed.lines[2].length);
  ed.insertText('\n40 END');
  assert.equal(ed.dirty, true);

  // Verify autocomplete includes EDIT / ED / SPLIT
  assert.deepEqual(
    getAutocompleteSuggestions('ED', []).map((s) => s.label),
    ['EDIT', 'ED']
  );
  assert.deepEqual(
    getAutocompleteSuggestions('SP', []).map((s) => s.label),
    ['SPLIT']
  );

  // Run edited program straight in WASM
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram(ed.getText());
  assert.equal(res.status, STATUS.HALTED);
  assert.equal(res.output.trim(), 'SUM= 46');
});

test('LIFE (life.bas) simulates Conway Game of Life Blinker oscillation and VT05 frame pacing', async () => {
  const vm = await WasmBasicHarness.create();
  const src = fs.readFileSync('public/games/life.bas', 'utf8');
  vm.loadProgram(src);

  const inputs = ['***', ''];
  let inIdx = 0;
  let st = vm.exports.startRun(-1);
  let pre = vm.drainOut();
  let ops = 0;

  // Feed pattern until first generation runs
  while (ops < 20000 && inIdx < inputs.length) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(2000);
      ops += 2000;
      pre += vm.drainOut();
    } else if (st === STATUS.NEED_INPUT) {
      const len = vm.writeIn(inputs[inIdx++]);
      st = vm.exports.provideInput(len);
      pre += vm.drainOut();
    } else {
      break;
    }
  }
  assert.match(pre, /ENTER YOUR PATTERN/);

  const frames = [];
  while (ops < 40000 && frames.length < 3) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(2000);
      ops += 2000;
    } else if (st === STATUS.NEED_INPUT && inIdx < inputs.length) {
      const len = vm.writeIn(inputs[inIdx++]);
      st = vm.exports.provideInput(len);
    } else if (st === STATUS.SLEEPING) {
      assert.equal(vm.exports.getSleepMs(), 250);
      assert.equal(vm.exports.getScreenClearedFlag(), 1);
      frames.push(vm.drainOut());
      st = vm.exports.contRun();
    } else {
      break;
    }
  }

  assert.equal(frames.length, 3, `Expected 3 Life frames, got ${frames.length}`);
  for (let g = 0; g < 3; g++) {
    assert.match(frames[g], new RegExp(`GENERATION:\\s*${g}\\s+POPULATION:\\s*3`));
    assert.equal(frames[g].includes('INVALID!'), false);
  }

  const starRows = (frame) =>
    frame
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.includes('*'));

  // Gen 0: horizontal '***' on 1 row
  assert.deepEqual(starRows(frames[0]).map((l) => l.trim()), ['***']);
  // Gen 1: vertical blinker ('*' on 3 separate consecutive rows)
  assert.deepEqual(starRows(frames[1]).map((l) => l.trim()), ['*', '*', '*']);
  // Gen 2: back to horizontal '***' on 1 row
  assert.deepEqual(starRows(frames[2]).map((l) => l.trim()), ['***']);
});

test('WASM hotReloadProgram live-patches running code, preserves variables/stacks/INPUT, and falls back safely', async () => {
  const vm = await WasmBasicHarness.create();

  // 1) Live loop continuation with preserved variables, arrays, and inserted line
  vm.loadProgram(`
10 X=0: DIM A(2): A(1)=99
20 X=X+1: PRINT "V1:";X;A(1)
30 SLEEP 0.1
40 GOTO 20
`);
  let st = vm.exports.startRun(-1);
  let out = vm.drainOut();
  let sleeps = 0;
  while (sleeps < 2) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(1000);
      out += vm.drainOut();
    } else if (st === STATUS.SLEEPING) {
      sleeps++;
      if (sleeps < 2) {
        st = vm.exports.contRun();
        out += vm.drainOut();
      } else {
        break;
      }
    } else {
      break;
    }
  }
  assert.equal(st, STATUS.SLEEPING);
  assert.match(out, /V1:\s*2\s+99/);

  // Empty source while active must NOT clobber the running program
  const emptyRes = vm.hotReloadProgram('   \n   ');
  assert.equal(emptyRes.code, HOTRELOAD.EMPTY);
  assert.equal(emptyRes.status, STATUS.SLEEPING);

  // Hot-patch line 20 + insert line 25 while sleeping
  const patch1 = vm.hotReloadProgram(`
10 X=0: DIM A(2): A(1)=99
20 X=X+1: PRINT "V2:";X;A(1)
25 PRINT "NEW";X
30 SLEEP 0.1
40 GOTO 20
`);
  assert.equal(patch1.code, HOTRELOAD.PRESERVED);
  assert.equal(patch1.changedLines, 2);
  assert.equal(patch1.status, STATUS.SLEEPING);

  st = vm.exports.contRun();
  out = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(1000);
    out += vm.drainOut();
    if (st === STATUS.SLEEPING) break;
  }
  assert.match(out, /V2:\s*3\s+99/);
  assert.match(out, /NEW\s*3/);

  // 2) FOR/NEXT and GOSUB/RETURN stack remapping when lines are inserted above
  vm.init();
  vm.loadProgram(`
10 FOR I=1 TO 4
20 GOSUB 100
30 NEXT I
40 END
100 PRINT "A";I
110 STOP
120 RETURN
`);
  st = vm.exports.startRun(-1);
  let sOut = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(1000);
    sOut += vm.drainOut();
  }
  assert.equal(st, STATUS.STOPPED);
  assert.match(sOut, /A 1/);

  const patch2 = vm.hotReloadProgram(`
5 REM SHIFT ALL INDICES
10 FOR I=1 TO 4
20 GOSUB 100
25 PRINT "POST";I
30 NEXT I
40 END
90 REM SHIFT SUBROUTINE
100 PRINT "B";I
110 REM REMOVED STOP
120 RETURN
`);
  assert.equal(patch2.code, HOTRELOAD.PRESERVED);
  assert.equal(patch2.status, STATUS.STOPPED);
  st = vm.exports.contRun();
  sOut = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(2000);
    sOut += vm.drainOut();
  }
  assert.equal(st, STATUS.HALTED);
  assert.equal(sOut.includes('B 2'), true);
  assert.equal(sOut.includes('POST 2'), true);
  assert.equal(sOut.includes('POST 4'), true);

  // 3) Live NEED_INPUT state preservation
  vm.init();
  vm.loadProgram(`
10 INPUT "NUM";N
20 PRINT "OUT=";N*2
30 END
`);
  st = vm.exports.startRun(-1);
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(1000);
    vm.drainOut();
  }
  assert.equal(st, STATUS.NEED_INPUT);
  const patch3 = vm.hotReloadProgram(`
10 INPUT "NUM";N
20 PRINT "OUT=";N*10
30 END
`);
  assert.equal(patch3.code, HOTRELOAD.PRESERVED);
  assert.equal(patch3.status, STATUS.NEED_INPUT);
  const inLen = vm.writeIn('7');
  st = vm.exports.provideInput(inLen);
  let inOut = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(1000);
    inOut += vm.drainOut();
  }
  assert.equal(st, STATUS.HALTED);
  assert.equal(inOut.trim(), 'OUT= 70');

  // 4) BILSPEL live sprite hot-patch while driving (STEPS stays 1 -> 2, not reset!)
  vm.init();
  const bilSrc = fs.readFileSync('public/examples/bilspel.bas', 'utf8');
  vm.loadProgram(bilSrc);
  st = vm.exports.startRun(-1);
  vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(2000);
    vm.drainOut();
  }
  assert.equal(st, STATUS.SLEEPING);
  vm.exports.pushKey('S'.charCodeAt(0));
  st = vm.exports.contRun();
  vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(2000);
    vm.drainOut();
  }
  assert.equal(st, STATUS.SLEEPING);
  const patchedBil = bilSrc.replaceAll('"+"', '"@"');
  const patch4 = vm.hotReloadProgram(patchedBil);
  assert.equal(patch4.code, HOTRELOAD.PRESERVED);
  st = vm.exports.contRun();
  let bilFrame = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(2000);
    bilFrame += vm.drainOut();
  }
  assert.match(bilFrame, /STEG:\s*2\b/);
  assert.equal(bilFrame.includes('@'), true);

  // 5) Active inline modifier loop edited on the same line -> clean RESTARTED fallback
  vm.init();
  vm.loadProgram(`
10 X=0
20 X=X+1 \\ SLEEP 0.1 WHILE X<5
30 END
`);
  st = vm.exports.startRun(-1);
  vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(500);
    vm.drainOut();
  }
  assert.equal(st, STATUS.SLEEPING);
  const patch5 = vm.hotReloadProgram(`
10 X=0
20 X=X+2 \\ SLEEP 0.1 WHILE X<10
30 END
`);
  assert.equal(patch5.code, HOTRELOAD.RESTARTED);
  assert.equal(vm.exports.getLineCount(), 3);
});

test('WASM 320x200 bit-graphics console primitives, PALETTE, POINT, VSYNC, and live hot-reload', async () => {
  const vm = await WasmBasicHarness.create();
  assert.equal(vm.exports.getGfxWidth(), 320);
  assert.equal(vm.exports.getGfxHeight(), 200);
  assert.equal(vm.exports.isGfxActive(), 0);

  const res = vm.runProgram(`
10 GCLS 1
20 COLOR 7, 1
30 PSET 10, 10, 11
40 PSET (11, 10), 12
50 LINE (0, 0)-(30, 0), 8
60 FRECT 50, 20, 10, 8, 10
70 RECT 49, 19, 12, 10, 7
80 FCIRCLE 160, 100, 12, 9
90 CIRCLE (160, 100), 15, 14
100 FTRI 220, 40, 240, 20, 260, 40, 3
110 TRI 220, 40, 240, 20, 260, 40, 15
120 PALETTE 11, 12, 240, 34
130 GTEXT 5, 180, "AB", 7, 1
140 PRINT POINT(10,10); POINT(11,10); POINT(55,24); POINT(160,100); POINT(240,32); POINT(350,0)
150 END
`);
  assert.equal(res.status, STATUS.HALTED);
  assert.equal(vm.exports.isGfxActive(), 1);
  assert.equal(vm.exports.isGfxDirty(), 1);
  assert.equal(res.output.trim(), '11  12  10  9  3 -1');

  // Verify custom PALETTE 11 RGB written into WASM RGBA buffer
  assert.deepEqual(vm.getGfxPixelRgba(10, 10), [12, 240, 34, 255]);
  // Out-of-bounds POINT returns -1, valid border line is color 8 (#ff004d)
  assert.deepEqual(vm.getGfxPixelRgba(15, 0), [0xff, 0x00, 0x4d, 255]);

  // Verify VSYNC yields with STATUS.SLEEPING and hotReloadProgram preserves active framebuffer + state
  vm.init();
  vm.loadProgram(`
10 GCLS 1: X=5
20 PSET X, 50, 10
30 VSYNC 33
40 X=X+1: GOTO 20
`);
  let st = vm.exports.startRun(-1);
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(1000);
  }
  assert.equal(st, STATUS.SLEEPING);
  assert.equal(vm.exports.getSleepMs(), 33);

  const hr = vm.hotReloadProgram(`
10 GCLS 1: X=5
20 PSET X, 50, 14
30 VSYNC 33
40 X=X+1: GOTO 20
`);
  assert.equal(hr.code, HOTRELOAD.PRESERVED);
  st = vm.exports.contRun();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(1000);
    if (st === STATUS.SLEEPING) break;
  }
  // X preserved at 6 (not reset to 5), pixel at (5,50) kept color 10 and (6,50) got patched color 14!
  assert.deepEqual(vm.getGfxPixelRgba(5, 50), [0xff, 0xec, 0x27, 255]);
  assert.deepEqual(vm.getGfxPixelRgba(6, 50), [0xff, 0x77, 0xa8, 255]);
});

test('KONSOLDEMO (examples/konsoldemo.bas) draws 320x200 scene, handles keys, and quits cleanly', async () => {
  const vm = await WasmBasicHarness.create();
  const src = fs.readFileSync('public/examples/konsoldemo.bas', 'utf8');
  vm.loadProgram(src);

  const keys = ['D', 'W', 'Q'];
  let keyIdx = 0;
  let st = vm.exports.startRun(-1);
  let out = vm.drainOut();
  let ops = 0;

  while (ops < 100000) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(2000);
      ops += 2000;
      out += vm.drainOut();
    } else if (st === STATUS.SLEEPING) {
      if (keyIdx < keys.length) {
        vm.exports.pushKey(keys[keyIdx++].charCodeAt(0));
      }
      st = vm.exports.contRun();
      out += vm.drainOut();
    } else {
      break;
    }
  }

  assert.equal(st, STATUS.HALTED);
  assert.equal(vm.exports.isGfxActive(), 1);
  assert.match(out, /TACK FOR ATT DU SPELADE KONSOLDEMO!/);
});

test('WASM advanced 2D graphics: CAMERA, CLIP, ELLIPSE, ROTPOLY, FLOOD, GSCROLL, GRAD, sprites, and particles', async () => {
  const vm = await WasmBasicHarness.create();
  const program = [
    '10 GCLS 0',
    '20 CAMERA 10, 5',
    '30 CLIP 20, 20, 40, 40',
    '40 FRECT 25, 20, 12, 12, 10', // maps to screen (15,15) -> clipped at x<20 and y<20, visible at (22,22)
    '50 PSET 15, 25, 8', // maps to screen (5,20) -> clipped out!
    '60 CLIP',
    '70 CAMERA 0, 0',
    '80 ELLIPSE 100, 60, 20, 10, 12',
    '90 FELLIPSE 100, 60, 10, 5, 8',
    '100 ROTPOLY 160, 60, 14, 5, 0.4, 11, 1',
    '110 RECT 195, 45, 20, 20, 7',
    '120 FLOOD 205, 55, 9',
    '130 GRAD 140, 159, 1, 2',
    '140 SPRDEF 1, 4, 4, "8888/8..8/8..8/8888"',
    '145 SPRPIX 1, 1, 1, 10',
    '150 SPRITE 1, 250, 40, 2, 0, 0, 0',
    '155 SPRITE 1, 270, 40, 2, 1, 0, 0.5',
    '160 PARTICLE 150, 100, 4, 0, 10, 14, 2, 0',
    '165 PSTEP 1',
    '170 PDRAW',
    '175 PBURST 220, 120, 6, 2, 8, 10, 8, 0.1',
    '180 PSTEP 1: PDRAW: PCLEAR',
    '190 PRINT POINT(22,22);POINT(5,20);POINT(100,60);POINT(205,55);POINT(252,42)',
    '200 GSCROLL 2, 0, 0',
    '210 PRINT POINT(24,22)',
    '220 END',
  ].join('\n');

  const res = vm.runProgram(program);
  assert.equal(res.status, STATUS.HALTED);
  assert.equal(vm.exports.isGfxActive(), 1);
  assert.match(res.output, /10\s+-?\d*|0\s+8\s+9\s+10/);
  const nums = res.output.trim().split(/\s+/).map(Number);
  assert.equal(nums[0], 10); // FRECT visible inside clip
  assert.equal(nums[1], 0);  // PSET outside clip stayed background 0
  assert.equal(nums[2], 8);  // FELLIPSE center
  assert.equal(nums[3], 9);  // FLOOD interior
  assert.equal(nums[4], 10); // SPRPIX(1,1) scaled x2 at (250+2, 40+2)
  assert.equal(nums[5], 10); // GSCROLL shifted (22,22) right by 2 to (24,22)
});

test('WASM 2D physics engine: gravity, bounce, collisions, springs, raycast, enable/disable, and hot-reload', async () => {
  const vm = await WasmBasicHarness.create();
  const program = [
    '10 GCLS 0',
    '20 PHYSINIT 0, 500',
    '30 PHYSBOUNDS 0, 0, 320, 190, 0.8',
    '40 PHYSBOX 0, 160, 180, 200, 12, 0, 4, 0.6, 0.2',
    '50 PHYSBALL 1, 160, 60, 8, 1, 10, 0.85, 0.1',
    '60 PHYSBALL 2, 160, 120, 8, 1, 12, 0.85, 0.1',
    '70 PHYSPROP 1, 0.85, 0.1, 0.002, 77',
    '80 PHYSANCHOR 0, 2, 160, 80, 35, 90, 2',
    '90 FOR F=1 TO 45',
    '100   PHYSSTEP 0.033, 4',
    '110   IF PHYSHIT(1, 2) THEN H=H+1',
    '120 NEXT F',
    '130 R=PHYSRAY(40, 180, 280, 180)',
    '140 PHYSDRAW 7',
    '150 PRINT INT(PHYSX(1));INT(PHYSY(1));H>0;R;INT(RAYX);PHYSTAG(1);PHYSCOUNT',
    '160 PHYSENABLE 2, 0',
    '170 PRINT PHYSCOUNT;PHYSRAY(160, 10, 160, 175)>=0',
    '180 VSYNC 20',
    '190 PRINT 0',
    '200 END',
  ].join('\n');

  vm.loadProgram(program);
  let st = vm.exports.startRun(-1);
  let out = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(4000);
    out += vm.drainOut();
  }
  assert.equal(st, STATUS.SLEEPING);
  const nums = out.trim().split(/\s+/).map(Number);
  assert.equal(nums[0], 160);
  assert.ok(nums[1] > 70, 'Ball 1 should have fallen downward under gravity');
  assert.equal(nums[2], -1, 'Ball 1 and Ball 2 should collide (H>0 -> -1)');
  assert.equal(nums[3], 0, 'Horizontal ray at y=180 should hit static box 0');
  assert.ok(Math.abs(nums[4] - 60) <= 2, 'Ray entry x should be at left edge of box (160 - 100 = 60)');
  assert.equal(nums[5], 77, 'PHYSTAG preserved');
  assert.equal(nums[6], 3, '3 active bodies before disabling #2');
  assert.equal(nums[7], 2, '2 active bodies after PHYSENABLE 2, 0');
  assert.deepEqual(vm.getGfxPixelRgba(160, 180), [0xab, 0x52, 0x36, 255]); // box 0 drawn in brown (#4)

  // Verify live hot-reload preserves existing physics bodies without resetting them!
  const hr = vm.hotReloadProgram(program.replace('190 PRINT 0', '190 PRINT INT(PHYSY(1))'));
  assert.equal(hr.code, HOTRELOAD.PRESERVED);
  st = vm.exports.contRun();
  let afterOut = vm.drainOut();
  while (st === STATUS.RUNNING) {
    st = vm.exports.step(4000);
    afterOut += vm.drainOut();
  }
  assert.equal(st, STATUS.HALTED);
  const yAfter = Number(afterOut.trim().split(/\s+/).pop());
  assert.ok(yAfter > 70, 'Physics body Y preserved across live hot-reload');
});

test('FYSIKDEMO (examples/fysikdemo.bas) simulates 2D physics, handles keys, and quits cleanly', async () => {
  const vm = await WasmBasicHarness.create();
  const src = fs.readFileSync('public/examples/fysikdemo.bas', 'utf8');
  vm.loadProgram(src);

  const keys = ['D', 'W', 'S', 'Q'];
  let keyIdx = 0;
  let st = vm.exports.startRun(-1);
  let out = vm.drainOut();
  let ops = 0;

  while (ops < 120000) {
    if (st === STATUS.RUNNING) {
      st = vm.exports.step(2000);
      ops += 2000;
      out += vm.drainOut();
    } else if (st === STATUS.SLEEPING) {
      if (keyIdx < keys.length) {
        vm.exports.pushKey(keys[keyIdx++].charCodeAt(0));
      }
      st = vm.exports.contRun();
      out += vm.drainOut();
    } else {
      break;
    }
  }

  assert.equal(st, STATUS.HALTED);
  assert.equal(vm.exports.isGfxActive(), 1);
  assert.match(out, /TACK FOR ATT DU SPELADE FYSIKDEMO!/);
});

test('TerminalCodeEditor supports multi-line selection, copy/cut/paste replacement, and clearAll()', () => {
  const ed = new TerminalCodeEditor('10 PRINT "A"\n20 PRINT "B"\n30 END');
  assert.equal(ed.hasSelection(), false);

  // Select across lines 1..2 using Shift+ArrowDown and Shift+ArrowRight
  ed.setCursor(0, 3);
  ed.handleKey({ key: 'ArrowDown', shiftKey: true });
  ed.handleKey({ key: 'ArrowRight', shiftKey: true });
  ed.handleKey({ key: 'ArrowRight', shiftKey: true });
  assert.equal(ed.hasSelection(), true);
  assert.equal(ed.getSelectedText(), 'PRINT "A"\n20 PR');

  const copyRes = ed.handleKey({ key: 'c', ctrlKey: true });
  assert.equal(copyRes.action, 'copy');
  assert.equal(copyRes.text, 'PRINT "A"\n20 PR');

  // Typing or pasting replaces selected text
  ed.insertText('LET X=1\n20 REM ');
  assert.equal(ed.hasSelection(), false);
  assert.equal(ed.getText(), '10 LET X=1\n20 REM INT "B"\n30 END');

  // Ctrl+A + Cut empties selection cleanly
  ed.handleKey({ key: 'a', ctrlKey: true });
  assert.equal(ed.getSelectedText(), '10 LET X=1\n20 REM INT "B"\n30 END');
  const cutRes = ed.handleKey({ key: 'x', ctrlKey: true });
  assert.equal(cutRes.action, 'cut');
  assert.equal(ed.getText(), '');

  // clearAll clears buffer completely
  ed.loadText('10 A=1\n20 END');
  ed.clearAll();
  assert.equal(ed.getText(), '');
  assert.equal(ed.dirty, true);
  assert.equal(ed.hasSelection(), false);
});

test('scene_sync parses, separates, inserts, edits, toggles ON/OFF, and removes 2D physics objects in unnumbered & numbered code', () => {
  let code = DEFAULT_PHYSICS_SCENE_STARTER;
  assert.match(code, /^GRAFIK:/m);
  assert.match(code, /GOTO GRAFIK/m);
  const initial = parsePhysicsObjectsFromCode(code);
  assert.equal(initial.length, 2);
  assert.equal(initial[0].id, 0);
  assert.equal(initial[0].lineNum, null);
  assert.equal(initial[1].id, 1);

  // Draw a new box -> receives separate id=2 cleanly before GRAFIK: loop without forcing line numbers
  const nextId = allocateNextPhysicsId(initial);
  assert.equal(nextId, 2);
  const ins = insertPhysicsObjectIntoCode(code, {
    kind: 'box',
    id: nextId,
    x: 180,
    y: 90,
    w: 30,
    h: 16,
    mass: 1,
    color: 12,
  });
  assert.equal(ins.id, 2);
  assert.equal(ins.lineNum, null);
  code = ins.text;
  const afterIns = parsePhysicsObjectsFromCode(code);
  assert.equal(afterIns.length, 3);
  assert.equal(afterIns[2].kind, 'box');
  assert.equal(afterIns[2].x, 180);

  // Toggle object #2 OFF then ON (unnumbered line)
  const off = togglePhysicsObjectInCode(code, afterIns[2].lineIndex);
  assert.equal(off.enabled, false);
  assert.match(off.text, /^REM \[OFF\] PHYSBOX 2,/m);
  const parsedOff = parsePhysicsObjectsFromCode(off.text);
  assert.equal(parsedOff.length, 3);
  assert.equal(parsedOff[2].enabled, false);
  assert.equal(allocateNextPhysicsId(parsedOff), 3); // Disabled ID remains reserved!

  const on = togglePhysicsObjectInCode(off.text, afterIns[2].lineIndex);
  assert.equal(on.enabled, true);
  assert.match(on.text, /^PHYSBOX 2,/m);

  // Batch all OFF / all ON
  const allOff = setAllPhysicsObjectsEnabled(on.text, false);
  assert.equal(allOff.changed, 3);
  assert.equal(parsePhysicsObjectsFromCode(allOff.text).every((o) => !o.enabled), true);
  const allOn = setAllPhysicsObjectsEnabled(allOff.text, true);
  assert.equal(allOn.changed, 3);
  assert.equal(parsePhysicsObjectsFromCode(allOn.text).every((o) => o.enabled), true);

  // Remove object #2
  const removed = removePhysicsObjectFromCode(allOn.text, afterIns[2].lineIndex);
  assert.equal(parsePhysicsObjectsFromCode(removed.text).length, 2);

  // Numbered scenes continue to insert with incremented line numbers
  const numberedIns = insertPhysicsObjectIntoCode(
    ['10 PHYSINIT 0, 420', '20 PHYSBOX 0, 160, 188, 220, 10, 0', '500 PHYSSTEP 0.033', '510 GOTO 500'].join('\n'),
    { kind: 'box', id: 1, x: 180, y: 90, w: 30, h: 16, mass: 1, color: 12 }
  );
  assert.equal(numberedIns.lineNum, 30);
  assert.match(numberedIns.text, /30 PHYSBOX 1,/);

  // Drawing on empty code scaffolds unnumbered physics loop automatically
  const fromEmpty = insertPhysicsObjectIntoCode('', {
    kind: 'ball',
    x: 80,
    y: 40,
    r: 12,
    mass: 1,
    color: 8,
  });
  assert.equal(fromEmpty.id, 0);
  assert.match(fromEmpty.text, /PHYSINIT/);
  assert.match(fromEmpty.text, /GRAFIK:/);
  assert.match(fromEmpty.text, /PHYSSTEP/);
  assert.equal(parsePhysicsObjectsFromCode(fromEmpty.text).length, 1);

  // Update object position/rotation/size/color, hit-testing rotated OBB, and click targets
  const rotRes = updatePhysicsObjectInCode(on.text, afterIns[2].lineIndex, {
    x: 200,
    y: 110,
    w: 60,
    h: 12,
    angle: 45,
    color: 8,
    mass: 0,
  });
  assert.equal(rotRes.obj.angle, 45);
  assert.equal(rotRes.obj.isStatic, true);
  assert.match(rotRes.text, /^PHYSBOX 2, 200, 110, 60, 12, 0, 8, 0\.45, 0\.3, 45/m);
  const parsedRot = parsePhysicsObjectsFromCode(rotRes.text);
  assert.equal(parsedRot[2].angle, 45);
  // Point along 45-deg rotated major axis (+18, +18 from center 200,110 -> rotated local x ~25.4 <= 30, y ~0 <= 6)
  const hitRot = hitTestPhysicsObjects(parsedRot, 218, 128);
  assert.ok(hitRot && hitRot.id === 2);
  // Point perpendicular to 45-deg rotated major axis (+18, -18 from center -> outside thin h=12 box)
  const missRot = hitTestPhysicsObjects(parsedRot, 218, 92);
  assert.equal(missRot, null);

  // Switching kind + enabled state via updatePhysicsObjectInCode (unnumbered & numbered)
  const switched = updatePhysicsObjectInCode(rotRes.text, afterIns[2].lineIndex, {
    kind: 'ball',
    r: 14,
    enabled: false,
  });
  assert.match(switched.text, /^REM \[OFF\] PHYSBALL 2,/m);
  const switchedNum = updatePhysicsObjectInCode(numberedIns.text, 2, {
    kind: 'ball',
    r: 14,
    enabled: false,
  });
  assert.match(switchedNum.text, /30 REM \[OFF\] PHYSBALL 1,/);

  // Click target matching in code editor (both numbered and unnumbered)
  assert.equal(getPhysicsObjectClickTarget('120 PHYSBALL 7, 160, 80, 10', 4), true); // 'PHYSBALL'
  assert.equal(getPhysicsObjectClickTarget('PHYSBALL 7, 160, 80, 10', 9), true); // unnumbered '7'
  assert.equal(getPhysicsObjectClickTarget('120 PHYSBALL 7, 160, 80, 10', 18), false); // later coordinate
  assert.equal(getPhysicsObjectClickTarget('120 REM [OFF] PHYSBOX 2, 10, 10, 20, 20', 15), true);
  assert.equal(getPhysicsObjectClickTarget('10 PRINT "PHYSBALL 7"', 11), false);

  // Parameter schema includes Swedish labels and descriptions for every field
  assert.ok(PHYSICS_PARAM_SCHEMA.ball.length >= 9);
  assert.ok(PHYSICS_PARAM_SCHEMA.box.length >= 10);
  for (const field of [...PHYSICS_PARAM_SCHEMA.ball, ...PHYSICS_PARAM_SCHEMA.box]) {
    assert.ok(field.label.length > 0 && field.desc.length > 5);
  }
});

test('WASM 2D physics rotation: tilted OBB ramp deflects ball, OBB-OBB SAT, rotated raycast, and PHYSANG', async () => {
  const vm = await WasmBasicHarness.create();
  const program = [
    '10 GCLS 0',
    '20 PHYSINIT 0, 500',
    '30 PHYSBOX 0, 160, 130, 140, 12, 0, 4, 0.7, 0.1, 25',
    '40 PHYSBALL 1, 160, 40, 8, 1, 10, 0.8, 0.05',
    '50 PHYSBOX 2, 160, 80, 24, 16, 1, 12, 0.5, 0.2',
    '60 PHYSROT 2, 35',
    '65 A2INIT = INT(PHYSANG(2)+0.5)',
    '70 FOR F=1 TO 40',
    '80   PHYSSTEP 0.033, 4',
    '90   IF PHYSHIT(0, 2) THEN B=1',
    '100 NEXT F',
    '110 R=PHYSRAY(160, 10, 160, 190)',
    '120 PHYSDRAW 7',
    '130 PRINT INT(PHYSX(1));B;R>=0;INT(PHYSANG(0)+0.5);A2INIT;INT(PHYSANG(2)+0.5)',
    '140 END',
  ].join('\n');

  const res = vm.runProgram(program);
  assert.equal(res.status, STATUS.HALTED);
  const nums = res.output.trim().split(/\s+/).map(Number);
  assert.ok(nums[0] > 165, `Expected ball on +25 deg tilted ramp to roll/bounce right (>165), got ${nums[0]}`);
  assert.equal(nums[1], 1, 'Rotated OBB #2 should collide with rotated OBB ramp #0');
  assert.equal(nums[2], -1, 'Vertical ray should hit rotated OBB');
  assert.equal(nums[3], 25);
  assert.equal(nums[4], 35);
  assert.notEqual(nums[5], 35, `Expected dynamic box #2 to rotate on collision with tilted ramp, got ${nums[5]}`);
  assert.deepEqual(vm.getGfxPixelRgba(160, 130), [0xab, 0x52, 0x36, 255]); // rotated brown ramp drawn
});

test('WASM 2D angular rigid-body physics: floor/platform torque settles plank flat, ledge tipping, PHYSANGVEL/PHYSOMEGA, clean FTRI', async () => {
  const vm = await WasmBasicHarness.create();
  const program = [
    'GCLS 0',
    'FTRI 50, 130, 110, 145, 70, 159, 10',
    'PHYSINIT 0, 420',
    'PHYSBOUNDS 0, 0, 320, 196, 0.25',
    'PHYSBOX 0, 90, 160, 80, 12, 1, 10, 0.2, 0.4, 25',
    'PHYSBOX 1, 230, 120, 60, 12, 0, 4, 0.3, 0.4, 0',
    'PHYSBOX 2, 230, 85, 64, 12, 1, 12, 0.2, 0.4, 22',
    'PHYSBOX 3, 280, 60, 30, 8, 0, 5, 0.2, 0.5, 0',
    'PHYSBOX 4, 297, 48, 24, 12, 1, 8, 0.2, 0.5, 0',
    'PHYSBOX 5, 60, 30, 20, 12, 1, 11, 0.3, 0.3, 0',
    'PHYSOMEGA 5, 90',
    'PHYSTORQUE 5, 5000',
    'WMAX = 0',
    'W5 = 0',
    'FOR F = 1 TO 90',
    '  PHYSSTEP 0.033, 6',
    '  AW = ABS(PHYSANGVEL(0))',
    '  IF AW > WMAX THEN WMAX = AW',
    '  IF F = 1 THEN W5 = PHYSANGVEL(5)',
    'NEXT F',
    'A0 = PHYSANG(0)',
    'A2 = PHYSANG(2)',
    'A4 = PHYSANG(4)',
    'PRINT INT(A0); INT(A2); INT(A4); INT(WMAX); INT(W5)',
    'END',
  ].join('\n');

  const res = vm.runProgram(program);
  assert.equal(res.status, STATUS.HALTED);
  // Check FTRI bottom vertex regression fix: bottom-most row at y=159 must NOT span horizontally from x=50..70
  assert.deepEqual(vm.getGfxPixelRgba(50, 159), [0x0a, 0x0c, 0x12, 255]);

  const [a0, a2, a4, wmax, w5] = res.output.trim().split(/\s+/).map(Number);
  const flatDist = (deg) => Math.min(deg % 360, 360 - (deg % 360));
  assert.ok(wmax > 10, `Expected tilted plank to acquire angular velocity upon hitting floor, got WMAX=${wmax}`);
  assert.ok(flatDist(a0) < 8, `Expected tilted plank #0 to topple flat on floor, got angle=${a0}`);
  assert.ok(flatDist(a2) < 8, `Expected tilted plank #2 to topple flat on static platform, got angle=${a2}`);
  assert.ok(a4 > 15 && a4 < 345, `Expected overhanging box #4 to tip clockwise off ledge, got angle=${a4}`);
  assert.ok(w5 > 50, `Expected PHYSOMEGA + PHYSTORQUE to produce positive angular velocity, got w5=${w5}`);
});

test('WASM optional line numbers and named labels (GRAFIK:, GOTO/GOSUB/IF/ON/RESTORE) + hotReloadProgram', async () => {
  const vm = await WasmBasicHarness.create();
  const program = [
    'REM PROGRAM UTAN RADNUMMER',
    'RESTORE DATA_PT',
    'READ A, B',
    'K = 2',
    'ON K GOTO SKIP_ME, GRAFIK',
    'PRINT "FEL"',
    'END',
    '',
    'SKIP_ME:',
    'PRINT "ALDRIG"',
    'END',
    '',
    'GRAFIK:',
    'IF A = 10 THEN HELPER_CALL',
    'PRINT "NEJ"',
    'END',
    '',
    'HELPER_CALL:',
    'GOSUB ADD_VAL',
    'PRINT A; B; SUM',
    'END',
    '',
    'ADD_VAL:',
    'SUM = A + B',
    'RETURN',
    '',
    'DATA_PT:',
    'DATA 10, 32',
  ].join('\n');

  const res = vm.runProgram(program);
  assert.equal(res.status, STATUS.HALTED);
  const nums = res.output.trim().split(/\s+/).map(Number);
  assert.deepEqual(nums, [10, 32, 42]);

  // Verify hotReloadProgram works on unnumbered labeled code (updates cleanly without returning EMPTY)
  const reloaded = vm.hotReloadProgram('GRAFIK:\nX = 99\nPRINT X\nEND');
  assert.notEqual(reloaded.code, HOTRELOAD.EMPTY);
  assert.equal(reloaded.lineCount, 4);
  let st2 = vm.exports.startRun(-1);
  let out2 = vm.drainOut();
  while (st2 === STATUS.RUNNING) {
    st2 = vm.exports.step(5000);
    out2 += vm.drainOut();
  }
  assert.equal(st2, STATUS.HALTED);
  assert.equal(out2.trim(), '99');
});

test('cmd_editor parses & updates all gfx/physics commands, expressions, multi-stmt lines, and unnumbered code', () => {
  assert.ok(COMMAND_PARAM_SCHEMAS.PHYSINIT);
  assert.ok(COMMAND_PARAM_SCHEMAS.PHYSBOUNDS);
  assert.ok(COMMAND_PARAM_SCHEMAS.GRAD);

  // PHYSINIT
  const pInit = parseCommandAtColumn('PHYSINIT 0, 420', 2);
  assert.ok(pInit && pInit.cmd === 'PHYSINIT');
  assert.equal(pInit.lineNum, null);
  assert.equal(pInit.values.gx, 0);
  assert.equal(pInit.values.gy, 420);
  const uInit = updateCommandInCode('PHYSINIT 0, 420', 0, pInit, { gx: -50, gy: 300 });
  assert.equal(uInit.lineText, 'PHYSINIT -50, 300');

  // Numbered PHYSBALL 7 with expression & multi-statement preservation
  const pMulti = parseCommandAtColumn('GRAFIK: CIRCLE 160, 100, T*0.5, 10 : FRECT 0, 0, 10, 10, 4', 9);
  assert.ok(pMulti && pMulti.cmd === 'CIRCLE');
  assert.equal(pMulti.isSingleStmt, false);
  assert.equal(pMulti.exprKeys.has('r'), true);
  assert.equal(pMulti.values.r, 'T*0.5');
  const uMulti = updateCommandInCode(
    'GRAFIK: CIRCLE 160, 100, T*0.5, 10 : FRECT 0, 0, 10, 10, 4',
    0,
    pMulti,
    { ...pMulti.values, cx: 180, color: 12 },
    { exprKeys: pMulti.exprKeys }
  );
  assert.equal(uMulti.lineText, 'GRAFIK: CIRCLE 180, 100, T*0.5, 12 : FRECT 0, 0, 10, 10, 4');

  // Expression formatted verbatim without quotes
  assert.equal(formatCommandStatement('PHYSGRAV', { gx: 0, gy: 'G*2' }, new Set(['gy'])), 'PHYSGRAV 0, G*2');

  // Single-statement disable/enable on unnumbered line
  const pBall = parseCommandAtColumn('PHYSBALL 7, 100, 50, 8, 1, 10', 9);
  assert.ok(pBall && pBall.cmd === 'PHYSBALL');
  const uOff = updateCommandInCode('PHYSBALL 7, 100, 50, 8, 1, 10', 0, pBall, pBall.values, { enabled: false });
  assert.match(uOff.lineText, /^REM \[OFF\] PHYSBALL 7, 100, 50, 8, 1, 10/);
});

test('WASM 2D object activities: PHYSMOVE launch dir/speed, PHYSDRIVE constant & patrol platform, PHYSSPIN static paddle', async () => {
  const vm = await WasmBasicHarness.create();
  const program = [
    'PHYSINIT 0, 400',
    'PHYSBOUNDS 0, 0, 320, 200, 0.8',
    'PHYSBALL 0, 50, 100, 6, 1, 10, 0.7, 0.2',
    'PHYSMOVE 0, 45, 100',
    'PHYSBOX 1, 140, 160, 50, 10, 0, 4, 0.5, 0.8',
    'PHYSDRIVE 1, 0, 120, 40',
    'PHYSBALL 2, 140, 147, 8, 1, 12, 0.2, 0.8',
    'PHYSBOX 3, 240, 100, 60, 8, 0, 11, 0.5, 0.3',
    'PHYSSPIN 3, 180',
    'X2START = PHYSX(2)',
    'FOR F = 1 TO 10',
    '  PHYSSTEP 0.033, 4',
    'NEXT F',
    'X0MID = PHYSX(0)',
    'Y0MID = PHYSY(0)',
    'X1MID = PHYSX(1)',
    'X2MID = PHYSX(2)',
    'A3MID = PHYSANG(3)',
    'FOR F = 1 TO 25',
    '  PHYSSTEP 0.033, 4',
    'NEXT F',
    'X1END = PHYSX(1)',
    'PRINT INT(X0MID); INT(Y0MID); INT(X1MID); INT(X1END); INT(X2START); INT(X2MID); INT(A3MID)',
    'END',
  ].join('\n');

  const res = vm.runProgram(program);
  assert.equal(res.status, STATUS.HALTED);
  const [x0mid, y0mid, x1mid, x1end, x2start, x2mid, a3mid] = res.output.trim().split(/\s+/).map(Number);

  // PHYSMOVE 0, 45, 100 -> ~+23 px in both +X and +Y over 0.33s (from 50, 100)
  assert.ok(x0mid > 68 && y0mid > 118, `Expected PHYSMOVE 45 deg ball to move down-right from (50,100), got (${x0mid},${y0mid})`);
  // PHYSDRIVE 1, 0, 120, 40 -> moves right past 140 and stays bounded within [140..180] as patrol bounces back
  assert.ok(x1mid > 160, `Expected patrol platform #1 to advance right from 140, got ${x1mid}`);
  assert.ok(x1end >= 138 && x1end <= 182, `Expected patrol platform #1 to oscillate within 140..180, got ${x1end}`);
  // Dynamic ball #2 resting on patrol platform #1 with friction 0.8 gets carried horizontally
  assert.ok(x2mid > x2start + 5, `Expected moving patrol platform to carry ball #2 right (${x2start} -> ${x2mid})`);
  // Static paddle #3 with PHYSSPIN 3, 180 spins continuously (~0.33s * 180 = ~59 deg)
  assert.ok(a3mid >= 50 && a3mid <= 70, `Expected PHYSSPIN 180 deg/s static box to reach ~59 deg after 0.33s, got ${a3mid}`);
});

test('scene_sync & cmd_editor object activities: parse, insert, remove, and edit PHYSMOVE/PHYSDRIVE/PHYSSPIN in unnumbered & numbered code', () => {
  assert.ok(COMMAND_PARAM_SCHEMAS.PHYSMOVE);
  assert.ok(COMMAND_PARAM_SCHEMAS.PHYSDRIVE);
  assert.ok(COMMAND_PARAM_SCHEMAS.PHYSSPIN);

  // Unnumbered code: insert move, patrol, and spin activities after object #1
  let unnum = [
    'PHYSINIT 0, 420',
    'PHYSBALL 1, 100, 80, 10, 1, 10',
    'GRAFIK:',
    'PHYSSTEP 0.033, 4',
    'GOTO GRAFIK',
  ].join('\n');

  const insMove = insertObjectActivityIntoCode(unnum, 1, { id: 1, cmd: 'PHYSMOVE', dirDeg: 45, speed: 150 });
  assert.equal(insMove.lineNum, null);
  assert.match(insMove.text, /^PHYSMOVE 1, 45, 150$/m);
  unnum = insMove.text;

  const insPatrol = insertObjectActivityIntoCode(unnum, 1, { id: 1, cmd: 'PHYSDRIVE', dirDeg: 90, speed: 60, dist: 50 });
  assert.match(insPatrol.text, /^PHYSDRIVE 1, 90, 60, 50$/m);
  unnum = insPatrol.text;

  const insSpin = insertObjectActivityIntoCode(unnum, 1, { id: 1, cmd: 'PHYSSPIN', degPerSec: 120 });
  assert.match(insSpin.text, /^PHYSSPIN 1, 120$/m);
  unnum = insSpin.text;

  const acts = parseObjectActivitiesFromCode(unnum, 1);
  assert.equal(acts.length, 3);
  assert.equal(acts[0].cmd, 'PHYSMOVE');
  assert.equal(acts[0].dirDeg, 45);
  assert.match(acts[0].summary, /Startfart 45°/);
  assert.equal(acts[1].cmd, 'PHYSDRIVE');
  assert.equal(acts[1].dist, 50);
  assert.match(acts[1].summary, /Patrull 90°/);
  assert.equal(acts[2].cmd, 'PHYSSPIN');
  assert.match(acts[2].summary, /Snurra 120°\/s/);

  // Clicking on PHYSMOVE 1 in cmd_editor opens schema & updates cleanly
  const pMove = parseCommandAtColumn('PHYSMOVE 1, 45, 150', 2);
  assert.ok(pMove && pMove.cmd === 'PHYSMOVE');
  const uMove = updateCommandInCode('PHYSMOVE 1, 45, 150', 0, pMove, { id: 1, dir: 180, speed: 220 });
  assert.equal(uMove.lineText, 'PHYSMOVE 1, 180, 220');

  // Remove activity line cleanly
  const removed = removeObjectActivityFromCode(unnum, acts[1].lineIndex);
  assert.equal(parseObjectActivitiesFromCode(removed.text, 1).length, 2);

  // Numbered code: inserts numbered line right between 100 PHYSBOX and 500 loop
  const numCode = '100 PHYSBOX 0, 160, 120, 40, 10, 0\n500 PHYSSTEP 0.033';
  const insNum = insertObjectActivityIntoCode(numCode, 0, { id: 0, cmd: 'PHYSSPIN', degPerSec: -90 });
  assert.equal(insNum.lineNum, 105);
  assert.match(insNum.text, /^105 PHYSSPIN 0, -90$/m);
});

test('WASM 2D physics collision modes (PHYSMODE 0=geometry, 1=pixels, 2=hybrid)', async () => {
  const vm = await WasmBasicHarness.create();

  // Mode 0 (Geometry): ball falls right through drawn green LINE at y=120
  const m0 = vm.runProgram([
    'GCLS 1',
    'LINE 40, 120, 200, 120, 11',
    'PHYSINIT 0, 420',
    'PHYSMODE 0',
    'PHYSBOUNDS 0, 0, 320, 196, 0.4',
    'PHYSBALL 0, 120, 60, 8, 1, 10, 0.3, 0.2',
    'FOR F = 1 TO 45',
    '  PHYSSTEP 0.033, 4',
    'NEXT F',
    'PRINT INT(PHYSY(0))',
    'END',
  ].join('\n'));
  assert.equal(m0.status, STATUS.HALTED);
  const y0 = Number(m0.output.trim());
  assert.ok(y0 > 150, `Expected Mode 0 (Geometry) ball to fall through drawn line at y=120, got y=${y0}`);

  // Mode 1 (Pixels): ball stops above drawn LINE floor, rolls right on diagonal pixel ramp, and tilted box rests above pixel line
  const m1 = vm.runProgram([
    'GCLS 1',
    'LINE 20, 120, 120, 120, 11',
    'LINE 130, 80, 230, 130, 11',
    'LINE 240, 150, 310, 150, 11',
    'PHYSINIT 0, 420',
    'PHYSMODE 1, 1, 0.3',
    'PHYSBOUNDS 0, 0, 320, 196, 0.4',
    'PHYSBALL 0, 70, 60, 8, 1, 10, 0.2, 0.2',
    'PHYSBALL 1, 150, 50, 7, 1, 12, 0.3, 0.05',
    'PHYSBOX 2, 275, 100, 36, 10, 1, 8, 0.2, 0.4, 20',
    'FOR F = 1 TO 50',
    '  PHYSSTEP 0.033, 4',
    'NEXT F',
    'PRINT INT(PHYSY(0)); INT(PHYSX(1)); INT(PHYSY(2))',
    'END',
  ].join('\n'));
  assert.equal(m1.status, STATUS.HALTED);
  const [y1Floor, x1Slope, y2Box] = m1.output.trim().split(/\s+/).map(Number);
  assert.ok(y1Floor < 120 && y1Floor >= 104, `Expected Mode 1 ball #0 to stop above drawn line y=120, got y=${y1Floor}`);
  assert.ok(x1Slope > 158, `Expected Mode 1 ball #1 to deflect/roll right down pixel slope from x=150, got x=${x1Slope}`);
  assert.ok(y2Box < 150 && y2Box >= 130, `Expected Mode 1 box #2 to stop above drawn line y=150, got y=${y2Box}`);

  // Mode 2 (Hybrid): ball stops on drawn LINE floor AND collides with another dynamic PHYSBALL
  const m2 = vm.runProgram([
    'GCLS 1',
    'LINE 10, 150, 310, 150, 11',
    'PHYSINIT 0, 420',
    'PHYSMODE 2',
    'PHYSBOUNDS 0, 0, 320, 196, 0.4',
    'PHYSBALL 0, 120, 138, 10, 1, 10, 0.5, 0.2',
    'PHYSBALL 1, 60, 138, 10, 1, 12, 0.8, 0.1',
    'PHYSMOVE 1, 0, 160',
    'HIT01 = 0',
    'FOR F = 1 TO 45',
    '  PHYSSTEP 0.033, 4',
    '  IF PHYSHIT(0, 1) THEN HIT01 = 1',
    'NEXT F',
    'PRINT INT(PHYSY(0)); HIT01',
    'END',
  ].join('\n'));
  assert.equal(m2.status, STATUS.HALTED);
  const [y2Floor, hit01] = m2.output.trim().split(/\s+/).map(Number);
  assert.ok(y2Floor < 150, `Expected Mode 2 (Hybrid) ball #0 to rest above pixel floor y=150, got y=${y2Floor}`);
  assert.equal(hit01, 1, 'Expected Mode 2 (Hybrid) dynamic balls #0 and #1 to also collide geometrically');
});

test('scene_sync & cmd_editor PHYSMODE helpers parse, insert, and update collision mode in unnumbered & numbered code', () => {
  assert.ok(COMMAND_PARAM_SCHEMAS.PHYSMODE);

  // Unnumbered code: default 0, insert mode 1, update to mode 2
  const base = ['PHYSINIT 0, 420', 'PHYSBOUNDS 0, 14, 320, 196, 0.72', 'GRAFIK:', 'PHYSSTEP 0.033, 4', 'GOTO GRAFIK'].join('\n');
  assert.equal(getPhysicsModeFromCode(base), 0);

  const res1 = setPhysicsModeInCode(base, 1);
  assert.equal(res1.mode, 1);
  assert.match(res1.text, /^PHYSMODE 1$/m);
  assert.equal(getPhysicsModeFromCode(res1.text), 1);

  const res2 = setPhysicsModeInCode(res1.text, 2);
  assert.equal(res2.mode, 2);
  assert.match(res2.text, /^PHYSMODE 2$/m);
  assert.equal(getPhysicsModeFromCode(res2.text), 2);

  // Numbered code: preserves line number and extra parameters on update
  const num = '10 PHYSINIT 0, 420\n20 PHYSMODE 1, 1, 0.5\n30 PHYSSTEP 0.033';
  const resNum = setPhysicsModeInCode(num, 2);
  assert.match(resNum.text, /^20 PHYSMODE 2, 1, 0\.5$/m);

  // cmd_editor modal support for PHYSMODE
  const pMode = parseCommandAtColumn('PHYSMODE 1, 0, 0.8', 2);
  assert.ok(pMode && pMode.cmd === 'PHYSMODE');
  const uMode = updateCommandInCode('PHYSMODE 1, 0, 0.8', 0, pMode, { ...pMode.values, mode: 2 });
  assert.equal(uMode.lineText, 'PHYSMODE 2, 0, 0.8');
});

test('cmd_editor parses zero-parameter instructions, classic BASIC keywords, comments, and named labels', () => {
  // Zero-parameter commands
  for (const cmd of ['PDRAW', 'PCLEAR', 'CLS', 'END', 'RETURN', 'STOP', 'RANDOMIZE']) {
    const p = parseCommandAtColumn(cmd, 1);
    assert.ok(p, `Expected ${cmd} to be clickable`);
    assert.equal(p.cmd, cmd);
    assert.equal(p.schema.params.length, 0);
    assert.ok(p.schema.desc.length > 5);
  }

  // Can toggle single-line zero-param command OFF
  const pDraw = parseCommandAtColumn('10 PDRAW', 4);
  const uDrawOff = updateCommandInCode('10 PDRAW', 0, pDraw, {}, { enabled: false });
  assert.equal(uDrawOff.lineText, '10 REM [OFF] PDRAW');

  // Classic info-only statements
  const pGoto = parseCommandAtColumn('GOTO GRAFIK', 1);
  assert.ok(pGoto && pGoto.cmd === 'GOTO' && pGoto.schema.infoOnly === true);

  const pPrint = parseCommandAtColumn('10 PRINT "PHYSBALL 7"', 5);
  assert.ok(pPrint && pPrint.cmd === 'PRINT' && pPrint.schema.infoOnly === true);
  // Clicking inside the string argument must NOT match PRINT or PHYSBALL
  assert.equal(parseCommandAtColumn('10 PRINT "PHYSBALL 7"', 14), null);

  // REM keyword clickable on REM itself, ignored inside comment text
  const pRem = parseCommandAtColumn('REM Kommentar om PHYSBALL', 1);
  assert.ok(pRem && pRem.cmd === 'REM' && pRem.schema.infoOnly === true);
  assert.equal(parseCommandAtColumn('REM Kommentar om PHYSBALL', 19), null);

  // Standalone named labels (including underscores)
  const pLabel = parseCommandAtColumn('DATA_PT:', 2);
  assert.ok(pLabel && pLabel.isLabel === true && pLabel.cmd === 'DATA_PT:' && pLabel.schema.infoOnly === true);

  // Label followed by command on same line disambiguates by column
  const mixed = 'GRAFIK: CIRCLE 160, 100, 12, 10';
  const hitLabel = parseCommandAtColumn(mixed, 2);
  const hitCircle = parseCommandAtColumn(mixed, 9);
  assert.ok(hitLabel && hitLabel.isLabel === true && hitLabel.cmd === 'GRAFIK:');
  assert.ok(hitCircle && !hitCircle.isLabel && hitCircle.cmd === 'CIRCLE');

  // Active-line fallback pattern used when syncing properties side card to cursor row
  const resolveCursorLine = (line, col) => parseCommandAtColumn(line, col) || parseCommandAtColumn(line, null);
  assert.equal(resolveCursorLine('PSTEP 1', 7)?.cmd, 'PSTEP');
  assert.equal(resolveCursorLine(mixed, 2)?.cmd, 'GRAFIK:');
  assert.equal(resolveCursorLine(mixed, 9)?.cmd, 'CIRCLE');
  assert.equal(resolveCursorLine('', 0), null);
  assert.equal(resolveCursorLine('X = X + 1', 4), null);
});

test('WASM live physics transform exports (getPhysBodyActive/X/Y/AngleDeg) reflect simulated body state', async () => {
  const vm = await WasmBasicHarness.create();
  const res = vm.runProgram([
    'PHYSINIT 0, 420',
    'PHYSBOUNDS 0, 0, 320, 196, 0.5',
    'PHYSBALL 0, 80, 40, 8, 1, 10',
    'PHYSMOVE 0, 0, 120',
    'PHYSBOX 1, 220, 60, 40, 10, 0, 4, 0.5, 0.3, 15',
    'PHYSSPIN 1, 180',
    'FOR F = 1 TO 15',
    '  PHYSSTEP 0.033, 4',
    'NEXT F',
    'END',
  ].join('\n'));
  assert.equal(res.status, STATUS.HALTED);

  assert.equal(vm.exports.getPhysBodyActive(0), 1);
  assert.equal(vm.exports.getPhysBodyActive(1), 1);
  assert.equal(vm.exports.getPhysBodyActive(63), 0);

  const liveX0 = vm.exports.getPhysBodyX(0);
  const liveY0 = vm.exports.getPhysBodyY(0);
  const liveAng1 = vm.exports.getPhysBodyAngleDeg(1);
  assert.ok(liveX0 > 110, `Expected ball #0 live X to advance far from spawn 80, got ${liveX0}`);
  assert.ok(liveY0 > 75, `Expected ball #0 live Y to fall below spawn 40, got ${liveY0}`);
  assert.ok(liveAng1 > 90, `Expected spinning box #1 live angle to exceed start 15 deg, got ${liveAng1}`);
});

test('WASM 2D physics anti-tunneling & anti-crush: fast thin box stops at thin wall and moving static wall rebounds off pinned plank', async () => {
  const vm = await WasmBasicHarness.create();

  // Part A: Fast thin dynamic box (w=10) launched at 320 px/s toward a thin static wall (w=10 at x=160)
  const fastRes = vm.runProgram([
    'PHYSINIT 0, 0',
    'PHYSBOUNDS 0, 0, 320, 200, 0.5',
    'PHYSBOX 0, 160, 100, 10, 80, 0, 4, 0.5, 0.2',
    'PHYSBOX 1, 80, 100, 10, 20, 1, 10, 0.6, 0.2',
    'PHYSMOVE 1, 0, 320',
    'FOR F = 1 TO 30',
    '  PHYSSTEP 0.033, 4',
    'NEXT F',
    'PRINT INT(PHYSX(1)); PHYSHIT(0, 1)',
    'END',
  ].join('\n'));
  assert.equal(fastRes.status, STATUS.HALTED);
  const [fastX, fastHit] = fastRes.output.trim().split(/\s+/).map(Number);
  assert.ok(fastX < 160, `Expected fast thin box to stop/bounce left of thin wall (x=160), got x=${fastX}`);
  assert.ok(fastHit === -1 || fastX < 155);

  // Part B: Moving static wall (mass=0) pressing a dynamic thin plank against the left screen bound
  const crushRes = vm.runProgram([
    'PHYSINIT 0, 0',
    'PHYSBOUNDS 0, 14, 320, 196, 0.5',
    'PHYSBOX 2, 24, 150, 10, 80, 0.5, 6, 0.45, 0.3',
    'PHYSBOX 3, 150, 150, 120, 10, 0, 4, 0.4, 0.4',
    'PHYSMOVE 3, 180, 120',
    'FOR F = 1 TO 40',
    '  PHYSSTEP 0.033, 4',
    'NEXT F',
    'PRINT INT(PHYSX(2)); INT(PHYSX(3)); INT(PHYSVX(3))',
    'END',
  ].join('\n'));
  assert.equal(crushRes.status, STATUS.HALTED);
  const [plankX, wallX, wallVx] = crushRes.output.trim().split(/\s+/).map(Number);
  assert.ok(plankX < wallX, `Expected pinned plank #2 (${plankX}) not to slice through moving wall #3 (${wallX})`);
  assert.ok(wallVx > 0, `Expected moving static wall #3 to reverse direction when crushing plank against left wall, got vx=${wallVx}`);
});

test('WASM configurable graphics resolution (GRES/GFXRES, GFXW/GFXH, high-res pixel collision, clamping, reset)', async () => {
  const vm = await WasmBasicHarness.create();

  // 1) High resolution 640x400 + pixel readback beyond 320x200 + PHYSMODE 1 pixel collision at (500, 300)
  const hiRes = vm.runProgram([
    'GRES 640, 400',
    'GCLS 1',
    'PSET 630, 390, 10',
    'FRECT 480, 300, 40, 12, 11',
    'PHYSINIT 0, 420',
    'PHYSMODE 1, 1, 0.5',
    'PHYSBALL 0, 500, 290, 8, 1, 10',
    'FOR F = 1 TO 15',
    '  PHYSSTEP 0.033, 4',
    'NEXT F',
    'PRINT GFXW; GFXH; POINT(630, 390); POINT(645, 390); PHYSHIT(0)',
    'END',
  ].join('\n'));
  assert.equal(hiRes.status, STATUS.HALTED);
  assert.equal(vm.exports.getGfxWidth(), 640);
  assert.equal(vm.exports.getGfxHeight(), 400);
  assert.deepEqual(vm.getGfxPixelRgba(630, 390), [0xff, 0xec, 0x27, 255]);
  const [gw, gh, pValid, pOob, hitPix] = hiRes.output.trim().split(/\s+/).map(Number);
  assert.equal(gw, 640);
  assert.equal(gh, 400);
  assert.equal(pValid, 10);
  assert.equal(pOob, -1);
  assert.equal(hitPix, 98, 'Expected ball at x=500 to collide with drawn pixel platform at y=300 (PHYS_HIT_PIXELS=98)');

  // 2) Low resolution 160x100 + extreme clamping (10, 9999 -> 64x400)
  const lowRes = vm.runProgram('GFXRES 160, 100\nPRINT GFXW; GFXH\nEND');
  assert.equal(lowRes.status, STATUS.HALTED);
  assert.equal(vm.exports.getGfxWidth(), 160);
  assert.equal(vm.exports.getGfxHeight(), 100);
  assert.deepEqual(lowRes.output.trim().split(/\s+/).map(Number), [160, 100]);

  const clampRes = vm.runProgram('GRES 10, 9999\nPRINT GFXW; GFXH\nEND');
  assert.equal(clampRes.status, STATUS.HALTED);
  assert.equal(vm.exports.getGfxWidth(), 64);
  assert.equal(vm.exports.getGfxHeight(), 400);
  assert.deepEqual(clampRes.output.trim().split(/\s+/).map(Number), [64, 400]);

  // 3) Program without GRES resets back to default 320x200
  const defRes = vm.runProgram('GCLS 0\nPRINT GFXW; GFXH\nEND');
  assert.equal(defRes.status, STATUS.HALTED);
  assert.equal(vm.exports.getGfxWidth(), 320);
  assert.equal(vm.exports.getGfxHeight(), 200);
  assert.deepEqual(defRes.output.trim().split(/\s+/).map(Number), [320, 200]);
});

test('scene_sync getGfxResolutionFromCode/setGfxResolutionInCode and cmd_editor GRES support', () => {
  assert.deepEqual(getGfxResolutionFromCode('GCLS 1\nEND'), { w: 320, h: 200 });
  assert.deepEqual(getGfxResolutionFromCode('10 GRES 640, 400\n20 END'), { w: 640, h: 400 });
  assert.deepEqual(getGfxResolutionFromCode('GFXRES 480, 270'), { w: 480, h: 270 });

  // Starter physics scene auto-adapts PHYSBOUNDS & HUD width on resolution changes
  const up = setGfxResolutionInCode(DEFAULT_PHYSICS_SCENE_STARTER, 640, 400);
  assert.equal(up.w, 640);
  assert.equal(up.h, 400);
  assert.ok(up.text.includes('GRES 640, 400'));
  assert.ok(up.text.includes('PHYSBOUNDS 0, 14, 640, 396, 0.72'));
  assert.ok(up.text.includes('FRECT 0, 0, 640, 13, 0'));
  assert.ok(up.text.includes('LINE 0, 13, 639, 13, 12'));

  // Updating existing GRES keeps bounds synchronized
  const second = setGfxResolutionInCode(up.text, 480, 270);
  assert.deepEqual(getGfxResolutionFromCode(second.text), { w: 480, h: 270 });
  assert.ok(second.text.includes('PHYSBOUNDS 0, 14, 480, 266, 0.72'));
  assert.ok(second.text.includes('FRECT 0, 0, 480, 13, 0'));

  // Line-numbered BASIC gets a clean inserted line number
  const numbered = setGfxResolutionInCode('10 REM DEMO\n20 GCLS 1\n30 END', 256, 192);
  assert.equal(numbered.text, '10 REM DEMO\n15 GRES 256, 192\n20 GCLS 1\n30 END');

  // cmd_editor supports GRES parameters
  const pGres = parseCommandAtColumn('GRES 480, 270', 1);
  assert.ok(pGres && pGres.cmd === 'GRES');
  assert.equal(pGres.values.w, 480);
  assert.equal(pGres.values.h, 270);
  const uGres = updateCommandInCode('GRES 480, 270', 0, pGres, { w: 640, h: 400 });
  assert.equal(uGres.lineText, 'GRES 640, 400');
});

test('workspace_fs virtual files/folders CRUD + TerminalCodeEditor plainText mode', () => {
  const s0 = createDefaultWorkspaceFS();
  assert.ok(s0.activeFileId && s0.nodes[s0.activeFileId]);
  assert.equal(isBasicFileName('studsboll.bas'), true);
  assert.equal(isBasicFileName('välkommen.txt'), false);

  // Serialization roundtrip
  const rt = deserializeWorkspaceFS(serializeWorkspaceFS(s0));
  assert.equal(rt.nodes.root.name, 'Mina filer');
  assert.equal(getNodePath(rt, 'file_welcome'), 'Anteckningar/välkommen.txt');

  // Create folder & file, sort folders before files
  const fRes = createFolder(rt, 'root', 'Dagbok');
  assert.ok(!fRes.error && fRes.node);
  const fileRes = createFile(fRes.state, fRes.node.id, '2026.txt', 'Hej världen\nRad två');
  assert.ok(!fileRes.error && fileRes.node);
  assert.equal(getNodePath(fileRes.state, fileRes.node.id), 'Dagbok/2026.txt');

  const rootKids = getChildren(fileRes.state, 'root');
  assert.equal(rootKids.every((k) => k.type === 'folder'), true);

  // Update content + stats
  const uRes = updateFileContent(fileRes.state, fileRes.node.id, 'Ett två tre\nfyra');
  assert.deepEqual(getWordAndLineStats(uRes.node.content), { lines: 2, words: 4, chars: 16 });

  // Rename + duplicate guard
  const rnOk = renameNode(uRes.state, fileRes.node.id, 'journal.md');
  assert.ok(!rnOk.error);
  assert.equal(getNodePath(rnOk.state, fileRes.node.id), 'Dagbok/journal.md');
  const dupFile = createFile(rnOk.state, fRes.node.id, 'JOURNAL.md', '');
  assert.ok(dupFile.error);

  // Move folder cycle prevention + valid file move
  const nestedDir = createFolder(rnOk.state, fRes.node.id, 'Arkiv');
  const cycleMove = moveNode(nestedDir.state, fRes.node.id, nestedDir.node.id);
  assert.ok(cycleMove.error);
  const mvOk = moveNode(nestedDir.state, fileRes.node.id, nestedDir.node.id);
  assert.ok(!mvOk.error);
  assert.equal(getNodePath(mvOk.state, fileRes.node.id), 'Dagbok/Arkiv/journal.md');

  // Recursive delete folder removes child file too
  const delRes = deleteNode(mvOk.state, fRes.node.id);
  assert.ok(delRes.deletedIds.includes(fileRes.node.id));
  assert.ok(delRes.deletedIds.includes(nestedDir.node.id));
  assert.equal(delRes.state.nodes[fileRes.node.id], undefined);

  // Plain-text editor mode must not auto-add "10 " or auto-number on Enter
  const te = new TerminalCodeEditor('');
  te.loadText('', { plainText: true });
  assert.deepEqual(te.lines, ['']);
  assert.equal(te.col, 0);
  te.insertText('10 anteckning');
  te.insertNewLine();
  assert.deepEqual(te.lines, ['10 anteckning', '']);
  assert.equal(te.row, 1);
  assert.equal(te.col, 0);
});
