// Core types, constants, and data structures for the WebAssembly BASIC VM.

export const STATUS_IDLE: i32 = 0;
export const STATUS_RUNNING: i32 = 1;
export const STATUS_NEED_INPUT: i32 = 2;
export const STATUS_SLEEPING: i32 = 3;
export const STATUS_STOPPED: i32 = 4;
export const STATUS_HALTED: i32 = 5;
export const STATUS_ERROR: i32 = 6;

export const TK_EOF: i32 = 0;
export const TK_SEP: i32 = 1;
export const TK_COMMA: i32 = 2;
export const TK_SEMI: i32 = 3;
export const TK_NUMBER: i32 = 4;
export const TK_STRING: i32 = 5;
export const TK_CHAR_LIT: i32 = 6;
export const TK_IDENT: i32 = 7;
export const TK_OP: i32 = 8;
export const TK_LPAREN: i32 = 9;
export const TK_RPAREN: i32 = 10;
export const TK_LBRACK: i32 = 11;
export const TK_RBRACK: i32 = 12;
export const TK_HASH: i32 = 13;
export const TK_KW: i32 = 14;

// Keyword IDs
export const KW_NONE: i32 = 0;
export const KW_PRINT: i32 = 1;
export const KW_LET: i32 = 2;
export const KW_IF: i32 = 3;
export const KW_THEN: i32 = 4;
export const KW_ELSE: i32 = 5;
export const KW_GOTO: i32 = 6;
export const KW_GOSUB: i32 = 7;
export const KW_RETURN: i32 = 8;
export const KW_FOR: i32 = 9;
export const KW_TO: i32 = 10;
export const KW_STEP: i32 = 11;
export const KW_NEXT: i32 = 12;
export const KW_WHILE: i32 = 13;
export const KW_UNTIL: i32 = 14;
export const KW_UNLESS: i32 = 15;
export const KW_INPUT: i32 = 16;
export const KW_LINPUT: i32 = 17;
export const KW_INPUT_LINE: i32 = 18;
export const KW_DIM: i32 = 19;
export const KW_READ: i32 = 20;
export const KW_DATA: i32 = 21;
export const KW_RESTORE: i32 = 22;
export const KW_ON: i32 = 23;
export const KW_OF: i32 = 24;
export const KW_END: i32 = 25;
export const KW_STOP: i32 = 26;
export const KW_REM: i32 = 27;
export const KW_DEF: i32 = 28;
export const KW_FNEND: i32 = 29;
export const KW_MAT: i32 = 30;
export const KW_CHANGE: i32 = 31;
export const KW_USING: i32 = 32;
export const KW_IMAGE: i32 = 33;
export const KW_OPEN: i32 = 34;
export const KW_CLOSE: i32 = 35;
export const KW_AS: i32 = 36;
export const KW_FILE: i32 = 37;
export const KW_FILES: i32 = 38;
export const KW_OUTPUT: i32 = 39;
export const KW_ERROR: i32 = 40;
export const KW_RESUME: i32 = 41;
export const KW_RANDOMIZE: i32 = 42;
export const KW_SLEEP: i32 = 43;
export const KW_WAIT: i32 = 44;
export const KW_OPTION: i32 = 45;
export const KW_BASE: i32 = 46;
export const KW_CLS: i32 = 47;
export const KW_CLEAR: i32 = 48;
export const KW_EXTEND: i32 = 49;
export const KW_CHAIN: i32 = 50;
export const KW_RECORD: i32 = 51;
export const KW_GET: i32 = 52;
export const KW_PUT: i32 = 53;
export const KW_UNSAVE: i32 = 54;
export const KW_AND: i32 = 55;
export const KW_OR: i32 = 56;
export const KW_NOT: i32 = 57;
export const KW_XOR: i32 = 58;
export const KW_IMP: i32 = 59;
export const KW_EQV: i32 = 60;
export const KW_MOD: i32 = 61;
export const KW_MIN: i32 = 62;
export const KW_MAX: i32 = 63;
export const KW_ZER: i32 = 64;
export const KW_CON: i32 = 65;
export const KW_IDN: i32 = 66;
export const KW_TRN: i32 = 67;
export const KW_INV: i32 = 68;
export const KW_NULS: i32 = 69;
export const KW_POKE: i32 = 70;
export const KW_LIST: i32 = 71;
export const KW_RUN: i32 = 72;
export const KW_NEW: i32 = 73;
export const KW_CONT: i32 = 74;
export const KW_DELETE: i32 = 75;
export const KW_HELP: i32 = 76;
export const KW_BYE: i32 = 77;
export const KW_WRITE: i32 = 78;
export const KW_KILL: i32 = 79;

export class Token {
  kind: i32;
  kw: i32;
  text: string;
  numVal: f64;
  col: i32;

  constructor(kind: i32, kw: i32, text: string, numVal: f64, col: i32) {
    this.kind = kind;
    this.kw = kw;
    this.text = text;
    this.numVal = numVal;
    this.col = col;
  }
}

export class Value {
  isStr: bool;
  num: f64;
  str: string;

  constructor(isStr: bool, num: f64, str: string) {
    this.isStr = isStr;
    this.num = num;
    this.str = str;
  }

  static fromNum(n: f64): Value {
    return new Value(false, n, "");
  }

  static fromStr(s: string): Value {
    return new Value(true, 0.0, s);
  }
}

export class NumArray {
  dims: Array<i32>; // inclusive upper bounds per dimension
  base: i32;
  data: Array<f64>;

  constructor(dims: Array<i32>, base: i32) {
    this.dims = dims;
    this.base = base;
    let total: i32 = 1;
    for (let i = 0; i < dims.length; i++) {
      let span = dims[i] - base + 1;
      if (span < 1) span = 1;
      total *= span;
    }
    this.data = new Array<f64>(total);
    for (let i = 0; i < total; i++) {
      this.data[i] = 0.0;
    }
  }

  redim(dims: Array<i32>, base: i32): void {
    this.dims = dims;
    this.base = base;
    let total: i32 = 1;
    for (let i = 0; i < dims.length; i++) {
      let span = dims[i] - base + 1;
      if (span < 1) span = 1;
      total *= span;
    }
    this.data = new Array<f64>(total);
    for (let i = 0; i < total; i++) {
      this.data[i] = 0.0;
    }
  }

  offset(indices: Array<i32>): i32 {
    if (indices.length != this.dims.length) return -1;
    let idx: i32 = 0;
    let stride: i32 = 1;
    for (let i = this.dims.length - 1; i >= 0; i--) {
      const sub = indices[i] - this.base;
      const span = this.dims[i] - this.base + 1;
      if (sub < 0 || sub >= span) return -1;
      idx += sub * stride;
      stride *= span;
    }
    return idx;
  }

  get(indices: Array<i32>): f64 {
    const off = this.offset(indices);
    if (off < 0 || off >= this.data.length) return 0.0;
    return this.data[off];
  }

  set(indices: Array<i32>, val: f64): bool {
    const off = this.offset(indices);
    if (off < 0 || off >= this.data.length) return false;
    this.data[off] = val;
    return true;
  }
}

export class StrArray {
  dims: Array<i32>;
  base: i32;
  data: Array<string>;
  maxLen: i32; // >0 if fixed-length string array or virtual array width

  constructor(dims: Array<i32>, base: i32, maxLen: i32 = 0) {
    this.dims = dims;
    this.base = base;
    this.maxLen = maxLen;
    let total: i32 = 1;
    for (let i = 0; i < dims.length; i++) {
      let span = dims[i] - base + 1;
      if (span < 1) span = 1;
      total *= span;
    }
    this.data = new Array<string>(total);
    for (let i = 0; i < total; i++) {
      this.data[i] = "";
    }
  }

  redim(dims: Array<i32>, base: i32): void {
    this.dims = dims;
    this.base = base;
    let total: i32 = 1;
    for (let i = 0; i < dims.length; i++) {
      let span = dims[i] - base + 1;
      if (span < 1) span = 1;
      total *= span;
    }
    this.data = new Array<string>(total);
    for (let i = 0; i < total; i++) {
      this.data[i] = "";
    }
  }

  offset(indices: Array<i32>): i32 {
    if (indices.length != this.dims.length) return -1;
    let idx: i32 = 0;
    let stride: i32 = 1;
    for (let i = this.dims.length - 1; i >= 0; i--) {
      const sub = indices[i] - this.base;
      const span = this.dims[i] - this.base + 1;
      if (sub < 0 || sub >= span) return -1;
      idx += sub * stride;
      stride *= span;
    }
    return idx;
  }

  get(indices: Array<i32>): string {
    const off = this.offset(indices);
    if (off < 0 || off >= this.data.length) return "";
    return this.data[off];
  }

  set(indices: Array<i32>, val: string): bool {
    const off = this.offset(indices);
    if (off < 0 || off >= this.data.length) return false;
    this.data[off] = val;
    return true;
  }
}

export class ProgramLine {
  lineNum: i32;
  rawText: string; // text after line number
  tokens: Array<Token>;
  isImageLine: bool;
  imageText: string;
  hasExplicitNum: bool;

  constructor(
    lineNum: i32,
    rawText: string,
    tokens: Array<Token>,
    isImageLine: bool,
    imageText: string,
    hasExplicitNum: bool = true
  ) {
    this.lineNum = lineNum;
    this.rawText = rawText;
    this.tokens = tokens;
    this.isImageLine = isImageLine;
    this.imageText = imageText;
    this.hasExplicitNum = hasExplicitNum;
  }
}

export class DataItem {
  raw: string;
  quoted: bool;
  lineNum: i32;

  constructor(raw: string, quoted: bool, lineNum: i32) {
    this.raw = raw;
    this.quoted = quoted;
    this.lineNum = lineNum;
  }
}

export class ForFrame {
  varName: string;
  isInt: bool;
  limit: f64;
  step: f64;
  bodyLineIdx: i32;
  bodyTokIdx: i32;
  isWhileUntil: bool;
  isUntil: bool;
  condLineIdx: i32;
  condTokIdx: i32;

  constructor(
    varName: string,
    isInt: bool,
    limit: f64,
    step: f64,
    bodyLineIdx: i32,
    bodyTokIdx: i32
  ) {
    this.varName = varName;
    this.isInt = isInt;
    this.limit = limit;
    this.step = step;
    this.bodyLineIdx = bodyLineIdx;
    this.bodyTokIdx = bodyTokIdx;
    this.isWhileUntil = false;
    this.isUntil = false;
    this.condLineIdx = -1;
    this.condTokIdx = -1;
  }
}

export class ModLoopFrame {
  active: bool;
  lineIdx: i32;
  stmtStartTok: i32;
  stmtEndTok: i32;
  modTokIdx: i32;
  isFor: bool;
  isUntil: bool;
  varName: string;
  limit: f64;
  step: f64;
  condStartTok: i32;
  resumeAfterLineIdx: i32;
  resumeAfterTokIdx: i32;

  constructor() {
    this.active = false;
    this.lineIdx = -1;
    this.stmtStartTok = 0;
    this.stmtEndTok = 0;
    this.modTokIdx = 0;
    this.isFor = false;
    this.isUntil = false;
    this.varName = "";
    this.limit = 0.0;
    this.step = 1.0;
    this.condStartTok = 0;
    this.resumeAfterLineIdx = -1;
    this.resumeAfterTokIdx = 0;
  }
}

export class GosubFrame {
  returnLineIdx: i32;
  returnTokIdx: i32;

  constructor(returnLineIdx: i32, returnTokIdx: i32) {
    this.returnLineIdx = returnLineIdx;
    this.returnTokIdx = returnTokIdx;
  }
}

export class FnDef {
  name: string;
  isStr: bool;
  params: Array<string>;
  isMultiLine: bool;
  bodyLineIdx: i32;
  bodyTokIdx: i32;
  endLineIdx: i32;

  constructor(
    name: string,
    isStr: bool,
    params: Array<string>,
    isMultiLine: bool,
    bodyLineIdx: i32,
    bodyTokIdx: i32,
    endLineIdx: i32
  ) {
    this.name = name;
    this.isStr = isStr;
    this.params = params;
    this.isMultiLine = isMultiLine;
    this.bodyLineIdx = bodyLineIdx;
    this.bodyTokIdx = bodyTokIdx;
    this.endLineIdx = endLineIdx;
  }
}

export class FnCallFrame {
  fnName: string;
  isStr: bool;
  paramNames: Array<string>;
  savedHasNum: Array<bool>;
  savedNums: Array<f64>;
  savedHasStr: Array<bool>;
  savedStrs: Array<string>;
  savedSelfHasNum: bool;
  savedSelfNum: f64;
  savedSelfHasStr: bool;
  savedSelfStr: string;
  returnLineIdx: i32;
  returnTokIdx: i32;
  hasTarget: bool;
  targetName: string;
  targetIsStr: bool;
  targetHasIndices: bool;
  targetIndices: Array<i32>;

  constructor(
    fnName: string,
    isStr: bool,
    returnLineIdx: i32,
    returnTokIdx: i32
  ) {
    this.fnName = fnName;
    this.isStr = isStr;
    this.paramNames = new Array<string>();
    this.savedHasNum = new Array<bool>();
    this.savedNums = new Array<f64>();
    this.savedHasStr = new Array<bool>();
    this.savedStrs = new Array<string>();
    this.savedSelfHasNum = false;
    this.savedSelfNum = 0.0;
    this.savedSelfHasStr = false;
    this.savedSelfStr = "";
    this.returnLineIdx = returnLineIdx;
    this.returnTokIdx = returnTokIdx;
    this.hasTarget = false;
    this.targetName = "";
    this.targetIsStr = false;
    this.targetHasIndices = false;
    this.targetIndices = new Array<i32>();
  }
}

export class InputTarget {
  name: string;
  isStr: bool;
  isInt: bool;
  isCharAscii: bool; // INPUT $K / INPUT $T(A)
  hasIndices: bool;
  indices: Array<i32>;

  constructor(
    name: string,
    isStr: bool,
    isInt: bool,
    isCharAscii: bool,
    hasIndices: bool,
    indices: Array<i32>
  ) {
    this.name = name;
    this.isStr = isStr;
    this.isInt = isInt;
    this.isCharAscii = isCharAscii;
    this.hasIndices = hasIndices;
    this.indices = indices;
  }
}

export class InputState {
  active: bool;
  isLineInput: bool;
  isSingleChar: bool;
  isMatInput: bool;
  matName: string;
  matIsStr: bool;
  matRows: i32;
  matCols: i32;
  matIs2D: bool;
  matIdx: i32;
  promptPrinted: bool;
  targets: Array<InputTarget>;
  targetIdx: i32;
  pendingItems: Array<string>;
  pendingPos: i32;
  nextLineIdx: i32;
  nextTokIdx: i32;

  constructor() {
    this.active = false;
    this.isLineInput = false;
    this.isSingleChar = false;
    this.isMatInput = false;
    this.matName = "";
    this.matIsStr = false;
    this.matRows = 0;
    this.matCols = 0;
    this.matIs2D = false;
    this.matIdx = 0;
    this.promptPrinted = false;
    this.targets = new Array<InputTarget>();
    this.targetIdx = 0;
    this.pendingItems = new Array<string>();
    this.pendingPos = 0;
    this.nextLineIdx = -1;
    this.nextTokIdx = 0;
  }

  reset(): void {
    this.active = false;
    this.isLineInput = false;
    this.isSingleChar = false;
    this.isMatInput = false;
    this.matName = "";
    this.matIsStr = false;
    this.matRows = 0;
    this.matCols = 0;
    this.matIs2D = false;
    this.matIdx = 0;
    this.promptPrinted = false;
    this.targets = new Array<InputTarget>();
    this.targetIdx = 0;
    this.pendingItems = new Array<string>();
    this.pendingPos = 0;
    this.nextLineIdx = -1;
    this.nextTokIdx = 0;
  }
}

export class VirtualBinding {
  varName: string;
  isStr: bool;
  isInt: bool;
  upperBound: i32;
  strWidth: i32;

  constructor(
    varName: string,
    isStr: bool,
    isInt: bool,
    upperBound: i32,
    strWidth: i32
  ) {
    this.varName = varName;
    this.isStr = isStr;
    this.isInt = isInt;
    this.upperBound = upperBound;
    this.strWidth = strWidth;
  }
}

export class FileChannel {
  channel: i32;
  filename: string;
  isKeyboard: bool;
  isOutput: bool;
  lines: Array<string>;
  readCursor: i32;
  eofLine: i32; // IF END #ch THEN lineNum (-1 if none)
  virtualBindings: Array<VirtualBinding>;

  constructor(channel: i32, filename: string, isOutput: bool) {
    this.channel = channel;
    this.filename = filename;
    this.isKeyboard = filename.toUpperCase() == "KB:";
    this.isOutput = isOutput;
    this.lines = new Array<string>();
    this.readCursor = 0;
    this.eofLine = -1;
    this.virtualBindings = new Array<VirtualBinding>();
  }
}

export function isDigitChar(ch: i32): bool {
  return ch >= 48 && ch <= 57;
}

export function isAlphaChar(ch: i32): bool {
  return (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122);
}

export function isAlphaNumChar(ch: i32): bool {
  return isAlphaChar(ch) || isDigitChar(ch);
}

export function isSpaceChar(ch: i32): bool {
  return ch == 32 || ch == 9 || ch == 13 || ch == 10;
}

export function trimAscii(s: string): string {
  let start: i32 = 0;
  let end: i32 = s.length;
  while (start < end && isSpaceChar(s.charCodeAt(start))) start++;
  while (end > start && isSpaceChar(s.charCodeAt(end - 1))) end--;
  return s.slice(start, end);
}

export function trimLeftAscii(s: string): string {
  let start: i32 = 0;
  while (start < s.length && isSpaceChar(s.charCodeAt(start))) start++;
  return s.slice(start);
}

export function parseBasicNumber(s: string): f64 {
  const t = trimAscii(s);
  if (t.length == 0) return NaN;
  // Normalize BASIC 'D' exponent to 'E' if present
  let norm = "";
  for (let i = 0; i < t.length; i++) {
    const ch = t.charCodeAt(i);
    if (ch == 68 || ch == 100) {
      norm += "E";
    } else {
      norm += t.slice(i, i + 1);
    }
  }
  // Validate strict numeric grammar so "12ABC" doesn't silently parse as 12
  let i: i32 = 0;
  if (i < norm.length && (norm.charCodeAt(i) == 43 || norm.charCodeAt(i) == 45)) {
    i++;
  }
  let hasDigits = false;
  while (i < norm.length && isDigitChar(norm.charCodeAt(i))) {
    hasDigits = true;
    i++;
  }
  if (i < norm.length && norm.charCodeAt(i) == 46) {
    i++;
    while (i < norm.length && isDigitChar(norm.charCodeAt(i))) {
      hasDigits = true;
      i++;
    }
  }
  if (!hasDigits) return NaN;
  if (i < norm.length && (norm.charCodeAt(i) == 69 || norm.charCodeAt(i) == 101)) {
    i++;
    if (i < norm.length && (norm.charCodeAt(i) == 43 || norm.charCodeAt(i) == 45)) {
      i++;
    }
    let expDigits = false;
    while (i < norm.length && isDigitChar(norm.charCodeAt(i))) {
      expDigits = true;
      i++;
    }
    if (!expDigits) return NaN;
  }
  if (i != norm.length) return NaN;
  return F64.parseFloat(norm);
}

export function formatBasicNumber(n: f64): string {
  if (isNaN(n)) return "NaN";
  if (!isFinite(n)) return n < 0.0 ? "-Inf" : "Inf";
  if (n == 0.0) return "0";
  const absN = Math.abs(n);
  // Check integer or clean precision
  if (absN >= 1e9 || (absN > 0.0 && absN < 1e-6)) {
    // Classic scientific notation like 1.23456E+10
    const neg = n < 0.0;
    let val = absN;
    let exp: i32 = 0;
    while (val >= 10.0) {
      val /= 10.0;
      exp++;
    }
    while (val < 1.0 && val > 0.0) {
      val *= 10.0;
      exp--;
    }
    // Round to 6 sig digits
    const scaled = Math.round(val * 100000.0) / 100000.0;
    let s = scaled.toString();
    // Strip trailing zeros after decimal
    if (s.indexOf(".") >= 0) {
      while (s.endsWith("0")) s = s.slice(0, s.length - 1);
      if (s.endsWith(".")) s = s.slice(0, s.length - 1);
    }
    const expStr = (exp >= 0 ? "+" : "-") + (Math.abs(exp) < 10 ? "0" : "") + Math.abs(exp).toString();
    return (neg ? "-" : "") + s + "E" + expStr;
  }
  // Check exact integer within safe range
  if (absN < 1e9 && Math.floor(absN) == absN) {
    const intVal = <i64>Math.trunc(n);
    return intVal.toString();
  }
  // Round away tiny float noise beyond 9 significant digits
  let s = n.toString();
  const dotIdx = s.indexOf(".");
  if (dotIdx >= 0 && s.length > 10) {
    // Round to 7 decimal places relative to magnitude if float artifact
    const mag = absN >= 1.0 ? Math.floor(Math.log10(absN)) : 0.0;
    const dec = 7 - <i32>mag;
    if (dec >= 0 && dec <= 7) {
      const factor = Math.pow(10.0, <f64>dec);
      const rounded = Math.round(n * factor) / factor;
      s = rounded.toString();
    }
  }
  if (s.indexOf(".") >= 0) {
    while (s.endsWith("0")) s = s.slice(0, s.length - 1);
    if (s.endsWith(".")) s = s.slice(0, s.length - 1);
  }
  return s;
}

export function sortProgramLines(lines: Array<ProgramLine>): void {
  for (let i = 1; i < lines.length; i++) {
    const key = lines[i];
    let j = i - 1;
    while (j >= 0 && lines[j].lineNum > key.lineNum) {
      lines[j + 1] = lines[j];
      j--;
    }
    lines[j + 1] = key;
  }
}

export function sortStringArray(arr: Array<string>): void {
  for (let i = 1; i < arr.length; i++) {
    const key = arr[i];
    let j = i - 1;
    while (j >= 0 && arr[j] > key) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = key;
  }
}
