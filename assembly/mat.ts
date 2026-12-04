import { NumArray, StrArray } from "./types";
import { RngState } from "./builtins";

export function ensureNumArray(
  numArrays: Map<string, NumArray>,
  name: string,
  base: i32,
  dims: Array<i32> | null
): NumArray {
  if (dims != null) {
    if (numArrays.has(name)) {
      const a = numArrays.get(name);
      a.redim(dims, base);
      return a;
    }
    const created = new NumArray(dims, base);
    numArrays.set(name, created);
    return created;
  }
  if (numArrays.has(name)) {
    return numArrays.get(name);
  }
  const defDims = new Array<i32>(1);
  defDims[0] = 10;
  const created = new NumArray(defDims, base);
  numArrays.set(name, created);
  return created;
}

export function ensureStrArray(
  strArrays: Map<string, StrArray>,
  name: string,
  base: i32,
  dims: Array<i32> | null
): StrArray {
  if (dims != null) {
    if (strArrays.has(name)) {
      const a = strArrays.get(name);
      a.redim(dims, base);
      return a;
    }
    const created = new StrArray(dims, base, 0);
    strArrays.set(name, created);
    return created;
  }
  if (strArrays.has(name)) {
    return strArrays.get(name);
  }
  const defDims = new Array<i32>(1);
  defDims[0] = 10;
  const created = new StrArray(defDims, base, 0);
  strArrays.set(name, created);
  return created;
}

export function matFill(arr: NumArray, val: f64): void {
  for (let i = 0; i < arr.data.length; i++) {
    arr.data[i] = val;
  }
}

export function matFillRnd(arr: NumArray, rng: RngState): void {
  for (let i = 0; i < arr.data.length; i++) {
    arr.data[i] = rng.nextFloat();
  }
}

export function matFillIdn(arr: NumArray): bool {
  if (arr.dims.length != 2) return false;
  const rows = arr.dims[0];
  const cols = arr.dims[1];
  matFill(arr, 0.0);
  const idx = new Array<i32>(2);
  const n = rows < cols ? rows : cols;
  for (let i = 1; i <= n; i++) {
    idx[0] = i;
    idx[1] = i;
    arr.set(idx, 1.0);
  }
  return true;
}

export function matFillStr(arr: StrArray, val: string): void {
  for (let i = 0; i < arr.data.length; i++) {
    arr.data[i] = val;
  }
}

export function matCopyNum(dst: NumArray, src: NumArray): void {
  const newDims = new Array<i32>(src.dims.length);
  for (let i = 0; i < src.dims.length; i++) newDims[i] = src.dims[i];
  dst.redim(newDims, src.base);
  for (let i = 0; i < src.data.length; i++) {
    dst.data[i] = src.data[i];
  }
}

export function matCopyStr(dst: StrArray, src: StrArray): void {
  const newDims = new Array<i32>(src.dims.length);
  for (let i = 0; i < src.dims.length; i++) newDims[i] = src.dims[i];
  dst.redim(newDims, src.base);
  for (let i = 0; i < src.data.length; i++) {
    dst.data[i] = src.data[i];
  }
}

export function matAddSub(dst: NumArray, a: NumArray, b: NumArray, isSub: bool): bool {
  if (a.dims.length != b.dims.length) return false;
  for (let i = 0; i < a.dims.length; i++) {
    if (a.dims[i] != b.dims[i]) return false;
  }
  const buf = new Array<f64>(a.data.length);
  for (let i = 0; i < a.data.length; i++) {
    buf[i] = isSub ? a.data[i] - b.data[i] : a.data[i] + b.data[i];
  }
  const newDims = new Array<i32>(a.dims.length);
  for (let i = 0; i < a.dims.length; i++) newDims[i] = a.dims[i];
  dst.redim(newDims, a.base);
  for (let i = 0; i < buf.length; i++) dst.data[i] = buf[i];
  return true;
}

export function matScalarMul(dst: NumArray, scalar: f64, src: NumArray): void {
  const buf = new Array<f64>(src.data.length);
  for (let i = 0; i < src.data.length; i++) {
    buf[i] = scalar * src.data[i];
  }
  const newDims = new Array<i32>(src.dims.length);
  for (let i = 0; i < src.dims.length; i++) newDims[i] = src.dims[i];
  dst.redim(newDims, src.base);
  for (let i = 0; i < buf.length; i++) dst.data[i] = buf[i];
}

export function matMul(dst: NumArray, a: NumArray, b: NumArray): bool {
  if (a.dims.length != 2 || b.dims.length != 2) return false;
  const r1 = a.dims[0];
  const c1 = a.dims[1];
  const r2 = b.dims[0];
  const c2 = b.dims[1];
  if (c1 != r2) return false;

  const newDims = new Array<i32>(2);
  newDims[0] = r1;
  newDims[1] = c2;
  const temp = new NumArray(newDims, 0);
  const ia = new Array<i32>(2);
  const ib = new Array<i32>(2);
  const ic = new Array<i32>(2);

  for (let i = 1; i <= r1; i++) {
    for (let j = 1; j <= c2; j++) {
      let sum: f64 = 0.0;
      for (let k = 1; k <= c1; k++) {
        ia[0] = i;
        ia[1] = k;
        ib[0] = k;
        ib[1] = j;
        sum += a.get(ia) * b.get(ib);
      }
      ic[0] = i;
      ic[1] = j;
      temp.set(ic, sum);
    }
  }
  matCopyNum(dst, temp);
  return true;
}

export function matTrn(dst: NumArray, src: NumArray): bool {
  if (src.dims.length != 2) return false;
  const r = src.dims[0];
  const c = src.dims[1];
  const newDims = new Array<i32>(2);
  newDims[0] = c;
  newDims[1] = r;
  const temp = new NumArray(newDims, src.base);
  const isrc = new Array<i32>(2);
  const idst = new Array<i32>(2);
  for (let i = 1; i <= r; i++) {
    for (let j = 1; j <= c; j++) {
      isrc[0] = i;
      isrc[1] = j;
      idst[0] = j;
      idst[1] = i;
      temp.set(idst, src.get(isrc));
    }
  }
  matCopyNum(dst, temp);
  return true;
}

export class MatInvResult {
  ok: bool;
  det: f64;
  constructor(ok: bool, det: f64) {
    this.ok = ok;
    this.det = det;
  }
}

export function matInv(dst: NumArray, src: NumArray): MatInvResult {
  if (src.dims.length != 2 || src.dims[0] != src.dims[1] || src.dims[0] < 1) {
    return new MatInvResult(false, 0.0);
  }
  const n = src.dims[0];
  const a = new Array<f64>(n * n);
  const inv = new Array<f64>(n * n);
  const idx = new Array<i32>(2);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      idx[0] = i + 1;
      idx[1] = j + 1;
      a[i * n + j] = src.get(idx);
      inv[i * n + j] = i == j ? 1.0 : 0.0;
    }
  }

  let det: f64 = 1.0;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let best = Math.abs(a[col * n + col]);
    for (let r = col + 1; r < n; r++) {
      const cand = Math.abs(a[r * n + col]);
      if (cand > best) {
        best = cand;
        pivotRow = r;
      }
    }
    if (best < 1e-12) {
      return new MatInvResult(false, 0.0);
    }
    if (pivotRow != col) {
      det = -det;
      for (let j = 0; j < n; j++) {
        const ta = a[col * n + j];
        a[col * n + j] = a[pivotRow * n + j];
        a[pivotRow * n + j] = ta;
        const ti = inv[col * n + j];
        inv[col * n + j] = inv[pivotRow * n + j];
        inv[pivotRow * n + j] = ti;
      }
    }
    const pivot = a[col * n + col];
    det *= pivot;
    for (let j = 0; j < n; j++) {
      a[col * n + j] /= pivot;
      inv[col * n + j] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r == col) continue;
      const factor = a[r * n + col];
      if (factor != 0.0) {
        for (let j = 0; j < n; j++) {
          a[r * n + j] -= factor * a[col * n + j];
          inv[r * n + j] -= factor * inv[col * n + j];
        }
      }
    }
  }

  const newDims = new Array<i32>(2);
  newDims[0] = n;
  newDims[1] = n;
  const temp = new NumArray(newDims, src.base);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      idx[0] = i + 1;
      idx[1] = j + 1;
      temp.set(idx, inv[i * n + j]);
    }
  }
  matCopyNum(dst, temp);
  return new MatInvResult(true, det);
}
