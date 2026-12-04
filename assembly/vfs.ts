import {
  FileChannel,
  VirtualBinding,
  NumArray,
  StrArray,
} from "./types";

export class VirtualFileData {
  textLines: Array<string>;
  // Positional virtual array slots for DIM #ch, ... (numeric or string arrays)
  numSlots: Map<i32, Array<f64>>;
  strSlots: Map<i32, Array<string>>;
  // Record slots for EduSystem RECORD / GET / PUT (recordIndex -> value)
  recNums: Map<i32, f64>;

  constructor() {
    this.textLines = new Array<string>();
    this.numSlots = new Map<i32, Array<f64>>();
    this.strSlots = new Map<i32, Array<string>>();
    this.recNums = new Map<i32, f64>();
  }
}

export class VfsManager {
  channels: Map<i32, FileChannel>;
  files: Map<string, VirtualFileData>;
  recordLineToVar: Map<i32, string>;
  kbBuffer: Array<string>;

  constructor() {
    this.channels = new Map<i32, FileChannel>();
    this.files = new Map<string, VirtualFileData>();
    this.recordLineToVar = new Map<i32, string>();
    this.kbBuffer = new Array<string>();
  }

  resetChannels(): void {
    this.channels = new Map<i32, FileChannel>();
    this.recordLineToVar = new Map<i32, string>();
  }

  resetAll(): void {
    this.resetChannels();
    this.files = new Map<string, VirtualFileData>();
    this.kbBuffer = new Array<string>();
  }

  getOrCreateFile(filename: string): VirtualFileData {
    const key = filename.toUpperCase();
    if (this.files.has(key)) {
      return this.files.get(key);
    }
    const vf = new VirtualFileData();
    this.files.set(key, vf);
    return vf;
  }

  openChannel(ch: i32, filename: string, isOutput: bool): FileChannel {
    const key = filename.toUpperCase();
    const fc = new FileChannel(ch, filename, isOutput);
    if (!fc.isKeyboard) {
      const vf = this.getOrCreateFile(key);
      if (isOutput) {
        vf.textLines = new Array<string>();
      }
      fc.lines = vf.textLines;
      fc.readCursor = 0;
    }
    this.channels.set(ch, fc);
    return fc;
  }

  closeChannel(
    ch: i32,
    numArrays: Map<string, NumArray>,
    strArrays: Map<string, StrArray>
  ): void {
    if (!this.channels.has(ch)) return;
    const fc = this.channels.get(ch);
    this.flushVirtualBindings(fc, numArrays, strArrays);
    if (!fc.isKeyboard) {
      const vf = this.getOrCreateFile(fc.filename);
      vf.textLines = fc.lines;
    }
    this.channels.delete(ch);
  }

  closeAll(
    numArrays: Map<string, NumArray>,
    strArrays: Map<string, StrArray>
  ): void {
    const keys = this.channels.keys();
    for (let i = 0; i < keys.length; i++) {
      this.closeChannel(keys[i], numArrays, strArrays);
    }
  }

  flushVirtualBindings(
    fc: FileChannel,
    numArrays: Map<string, NumArray>,
    strArrays: Map<string, StrArray>
  ): void {
    if (fc.isKeyboard || fc.virtualBindings.length == 0) return;
    const vf = this.getOrCreateFile(fc.filename);
    for (let i = 0; i < fc.virtualBindings.length; i++) {
      const b = fc.virtualBindings[i];
      if (b.isStr) {
        if (strArrays.has(b.varName)) {
          const arr = strArrays.get(b.varName);
          const copy = new Array<string>(arr.data.length);
          for (let j = 0; j < arr.data.length; j++) copy[j] = arr.data[j];
          vf.strSlots.set(i, copy);
        }
      } else {
        if (numArrays.has(b.varName)) {
          const arr = numArrays.get(b.varName);
          const copy = new Array<f64>(arr.data.length);
          for (let j = 0; j < arr.data.length; j++) copy[j] = arr.data[j];
          vf.numSlots.set(i, copy);
        }
      }
    }
  }

  bindVirtualArray(
    ch: i32,
    slotIdx: i32,
    b: VirtualBinding,
    numArrays: Map<string, NumArray>,
    strArrays: Map<string, StrArray>
  ): void {
    if (!this.channels.has(ch)) return;
    const fc = this.channels.get(ch);
    fc.virtualBindings.push(b);
    const vf = this.getOrCreateFile(fc.filename);

    const dims = new Array<i32>(1);
    dims[0] = b.upperBound;

    if (b.isStr) {
      let arr: StrArray;
      if (strArrays.has(b.varName)) {
        arr = strArrays.get(b.varName);
        arr.redim(dims, 0);
        arr.maxLen = b.strWidth;
      } else {
        arr = new StrArray(dims, 0, b.strWidth);
        strArrays.set(b.varName, arr);
      }
      if (vf.strSlots.has(slotIdx)) {
        const stored = vf.strSlots.get(slotIdx);
        const count = min<i32>(stored.length, arr.data.length);
        for (let i = 0; i < count; i++) arr.data[i] = stored[i];
      }
    } else {
      let arr: NumArray;
      if (numArrays.has(b.varName)) {
        arr = numArrays.get(b.varName);
        arr.redim(dims, 0);
      } else {
        arr = new NumArray(dims, 0);
        numArrays.set(b.varName, arr);
      }
      if (vf.numSlots.has(slotIdx)) {
        const stored = vf.numSlots.get(slotIdx);
        const count = min<i32>(stored.length, arr.data.length);
        for (let i = 0; i < count; i++) arr.data[i] = stored[i];
      }
    }
  }

  unsaveChannel(ch: i32): void {
    if (!this.channels.has(ch)) return;
    const fc = this.channels.get(ch);
    const key = fc.filename.toUpperCase();
    this.files.delete(key);
    fc.lines = new Array<string>();
    fc.readCursor = 0;
  }

  getRecord(ch: i32, recNum: i32): f64 {
    if (!this.channels.has(ch)) return 0.0;
    const fc = this.channels.get(ch);
    const vf = this.getOrCreateFile(fc.filename);
    if (vf.recNums.has(recNum)) return vf.recNums.get(recNum);
    return 0.0;
  }

  putRecord(ch: i32, recNum: i32, val: f64): void {
    if (!this.channels.has(ch)) return;
    const fc = this.channels.get(ch);
    const vf = this.getOrCreateFile(fc.filename);
    vf.recNums.set(recNum, val);
  }
}
