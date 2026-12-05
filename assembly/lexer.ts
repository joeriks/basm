import {
  Token,
  ProgramLine,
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
  isDigitChar,
  isAlphaChar,
  isAlphaNumChar,
  isSpaceChar,
  trimAscii,
  trimLeftAscii,
  parseBasicNumber,
} from "./types";

export class PreprocessedLine {
  lineNum: i32;
  rawText: string;
  hasExplicitNum: bool;

  constructor(lineNum: i32, rawText: string, hasExplicitNum: bool = true) {
    this.lineNum = lineNum;
    this.rawText = rawText;
    this.hasExplicitNum = hasExplicitNum;
  }
}

function parseLeadingLineNumber(line: string): i32 {
  let s = trimLeftAscii(line);
  if (s.length == 0) return -1;
  // Recover stray leading backslash before line number (e.g. "\700 PRINT ...")
  if (s.charCodeAt(0) == 92 && s.length > 1 && isDigitChar(s.charCodeAt(1))) {
    s = s.slice(1);
  }
  let i: i32 = 0;
  while (i < s.length && isDigitChar(s.charCodeAt(i))) i++;
  if (i == 0) return -1;
  return I32.parseInt(s.slice(0, i));
}

function stripLeadingLineNumber(line: string): string {
  let s = trimLeftAscii(line);
  if (s.charCodeAt(0) == 92 && s.length > 1 && isDigitChar(s.charCodeAt(1))) {
    s = s.slice(1);
  }
  let i: i32 = 0;
  while (i < s.length && isDigitChar(s.charCodeAt(i))) i++;
  // Skip at most one space separator (or keep spacing after single separator)
  if (i < s.length && (s.charCodeAt(i) == 32 || s.charCodeAt(i) == 9)) {
    i++;
  }
  return s.slice(i);
}

function endsWithWordUpper(u: string, word: string): bool {
  if (!u.endsWith(word)) return false;
  if (u.length == word.length) return true;
  const ch = u.charCodeAt(u.length - word.length - 1);
  return !(ch >= 65 && ch <= 90) && !(ch >= 48 && ch <= 57);
}

function startsWithWordUpper(u: string, word: string): bool {
  if (!u.startsWith(word)) return false;
  if (u.length == word.length) return true;
  const ch = u.charCodeAt(word.length);
  return !(ch >= 65 && ch <= 90) && !(ch >= 48 && ch <= 57);
}

function isClassicDecContinuation(prevRaw: string, trimmed: string): bool {
  if (trimmed.length == 0) return false;
  const c0 = trimmed.charCodeAt(0);
  // Leading continuation tokens (: \ & " ') or ELSE
  if (c0 == 58 || c0 == 92 || c0 == 38 || c0 == 34 || c0 == 40 || c0 == 39) return true;
  const uCur = trimmed.toUpperCase();
  if (startsWithWordUpper(uCur, "ELSE")) return true;

  const pTrim = trimAscii(prevRaw);
  if (pTrim.length == 0) return false;
  const uPrev = pTrim.toUpperCase();
  // Multi-line classic comment blocks (! or REM)
  if (pTrim.charCodeAt(0) == 33 || startsWithWordUpper(uPrev, "REM")) return true;

  const last = pTrim.charCodeAt(pTrim.length - 1);
  // Trailing operators / separators (: \ & , ; + - * / ()
  if (
    last == 58 || last == 92 || last == 38 || last == 44 || last == 59 ||
    last == 43 || last == 45 || last == 42 || last == 47 || last == 40
  ) {
    return true;
  }
  if (
    endsWithWordUpper(uPrev, "THEN") ||
    endsWithWordUpper(uPrev, "ELSE") ||
    endsWithWordUpper(uPrev, "AND") ||
    endsWithWordUpper(uPrev, "OR")
  ) {
    return true;
  }
  return false;
}

/**
 * Splits a multi-line program into lines (with optional line numbers),
 * while preserving DEC BASIC-PLUS continuation lines inside classic numbered programs.
 */
export function preprocessProgramLines(source: string): Array<PreprocessedLine> {
  const result = new Array<PreprocessedLine>();
  const rawLines = source.split("\n");

  let hasAnyNumbered = false;
  for (let i = 0; i < rawLines.length; i++) {
    if (parseLeadingLineNumber(rawLines[i]) >= 0) {
      hasAnyNumbered = true;
      break;
    }
  }

  let synthLineNum: i32 = 100001;
  for (let i = 0; i < rawLines.length; i++) {
    let line = rawLines[i];
    if (line.endsWith("\r")) {
      line = line.slice(0, line.length - 1);
    }
    const trimmed = trimAscii(line);
    if (trimmed.length == 0) continue;

    const lineNum = parseLeadingLineNumber(line);
    if (lineNum >= 0) {
      result.push(new PreprocessedLine(lineNum, stripLeadingLineNumber(line), true));
    } else if (
      hasAnyNumbered &&
      result.length > 0 &&
      isClassicDecContinuation(result[result.length - 1].rawText, trimmed)
    ) {
      // Continuation line: append to previous numbered line
      const prev = result[result.length - 1];
      prev.rawText = prev.rawText + " " + trimmed;
    } else {
      result.push(new PreprocessedLine(synthLineNum++, trimmed, false));
    }
  }
  return result;
}

export function keywordFromUpper(u: string): i32 {
  if (u == "PRINT" || u == "PRI") return KW_PRINT;
  if (u == "LET") return KW_LET;
  if (u == "IF") return KW_IF;
  if (u == "THEN") return KW_THEN;
  if (u == "ELSE") return KW_ELSE;
  if (u == "GOTO" || u == "GOT") return KW_GOTO;
  if (u == "GOSUB" || u == "GOS") return KW_GOSUB;
  if (u == "RETURN" || u == "RET") return KW_RETURN;
  if (u == "FOR") return KW_FOR;
  if (u == "TO") return KW_TO;
  if (u == "STEP") return KW_STEP;
  if (u == "NEXT" || u == "NEX") return KW_NEXT;
  if (u == "WHILE") return KW_WHILE;
  if (u == "UNTIL") return KW_UNTIL;
  if (u == "UNLESS") return KW_UNLESS;
  if (u == "INPUT" || u == "INP") return KW_INPUT;
  if (u == "LINPUT") return KW_LINPUT;
  if (u == "DIM") return KW_DIM;
  if (u == "READ" || u == "REA") return KW_READ;
  if (u == "DATA" || u == "DAT") return KW_DATA;
  if (u == "RESTORE" || u == "RES") return KW_RESTORE;
  if (u == "ON") return KW_ON;
  if (u == "OF") return KW_OF;
  if (u == "END") return KW_END;
  if (u == "STOP" || u == "STO") return KW_STOP;
  if (u == "REM" || u == "REMARK") return KW_REM;
  if (u == "DEF") return KW_DEF;
  if (u == "FNEND") return KW_FNEND;
  if (u == "MAT") return KW_MAT;
  if (u == "CHANGE") return KW_CHANGE;
  if (u == "USING") return KW_USING;
  if (u == "IMAGE") return KW_IMAGE;
  if (u == "OPEN") return KW_OPEN;
  if (u == "CLOSE") return KW_CLOSE;
  if (u == "AS") return KW_AS;
  if (u == "FILE") return KW_FILE;
  if (u == "FILES") return KW_FILES;
  if (u == "OUTPUT") return KW_OUTPUT;
  if (u == "ERROR") return KW_ERROR;
  if (u == "RESUME") return KW_RESUME;
  if (u == "RANDOMIZE" || u == "RANDOM" || u == "RAN") return KW_RANDOMIZE;
  if (u == "SLEEP") return KW_SLEEP;
  if (u == "WAIT") return KW_WAIT;
  if (u == "OPTION") return KW_OPTION;
  if (u == "BASE") return KW_BASE;
  if (u == "CLS" || u == "HOME") return KW_CLS;
  if (u == "CLEAR") return KW_CLEAR;
  if (u == "EXTEND") return KW_EXTEND;
  if (u == "CHAIN") return KW_CHAIN;
  if (u == "RECORD") return KW_RECORD;
  if (u == "GET") return KW_GET;
  if (u == "PUT") return KW_PUT;
  if (u == "UNSAVE") return KW_UNSAVE;
  if (u == "AND") return KW_AND;
  if (u == "OR") return KW_OR;
  if (u == "NOT") return KW_NOT;
  if (u == "XOR") return KW_XOR;
  if (u == "IMP") return KW_IMP;
  if (u == "EQV") return KW_EQV;
  if (u == "MOD") return KW_MOD;
  if (u == "MIN") return KW_MIN;
  if (u == "MAX") return KW_MAX;
  if (u == "ZER") return KW_ZER;
  if (u == "CON") return KW_CON;
  if (u == "IDN") return KW_IDN;
  if (u == "TRN") return KW_TRN;
  if (u == "INV") return KW_INV;
  if (u == "NUL$") return KW_NULS;
  if (u == "POKE") return KW_POKE;
  if (u == "LIST") return KW_LIST;
  if (u == "RUN") return KW_RUN;
  if (u == "NEW" || u == "SCRATCH") return KW_NEW;
  if (u == "CONT") return KW_CONT;
  if (u == "DELETE" || u == "DEL") return KW_DELETE;
  if (u == "HELP") return KW_HELP;
  if (u == "BYE" || u == "EXIT") return KW_BYE;
  if (u == "WRITE") return KW_WRITE;
  if (u == "KILL") return KW_KILL;
  return KW_NONE;
}

function isChannelAcceptingKw(kw: i32): bool {
  return (
    kw == KW_PRINT ||
    kw == KW_INPUT ||
    kw == KW_LINPUT ||
    kw == KW_INPUT_LINE ||
    kw == KW_READ ||
    kw == KW_WRITE ||
    kw == KW_OPEN ||
    kw == KW_CLOSE ||
    kw == KW_DIM ||
    kw == KW_RESTORE ||
    kw == KW_GET ||
    kw == KW_PUT ||
    kw == KW_END ||
    kw == KW_FILE
  );
}

function isBuiltinIdent(u: string): bool {
  return (
    u == "INT" ||
    u == "FIX" ||
    u == "ABS" ||
    u == "SGN" ||
    u == "SQR" ||
    u == "SIN" ||
    u == "COS" ||
    u == "TAN" ||
    u == "COT" ||
    u == "ATN" ||
    u == "EXP" ||
    u == "LOG" ||
    u == "CLG" ||
    u == "LOG10" ||
    u == "RND" ||
    u == "TAB" ||
    u == "SPC" ||
    u == "SPA" ||
    u == "LIN" ||
    u == "POS" ||
    u == "LEN" ||
    u == "ASC" ||
    u == "ASCII" ||
    u == "CHR$" ||
    u == "CHR" ||
    u == "CHRS" ||
    u == "VAL" ||
    u == "STR$" ||
    u == "STR" ||
    u == "NUM$" ||
    u == "NUM1$" ||
    u == "NUM" ||
    u == "NUM2" ||
    u == "LEFT$" ||
    u == "LEFT" ||
    u == "RIGHT$" ||
    u == "RIGHT" ||
    u == "MID$" ||
    u == "MID" ||
    u == "SEG$" ||
    u == "SEG" ||
    u == "INSTR" ||
    u == "SPACE$" ||
    u == "SPACE" ||
    u == "STRING$" ||
    u == "STRING" ||
    u == "TIME" ||
    u == "TIM" ||
    u == "TIME$" ||
    u == "CLK$" ||
    u == "DATE$" ||
    u == "DAT$" ||
    u == "SYS" ||
    u == "DET" ||
    u == "PI" ||
    u == "ERR" ||
    u == "ERL" ||
    u == "FRE" ||
    u == "PEEK" ||
    u == "CVT$$" ||
    u == "XLATE"
  );
}

function isValidShortVar(u: string): bool {
  if (u.length == 0) return false;
  let core = u;
  if (core.endsWith("$") || core.endsWith("%")) {
    core = core.slice(0, core.length - 1);
  }
  if (core.length == 1) return isAlphaChar(core.charCodeAt(0));
  if (core.length == 2) {
    return isAlphaChar(core.charCodeAt(0)) && isDigitChar(core.charCodeAt(1));
  }
  return false;
}

function hasKeywordAheadBeforeSep(src: string, start: i32, kw: string): bool {
  let inQuotes = false;
  const upper = src.toUpperCase();
  for (let i = start; i < upper.length; i++) {
    const ch = upper.charCodeAt(i);
    if (ch == 34) {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch == 58 || ch == 92 || ch == 33 || ch == 39) return false;
    if (i + kw.length <= upper.length && upper.slice(i, i + kw.length) == kw) {
      return true;
    }
  }
  return false;
}

function hasRelOrThenAhead(src: string, start: i32): bool {
  let inQuotes = false;
  const upper = src.toUpperCase();
  for (let i = start; i < upper.length; i++) {
    const ch = upper.charCodeAt(i);
    if (ch == 34) {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch == 58 || ch == 92 || ch == 33 || ch == 39) return false;
    if (ch == 61 || ch == 60 || ch == 62 || ch == 35) return true;
    if (i + 4 <= upper.length && upper.slice(i, i + 4) == "THEN") return true;
    if (i + 4 <= upper.length && upper.slice(i, i + 4) == "GOTO") return true;
  }
  return false;
}

function checkPackedStatementPrefix(
  src: string,
  pos: i32,
  wordUpper: string,
  expectStmtStart: bool
): i32 {
  if (!expectStmtStart) return 0;
  if (keywordFromUpper(wordUpper) != KW_NONE) return 0;
  if (isBuiltinIdent(wordUpper)) return 0;

  if (wordUpper.startsWith("PRINT") && wordUpper.length > 5) return 5;
  if (wordUpper.startsWith("PRI") && wordUpper.length > 3 && wordUpper.slice(0, 5) != "PRINT") {
    // Only split PRI if NOT part of an English word like PRICE (check if after PRI is space/quote/punct or short var)
    const rest = wordUpper.slice(3);
    if (isValidShortVar(rest) || rest == "TAB" || rest.startsWith("CHR")) return 3;
  }
  if (wordUpper.startsWith("GOSUB") && wordUpper.length > 5) {
    const ch = wordUpper.charCodeAt(5);
    if (isDigitChar(ch)) return 5;
  }
  if (wordUpper.startsWith("GOTO") && wordUpper.length > 4) {
    const ch = wordUpper.charCodeAt(4);
    if (isDigitChar(ch)) return 4;
  }
  if (wordUpper.startsWith("LINPUT") && wordUpper.length > 6) {
    if (isValidShortVar(wordUpper.slice(6))) return 6;
  }
  if (wordUpper.startsWith("INPUT") && wordUpper.length > 5) {
    const rest = wordUpper.slice(5);
    // Handle OCR'd INPUTSB(A) / INPUTST(A) => INPUT + $ + B(A)/T(A), or INPUTY => INPUT + Y
    if (rest.startsWith("S") && rest.length >= 2 && isValidShortVar(rest.slice(1))) {
      return 5;
    }
    if (isValidShortVar(rest)) return 5;
  }
  if (wordUpper.startsWith("NEXT") && wordUpper.length > 4) {
    if (isValidShortVar(wordUpper.slice(4))) return 4;
  }
  if (wordUpper.startsWith("CHANGE") && wordUpper.length > 6) {
    return 6;
  }
  if (wordUpper.startsWith("DEF") && wordUpper.length > 3 && wordUpper.slice(3, 5) == "FN") {
    return 3;
  }
  if (wordUpper.startsWith("DIM") && wordUpper.length > 3) {
    const rest = wordUpper.slice(3);
    if (isValidShortVar(rest)) return 3;
  }
  if (wordUpper.startsWith("READ") && wordUpper.length > 4) {
    const rest = wordUpper.slice(4);
    if (isValidShortVar(rest)) return 4;
  }
  if (wordUpper.startsWith("DATA") && wordUpper.length > 4) {
    const ch = wordUpper.charCodeAt(4);
    if (isDigitChar(ch) || ch == 46) return 4;
  }
  if (wordUpper.startsWith("FOR") && wordUpper.length > 3) {
    const rest = wordUpper.slice(3);
    if (isValidShortVar(rest) && hasKeywordAheadBeforeSep(src, pos + 3, "TO")) {
      return 3;
    }
  }
  if (wordUpper.startsWith("LET") && wordUpper.length > 3) {
    const rest = wordUpper.slice(3);
    if (isValidShortVar(rest) || rest == "$S") return 3;
  }
  if (wordUpper.startsWith("IF") && wordUpper.length > 2) {
    if (hasRelOrThenAhead(src, pos + 2)) return 2;
  }
  if (wordUpper.startsWith("ON") && wordUpper.length > 2) {
    const rest = wordUpper.slice(2);
    if (
      isValidShortVar(rest) &&
      (hasKeywordAheadBeforeSep(src, pos + 2, "GOTO") ||
        hasKeywordAheadBeforeSep(src, pos + 2, "GOSUB"))
    ) {
      return 2;
    }
  }
  return 0;
}

function checkPackedExprSplit(wordUpper: string, inForHeader: bool): i32 {
  if (keywordFromUpper(wordUpper) != KW_NONE) return 0;
  if (isBuiltinIdent(wordUpper)) return 0;

  // Check THEN / GOTO / STEP / TO glued onto identifiers
  const thenIdx = wordUpper.indexOf("THEN");
  if (thenIdx >= 0) {
    if (thenIdx == 0 && wordUpper.length > 4) return 4;
    if (thenIdx > 0 && isValidShortVar(wordUpper.slice(0, thenIdx))) return thenIdx;
  }
  const gotoIdx = wordUpper.indexOf("GOTO");
  if (gotoIdx >= 0) {
    if (gotoIdx == 0 && wordUpper.length > 4) return 4;
    if (gotoIdx > 0 && isValidShortVar(wordUpper.slice(0, gotoIdx))) return gotoIdx;
  }
  const gosubIdx = wordUpper.indexOf("GOSUB");
  if (gosubIdx >= 0) {
    if (gosubIdx == 0 && wordUpper.length > 5) return 5;
    if (gosubIdx > 0 && isValidShortVar(wordUpper.slice(0, gosubIdx))) return gosubIdx;
  }

  if (inForHeader) {
    if (wordUpper.startsWith("TO") && wordUpper.length > 2) return 2;
    if (wordUpper.startsWith("STEP") && wordUpper.length > 4) return 4;
    const stepIdx = wordUpper.indexOf("STEP");
    if (stepIdx > 0 && isValidShortVar(wordUpper.slice(0, stepIdx))) return stepIdx;
    const toIdx = wordUpper.indexOf("TO");
    if (toIdx > 0 && isValidShortVar(wordUpper.slice(0, toIdx))) return toIdx;
  }

  // Handle packed "G$G$" or similar (G$ followed by G$)
  const dollarIdx = wordUpper.indexOf("$");
  if (dollarIdx >= 0 && dollarIdx < wordUpper.length - 1 && wordUpper != "NUL$" && wordUpper != "CVT$$") {
    return dollarIdx + 1;
  }

  return 0;
}

export function tokenizeStatementLine(rawText: string): Array<Token> {
  const tokens = new Array<Token>();
  const len = rawText.length;
  let i: i32 = 0;
  let expectStmtStart = true;
  let inForHeader = false;
  let prevWasOperand = false;
  let prevKw: i32 = KW_NONE;

  while (i < len) {
    const ch = rawText.charCodeAt(i);
    if (isSpaceChar(ch)) {
      i++;
      continue;
    }

    // ':' or '\' statement separator
    if (ch == 58 || ch == 92) {
      tokens.push(new Token(TK_SEP, KW_NONE, rawText.slice(i, i + 1), 0.0, i));
      i++;
      expectStmtStart = true;
      inForHeader = false;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }

    // '!' or "'" inline comment
    if (ch == 33 || ch == 39) {
      break;
    }

    // '?' or '&' PRINT shorthand at start of statement
    if (ch == 63 && expectStmtStart) {
      tokens.push(new Token(TK_KW, KW_PRINT, "?", 0.0, i));
      i++;
      expectStmtStart = false;
      prevWasOperand = false;
      prevKw = KW_PRINT;
      continue;
    }
    if (ch == 38) {
      if (expectStmtStart) {
        tokens.push(new Token(TK_KW, KW_PRINT, "&", 0.0, i));
        i++;
        expectStmtStart = false;
        prevWasOperand = false;
        prevKw = KW_PRINT;
      } else {
        // '&' in expression (string concatenation or trailing line continuation if at EOL)
        let j = i + 1;
        while (j < len && isSpaceChar(rawText.charCodeAt(j))) j++;
        if (j < len) {
          tokens.push(new Token(TK_OP, KW_NONE, "&", 0.0, i));
        }
        i++;
        prevWasOperand = false;
        prevKw = KW_NONE;
      }
      continue;
    }

    // String literal "..."
    if (ch == 34) {
      const start = i;
      i++;
      let s = "";
      while (i < len) {
        const c = rawText.charCodeAt(i);
        if (c == 34) {
          i++;
          break;
        }
        s += rawText.slice(i, i + 1);
        i++;
      }
      tokens.push(new Token(TK_STRING, KW_NONE, s, 0.0, start));
      expectStmtStart = false;
      prevWasOperand = true;
      prevKw = KW_NONE;
      continue;
    }

    // '#' handling: channel prefix OR char literal (#A, #"Y") OR not-equal (<>)
    if (ch == 35) {
      if (isChannelAcceptingKw(prevKw) && !prevWasOperand) {
        tokens.push(new Token(TK_HASH, KW_NONE, "#", 0.0, i));
        i++;
        prevWasOperand = false;
        continue;
      }
      if (!prevWasOperand) {
        // EduSystem ASCII char literal: #"X" or #X
        if (i + 1 < len && rawText.charCodeAt(i + 1) == 34) {
          i += 2;
          let code: f64 = 0.0;
          if (i < len && rawText.charCodeAt(i) != 34) {
            code = <f64>rawText.charCodeAt(i);
            i++;
          }
          if (i < len && rawText.charCodeAt(i) == 34) i++;
          tokens.push(new Token(TK_CHAR_LIT, KW_NONE, "#", code, i));
          expectStmtStart = false;
          prevWasOperand = true;
          prevKw = KW_NONE;
          continue;
        }
        if (i + 1 < len && isAlphaChar(rawText.charCodeAt(i + 1))) {
          const code = <f64>rawText.charCodeAt(i + 1);
          tokens.push(new Token(TK_CHAR_LIT, KW_NONE, rawText.slice(i, i + 2), code, i));
          i += 2;
          expectStmtStart = false;
          prevWasOperand = true;
          prevKw = KW_NONE;
          continue;
        }
      }
      // Binary not-equal operator
      tokens.push(new Token(TK_OP, KW_NONE, "<>", 0.0, i));
      i++;
      expectStmtStart = false;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }

    // Comma, Semicolon, Parens, Brackets
    if (ch == 44) {
      tokens.push(new Token(TK_COMMA, KW_NONE, ",", 0.0, i));
      i++;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 59) {
      tokens.push(new Token(TK_SEMI, KW_NONE, ";", 0.0, i));
      i++;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 40) {
      tokens.push(new Token(TK_LPAREN, KW_NONE, "(", 0.0, i));
      i++;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 41) {
      tokens.push(new Token(TK_RPAREN, KW_NONE, ")", 0.0, i));
      i++;
      prevWasOperand = true;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 91) {
      tokens.push(new Token(TK_LBRACK, KW_NONE, "[", 0.0, i));
      i++;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 93) {
      tokens.push(new Token(TK_RBRACK, KW_NONE, "]", 0.0, i));
      i++;
      prevWasOperand = true;
      prevKw = KW_NONE;
      continue;
    }

    // Operators
    if (ch == 43 || ch == 45 || ch == 47 || ch == 94 || ch == 8593) {
      const opText = ch == 8593 ? "^" : rawText.slice(i, i + 1);
      tokens.push(new Token(TK_OP, KW_NONE, opText, 0.0, i));
      i++;
      expectStmtStart = false;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 42) {
      if (i + 1 < len && rawText.charCodeAt(i + 1) == 42) {
        tokens.push(new Token(TK_OP, KW_NONE, "^", 0.0, i));
        i += 2;
      } else {
        tokens.push(new Token(TK_OP, KW_NONE, "*", 0.0, i));
        i++;
      }
      expectStmtStart = false;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 61) {
      if (i + 1 < len && rawText.charCodeAt(i + 1) == 60) {
        tokens.push(new Token(TK_OP, KW_NONE, "<=", 0.0, i));
        i += 2;
      } else if (i + 1 < len && rawText.charCodeAt(i + 1) == 62) {
        tokens.push(new Token(TK_OP, KW_NONE, ">=", 0.0, i));
        i += 2;
      } else {
        tokens.push(new Token(TK_OP, KW_NONE, "=", 0.0, i));
        i++;
      }
      expectStmtStart = false;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 60) {
      if (i + 1 < len && rawText.charCodeAt(i + 1) == 62) {
        tokens.push(new Token(TK_OP, KW_NONE, "<>", 0.0, i));
        i += 2;
      } else if (i + 1 < len && rawText.charCodeAt(i + 1) == 61) {
        tokens.push(new Token(TK_OP, KW_NONE, "<=", 0.0, i));
        i += 2;
      } else {
        tokens.push(new Token(TK_OP, KW_NONE, "<", 0.0, i));
        i++;
      }
      expectStmtStart = false;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }
    if (ch == 62) {
      if (i + 1 < len && rawText.charCodeAt(i + 1) == 60) {
        tokens.push(new Token(TK_OP, KW_NONE, "<>", 0.0, i));
        i += 2;
      } else if (i + 1 < len && rawText.charCodeAt(i + 1) == 61) {
        tokens.push(new Token(TK_OP, KW_NONE, ">=", 0.0, i));
        i += 2;
      } else {
        tokens.push(new Token(TK_OP, KW_NONE, ">", 0.0, i));
        i++;
      }
      expectStmtStart = false;
      prevWasOperand = false;
      prevKw = KW_NONE;
      continue;
    }

    // Numeric literal (starts with digit or '.' followed by digit)
    if (
      isDigitChar(ch) ||
      (ch == 46 && i + 1 < len && isDigitChar(rawText.charCodeAt(i + 1)))
    ) {
      const start = i;
      while (i < len && isDigitChar(rawText.charCodeAt(i))) i++;
      if (i < len && rawText.charCodeAt(i) == 46) {
        i++;
        while (i < len && isDigitChar(rawText.charCodeAt(i))) i++;
      }
      // Scientific exponent ONLY when E/D is followed by optional +/- and digit
      if (i < len && (rawText.charCodeAt(i) == 69 || rawText.charCodeAt(i) == 101 || rawText.charCodeAt(i) == 68 || rawText.charCodeAt(i) == 100)) {
        let expPos = i + 1;
        if (expPos < len && (rawText.charCodeAt(expPos) == 43 || rawText.charCodeAt(expPos) == 45)) {
          expPos++;
        }
        if (expPos < len && isDigitChar(rawText.charCodeAt(expPos))) {
          i = expPos;
          while (i < len && isDigitChar(rawText.charCodeAt(i))) i++;
        }
      }
      const numStr = rawText.slice(start, i);
      if (i < len && rawText.charCodeAt(i) == 37) {
        i++; // integer suffix '%'
      }
      const val = parseBasicNumber(numStr);
      tokens.push(new Token(TK_NUMBER, KW_NONE, numStr, isNaN(val) ? 0.0 : val, start));
      expectStmtStart = false;
      prevWasOperand = true;
      prevKw = KW_NONE;
      continue;
    }

    // Handle leading '$' OCR'd in front of variable after INPUT/LET (e.g. "$K", "$A", "$S")
    if (ch == 36 && i + 1 < len && isAlphaChar(rawText.charCodeAt(i + 1))) {
      const start = i;
      i++;
      while (i < len && isAlphaNumChar(rawText.charCodeAt(i))) i++;
      const ident = "$" + rawText.slice(start + 1, i).toUpperCase();
      tokens.push(new Token(TK_IDENT, KW_NONE, ident, 0.0, start));
      expectStmtStart = false;
      prevWasOperand = true;
      prevKw = KW_NONE;
      continue;
    }

    // Identifiers and keywords
    if (isAlphaChar(ch)) {
      const start = i;
      // Check multi-word spaced keywords: GO TO, GO SUB, L ET, PR INT, FN END, INPUT LINE
      const restUpper = rawText.slice(i).toUpperCase();
      if (
        (restUpper.startsWith("GO TO") || restUpper.startsWith("GO\tTO")) &&
        (i + 5 >= len || !isAlphaChar(rawText.charCodeAt(i + 5)))
      ) {
        tokens.push(new Token(TK_KW, KW_GOTO, "GOTO", 0.0, start));
        i += 5;
        expectStmtStart = false;
        prevWasOperand = false;
        prevKw = KW_GOTO;
        continue;
      }
      if (
        (restUpper.startsWith("GO SUB") || restUpper.startsWith("GO\tSUB")) &&
        (i + 6 >= len || !isAlphaChar(rawText.charCodeAt(i + 6)))
      ) {
        tokens.push(new Token(TK_KW, KW_GOSUB, "GOSUB", 0.0, start));
        i += 6;
        expectStmtStart = false;
        prevWasOperand = false;
        prevKw = KW_GOSUB;
        continue;
      }
      if (expectStmtStart && restUpper.startsWith("L ET") && (i + 4 >= len || !isAlphaChar(rawText.charCodeAt(i + 4)))) {
        tokens.push(new Token(TK_KW, KW_LET, "LET", 0.0, start));
        i += 4;
        expectStmtStart = false;
        prevWasOperand = false;
        prevKw = KW_LET;
        continue;
      }
      if (expectStmtStart && restUpper.startsWith("PR INT") && (i + 6 >= len || !isAlphaChar(rawText.charCodeAt(i + 6)))) {
        tokens.push(new Token(TK_KW, KW_PRINT, "PRINT", 0.0, start));
        i += 6;
        expectStmtStart = false;
        prevWasOperand = false;
        prevKw = KW_PRINT;
        continue;
      }
      if (restUpper.startsWith("FN END") && (i + 6 >= len || !isAlphaNumChar(rawText.charCodeAt(i + 6)))) {
        tokens.push(new Token(TK_KW, KW_FNEND, "FNEND", 0.0, start));
        i += 6;
        expectStmtStart = false;
        prevWasOperand = false;
        prevKw = KW_FNEND;
        continue;
      }
      if (expectStmtStart && restUpper.startsWith("INPUT LINE") && (i + 10 >= len || !isAlphaNumChar(rawText.charCodeAt(i + 10)))) {
        tokens.push(new Token(TK_KW, KW_INPUT_LINE, "INPUT LINE", 0.0, start));
        i += 10;
        expectStmtStart = false;
        prevWasOperand = false;
        prevKw = KW_INPUT_LINE;
        continue;
      }

      // Scan contiguous identifier characters [A-Za-z0-9_] + optional $ or % (and $$ for CVT$$)
      while (i < len && (isAlphaNumChar(rawText.charCodeAt(i)) || rawText.charCodeAt(i) == 95)) i++;
      if (i < len && (rawText.charCodeAt(i) == 36 || rawText.charCodeAt(i) == 37)) {
        i++;
        if (i < len && rawText.charCodeAt(i) == 36) i++; // CVT$$
      }

      let word = rawText.slice(start, i);
      let u = word.toUpperCase();

      // Packed keyword splitting at statement start or inside expressions
      let splitLen: i32 = 0;
      if (u.indexOf("_") < 0) {
        splitLen = checkPackedStatementPrefix(rawText, start, u, expectStmtStart);
        if (splitLen == 0) {
          splitLen = checkPackedExprSplit(u, inForHeader);
        }
      }
      if (splitLen > 0) {
        i = start + splitLen;
        word = rawText.slice(start, i);
        u = word.toUpperCase();
      }

      // If REM / REMARK, capture remainder of line and stop
      if (u == "REM" || u == "REMARK") {
        tokens.push(new Token(TK_KW, KW_REM, u, 0.0, start));
        break;
      }

      // If DATA, store raw remainder of line as a single token or let runtime parse DATA
      if (u == "DATA" || u == "DAT") {
        tokens.push(new Token(TK_KW, KW_DATA, "DATA", 0.0, start));
        tokens.push(new Token(TK_STRING, KW_NONE, trimLeftAscii(rawText.slice(i)), 0.0, i));
        break;
      }

      const kw = keywordFromUpper(u);
      if (kw != KW_NONE) {
        // Distinguish INPUT vs variable, etc. — keyword wins unless in target slot?
        // Actually keywords are reserved in BASIC except short things like STEP/BASE?
        // Wait: "AT" isn't a keyword, "S" isn't, "A" isn't, "TO" isn't a var.
        // Wait: what about "BASE"? Only keyword after OPTION!
        if (kw == KW_BASE && prevKw != KW_OPTION) {
          tokens.push(new Token(TK_IDENT, KW_NONE, u, 0.0, start));
          expectStmtStart = false;
          prevWasOperand = true;
          prevKw = KW_NONE;
          continue;
        }
        tokens.push(new Token(TK_KW, kw, u, 0.0, start));
        if (kw == KW_THEN || kw == KW_ELSE) {
          expectStmtStart = true;
          inForHeader = false;
        } else {
          expectStmtStart = false;
          if (kw == KW_FOR) {
            inForHeader = true;
          } else if (kw == KW_IF || kw == KW_WHILE || kw == KW_UNTIL || kw == KW_UNLESS) {
            inForHeader = false;
          }
        }
        prevWasOperand = false;
        prevKw = kw;
        continue;
      }

      // OCR fixups observed in corpus: PRINTCHRS -> CHR$, INPUTSB -> $, B / PRINTCHRS -> CHR$
      if (u == "CHRS") u = "CHR$";
      if (
        prevKw == KW_INPUT &&
        (u == "SB" || u == "ST") &&
        i < len &&
        rawText.charCodeAt(i) == 40
      ) {
        // e.g. INPUTSB(A) / INPUTST(A) in basbal/basbl1 -> "$" + B(A)/T(A)
        u = "$" + u.slice(1);
      }

      tokens.push(new Token(TK_IDENT, KW_NONE, u, 0.0, start));
      expectStmtStart = false;
      prevWasOperand = true;
      prevKw = KW_NONE;
      continue;
    }

    // Unknown single character: skip cleanly
    i++;
  }

  tokens.push(new Token(TK_EOF, KW_NONE, "", 0.0, len));
  return tokens;
}

export function buildProgramLine(
  lineNum: i32,
  rawText: string,
  hasExplicitNum: bool = true
): ProgramLine {
  const trimmed = trimLeftAscii(rawText);
  let isImageLine = false;
  let imageText = "";
  const upper = trimmed.toUpperCase();
  if (upper.startsWith("IMAGE")) {
    isImageLine = true;
    imageText = trimLeftAscii(trimmed.slice(5));
  } else if (trimmed.startsWith(":")) {
    isImageLine = true;
    imageText = trimmed.slice(1);
  }
  const tokens = tokenizeStatementLine(rawText);
  return new ProgramLine(lineNum, rawText, tokens, isImageLine, imageText, hasExplicitNum);
}
