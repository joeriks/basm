// 320x200 16-color bit-graphics console framebuffer and rasterizer for WebAssembly BASIC.

export const GFX_W: i32 = 320;
export const GFX_H: i32 = 200;
export const GFX_PIXELS: i32 = 64000;
export const GFX_RGBA_BYTES: i32 = 256000;

// 5 columns per character (bits 0..6 = top..bottom), ASCII 32 (' ') through 90 ('Z')
const FONT5X7: StaticArray<u8> = [
  0x00, 0x00, 0x00, 0x00, 0x00, // 32 ' '
  0x00, 0x00, 0x5f, 0x00, 0x00, // 33 '!'
  0x00, 0x07, 0x00, 0x07, 0x00, // 34 '"'
  0x14, 0x7f, 0x14, 0x7f, 0x14, // 35 '#'
  0x24, 0x2a, 0x7f, 0x2a, 0x12, // 36 '$'
  0x23, 0x13, 0x08, 0x64, 0x62, // 37 '%'
  0x36, 0x49, 0x55, 0x22, 0x50, // 38 '&'
  0x00, 0x05, 0x03, 0x00, 0x00, // 39 '''
  0x00, 0x1c, 0x22, 0x41, 0x00, // 40 '('
  0x00, 0x41, 0x22, 0x1c, 0x00, // 41 ')'
  0x14, 0x08, 0x3e, 0x08, 0x14, // 42 '*'
  0x08, 0x08, 0x3e, 0x08, 0x08, // 43 '+'
  0x00, 0x50, 0x30, 0x00, 0x00, // 44 ','
  0x08, 0x08, 0x08, 0x08, 0x08, // 45 '-'
  0x00, 0x60, 0x60, 0x00, 0x00, // 46 '.'
  0x20, 0x10, 0x08, 0x04, 0x02, // 47 '/'
  0x3e, 0x51, 0x49, 0x45, 0x3e, // 48 '0'
  0x00, 0x42, 0x7f, 0x40, 0x00, // 49 '1'
  0x42, 0x61, 0x51, 0x49, 0x46, // 50 '2'
  0x21, 0x41, 0x45, 0x4b, 0x31, // 51 '3'
  0x18, 0x14, 0x12, 0x7f, 0x10, // 52 '4'
  0x27, 0x45, 0x45, 0x45, 0x39, // 53 '5'
  0x3c, 0x4a, 0x49, 0x49, 0x30, // 54 '6'
  0x01, 0x71, 0x09, 0x05, 0x03, // 55 '7'
  0x36, 0x49, 0x49, 0x49, 0x36, // 56 '8'
  0x06, 0x49, 0x49, 0x29, 0x1e, // 57 '9'
  0x00, 0x36, 0x36, 0x00, 0x00, // 58 ':'
  0x00, 0x56, 0x36, 0x00, 0x00, // 59 ';'
  0x08, 0x14, 0x22, 0x41, 0x00, // 60 '<'
  0x14, 0x14, 0x14, 0x14, 0x14, // 61 '='
  0x00, 0x41, 0x22, 0x14, 0x08, // 62 '>'
  0x02, 0x01, 0x51, 0x09, 0x06, // 63 '?'
  0x32, 0x49, 0x79, 0x41, 0x3e, // 64 '@'
  0x7e, 0x11, 0x11, 0x11, 0x7e, // 65 'A'
  0x7f, 0x49, 0x49, 0x49, 0x36, // 66 'B'
  0x3e, 0x41, 0x41, 0x41, 0x22, // 67 'C'
  0x7f, 0x41, 0x41, 0x22, 0x1c, // 68 'D'
  0x7f, 0x49, 0x49, 0x49, 0x41, // 69 'E'
  0x7f, 0x09, 0x09, 0x09, 0x01, // 70 'F'
  0x3e, 0x41, 0x49, 0x49, 0x7a, // 71 'G'
  0x7f, 0x08, 0x08, 0x08, 0x7f, // 72 'H'
  0x00, 0x41, 0x7f, 0x41, 0x00, // 73 'I'
  0x20, 0x40, 0x41, 0x3f, 0x01, // 74 'J'
  0x7f, 0x08, 0x14, 0x22, 0x41, // 75 'K'
  0x7f, 0x40, 0x40, 0x40, 0x40, // 76 'L'
  0x7f, 0x02, 0x0c, 0x02, 0x7f, // 77 'M'
  0x7f, 0x04, 0x08, 0x10, 0x7f, // 78 'N'
  0x3e, 0x41, 0x41, 0x41, 0x3e, // 79 'O'
  0x7f, 0x09, 0x09, 0x09, 0x06, // 80 'P'
  0x3e, 0x41, 0x51, 0x21, 0x5e, // 81 'Q'
  0x7f, 0x09, 0x19, 0x29, 0x46, // 82 'R'
  0x46, 0x49, 0x49, 0x49, 0x31, // 83 'S'
  0x01, 0x01, 0x7f, 0x01, 0x01, // 84 'T'
  0x3f, 0x40, 0x40, 0x40, 0x3f, // 85 'U'
  0x1f, 0x20, 0x40, 0x20, 0x1f, // 86 'V'
  0x3f, 0x40, 0x38, 0x40, 0x3f, // 87 'W'
  0x63, 0x14, 0x08, 0x14, 0x63, // 88 'X'
  0x07, 0x08, 0x70, 0x08, 0x07, // 89 'Y'
  0x61, 0x51, 0x49, 0x45, 0x43, // 90 'Z'
];

const DEFAULT_PALETTE: StaticArray<u8> = [
  0x0a, 0x0c, 0x12, // 0: black
  0x1d, 0x2b, 0x53, // 1: dark blue
  0x7e, 0x25, 0x53, // 2: purple
  0x00, 0x87, 0x51, // 3: dark green
  0xab, 0x52, 0x36, // 4: brown
  0x5f, 0x57, 0x4f, // 5: dark gray
  0xc2, 0xc3, 0xc7, // 6: light gray
  0xff, 0xf1, 0xe8, // 7: white
  0xff, 0x00, 0x4d, // 8: red
  0xff, 0xa3, 0x00, // 9: orange
  0xff, 0xec, 0x27, // 10: yellow
  0x00, 0xe4, 0x36, // 11: bright green
  0x29, 0xad, 0xff, // 12: cyan
  0x83, 0x76, 0x9c, // 13: lavender
  0xff, 0x77, 0xa8, // 14: pink
  0xff, 0xcc, 0xaa, // 15: peach
];

export class GfxBuffer {
  pixels: StaticArray<u8>;
  rgba: StaticArray<u8>;
  palR: StaticArray<u8>;
  palG: StaticArray<u8>;
  palB: StaticArray<u8>;
  fgColor: i32;
  bgColor: i32;
  dirty: bool;
  active: bool;

  constructor() {
    this.pixels = new StaticArray<u8>(GFX_PIXELS);
    this.rgba = new StaticArray<u8>(GFX_RGBA_BYTES);
    this.palR = new StaticArray<u8>(16);
    this.palG = new StaticArray<u8>(16);
    this.palB = new StaticArray<u8>(16);
    this.fgColor = 7;
    this.bgColor = 0;
    this.dirty = false;
    this.active = false;
    this.reset();
  }

  getPtr(): usize {
    return changetype<usize>(this.rgba);
  }

  loadDefaultPalette(): void {
    for (let i = 0; i < 16; i++) {
      const off = i * 3;
      this.palR[i] = DEFAULT_PALETTE[off];
      this.palG[i] = DEFAULT_PALETTE[off + 1];
      this.palB[i] = DEFAULT_PALETTE[off + 2];
    }
  }

  reset(): void {
    this.loadDefaultPalette();
    this.fgColor = 7;
    this.bgColor = 0;
    this.clear(0);
    this.active = false;
    this.dirty = true;
  }

  private clampColor(c: i32): i32 {
    return c & 15;
  }

  setPalette(idx: i32, r: i32, g: i32, b: i32): void {
    const ci = idx & 15;
    const rc: u8 = <u8>(r < 0 ? 0 : (r > 255 ? 255 : r));
    const gc: u8 = <u8>(g < 0 ? 0 : (g > 255 ? 255 : g));
    const bc: u8 = <u8>(b < 0 ? 0 : (b > 255 ? 255 : b));
    this.palR[ci] = rc;
    this.palG[ci] = gc;
    this.palB[ci] = bc;

    for (let i = 0; i < GFX_PIXELS; i++) {
      if (<i32>this.pixels[i] == ci) {
        const ro = i << 2;
        this.rgba[ro] = rc;
        this.rgba[ro + 1] = gc;
        this.rgba[ro + 2] = bc;
        this.rgba[ro + 3] = 255;
      }
    }
    this.dirty = true;
    this.active = true;
  }

  clear(color: i32): void {
    const c = this.clampColor(color);
    const r = this.palR[c];
    const g = this.palG[c];
    const b = this.palB[c];
    const uc: u8 = <u8>c;
    for (let i = 0; i < GFX_PIXELS; i++) {
      this.pixels[i] = uc;
      const ro = i << 2;
      this.rgba[ro] = r;
      this.rgba[ro + 1] = g;
      this.rgba[ro + 2] = b;
      this.rgba[ro + 3] = 255;
    }
    this.dirty = true;
    this.active = true;
  }

  pset(x: i32, y: i32, color: i32): void {
    if (x < 0 || x >= GFX_W || y < 0 || y >= GFX_H) return;
    const c = this.clampColor(color);
    const idx = y * GFX_W + x;
    this.pixels[idx] = <u8>c;
    const ro = idx << 2;
    this.rgba[ro] = this.palR[c];
    this.rgba[ro + 1] = this.palG[c];
    this.rgba[ro + 2] = this.palB[c];
    this.rgba[ro + 3] = 255;
    this.dirty = true;
    this.active = true;
  }

  getPixel(x: i32, y: i32): i32 {
    if (x < 0 || x >= GFX_W || y < 0 || y >= GFX_H) return -1;
    return <i32>this.pixels[y * GFX_W + x];
  }

  private hspan(x0: i32, x1: i32, y: i32, color: i32): void {
    if (y < 0 || y >= GFX_H) return;
    let a = x0 < x1 ? x0 : x1;
    let b = x0 < x1 ? x1 : x0;
    if (b < 0 || a >= GFX_W) return;
    if (a < 0) a = 0;
    if (b >= GFX_W) b = GFX_W - 1;
    const c = this.clampColor(color);
    const r = this.palR[c];
    const g = this.palG[c];
    const bl = this.palB[c];
    const uc: u8 = <u8>c;
    let idx = y * GFX_W + a;
    for (let x = a; x <= b; x++) {
      this.pixels[idx] = uc;
      const ro = idx << 2;
      this.rgba[ro] = r;
      this.rgba[ro + 1] = g;
      this.rgba[ro + 2] = bl;
      this.rgba[ro + 3] = 255;
      idx++;
    }
    this.dirty = true;
    this.active = true;
  }

  line(x0: i32, y0: i32, x1: i32, y1: i32, color: i32): void {
    this.active = true;
    let x = x0;
    let y = y0;
    const dx = x1 > x0 ? x1 - x0 : x0 - x1;
    const dy = y1 > y0 ? y1 - y0 : y0 - y1;
    const sx: i32 = x0 < x1 ? 1 : -1;
    const sy: i32 = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    // Cap iterations in case extreme offscreen coords were passed
    let guard: i32 = dx + dy + 2;
    if (guard > 4096) guard = 4096;

    while (guard > 0) {
      this.pset(x, y, color);
      if (x == x1 && y == y1) break;
      const e2 = err << 1;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
      guard--;
    }
  }

  rect(x: i32, y: i32, w: i32, h: i32, color: i32): void {
    if (w <= 0 || h <= 0) return;
    const x1 = x + w - 1;
    const y1 = y + h - 1;
    this.hspan(x, x1, y, color);
    if (y1 != y) this.hspan(x, x1, y1, color);
    const cy0 = y + 1 < 0 ? 0 : y + 1;
    const cy1 = y1 - 1 >= GFX_H ? GFX_H - 1 : y1 - 1;
    for (let yy = cy0; yy <= cy1; yy++) {
      this.pset(x, yy, color);
      if (x1 != x) this.pset(x1, yy, color);
    }
  }

  fillRect(x: i32, y: i32, w: i32, h: i32, color: i32): void {
    if (w <= 0 || h <= 0) return;
    let x0 = x;
    let y0 = y;
    let x1 = x + w - 1;
    let y1 = y + h - 1;
    if (x1 < 0 || y1 < 0 || x0 >= GFX_W || y0 >= GFX_H) return;
    if (y0 < 0) y0 = 0;
    if (y1 >= GFX_H) y1 = GFX_H - 1;
    for (let yy = y0; yy <= y1; yy++) {
      this.hspan(x0, x1, yy, color);
    }
  }

  circle(cx: i32, cy: i32, r: i32, color: i32): void {
    if (r < 0) return;
    if (r == 0) {
      this.pset(cx, cy, color);
      return;
    }
    const radius = r > 400 ? 400 : r;
    let x: i32 = radius;
    let y: i32 = 0;
    let err: i32 = 1 - x;
    while (x >= y) {
      this.pset(cx + x, cy + y, color);
      this.pset(cx + y, cy + x, color);
      this.pset(cx - y, cy + x, color);
      this.pset(cx - x, cy + y, color);
      this.pset(cx - x, cy - y, color);
      this.pset(cx - y, cy - x, color);
      this.pset(cx + y, cy - x, color);
      this.pset(cx + x, cy - y, color);
      y++;
      if (err < 0) {
        err += (y << 1) + 1;
      } else {
        x--;
        err += ((y - x) << 1) + 1;
      }
    }
  }

  fillCircle(cx: i32, cy: i32, r: i32, color: i32): void {
    if (r < 0) return;
    if (r == 0) {
      this.pset(cx, cy, color);
      return;
    }
    const radius = r > 400 ? 400 : r;
    let x: i32 = radius;
    let y: i32 = 0;
    let err: i32 = 1 - x;
    while (x >= y) {
      this.hspan(cx - x, cx + x, cy + y, color);
      this.hspan(cx - x, cx + x, cy - y, color);
      this.hspan(cx - y, cx + y, cy + x, color);
      this.hspan(cx - y, cx + y, cy - x, color);
      y++;
      if (err < 0) {
        err += (y << 1) + 1;
      } else {
        x--;
        err += ((y - x) << 1) + 1;
      }
    }
  }

  tri(x0: i32, y0: i32, x1: i32, y1: i32, x2: i32, y2: i32, color: i32): void {
    this.line(x0, y0, x1, y1, color);
    this.line(x1, y1, x2, y2, color);
    this.line(x2, y2, x0, y0, color);
  }

  fillTri(x0: i32, y0: i32, x1: i32, y1: i32, x2: i32, y2: i32, color: i32): void {
    let ax = x0, ay = y0, bx = x1, by = y1, cx = x2, cy = y2;
    if (ay > by) {
      let tx = ax; ax = bx; bx = tx;
      let ty = ay; ay = by; by = ty;
    }
    if (by > cy) {
      let tx = bx; bx = cx; cx = tx;
      let ty = by; by = cy; cy = ty;
    }
    if (ay > by) {
      let tx = ax; ax = bx; bx = tx;
      let ty = ay; ay = by; by = ty;
    }
    const totalH = cy - ay;
    if (totalH <= 0) {
      let minX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
      let maxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
      this.hspan(minX, maxX, ay, color);
      return;
    }

    for (let i = 0; i < totalH; i++) {
      const secondHalf = i > by - ay || by == ay;
      const segH = secondHalf ? cy - by : by - ay;
      if (segH == 0) continue;
      const alpha = <f64>i / <f64>totalH;
      const beta = <f64>(i - (secondHalf ? by - ay : 0)) / <f64>segH;
      const lx = ax + <i32>Math.round(<f64>(cx - ax) * alpha);
      const rx = secondHalf
        ? bx + <i32>Math.round(<f64>(cx - bx) * beta)
        : ax + <i32>Math.round(<f64>(bx - ax) * beta);
      this.hspan(lx, rx, ay + i, color);
    }
    this.hspan(ax, cx, cy, color);
  }

  drawText(x: i32, y: i32, text: string, color: i32, scale: i32 = 1): void {
    this.active = true;
    const sc = scale < 1 ? 1 : (scale > 6 ? 6 : scale);
    let curX = x;
    const advance = 6 * sc;
    for (let i = 0; i < text.length; i++) {
      let ch = text.charCodeAt(i);
      if (ch >= 97 && ch <= 122) ch -= 32; // a-z -> A-Z
      if (ch < 32 || ch > 90) ch = 32;
      const base = (ch - 32) * 5;
      for (let col = 0; col < 5; col++) {
        const bits = <i32>FONT5X7[base + col];
        if (bits == 0) continue;
        for (let row = 0; row < 7; row++) {
          if ((bits & (1 << row)) != 0) {
            if (sc == 1) {
              this.pset(curX + col, y + row, color);
            } else {
              this.fillRect(curX + col * sc, y + row * sc, sc, sc, color);
            }
          }
        }
      }
      curX += advance;
    }
  }
}
