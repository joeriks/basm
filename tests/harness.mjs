import fs from 'node:fs';
import assert from 'node:assert/strict';

export const STATUS = {
  IDLE: 0,
  RUNNING: 1,
  NEED_INPUT: 2,
  SLEEPING: 3,
  STOPPED: 4,
  HALTED: 5,
  ERROR: 6,
};

export const HOTRELOAD = {
  EMPTY: 0,
  UPDATED_IDLE: 1,
  PRESERVED: 2,
  RESTARTED: 3,
};

export class WasmBasicHarness {
  constructor(instance) {
    this.exports = instance.exports;
    this.memory = instance.exports.memory;
    this.encoder = new TextEncoder();
    this.decoder = new TextDecoder('utf-8');
    this.bells = 0;
  }

  static async create(wasmPath = 'public/basic.wasm') {
    const bytes = fs.readFileSync(wasmPath);
    assert.equal(WebAssembly.validate(bytes), true, 'basic.wasm must be valid WebAssembly');
    let harness = null;
    const { instance } = await WebAssembly.instantiate(bytes, {
      env: {
        abort(msg, file, line, col) {
          throw new Error(`WASM abort(${msg}, ${file}:${line}:${col})`);
        },
        hostRandom: () => Math.random(),
        hostTimeMs: () => Date.now(),
        hostBell: () => {
          if (harness) harness.bells++;
        },
      },
    });
    harness = new WasmBasicHarness(instance);
    harness.init();
    return harness;
  }

  init() {
    this.exports.init();
    this.bells = 0;
  }

  setSeed(seed) {
    this.exports.setSeed(seed >>> 0);
  }

  writeIn(str) {
    const bytes = this.encoder.encode(str);
    const cap = this.exports.getInBufCap();
    const len = Math.min(bytes.length, cap);
    const ptr = this.exports.getInBufPtr();
    new Uint8Array(this.memory.buffer, ptr, len).set(bytes.subarray(0, len));
    return len;
  }

  drainOut() {
    const len = this.exports.getOutBufLen();
    if (len <= 0) return '';
    const ptr = this.exports.getOutBufPtr();
    const copy = new Uint8Array(this.memory.buffer, ptr, len).slice();
    this.exports.clearOutBuf();
    return this.decoder.decode(copy);
  }

  loadProgram(src) {
    const len = this.writeIn(src);
    return this.exports.loadProgram(len);
  }

  hotReloadProgram(src) {
    const len = this.writeIn(src);
    const code = this.exports.hotReloadProgram(len);
    return {
      code,
      changedLines: this.exports.getHotReloadChangedLines(),
      lineCount: this.exports.getLineCount(),
      status: this.exports.getStatus(),
      currentLine: this.exports.getCurrentLine(),
      out: this.drainOut(),
    };
  }

  evalLine(line) {
    const len = this.writeIn(line);
    const status = this.exports.evalLine(len);
    const out = this.drainOut();
    return { status, out };
  }

  getGfxPixelRgba(x, y) {
    const w = this.exports.getGfxWidth();
    const h = this.exports.getGfxHeight();
    if (x < 0 || x >= w || y < 0 || y >= h) return null;
    const ptr = this.exports.getGfxBufPtr();
    const view = new Uint8Array(this.memory.buffer, ptr, w * h * 4);
    const off = (y * w + x) * 4;
    return [view[off], view[off + 1], view[off + 2], view[off + 3]];
  }

  exportProgram() {
    const len = this.exports.exportProgramSource();
    if (len <= 0) return '';
    const ptr = this.exports.getOutBufPtr();
    const copy = new Uint8Array(this.memory.buffer, ptr, len).slice();
    this.exports.clearOutBuf();
    return this.decoder.decode(copy);
  }

  getChainTarget() {
    const len = this.exports.getChainTargetLen();
    if (len <= 0) return '';
    const ptr = this.exports.getOutBufPtr();
    const copy = new Uint8Array(this.memory.buffer, ptr, len).slice();
    this.exports.clearOutBuf();
    return this.decoder.decode(copy);
  }

  runProgram(src, inputs = [], opts = {}) {
    const { seed = 12345, maxTotalOps = 500000, startLine = -1 } = opts;
    this.setSeed(seed);
    this.loadProgram(src);
    let status = this.exports.startRun(startLine);
    let output = this.drainOut();
    let ops = 0;
    let inIdx = 0;
    let turns = 0;

    while (ops < maxTotalOps) {
      if (status === STATUS.RUNNING) {
        const chunk = Math.min(5000, maxTotalOps - ops);
        status = this.exports.step(chunk);
        ops += chunk;
        output += this.drainOut();
      } else if (status === STATUS.SLEEPING) {
        status = this.exports.contRun();
        if (status === STATUS.SLEEPING) {
          // Force resume running after sleep
          break;
        }
      } else if (status === STATUS.NEED_INPUT) {
        if (inIdx >= inputs.length) break;
        const reply = inputs[inIdx++];
        turns++;
        const len = this.writeIn(reply);
        status = this.exports.provideInput(len);
        output += this.drainOut();
      } else {
        break;
      }
    }

    return {
      status,
      output,
      ops,
      turns,
      currentLine: this.exports.getCurrentLine(),
      chainTarget: this.getChainTarget(),
      bells: this.bells,
      screenCleared: this.exports.getScreenClearedFlag(),
    };
  }
}
