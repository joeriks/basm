// 320x200 16-color bit-graphics console framebuffer and rasterizer for WebAssembly BASIC.

export const GFX_W: i32 = 320;
export const GFX_H: i32 = 200;
export const GFX_PIXELS: i32 = 64000;
export const GFX_RGBA_BYTES: i32 = 256000;
export const GFX_MIN_W: i32 = 64;
export const GFX_MIN_H: i32 = 64;
export const GFX_MAX_W: i32 = 640;
export const GFX_MAX_H: i32 = 400;
export const GFX_MAX_PIXELS: i32 = 256000;
export const GFX_MAX_RGBA_BYTES: i32 = 1024000;
export const MAX_SPRITES: i32 = 32;
export const SPR_MAX: i32 = 16;
export const SPR_TRANSPARENT: u8 = 255;
export const MAX_PARTICLES: i32 = 256;
const FLOOD_STACK_CAP: i32 = 32768;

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
  scrollScratch: StaticArray<u8>;
  floodStackX: StaticArray<i32>;
  floodStackY: StaticArray<i32>;
  sprPixels: StaticArray<u8>;
  sprW: StaticArray<u8>;
  sprH: StaticArray<u8>;
  pActive: StaticArray<u8>;
  pX: StaticArray<f64>;
  pY: StaticArray<f64>;
  pVx: StaticArray<f64>;
  pVy: StaticArray<f64>;
  pGrav: StaticArray<f64>;
  pLife: StaticArray<f64>;
  pMaxLife: StaticArray<f64>;
  pCol1: StaticArray<u8>;
  pCol2: StaticArray<u8>;
  pSize: StaticArray<u8>;
  pRng: u32;
  width: i32;
  height: i32;
  pixelCount: i32;
  camX: i32;
  camY: i32;
  clipX0: i32;
  clipY0: i32;
  clipX1: i32;
  clipY1: i32;
  fgColor: i32;
  bgColor: i32;
  dirty: bool;
  active: bool;

  constructor() {
    this.pixels = new StaticArray<u8>(GFX_MAX_PIXELS);
    this.rgba = new StaticArray<u8>(GFX_MAX_RGBA_BYTES);
    this.palR = new StaticArray<u8>(16);
    this.palG = new StaticArray<u8>(16);
    this.palB = new StaticArray<u8>(16);
    this.scrollScratch = new StaticArray<u8>(GFX_MAX_PIXELS);
    this.floodStackX = new StaticArray<i32>(FLOOD_STACK_CAP);
    this.floodStackY = new StaticArray<i32>(FLOOD_STACK_CAP);
    this.sprPixels = new StaticArray<u8>(MAX_SPRITES * SPR_MAX * SPR_MAX);
    this.sprW = new StaticArray<u8>(MAX_SPRITES);
    this.sprH = new StaticArray<u8>(MAX_SPRITES);
    this.pActive = new StaticArray<u8>(MAX_PARTICLES);
    this.pX = new StaticArray<f64>(MAX_PARTICLES);
    this.pY = new StaticArray<f64>(MAX_PARTICLES);
    this.pVx = new StaticArray<f64>(MAX_PARTICLES);
    this.pVy = new StaticArray<f64>(MAX_PARTICLES);
    this.pGrav = new StaticArray<f64>(MAX_PARTICLES);
    this.pLife = new StaticArray<f64>(MAX_PARTICLES);
    this.pMaxLife = new StaticArray<f64>(MAX_PARTICLES);
    this.pCol1 = new StaticArray<u8>(MAX_PARTICLES);
    this.pCol2 = new StaticArray<u8>(MAX_PARTICLES);
    this.pSize = new StaticArray<u8>(MAX_PARTICLES);
    this.pRng = 0x12345678;
    this.width = GFX_W;
    this.height = GFX_H;
    this.pixelCount = GFX_W * GFX_H;
    this.camX = 0;
    this.camY = 0;
    this.clipX0 = 0;
    this.clipY0 = 0;
    this.clipX1 = this.width - 1;
    this.clipY1 = this.height - 1;
    this.fgColor = 7;
    this.bgColor = 0;
    this.dirty = false;
    this.active = false;
    this.reset();
  }

  getPtr(): usize {
    return changetype<usize>(this.rgba);
  }

  setResolution(w: i32, h: i32): void {
    const cw = w < GFX_MIN_W ? GFX_MIN_W : (w > GFX_MAX_W ? GFX_MAX_W : w);
    const ch = h < GFX_MIN_H ? GFX_MIN_H : (h > GFX_MAX_H ? GFX_MAX_H : h);
    this.width = cw;
    this.height = ch;
    this.pixelCount = cw * ch;
    this.camX = 0;
    this.camY = 0;
    this.clipX0 = 0;
    this.clipY0 = 0;
    this.clipX1 = cw - 1;
    this.clipY1 = ch - 1;
    this.clear(this.bgColor);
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
    this.width = GFX_W;
    this.height = GFX_H;
    this.pixelCount = GFX_W * GFX_H;
    this.camX = 0;
    this.camY = 0;
    this.clipX0 = 0;
    this.clipY0 = 0;
    this.clipX1 = this.width - 1;
    this.clipY1 = this.height - 1;
    for (let i = 0; i < this.sprPixels.length; i++) {
      this.sprPixels[i] = SPR_TRANSPARENT;
    }
    for (let i = 0; i < MAX_SPRITES; i++) {
      this.sprW[i] = 0;
      this.sprH[i] = 0;
    }
    this.clearParticles();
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

    for (let i = 0; i < this.pixelCount; i++) {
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
    this.bgColor = c;
    const r = this.palR[c];
    const g = this.palG[c];
    const b = this.palB[c];
    const uc: u8 = <u8>c;
    for (let i = 0; i < this.pixelCount; i++) {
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

  setCamera(x: i32, y: i32): void {
    this.camX = x;
    this.camY = y;
    this.active = true;
  }

  setClip(x: i32, y: i32, w: i32, h: i32): void {
    if (w <= 0 || h <= 0) {
      this.clipX0 = 0;
      this.clipY0 = 0;
      this.clipX1 = -1;
      this.clipY1 = -1;
    } else {
      let x0 = x < 0 ? 0 : x;
      let y0 = y < 0 ? 0 : y;
      let x1 = x + w - 1;
      let y1 = y + h - 1;
      if (x1 >= this.width) x1 = this.width - 1;
      if (y1 >= this.height) y1 = this.height - 1;
      this.clipX0 = x0;
      this.clipY0 = y0;
      this.clipX1 = x1;
      this.clipY1 = y1;
    }
    this.active = true;
  }

  resetClip(): void {
    this.clipX0 = 0;
    this.clipY0 = 0;
    this.clipX1 = this.width - 1;
    this.clipY1 = this.height - 1;
  }

  private psetRaw(sx: i32, sy: i32, color: i32): void {
    if (sx < this.clipX0 || sx > this.clipX1 || sy < this.clipY0 || sy > this.clipY1) return;
    const c = this.clampColor(color);
    const idx = sy * this.width + sx;
    this.pixels[idx] = <u8>c;
    const ro = idx << 2;
    this.rgba[ro] = this.palR[c];
    this.rgba[ro + 1] = this.palG[c];
    this.rgba[ro + 2] = this.palB[c];
    this.rgba[ro + 3] = 255;
    this.dirty = true;
    this.active = true;
  }

  pset(x: i32, y: i32, color: i32): void {
    this.psetRaw(x - this.camX, y - this.camY, color);
  }

  getPixel(x: i32, y: i32): i32 {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return -1;
    return <i32>this.pixels[y * this.width + x];
  }

  private hspanRaw(sx0: i32, sx1: i32, sy: i32, color: i32): void {
    if (sy < this.clipY0 || sy > this.clipY1 || this.clipX1 < this.clipX0) return;
    let a = sx0 < sx1 ? sx0 : sx1;
    let b = sx0 < sx1 ? sx1 : sx0;
    if (b < this.clipX0 || a > this.clipX1) return;
    if (a < this.clipX0) a = this.clipX0;
    if (b > this.clipX1) b = this.clipX1;
    const c = this.clampColor(color);
    const r = this.palR[c];
    const g = this.palG[c];
    const bl = this.palB[c];
    const uc: u8 = <u8>c;
    let idx = sy * this.width + a;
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

  private hspan(x0: i32, x1: i32, y: i32, color: i32): void {
    this.hspanRaw(x0 - this.camX, x1 - this.camX, y - this.camY, color);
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
    const sx0 = x - this.camX;
    const sy0 = y - this.camY;
    const sx1 = sx0 + w - 1;
    const sy1 = sy0 + h - 1;
    this.hspanRaw(sx0, sx1, sy0, color);
    if (sy1 != sy0) this.hspanRaw(sx0, sx1, sy1, color);
    const cy0 = sy0 + 1 < this.clipY0 ? this.clipY0 : sy0 + 1;
    const cy1 = sy1 - 1 > this.clipY1 ? this.clipY1 : sy1 - 1;
    for (let yy = cy0; yy <= cy1; yy++) {
      this.psetRaw(sx0, yy, color);
      if (sx1 != sx0) this.psetRaw(sx1, yy, color);
    }
  }

  fillRect(x: i32, y: i32, w: i32, h: i32, color: i32): void {
    if (w <= 0 || h <= 0) return;
    let sx0 = x - this.camX;
    let sy0 = y - this.camY;
    let sx1 = sx0 + w - 1;
    let sy1 = sy0 + h - 1;
    if (sx1 < this.clipX0 || sy1 < this.clipY0 || sx0 > this.clipX1 || sy0 > this.clipY1) return;
    if (sy0 < this.clipY0) sy0 = this.clipY0;
    if (sy1 > this.clipY1) sy1 = this.clipY1;
    for (let yy = sy0; yy <= sy1; yy++) {
      this.hspanRaw(sx0, sx1, yy, color);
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
    if (by == cy) {
      this.hspan(bx, cx, cy, color);
    } else {
      this.pset(cx, cy, color);
    }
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

  ellipse(cx: i32, cy: i32, rx: i32, ry: i32, color: i32): void {
    if (rx < 0 || ry < 0) return;
    const crx = rx > 400 ? 400 : rx;
    const cry = ry > 400 ? 400 : ry;
    if (crx == 0 && cry == 0) {
      this.pset(cx, cy, color);
      return;
    }
    if (crx == 0) {
      this.line(cx, cy - cry, cx, cy + cry, color);
      return;
    }
    if (cry == 0) {
      this.hspan(cx - crx, cx + crx, cy, color);
      return;
    }
    const rx2: f64 = <f64>(crx * crx);
    const ry2: f64 = <f64>(cry * cry);
    let x: i32 = 0;
    let y: i32 = cry;
    let px: f64 = 0.0;
    let py: f64 = 2.0 * rx2 * <f64>y;
    let p: f64 = Math.round(ry2 - rx2 * <f64>cry + 0.25 * rx2);
    while (px < py) {
      this.pset(cx + x, cy + y, color);
      this.pset(cx - x, cy + y, color);
      this.pset(cx + x, cy - y, color);
      this.pset(cx - x, cy - y, color);
      x++;
      px += 2.0 * ry2;
      if (p < 0.0) {
        p += ry2 + px;
      } else {
        y--;
        py -= 2.0 * rx2;
        p += ry2 + px - py;
      }
    }
    p = Math.round(
      ry2 * (<f64>x + 0.5) * (<f64>x + 0.5) + rx2 * (<f64>y - 1.0) * (<f64>y - 1.0) - rx2 * ry2
    );
    while (y >= 0) {
      this.pset(cx + x, cy + y, color);
      this.pset(cx - x, cy + y, color);
      this.pset(cx + x, cy - y, color);
      this.pset(cx - x, cy - y, color);
      y--;
      py -= 2.0 * rx2;
      if (p > 0.0) {
        p += rx2 - py;
      } else {
        x++;
        px += 2.0 * ry2;
        p += rx2 - py + px;
      }
    }
  }

  fillEllipse(cx: i32, cy: i32, rx: i32, ry: i32, color: i32): void {
    if (rx < 0 || ry < 0) return;
    const crx = rx > 400 ? 400 : rx;
    const cry = ry > 400 ? 400 : ry;
    if (crx == 0 && cry == 0) {
      this.pset(cx, cy, color);
      return;
    }
    if (cry == 0) {
      this.hspan(cx - crx, cx + crx, cy, color);
      return;
    }
    if (crx == 0) {
      for (let yy = -cry; yy <= cry; yy++) this.pset(cx, cy + yy, color);
      return;
    }
    const ry2 = <f64>(cry * cry);
    for (let dy = -cry; dy <= cry; dy++) {
      const ratio = (<f64>(dy * dy)) / ry2;
      const rad = ratio >= 1.0 ? 0.0 : Math.sqrt(1.0 - ratio);
      const dx = <i32>Math.round(<f64>crx * rad);
      this.hspan(cx - dx, cx + dx, cy + dy, color);
    }
  }

  rotPoly(cx: i32, cy: i32, r: f64, sides: i32, angle: f64, color: i32, filled: bool): void {
    let n = sides < 3 ? 3 : (sides > 32 ? 32 : sides);
    const radius = r < 0.0 ? 0.0 : (r > 400.0 ? 400.0 : r);
    const vx = new StaticArray<i32>(32);
    const vy = new StaticArray<i32>(32);
    const step = (2.0 * Math.PI) / <f64>n;
    for (let i = 0; i < n; i++) {
      const a = angle + <f64>i * step;
      vx[i] = cx + <i32>Math.round(Math.cos(a) * radius);
      vy[i] = cy + <i32>Math.round(Math.sin(a) * radius);
    }
    for (let i = 0; i < n; i++) {
      const nxt = (i + 1) % n;
      if (filled) {
        this.fillTri(cx, cy, vx[i], vy[i], vx[nxt], vy[nxt], color);
      } else {
        this.line(vx[i], vy[i], vx[nxt], vy[nxt], color);
      }
    }
  }

  floodFill(x: i32, y: i32, color: i32): void {
    const sx = x - this.camX;
    const sy = y - this.camY;
    if (sx < this.clipX0 || sx > this.clipX1 || sy < this.clipY0 || sy > this.clipY1) return;
    const fill = <u8>this.clampColor(color);
    const gw = this.width;
    const target = this.pixels[sy * gw + sx];
    if (target == fill) return;

    let sp: i32 = 0;
    this.floodStackX[sp] = sx;
    this.floodStackY[sp] = sy;
    sp++;

    while (sp > 0) {
      sp--;
      const px = this.floodStackX[sp];
      const py = this.floodStackY[sp];
      if (py < this.clipY0 || py > this.clipY1) continue;
      const rowOff = py * gw;
      if (this.pixels[rowOff + px] != target) continue;

      let lx = px;
      while (lx > this.clipX0 && this.pixels[rowOff + lx - 1] == target) {
        lx--;
      }
      let rx = px;
      while (rx < this.clipX1 && this.pixels[rowOff + rx + 1] == target) {
        rx++;
      }

      this.hspanRaw(lx, rx, py, <i32>fill);

      let spanAbove = false;
      let spanBelow = false;
      for (let xx = lx; xx <= rx; xx++) {
        if (py > this.clipY0) {
          const aboveMatch = this.pixels[(py - 1) * gw + xx] == target;
          if (!spanAbove && aboveMatch) {
            if (sp < FLOOD_STACK_CAP) {
              this.floodStackX[sp] = xx;
              this.floodStackY[sp] = py - 1;
              sp++;
            }
            spanAbove = true;
          } else if (spanAbove && !aboveMatch) {
            spanAbove = false;
          }
        }
        if (py < this.clipY1) {
          const belowMatch = this.pixels[(py + 1) * gw + xx] == target;
          if (!spanBelow && belowMatch) {
            if (sp < FLOOD_STACK_CAP) {
              this.floodStackX[sp] = xx;
              this.floodStackY[sp] = py + 1;
              sp++;
            }
            spanBelow = true;
          } else if (spanBelow && !belowMatch) {
            spanBelow = false;
          }
        }
      }
    }
  }

  scroll(dx: i32, dy: i32, fillColor: i32): void {
    const gw = this.width;
    const gh = this.height;
    const total = this.pixelCount;
    for (let i = 0; i < total; i++) {
      this.scrollScratch[i] = this.pixels[i];
    }
    const fc = <u8>this.clampColor(fillColor);
    for (let y = 0; y < gh; y++) {
      const sy = y - dy;
      const rowOff = y * gw;
      if (sy < 0 || sy >= gh) {
        for (let x = 0; x < gw; x++) {
          const idx = rowOff + x;
          this.pixels[idx] = fc;
          const ro = idx << 2;
          this.rgba[ro] = this.palR[<i32>fc];
          this.rgba[ro + 1] = this.palG[<i32>fc];
          this.rgba[ro + 2] = this.palB[<i32>fc];
          this.rgba[ro + 3] = 255;
        }
      } else {
        const sRowOff = sy * gw;
        for (let x = 0; x < gw; x++) {
          const sx = x - dx;
          const idx = rowOff + x;
          const c: u8 = sx >= 0 && sx < gw ? this.scrollScratch[sRowOff + sx] : fc;
          this.pixels[idx] = c;
          const ci = <i32>c;
          const ro = idx << 2;
          this.rgba[ro] = this.palR[ci];
          this.rgba[ro + 1] = this.palG[ci];
          this.rgba[ro + 2] = this.palB[ci];
          this.rgba[ro + 3] = 255;
        }
      }
    }
    this.dirty = true;
    this.active = true;
  }

  grad(y0: i32, y1: i32, col1: i32, col2: i32): void {
    let ya = y0 < y1 ? y0 : y1;
    let yb = y0 < y1 ? y1 : y0;
    const span = yb - ya;
    const sy0 = ya < this.clipY0 ? this.clipY0 : ya;
    const sy1 = yb > this.clipY1 ? this.clipY1 : yb;
    if (sy1 < sy0 || this.clipX1 < this.clipX0) return;

    const c1 = this.clampColor(col1);
    const c2 = this.clampColor(col2);
    const r1 = this.palR[c1], g1 = this.palG[c1], b1 = this.palB[c1];
    const r2 = this.palR[c2], g2 = this.palG[c2], b2 = this.palB[c2];
    const uc1: u8 = <u8>c1;
    const uc2: u8 = <u8>c2;
    const gw = this.width;

    for (let y = sy0; y <= sy1; y++) {
      const t = span <= 0 ? 0.0 : <f64>(y - ya) / <f64>span;
      // 5 dither levels (0..4) using Bayer 2x2 thresholds [0, 2; 3, 1]
      const level = <i32>Math.round(t * 4.0);
      const yBit = y & 1;
      const rowOff = y * gw;
      for (let x = this.clipX0; x <= this.clipX1; x++) {
        const thresh = (yBit == 0 ? ((x & 1) == 0 ? 0 : 2) : ((x & 1) == 0 ? 3 : 1));
        const useSecond = level > thresh;
        const idx = rowOff + x;
        this.pixels[idx] = useSecond ? uc2 : uc1;
        const ro = idx << 2;
        this.rgba[ro] = useSecond ? r2 : r1;
        this.rgba[ro + 1] = useSecond ? g2 : g1;
        this.rgba[ro + 2] = useSecond ? b2 : b1;
        this.rgba[ro + 3] = 255;
      }
    }
    this.dirty = true;
    this.active = true;
  }

  private parseSpriteChar(ch: i32): u8 {
    if (ch >= 48 && ch <= 57) return <u8>(ch - 48); // '0'-'9'
    if (ch >= 65 && ch <= 70) return <u8>(ch - 55); // 'A'-'F'
    if (ch >= 97 && ch <= 102) return <u8>(ch - 87); // 'a'-'f'
    return SPR_TRANSPARENT;
  }

  defineSprite(id: i32, w: i32, h: i32, data: string): void {
    const sid = id & 31;
    const sw = w < 1 ? 1 : (w > SPR_MAX ? SPR_MAX : w);
    const sh = h < 1 ? 1 : (h > SPR_MAX ? SPR_MAX : h);
    this.sprW[sid] = <u8>sw;
    this.sprH[sid] = <u8>sh;
    const base = sid * 256;
    for (let i = 0; i < 256; i++) {
      this.sprPixels[base + i] = SPR_TRANSPARENT;
    }
    let idx: i32 = 0;
    const total = sw * sh;
    for (let i = 0; i < data.length && idx < total; i++) {
      const ch = data.charCodeAt(i);
      if (ch == 32 || ch == 9 || ch == 10 || ch == 13 || ch == 47 || ch == 124) continue;
      const py = idx / sw;
      const px = idx % sw;
      this.sprPixels[base + py * SPR_MAX + px] = this.parseSpriteChar(ch);
      idx++;
    }
    this.active = true;
  }

  defineSpriteRow(id: i32, row: i32, rowStr: string): void {
    const sid = id & 31;
    if (row < 0 || row >= SPR_MAX) return;
    let sw = <i32>this.sprW[sid];
    let sh = <i32>this.sprH[sid];
    if (sw <= 0) sw = rowStr.length > SPR_MAX ? SPR_MAX : (rowStr.length < 1 ? 8 : rowStr.length);
    if (row + 1 > sh) sh = row + 1;
    this.sprW[sid] = <u8>sw;
    this.sprH[sid] = <u8>sh;
    const base = sid * 256 + row * SPR_MAX;
    let px: i32 = 0;
    for (let i = 0; i < rowStr.length && px < sw; i++) {
      const ch = rowStr.charCodeAt(i);
      if (ch == 32 || ch == 9 || ch == 47 || ch == 124) continue;
      this.sprPixels[base + px] = this.parseSpriteChar(ch);
      px++;
    }
    this.active = true;
  }

  setSpritePixel(id: i32, x: i32, y: i32, col: i32): void {
    const sid = id & 31;
    if (x < 0 || x >= SPR_MAX || y < 0 || y >= SPR_MAX) return;
    if (<i32>this.sprW[sid] <= x) this.sprW[sid] = <u8>(x + 1);
    if (<i32>this.sprH[sid] <= y) this.sprH[sid] = <u8>(y + 1);
    const base = sid * 256;
    this.sprPixels[base + y * SPR_MAX + x] = col < 0 ? SPR_TRANSPARENT : <u8>(col & 15);
    this.active = true;
  }

  drawSprite(id: i32, x: i32, y: i32, scale: i32, flipX: bool, flipY: bool, angle: f64): void {
    const sid = id & 31;
    const sw = <i32>this.sprW[sid];
    const sh = <i32>this.sprH[sid];
    if (sw <= 0 || sh <= 0) return;
    const sc = scale < 1 ? 1 : (scale > 8 ? 8 : scale);
    const base = sid * 256;

    if (Math.abs(angle) <= 0.0001) {
      for (let py = 0; py < sh; py++) {
        const sy = flipY ? sh - 1 - py : py;
        const rowOff = base + sy * SPR_MAX;
        for (let px = 0; px < sw; px++) {
          const sx = flipX ? sw - 1 - px : px;
          const c = this.sprPixels[rowOff + sx];
          if (c == SPR_TRANSPARENT) continue;
          const ci = <i32>c;
          if (sc == 1) {
            this.pset(x + px, y + py, ci);
          } else {
            this.fillRect(x + px * sc, y + py * sc, sc, sc, ci);
          }
        }
      }
      return;
    }

    const dw = <f64>(sw * sc);
    const dh = <f64>(sh * sc);
    const cx = <f64>x + dw * 0.5;
    const cy = <f64>y + dh * 0.5;
    const rad = Math.ceil(Math.sqrt(dw * dw + dh * dh) * 0.5) + 1.0;
    const minDx = <i32>Math.floor(cx - rad);
    const maxDx = <i32>Math.ceil(cx + rad);
    const minDy = <i32>Math.floor(cy - rad);
    const maxDy = <i32>Math.ceil(cy + rad);
    const cosA = Math.cos(-angle);
    const sinA = Math.sin(-angle);
    const halfW = dw * 0.5;
    const halfH = dh * 0.5;
    const invSc = 1.0 / <f64>sc;

    for (let dy = minDy; dy <= maxDy; dy++) {
      const oy = <f64>dy + 0.5 - cy;
      for (let dx = minDx; dx <= maxDx; dx++) {
        const ox = <f64>dx + 0.5 - cx;
        const ux = (ox * cosA - oy * sinA + halfW) * invSc;
        const uy = (ox * sinA + oy * cosA + halfH) * invSc;
        let sx = <i32>Math.floor(ux);
        let sy = <i32>Math.floor(uy);
        if (sx < 0 || sx >= sw || sy < 0 || sy >= sh) continue;
        if (flipX) sx = sw - 1 - sx;
        if (flipY) sy = sh - 1 - sy;
        const c = this.sprPixels[base + sy * SPR_MAX + sx];
        if (c == SPR_TRANSPARENT) continue;
        this.pset(dx, dy, <i32>c);
      }
    }
  }

  private nextParticleRand(): f64 {
    let s = this.pRng;
    s ^= s << 13;
    s ^= s >> 17;
    s ^= s << 5;
    if (s == 0) s = 0x9e3779b9;
    this.pRng = s;
    return <f64>(s & 0xffff) / 65536.0;
  }

  clearParticles(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pActive[i] = 0;
    }
  }

  spawnParticle(
    x: f64,
    y: f64,
    vx: f64,
    vy: f64,
    life: f64,
    col1: i32,
    col2: i32,
    size: i32,
    grav: f64
  ): void {
    let slot: i32 = -1;
    let minLife: f64 = 1e9;
    let oldestSlot: i32 = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pActive[i] == 0) {
        slot = i;
        break;
      }
      if (this.pLife[i] < minLife) {
        minLife = this.pLife[i];
        oldestSlot = i;
      }
    }
    if (slot < 0) slot = oldestSlot;
    const lf = life < 1.0 ? 1.0 : life;
    this.pActive[slot] = 1;
    this.pX[slot] = x;
    this.pY[slot] = y;
    this.pVx[slot] = vx;
    this.pVy[slot] = vy;
    this.pGrav[slot] = grav;
    this.pLife[slot] = lf;
    this.pMaxLife[slot] = lf;
    this.pCol1[slot] = <u8>this.clampColor(col1);
    this.pCol2[slot] = <u8>this.clampColor(col2);
    const sz = size < 1 ? 1 : (size > 6 ? 6 : size);
    this.pSize[slot] = <u8>sz;
    this.active = true;
  }

  spawnBurst(
    x: f64,
    y: f64,
    count: i32,
    speed: f64,
    life: f64,
    col1: i32,
    col2: i32,
    grav: f64
  ): void {
    const n = count < 1 ? 1 : (count > 64 ? 64 : count);
    for (let i = 0; i < n; i++) {
      const ang = this.nextParticleRand() * 2.0 * Math.PI;
      const spd = (0.35 + this.nextParticleRand() * 0.85) * speed;
      const lf = life * (0.65 + this.nextParticleRand() * 0.55);
      const sz = this.nextParticleRand() > 0.7 ? 2 : 1;
      this.spawnParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        lf,
        col1,
        col2,
        sz,
        grav
      );
    }
  }

  stepParticles(dt: f64 = 1.0): void {
    const stepDt = dt <= 0.0 ? 1.0 : (dt > 5.0 ? 5.0 : dt);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pActive[i] == 0) continue;
      this.pVy[i] += this.pGrav[i] * stepDt;
      this.pX[i] += this.pVx[i] * stepDt;
      this.pY[i] += this.pVy[i] * stepDt;
      this.pLife[i] -= stepDt;
      if (this.pLife[i] <= 0.0) {
        this.pActive[i] = 0;
      }
    }
  }

  drawParticles(): void {
    this.active = true;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pActive[i] == 0) continue;
      const px = <i32>Math.round(this.pX[i]);
      const py = <i32>Math.round(this.pY[i]);
      const ratio = this.pMaxLife[i] > 0.0 ? this.pLife[i] / this.pMaxLife[i] : 0.0;
      const col = ratio > 0.45 ? <i32>this.pCol1[i] : <i32>this.pCol2[i];
      const sz = <i32>this.pSize[i];
      if (sz <= 1) {
        this.pset(px, py, col);
      } else {
        this.fillRect(px, py, sz, sz, col);
      }
    }
  }
}
