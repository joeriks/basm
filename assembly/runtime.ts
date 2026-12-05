import {
  STATUS_IDLE,
  STATUS_RUNNING,
  STATUS_NEED_INPUT,
  STATUS_SLEEPING,
  STATUS_STOPPED,
  STATUS_HALTED,
  STATUS_ERROR,
  TK_EOF,
  TK_SEP,
  TK_COMMA,
  TK_SEMI,
  TK_NUMBER,
  TK_STRING,
  TK_CHAR_LIT,
  TK_IDENT,
  TK_OP,
  TK_LPAREN,
  TK_RPAREN,
  TK_LBRACK,
  TK_RBRACK,
  TK_HASH,
  TK_KW,
  KW_NONE,
  KW_PRINT,
  KW_LET,
  KW_IF,
  KW_THEN,
  KW_ELSE,
  KW_GOTO,
  KW_GOSUB,
  KW_RETURN,
  KW_FOR,
  KW_TO,
  KW_STEP,
  KW_NEXT,
  KW_WHILE,
  KW_UNTIL,
  KW_UNLESS,
  KW_INPUT,
  KW_LINPUT,
  KW_INPUT_LINE,
  KW_DIM,
  KW_READ,
  KW_DATA,
  KW_RESTORE,
  KW_ON,
  KW_OF,
  KW_END,
  KW_STOP,
  KW_REM,
  KW_DEF,
  KW_FNEND,
  KW_MAT,
  KW_CHANGE,
  KW_USING,
  KW_IMAGE,
  KW_OPEN,
  KW_CLOSE,
  KW_AS,
  KW_FILE,
  KW_FILES,
  KW_OUTPUT,
  KW_ERROR,
  KW_RESUME,
  KW_RANDOMIZE,
  KW_SLEEP,
  KW_WAIT,
  KW_OPTION,
  KW_BASE,
  KW_CLS,
  KW_CLEAR,
  KW_EXTEND,
  KW_CHAIN,
  KW_RECORD,
  KW_GET,
  KW_PUT,
  KW_UNSAVE,
  KW_AND,
  KW_OR,
  KW_NOT,
  KW_XOR,
  KW_IMP,
  KW_EQV,
  KW_MOD,
  KW_MIN,
  KW_MAX,
  KW_ZER,
  KW_CON,
  KW_IDN,
  KW_TRN,
  KW_INV,
  KW_NULS,
  KW_POKE,
  KW_LIST,
  KW_RUN,
  KW_NEW,
  KW_CONT,
  KW_DELETE,
  KW_HELP,
  KW_BYE,
  KW_WRITE,
  KW_KILL,
  Token,
  Value,
  NumArray,
  StrArray,
  ProgramLine,
  DataItem,
  ForFrame,
  ModLoopFrame,
  GosubFrame,
  FnDef,
  FnCallFrame,
  InputTarget,
  InputState,
  VirtualBinding,
  FileChannel,
  trimAscii,
  trimLeftAscii,
  parseBasicNumber,
  formatBasicNumber,
  sortProgramLines,
  isDigitChar,
} from "./types";

import {
  preprocessProgramLines,
  tokenizeStatementLine,
  buildProgramLine,
} from "./lexer";

import {
  RngState,
  basicRnd,
  basicLeft,
  basicRight,
  basicMid,
  basicSeg,
  basicInstr,
  basicChr,
  basicAsc,
  dartmouthAscMnemonic,
  basicStr,
  basicNumDollar,
  basicNum1Dollar,
  basicVal,
  basicSpace,
  basicStringRepeat,
  basicCvt,
  basicReplaceSlice,
} from "./builtins";

import { formatPrintUsing } from "./print_using";
import { VfsManager } from "./vfs";
import { GfxBuffer } from "./gfx";
import { Physics2D } from "./physics";
import {
  ensureNumArray,
  ensureStrArray,
  matFill,
  matFillRnd,
  matFillIdn,
  matFillStr,
  matCopyNum,
  matCopyStr,
  matAddSub,
  matScalarMul,
  matMul,
  matTrn,
  matInv,
} from "./mat";

@external("env", "hostRandom")
declare function hostRandom(): f64;

@external("env", "hostTimeMs")
declare function hostTimeMs(): f64;

@external("env", "hostBell")
declare function hostBell(): void;

function isZeroOrSpace(ch: i32): bool {
  return ch == 32 || ch == 9;
}

function parseDataItemsFromText(raw: string, lineNum: i32, dest: Array<DataItem>): void {
  const len = raw.length;
  let i: i32 = 0;
  // Strip trailing inline ' comment outside quotes
  while (i < len) {
    while (i < len && isZeroOrSpace(raw.charCodeAt(i))) i++;
    if (i >= len) break;
    const c = raw.charCodeAt(i);
    if (c == 39 || c == 33) break;
    if (c == 34) {
      i++;
      let s = "";
      while (i < len && raw.charCodeAt(i) != 34) {
        s += raw.slice(i, i + 1);
        i++;
      }
      if (i < len && raw.charCodeAt(i) == 34) i++;
      dest.push(new DataItem(s, true, lineNum));
      while (i < len && isZeroOrSpace(raw.charCodeAt(i))) i++;
      if (i < len && raw.charCodeAt(i) == 44) i++;
    } else {
      const start = i;
      let lastNonSpace = start;
      while (i < len) {
        const ch = raw.charCodeAt(i);
        if (ch == 44 || ch == 39 || ch == 33 || ch == 58 || ch == 92) break;
        if (!isZeroOrSpace(ch)) lastNonSpace = i + 1;
        i++;
      }
      const itemText = raw.slice(start, lastNonSpace);
      dest.push(new DataItem(trimAscii(itemText), false, lineNum));
      if (i < len && raw.charCodeAt(i) == 44) {
        i++;
        // Trailing comma before EOL represents empty item only if nothing follows? No, skip
      } else if (i < len && (raw.charCodeAt(i) == 39 || raw.charCodeAt(i) == 33)) {
        break;
      } else if (i < len && (raw.charCodeAt(i) == 58 || raw.charCodeAt(i) == 92)) {
        // Might have another statement on same line after DATA; stop DATA scan if not DATA
        break;
      }
    }
  }
}

export const HOTRELOAD_EMPTY: i32 = 0;
export const HOTRELOAD_UPDATED_IDLE: i32 = 1;
export const HOTRELOAD_PRESERVED: i32 = 2;
export const HOTRELOAD_RESTARTED: i32 = 3;

class RemappedPos {
  lineIdx: i32;
  tokIdx: i32;
  exactUnchanged: bool;

  constructor(lineIdx: i32, tokIdx: i32, exactUnchanged: bool) {
    this.lineIdx = lineIdx;
    this.tokIdx = tokIdx;
    this.exactUnchanged = exactUnchanged;
  }
}

export class BasicVM {
  program: Array<ProgramLine>;
  lineMap: Map<i32, i32>;
  labelMap: Map<string, i32>;
  dataItems: Array<DataItem>;
  dataCursor: i32;

  numScalars: Map<string, f64>;
  strScalars: Map<string, string>;
  numArrays: Map<string, NumArray>;
  strArrays: Map<string, StrArray>;
  linPutLengths: Map<string, i32>;
  userFns: Map<string, FnDef>;

  forStack: Array<ForFrame>;
  gosubStack: Array<GosubFrame>;
  fnStack: Array<FnCallFrame>;
  modLoops: Array<ModLoopFrame>;

  // Target variable for pending multi-line FN call assignment
  pendingFnTargetName: string;
  pendingFnTargetIsStr: bool;
  pendingFnTargetIsInt: bool;
  pendingFnTargetHasIndices: bool;
  pendingFnTargetIndices: Array<i32>;

  rng: RngState;
  vfs: VfsManager;
  inputState: InputState;

  status: i32;
  pcLineIdx: i32;
  pcTokIdx: i32;
  sleepMs: i32;
  optionBase: i32;

  // Immediate mode execution state
  immTokens: Array<Token> | null;
  immTokIdx: i32;

  // Error handling (ON ERROR GOTO / RESUME)
  onErrorLine: i32;
  lastErrCode: i32;
  lastErrLine: i32;
  lastErrMsg: string;
  errLineIdx: i32;
  errTokIdx: i32;

  // Matrix & File tracking
  lastDet: f64;
  lastMatNum: i32;
  lastMatNum2: i32;

  // Terminal output
  outBuf: string;
  printCol: i32;
  termCols: i32;
  termRows: i32;
  screenClearedFlag: i32;
  vt05HomePending: bool;

  // Active expression parser cursor
  exprTokens: Array<Token>;
  exprPos: i32;
  exprLineIdx: i32;

  // Pending CHAIN request (if host wants to load another game, or graceful stop)
  chainTarget: string;
  // Buffered single-char ASCII input stream for EduSystem INPUT $A(I)
  charInputQueue: Array<i32>;
  // Real-time non-blocking key queue for INKEY$
  keyQueue: Array<i32>;
  lastHotReloadChangedLines: i32;
  gfx: GfxBuffer;
  phys: Physics2D;

  constructor() {
    this.program = new Array<ProgramLine>();
    this.lineMap = new Map<i32, i32>();
    this.labelMap = new Map<string, i32>();
    this.dataItems = new Array<DataItem>();
    this.dataCursor = 0;

    this.numScalars = new Map<string, f64>();
    this.strScalars = new Map<string, string>();
    this.numArrays = new Map<string, NumArray>();
    this.strArrays = new Map<string, StrArray>();
    this.linPutLengths = new Map<string, i32>();
    this.userFns = new Map<string, FnDef>();

    this.forStack = new Array<ForFrame>();
    this.gosubStack = new Array<GosubFrame>();
    this.fnStack = new Array<FnCallFrame>();
    this.modLoops = new Array<ModLoopFrame>();

    this.pendingFnTargetName = "";
    this.pendingFnTargetIsStr = false;
    this.pendingFnTargetIsInt = false;
    this.pendingFnTargetHasIndices = false;
    this.pendingFnTargetIndices = new Array<i32>();

    this.rng = new RngState();
    this.vfs = new VfsManager();
    this.inputState = new InputState();

    this.status = STATUS_IDLE;
    this.pcLineIdx = 0;
    this.pcTokIdx = 0;
    this.sleepMs = 0;
    this.optionBase = 0;
    this.immTokens = null;
    this.immTokIdx = 0;

    this.onErrorLine = 0;
    this.lastErrCode = 0;
    this.lastErrLine = 0;
    this.lastErrMsg = "";
    this.errLineIdx = -1;
    this.errTokIdx = 0;

    this.lastDet = 0.0;
    this.lastMatNum = 0;
    this.lastMatNum2 = 0;

    this.outBuf = "";
    this.printCol = 0;
    this.termCols = 80;
    this.termRows = 24;
    this.screenClearedFlag = 0;
    this.vt05HomePending = false;

    this.exprTokens = new Array<Token>();
    this.exprPos = 0;
    this.exprLineIdx = -1;
    this.chainTarget = "";
    this.charInputQueue = new Array<i32>();
    this.keyQueue = new Array<i32>();
    this.lastHotReloadChangedLines = 0;
    this.gfx = new GfxBuffer();
    this.phys = new Physics2D();
  }

  init(): void {
    this.program = new Array<ProgramLine>();
    this.lineMap = new Map<i32, i32>();
    this.labelMap = new Map<string, i32>();
    this.labelMap = new Map<string, i32>();
    this.vfs.resetAll();
    this.seedDefaultMonopolyFiles();
    this.clearRuntime();
    this.outBuf = "";
    this.printCol = 0;
    this.termCols = 80;
    this.termRows = 24;
    this.screenClearedFlag = 0;
    this.vt05HomePending = false;
    this.keyQueue = new Array<i32>();
    this.lastHotReloadChangedLines = 0;
    this.gfx.reset();
    this.phys.reset();
    this.status = STATUS_IDLE;
  }

  pushKey(code: i32): void {
    if (this.keyQueue.length >= 16) {
      this.keyQueue.shift();
    }
    this.keyQueue.push(code);
  }

  setTerminalSize(cols: i32, rows: i32): void {
    this.termCols = cols < 40 ? 40 : (cols > 132 ? 132 : cols);
    this.termRows = rows < 12 ? 12 : (rows > 100 ? 100 : rows);
  }

  seedDefaultMonopolyFiles(): void {
    // Pre-seed PRPRTY & MESAJ virtual files so mnoply.bas works out-of-the-box
    // even if user doesn't run mnopfl.bas first.
    const props = this.vfs.getOrCreateFile("PRPRTY");
    if (!props.strSlots.has(0)) {
      const names = new Array<string>(41);
      const owners = new Array<f64>(41);
      const prices = new Array<f64>(41);
      const rents = new Array<f64>(41);
      for (let i = 0; i < 41; i++) {
        names[i] = "";
        owners[i] = 0.0;
        prices[i] = 0.0;
        rents[i] = 0.0;
      }
      const pNames: Array<string> = [
        "",
        "MEDITERRANEAN AVENUE", "COMMUNITY CHEST", "BALTIC AVENUE", "INCOME TAX",
        "READING RAILROAD", "ORIENTAL AVENUE", "CHANCE ?", "VERMONT AVENUE",
        "CONNECTICUT AVENUE", "VISITING IN JAIL", "ST. CHARLES PLACE", "ELECTRIC COMPANY",
        "STATES AVENUE", "VIRGINIA AVENUE", "PENNSYLVANIA RAILROAD", "ST. JAMES PLACE",
        "COMMUNITY CHEST", "TENNESSEE AVENUE", "NEW YORK AVENUE", "FREE PARKING",
        "KENTUCKY AVENUE", "CHANCE ?", "INDIANA AVENUE", "ILLINOIS AVENUE",
        "B. & O. RAILROAD", "ATLANTIC AVENUE", "VENTNOR AVENUE", "WATER WORKS",
        "MARVIN GARDENS", "GO TO JAIL", "PACIFIC AVENUE", "NORTH CAROLINA AVENUE",
        "COMMUNITY CHEST", "PENNSYLVANIA AVENUE", "SHORT LINE", "CHANCE ?",
        "PARK PLACE", "LUXURY TAX", "BOARDWALK", "GO",
      ];
      const pPrices: Array<f64> = [
        0, 60, 0, 60, 0, 200, 100, 0, 100, 120, 0, 140, 150, 140, 160, 200, 180,
        0, 180, 200, 0, 220, 0, 220, 240, 200, 260, 260, 150, 280, 0, 300, 300,
        0, 320, 200, 0, 350, 0, 400, 0,
      ];
      const pRents: Array<f64> = [
        0, 2, 0, 4, 0, 25, 6, 0, 6, 8, 0, 10, 10, 10, 12, 25, 14,
        0, 14, 16, 0, 18, 0, 18, 20, 25, 22, 22, 10, 24, 0, 26, 26,
        0, 28, 25, 0, 35, 0, 50, 0,
      ];
      for (let i = 1; i <= 40; i++) {
        names[i] = pNames[i];
        prices[i] = pPrices[i];
        rents[i] = pRents[i];
      }
      props.strSlots.set(0, names);
      props.numSlots.set(1, owners);
      props.numSlots.set(2, prices);
      props.numSlots.set(3, rents);
    }

    const msgs = this.vfs.getOrCreateFile("MESAJ");
    if (!msgs.strSlots.has(2)) {
      const chance = new Array<string>(11);
      const comm = new Array<string>(11);
      const msg = new Array<string>(21);
      for (let i = 0; i < 11; i++) {
        chance[i] = "";
        comm[i] = "";
      }
      for (let i = 0; i < 21; i++) msg[i] = "";
      const cArr: Array<string> = [
        "",
        "PAY POOR TAX OF $15",
        "ADVANCE TOKEN TO ILLINOIS AVENUE",
        "GO BACK THREE SPACES",
        "ADVANCE TO GO",
        "BANK PAYS YOU DIVIDEND OF $50",
        "TAKE A RIDE ON THE READING",
        "GO TO JAIL",
        "BUILDING AND LOAN MATURES**COLLECT $150",
        "ADVANCE TO BOARDWALK",
        "ADVANCE TO ST. CHARLES PLACE",
      ];
      const zArr: Array<string> = [
        "",
        "XMAS FUND MATURES**COLLECT $100",
        "LIFE INSURANCE MATURES**COLLECT $100",
        "INCOME TAX REFUND**COLLECT $20",
        "DOCTOR'S FEE**PAY $50",
        "YOU INHERIT $100",
        "ADVANCE TO GO",
        "PAY HOSPITAL $100",
        "GRAND OPERA OPENING**COLLECT $50",
        "BANK ERROR IN YOUR FAVOR**COLLECT $200",
        "YOU WIN BEAUTY CONTEST**COLLECT $10",
      ];
      const mArr: Array<string> = [
        "",
        "*************THIS IS MATLIDA'S MONOPOLY FOR TWO*************",
        "EACH PLAYER HAS $1500",
        "WHEN YOU BUY HOUSES YOU HAVE TO PUT THE SAME",
        "NUMBER ON EACH MEMBER OF A COLOR GROUP",
        "WHEN YOU BUY HOUSES INPUT THE NUMBER YOU WANT PER LOT",
        "TO ROLL DICE TYPE ROLL",
        "IT IS FOR SALE FOR ONLY",
        "IF YOU WISH TO BUY IT TYPE BUY",
        "YOU ROLLED DOUBLES**ROLL AGAIN",
        "YOU ROLLED 3 SETS OF DOUBLES**GO TO JAIL",
        "IF YOU WANT TO QUIT TYPE QUIT",
        "YOU ALREADY OWN THIS PIECE OF PROPERTY",
        "IF THERE IS ANY PROPERTY YOU WISH TO SELL AND",
        "YOUR OPPONENT WANTS TO BUY TYPE SELL",
        "IF YOU NEED A LIST OF PROPERTY TYPE LIST",
        "YOU CAN'T SELL THIS**YOU DON'T OWN IT",
        "WHAT PROPERTY DO YOU WANT TO SELL",
        "IF THERE IS ANY MORE PROPERTY YOU WISH TO SELL TYPE YES",
        "IF YOU WANT TO IMPROVE YOUR PROPERTY TYPE HOUSE",
        "YOU DON'T HAVE ENOUGH MONEY FOR THAT MANY HOUSES",
      ];
      for (let i = 1; i <= 10; i++) {
        chance[i] = cArr[i];
        comm[i] = zArr[i];
      }
      for (let i = 1; i <= 20; i++) msg[i] = mArr[i];
      msgs.strSlots.set(0, chance);
      msgs.strSlots.set(1, comm);
      msgs.strSlots.set(2, msg);
    }
  }

  clearRuntime(): void {
    this.numScalars = new Map<string, f64>();
    this.strScalars = new Map<string, string>();
    this.numArrays = new Map<string, NumArray>();
    this.strArrays = new Map<string, StrArray>();
    this.linPutLengths = new Map<string, i32>();
    this.forStack = new Array<ForFrame>();
    this.gosubStack = new Array<GosubFrame>();
    this.fnStack = new Array<FnCallFrame>();
    this.modLoops = new Array<ModLoopFrame>();
    this.pendingFnTargetName = "";
    this.inputState.reset();
    this.vfs.resetChannels();
    this.dataCursor = 0;
    this.optionBase = 0;
    this.onErrorLine = 0;
    this.lastErrCode = 0;
    this.lastErrLine = 0;
    this.lastErrMsg = "";
    this.errLineIdx = -1;
    this.errTokIdx = 0;
    this.lastDet = 0.0;
    this.lastMatNum = 0;
    this.lastMatNum2 = 0;
    this.immTokens = null;
    this.immTokIdx = 0;
    this.sleepMs = 0;
    this.chainTarget = "";
    this.charInputQueue = new Array<i32>();
    this.keyQueue = new Array<i32>();
    this.vt05HomePending = false;
    this.gfx.reset();
    this.phys.reset();
  }

  flushPendingVt05Home(): void {
    if (this.vt05HomePending) {
      this.screenClearedFlag = 1;
      this.outBuf = "";
      this.printCol = 0;
      this.vt05HomePending = false;
    }
  }

  emitChar(chCode: i32): void {
    if (chCode == 7) {
      hostBell();
      return;
    }
    if (chCode == 12 || chCode == 31) {
      // Form Feed (12) / DEC VT05 Erase to End of Screen (31)
      this.screenClearedFlag = 1;
      this.outBuf = "";
      this.printCol = 0;
      this.vt05HomePending = false;
      return;
    }
    if (chCode == 29) {
      // DEC VT05 Cursor Home (29): mark pending screen refresh and yield frame if content was drawn
      this.vt05HomePending = true;
      this.printCol = 0;
      if (this.outBuf.length > 0 && this.status == STATUS_RUNNING) {
        this.sleepMs = 250;
        this.status = STATUS_SLEEPING;
      }
      return;
    }
    if (chCode == 30) {
      // DEC VT05 Erase to End of Line (30)
      return;
    }
    this.flushPendingVt05Home();
    if (chCode == 10) {
      this.outBuf += "\n";
      this.printCol = 0;
      return;
    }
    if (chCode == 13) {
      this.printCol = 0;
      return;
    }
    if (chCode >= 0 && chCode < 32) {
      if (chCode == 9) {
        const spaces = 8 - (this.printCol % 8);
        if (this.termCols > 0 && this.printCol + spaces > this.termCols) {
          this.emitNewline();
          return;
        }
        for (let i = 0; i < spaces; i++) {
          this.outBuf += " ";
          this.printCol++;
        }
      }
      return;
    }
    if (this.termCols > 0 && this.printCol >= this.termCols) {
      this.emitNewline();
    }
    this.outBuf += String.fromCharCode(chCode);
    this.printCol++;
  }

  emitText(s: string): void {
    for (let i = 0; i < s.length; i++) {
      this.emitChar(s.charCodeAt(i));
    }
  }

  emitNewline(): void {
    this.flushPendingVt05Home();
    this.outBuf += "\n";
    this.printCol = 0;
  }

  emitSpaces(n: i32): void {
    for (let i = 0; i < n; i++) {
      this.emitChar(32);
    }
  }

  emitPrintZone(): void {
    const zoneWidth: i32 = 14;
    const nextZone = ((this.printCol / zoneWidth) + 1) * zoneWidth;
    const maxZoneStart = this.termCols > zoneWidth ? this.termCols - zoneWidth : 70;
    if (nextZone > maxZoneStart) {
      this.emitNewline();
      return;
    }
    this.emitSpaces(nextZone - this.printCol);
  }

  setError(code: i32, msg: string, lineIdx: i32, tokIdx: i32): void {
    const lineNum = lineIdx >= 0 && lineIdx < this.program.length ? this.program[lineIdx].lineNum : 0;
    this.lastErrCode = code;
    this.lastErrLine = lineNum;
    this.lastErrMsg = msg;

    if (this.onErrorLine > 0 && this.lineMap.has(this.onErrorLine)) {
      this.errLineIdx = lineIdx;
      this.errTokIdx = tokIdx;
      this.pcLineIdx = this.lineMap.get(this.onErrorLine);
      this.pcTokIdx = 0;
      this.modLoops = new Array<ModLoopFrame>();
      this.status = STATUS_RUNNING;
      return;
    }

    const prefix = lineNum > 0 ? "?ERROR AT LINE " + lineNum.toString() + ": " : "?ERROR: ";
    this.emitText(prefix + msg + "\n");
    this.status = STATUS_ERROR;
  }

  loadProgram(source: string): i32 {
    this.program = new Array<ProgramLine>();
    this.lineMap = new Map<i32, i32>();
    this.labelMap = new Map<string, i32>();
    this.clearRuntime();
    const pre = preprocessProgramLines(source);
    for (let i = 0; i < pre.length; i++) {
      this.program.push(buildProgramLine(pre[i].lineNum, pre[i].rawText, pre[i].hasExplicitNum));
    }
    this.rebuildIndexAndPrescan();
    this.status = STATUS_IDLE;
    return this.program.length;
  }

  hasOnlyExplicitLineNums(prog: Array<ProgramLine>): bool {
    for (let i = 0; i < prog.length; i++) {
      if (!prog[i].hasExplicitNum) return false;
    }
    return true;
  }

  isZeroArgGfxPhysCmd(name: string): bool {
    return (
      name == "GCLS" ||
      name == "GRES" ||
      name == "GFXRES" ||
      name == "PDRAW" ||
      name == "PCLEAR" ||
      name == "PHYSDRAW" ||
      name == "PHYSSTEP" ||
      name == "PHYSINIT" ||
      name == "VSYNC" ||
      name == "FLIP" ||
      name == "CAMERA" ||
      name == "CLIP" ||
      name == "PSTEP"
    );
  }

  countChangedLines(oldProg: Array<ProgramLine>, newProg: Array<ProgramLine>): i32 {
    const oldTexts = new Map<i32, string>();
    for (let i = 0; i < oldProg.length; i++) {
      if (!oldTexts.has(oldProg[i].lineNum)) {
        oldTexts.set(oldProg[i].lineNum, oldProg[i].rawText);
      }
    }
    const seen = new Map<i32, bool>();
    let diff: i32 = 0;
    for (let i = 0; i < newProg.length; i++) {
      const ln = newProg[i].lineNum;
      seen.set(ln, true);
      if (!oldTexts.has(ln) || oldTexts.get(ln) != newProg[i].rawText) {
        diff++;
      }
    }
    for (let i = 0; i < oldProg.length; i++) {
      if (!seen.has(oldProg[i].lineNum)) {
        diff++;
      }
    }
    return diff;
  }

  findStmtStartByOrdinal(tokens: Array<Token>, stmtOrdinal: i32): i32 {
    if (stmtOrdinal <= 0) return 0;
    let curOrd: i32 = 0;
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].kind == TK_SEP) {
        curOrd++;
        if (curOrd == stmtOrdinal) {
          return i + 1 < tokens.length ? i + 1 : -1;
        }
      }
    }
    return -1;
  }

  remapPos(
    oldLineIdx: i32,
    oldTokIdx: i32,
    oldProg: Array<ProgramLine>,
    newProg: Array<ProgramLine>,
    newLineMap: Map<i32, i32>
  ): RemappedPos {
    if (oldLineIdx < 0) return new RemappedPos(-1, 0, true);
    if (oldLineIdx >= oldProg.length) return new RemappedPos(newProg.length, 0, true);

    const oldLine = oldProg[oldLineIdx];
    const lineNum = oldLine.lineNum;
    if (newLineMap.has(lineNum)) {
      const newIdx = newLineMap.get(lineNum);
      const newLine = newProg[newIdx];
      if (newLine.rawText == oldLine.rawText) {
        return new RemappedPos(newIdx, oldTokIdx, true);
      }
      if (oldTokIdx <= 0) {
        return new RemappedPos(newIdx, 0, false);
      }
      if (oldTokIdx >= oldLine.tokens.length - 1) {
        return new RemappedPos(newIdx + 1, 0, false);
      }
      let stmtOrd: i32 = 0;
      const limit = oldTokIdx < oldLine.tokens.length ? oldTokIdx : oldLine.tokens.length;
      for (let i = 0; i < limit; i++) {
        if (oldLine.tokens[i].kind == TK_SEP) stmtOrd++;
      }
      const nextTok = this.findStmtStartByOrdinal(newLine.tokens, stmtOrd);
      if (nextTok >= 0 && nextTok < newLine.tokens.length - 1) {
        return new RemappedPos(newIdx, nextTok, false);
      }
      return new RemappedPos(newIdx, 0, false);
    }

    for (let i = 0; i < newProg.length; i++) {
      if (newProg[i].lineNum > lineNum) {
        return new RemappedPos(i, 0, false);
      }
    }
    return new RemappedPos(newProg.length, 0, false);
  }

  /**
   * Live state-preserving hot-reload inside WASM.
   * When active (RUNNING, SLEEPING, NEED_INPUT, or STOPPED), patches code lines and remaps
   * execution cursors & stacks while preserving all variables, arrays, VFS handles, and state.
   */
  hotReloadProgram(source: string): i32 {
    const newProg = new Array<ProgramLine>();
    const pre = preprocessProgramLines(source);
    for (let i = 0; i < pre.length; i++) {
      newProg.push(buildProgramLine(pre[i].lineNum, pre[i].rawText, pre[i].hasExplicitNum));
    }
    if (this.hasOnlyExplicitLineNums(newProg)) {
      sortProgramLines(newProg);
    }
    const newLineMap = new Map<i32, i32>();
    for (let i = 0; i < newProg.length; i++) {
      if (!newLineMap.has(newProg[i].lineNum)) {
        newLineMap.set(newProg[i].lineNum, i);
      }
    }

    const isActive =
      this.status == STATUS_RUNNING ||
      this.status == STATUS_SLEEPING ||
      this.status == STATUS_NEED_INPUT ||
      this.status == STATUS_STOPPED;

    if (newProg.length == 0) {
      this.lastHotReloadChangedLines = 0;
      if (!isActive) {
        this.loadProgram(source);
      }
      return HOTRELOAD_EMPTY;
    }

    this.lastHotReloadChangedLines = this.countChangedLines(this.program, newProg);

    if (!isActive) {
      this.loadProgram(source);
      return HOTRELOAD_UPDATED_IDLE;
    }

    const oldProg = this.program;
    let canPreserve = true;

    const newPc = this.remapPos(this.pcLineIdx, this.pcTokIdx, oldProg, newProg, newLineMap);

    // Remap FOR / WHILE / UNTIL frames without mutating live stack yet
    const nextForBodyL = new Array<i32>(this.forStack.length);
    const nextForBodyT = new Array<i32>(this.forStack.length);
    const nextForCondL = new Array<i32>(this.forStack.length);
    const nextForCondT = new Array<i32>(this.forStack.length);
    for (let i = 0; i < this.forStack.length; i++) {
      const f = this.forStack[i];
      const bp = this.remapPos(f.bodyLineIdx, f.bodyTokIdx, oldProg, newProg, newLineMap);
      nextForBodyL[i] = bp.lineIdx;
      nextForBodyT[i] = bp.tokIdx;
      if (bp.lineIdx < 0 || bp.lineIdx >= newProg.length) {
        canPreserve = false;
      }
      if (f.isWhileUntil) {
        const cp = this.remapPos(f.condLineIdx, f.condTokIdx, oldProg, newProg, newLineMap);
        nextForCondL[i] = cp.lineIdx;
        nextForCondT[i] = cp.tokIdx;
        if (!cp.exactUnchanged || cp.lineIdx < 0 || cp.lineIdx >= newProg.length) {
          canPreserve = false;
        }
      } else {
        nextForCondL[i] = f.condLineIdx;
        nextForCondT[i] = f.condTokIdx;
      }
    }

    // Remap active inline modifier loop frames
    const nextModL = new Array<i32>(this.modLoops.length);
    const nextModAfterL = new Array<i32>(this.modLoops.length);
    const nextModAfterT = new Array<i32>(this.modLoops.length);
    for (let i = 0; i < this.modLoops.length; i++) {
      const m = this.modLoops[i];
      if (!m.active) {
        nextModL[i] = m.lineIdx;
        nextModAfterL[i] = m.resumeAfterLineIdx;
        nextModAfterT[i] = m.resumeAfterTokIdx;
        continue;
      }
      const lp = this.remapPos(m.lineIdx, m.stmtStartTok, oldProg, newProg, newLineMap);
      nextModL[i] = lp.lineIdx;
      if (!lp.exactUnchanged || lp.lineIdx < 0 || lp.lineIdx >= newProg.length) {
        canPreserve = false;
      }
      const ap = this.remapPos(m.resumeAfterLineIdx, m.resumeAfterTokIdx, oldProg, newProg, newLineMap);
      nextModAfterL[i] = ap.lineIdx;
      nextModAfterT[i] = ap.tokIdx;
    }

    // Remap GOSUB stack
    const nextGosubL = new Array<i32>(this.gosubStack.length);
    const nextGosubT = new Array<i32>(this.gosubStack.length);
    for (let i = 0; i < this.gosubStack.length; i++) {
      const g = this.gosubStack[i];
      const rp = this.remapPos(g.returnLineIdx, g.returnTokIdx, oldProg, newProg, newLineMap);
      nextGosubL[i] = rp.lineIdx;
      nextGosubT[i] = rp.tokIdx;
    }

    // Remap DEF FN call stack
    const nextFnL = new Array<i32>(this.fnStack.length);
    const nextFnT = new Array<i32>(this.fnStack.length);
    for (let i = 0; i < this.fnStack.length; i++) {
      const fc = this.fnStack[i];
      const rp = this.remapPos(fc.returnLineIdx, fc.returnTokIdx, oldProg, newProg, newLineMap);
      nextFnL[i] = rp.lineIdx;
      nextFnT[i] = rp.tokIdx;
    }

    // Remap active INPUT continuation position
    let nextInputL = this.inputState.nextLineIdx;
    let nextInputT = this.inputState.nextTokIdx;
    if (this.inputState.active) {
      const ip = this.remapPos(
        this.inputState.nextLineIdx,
        this.inputState.nextTokIdx,
        oldProg,
        newProg,
        newLineMap
      );
      nextInputL = ip.lineIdx;
      nextInputT = ip.tokIdx;
    }

    // Remap ON ERROR RESUME line
    let nextErrL = this.errLineIdx;
    let nextErrT = this.errTokIdx;
    if (this.errLineIdx >= 0) {
      const ep = this.remapPos(this.errLineIdx, this.errTokIdx, oldProg, newProg, newLineMap);
      nextErrL = ep.lineIdx;
      nextErrT = ep.tokIdx;
    }

    if (!canPreserve) {
      this.loadProgram(source);
      this.startRun(-1);
      return HOTRELOAD_RESTARTED;
    }

    // Commit live hot-patch
    this.program = newProg;
    this.lineMap = newLineMap;
    this.pcLineIdx = newPc.lineIdx;
    this.pcTokIdx = newPc.tokIdx;

    for (let i = 0; i < this.forStack.length; i++) {
      this.forStack[i].bodyLineIdx = nextForBodyL[i];
      this.forStack[i].bodyTokIdx = nextForBodyT[i];
      this.forStack[i].condLineIdx = nextForCondL[i];
      this.forStack[i].condTokIdx = nextForCondT[i];
    }
    for (let i = 0; i < this.modLoops.length; i++) {
      this.modLoops[i].lineIdx = nextModL[i];
      this.modLoops[i].resumeAfterLineIdx = nextModAfterL[i];
      this.modLoops[i].resumeAfterTokIdx = nextModAfterT[i];
    }
    for (let i = 0; i < this.gosubStack.length; i++) {
      this.gosubStack[i].returnLineIdx = nextGosubL[i];
      this.gosubStack[i].returnTokIdx = nextGosubT[i];
    }
    for (let i = 0; i < this.fnStack.length; i++) {
      this.fnStack[i].returnLineIdx = nextFnL[i];
      this.fnStack[i].returnTokIdx = nextFnT[i];
    }
    if (this.inputState.active) {
      this.inputState.nextLineIdx = nextInputL;
      this.inputState.nextTokIdx = nextInputT;
    }
    if (this.errLineIdx >= 0) {
      this.errLineIdx = nextErrL;
      this.errTokIdx = nextErrT;
    }
    if (this.onErrorLine > 0 && !newLineMap.has(this.onErrorLine)) {
      this.onErrorLine = 0;
    }

    this.prescanProgram();
    if (this.dataCursor > this.dataItems.length) {
      this.dataCursor = this.dataItems.length;
    }
    return HOTRELOAD_PRESERVED;
  }

  insertOrDeleteLine(lineNum: i32, rawText: string): void {
    const trimmed = trimAscii(rawText);
    if (trimmed.length == 0) {
      // Delete line if present
      if (this.lineMap.has(lineNum)) {
        const idx = this.lineMap.get(lineNum);
        const nextProg = new Array<ProgramLine>();
        for (let i = 0; i < this.program.length; i++) {
          if (i != idx) nextProg.push(this.program[i]);
        }
        this.program = nextProg;
        this.rebuildIndexAndPrescan();
      }
      return;
    }
    const pl = buildProgramLine(lineNum, rawText);
    if (this.lineMap.has(lineNum)) {
      this.program[this.lineMap.get(lineNum)] = pl;
    } else {
      this.program.push(pl);
    }
    this.rebuildIndexAndPrescan();
  }

  rebuildIndexAndPrescan(): void {
    if (this.hasOnlyExplicitLineNums(this.program)) {
      sortProgramLines(this.program);
    }
    this.lineMap = new Map<i32, i32>();
    for (let i = 0; i < this.program.length; i++) {
      // If duplicate line numbers exist in OCR source (like hang.bas), keep first.
      if (!this.lineMap.has(this.program[i].lineNum)) {
        this.lineMap.set(this.program[i].lineNum, i);
      }
    }
    this.prescanProgram();
  }

  prescanProgram(): void {
    this.dataItems = new Array<DataItem>();
    this.userFns = new Map<string, FnDef>();
    this.labelMap = new Map<string, i32>();
    for (let li = 0; li < this.program.length; li++) {
      const toks = this.program[li].tokens;
      if (
        toks.length >= 2 &&
        toks[0].kind == TK_IDENT &&
        toks[1].kind == TK_SEP &&
        toks[1].text == ":" &&
        !toks[0].text.endsWith("$") &&
        !this.isZeroArgGfxPhysCmd(toks[0].text)
      ) {
        if (!this.labelMap.has(toks[0].text)) {
          this.labelMap.set(toks[0].text, li);
        }
      }
    }
    for (let li = 0; li < this.program.length; li++) {
      const pl = this.program[li];
      const toks = pl.tokens;
      for (let ti = 0; ti < toks.length; ti++) {
        const t = toks[ti];
        if (t.kind == TK_KW && t.kw == KW_DATA) {
          if (ti + 1 < toks.length && toks[ti + 1].kind == TK_STRING) {
            parseDataItemsFromText(toks[ti + 1].text, pl.lineNum, this.dataItems);
          }
          break;
        }
        if (t.kind == TK_KW && t.kw == KW_DEF) {
          this.parseAndRegisterDef(li, ti);
        }
      }
    }
  }

  parseAndRegisterDef(lineIdx: i32, defTokIdx: i32): void {
    const toks = this.program[lineIdx].tokens;
    let p = defTokIdx + 1;
    if (p >= toks.length || toks[p].kind != TK_IDENT) return;
    const fnName = toks[p].text;
    const isStr = fnName.endsWith("$");
    p++;
    const params = new Array<string>();
    if (p < toks.length && toks[p].kind == TK_LPAREN) {
      p++;
      while (p < toks.length && toks[p].kind != TK_RPAREN && toks[p].kind != TK_EOF) {
        if (toks[p].kind == TK_IDENT) {
          params.push(toks[p].text);
        }
        p++;
        if (p < toks.length && toks[p].kind == TK_COMMA) p++;
      }
      if (p < toks.length && toks[p].kind == TK_RPAREN) p++;
    }
    if (p < toks.length && toks[p].kind == TK_OP && toks[p].text == "=") {
      // Single-line DEF FNA(X) = expr
      this.userFns.set(
        fnName,
        new FnDef(fnName, isStr, params, false, lineIdx, p + 1, lineIdx)
      );
      return;
    }
    // Multi-line DEF FN... ending at FNEND
    let bodyLine = lineIdx;
    let bodyTok = p;
    if (bodyTok < toks.length && toks[bodyTok].kind == TK_SEP) {
      bodyTok++;
    }
    if (bodyTok >= toks.length || toks[bodyTok].kind == TK_EOF) {
      bodyLine = lineIdx + 1;
      bodyTok = 0;
    }
    let endLine = this.program.length - 1;
    for (let li = lineIdx; li < this.program.length; li++) {
      const ltoks = this.program[li].tokens;
      let found = false;
      for (let ti = 0; ti < ltoks.length; ti++) {
        if (ltoks[ti].kind == TK_KW && ltoks[ti].kw == KW_FNEND) {
          endLine = li;
          found = true;
          break;
        }
      }
      if (found) break;
    }
    this.userFns.set(
      fnName,
      new FnDef(fnName, isStr, params, true, bodyLine, bodyTok, endLine)
    );
  }

  startRun(startLine: i32): i32 {
    this.clearRuntime();
    this.prescanProgram();
    if (this.program.length == 0) {
      this.status = STATUS_HALTED;
      return this.status;
    }
    if (startLine > 0) {
      if (!this.lineMap.has(startLine)) {
        this.setError(1, "UNDEFINED LINE " + startLine.toString(), -1, 0);
        return this.status;
      }
      this.pcLineIdx = this.lineMap.get(startLine);
    } else {
      this.pcLineIdx = 0;
    }
    this.pcTokIdx = 0;
    this.status = STATUS_RUNNING;
    return this.status;
  }

  contRun(): i32 {
    if (this.status == STATUS_STOPPED || this.status == STATUS_SLEEPING) {
      this.status = STATUS_RUNNING;
    } else if (this.status == STATUS_IDLE && this.program.length > 0 && this.pcLineIdx < this.program.length) {
      this.status = STATUS_RUNNING;
    }
    return this.status;
  }

  breakExecution(): void {
    if (this.status == STATUS_RUNNING || this.status == STATUS_SLEEPING || this.status == STATUS_NEED_INPUT) {
      this.inputState.reset();
      const lineNum =
        this.pcLineIdx >= 0 && this.pcLineIdx < this.program.length
          ? this.program[this.pcLineIdx].lineNum
          : 0;
      this.emitText("\n^C\n");
      if (lineNum > 0) {
        this.emitText("BREAK AT LINE " + lineNum.toString() + "\n");
      }
      this.status = STATUS_STOPPED;
    }
  }

  exportProgramSource(): string {
    let out = "";
    for (let i = 0; i < this.program.length; i++) {
      const pl = this.program[i];
      if (pl.hasExplicitNum) {
        out += pl.lineNum.toString() + " " + pl.rawText + "\n";
      } else {
        out += pl.rawText + "\n";
      }
    }
    return out;
  }

  listProgramRange(startLine: i32, endLine: i32): void {
    for (let i = 0; i < this.program.length; i++) {
      const pl = this.program[i];
      if (pl.hasExplicitNum) {
        if (startLine >= 0 && pl.lineNum < startLine) continue;
        if (endLine >= 0 && pl.lineNum > endLine) continue;
        this.emitText(pl.lineNum.toString() + " " + pl.rawText + "\n");
      } else {
        if (startLine >= 0 || endLine >= 0) continue;
        this.emitText(pl.rawText + "\n");
      }
    }
  }

  evalLine(line: string): i32 {
    const trimmed = trimAscii(line);
    if (trimmed.length == 0) return this.status;

    // Check if numbered program line
    let i: i32 = 0;
    while (i < trimmed.length && isDigitChar(trimmed.charCodeAt(i))) i++;
    if (i > 0) {
      const lineNum = I32.parseInt(trimmed.slice(0, i));
      let body = trimmed.slice(i);
      if (body.length > 0 && (body.charCodeAt(0) == 32 || body.charCodeAt(0) == 9)) {
        body = body.slice(1);
      }
      this.insertOrDeleteLine(lineNum, body);
      this.status = STATUS_IDLE;
      return this.status;
    }

    // Immediate command / statement
    const toks = tokenizeStatementLine(trimmed);
    if (toks.length == 0 || toks[0].kind == TK_EOF) return this.status;
    const first = toks[0];
    if (first.kind == TK_KW) {
      if (first.kw == KW_NEW) {
        this.program = new Array<ProgramLine>();
        this.lineMap = new Map<i32, i32>();
        this.clearRuntime();
        this.status = STATUS_IDLE;
        return this.status;
      }
      if (first.kw == KW_RUN) {
        let start: i32 = -1;
        if (toks.length > 1 && toks[1].kind == TK_NUMBER) {
          start = <i32>toks[1].numVal;
        }
        return this.startRun(start);
      }
      if (first.kw == KW_CONT) {
        return this.contRun();
      }
      if (first.kw == KW_CLEAR) {
        this.clearRuntime();
        this.prescanProgram();
        this.status = STATUS_IDLE;
        return this.status;
      }
      if (first.kw == KW_CLS) {
        this.screenClearedFlag = 1;
        if (toks.length > 2 && toks[1].kind != TK_SEP) {
          const c = <i32>Math.trunc(this.evalExpr(toks, 1, -2).num);
          this.gfx.clear(c);
        } else if (this.gfx.active) {
          this.gfx.clear(this.gfx.bgColor);
        }
        this.status = STATUS_IDLE;
        return this.status;
      }
      if (first.kw == KW_LIST) {
        let s: i32 = -1;
        let e: i32 = -1;
        if (toks.length > 1 && toks[1].kind == TK_NUMBER) {
          s = <i32>toks[1].numVal;
          e = s;
          if (toks.length > 2 && toks[2].kind == TK_OP && toks[2].text == "-") {
            if (toks.length > 3 && toks[3].kind == TK_NUMBER) {
              e = <i32>toks[3].numVal;
            } else {
              e = 2147483647;
            }
          } else if (toks.length > 2 && toks[2].kind == TK_NUMBER && toks[2].numVal < 0.0) {
            // Lexer read "-200" as negative number
            e = <i32>(-toks[2].numVal);
          }
        }
        this.listProgramRange(s, e);
        this.status = STATUS_IDLE;
        return this.status;
      }
      if (first.kw == KW_DELETE) {
        let s: i32 = -1;
        let e: i32 = -1;
        if (toks.length > 1 && toks[1].kind == TK_NUMBER) {
          s = <i32>toks[1].numVal;
          e = s;
          if (toks.length > 2 && toks[2].kind == TK_OP && toks[2].text == "-") {
            e = toks.length > 3 && toks[3].kind == TK_NUMBER ? <i32>toks[3].numVal : 2147483647;
          } else if (toks.length > 2 && toks[2].kind == TK_NUMBER && toks[2].numVal < 0.0) {
            e = <i32>(-toks[2].numVal);
          }
        }
        if (s >= 0) {
          const kept = new Array<ProgramLine>();
          for (let k = 0; k < this.program.length; k++) {
            const ln = this.program[k].lineNum;
            if (ln < s || ln > e) kept.push(this.program[k]);
          }
          this.program = kept;
          this.rebuildIndexAndPrescan();
        }
        this.status = STATUS_IDLE;
        return this.status;
      }
      if (first.kw == KW_HELP) {
        this.emitText(
          "COMMANDS: RUN, LIST [A-B], NEW, CONT, CLEAR, CLS, CATALOG, OLD <NAME>, DELETE A-B\n"
        );
        this.status = STATUS_IDLE;
        return this.status;
      }
      if (first.kw == KW_BYE) {
        this.emitText("BYE\n");
        this.status = STATUS_HALTED;
        return this.status;
      }
    }

    // Immediate statement execution
    this.immTokens = toks;
    this.immTokIdx = 0;
    this.status = STATUS_RUNNING;
    while (this.status == STATUS_RUNNING && this.immTokens != null) {
      const im = this.immTokens!;
      if (this.immTokIdx >= im.length || im[this.immTokIdx].kind == TK_EOF) {
        this.immTokens = null;
        this.status = STATUS_IDLE;
        break;
      }
      // Execute immediate statement slice
      const savedLine = this.pcLineIdx;
      const savedTok = this.pcTokIdx;
      const startTok = this.immTokIdx;
      const endTok = this.findStmtEnd(im, startTok);
      this.pcLineIdx = -2; // sentinel for immediate mode
      this.pcTokIdx = startTok;
      this.execStatementSlice(im, startTok, endTok, -2);
      if (this.pcLineIdx >= 0) {
        // Immediate GOTO / GOSUB jumped into program!
        this.immTokens = null;
        break;
      }
      this.pcLineIdx = savedLine;
      if (this.status == STATUS_RUNNING) {
        this.immTokIdx = endTok;
        if (this.immTokIdx < im.length && im[this.immTokIdx].kind == TK_SEP) {
          this.immTokIdx++;
        }
        if (this.immTokIdx >= im.length || im[this.immTokIdx].kind == TK_EOF) {
          this.immTokens = null;
          this.status = STATUS_IDLE;
        }
      } else if (this.status == STATUS_HALTED || this.status == STATUS_STOPPED) {
        this.immTokens = null;
      }
    }
    return this.status;
  }

  // ---- Variable / Array Access Helpers ----

  getNumScalar(name: string): f64 {
    if (this.numScalars.has(name)) return this.numScalars.get(name);
    return 0.0;
  }

  setNumScalar(name: string, val: f64): void {
    const v = name.endsWith("%") ? Math.trunc(val) : val;
    this.numScalars.set(name, v);
  }

  getStrScalar(name: string): string {
    if (this.strScalars.has(name)) return this.strScalars.get(name);
    return "";
  }

  setStrScalar(name: string, val: string): void {
    this.strScalars.set(name, val);
  }

  getOrAutoNumArray(name: string, ndims: i32): NumArray {
    if (this.numArrays.has(name)) return this.numArrays.get(name);
    const dims = new Array<i32>(ndims);
    for (let i = 0; i < ndims; i++) dims[i] = 10;
    const arr = new NumArray(dims, this.optionBase);
    this.numArrays.set(name, arr);
    return arr;
  }

  getOrAutoStrArray(name: string, ndims: i32): StrArray {
    if (this.strArrays.has(name)) return this.strArrays.get(name);
    const dims = new Array<i32>(ndims);
    for (let i = 0; i < ndims; i++) dims[i] = 10;
    const arr = new StrArray(dims, this.optionBase, 0);
    this.strArrays.set(name, arr);
    return arr;
  }

  getNumArrayElem(name: string, indices: Array<i32>): f64 {
    const arr = this.getOrAutoNumArray(name, indices.length);
    // Auto-grow if single-dim or exceeds default 10 slightly? Keep strict or safe expand
    if (arr.offset(indices) < 0) {
      this.expandNumArrayIfNeeded(arr, indices);
    }
    return arr.get(indices);
  }

  setNumArrayElem(name: string, indices: Array<i32>, val: f64): void {
    const arr = this.getOrAutoNumArray(name, indices.length);
    if (arr.offset(indices) < 0) {
      this.expandNumArrayIfNeeded(arr, indices);
    }
    const v = name.endsWith("%") ? Math.trunc(val) : val;
    arr.set(indices, v);
  }

  expandNumArrayIfNeeded(arr: NumArray, indices: Array<i32>): void {
    if (indices.length != arr.dims.length) return;
    let need = false;
    const newDims = new Array<i32>(arr.dims.length);
    for (let i = 0; i < arr.dims.length; i++) {
      let d = arr.dims[i];
      if (indices[i] > d) {
        d = indices[i];
        need = true;
      }
      newDims[i] = d;
    }
    if (!need) return;
    const oldData = arr.data;
    const oldDims = arr.dims;
    const base = arr.base;
    const next = new NumArray(newDims, base);
    // Copy 1D / 2D cleanly
    if (oldDims.length == 1) {
      for (let i = base; i <= oldDims[0]; i++) {
        next.set([i], oldData[i - base]);
      }
    } else if (oldDims.length == 2) {
      for (let r = base; r <= oldDims[0]; r++) {
        for (let c = base; c <= oldDims[1]; c++) {
          const spanC = oldDims[1] - base + 1;
          next.set([r, c], oldData[(r - base) * spanC + (c - base)]);
        }
      }
    }
    arr.dims = next.dims;
    arr.data = next.data;
  }

  getStrArrayElem(name: string, indices: Array<i32>): string {
    const arr = this.getOrAutoStrArray(name, indices.length);
    if (arr.offset(indices) < 0) {
      this.expandStrArrayIfNeeded(arr, indices);
    }
    return arr.get(indices);
  }

  setStrArrayElem(name: string, indices: Array<i32>, val: string): void {
    const arr = this.getOrAutoStrArray(name, indices.length);
    if (arr.offset(indices) < 0) {
      this.expandStrArrayIfNeeded(arr, indices);
    }
    arr.set(indices, val);
  }

  expandStrArrayIfNeeded(arr: StrArray, indices: Array<i32>): void {
    if (indices.length != arr.dims.length) return;
    let need = false;
    const newDims = new Array<i32>(arr.dims.length);
    for (let i = 0; i < arr.dims.length; i++) {
      let d = arr.dims[i];
      if (indices[i] > d) {
        d = indices[i];
        need = true;
      }
      newDims[i] = d;
    }
    if (!need) return;
    const oldData = arr.data;
    const oldDims = arr.dims;
    const base = arr.base;
    const next = new StrArray(newDims, base, arr.maxLen);
    if (oldDims.length == 1) {
      for (let i = base; i <= oldDims[0]; i++) {
        next.set([i], oldData[i - base]);
      }
    } else if (oldDims.length == 2) {
      for (let r = base; r <= oldDims[0]; r++) {
        for (let c = base; c <= oldDims[1]; c++) {
          const spanC = oldDims[1] - base + 1;
          next.set([r, c], oldData[(r - base) * spanC + (c - base)]);
        }
      }
    }
    arr.dims = next.dims;
    arr.data = next.data;
  }

  // ---- Expression Parser & Evaluator ----

  curExprTok(): Token {
    if (this.exprPos < this.exprTokens.length) {
      return this.exprTokens[this.exprPos];
    }
    return new Token(TK_EOF, KW_NONE, "", 0.0, 0);
  }

  evalExpr(tokens: Array<Token>, startPos: i32, lineIdx: i32): Value {
    this.exprTokens = tokens;
    this.exprPos = startPos;
    this.exprLineIdx = lineIdx;
    return this.parseEqvImp();
  }

  parseEqvImp(): Value {
    let left = this.parseXor();
    while (true) {
      const t = this.curExprTok();
      if (t.kind == TK_KW && (t.kw == KW_IMP || t.kw == KW_EQV)) {
        this.exprPos++;
        const right = this.parseXor();
        const a: i64 = <i64>Math.trunc(left.num);
        const b: i64 = <i64>Math.trunc(right.num);
        const res: i64 = t.kw == KW_IMP ? (~a) | b : ~(a ^ b);
        left = Value.fromNum(<f64>res);
      } else {
        break;
      }
    }
    return left;
  }

  parseXor(): Value {
    let left = this.parseOr();
    while (true) {
      const t = this.curExprTok();
      if (t.kind == TK_KW && t.kw == KW_XOR) {
        this.exprPos++;
        const right = this.parseOr();
        const a: i64 = <i64>Math.trunc(left.num);
        const b: i64 = <i64>Math.trunc(right.num);
        left = Value.fromNum(<f64>(a ^ b));
      } else {
        break;
      }
    }
    return left;
  }

  parseOr(): Value {
    let left = this.parseAnd();
    while (true) {
      const t = this.curExprTok();
      if (t.kind == TK_KW && t.kw == KW_OR) {
        this.exprPos++;
        const right = this.parseAnd();
        const a: i64 = <i64>Math.trunc(left.num);
        const b: i64 = <i64>Math.trunc(right.num);
        if ((a == 0 || a == -1) && (b == 0 || b == -1)) {
          left = Value.fromNum((a != 0 || b != 0) ? -1.0 : 0.0);
        } else {
          left = Value.fromNum(<f64>(a | b));
        }
      } else {
        break;
      }
    }
    return left;
  }

  parseAnd(): Value {
    let left = this.parseNot();
    while (true) {
      const t = this.curExprTok();
      if (t.kind == TK_KW && t.kw == KW_AND) {
        this.exprPos++;
        const right = this.parseNot();
        const a: i64 = <i64>Math.trunc(left.num);
        const b: i64 = <i64>Math.trunc(right.num);
        if ((a == 0 || a == -1) && (b == 0 || b == -1)) {
          left = Value.fromNum((a != 0 && b != 0) ? -1.0 : 0.0);
        } else {
          left = Value.fromNum(<f64>(a & b));
        }
      } else {
        break;
      }
    }
    return left;
  }

  parseNot(): Value {
    const t = this.curExprTok();
    if (t.kind == TK_KW && t.kw == KW_NOT) {
      this.exprPos++;
      const v = this.parseNot();
      const a: i64 = <i64>Math.trunc(v.num);
      return Value.fromNum(<f64>(~a));
    }
    return this.parseRel();
  }

  parseRel(): Value {
    let left = this.parseAdd();
    while (true) {
      const t = this.curExprTok();
      if (
        t.kind == TK_OP &&
        (t.text == "=" ||
          t.text == "<>" ||
          t.text == "<" ||
          t.text == ">" ||
          t.text == "<=" ||
          t.text == ">=")
      ) {
        const op = t.text;
        this.exprPos++;
        const right = this.parseAdd();
        let cmp: i32 = 0;
        if (left.isStr && right.isStr) {
          if (left.str < right.str) cmp = -1;
          else if (left.str > right.str) cmp = 1;
          else cmp = 0;
        } else if (left.isStr != right.isStr) {
          // Graceful comparison if vintage code mixes string/number (e.g. hang.bas U$(Q)=1)
          const ls = left.isStr ? left.str : formatBasicNumber(left.num);
          const rs = right.isStr ? right.str : formatBasicNumber(right.num);
          if (ls < rs) cmp = -1;
          else if (ls > rs) cmp = 1;
          else cmp = 0;
        } else {
          if (left.num < right.num) cmp = -1;
          else if (left.num > right.num) cmp = 1;
          else cmp = 0;
        }
        let cond = false;
        if (op == "=") cond = cmp == 0;
        else if (op == "<>") cond = cmp != 0;
        else if (op == "<") cond = cmp < 0;
        else if (op == ">") cond = cmp > 0;
        else if (op == "<=") cond = cmp <= 0;
        else if (op == ">=") cond = cmp >= 0;
        left = Value.fromNum(cond ? -1.0 : 0.0);
      } else {
        break;
      }
    }
    return left;
  }

  parseAdd(): Value {
    let left = this.parseMul();
    while (true) {
      const t = this.curExprTok();
      if (t.kind == TK_OP && (t.text == "+" || t.text == "-" || t.text == "&")) {
        const op = t.text;
        this.exprPos++;
        const right = this.parseMul();
        if (op == "+" && (left.isStr || right.isStr)) {
          const ls = left.isStr ? left.str : formatBasicNumber(left.num);
          const rs = right.isStr ? right.str : formatBasicNumber(right.num);
          left = Value.fromStr(ls + rs);
        } else if (op == "&") {
          const ls = left.isStr ? left.str : formatBasicNumber(left.num);
          const rs = right.isStr ? right.str : formatBasicNumber(right.num);
          left = Value.fromStr(ls + rs);
        } else if (op == "+") {
          left = Value.fromNum(left.num + right.num);
        } else {
          left = Value.fromNum(left.num - right.num);
        }
      } else if (t.kind == TK_KW && (t.kw == KW_MIN || t.kw == KW_MAX)) {
        const isMin = t.kw == KW_MIN;
        this.exprPos++;
        const right = this.parseMul();
        left = Value.fromNum(
          isMin
            ? left.num < right.num
              ? left.num
              : right.num
            : left.num > right.num
            ? left.num
            : right.num
        );
      } else {
        break;
      }
    }
    return left;
  }

  parseMul(): Value {
    let left = this.parseUnary();
    while (true) {
      const t = this.curExprTok();
      if (t.kind == TK_OP && (t.text == "*" || t.text == "/")) {
        const op = t.text;
        this.exprPos++;
        const right = this.parseUnary();
        if (op == "*") {
          left = Value.fromNum(left.num * right.num);
        } else {
          if (right.num == 0.0) {
            left = Value.fromNum(0.0);
          } else {
            left = Value.fromNum(left.num / right.num);
          }
        }
      } else if (t.kind == TK_KW && t.kw == KW_MOD) {
        this.exprPos++;
        const right = this.parseUnary();
        if (right.num == 0.0) {
          left = Value.fromNum(0.0);
        } else {
          left = Value.fromNum(left.num % right.num);
        }
      } else {
        break;
      }
    }
    return left;
  }

  parseUnary(): Value {
    const t = this.curExprTok();
    if (t.kind == TK_OP && (t.text == "+" || t.text == "-")) {
      const neg = t.text == "-";
      this.exprPos++;
      const v = this.parseUnary();
      return Value.fromNum(neg ? -v.num : v.num);
    }
    return this.parsePower();
  }

  parsePower(): Value {
    const base = this.parsePrimary();
    const t = this.curExprTok();
    if (t.kind == TK_OP && t.text == "^") {
      this.exprPos++;
      // Allow unary +/- on exponent: 2^-3 == 2^(-3)
      const exp = this.parseUnary();
      return Value.fromNum(Math.pow(base.num, exp.num));
    }
    return base;
  }

  parsePrimary(): Value {
    const t = this.curExprTok();
    if (t.kind == TK_NUMBER || t.kind == TK_CHAR_LIT) {
      this.exprPos++;
      return Value.fromNum(t.numVal);
    }
    if (t.kind == TK_STRING) {
      this.exprPos++;
      return Value.fromStr(t.text);
    }
    if (t.kind == TK_LPAREN) {
      this.exprPos++;
      const v = this.parseEqvImp();
      if (this.curExprTok().kind == TK_RPAREN) this.exprPos++;
      return v;
    }
    if (t.kind == TK_IDENT) {
      const name = t.text;
      this.exprPos++;

      // Special case: RND without parentheses
      if (name == "RND") {
        if (this.curExprTok().kind == TK_LPAREN) {
          this.exprPos++;
          let hasArg = false;
          let arg: f64 = 0.0;
          if (this.curExprTok().kind != TK_RPAREN) {
            arg = this.parseEqvImp().num;
            hasArg = true;
          }
          if (this.curExprTok().kind == TK_RPAREN) this.exprPos++;
          return Value.fromNum(basicRnd(this.rng, hasArg, arg));
        }
        return Value.fromNum(basicRnd(this.rng, false, 0.0));
      }

      if (name == "PI" && this.curExprTok().kind != TK_LPAREN) {
        return Value.fromNum(Math.PI);
      }
      if (name == "DET" && this.curExprTok().kind != TK_LPAREN) {
        return Value.fromNum(this.lastDet);
      }
      if (name == "NUM" && this.curExprTok().kind != TK_LPAREN) {
        return Value.fromNum(<f64>this.lastMatNum);
      }
      if (name == "NUM2" && this.curExprTok().kind != TK_LPAREN) {
        return Value.fromNum(<f64>this.lastMatNum2);
      }
      if (name == "ERR" && this.curExprTok().kind != TK_LPAREN) {
        return Value.fromNum(<f64>this.lastErrCode);
      }
      if (name == "ERL" && this.curExprTok().kind != TK_LPAREN) {
        return Value.fromNum(<f64>this.lastErrLine);
      }
      if (name == "FRE" && this.curExprTok().kind != TK_LPAREN) {
        return Value.fromNum(65536.0);
      }
      if ((name == "TIME" || name == "TIM") && this.curExprTok().kind != TK_LPAREN) {
        return Value.fromNum(Math.floor(hostTimeMs() / 1000.0) % 86400.0);
      }
      if (name == "RAYX" && this.curExprTok().kind != TK_LPAREN && !this.numScalars.has(name)) {
        return Value.fromNum(this.phys.lastRayX);
      }
      if (name == "RAYY" && this.curExprTok().kind != TK_LPAREN && !this.numScalars.has(name)) {
        return Value.fromNum(this.phys.lastRayY);
      }
      if (name == "RAYDIST" && this.curExprTok().kind != TK_LPAREN && !this.numScalars.has(name)) {
        return Value.fromNum(this.phys.lastRayDist);
      }
      if (name == "PHYSCOUNT" && this.curExprTok().kind != TK_LPAREN && !this.numScalars.has(name)) {
        return Value.fromNum(<f64>this.phys.getActiveCount());
      }
      if (name == "GFXW" && this.curExprTok().kind != TK_LPAREN && !this.numScalars.has(name)) {
        return Value.fromNum(<f64>this.gfx.width);
      }
      if (name == "GFXH" && this.curExprTok().kind != TK_LPAREN && !this.numScalars.has(name)) {
        return Value.fromNum(<f64>this.gfx.height);
      }
      if (name == "TIME$" || name == "CLK$") {
        if (this.curExprTok().kind == TK_LPAREN) {
          this.exprPos++;
          if (this.curExprTok().kind != TK_RPAREN) this.parseEqvImp();
          if (this.curExprTok().kind == TK_RPAREN) this.exprPos++;
        }
        const totalSec = <i32>(Math.floor(hostTimeMs() / 1000.0) % 86400.0);
        const hh = totalSec / 3600;
        const mm = (totalSec % 3600) / 60;
        const ss = totalSec % 60;
        const hStr = (hh < 10 ? "0" : "") + hh.toString();
        const mStr = (mm < 10 ? "0" : "") + mm.toString();
        const sStr = (ss < 10 ? "0" : "") + ss.toString();
        return Value.fromStr(hStr + ":" + mStr + ":" + sStr);
      }
      if (name == "DATE$" || name == "DAT$") {
        return Value.fromStr("03-DEC-75");
      }
      if (name == "INKEY$" && this.curExprTok().kind != TK_LPAREN) {
        if (this.keyQueue.length == 0) {
          return Value.fromStr("");
        }
        const k = this.keyQueue.shift();
        return Value.fromStr(String.fromCharCode(k));
      }

      // Check Dartmouth unquoted ASC(SOH) / ASC(N) BEFORE evaluating arg as variable
      if (name == "ASC" || name == "ASCII") {
        if (this.curExprTok().kind == TK_LPAREN) {
          this.exprPos++;
          const argTok = this.curExprTok();
          const nextTok =
            this.exprPos + 1 < this.exprTokens.length
              ? this.exprTokens[this.exprPos + 1]
              : new Token(TK_EOF, KW_NONE, "", 0.0, 0);
          if (
            argTok.kind == TK_IDENT &&
            nextTok.kind == TK_RPAREN &&
            !argTok.text.endsWith("$") &&
            !this.strScalars.has(argTok.text)
          ) {
            this.exprPos += 2;
            return Value.fromNum(<f64>dartmouthAscMnemonic(argTok.text));
          }
          const v = this.parseEqvImp();
          if (this.curExprTok().kind == TK_RPAREN) this.exprPos++;
          const s = v.isStr ? v.str : formatBasicNumber(v.num);
          return Value.fromNum(<f64>basicAsc(s));
        }
      }

      // Call with (...) or [...]
      const next = this.curExprTok();
      if (next.kind == TK_LPAREN || next.kind == TK_LBRACK) {
        const isBracket = next.kind == TK_LBRACK;
        const closeKind = isBracket ? TK_RBRACK : TK_RPAREN;
        this.exprPos++;
        const args = new Array<Value>();
        if (this.curExprTok().kind != closeKind) {
          while (this.curExprTok().kind != TK_EOF && this.curExprTok().kind != closeKind) {
            const prevPos = this.exprPos;
            args.push(this.parseEqvImp());
            if (this.exprPos <= prevPos) this.exprPos = prevPos + 1;
            if (this.curExprTok().kind == TK_COMMA) {
              this.exprPos++;
              continue;
            }
            break;
          }
        }
        if (this.curExprTok().kind == closeKind) this.exprPos++;

        // Builtin functions
        if (!isBracket) {
          const builtinRes = this.evalBuiltinFunc(name, args);
          if (builtinRes != null) return builtinRes;

          // User-defined DEF FN...
          if (name.startsWith("FN")) {
            return this.evalUserFnCall(name, args);
          }
        }

        // String array or HP string slice A$[i,j]
        if (name.endsWith("$")) {
          if (
            isBracket ||
            (!this.strArrays.has(name) && this.strScalars.has(name))
          ) {
            const baseStr = this.getStrScalar(name);
            const i1 = args.length >= 1 ? <i32>args[0].num : 1;
            if (args.length >= 2) {
              const i2 = <i32>args[1].num;
              return Value.fromStr(basicSeg(baseStr, i1, i2));
            }
            return Value.fromStr(basicRight(baseStr, i1));
          }
          const indices = new Array<i32>(args.length);
          for (let i = 0; i < args.length; i++) indices[i] = <i32>Math.trunc(args[i].num);
          // EduSystem LINPUT A$(0) returns length when accessed at index 0 in numeric context?
          // Return string value; Value holds num = length if index 0 and linPutLengths has it!
          if (indices.length == 1 && indices[0] == 0 && this.linPutLengths.has(name)) {
            const lenVal = <f64>this.linPutLengths.get(name);
            const sVal = this.getStrArrayElem(name, indices);
            return new Value(false, lenVal, sVal);
          }
          return Value.fromStr(this.getStrArrayElem(name, indices));
        }

        // Numeric array element
        const indices = new Array<i32>(args.length);
        for (let i = 0; i < args.length; i++) indices[i] = <i32>Math.trunc(args[i].num);
        return Value.fromNum(this.getNumArrayElem(name, indices));
      }

      // 0-arg user FN call (e.g. `FNR` in mnoply.bas line 9!)
      if (name.startsWith("FN") && (this.userFns.has(name) || this.hasAltFn(name))) {
        return this.evalUserFnCall(name, new Array<Value>());
      }

      // Scalar variable
      if (name.endsWith("$")) {
        return Value.fromStr(this.getStrScalar(name));
      }
      return Value.fromNum(this.getNumScalar(name));
    }

    return Value.fromNum(0.0);
  }

  hasAltFn(name: string): bool {
    const alt = name.endsWith("$") ? name.slice(0, name.length - 1) : name + "$";
    return this.userFns.has(alt);
  }

  evalBuiltinFunc(name: string, args: Array<Value>): Value | null {
    const a0: f64 = args.length >= 1 ? args[0].num : 0.0;
    const a1: f64 = args.length >= 2 ? args[1].num : 0.0;
    const s0: string = args.length >= 1 ? (args[0].isStr ? args[0].str : formatBasicNumber(args[0].num)) : "";
    const s1: string = args.length >= 2 ? (args[1].isStr ? args[1].str : formatBasicNumber(args[1].num)) : "";

    if (name == "INT") return Value.fromNum(Math.floor(a0));
    if (name == "FIX") return Value.fromNum(Math.trunc(a0));
    if (name == "ABS") return Value.fromNum(Math.abs(a0));
    if (name == "SGN") return Value.fromNum(a0 > 0.0 ? 1.0 : a0 < 0.0 ? -1.0 : 0.0);
    if (name == "SQR") return Value.fromNum(a0 < 0.0 ? 0.0 : Math.sqrt(a0));
    if (name == "SIN") return Value.fromNum(Math.sin(a0));
    if (name == "COS") return Value.fromNum(Math.cos(a0));
    if (name == "TAN") return Value.fromNum(Math.tan(a0));
    if (name == "COT") {
      const sn = Math.sin(a0);
      return Value.fromNum(sn == 0.0 ? 0.0 : Math.cos(a0) / sn);
    }
    if (name == "ATN") return Value.fromNum(Math.atan(a0));
    if (name == "EXP") return Value.fromNum(Math.exp(a0));
    if (name == "LOG") return Value.fromNum(a0 <= 0.0 ? 0.0 : Math.log(a0));
    if (name == "CLG" || name == "LOG10") return Value.fromNum(a0 <= 0.0 ? 0.0 : Math.log10(a0));
    if (name == "PEEK") return Value.fromNum(0.0);
    if (name == "POINT" && !this.numArrays.has("POINT")) {
      return Value.fromNum(<f64>this.gfx.getPixel(<i32>Math.trunc(a0), <i32>Math.trunc(a1)));
    }
    if (name == "PHYSX" && !this.numArrays.has("PHYSX")) {
      return Value.fromNum(this.phys.getX(<i32>Math.trunc(a0)));
    }
    if (name == "PHYSY" && !this.numArrays.has("PHYSY")) {
      return Value.fromNum(this.phys.getY(<i32>Math.trunc(a0)));
    }
    if (name == "PHYSVX" && !this.numArrays.has("PHYSVX")) {
      return Value.fromNum(this.phys.getVx(<i32>Math.trunc(a0)));
    }
    if (name == "PHYSVY" && !this.numArrays.has("PHYSVY")) {
      return Value.fromNum(this.phys.getVy(<i32>Math.trunc(a0)));
    }
    if (name == "PHYSGND" && !this.numArrays.has("PHYSGND")) {
      return Value.fromNum(this.phys.isGrounded(<i32>Math.trunc(a0)) ? -1.0 : 0.0);
    }
    if (name == "PHYSTAG" && !this.numArrays.has("PHYSTAG")) {
      return Value.fromNum(<f64>this.phys.getTag(<i32>Math.trunc(a0)));
    }
    if (name == "PHYSCOUNT" && !this.numArrays.has("PHYSCOUNT")) {
      return Value.fromNum(<f64>this.phys.getActiveCount());
    }
    if (name == "GFXW" && !this.numArrays.has("GFXW")) {
      return Value.fromNum(<f64>this.gfx.width);
    }
    if (name == "GFXH" && !this.numArrays.has("GFXH")) {
      return Value.fromNum(<f64>this.gfx.height);
    }
    if (name == "PHYSHIT" && !this.numArrays.has("PHYSHIT")) {
      if (args.length >= 2) {
        return Value.fromNum(
          this.phys.didHitPair(<i32>Math.trunc(a0), <i32>Math.trunc(a1)) ? -1.0 : 0.0
        );
      }
      return Value.fromNum(<f64>this.phys.getLastHit(<i32>Math.trunc(a0)));
    }
    if (name == "PHYSRAY" && !this.numArrays.has("PHYSRAY")) {
      const rx1 = args.length >= 3 ? args[2].num : a0;
      const ry1 = args.length >= 4 ? args[3].num : a1;
      return Value.fromNum(<f64>this.phys.raycast(a0, a1, rx1, ry1));
    }
    if (name == "RAYX" && !this.numArrays.has("RAYX")) {
      return Value.fromNum(this.phys.lastRayX);
    }
    if (name == "RAYY" && !this.numArrays.has("RAYY")) {
      return Value.fromNum(this.phys.lastRayY);
    }
    if (name == "RAYDIST" && !this.numArrays.has("RAYDIST")) {
      return Value.fromNum(this.phys.lastRayDist);
    }
    if (name == "PHYSANG" && !this.numArrays.has("PHYSANG")) {
      return Value.fromNum(this.phys.getAngleDeg(<i32>Math.trunc(a0)));
    }
    if (
      (name == "PHYSOMEGA" && !this.numArrays.has("PHYSOMEGA")) ||
      (name == "PHYSANGVEL" && !this.numArrays.has("PHYSANGVEL"))
    ) {
      return Value.fromNum(this.phys.getOmegaDeg(<i32>Math.trunc(a0)));
    }
    if (name == "FRE") return Value.fromNum(65536.0);
    if (name == "TIME" || name == "TIM") return Value.fromNum(Math.floor(hostTimeMs() / 1000.0) % 86400.0);
    if (name == "LEN") return Value.fromNum(<f64>s0.length);
    if (name == "VAL") return Value.fromNum(basicVal(s0));

    if (name == "MIN") {
      if (args.length == 0) return Value.fromNum(0.0);
      let m = args[0].num;
      for (let i = 1; i < args.length; i++) if (args[i].num < m) m = args[i].num;
      return Value.fromNum(m);
    }
    if (name == "MAX") {
      if (args.length == 0) return Value.fromNum(0.0);
      let m = args[0].num;
      for (let i = 1; i < args.length; i++) if (args[i].num > m) m = args[i].num;
      return Value.fromNum(m);
    }
    if (name == "MOD") {
      return Value.fromNum(a1 == 0.0 ? 0.0 : a0 % a1);
    }

    if (name == "CHR$" || name == "CHR") return Value.fromStr(basicChr(<i32>Math.trunc(a0)));
    if (name == "STR$" || name == "STR") return Value.fromStr(basicStr(a0));
    if (name == "NUM$") return Value.fromStr(basicNumDollar(a0));
    if (name == "NUM1$") return Value.fromStr(basicNum1Dollar(a0));
    if (name == "SPACE$" || name == "SPACE") return Value.fromStr(basicSpace(<i32>Math.trunc(a0)));
    if (name == "STRING$" || name == "STRING") {
      const code = args.length >= 2 ? (args[1].isStr ? (args[1].str.length > 0 ? args[1].str.charCodeAt(0) : 32) : <i32>Math.trunc(args[1].num)) : 32;
      return Value.fromStr(basicStringRepeat(<i32>Math.trunc(a0), code));
    }
    if (name == "LEFT$" || name == "LEFT") return Value.fromStr(basicLeft(s0, <i32>Math.trunc(a1)));
    if (name == "RIGHT$" || name == "RIGHT") return Value.fromStr(basicRight(s0, <i32>Math.trunc(a1)));
    if (name == "MID$" || name == "MID") {
      const hasLen = args.length >= 3;
      const len = hasLen ? <i32>Math.trunc(args[2].num) : 0;
      return Value.fromStr(basicMid(s0, <i32>Math.trunc(a1), hasLen, len));
    }
    if (name == "SEG$" || name == "SEG") {
      const p2 = args.length >= 3 ? <i32>Math.trunc(args[2].num) : s0.length;
      return Value.fromStr(basicSeg(s0, <i32>Math.trunc(a1), p2));
    }
    if (name == "INSTR") {
      if (args.length >= 3) {
        const s2 = args[2].isStr ? args[2].str : formatBasicNumber(args[2].num);
        return Value.fromNum(<f64>basicInstr(<i32>Math.trunc(a0), s1, s2));
      }
      return Value.fromNum(<f64>basicInstr(1, s0, s1));
    }
    if (name == "POS") {
      if (args.length >= 3) {
        return Value.fromNum(<f64>basicInstr(<i32>Math.trunc(args[2].num), s0, s1));
      }
      if (args.length == 2) {
        return Value.fromNum(<f64>basicInstr(1, s0, s1));
      }
      return Value.fromNum(<f64>this.printCol);
    }
    if (name == "CVT$$") {
      return Value.fromStr(basicCvt(s0, <i32>Math.trunc(a1)));
    }
    if (name == "XLATE") {
      return Value.fromStr(s0);
    }
    if (name == "SYS") {
      return Value.fromStr("");
    }
    return null;
  }

  pushFnFrame(fn: FnDef, args: Array<Value>, retLine: i32, retTok: i32): FnCallFrame {
    const frame = new FnCallFrame(fn.name, fn.isStr, retLine, retTok);
    // Save existing self variable value
    if (fn.isStr) {
      if (this.strScalars.has(fn.name)) {
        frame.savedSelfHasStr = true;
        frame.savedSelfStr = this.strScalars.get(fn.name);
      }
      this.strScalars.set(fn.name, "");
    } else {
      if (this.numScalars.has(fn.name)) {
        frame.savedSelfHasNum = true;
        frame.savedSelfNum = this.numScalars.get(fn.name);
      }
      this.numScalars.set(fn.name, 0.0);
    }
    // Save and bind parameters
    for (let i = 0; i < fn.params.length; i++) {
      const pname = fn.params[i];
      frame.paramNames.push(pname);
      if (pname.endsWith("$")) {
        const had = this.strScalars.has(pname);
        frame.savedHasStr.push(had);
        frame.savedStrs.push(had ? this.strScalars.get(pname) : "");
        frame.savedHasNum.push(false);
        frame.savedNums.push(0.0);
        const argVal = i < args.length ? (args[i].isStr ? args[i].str : formatBasicNumber(args[i].num)) : "";
        this.strScalars.set(pname, argVal);
      } else {
        const had = this.numScalars.has(pname);
        frame.savedHasNum.push(had);
        frame.savedNums.push(had ? this.numScalars.get(pname) : 0.0);
        frame.savedHasStr.push(false);
        frame.savedStrs.push("");
        const argVal = i < args.length ? args[i].num : 0.0;
        this.setNumScalar(pname, argVal);
      }
    }
    this.fnStack.push(frame);
    return frame;
  }

  popFnFrame(): Value {
    const frame = this.fnStack.pop();
    const res = frame.isStr
      ? Value.fromStr(this.getStrScalar(frame.fnName))
      : Value.fromNum(this.getNumScalar(frame.fnName));

    // Restore self var
    if (frame.isStr) {
      if (frame.savedSelfHasStr) this.strScalars.set(frame.fnName, frame.savedSelfStr);
      else this.strScalars.delete(frame.fnName);
    } else {
      if (frame.savedSelfHasNum) this.numScalars.set(frame.fnName, frame.savedSelfNum);
      else this.numScalars.delete(frame.fnName);
    }
    // Restore params
    for (let i = 0; i < frame.paramNames.length; i++) {
      const pname = frame.paramNames[i];
      if (pname.endsWith("$")) {
        if (frame.savedHasStr[i]) this.strScalars.set(pname, frame.savedStrs[i]);
        else this.strScalars.delete(pname);
      } else {
        if (frame.savedHasNum[i]) this.numScalars.set(pname, frame.savedNums[i]);
        else this.numScalars.delete(pname);
      }
    }
    return res;
  }

  evalUserFnCall(name: string, args: Array<Value>): Value {
    let key = name;
    if (!this.userFns.has(key)) {
      const alt = name.endsWith("$") ? name.slice(0, name.length - 1) : name + "$";
      if (this.userFns.has(alt)) key = alt;
      else return name.endsWith("$") ? Value.fromStr("") : Value.fromNum(0.0);
    }
    const fn = this.userFns.get(key);

    // Save expr state because single-line or multi-line body uses expr evaluator
    const savedTokens = this.exprTokens;
    const savedPos = this.exprPos;
    const savedLineIdx = this.exprLineIdx;

    if (!fn.isMultiLine) {
      this.pushFnFrame(fn, args, -1, 0);
      const bodyToks = this.program[fn.bodyLineIdx].tokens;
      const val = this.evalExpr(bodyToks, fn.bodyTokIdx, fn.bodyLineIdx);
      this.popFnFrame();
      this.exprTokens = savedTokens;
      this.exprPos = savedPos;
      this.exprLineIdx = savedLineIdx;
      return val;
    }

    // Multi-line FN inside an expression: run synchronously up to FNEND
    const baseDepth = this.fnStack.length;
    this.pushFnFrame(fn, args, -1, 0);
    const savedPcLine = this.pcLineIdx;
    const savedPcTok = this.pcTokIdx;
    const savedModLen = this.modLoops.length;

    this.pcLineIdx = fn.bodyLineIdx;
    this.pcTokIdx = fn.bodyTokIdx;
    let ops: i32 = 0;
    let fnResult = fn.isStr ? Value.fromStr("") : Value.fromNum(0.0);

    while (this.status == STATUS_RUNNING && this.fnStack.length > baseDepth && ops < 200000) {
      ops++;
      if (this.pcLineIdx < 0 || this.pcLineIdx >= this.program.length) break;
      const lineToks = this.program[this.pcLineIdx].tokens;
      if (this.pcTokIdx >= lineToks.length || lineToks[this.pcTokIdx].kind == TK_EOF) {
        this.pcLineIdx++;
        this.pcTokIdx = 0;
        continue;
      }
      if (lineToks[this.pcTokIdx].kind == TK_SEP) {
        this.pcTokIdx++;
        continue;
      }
      if (lineToks[this.pcTokIdx].kind == TK_KW && lineToks[this.pcTokIdx].kw == KW_FNEND) {
        fnResult = this.popFnFrame();
        break;
      }
      this.execSingleStepOnLine(this.pcLineIdx);
    }

    while (this.modLoops.length > savedModLen) this.modLoops.pop();
    if (this.fnStack.length > baseDepth) {
      while (this.fnStack.length > baseDepth) {
        fnResult = this.popFnFrame();
      }
    }
    this.pcLineIdx = savedPcLine;
    this.pcTokIdx = savedPcTok;
    this.exprTokens = savedTokens;
    this.exprPos = savedPos;
    this.exprLineIdx = savedLineIdx;
    return fnResult;
  }

  // ---- Statement Scanning & Execution ----

  findStmtEnd(toks: Array<Token>, start: i32): i32 {
    let i = start;
    while (i < toks.length) {
      const t = toks[i];
      if (t.kind == TK_EOF || t.kind == TK_SEP) break;
      if (t.kind == TK_KW && t.kw == KW_ELSE) break;
      i++;
    }
    return i;
  }

  step(maxOps: i32): i32 {
    if (this.status != STATUS_RUNNING) return this.status;
    let ops: i32 = 0;
    while (this.status == STATUS_RUNNING && ops < maxOps) {
      if (this.outBuf.length >= 65536) break;
      if (this.pcLineIdx < 0 || this.pcLineIdx >= this.program.length) {
        this.status = STATUS_HALTED;
        break;
      }
      this.execSingleStepOnLine(this.pcLineIdx);
      ops++;
    }
    return this.status;
  }

  execSingleStepOnLine(lineIdx: i32): void {
    const pl = this.program[lineIdx];
    const toks = pl.tokens;
    if (this.pcTokIdx >= toks.length || toks[this.pcTokIdx].kind == TK_EOF) {
      this.pcLineIdx++;
      this.pcTokIdx = 0;
      return;
    }
    if (toks[this.pcTokIdx].kind == TK_SEP) {
      this.pcTokIdx++;
      return;
    }

    // If inside an active modifier loop on this statement, check if we are executing
    // the base statement or resuming after it
    const stmtStart = this.pcTokIdx;
    const stmtEnd = this.findStmtEnd(toks, stmtStart);

    // Check for trailing statement modifiers ONLY if statement itself isn't IF/FOR/WHILE/UNTIL/DEF/REM/DATA/IMAGE
    const first = toks[stmtStart];
    const allowMod =
      !(
        first.kind == TK_KW &&
        (first.kw == KW_IF ||
          first.kw == KW_FOR ||
          first.kw == KW_WHILE ||
          first.kw == KW_UNTIL ||
          first.kw == KW_DEF ||
          first.kw == KW_REM ||
          first.kw == KW_DATA ||
          first.kw == KW_IMAGE ||
          first.kw == KW_OPEN ||
          first.kw == KW_DIM ||
          first.kw == KW_MAT ||
          first.kw == KW_CHANGE ||
          first.kw == KW_ON)
      );

    if (allowMod) {
      const modIdx = this.findRightmostModifier(toks, stmtStart, stmtEnd);
      if (modIdx > stmtStart) {
        this.execModifiedStatement(lineIdx, toks, stmtStart, modIdx, stmtEnd);
        return;
      }
    }

    // Advance default PC past this statement BEFORE executing (control flow may overwrite PC)
    let nextTok = stmtEnd;
    let nextLine = lineIdx;
    if (nextTok < toks.length && toks[nextTok].kind == TK_SEP) {
      nextTok++;
    } else if (nextTok >= toks.length || toks[nextTok].kind == TK_EOF) {
      nextLine = lineIdx + 1;
      nextTok = 0;
    } else if (toks[nextTok].kind == TK_KW && toks[nextTok].kw == KW_ELSE) {
      // Finished THEN branch before ELSE -> skip remainder of line!
      nextLine = lineIdx + 1;
      nextTok = 0;
    }

    this.pcLineIdx = nextLine;
    this.pcTokIdx = nextTok;

    this.execStatementSlice(toks, stmtStart, stmtEnd, lineIdx);

    // Check if an active modLoop owns the statement we just finished (if we didn't jump or yield)
    if (this.status == STATUS_RUNNING) {
      this.advanceTopModLoopIfReady(lineIdx, stmtStart);
    }
  }

  findRightmostModifier(toks: Array<Token>, start: i32, end: i32): i32 {
    let depth: i32 = 0;
    let found: i32 = -1;
    for (let i = start + 1; i < end; i++) {
      const t = toks[i];
      if (t.kind == TK_LPAREN || t.kind == TK_LBRACK) {
        depth++;
      } else if (t.kind == TK_RPAREN || t.kind == TK_RBRACK) {
        if (depth > 0) depth--;
      } else if (depth == 0 && t.kind == TK_KW) {
        if (
          t.kw == KW_IF ||
          t.kw == KW_UNLESS ||
          t.kw == KW_WHILE ||
          t.kw == KW_UNTIL
        ) {
          found = i;
        } else if (t.kw == KW_FOR) {
          if (
            i + 1 < end &&
            toks[i + 1].kind == TK_KW &&
            (toks[i + 1].kw == KW_INPUT || toks[i + 1].kw == KW_OUTPUT)
          ) {
            continue;
          }
          found = i;
        }
      }
    }
    return found;
  }

  execModifiedStatement(
    lineIdx: i32,
    toks: Array<Token>,
    stmtStart: i32,
    modIdx: i32,
    stmtEnd: i32
  ): void {
    const modTok = toks[modIdx];

    // Check if top modLoop already owns this exact modifier
    if (this.modLoops.length > 0) {
      const top = this.modLoops[this.modLoops.length - 1];
      if (top.active && top.lineIdx == lineIdx && top.modTokIdx == modIdx) {
        // Run inner slice [stmtStart .. modIdx]
        const innerMod = this.findRightmostModifier(toks, stmtStart, modIdx);
        if (innerMod > stmtStart) {
          this.execModifiedStatement(lineIdx, toks, stmtStart, innerMod, modIdx);
        } else {
          this.pcLineIdx = lineIdx;
          this.pcTokIdx = modIdx; // after inner finishes, advanceTopModLoopIfReady will fire
          this.execStatementSlice(toks, stmtStart, modIdx, lineIdx);
        }
        if (this.status == STATUS_RUNNING) {
          this.advanceTopModLoopIfReady(lineIdx, modIdx);
        }
        return;
      }
    }

    // Compute resume position after the full statement
    let afterLine = lineIdx;
    let afterTok = stmtEnd;
    if (afterTok < toks.length && toks[afterTok].kind == TK_SEP) {
      afterTok++;
    } else {
      afterLine = lineIdx + 1;
      afterTok = 0;
    }

    if (modTok.kw == KW_IF || modTok.kw == KW_UNLESS) {
      const condVal = this.evalExpr(toks, modIdx + 1, lineIdx).num;
      const take = modTok.kw == KW_IF ? condVal != 0.0 : condVal == 0.0;
      const inOuterMod =
        this.modLoops.length > 0 &&
        this.modLoops[this.modLoops.length - 1].lineIdx == lineIdx;
      const nextL = inOuterMod ? lineIdx : afterLine;
      const nextT = inOuterMod ? stmtEnd : afterTok;
      if (!take) {
        this.pcLineIdx = nextL;
        this.pcTokIdx = nextT;
        return;
      }
      // Execute inner slice [stmtStart .. modIdx]
      const innerMod = this.findRightmostModifier(toks, stmtStart, modIdx);
      if (innerMod > stmtStart) {
        this.execModifiedStatement(lineIdx, toks, stmtStart, innerMod, modIdx);
      } else {
        this.pcLineIdx = nextL;
        this.pcTokIdx = nextT;
        this.execStatementSlice(toks, stmtStart, modIdx, lineIdx);
      }
      return;
    }

    if (modTok.kw == KW_FOR) {
      let p = modIdx + 1;
      if (p >= stmtEnd || toks[p].kind != TK_IDENT) {
        this.setError(2, "SYNTAX ERROR IN FOR MODIFIER", lineIdx, modIdx);
        return;
      }
      const varName = toks[p].text;
      p++;
      if (p < stmtEnd && toks[p].kind == TK_OP && toks[p].text == "=") p++;
      const startVal = this.evalExpr(toks, p, lineIdx).num;
      p = this.exprPos;
      if (p >= stmtEnd || toks[p].kind != TK_KW || toks[p].kw != KW_TO) {
        this.setError(2, "EXPECTED TO IN FOR MODIFIER", lineIdx, p);
        return;
      }
      p++;
      const limitVal = this.evalExpr(toks, p, lineIdx).num;
      p = this.exprPos;
      let stepVal: f64 = 1.0;
      if (p < stmtEnd && toks[p].kind == TK_KW && toks[p].kw == KW_STEP) {
        p++;
        stepVal = this.evalExpr(toks, p, lineIdx).num;
      }
      this.setNumScalar(varName, startVal);
      const condOk = stepVal >= 0.0 ? startVal <= limitVal : startVal >= limitVal;
      if (!condOk) {
        this.pcLineIdx = afterLine;
        this.pcTokIdx = afterTok;
        return;
      }
      const frame = new ModLoopFrame();
      frame.active = true;
      frame.lineIdx = lineIdx;
      frame.stmtStartTok = stmtStart;
      frame.stmtEndTok = stmtEnd;
      frame.modTokIdx = modIdx;
      frame.isFor = true;
      frame.varName = varName;
      frame.limit = limitVal;
      frame.step = stepVal;
      frame.resumeAfterLineIdx = afterLine;
      frame.resumeAfterTokIdx = afterTok;
      this.modLoops.push(frame);

      const innerMod = this.findRightmostModifier(toks, stmtStart, modIdx);
      if (innerMod > stmtStart) {
        this.execModifiedStatement(lineIdx, toks, stmtStart, innerMod, modIdx);
      } else {
        this.pcLineIdx = lineIdx;
        this.pcTokIdx = stmtStart;
        this.execStatementSlice(toks, stmtStart, modIdx, lineIdx);
      }
      if (this.status == STATUS_RUNNING) {
        this.advanceTopModLoopIfReady(lineIdx, stmtStart);
      }
      return;
    }

    if (modTok.kw == KW_WHILE || modTok.kw == KW_UNTIL) {
      const isUntil = modTok.kw == KW_UNTIL;
      const condVal = this.evalExpr(toks, modIdx + 1, lineIdx).num;
      const condOk = isUntil ? condVal == 0.0 : condVal != 0.0;
      if (!condOk) {
        this.pcLineIdx = afterLine;
        this.pcTokIdx = afterTok;
        return;
      }
      const frame = new ModLoopFrame();
      frame.active = true;
      frame.lineIdx = lineIdx;
      frame.stmtStartTok = stmtStart;
      frame.stmtEndTok = stmtEnd;
      frame.modTokIdx = modIdx;
      frame.isFor = false;
      frame.isUntil = isUntil;
      frame.condStartTok = modIdx + 1;
      frame.resumeAfterLineIdx = afterLine;
      frame.resumeAfterTokIdx = afterTok;
      this.modLoops.push(frame);

      const innerMod = this.findRightmostModifier(toks, stmtStart, modIdx);
      if (innerMod > stmtStart) {
        this.execModifiedStatement(lineIdx, toks, stmtStart, innerMod, modIdx);
      } else {
        this.pcLineIdx = lineIdx;
        this.pcTokIdx = stmtStart;
        this.execStatementSlice(toks, stmtStart, modIdx, lineIdx);
      }
      if (this.status == STATUS_RUNNING) {
        this.advanceTopModLoopIfReady(lineIdx, stmtStart);
      }
    }
  }

  advanceTopModLoopIfReady(lineIdx: i32, tokHint: i32): void {
    if (this.modLoops.length == 0) return;
    const top = this.modLoops[this.modLoops.length - 1];
    if (!top.active || top.lineIdx != lineIdx) return;
    // If PC jumped outside the statement (e.g. GOTO 1350 IF ...), pop modLoop
    if (this.pcLineIdx != lineIdx || this.pcTokIdx < top.stmtStartTok || this.pcTokIdx > top.stmtEndTok) {
      this.modLoops.pop();
      return;
    }
    const toks = this.program[lineIdx].tokens;
    if (top.isFor) {
      const nextVal = this.getNumScalar(top.varName) + top.step;
      this.setNumScalar(top.varName, nextVal);
      const ok = top.step >= 0.0 ? nextVal <= top.limit : nextVal >= top.limit;
      if (ok) {
        this.pcLineIdx = lineIdx;
        this.pcTokIdx = top.stmtStartTok;
        return;
      }
    } else {
      const condVal = this.evalExpr(toks, top.condStartTok, lineIdx).num;
      const ok = top.isUntil ? condVal == 0.0 : condVal != 0.0;
      if (ok) {
        this.pcLineIdx = lineIdx;
        this.pcTokIdx = top.stmtStartTok;
        return;
      }
    }
    this.modLoops.pop();
    this.pcLineIdx = top.resumeAfterLineIdx;
    this.pcTokIdx = top.resumeAfterTokIdx;
  }

  execStatementSlice(toks: Array<Token>, start: i32, end: i32, lineIdx: i32): void {
    if (start >= end) return;
    const t0 = toks[start];

    if (t0.kind == TK_KW) {
      const kw = t0.kw;
      if (kw == KW_REM || kw == KW_DATA || kw == KW_IMAGE || kw == KW_EXTEND || kw == KW_POKE) {
        return;
      }
      if (kw == KW_DEF) {
        // Already prescanned; if multi-line DEF reached sequentially, skip to after FNEND
        if (start + 1 < end && toks[start + 1].kind == TK_IDENT) {
          const fnName = toks[start + 1].text;
          if (this.userFns.has(fnName)) {
            const fn = this.userFns.get(fnName);
            if (fn.isMultiLine) {
              this.pcLineIdx = fn.endLineIdx + 1;
              this.pcTokIdx = 0;
            }
          }
        }
        return;
      }
      if (kw == KW_FNEND) {
        if (this.fnStack.length > 0) {
          const topFrame = this.fnStack[this.fnStack.length - 1];
          const retLine = topFrame.returnLineIdx;
          const retTok = topFrame.returnTokIdx;
          const hasTarget = topFrame.hasTarget;
          const tName = topFrame.targetName;
          const tIsStr = topFrame.targetIsStr;
          const tHasIdx = topFrame.targetHasIndices;
          const tIdx = topFrame.targetIndices;
          const val = this.popFnFrame();
          if (hasTarget) {
            this.assignToTarget(tName, tIsStr, tHasIdx, tIdx, val);
          }
          if (retLine >= 0) {
            this.pcLineIdx = retLine;
            this.pcTokIdx = retTok;
          }
        }
        return;
      }
      if (kw == KW_END) {
        // Check IF END #ch THEN lineNum vs END
        if (start + 1 < end && toks[start + 1].kind == TK_HASH) {
          this.execIfEnd(toks, start + 1, end, lineIdx);
          return;
        }
        this.status = STATUS_HALTED;
        return;
      }
      if (kw == KW_STOP) {
        const lineNum = lineIdx >= 0 && lineIdx < this.program.length ? this.program[lineIdx].lineNum : 0;
        if (lineNum > 0) this.emitText("STOP AT LINE " + lineNum.toString() + "\n");
        this.status = STATUS_STOPPED;
        return;
      }
      if (kw == KW_CLS) {
        this.screenClearedFlag = 1;
        this.outBuf = "";
        this.printCol = 0;
        this.vt05HomePending = false;
        if (start + 1 < end) {
          const c = <i32>Math.trunc(this.evalExpr(toks, start + 1, lineIdx).num);
          this.gfx.clear(c);
        } else if (this.gfx.active) {
          this.gfx.clear(this.gfx.bgColor);
        }
        return;
      }
      if (kw == KW_CLEAR) {
        this.numScalars = new Map<string, f64>();
        this.strScalars = new Map<string, string>();
        this.numArrays = new Map<string, NumArray>();
        this.strArrays = new Map<string, StrArray>();
        return;
      }
      if (kw == KW_RANDOMIZE) {
        this.rng.randomize(hostRandom(), hostTimeMs());
        return;
      }
      if (kw == KW_SLEEP || kw == KW_WAIT) {
        let sec: f64 = 1.0;
        if (start + 1 < end) {
          sec = this.evalExpr(toks, start + 1, lineIdx).num;
        }
        if (sec > 0.0) {
          // Cap interactive sleep at 2500ms so classic "SLEEP 6" doesn't stall forever
          let ms = <i32>(sec * 1000.0);
          if (ms > 2500) ms = 2500;
          this.sleepMs = ms;
          this.status = STATUS_SLEEPING;
        }
        return;
      }
      if (kw == KW_OPTION) {
        if (start + 2 < end && toks[start + 1].kind == TK_KW && toks[start + 1].kw == KW_BASE) {
          this.optionBase = <i32>this.evalExpr(toks, start + 2, lineIdx).num;
        }
        return;
      }
      if (kw == KW_PRINT) {
        this.execPrint(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_LET) {
        this.execAssignment(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_INPUT || kw == KW_LINPUT || kw == KW_INPUT_LINE) {
        this.execInput(toks, start, end, lineIdx);
        return;
      }
      if (kw == KW_GOTO) {
        this.execGoto(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_GOSUB) {
        this.execGosub(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_RETURN) {
        if (this.gosubStack.length == 0) {
          this.setError(3, "RETURN WITHOUT GOSUB", lineIdx, start);
          return;
        }
        const f = this.gosubStack.pop();
        this.pcLineIdx = f.returnLineIdx;
        this.pcTokIdx = f.returnTokIdx;
        return;
      }
      if (kw == KW_IF) {
        this.execIf(toks, start + 1, lineIdx);
        return;
      }
      if (kw == KW_ON) {
        this.execOn(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_FOR) {
        this.execFor(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_WHILE || kw == KW_UNTIL) {
        this.execWhileUntilBlock(toks, start, end, lineIdx);
        return;
      }
      if (kw == KW_NEXT) {
        this.execNext(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_DIM) {
        this.execDim(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_READ) {
        this.execRead(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_RESTORE) {
        this.execRestore(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_MAT) {
        this.execMat(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_CHANGE) {
        this.execChange(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_OPEN || kw == KW_FILES) {
        this.execOpen(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_CLOSE) {
        this.execClose(toks, start + 1, end, lineIdx);
        return;
      }
      if (kw == KW_RECORD) {
        if (start + 1 < end && toks[start + 1].kind == TK_IDENT && lineIdx >= 0 && lineIdx < this.program.length) {
          this.vfs.recordLineToVar.set(this.program[lineIdx].lineNum, toks[start + 1].text);
        }
        return;
      }
      if (kw == KW_GET || kw == KW_PUT) {
        this.execGetPut(toks, start + 1, end, lineIdx, kw == KW_PUT);
        return;
      }
      if (kw == KW_UNSAVE || kw == KW_KILL) {
        if (start + 1 < end) {
          let p = start + 1;
          if (toks[p].kind == TK_HASH) p++;
          const ch = <i32>this.evalExpr(toks, p, lineIdx).num;
          this.vfs.unsaveChannel(ch);
        }
        return;
      }
      if (kw == KW_RESUME) {
        if (start + 1 < end && toks[start + 1].kind == TK_NUMBER) {
          const targetLine = <i32>toks[start + 1].numVal;
          if (this.lineMap.has(targetLine)) {
            this.pcLineIdx = this.lineMap.get(targetLine);
            this.pcTokIdx = 0;
            return;
          }
        }
        if (this.errLineIdx >= 0) {
          this.pcLineIdx = this.errLineIdx;
          this.pcTokIdx = this.errTokIdx;
        }
        return;
      }
      if (kw == KW_CHAIN) {
        if (start + 1 < end) {
          const v = this.evalExpr(toks, start + 1, lineIdx);
          this.chainTarget = trimAscii(v.isStr ? v.str : "");
        }
        if (this.chainTarget.length > 0) {
          this.emitText("[CHAIN TO " + this.chainTarget + "]\n");
        }
        this.status = STATUS_HALTED;
        return;
      }
    }

    // Leading LABEL: on a line is a jump target no-op
    if (
      start == 0 &&
      end == 1 &&
      t0.kind == TK_IDENT &&
      end < toks.length &&
      toks[end].kind == TK_SEP &&
      toks[end].text == ":" &&
      this.labelMap.has(t0.text)
    ) {
      return;
    }

    // Bare number at statement start (e.g. `ELSE 120` or `THEN 120`)
    if (t0.kind == TK_NUMBER && start + 1 == end) {
      this.jumpToLine(<i32>t0.numVal, lineIdx, start);
      return;
    }

    // 320x200 bit-graphics console & 2D physics commands (only when NOT an assignment)
    if (t0.kind == TK_IDENT && this.tryExecGfxStatement(toks, start, end, lineIdx)) {
      return;
    }
    if (t0.kind == TK_IDENT && this.tryExecPhysStatement(toks, start, end, lineIdx)) {
      return;
    }

    // Implicit LET / Assignment / MID$(...) = ...
    this.execAssignment(toks, start, end, lineIdx);
  }

  looksLikeGfxAssignment(toks: Array<Token>, start: i32, end: i32): bool {
    if (start + 1 >= end) return false;
    const t1 = toks[start + 1];
    if (t1.kind == TK_OP && t1.text == "=") return true;
    if (t1.kind == TK_COMMA) return true;
    if (t1.kind == TK_LPAREN || t1.kind == TK_LBRACK) {
      const openKind = t1.kind;
      const closeKind = openKind == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
      let depth: i32 = 0;
      let q = start + 1;
      while (q < end) {
        if (toks[q].kind == openKind) depth++;
        else if (toks[q].kind == closeKind) {
          depth--;
          if (depth == 0) {
            return q + 1 < end && toks[q + 1].kind == TK_OP && toks[q + 1].text == "=";
          }
        }
        q++;
      }
    }
    return false;
  }

  parseGfxArgs(toks: Array<Token>, p: i32, end: i32, lineIdx: i32, maxArgs: i32): Array<Value> {
    const out = new Array<Value>();
    while (p < end && out.length < maxArgs) {
      if (toks[p].kind == TK_LPAREN) {
        p++;
        while (p < end && toks[p].kind != TK_RPAREN && out.length < maxArgs) {
          const prevP = p;
          out.push(this.evalExpr(toks, p, lineIdx));
          p = this.exprPos;
          if (p <= prevP) p = prevP + 1;
          if (p < end && toks[p].kind == TK_COMMA) p++;
        }
        if (p < end && toks[p].kind == TK_RPAREN) p++;
        if (p < end && (toks[p].kind == TK_COMMA || (toks[p].kind == TK_OP && toks[p].text == "-"))) {
          p++;
        }
        continue;
      }
      const prevP = p;
      out.push(this.evalExpr(toks, p, lineIdx));
      p = this.exprPos;
      if (p <= prevP) p = prevP + 1;
      if (p < end && toks[p].kind == TK_COMMA) {
        p++;
      } else {
        break;
      }
    }
    return out;
  }

  tryExecGfxStatement(toks: Array<Token>, start: i32, end: i32, lineIdx: i32): bool {
    if (this.looksLikeGfxAssignment(toks, start, end)) return false;
    const cmd = toks[start].text;
    const p = start + 1;

    if (cmd == "GCLS") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 1);
      const col = args.length >= 1 ? <i32>Math.trunc(args[0].num) : this.gfx.bgColor;
      this.gfx.clear(col);
      return true;
    }
    if (cmd == "GRES" || cmd == "GFXRES") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      const w = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 320;
      const h = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 200;
      this.gfx.setResolution(w, h);
      this.phys.syncDefaultBounds(<f64>this.gfx.width, <f64>this.gfx.height);
      return true;
    }
    if (cmd == "COLOR") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      if (args.length >= 1) this.gfx.fgColor = <i32>Math.trunc(args[0].num) & 15;
      if (args.length >= 2) this.gfx.bgColor = <i32>Math.trunc(args[1].num) & 15;
      this.gfx.active = true;
      return true;
    }
    if (cmd == "PSET" || cmd == "PLOT" || cmd == "PRESET") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      const x = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const y = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const defC = cmd == "PRESET" ? this.gfx.bgColor : this.gfx.fgColor;
      const c = args.length >= 3 ? <i32>Math.trunc(args[2].num) : defC;
      this.gfx.pset(x, y, c);
      return true;
    }
    if (cmd == "LINE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 5);
      const x0 = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const y0 = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const x1 = args.length >= 3 ? <i32>Math.trunc(args[2].num) : x0;
      const y1 = args.length >= 4 ? <i32>Math.trunc(args[3].num) : y0;
      const c = args.length >= 5 ? <i32>Math.trunc(args[4].num) : this.gfx.fgColor;
      this.gfx.line(x0, y0, x1, y1, c);
      return true;
    }
    if (cmd == "RECT" || cmd == "BOX" || cmd == "FRECT" || cmd == "RECTF") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 5);
      const x = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const y = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const w = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 0;
      const h = args.length >= 4 ? <i32>Math.trunc(args[3].num) : 0;
      const c = args.length >= 5 ? <i32>Math.trunc(args[4].num) : this.gfx.fgColor;
      if (cmd == "FRECT" || cmd == "RECTF") this.gfx.fillRect(x, y, w, h, c);
      else this.gfx.rect(x, y, w, h, c);
      return true;
    }
    if (cmd == "CIRCLE" || cmd == "FCIRCLE" || cmd == "CIRCLEF") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 4);
      const cx = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const cy = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const r = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 0;
      const c = args.length >= 4 ? <i32>Math.trunc(args[3].num) : this.gfx.fgColor;
      if (cmd == "FCIRCLE" || cmd == "CIRCLEF") this.gfx.fillCircle(cx, cy, r, c);
      else this.gfx.circle(cx, cy, r, c);
      return true;
    }
    if (cmd == "TRI" || cmd == "FTRI") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 7);
      const x0 = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const y0 = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const x1 = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 0;
      const y1 = args.length >= 4 ? <i32>Math.trunc(args[3].num) : 0;
      const x2 = args.length >= 5 ? <i32>Math.trunc(args[4].num) : 0;
      const y2 = args.length >= 6 ? <i32>Math.trunc(args[5].num) : 0;
      const c = args.length >= 7 ? <i32>Math.trunc(args[6].num) : this.gfx.fgColor;
      if (cmd == "FTRI") this.gfx.fillTri(x0, y0, x1, y1, x2, y2, c);
      else this.gfx.tri(x0, y0, x1, y1, x2, y2, c);
      return true;
    }
    if (cmd == "GTEXT") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 5);
      const x = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const y = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const txt =
        args.length >= 3
          ? (args[2].isStr ? args[2].str : formatBasicNumber(args[2].num))
          : "";
      const c = args.length >= 4 ? <i32>Math.trunc(args[3].num) : this.gfx.fgColor;
      const sc = args.length >= 5 ? <i32>Math.trunc(args[4].num) : 1;
      this.gfx.drawText(x, y, txt, c, sc);
      return true;
    }
    if (cmd == "PALETTE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 4);
      if (args.length >= 4) {
        this.gfx.setPalette(
          <i32>Math.trunc(args[0].num),
          <i32>Math.trunc(args[1].num),
          <i32>Math.trunc(args[2].num),
          <i32>Math.trunc(args[3].num)
        );
      }
      return true;
    }
    if (cmd == "VSYNC" || cmd == "FLIP") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 1);
      let ms: i32 = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 33;
      if (ms < 10) ms = 10;
      if (ms > 2500) ms = 2500;
      this.gfx.active = true;
      this.gfx.dirty = true;
      this.sleepMs = ms;
      this.status = STATUS_SLEEPING;
      return true;
    }
    if (cmd == "CAMERA") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      const cx = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const cy = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      this.gfx.setCamera(cx, cy);
      return true;
    }
    if (cmd == "CLIP") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 4);
      if (args.length < 4) {
        this.gfx.resetClip();
      } else {
        this.gfx.setClip(
          <i32>Math.trunc(args[0].num),
          <i32>Math.trunc(args[1].num),
          <i32>Math.trunc(args[2].num),
          <i32>Math.trunc(args[3].num)
        );
      }
      return true;
    }
    if (cmd == "ELLIPSE" || cmd == "FELLIPSE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 5);
      const cx = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const cy = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const rx = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 0;
      const ry = args.length >= 4 ? <i32>Math.trunc(args[3].num) : rx;
      const c = args.length >= 5 ? <i32>Math.trunc(args[4].num) : this.gfx.fgColor;
      if (cmd == "FELLIPSE") this.gfx.fillEllipse(cx, cy, rx, ry, c);
      else this.gfx.ellipse(cx, cy, rx, ry, c);
      return true;
    }
    if (cmd == "ROTPOLY") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 7);
      const cx = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const cy = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const r = args.length >= 3 ? args[2].num : 10.0;
      const sides = args.length >= 4 ? <i32>Math.trunc(args[3].num) : 3;
      const ang = args.length >= 5 ? args[4].num : 0.0;
      const c = args.length >= 6 ? <i32>Math.trunc(args[5].num) : this.gfx.fgColor;
      const filled = args.length >= 7 ? args[6].num != 0.0 : false;
      this.gfx.rotPoly(cx, cy, r, sides, ang, c, filled);
      return true;
    }
    if (cmd == "FLOOD") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      const x = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const y = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const c = args.length >= 3 ? <i32>Math.trunc(args[2].num) : this.gfx.fgColor;
      this.gfx.floodFill(x, y, c);
      return true;
    }
    if (cmd == "GSCROLL") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      const dx = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const dy = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const fc = args.length >= 3 ? <i32>Math.trunc(args[2].num) : this.gfx.bgColor;
      this.gfx.scroll(dx, dy, fc);
      return true;
    }
    if (cmd == "GRAD") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 4);
      const y0 = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const y1 = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 199;
      const c1 = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 1;
      const c2 = args.length >= 4 ? <i32>Math.trunc(args[3].num) : 0;
      this.gfx.grad(y0, y1, c1, c2);
      return true;
    }
    if (cmd == "SPRDEF") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 4);
      const id = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const w = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 8;
      const h = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 8;
      const data = args.length >= 4 ? (args[3].isStr ? args[3].str : "") : "";
      this.gfx.defineSprite(id, w, h, data);
      return true;
    }
    if (cmd == "SPRROW") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      const id = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const row = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const rowStr = args.length >= 3 ? (args[2].isStr ? args[2].str : "") : "";
      this.gfx.defineSpriteRow(id, row, rowStr);
      return true;
    }
    if (cmd == "SPRPIX") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 4);
      const id = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const x = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const y = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 0;
      const c = args.length >= 4 ? <i32>Math.trunc(args[3].num) : -1;
      this.gfx.setSpritePixel(id, x, y, c);
      return true;
    }
    if (cmd == "SPRITE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 7);
      const id = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const x = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const y = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 0;
      const sc = args.length >= 4 ? <i32>Math.trunc(args[3].num) : 1;
      const fx = args.length >= 5 ? args[4].num != 0.0 : false;
      const fy = args.length >= 6 ? args[5].num != 0.0 : false;
      const ang = args.length >= 7 ? args[6].num : 0.0;
      this.gfx.drawSprite(id, x, y, sc, fx, fy, ang);
      return true;
    }
    if (cmd == "PARTICLE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 8);
      const x = args.length >= 1 ? args[0].num : 0.0;
      const y = args.length >= 2 ? args[1].num : 0.0;
      const vx = args.length >= 3 ? args[2].num : 0.0;
      const vy = args.length >= 4 ? args[3].num : 0.0;
      const life = args.length >= 5 ? args[4].num : 20.0;
      const col = args.length >= 6 ? <i32>Math.trunc(args[5].num) : this.gfx.fgColor;
      const sz = args.length >= 7 ? <i32>Math.trunc(args[6].num) : 1;
      const grav = args.length >= 8 ? args[7].num : 0.0;
      this.gfx.spawnParticle(x, y, vx, vy, life, col, col, sz, grav);
      return true;
    }
    if (cmd == "PBURST") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 8);
      const x = args.length >= 1 ? args[0].num : 160.0;
      const y = args.length >= 2 ? args[1].num : 100.0;
      const count = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 16;
      const spd = args.length >= 4 ? args[3].num : 2.5;
      const life = args.length >= 5 ? args[4].num : 20.0;
      const c1 = args.length >= 6 ? <i32>Math.trunc(args[5].num) : 10;
      const c2 = args.length >= 7 ? <i32>Math.trunc(args[6].num) : 8;
      const grav = args.length >= 8 ? args[7].num : 0.12;
      this.gfx.spawnBurst(x, y, count, spd, life, c1, c2, grav);
      return true;
    }
    if (cmd == "PSTEP") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 1);
      const dt = args.length >= 1 ? args[0].num : 1.0;
      this.gfx.stepParticles(dt);
      return true;
    }
    if (cmd == "PDRAW") {
      this.gfx.drawParticles();
      return true;
    }
    if (cmd == "PCLEAR") {
      this.gfx.clearParticles();
      return true;
    }
    return false;
  }

  tryExecPhysStatement(toks: Array<Token>, start: i32, end: i32, lineIdx: i32): bool {
    if (this.looksLikeGfxAssignment(toks, start, end)) return false;
    const cmd = toks[start].text;
    const p = start + 1;

    if (cmd == "PHYSINIT") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      const gx = args.length >= 1 ? args[0].num : 0.0;
      const gy = args.length >= 2 ? args[1].num : 420.0;
      this.phys.reset(gx, gy, <f64>this.gfx.width, <f64>this.gfx.height);
      return true;
    }
    if (cmd == "PHYSGRAV") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      const gx = args.length >= 1 ? args[0].num : 0.0;
      const gy = args.length >= 2 ? args[1].num : 0.0;
      this.phys.setGravity(gx, gy);
      return true;
    }
    if (cmd == "PHYSBOUNDS") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 5);
      const gw = <f64>this.gfx.width;
      const gh = <f64>this.gfx.height;
      if (args.length == 1 && args[0].num == 0.0) {
        this.phys.setBounds(false, 0.0, 0.0, gw, gh, 0.7);
      } else {
        const x0 = args.length >= 1 ? args[0].num : 0.0;
        const y0 = args.length >= 2 ? args[1].num : 0.0;
        const x1 = args.length >= 3 ? args[2].num : gw;
        const y1 = args.length >= 4 ? args[3].num : gh;
        const b = args.length >= 5 ? args[4].num : 0.7;
        this.phys.setBounds(true, x0, y0, x1, y1, b);
      }
      return true;
    }
    if (cmd == "PHYSBALL") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 9);
      const id = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const x = args.length >= 2 ? args[1].num : 160.0;
      const y = args.length >= 3 ? args[2].num : 100.0;
      const r = args.length >= 4 ? args[3].num : 8.0;
      const mass = args.length >= 5 ? args[4].num : 1.0;
      const col = args.length >= 6 ? <i32>Math.trunc(args[5].num) : 10;
      const bounce = args.length >= 7 ? args[6].num : 0.7;
      const fric = args.length >= 8 ? args[7].num : 0.2;
      const angDeg = args.length >= 9 ? args[8].num : 0.0;
      this.phys.setBall(id, x, y, r, mass, col, bounce, fric, angDeg);
      return true;
    }
    if (cmd == "PHYSBOX") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 10);
      const id = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const x = args.length >= 2 ? args[1].num : 160.0;
      const y = args.length >= 3 ? args[2].num : 100.0;
      const w = args.length >= 4 ? args[3].num : 20.0;
      const h = args.length >= 5 ? args[4].num : 20.0;
      const mass = args.length >= 6 ? args[5].num : 0.0;
      const col = args.length >= 7 ? <i32>Math.trunc(args[6].num) : 6;
      const bounce = args.length >= 8 ? args[7].num : 0.5;
      const fric = args.length >= 9 ? args[8].num : 0.3;
      const angDeg = args.length >= 10 ? args[9].num : 0.0;
      this.phys.setBox(id, x, y, w, h, mass, col, bounce, fric, angDeg);
      return true;
    }
    if (cmd == "PHYSROT") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      if (args.length >= 2) {
        this.phys.setAngleDeg(<i32>Math.trunc(args[0].num), args[1].num);
      }
      return true;
    }
    if (cmd == "PHYSANGVEL" || cmd == "PHYSOMEGA") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      if (args.length >= 2) {
        this.phys.setOmegaDeg(<i32>Math.trunc(args[0].num), args[1].num);
      }
      return true;
    }
    if (cmd == "PHYSTORQUE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      if (args.length >= 2) {
        this.phys.addTorque(<i32>Math.trunc(args[0].num), args[1].num);
      }
      return true;
    }
    if (cmd == "PHYSMOVE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      if (args.length >= 1) {
        const id = <i32>Math.trunc(args[0].num);
        const dirDeg = args.length >= 2 ? args[1].num : 0.0;
        const speed = args.length >= 3 ? args[2].num : 100.0;
        this.phys.setMoveDir(id, dirDeg, speed);
      }
      return true;
    }
    if (cmd == "PHYSDRIVE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 4);
      if (args.length >= 1) {
        const id = <i32>Math.trunc(args[0].num);
        const dirDeg = args.length >= 2 ? args[1].num : 0.0;
        const speed = args.length >= 3 ? args[2].num : 80.0;
        const dist = args.length >= 4 ? args[3].num : 0.0;
        this.phys.setDrive(id, dirDeg, speed, dist);
      }
      return true;
    }
    if (cmd == "PHYSSPIN") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      if (args.length >= 1) {
        const id = <i32>Math.trunc(args[0].num);
        const degPerSec = args.length >= 2 ? args[1].num : 90.0;
        this.phys.setSpin(id, degPerSec);
      }
      return true;
    }
    if (cmd == "PHYSENABLE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      const id = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const on = args.length >= 2 ? args[1].num != 0.0 : true;
      this.phys.setEnabled(id, on);
      return true;
    }
    if (cmd == "PHYSDEL") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 1);
      if (args.length >= 1) this.phys.deleteBody(<i32>Math.trunc(args[0].num));
      return true;
    }
    if (cmd == "PHYSPOS") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      if (args.length >= 3) {
        this.phys.setPos(<i32>Math.trunc(args[0].num), args[1].num, args[2].num);
      }
      return true;
    }
    if (cmd == "PHYSVEL") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      if (args.length >= 3) {
        this.phys.setVel(<i32>Math.trunc(args[0].num), args[1].num, args[2].num);
      }
      return true;
    }
    if (cmd == "PHYSFORCE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      if (args.length >= 3) {
        this.phys.addForce(<i32>Math.trunc(args[0].num), args[1].num, args[2].num);
      }
      return true;
    }
    if (cmd == "PHYSIMP") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      if (args.length >= 3) {
        this.phys.applyImpulse(<i32>Math.trunc(args[0].num), args[1].num, args[2].num);
      }
      return true;
    }
    if (cmd == "PHYSPROP") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 5);
      const id = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const bounce = args.length >= 2 ? args[1].num : 0.7;
      const fric = args.length >= 3 ? args[2].num : 0.2;
      const drag = args.length >= 4 ? args[3].num : 0.005;
      const tag = args.length >= 5 ? <i32>Math.trunc(args[4].num) : 0;
      this.phys.setProps(id, bounce, fric, drag, tag);
      return true;
    }
    if (cmd == "PHYSSPRING") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 6);
      const sid = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const a = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const b = args.length >= 3 ? <i32>Math.trunc(args[2].num) : 1;
      const rest = args.length >= 4 ? args[3].num : 30.0;
      const k = args.length >= 5 ? args[4].num : 40.0;
      const damp = args.length >= 6 ? args[5].num : 2.0;
      this.phys.setSpring(sid, a, b, rest, k, damp);
      return true;
    }
    if (cmd == "PHYSANCHOR") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 7);
      const sid = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const a = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 0;
      const ax = args.length >= 3 ? args[2].num : 160.0;
      const ay = args.length >= 4 ? args[3].num : 40.0;
      const rest = args.length >= 5 ? args[4].num : 40.0;
      const k = args.length >= 6 ? args[5].num : 40.0;
      const damp = args.length >= 7 ? args[6].num : 2.0;
      this.phys.setAnchorSpring(sid, a, ax, ay, rest, k, damp);
      return true;
    }
    if (cmd == "PHYSMODE") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 3);
      const mode = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 0;
      const bg = args.length >= 2 ? <i32>Math.trunc(args[1].num) : -1;
      const bounce = args.length >= 3 ? args[2].num : 0.65;
      this.phys.setCollisionMode(mode, bg, bounce);
      return true;
    }
    if (cmd == "PHYSSTEP") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 2);
      const dt = args.length >= 1 ? args[0].num : 0.033;
      const substeps = args.length >= 2 ? <i32>Math.trunc(args[1].num) : 4;
      this.phys.step(dt, substeps, this.gfx);
      return true;
    }
    if (cmd == "PHYSDRAW") {
      const args = this.parseGfxArgs(toks, p, end, lineIdx, 1);
      const outline = args.length >= 1 ? <i32>Math.trunc(args[0].num) : 7;
      this.phys.drawAll(this.gfx, outline);
      return true;
    }
    return false;
  }

  jumpToLine(lineNum: i32, fromLineIdx: i32, fromTokIdx: i32): void {
    if (!this.lineMap.has(lineNum)) {
      this.setError(1, "UNDEFINED LINE " + lineNum.toString(), fromLineIdx, fromTokIdx);
      return;
    }
    this.pcLineIdx = this.lineMap.get(lineNum);
    this.pcTokIdx = 0;
  }

  jumpToLabel(label: string, fromLineIdx: i32, fromTokIdx: i32): void {
    if (!this.labelMap.has(label)) {
      this.setError(1, "UNDEFINED LABEL " + label, fromLineIdx, fromTokIdx);
      return;
    }
    this.pcLineIdx = this.labelMap.get(label);
    this.pcTokIdx = 0;
  }

  execGoto(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    if (p >= end) return;
    // Check `GOTO expr OF l1, l2, ...` (HP BASIC computed GOTO)
    let ofIdx: i32 = -1;
    for (let k = p; k < end; k++) {
      if (toks[k].kind == TK_KW && toks[k].kw == KW_OF) {
        ofIdx = k;
        break;
      }
    }
    if (ofIdx > p) {
      const idx = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
      this.jumpToIndexedTarget(toks, ofIdx + 1, end, idx, lineIdx);
      return;
    }
    if (toks[p].kind == TK_NUMBER) {
      this.jumpToLine(<i32>toks[p].numVal, lineIdx, p);
      return;
    }
    if (toks[p].kind == TK_IDENT && p + 1 == end && this.labelMap.has(toks[p].text)) {
      this.jumpToLabel(toks[p].text, lineIdx, p);
      return;
    }
    const ln = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
    this.jumpToLine(ln, lineIdx, p);
  }

  execGosub(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    if (p >= end) return;
    let ofIdx: i32 = -1;
    for (let k = p; k < end; k++) {
      if (toks[k].kind == TK_KW && toks[k].kw == KW_OF) {
        ofIdx = k;
        break;
      }
    }
    if (ofIdx > p) {
      const idx = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
      this.gosubStack.push(new GosubFrame(this.pcLineIdx, this.pcTokIdx));
      this.jumpToIndexedTarget(toks, ofIdx + 1, end, idx, lineIdx);
      return;
    }
    this.gosubStack.push(new GosubFrame(this.pcLineIdx, this.pcTokIdx));
    if (toks[p].kind == TK_NUMBER) {
      this.jumpToLine(<i32>toks[p].numVal, lineIdx, p);
      return;
    }
    if (toks[p].kind == TK_IDENT && p + 1 == end && this.labelMap.has(toks[p].text)) {
      this.jumpToLabel(toks[p].text, lineIdx, p);
      return;
    }
    const ln = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
    this.jumpToLine(ln, lineIdx, p);
  }

  jumpToIndexedTarget(
    toks: Array<Token>,
    listStart: i32,
    end: i32,
    index1: i32,
    lineIdx: i32
  ): void {
    const targets = new Array<i32>();
    let p = listStart;
    while (p < end) {
      if (toks[p].kind == TK_NUMBER) {
        targets.push(<i32>toks[p].numVal);
      } else if (toks[p].kind == TK_IDENT && this.labelMap.has(toks[p].text)) {
        const lIdx = this.labelMap.get(toks[p].text);
        targets.push(this.program[lIdx].lineNum);
      }
      p++;
      if (p < end && toks[p].kind == TK_COMMA) p++;
    }
    if (index1 >= 1 && index1 <= targets.length) {
      this.jumpToLine(targets[index1 - 1], lineIdx, listStart);
    }
  }

  execOn(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    if (p < end && toks[p].kind == TK_KW && toks[p].kw == KW_ERROR) {
      let q = p + 1;
      if (q < end && toks[q].kind == TK_KW && toks[q].kw == KW_GOTO) q++;
      if (q < end && toks[q].kind == TK_NUMBER) {
        this.onErrorLine = <i32>toks[q].numVal;
      } else if (q < end && toks[q].kind == TK_IDENT && this.labelMap.has(toks[q].text)) {
        this.onErrorLine = this.program[this.labelMap.get(toks[q].text)].lineNum;
      } else {
        this.onErrorLine = 0;
      }
      return;
    }

    // ON expr GOTO/GOSUB l1, l2, ...
    const val = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
    let q = this.exprPos;
    let isGosub = false;
    if (q < end && toks[q].kind == TK_KW) {
      if (toks[q].kw == KW_GOSUB) isGosub = true;
      else if (toks[q].kw != KW_GOTO) return;
      q++;
    } else {
      return;
    }

    const targets = new Array<i32>();
    while (q < end) {
      if (toks[q].kind == TK_NUMBER) {
        targets.push(<i32>toks[q].numVal);
      } else if (toks[q].kind == TK_IDENT && this.labelMap.has(toks[q].text)) {
        targets.push(this.program[this.labelMap.get(toks[q].text)].lineNum);
      }
      q++;
      if (q < end && toks[q].kind == TK_COMMA) q++;
    }
    if (val >= 1 && val <= targets.length) {
      if (isGosub) {
        this.gosubStack.push(new GosubFrame(this.pcLineIdx, this.pcTokIdx));
      }
      this.jumpToLine(targets[val - 1], lineIdx, q);
    }
  }

  execIfEnd(toks: Array<Token>, hashPos: i32, end: i32, lineIdx: i32): void {
    let p = hashPos + 1;
    const ch = <i32>this.evalExpr(toks, p, lineIdx).num;
    p = this.exprPos;
    if (p < end && toks[p].kind == TK_KW && (toks[p].kw == KW_THEN || toks[p].kw == KW_GOTO)) {
      p++;
    }
    if (p < end && toks[p].kind == TK_NUMBER && this.vfs.channels.has(ch)) {
      this.vfs.channels.get(ch).eofLine = <i32>toks[p].numVal;
    }
  }

  execIf(toks: Array<Token>, p: i32, lineIdx: i32): void {
    // Check `IF END #ch THEN ...`
    if (p < toks.length && toks[p].kind == TK_KW && toks[p].kw == KW_END) {
      let q = p + 1;
      if (q < toks.length && toks[q].kind == TK_HASH) {
        this.execIfEnd(toks, q, toks.length, lineIdx);
        return;
      }
    }

    const cond = this.evalExpr(toks, p, lineIdx);
    let q = this.exprPos;
    const condTrue = cond.num != 0.0;

    if (q < toks.length && toks[q].kind == TK_KW && (toks[q].kw == KW_THEN || toks[q].kw == KW_GOTO)) {
      const wasGoto = toks[q].kw == KW_GOTO;
      if (!wasGoto) q++;
      let targetNumIdx: i32 = -1;
      let targetLabelIdx: i32 = -1;
      if (!wasGoto && q < toks.length) {
        if (toks[q].kind == TK_NUMBER) {
          targetNumIdx = q;
        } else if (toks[q].kind == TK_IDENT && this.labelMap.has(toks[q].text)) {
          targetLabelIdx = q;
        } else if (
          q + 1 < toks.length &&
          toks[q].kind == TK_KW &&
          toks[q].kw == KW_GOTO
        ) {
          if (toks[q + 1].kind == TK_NUMBER) targetNumIdx = q + 1;
          else if (toks[q + 1].kind == TK_IDENT && this.labelMap.has(toks[q + 1].text)) targetLabelIdx = q + 1;
        }
      } else if (wasGoto && q + 1 < toks.length) {
        if (toks[q + 1].kind == TK_NUMBER) targetNumIdx = q + 1;
        else if (toks[q + 1].kind == TK_IDENT && this.labelMap.has(toks[q + 1].text)) targetLabelIdx = q + 1;
      }

      if (condTrue) {
        if (targetNumIdx >= 0) {
          this.jumpToLine(<i32>toks[targetNumIdx].numVal, lineIdx, targetNumIdx);
          return;
        }
        if (targetLabelIdx >= 0) {
          this.jumpToLabel(toks[targetLabelIdx].text, lineIdx, targetLabelIdx);
          return;
        }
        // Otherwise point PC to `q` on THIS line and execute remaining statements!
        this.pcLineIdx = lineIdx;
        this.pcTokIdx = q;
        return;
      }
      // If `IF <cond> THEN <lineNum|LABEL> \` or `:`, treat separator as end of the jump statement
      const jumpTokIdx = targetNumIdx >= 0 ? targetNumIdx : targetLabelIdx;
      if (jumpTokIdx >= 0 && jumpTokIdx + 1 < toks.length && toks[jumpTokIdx + 1].kind == TK_SEP) {
        if (jumpTokIdx + 2 < toks.length && toks[jumpTokIdx + 2].kind != TK_EOF) {
          this.pcLineIdx = lineIdx;
          this.pcTokIdx = jumpTokIdx + 2;
        } else {
          this.pcLineIdx = lineIdx + 1;
          this.pcTokIdx = 0;
        }
        return;
      }
      // False: find matching ELSE at same nesting level on this line
      let depth: i32 = 0;
      while (q < toks.length && toks[q].kind != TK_EOF) {
        if (toks[q].kind == TK_KW) {
          if (toks[q].kw == KW_IF) depth++;
          else if (toks[q].kw == KW_ELSE) {
            if (depth == 0) {
              q++;
              if (q < toks.length && toks[q].kind == TK_NUMBER) {
                this.jumpToLine(<i32>toks[q].numVal, lineIdx, q);
              } else if (q < toks.length && toks[q].kind == TK_IDENT && this.labelMap.has(toks[q].text)) {
                this.jumpToLabel(toks[q].text, lineIdx, q);
              } else {
                this.pcLineIdx = lineIdx;
                this.pcTokIdx = q;
              }
              return;
            }
            depth--;
          }
        }
        q++;
      }
      // No ELSE -> skip rest of line
      this.pcLineIdx = lineIdx + 1;
      this.pcTokIdx = 0;
      return;
    }

    // Fallback if IF had no THEN/GOTO
    this.pcLineIdx = lineIdx + 1;
    this.pcTokIdx = 0;
  }

  assignToTarget(
    name: string,
    isStr: bool,
    hasIndices: bool,
    indices: Array<i32>,
    val: Value
  ): void {
    if (isStr) {
      const sv = val.isStr ? val.str : formatBasicNumber(val.num);
      if (hasIndices) {
        this.setStrArrayElem(name, indices, sv);
      } else {
        this.setStrScalar(name, sv);
      }
    } else {
      const nv = val.isStr ? basicVal(val.str) : val.num;
      if (hasIndices) {
        this.setNumArrayElem(name, indices, nv);
      } else {
        this.setNumScalar(name, nv);
      }
    }
  }

  execAssignment(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    if (p >= end) return;
    // Check `MID$(A$, pos [, len]) = expr`
    if (
      toks[p].kind == TK_IDENT &&
      (toks[p].text == "MID$" || toks[p].text == "MID" || toks[p].text == "SEG$" || toks[p].text == "SEG") &&
      p + 1 < end &&
      toks[p + 1].kind == TK_LPAREN
    ) {
      let q = p + 2;
      if (q >= end || toks[q].kind != TK_IDENT) return;
      const targetVar = toks[q].text;
      q++;
      let hasIdx = false;
      const idx = new Array<i32>();
      if (q < end && toks[q].kind == TK_LPAREN) {
        hasIdx = true;
        q++;
        while (q < end && toks[q].kind != TK_RPAREN) {
          const prevQ = q;
          idx.push(<i32>Math.trunc(this.evalExpr(toks, q, lineIdx).num));
          q = this.exprPos;
          if (q <= prevQ) q = prevQ + 1;
          if (q < end && toks[q].kind == TK_COMMA) q++;
        }
        if (q < end && toks[q].kind == TK_RPAREN) q++;
      }
      if (q < end && toks[q].kind == TK_COMMA) q++;
      const pos1 = <i32>Math.trunc(this.evalExpr(toks, q, lineIdx).num);
      q = this.exprPos;
      let hasLen = false;
      let repLen: i32 = 0;
      if (q < end && toks[q].kind == TK_COMMA) {
        hasLen = true;
        q++;
        repLen = <i32>Math.trunc(this.evalExpr(toks, q, lineIdx).num);
        q = this.exprPos;
      }
      if (q < end && toks[q].kind == TK_RPAREN) q++;
      if (q < end && toks[q].kind == TK_OP && toks[q].text == "=") q++;
      const rhs = this.evalExpr(toks, q, lineIdx);
      const rhsStr = rhs.isStr ? rhs.str : formatBasicNumber(rhs.num);
      const orig = hasIdx ? this.getStrArrayElem(targetVar, idx) : this.getStrScalar(targetVar);
      const updated = basicReplaceSlice(orig, pos1, hasLen, repLen, rhsStr);
      if (hasIdx) this.setStrArrayElem(targetVar, idx, updated);
      else this.setStrScalar(targetVar, updated);
      return;
    }

    // Parse comma-separated or chained '=' targets: `A, B = 0` or `A = B = 0`
    const targets = new Array<InputTarget>();
    let q = p;
    while (q < end) {
      if (toks[q].kind != TK_IDENT) {
        // Recover OCR `LET $S = ...`
        if (toks[q].text.startsWith("$") && toks[q].text.length > 1) {
          // handled below
        } else {
          break;
        }
      }
      let varName = toks[q].text;
      if (varName.startsWith("$")) varName = varName.slice(1) + "$";
      const isStr = varName.endsWith("$");
      const isInt = varName.endsWith("%");
      q++;
      let hasIndices = false;
      const indices = new Array<i32>();
      if (q < end && (toks[q].kind == TK_LPAREN || toks[q].kind == TK_LBRACK)) {
        const closeKind = toks[q].kind == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
        hasIndices = true;
        q++;
        while (q < end && toks[q].kind != closeKind) {
          const prevQ = q;
          indices.push(<i32>Math.trunc(this.evalExpr(toks, q, lineIdx).num));
          q = this.exprPos;
          if (q <= prevQ) q = prevQ + 1;
          if (q < end && toks[q].kind == TK_COMMA) q++;
        }
        if (q < end && toks[q].kind == closeKind) q++;
      }
      targets.push(new InputTarget(varName, isStr, isInt, false, hasIndices, indices));

      if (q < end && toks[q].kind == TK_COMMA) {
        // `A, B = 0`
        q++;
        continue;
      }
      if (q < end && toks[q].kind == TK_OP && toks[q].text == "=") {
        q++;
        // Check if chained assignment `A = B = 0` or `A = B(1) = 0`
        if (this.looksLikeChainedAssignLHS(toks, q, end)) {
          continue;
        }
        break;
      }
      // Handle `C,D:=0` (mnoply.bas line 70) -> `:` might split if `:`, wait `C,D:=0`
      break;
    }

    if (targets.length == 0 || q >= end) return;

    // Resumable multi-line DEF FN assignment (e.g. K%=FNAN%(A$(K%)) or LET Y=FNA(...))
    if (targets.length == 1 && toks[q].kind == TK_IDENT && toks[q].text.startsWith("FN")) {
      let fnName = toks[q].text;
      if (!this.userFns.has(fnName)) {
        const alt = fnName.endsWith("$") ? fnName.slice(0, fnName.length - 1) : fnName + "$";
        if (this.userFns.has(alt)) fnName = alt;
      }
      if (this.userFns.has(fnName)) {
        const fn = this.userFns.get(fnName);
        if (fn.isMultiLine) {
          let r = q + 1;
          const fnArgs = new Array<Value>();
          if (r < end && toks[r].kind == TK_LPAREN) {
            r++;
            while (r < end && toks[r].kind != TK_RPAREN) {
              const prevR = r;
              fnArgs.push(this.evalExpr(toks, r, lineIdx));
              r = this.exprPos;
              if (r <= prevR) r = prevR + 1;
              if (r < end && toks[r].kind == TK_COMMA) r++;
            }
            if (r < end && toks[r].kind == TK_RPAREN) r++;
          }
          if (r >= end) {
            const tgt = targets[0];
            const frame = this.pushFnFrame(fn, fnArgs, this.pcLineIdx, this.pcTokIdx);
            frame.hasTarget = true;
            frame.targetName = tgt.name;
            frame.targetIsStr = tgt.isStr;
            frame.targetHasIndices = tgt.hasIndices;
            frame.targetIndices = tgt.indices;
            this.pcLineIdx = fn.bodyLineIdx;
            this.pcTokIdx = fn.bodyTokIdx;
            return;
          }
        }
      }
    }

    const val = this.evalExpr(toks, q, lineIdx);
    for (let i = 0; i < targets.length; i++) {
      const tgt = targets[i];
      this.assignToTarget(tgt.name, tgt.isStr, tgt.hasIndices, tgt.indices, val);
    }
  }

  looksLikeChainedAssignLHS(toks: Array<Token>, pos: i32, end: i32): bool {
    // True if pattern from `pos` is `IDENT [ ( ... ) ] = ...` with NO other ops at depth 0 before `=`
    if (pos >= end || toks[pos].kind != TK_IDENT) return false;
    const u = toks[pos].text;
    // Builtins or FN calls aren't assignment targets
    let k = pos + 1;
    if (k < end && (toks[k].kind == TK_LPAREN || toks[k].kind == TK_LBRACK)) {
      const openK = toks[k].kind;
      const closeK = openK == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
      let d: i32 = 1;
      k++;
      while (k < end && d > 0) {
        if (toks[k].kind == openK) d++;
        else if (toks[k].kind == closeK) d--;
        k++;
      }
    }
    return k < end && toks[k].kind == TK_OP && toks[k].text == "=" && !u.startsWith("FN");
  }

  execFor(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    if (p >= end || toks[p].kind != TK_IDENT) return;
    const varName = toks[p].text;
    const isInt = varName.endsWith("%");
    p++;
    if (p < end && toks[p].kind == TK_OP && toks[p].text == "=") p++;
    const startVal = this.evalExpr(toks, p, lineIdx).num;
    p = this.exprPos;

    if (p >= end || toks[p].kind != TK_KW || toks[p].kw != KW_TO) {
      // Handle OCR `T02` / `T03` (life2.bas `FORB=1T02`, `FORK1=1T03`)
      if (p < end && toks[p].kind == TK_IDENT && toks[p].text.startsWith("T0") && toks[p].text.length > 2) {
        const restNum = parseBasicNumber(toks[p].text.slice(2));
        if (!isNaN(restNum)) {
          this.finishForSetup(varName, isInt, startVal, restNum, 1.0, toks, p + 1, end, lineIdx);
          return;
        }
      }
      this.setError(2, "EXPECTED TO IN FOR", lineIdx, p);
      return;
    }
    p++;
    const limitVal = this.evalExpr(toks, p, lineIdx).num;
    p = this.exprPos;
    let stepVal: f64 = 1.0;
    if (p < end && toks[p].kind == TK_KW && toks[p].kw == KW_STEP) {
      p++;
      stepVal = this.evalExpr(toks, p, lineIdx).num;
      p = this.exprPos;
    }
    this.finishForSetup(varName, isInt, startVal, limitVal, stepVal, toks, p, end, lineIdx);
  }

  finishForSetup(
    varName: string,
    isInt: bool,
    startVal: f64,
    limitVal: f64,
    stepVal: f64,
    toks: Array<Token>,
    afterPos: i32,
    end: i32,
    lineIdx: i32
  ): void {
    this.setNumScalar(varName, startVal);

    // Unwind any existing active FOR frame for same variable
    for (let i = this.forStack.length - 1; i >= 0; i--) {
      if (this.forStack[i].varName == varName) {
        while (this.forStack.length > i) this.forStack.pop();
        break;
      }
    }

    const ok = stepVal >= 0.0 ? startVal <= limitVal : startVal >= limitVal;
    if (!ok) {
      // Top-tested zero-trip: skip forward to matching NEXT
      this.skipPastMatchingNext(varName, lineIdx, afterPos);
      return;
    }

    const frame = new ForFrame(
      varName,
      isInt,
      limitVal,
      stepVal,
      this.pcLineIdx,
      this.pcTokIdx
    );
    this.forStack.push(frame);
  }

  execWhileUntilBlock(toks: Array<Token>, start: i32, end: i32, lineIdx: i32): void {
    const isUntil = toks[start].kw == KW_UNTIL;
    const cond = this.evalExpr(toks, start + 1, lineIdx).num;
    const ok = isUntil ? cond == 0.0 : cond != 0.0;
    if (!ok) {
      this.skipPastMatchingNext("", lineIdx, end);
      return;
    }
    const frame = new ForFrame("", false, 0.0, 0.0, this.pcLineIdx, this.pcTokIdx);
    frame.isWhileUntil = true;
    frame.isUntil = isUntil;
    frame.condLineIdx = lineIdx;
    frame.condTokIdx = start + 1;
    this.forStack.push(frame);
  }

  skipPastMatchingNext(targetVar: string, startLineIdx: i32, startTokIdx: i32): void {
    let depth: i32 = 1;
    let li = startLineIdx;
    let ti = startTokIdx;
    while (li < this.program.length) {
      const toks = this.program[li].tokens;
      while (ti < toks.length) {
        const t = toks[ti];
        if (t.kind == TK_KW) {
          if (t.kw == KW_FOR || t.kw == KW_WHILE || t.kw == KW_UNTIL) {
            // Only count block FOR/WHILE/UNTIL at statement start (not modifiers!)
            if (ti == 0 || toks[ti - 1].kind == TK_SEP || (toks[ti - 1].kind == TK_KW && (toks[ti - 1].kw == KW_THEN || toks[ti - 1].kw == KW_ELSE))) {
              depth++;
            }
          } else if (t.kw == KW_NEXT) {
            // Count comma-separated vars in NEXT I, J
            let q = ti + 1;
            while (true) {
              depth--;
              if (depth == 0) {
                while (q < toks.length && toks[q].kind != TK_SEP && toks[q].kind != TK_EOF && !(toks[q].kind == TK_KW && toks[q].kw == KW_ELSE)) {
                  q++;
                }
                if (q < toks.length && toks[q].kind == TK_SEP) {
                  this.pcLineIdx = li;
                  this.pcTokIdx = q + 1;
                } else {
                  this.pcLineIdx = li + 1;
                  this.pcTokIdx = 0;
                }
                return;
              }
              if (q < toks.length && toks[q].kind == TK_IDENT) q++;
              if (q < toks.length && toks[q].kind == TK_COMMA) {
                q++;
                continue;
              }
              break;
            }
          }
        }
        ti++;
      }
      li++;
      ti = 0;
    }
    this.pcLineIdx = this.program.length;
    this.pcTokIdx = 0;
  }

  execNext(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    if (this.forStack.length == 0) {
      // Tolerate orphaned NEXT (e.g. from OCR loop mismatch) or skip cleanly
      return;
    }
    // Parse optional comma-separated loop variable list (`NEXT J, I`)
    const vars = new Array<string>();
    let q = p;
    while (q < end) {
      if (toks[q].kind == TK_IDENT) {
        vars.push(toks[q].text);
        q++;
        if (q < end && toks[q].kind == TK_COMMA) {
          q++;
          continue;
        }
      }
      break;
    }
    if (vars.length == 0) vars.push("");

    for (let vi = 0; vi < vars.length; vi++) {
      const vname = vars[vi];
      if (this.forStack.length == 0) return;

      if (vname.length > 0) {
        let matchIdx: i32 = -1;
        for (let k = this.forStack.length - 1; k >= 0; k--) {
          if (this.forStack[k].varName == vname) {
            matchIdx = k;
            break;
          }
        }
        if (matchIdx < 0) {
          // Graceful tolerance if single var OCR mismatch (e.g. dogs.bas FOR I3 ... NEXT J3)
          if (vars.length == 1) matchIdx = this.forStack.length - 1;
          else continue;
        }
        while (this.forStack.length - 1 > matchIdx) {
          this.forStack.pop();
        }
      }

      const frame = this.forStack[this.forStack.length - 1];
      if (frame.isWhileUntil) {
        const condToks = this.program[frame.condLineIdx].tokens;
        const condVal = this.evalExpr(condToks, frame.condTokIdx, frame.condLineIdx).num;
        const ok = frame.isUntil ? condVal == 0.0 : condVal != 0.0;
        if (ok) {
          this.pcLineIdx = frame.bodyLineIdx;
          this.pcTokIdx = frame.bodyTokIdx;
          return;
        }
        this.forStack.pop();
        continue;
      }

      const nextVal = this.getNumScalar(frame.varName) + frame.step;
      this.setNumScalar(frame.varName, nextVal);
      const cont = frame.step >= 0.0 ? nextVal <= frame.limit + 1e-11 : nextVal >= frame.limit - 1e-11;
      if (cont) {
        this.pcLineIdx = frame.bodyLineIdx;
        this.pcTokIdx = frame.bodyTokIdx;
        return;
      }
      this.forStack.pop();
    }
  }

  execDim(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    // Check `DIM #ch, Q$(40%)=25, L%(40), ...` virtual array file binding
    if (p < end && toks[p].kind == TK_HASH) {
      p++;
      const ch = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
      p = this.exprPos;
      if (p < end && toks[p].kind == TK_COMMA) p++;
      let slotIdx: i32 = 0;
      while (p < end) {
        if (toks[p].kind != TK_IDENT) break;
        const name = toks[p].text;
        const isStr = name.endsWith("$");
        const isInt = name.endsWith("%");
        p++;
        let ub: i32 = 10;
        if (p < end && (toks[p].kind == TK_LPAREN || toks[p].kind == TK_LBRACK)) {
          const closeK = toks[p].kind == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
          p++;
          ub = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
          p = this.exprPos;
          if (p < end && toks[p].kind == closeK) p++;
        }
        let width: i32 = 0;
        if (p < end && toks[p].kind == TK_OP && toks[p].text == "=") {
          p++;
          width = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
          p = this.exprPos;
        }
        this.vfs.bindVirtualArray(
          ch,
          slotIdx,
          new VirtualBinding(name, isStr, isInt, ub, width),
          this.numArrays,
          this.strArrays
        );
        slotIdx++;
        if (p < end && toks[p].kind == TK_COMMA) p++;
        else break;
      }
      return;
    }

    while (p < end) {
      if (toks[p].kind != TK_IDENT) break;
      const name = toks[p].text;
      p++;
      if (p < end && (toks[p].kind == TK_LPAREN || toks[p].kind == TK_LBRACK)) {
        const isBracket = toks[p].kind == TK_LBRACK;
        const closeK = isBracket ? TK_RBRACK : TK_RPAREN;
        p++;
        const dims = new Array<i32>();
        while (p < end && toks[p].kind != closeK) {
          const prevP = p;
          dims.push(<i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num));
          p = this.exprPos;
          if (p <= prevP) p = prevP + 1;
          if (p < end && toks[p].kind == TK_COMMA) p++;
        }
        if (p < end && toks[p].kind == closeK) p++;

        if (name.endsWith("$")) {
          // HP `DIM Z$[3]` (1D bracketed string declaration) declares a scalar string capacity, not a string array!
          if (isBracket && dims.length == 1) {
            if (!this.strScalars.has(name)) this.strScalars.set(name, "");
          } else {
            ensureStrArray(this.strArrays, name, this.optionBase, dims);
          }
        } else {
          ensureNumArray(this.numArrays, name, this.optionBase, dims);
        }
      }
      if (p < end && toks[p].kind == TK_COMMA) p++;
      else break;
    }
  }

  execRead(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    // Check `READ #ch, ...`
    let ch: i32 = 0;
    if (p < end && toks[p].kind == TK_HASH) {
      p++;
      ch = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
      p = this.exprPos;
      if (p < end && toks[p].kind == TK_COMMA) p++;
    }

    while (p < end) {
      if (toks[p].kind != TK_IDENT) break;
      const name = toks[p].text;
      const isStr = name.endsWith("$");
      p++;
      let hasIdx = false;
      const idx = new Array<i32>();
      if (p < end && (toks[p].kind == TK_LPAREN || toks[p].kind == TK_LBRACK)) {
        const closeK = toks[p].kind == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
        hasIdx = true;
        p++;
        while (p < end && toks[p].kind != closeK) {
          const prevP = p;
          idx.push(<i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num));
          p = this.exprPos;
          if (p <= prevP) p = prevP + 1;
          if (p < end && toks[p].kind == TK_COMMA) p++;
        }
        if (p < end && toks[p].kind == closeK) p++;
      }

      if (ch > 0) {
        const valStr = this.readNextFileField(ch, lineIdx, p);
        if (this.status != STATUS_RUNNING) return;
        const val = isStr ? Value.fromStr(valStr) : Value.fromNum(basicVal(valStr));
        this.assignToTarget(name, isStr, hasIdx, idx, val);
      } else {
        if (this.dataCursor >= this.dataItems.length) {
          this.setError(4, "OUT OF DATA", lineIdx, p);
          return;
        }
        const item = this.dataItems[this.dataCursor++];
        const val = isStr ? Value.fromStr(item.raw) : Value.fromNum(basicVal(item.raw));
        this.assignToTarget(name, isStr, hasIdx, idx, val);
      }

      if (p < end && toks[p].kind == TK_COMMA) p++;
      else break;
    }
  }

  execRestore(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    if (p < end && toks[p].kind == TK_HASH) {
      p++;
      const ch = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
      if (this.vfs.channels.has(ch)) {
        this.vfs.channels.get(ch).readCursor = 0;
      }
      return;
    }
    if (p < end && toks[p].kind == TK_NUMBER) {
      const targetLine = <i32>toks[p].numVal;
      for (let i = 0; i < this.dataItems.length; i++) {
        if (this.dataItems[i].lineNum >= targetLine) {
          this.dataCursor = i;
          return;
        }
      }
      this.dataCursor = this.dataItems.length;
      return;
    }
    if (p < end && toks[p].kind == TK_IDENT && this.labelMap.has(toks[p].text)) {
      const targetLine = this.program[this.labelMap.get(toks[p].text)].lineNum;
      for (let i = 0; i < this.dataItems.length; i++) {
        if (this.dataItems[i].lineNum >= targetLine) {
          this.dataCursor = i;
          return;
        }
      }
      this.dataCursor = this.dataItems.length;
      return;
    }
    this.dataCursor = 0;
  }

  execPrint(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    // Check channel `#ch,`
    let ch: i32 = 0;
    if (p < end && toks[p].kind == TK_HASH) {
      p++;
      ch = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
      p = this.exprPos;
      if (p < end && (toks[p].kind == TK_COMMA || toks[p].kind == TK_SEMI)) p++;
    }

    // Check `PRINT USING`
    if (p < end && toks[p].kind == TK_KW && toks[p].kw == KW_USING) {
      this.execPrintUsing(toks, p + 1, end, lineIdx, ch);
      return;
    }

    let trailingSep = false;
    let fileLine = "";
    while (p < end) {
      const t = toks[p];
      if (t.kind == TK_COMMA) {
        if (ch > 0) fileLine += ",";
        else this.emitPrintZone();
        trailingSep = true;
        p++;
        continue;
      }
      if (t.kind == TK_SEMI) {
        trailingSep = true;
        p++;
        continue;
      }
      trailingSep = false;

      // Formatting calls TAB(...) / SPC(...) / SPA(...) / LIN(...)
      if (t.kind == TK_IDENT && (t.text == "TAB" || t.text == "SPC" || t.text == "SPA" || t.text == "LIN")) {
        const fn = t.text;
        p++;
        let arg: i32 = 0;
        if (p < end && toks[p].kind == TK_LPAREN) {
          p++;
          arg = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
          p = this.exprPos;
          if (p < end && toks[p].kind == TK_RPAREN) p++;
        }
        if (fn == "TAB") {
          if (arg < 0) arg = 0;
          if (this.termCols > 0 && arg >= this.termCols) arg = this.termCols - 1;
          if (arg > this.printCol && ch == 0) {
            this.emitSpaces(arg - this.printCol);
          }
        } else if (fn == "SPC" || fn == "SPA") {
          if (arg > 0) {
            if (ch > 0) {
              for (let k = 0; k < arg; k++) fileLine += " ";
            } else {
              this.emitSpaces(arg);
            }
          }
        } else if (fn == "LIN") {
          if (arg > 0 && ch == 0) {
            for (let k = 0; k < arg; k++) this.emitNewline();
          }
        }
        continue;
      }

      // Check OCR `PRINT D` / `PRINT ...` expression
      const prevP = p;
      const val = this.evalExpr(toks, p, lineIdx);
      p = this.exprPos;
      if (p <= prevP) p = prevP + 1;
      if (val.isStr) {
        if (ch > 0) fileLine += val.str;
        else this.emitText(val.str);
      } else {
        const formatted = (val.num < 0.0 ? "" : " ") + formatBasicNumber(val.num) + " ";
        if (ch > 0) fileLine += formatted;
        else this.emitText(formatted);
      }
    }

    if (ch > 0) {
      if (this.vfs.channels.has(ch)) {
        this.vfs.channels.get(ch).lines.push(fileLine);
      }
      return;
    }
    if (!trailingSep) {
      this.emitNewline();
    }
  }

  execPrintUsing(toks: Array<Token>, p: i32, end: i32, lineIdx: i32, ch: i32): void {
    if (p >= end) return;
    let image = "";
    if (toks[p].kind == TK_NUMBER && p + 1 < end && (toks[p + 1].kind == TK_COMMA || toks[p + 1].kind == TK_SEMI)) {
      const imgLineNum = <i32>toks[p].numVal;
      if (this.lineMap.has(imgLineNum)) {
        const pl = this.program[this.lineMap.get(imgLineNum)];
        image = pl.isImageLine ? pl.imageText : pl.rawText;
      }
      p += 2;
    } else {
      const iv = this.evalExpr(toks, p, lineIdx);
      image = iv.isStr ? iv.str : formatBasicNumber(iv.num);
      p = this.exprPos;
      if (p < end && (toks[p].kind == TK_COMMA || toks[p].kind == TK_SEMI)) p++;
    }

    const vals = new Array<Value>();
    let trailingSep = false;
    while (p < end) {
      if (toks[p].kind == TK_COMMA || toks[p].kind == TK_SEMI) {
        trailingSep = true;
        p++;
        continue;
      }
      trailingSep = false;
      const prevP = p;
      vals.push(this.evalExpr(toks, p, lineIdx));
      p = this.exprPos;
      if (p <= prevP) p = prevP + 1;
    }

    const formatted = formatPrintUsing(image, vals);
    if (ch > 0) {
      if (this.vfs.channels.has(ch)) {
        this.vfs.channels.get(ch).lines.push(formatted);
      }
      return;
    }
    this.emitText(formatted);
    if (!trailingSep) {
      this.emitNewline();
    }
  }

  readNextFileField(ch: i32, lineIdx: i32, tokIdx: i32): string {
    if (!this.vfs.channels.has(ch)) return "";
    const fc = this.vfs.channels.get(ch);
    if (fc.readCursor >= fc.lines.length) {
      if (fc.eofLine > 0 && this.lineMap.has(fc.eofLine)) {
        this.pcLineIdx = this.lineMap.get(fc.eofLine);
        this.pcTokIdx = 0;
        this.status = STATUS_RUNNING;
        return "";
      }
      this.setError(5, "END OF FILE ON #" + ch.toString(), lineIdx, tokIdx);
      return "";
    }
    const line = fc.lines[fc.readCursor++];
    return line;
  }

  execInput(toks: Array<Token>, start: i32, end: i32, lineIdx: i32): void {
    const kw = toks[start].kw;
    const isLineInput = kw == KW_LINPUT || kw == KW_INPUT_LINE;
    let p = start + 1;

    // Check channel `#ch,`
    if (p < end && toks[p].kind == TK_HASH) {
      p++;
      const ch = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
      p = this.exprPos;
      if (p < end && (toks[p].kind == TK_COMMA || toks[p].kind == TK_SEMI)) p++;

      // Channel input from KB: -> prompt user; or from file lines
      if (this.vfs.channels.has(ch) && !this.vfs.channels.get(ch).isKeyboard) {
        const fc = this.vfs.channels.get(ch);
        while (p < end) {
          if (toks[p].kind != TK_IDENT) break;
          const name = toks[p].text;
          const isStr = name.endsWith("$");
          p++;
          let hasIdx = false;
          const idx = new Array<i32>();
          if (p < end && (toks[p].kind == TK_LPAREN || toks[p].kind == TK_LBRACK)) {
            const closeK = toks[p].kind == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
            hasIdx = true;
            p++;
            while (p < end && toks[p].kind != closeK) {
              idx.push(<i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num));
              p = this.exprPos;
              if (p < end && toks[p].kind == TK_COMMA) p++;
            }
            if (p < end && toks[p].kind == closeK) p++;
          }
          if (fc.readCursor >= fc.lines.length) {
            if (fc.eofLine > 0 && this.lineMap.has(fc.eofLine)) {
              this.pcLineIdx = this.lineMap.get(fc.eofLine);
              this.pcTokIdx = 0;
              return;
            }
            this.setError(5, "END OF FILE ON #" + ch.toString(), lineIdx, p);
            return;
          }
          const lineData = fc.lines[fc.readCursor++];
          const v = isStr ? Value.fromStr(lineData) : Value.fromNum(basicVal(lineData));
          this.assignToTarget(name, isStr, hasIdx, idx, v);
          if (p < end && toks[p].kind == TK_COMMA) p++;
          else break;
        }
        return;
      }

      // Channel is "KB:" (life.bas!) -> interactive input line with trailing \r\n so LEFT$(..., LEN-2) works!
      this.inputState.reset();
      this.inputState.active = true;
      this.inputState.isLineInput = true;
      this.inputState.nextLineIdx = this.pcLineIdx;
      this.inputState.nextTokIdx = this.pcTokIdx;
      this.parseInputTargets(toks, p, end, lineIdx, true);
      this.emitText("? ");
      this.status = STATUS_NEED_INPUT;
      return;
    }

    // Standard console INPUT / LINPUT
    let suppressQ = false;
    if (p < end && toks[p].kind == TK_STRING) {
      this.emitText(toks[p].text);
      p++;
      if (p < end && toks[p].kind == TK_SEMI) {
        p++;
      } else if (p < end && toks[p].kind == TK_COMMA) {
        suppressQ = true;
        p++;
      }
    }

    this.inputState.reset();
    this.inputState.active = true;
    this.inputState.isLineInput = isLineInput;
    this.inputState.nextLineIdx = this.pcLineIdx;
    this.inputState.nextTokIdx = this.pcTokIdx;
    this.parseInputTargets(toks, p, end, lineIdx, false);

    // Buffered single-char stream (`INPUT $T(A)` / `INPUTSB(A)`) consumes queued chars without re-prompting
    if (
      this.inputState.isSingleChar &&
      this.inputState.targets.length > 0 &&
      this.inputState.targets[0].hasIndices &&
      this.charInputQueue.length > 0
    ) {
      const tgt = this.inputState.targets[0];
      const code = this.charInputQueue.shift();
      this.assignToTarget(tgt.name, false, tgt.hasIndices, tgt.indices, Value.fromNum(<f64>code));
      this.finishInputResume();
      return;
    }

    if (!suppressQ && !isLineInput && !this.inputState.isSingleChar) {
      this.emitText("? ");
    } else if (isLineInput && p == start + 1) {
      this.emitText("? ");
    }
    this.status = STATUS_NEED_INPUT;
  }

  parseInputTargets(
    toks: Array<Token>,
    p: i32,
    end: i32,
    lineIdx: i32,
    isKbChannel: bool
  ): void {
    while (p < end) {
      if (toks[p].kind != TK_IDENT) break;
      let rawName = toks[p].text;
      let isCharAscii = isKbChannel; // tag KB: line inputs to append \r\n if isKbChannel
      if (rawName.startsWith("$")) {
        rawName = rawName.slice(1);
        isCharAscii = true;
        this.inputState.isSingleChar = true;
      }
      const isStr = !this.inputState.isSingleChar && rawName.endsWith("$");
      const isInt = rawName.endsWith("%");
      p++;
      let hasIdx = false;
      const idx = new Array<i32>();
      if (p < end && (toks[p].kind == TK_LPAREN || toks[p].kind == TK_LBRACK)) {
        const closeK = toks[p].kind == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
        hasIdx = true;
        p++;
        while (p < end && toks[p].kind != closeK) {
          const prevP = p;
          idx.push(<i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num));
          p = this.exprPos;
          if (p <= prevP) p = prevP + 1;
          if (p < end && toks[p].kind == TK_COMMA) p++;
        }
        if (p < end && toks[p].kind == closeK) p++;
      }
      this.inputState.targets.push(
        new InputTarget(rawName, isStr, isInt, isCharAscii, hasIdx, idx)
      );
      if (p < end && toks[p].kind == TK_COMMA) p++;
      else break;
    }
  }

  provideInput(rawInput: string): i32 {
    if (this.status != STATUS_NEED_INPUT || !this.inputState.active) {
      return this.status;
    }
    let text = rawInput;
    if (text.endsWith("\r\n")) text = text.slice(0, text.length - 2);
    else if (text.endsWith("\n")) text = text.slice(0, text.length - 1);

    // 1. EduSystem single-char ASCII input (`INPUT $K` or `INPUT $T(A)`)
    if (this.inputState.isSingleChar && this.inputState.targets.length > 0) {
      const tgt = this.inputState.targets[0];
      // Look at `blkjak.bas` (`INPUT $K` -> 7-bit ASCII, e.g. 'Y'=89) vs `basbal`/`basbl1` (`INPUT $T(A)` -> mark parity 128 + ASCII, Enter = 141!)
      let code: f64;
      if (tgt.hasIndices) {
        // Array element single-char stream (`basbal`/`basbl1`): enqueue full line + CR (141)
        for (let i = 0; i < text.length; i++) {
          this.charInputQueue.push((text.charCodeAt(i) & 0x7f) | 0x80);
        }
        this.charInputQueue.push(141);
        code = <f64>this.charInputQueue.shift();
      } else {
        code = text.length > 0 ? <f64>text.charCodeAt(0) : 13.0;
      }
      this.assignToTarget(tgt.name, false, tgt.hasIndices, tgt.indices, Value.fromNum(code));
      this.finishInputResume();
      return this.status;
    }

    // 2. LINPUT / INPUT LINE
    if (this.inputState.isLineInput && this.inputState.targets.length > 0) {
      const tgt = this.inputState.targets[0];
      if (tgt.isCharAscii) {
        // `INPUT LINE #1, B$(C%)` from "KB:" (life.bas!) -> empty line triggers EOF -> ON ERROR
        if (text.length == 0) {
          this.inputState.reset();
          this.setError(5, "END OF KB INPUT", this.pcLineIdx, this.pcTokIdx);
          return this.status;
        }
        this.assignToTarget(tgt.name, true, tgt.hasIndices, tgt.indices, Value.fromStr(text + "\r\n"));
        this.finishInputResume();
        return this.status;
      }
      // EduSystem LINPUT A$ (hello.bas!): sets A$ AND populates A$(0)/A$(1..) chunks
      this.setStrScalar(tgt.name, text);
      this.linPutLengths.set(tgt.name, text.length);
      const chunks = (text.length + 4) / 5 + 1;
      const dims = new Array<i32>(1);
      dims[0] = chunks > 10 ? chunks : 10;
      const arr = ensureStrArray(this.strArrays, tgt.name, 0, dims);
      arr.set([0], text.length.toString());
      let k: i32 = 1;
      for (let i = 0; i < text.length; i += 5) {
        const end = i + 5 < text.length ? i + 5 : text.length;
        arr.set([k], text.slice(i, end));
        k++;
      }
      this.finishInputResume();
      return this.status;
    }

    // 3. MAT INPUT
    if (this.inputState.isMatInput) {
      const items = this.parseInputCsvLine(text);
      const name = this.inputState.matName;
      if (this.inputState.matIsStr) {
        const dims = new Array<i32>(1);
        dims[0] = items.length > 10 ? items.length : 10;
        const arr = ensureStrArray(this.strArrays, name, 0, dims);
        for (let i = 0; i < items.length; i++) {
          arr.set([i + 1], items[i]);
        }
        this.lastMatNum = items.length;
      } else {
        const dims = new Array<i32>(1);
        dims[0] = items.length > 10 ? items.length : 10;
        const arr = ensureNumArray(this.numArrays, name, 0, dims);
        for (let i = 0; i < items.length; i++) {
          const n = parseBasicNumber(items[i]);
          arr.set([i + 1], isNaN(n) ? 0.0 : n);
        }
        this.lastMatNum = items.length;
      }
      this.finishInputResume();
      return this.status;
    }

    // 4. Standard comma-separated INPUT
    const items = this.parseInputCsvLine(text);
    const needCount = this.inputState.targets.length - this.inputState.targetIdx;
    if (items.length < needCount && this.inputState.targets.length > 1) {
      // Process what we got so far, ask `?? ` for the rest
      for (let i = 0; i < items.length; i++) {
        const tgt = this.inputState.targets[this.inputState.targetIdx];
        if (!tgt.isStr) {
          const nv = parseBasicNumber(items[i]);
          if (isNaN(nv)) {
            this.emitText("?REDO FROM START\n? ");
            this.inputState.targetIdx = 0;
            return this.status;
          }
          this.assignToTarget(tgt.name, false, tgt.hasIndices, tgt.indices, Value.fromNum(nv));
        } else {
          this.assignToTarget(tgt.name, true, tgt.hasIndices, tgt.indices, Value.fromStr(items[i]));
        }
        this.inputState.targetIdx++;
      }
      this.emitText("?? ");
      return this.status;
    }

    for (let i = 0; this.inputState.targetIdx < this.inputState.targets.length; i++) {
      const tgt = this.inputState.targets[this.inputState.targetIdx];
      const rawItem = i < items.length ? items[i] : "";
      if (!tgt.isStr) {
        if (rawItem.length == 0) {
          this.assignToTarget(tgt.name, false, tgt.hasIndices, tgt.indices, Value.fromNum(0.0));
        } else {
          const nv = parseBasicNumber(rawItem);
          if (isNaN(nv)) {
            this.emitText("?REDO FROM START\n? ");
            this.inputState.targetIdx = 0;
            return this.status;
          }
          this.assignToTarget(tgt.name, false, tgt.hasIndices, tgt.indices, Value.fromNum(nv));
        }
      } else {
        this.assignToTarget(tgt.name, true, tgt.hasIndices, tgt.indices, Value.fromStr(rawItem));
      }
      this.inputState.targetIdx++;
    }

    this.finishInputResume();
    return this.status;
  }

  finishInputResume(): void {
    const nextLine = this.inputState.nextLineIdx;
    const nextTok = this.inputState.nextTokIdx;
    const wasSingleCharArray =
      this.inputState.isSingleChar &&
      this.inputState.targets.length > 0 &&
      this.inputState.targets[0].hasIndices &&
      this.inputState.pendingItems.length > 0;
    this.pcLineIdx = nextLine;
    this.pcTokIdx = nextTok;
    this.inputState.reset();
    this.status = STATUS_RUNNING;
    if (this.modLoops.length > 0) {
      const top = this.modLoops[this.modLoops.length - 1];
      this.advanceTopModLoopIfReady(top.lineIdx, top.stmtStartTok);
    }
    if (wasSingleCharArray) {
      // Buffered single-char stream in basbal/basbl1 doesn't re-prompt for remaining chars of same input line
    }
  }

  parseInputCsvLine(text: string): Array<string> {
    const out = new Array<string>();
    const len = text.length;
    let i: i32 = 0;
    if (trimAscii(text).length == 0) {
      out.push("");
      return out;
    }
    while (i < len) {
      while (i < len && isZeroOrSpace(text.charCodeAt(i))) i++;
      if (i >= len) {
        out.push("");
        break;
      }
      if (text.charCodeAt(i) == 34) {
        i++;
        let s = "";
        while (i < len && text.charCodeAt(i) != 34) {
          s += text.slice(i, i + 1);
          i++;
        }
        if (i < len && text.charCodeAt(i) == 34) i++;
        out.push(s);
        while (i < len && isZeroOrSpace(text.charCodeAt(i))) i++;
        if (i < len && text.charCodeAt(i) == 44) i++;
      } else {
        const start = i;
        while (i < len && text.charCodeAt(i) != 44) i++;
        out.push(trimAscii(text.slice(start, i)));
        if (i < len && text.charCodeAt(i) == 44) i++;
      }
    }
    return out;
  }

  // ---- MAT & CHANGE & FILE I/O ----

  parseOptionalMatDims(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): Array<i32> | null {
    if (p < end && (toks[p].kind == TK_LPAREN || toks[p].kind == TK_LBRACK)) {
      const closeK = toks[p].kind == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
      this.exprPos = p + 1;
      const dims = new Array<i32>();
      while (this.exprPos < end && toks[this.exprPos].kind != closeK) {
        const prevPos = this.exprPos;
        dims.push(<i32>Math.trunc(this.evalExpr(toks, this.exprPos, lineIdx).num));
        if (this.exprPos <= prevPos) this.exprPos = prevPos + 1;
        if (this.exprPos < end && toks[this.exprPos].kind == TK_COMMA) this.exprPos++;
      }
      if (this.exprPos < end && toks[this.exprPos].kind == closeK) this.exprPos++;
      return dims;
    }
    this.exprPos = p;
    return null;
  }

  execMat(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    if (p >= end) return;
    const kw = toks[p].kind == TK_KW ? toks[p].kw : KW_NONE;

    if (kw == KW_READ) {
      p++;
      while (p < end && toks[p].kind == TK_IDENT) {
        const name = toks[p].text;
        p++;
        const optDims = this.parseOptionalMatDims(toks, p, end, lineIdx);
        p = this.exprPos;
        if (name.endsWith("$")) {
          const arr = ensureStrArray(this.strArrays, name, this.optionBase, optDims);
          if (arr.dims.length == 1) {
            for (let i = 1; i <= arr.dims[0]; i++) {
              if (this.dataCursor >= this.dataItems.length) {
                this.setError(4, "OUT OF DATA", lineIdx, p);
                return;
              }
              arr.set([i], this.dataItems[this.dataCursor++].raw);
            }
          } else if (arr.dims.length == 2) {
            for (let r = 1; r <= arr.dims[0]; r++) {
              for (let c = 1; c <= arr.dims[1]; c++) {
                if (this.dataCursor >= this.dataItems.length) {
                  this.setError(4, "OUT OF DATA", lineIdx, p);
                  return;
                }
                arr.set([r, c], this.dataItems[this.dataCursor++].raw);
              }
            }
          }
        } else {
          const arr = ensureNumArray(this.numArrays, name, this.optionBase, optDims);
          if (arr.dims.length == 1) {
            for (let i = 1; i <= arr.dims[0]; i++) {
              if (this.dataCursor >= this.dataItems.length) {
                this.setError(4, "OUT OF DATA", lineIdx, p);
                return;
              }
              arr.set([i], basicVal(this.dataItems[this.dataCursor++].raw));
            }
          } else if (arr.dims.length == 2) {
            for (let r = 1; r <= arr.dims[0]; r++) {
              for (let c = 1; c <= arr.dims[1]; c++) {
                if (this.dataCursor >= this.dataItems.length) {
                  this.setError(4, "OUT OF DATA", lineIdx, p);
                  return;
                }
                arr.set([r, c], basicVal(this.dataItems[this.dataCursor++].raw));
              }
            }
          }
        }
        if (p < end && toks[p].kind == TK_COMMA) p++;
        else break;
      }
      return;
    }

    if (kw == KW_PRINT) {
      p++;
      while (p < end && toks[p].kind == TK_IDENT) {
        const name = toks[p].text;
        p++;
        let dense = false;
        if (p < end && toks[p].kind == TK_SEMI) {
          dense = true;
          p++;
        } else if (p < end && toks[p].kind == TK_COMMA) {
          p++;
        }
        if (name.endsWith("$")) {
          const arr = this.getOrAutoStrArray(name, 1);
          if (arr.dims.length == 1) {
            for (let i = 1; i <= arr.dims[0]; i++) {
              this.emitText(arr.get([i]));
              if (dense) this.emitText(" ");
              else this.emitPrintZone();
            }
            this.emitNewline();
          } else if (arr.dims.length == 2) {
            for (let r = 1; r <= arr.dims[0]; r++) {
              for (let c = 1; c <= arr.dims[1]; c++) {
                this.emitText(arr.get([r, c]));
                if (dense) this.emitText(" ");
                else this.emitPrintZone();
              }
              this.emitNewline();
            }
          }
        } else {
          const arr = this.getOrAutoNumArray(name, 1);
          if (arr.dims.length == 1) {
            for (let i = 1; i <= arr.dims[0]; i++) {
              const v = arr.get([i]);
              this.emitText((v < 0.0 ? "" : " ") + formatBasicNumber(v) + " ");
              if (!dense) this.emitPrintZone();
            }
            this.emitNewline();
          } else if (arr.dims.length == 2) {
            for (let r = 1; r <= arr.dims[0]; r++) {
              for (let c = 1; c <= arr.dims[1]; c++) {
                const v = arr.get([r, c]);
                this.emitText((v < 0.0 ? "" : " ") + formatBasicNumber(v) + " ");
                if (!dense) this.emitPrintZone();
              }
              this.emitNewline();
            }
          }
        }
      }
      return;
    }

    if (kw == KW_INPUT) {
      p++;
      if (p >= end || toks[p].kind != TK_IDENT) return;
      const name = toks[p].text;
      this.inputState.reset();
      this.inputState.active = true;
      this.inputState.isMatInput = true;
      this.inputState.matName = name;
      this.inputState.matIsStr = name.endsWith("$");
      this.inputState.nextLineIdx = this.pcLineIdx;
      this.inputState.nextTokIdx = this.pcTokIdx;
      this.emitText("? ");
      this.status = STATUS_NEED_INPUT;
      return;
    }

    // MAT A = ...
    if (toks[p].kind != TK_IDENT) return;
    const dstName = toks[p].text;
    p++;
    if (p >= end || toks[p].kind != TK_OP || toks[p].text != "=") return;
    p++;
    if (p >= end) return;

    const rhsTok = toks[p];
    if (rhsTok.kind == TK_KW) {
      if (rhsTok.kw == KW_ZER || rhsTok.kw == KW_CON || rhsTok.kw == KW_IDN || rhsTok.kw == KW_NULS) {
        const optDims = this.parseOptionalMatDims(toks, p + 1, end, lineIdx);
        if (dstName.endsWith("$")) {
          const arr = ensureStrArray(this.strArrays, dstName, this.optionBase, optDims);
          matFillStr(arr, "");
        } else {
          const arr = ensureNumArray(this.numArrays, dstName, this.optionBase, optDims);
          if (rhsTok.kw == KW_ZER) matFill(arr, 0.0);
          else if (rhsTok.kw == KW_CON) matFill(arr, 1.0);
          else if (rhsTok.kw == KW_IDN) matFillIdn(arr);
        }
        return;
      }
      if (rhsTok.kw == KW_TRN || rhsTok.kw == KW_INV) {
        p++;
        if (p < end && toks[p].kind == TK_LPAREN) p++;
        if (p >= end || toks[p].kind != TK_IDENT) return;
        const srcName = toks[p].text;
        const src = this.getOrAutoNumArray(srcName, 2);
        const dst = ensureNumArray(this.numArrays, dstName, this.optionBase, null);
        if (rhsTok.kw == KW_TRN) {
          matTrn(dst, src);
        } else {
          const res = matInv(dst, src);
          this.lastDet = res.det;
        }
        return;
      }
    }

    if (rhsTok.kind == TK_IDENT && rhsTok.text == "RND") {
      const optDims = this.parseOptionalMatDims(toks, p + 1, end, lineIdx);
      const arr = ensureNumArray(this.numArrays, dstName, this.optionBase, optDims);
      matFillRnd(arr, this.rng);
      return;
    }

    // MAT C = (scalarExpr) * A
    if (rhsTok.kind == TK_LPAREN) {
      const scalar = this.evalExpr(toks, p + 1, lineIdx).num;
      let q = this.exprPos;
      if (q < end && toks[q].kind == TK_RPAREN) q++;
      if (q < end && toks[q].kind == TK_OP && toks[q].text == "*") q++;
      if (q < end && toks[q].kind == TK_IDENT) {
        const src = this.getOrAutoNumArray(toks[q].text, 1);
        const dst = ensureNumArray(this.numArrays, dstName, this.optionBase, null);
        matScalarMul(dst, scalar, src);
      }
      return;
    }

    // MAT C = A [ + | - | * B ]
    if (rhsTok.kind == TK_IDENT) {
      const aName = rhsTok.text;
      p++;
      if (p < end && toks[p].kind == TK_OP && (toks[p].text == "+" || toks[p].text == "-" || toks[p].text == "*")) {
        const op = toks[p].text;
        p++;
        if (p < end && toks[p].kind == TK_IDENT) {
          const bName = toks[p].text;
          const a = this.getOrAutoNumArray(aName, 2);
          const b = this.getOrAutoNumArray(bName, 2);
          const dst = ensureNumArray(this.numArrays, dstName, this.optionBase, null);
          if (op == "*") matMul(dst, a, b);
          else matAddSub(dst, a, b, op == "-");
        }
        return;
      }
      if (dstName.endsWith("$")) {
        const src = this.getOrAutoStrArray(aName, 1);
        const dst = ensureStrArray(this.strArrays, dstName, this.optionBase, null);
        matCopyStr(dst, src);
      } else {
        const src = this.getOrAutoNumArray(aName, 1);
        const dst = ensureNumArray(this.numArrays, dstName, this.optionBase, null);
        matCopyNum(dst, src);
      }
    }
  }

  execChange(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    // CHANGE src TO dst
    if (p >= end) return;
    let srcIsStr = false;
    let srcStr = "";
    let srcArrName = "";

    // Check if source is string expression or numeric array
    if (toks[p].kind == TK_STRING || (toks[p].kind == TK_IDENT && toks[p].text.endsWith("$"))) {
      srcIsStr = true;
      const sv = this.evalExpr(toks, p, lineIdx);
      srcStr = sv.isStr ? sv.str : "";
      p = this.exprPos;
    } else if (toks[p].kind == TK_IDENT) {
      srcArrName = toks[p].text;
      p++;
    } else {
      return;
    }

    if (p < end && toks[p].kind == TK_KW && toks[p].kw == KW_TO) p++;
    if (p >= end || toks[p].kind != TK_IDENT) return;
    const dstName = toks[p].text;
    p++;
    let dstHasIdx = false;
    const dstIdx = new Array<i32>();
    if (p < end && (toks[p].kind == TK_LPAREN || toks[p].kind == TK_LBRACK)) {
      const closeK = toks[p].kind == TK_LBRACK ? TK_RBRACK : TK_RPAREN;
      dstHasIdx = true;
      p++;
      while (p < end && toks[p].kind != closeK) {
        const prevP = p;
        dstIdx.push(<i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num));
        p = this.exprPos;
        if (p <= prevP) p = prevP + 1;
        if (p < end && toks[p].kind == TK_COMMA) p++;
      }
    }

    if (srcIsStr) {
      // String -> numeric array: arr(0) = len, arr(1..len) = ASCII codes
      const dims = new Array<i32>(1);
      dims[0] = srcStr.length > 10 ? srcStr.length : 10;
      let arr: NumArray;
      if (this.numArrays.has(dstName)) {
        arr = this.numArrays.get(dstName);
        if (arr.dims.length == 1 && arr.dims[0] < srcStr.length) {
          arr = ensureNumArray(this.numArrays, dstName, 0, dims);
        }
      } else {
        arr = ensureNumArray(this.numArrays, dstName, 0, dims);
      }
      arr.set([0], <f64>srcStr.length);
      for (let i = 0; i < srcStr.length; i++) {
        arr.set([i + 1], <f64>srcStr.charCodeAt(i));
      }
    } else {
      // Numeric array -> string (or string array element)
      const arr = this.getOrAutoNumArray(srcArrName, 1);
      const len = <i32>Math.trunc(arr.get([0]));
      let out = "";
      for (let i = 1; i <= len; i++) {
        out += String.fromCharCode((<i32>Math.trunc(arr.get([i]))) & 0x7f);
      }
      if (dstHasIdx) {
        this.setStrArrayElem(dstName, dstIdx, out);
      } else {
        this.setStrScalar(dstName, out);
      }
    }
  }

  execOpen(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    // Support BOTH DEC BASIC-PLUS `OPEN filename$ [FOR INPUT|OUTPUT] AS FILE #ch`
    // AND EduSystem `OPEN ch, filename$` (like dogs.bas: `OPEN 8,"WINS"`)
    if (p >= end) return;
    if (toks[p].kind == TK_NUMBER) {
      const ch = <i32>Math.trunc(toks[p].numVal);
      p++;
      if (p < end && toks[p].kind == TK_COMMA) p++;
      const fname = p < end ? this.evalExpr(toks, p, lineIdx).str : "";
      this.vfs.openChannel(ch, fname, false);
      return;
    }

    const fval = this.evalExpr(toks, p, lineIdx);
    const fname = fval.isStr ? fval.str : "";
    p = this.exprPos;
    let isOutput = false;
    let isForInput = false;
    let ch: i32 = 1;
    while (p < end) {
      const t = toks[p];
      if (t.kind == TK_KW && t.kw == KW_OUTPUT) isOutput = true;
      else if (t.kind == TK_KW && t.kw == KW_INPUT) isForInput = true;
      else if (t.kind == TK_KW && t.kw == KW_FILE) {
        p++;
        if (p < end && toks[p].kind == TK_HASH) p++;
        if (p < end) {
          ch = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
          p = this.exprPos;
          continue;
        }
      }
      p++;
    }
    if (isForInput && !isOutput && fname.toUpperCase() != "KB:" && !this.vfs.files.has(fname.toUpperCase())) {
      this.setError(6, "FILE NOT FOUND: " + fname, lineIdx, p);
      return;
    }
    this.vfs.openChannel(ch, fname, isOutput);
  }

  execClose(toks: Array<Token>, p: i32, end: i32, lineIdx: i32): void {
    while (p < end) {
      if (toks[p].kind == TK_HASH) p++;
      const ch = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
      p = this.exprPos;
      this.vfs.closeChannel(ch, this.numArrays, this.strArrays);
      if (p < end && toks[p].kind == TK_COMMA) p++;
      else break;
    }
  }

  execGetPut(toks: Array<Token>, p: i32, end: i32, lineIdx: i32, isPut: bool): void {
    // EduSystem random record I/O: GET ch, recLineId, recNum / PUT ch, recLineId, recNum
    if (p < end && toks[p].kind == TK_HASH) p++;
    const ch = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
    p = this.exprPos;
    if (p < end && toks[p].kind == TK_COMMA) p++;
    const recLineId = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);
    p = this.exprPos;
    if (p < end && toks[p].kind == TK_COMMA) p++;
    const recNum = <i32>Math.trunc(this.evalExpr(toks, p, lineIdx).num);

    const varName = this.vfs.recordLineToVar.has(recLineId)
      ? this.vfs.recordLineToVar.get(recLineId)
      : "V";
    if (isPut) {
      this.vfs.putRecord(ch, recNum, this.getNumScalar(varName));
    } else {
      this.setNumScalar(varName, this.vfs.getRecord(ch, recNum));
    }
  }
}
