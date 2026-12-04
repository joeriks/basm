import {
  formatBasicNumber,
  parseBasicNumber,
} from "./types";

export class RngState {
  private s0: u32;
  private s1: u32;

  constructor() {
    this.s0 = 0x12345678;
    this.s1 = 0x9abcdef0;
  }

  seed(val: u32): void {
    this.s0 = val == 0 ? 0x9e3779b9 : val;
    this.s1 = (this.s0 ^ 0xa5a5a5a5) + 0x6d2b79f5;
    if (this.s1 == 0) this.s1 = 0x13579bdf;
    // Warm up
    this.nextFloat();
    this.nextFloat();
  }

  randomize(hostRand: f64, hostTimeMs: f64): void {
    const a: u32 = <u32>(hostRand * 4294967295.0);
    const b: u32 = <u32>(<u64>hostTimeMs & 0xffffffff);
    this.seed(a ^ (b * 0x45d9f3b));
  }

  nextFloat(): f64 {
    // xorshift64-like using two u32s (mulberry32 step)
    this.s0 = this.s0 + 0x6d2b79f5;
    let t: u32 = this.s0;
    t = (t ^ (t >> 15)) * (t | 1);
    t ^= t + (t ^ (t >> 7)) * (t | 61);
    const out: u32 = t ^ (t >> 14);
    return <f64>out / 4294967296.0;
  }
}

export function basicRnd(rng: RngState, hasArg: bool, arg: f64): f64 {
  // 1975 DEC / EduSystem / HP BASIC: RND, RND(0), RND(1), and RND(-1) all advance PRNG
  return rng.nextFloat();
}

export function basicLeft(s: string, n: i32): string {
  if (n <= 0) return "";
  if (n >= s.length) return s;
  return s.slice(0, n);
}

/**
 * DEC BASIC-PLUS RIGHT(s$, pos) / RIGHT$(s$, pos):
 * Returns substring starting at 1-based position `pos` through end of string.
 */
export function basicRight(s: string, pos: i32): string {
  if (pos <= 1) return s;
  if (pos > s.length) return "";
  return s.slice(pos - 1);
}

export function basicMid(s: string, pos: i32, hasLen: bool, len: i32): string {
  if (pos < 1) pos = 1;
  const start = pos - 1;
  if (start >= s.length) return "";
  if (!hasLen) return s.slice(start);
  if (len <= 0) return "";
  let end = start + len;
  if (end > s.length) end = s.length;
  return s.slice(start, end);
}

export function basicSeg(s: string, startPos: i32, endPos: i32): string {
  if (startPos < 1) startPos = 1;
  if (endPos < startPos) return "";
  const start = startPos - 1;
  if (start >= s.length) return "";
  let end = endPos;
  if (end > s.length) end = s.length;
  return s.slice(start, end);
}

export function basicInstr(start1: i32, haystack: string, needle: string): i32 {
  if (start1 < 1) start1 = 1;
  if (needle.length == 0) {
    return start1 <= haystack.length + 1 ? start1 : 0;
  }
  const idx = haystack.indexOf(needle, start1 - 1);
  return idx < 0 ? 0 : idx + 1;
}

export function basicChr(code: i32): string {
  // Mask parity bit (128+) as on PDP-8/RSTS teletypes (e.g. 135->7, 141->13, 198->'F')
  let c = code & 0x7f;
  return String.fromCharCode(c);
}

export function basicAsc(s: string): i32 {
  if (s.length == 0) return 0;
  return s.charCodeAt(0);
}

export function dartmouthAscMnemonic(identUpper: string): i32 {
  if (identUpper == "NUL") return 0;
  if (identUpper == "SOH") return 1;
  if (identUpper == "STX") return 2;
  if (identUpper == "ETX") return 3;
  if (identUpper == "EOT") return 4;
  if (identUpper == "ENQ") return 5;
  if (identUpper == "ACK") return 6;
  if (identUpper == "BEL") return 7;
  if (identUpper == "BS") return 8;
  if (identUpper == "HT" || identUpper == "TAB") return 9;
  if (identUpper == "LF") return 10;
  if (identUpper == "VT") return 11;
  if (identUpper == "FF") return 12;
  if (identUpper == "CR") return 13;
  if (identUpper == "SO") return 14;
  if (identUpper == "SI") return 15;
  if (identUpper == "ESC") return 27;
  if (identUpper == "SP" || identUpper == "SPC") return 32;
  if (identUpper == "DEL") return 127;
  if (identUpper.length >= 1) {
    return identUpper.charCodeAt(0);
  }
  return 0;
}

export function basicStr(n: f64): string {
  if (n < 0.0) return formatBasicNumber(n);
  return " " + formatBasicNumber(n);
}

/**
 * DEC BASIC-PLUS NUM$(x): leading sign/space + digits + trailing space.
 */
export function basicNumDollar(n: f64): string {
  if (n < 0.0) return formatBasicNumber(n) + " ";
  return " " + formatBasicNumber(n) + " ";
}

export function basicNum1Dollar(n: f64): string {
  return formatBasicNumber(n);
}

export function basicVal(s: string): f64 {
  const n = parseBasicNumber(s);
  return isNaN(n) ? 0.0 : n;
}

export function basicSpace(n: i32): string {
  if (n <= 0) return "";
  if (n > 1024) n = 1024;
  let out = "";
  for (let i = 0; i < n; i++) out += " ";
  return out;
}

export function basicStringRepeat(n: i32, chCode: i32): string {
  if (n <= 0) return "";
  if (n > 4096) n = 4096;
  const ch = String.fromCharCode(chCode & 0x7f);
  let out = "";
  for (let i = 0; i < n; i++) out += ch;
  return out;
}

export function basicCvt(s: string, flags: i32): string {
  let out = s;
  if ((flags & 1) != 0) {
    let tmp = "";
    for (let i = 0; i < out.length; i++) {
      tmp += String.fromCharCode(out.charCodeAt(i) & 0x7f);
    }
    out = tmp;
  }
  if ((flags & 2) != 0) {
    let tmp = "";
    for (let i = 0; i < out.length; i++) {
      const c = out.charCodeAt(i);
      if (c != 32 && c != 9) tmp += out.slice(i, i + 1);
    }
    out = tmp;
  }
  if ((flags & 4) != 0) {
    let tmp = "";
    for (let i = 0; i < out.length; i++) {
      const c = out.charCodeAt(i);
      if (c >= 32) tmp += out.slice(i, i + 1);
    }
    out = tmp;
  }
  if ((flags & 8) != 0) {
    let k: i32 = 0;
    while (k < out.length && (out.charCodeAt(k) == 32 || out.charCodeAt(k) == 9)) k++;
    out = out.slice(k);
  }
  if ((flags & 128) != 0) {
    let k: i32 = out.length;
    while (k > 0 && (out.charCodeAt(k - 1) == 32 || out.charCodeAt(k - 1) == 9)) k--;
    out = out.slice(0, k);
  }
  if ((flags & 16) != 0) {
    let tmp = "";
    let prevSp = false;
    for (let i = 0; i < out.length; i++) {
      const c = out.charCodeAt(i);
      if (c == 32 || c == 9) {
        if (!prevSp) tmp += " ";
        prevSp = true;
      } else {
        tmp += out.slice(i, i + 1);
        prevSp = false;
      }
    }
    out = tmp;
  }
  if ((flags & 32) != 0) {
    out = out.toUpperCase();
  }
  return out;
}

export function basicReplaceSlice(
  orig: string,
  pos1: i32,
  hasLen: bool,
  len: i32,
  repl: string
): string {
  if (pos1 < 1) pos1 = 1;
  const start = pos1 - 1;
  if (start >= orig.length) return orig;
  const maxAvail = orig.length - start;
  let take = hasLen ? len : repl.length;
  if (take < 0) take = 0;
  if (take > maxAvail) take = maxAvail;
  let insert = repl;
  if (insert.length > take) {
    insert = insert.slice(0, take);
  } else if (insert.length < take) {
    // Pad or replace only insert.length chars?
    // Standard MID$(A$, pos, len) = B$ replaces min(len, LEN(B$)) chars;
    // wait: if len==1 as in hang.bas MID$(A$,I,1)=..., take==1.
    take = insert.length;
  }
  return orig.slice(0, start) + insert + orig.slice(start + take);
}
