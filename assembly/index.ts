import { BasicVM } from "./runtime";

const BUF_CAP: i32 = 262144;
const inBuf = new StaticArray<u8>(BUF_CAP);
const outBufBytes = new StaticArray<u8>(BUF_CAP);
let outByteLen: i32 = 0;

const vm = new BasicVM();

function decodeInBuf(byteLen: i32): string {
  if (byteLen <= 0) return "";
  const clamped = byteLen > BUF_CAP ? BUF_CAP : byteLen;
  return String.UTF8.decodeUnsafe(changetype<usize>(inBuf), clamped);
}

function flushVmOut(): void {
  if (vm.outBuf.length == 0) return;
  const encoded = String.UTF8.encode(vm.outBuf);
  const srcPtr = changetype<usize>(encoded);
  const n = encoded.byteLength;
  const avail = BUF_CAP - outByteLen;
  const toCopy = n < avail ? n : avail;
  if (toCopy > 0) {
    memory.copy(changetype<usize>(outBufBytes) + <usize>outByteLen, srcPtr, <usize>toCopy);
    outByteLen += toCopy;
  }
  vm.outBuf = "";
}

export function getInBufPtr(): usize {
  return changetype<usize>(inBuf);
}

export function getInBufCap(): i32 {
  return BUF_CAP;
}

export function getOutBufPtr(): usize {
  return changetype<usize>(outBufBytes);
}

export function getOutBufLen(): i32 {
  return outByteLen;
}

export function clearOutBuf(): void {
  outByteLen = 0;
}

export function init(): void {
  outByteLen = 0;
  vm.init();
}

export function setSeed(seed: u32): void {
  vm.rng.seed(seed);
}

export function setTerminalSize(cols: i32, rows: i32): void {
  vm.setTerminalSize(cols, rows);
}

export function getTerminalCols(): i32 {
  return vm.termCols;
}

export function getTerminalRows(): i32 {
  return vm.termRows;
}

export function loadProgram(byteLen: i32): i32 {
  const src = decodeInBuf(byteLen);
  const count = vm.loadProgram(src);
  flushVmOut();
  return count;
}

export function hotReloadProgram(byteLen: i32): i32 {
  const src = decodeInBuf(byteLen);
  const code = vm.hotReloadProgram(src);
  flushVmOut();
  return code;
}

export function getHotReloadChangedLines(): i32 {
  return vm.lastHotReloadChangedLines;
}

export function evalLine(byteLen: i32): i32 {
  const line = decodeInBuf(byteLen);
  const st = vm.evalLine(line);
  flushVmOut();
  return st;
}

export function startRun(startLine: i32): i32 {
  const st = vm.startRun(startLine);
  flushVmOut();
  return st;
}

export function contRun(): i32 {
  const st = vm.contRun();
  flushVmOut();
  return st;
}

export function step(maxOps: i32): i32 {
  const st = vm.step(maxOps);
  flushVmOut();
  return st;
}

export function provideInput(byteLen: i32): i32 {
  const text = decodeInBuf(byteLen);
  const st = vm.provideInput(text);
  flushVmOut();
  return st;
}

export function breakExecution(): void {
  vm.breakExecution();
  flushVmOut();
}

export function pushKey(code: i32): void {
  vm.pushKey(code);
}

export function getStatus(): i32 {
  return vm.status;
}

export function getSleepMs(): i32 {
  return vm.sleepMs;
}

export function getCurrentLine(): i32 {
  if (vm.pcLineIdx >= 0 && vm.pcLineIdx < vm.program.length) {
    return vm.program[vm.pcLineIdx].lineNum;
  }
  return 0;
}

export function getLineCount(): i32 {
  return vm.program.length;
}

export function getScreenClearedFlag(): i32 {
  const f = vm.screenClearedFlag;
  vm.screenClearedFlag = 0;
  return f;
}

export function getGfxWidth(): i32 {
  return vm.gfx.width;
}

export function getGfxHeight(): i32 {
  return vm.gfx.height;
}

export function setGfxResolution(w: i32, h: i32): void {
  vm.gfx.setResolution(w, h);
  vm.phys.syncDefaultBounds(<f64>vm.gfx.width, <f64>vm.gfx.height);
}

export function getGfxBufPtr(): usize {
  return vm.gfx.getPtr();
}

export function isGfxDirty(): i32 {
  if (!vm.gfx.dirty) return 0;
  vm.gfx.dirty = false;
  return 1;
}

export function isGfxActive(): i32 {
  return vm.gfx.active ? 1 : 0;
}

export function clearGfx(color: i32): void {
  vm.gfx.clear(color);
}

export function getPhysActiveCount(): i32 {
  return vm.phys.getActiveCount();
}

export function getPhysBodyActive(id: i32): i32 {
  return vm.phys.isBodyEnabled(id);
}

export function getPhysBodyX(id: i32): f64 {
  return vm.phys.getX(id);
}

export function getPhysBodyY(id: i32): f64 {
  return vm.phys.getY(id);
}

export function getPhysBodyAngleDeg(id: i32): f64 {
  return vm.phys.getAngleDeg(id);
}

export function exportProgramSource(): i32 {
  outByteLen = 0;
  const src = vm.exportProgramSource();
  if (src.length == 0) return 0;
  const encoded = String.UTF8.encode(src);
  const toCopy = encoded.byteLength < BUF_CAP ? encoded.byteLength : BUF_CAP;
  if (toCopy > 0) {
    memory.copy(changetype<usize>(outBufBytes), changetype<usize>(encoded), <usize>toCopy);
    outByteLen = toCopy;
  }
  return outByteLen;
}

export function getChainTargetLen(): i32 {
  if (vm.chainTarget.length == 0) return 0;
  const encoded = String.UTF8.encode(vm.chainTarget);
  vm.chainTarget = "";
  outByteLen = 0;
  const toCopy = encoded.byteLength < BUF_CAP ? encoded.byteLength : BUF_CAP;
  if (toCopy > 0) {
    memory.copy(changetype<usize>(outBufBytes), changetype<usize>(encoded), <usize>toCopy);
    outByteLen = toCopy;
  }
  return outByteLen;
}
