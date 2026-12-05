// 2D rigid-body & spring physics engine for WebAssembly BASIC 320x200 Console.
import { GfxBuffer, GFX_W, GFX_H } from "./gfx";

export const PHYS_MAX_BODIES: i32 = 64;
export const PHYS_MAX_SPRINGS: i32 = 32;
export const SHAPE_CIRCLE: u8 = 0;
export const SHAPE_BOX: u8 = 1;
export const PHYS_HIT_BOUNDS: i32 = 99;
export const PHYS_HIT_PIXELS: i32 = 98;
export const PHYS_MODE_GEOMETRY: i32 = 0;
export const PHYS_MODE_PIXELS: i32 = 1;
export const PHYS_MODE_HYBRID: i32 = 2;

export class Physics2D {
  active: StaticArray<u8>;
  enabled: StaticArray<u8>;
  shape: StaticArray<u8>;
  isStatic: StaticArray<u8>;
  grounded: StaticArray<u8>;
  x: StaticArray<f64>;
  y: StaticArray<f64>;
  vx: StaticArray<f64>;
  vy: StaticArray<f64>;
  fx: StaticArray<f64>;
  fy: StaticArray<f64>;
  r: StaticArray<f64>;
  hw: StaticArray<f64>;
  hh: StaticArray<f64>;
  angle: StaticArray<f64>;
  omega: StaticArray<f64>;
  torque: StaticArray<f64>;
  mass: StaticArray<f64>;
  invMass: StaticArray<f64>;
  inertia: StaticArray<f64>;
  invInertia: StaticArray<f64>;
  restitution: StaticArray<f64>;
  friction: StaticArray<f64>;
  drag: StaticArray<f64>;
  angDrag: StaticArray<f64>;
  color: StaticArray<i32>;
  tag: StaticArray<i32>;
  lastHitId: StaticArray<i32>;
  hitMatrix: StaticArray<u8>;
  actMoveMode: StaticArray<u8>;
  actDirX: StaticArray<f64>;
  actDirY: StaticArray<f64>;
  actSpeed: StaticArray<f64>;
  actDist: StaticArray<f64>;
  actOriginX: StaticArray<f64>;
  actOriginY: StaticArray<f64>;
  actPhase: StaticArray<f64>;
  actSign: StaticArray<f64>;
  actSpinActive: StaticArray<u8>;
  actSpinOmega: StaticArray<f64>;
  private cAx: StaticArray<f64>;
  private cAy: StaticArray<f64>;
  private cBx: StaticArray<f64>;
  private cBy: StaticArray<f64>;
  private tmpCpX: f64;
  private tmpCpY: f64;

  sActive: StaticArray<u8>;
  sA: StaticArray<i32>;
  sB: StaticArray<i32>;
  sAx: StaticArray<f64>;
  sAy: StaticArray<f64>;
  sRest: StaticArray<f64>;
  sK: StaticArray<f64>;
  sDamp: StaticArray<f64>;

  gx: f64;
  gy: f64;
  hasBounds: bool;
  customBounds: bool;
  minX: f64;
  minY: f64;
  maxX: f64;
  maxY: f64;
  boundsBounce: f64;
  collisionMode: i32;
  pixelBgColor: i32;
  pixelBounce: f64;

  lastRayId: i32;
  lastRayX: f64;
  lastRayY: f64;
  lastRayDist: f64;

  constructor() {
    this.active = new StaticArray<u8>(PHYS_MAX_BODIES);
    this.enabled = new StaticArray<u8>(PHYS_MAX_BODIES);
    this.shape = new StaticArray<u8>(PHYS_MAX_BODIES);
    this.isStatic = new StaticArray<u8>(PHYS_MAX_BODIES);
    this.grounded = new StaticArray<u8>(PHYS_MAX_BODIES);
    this.x = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.y = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.vx = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.vy = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.fx = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.fy = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.r = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.hw = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.hh = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.angle = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.omega = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.torque = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.mass = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.invMass = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.inertia = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.invInertia = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.restitution = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.friction = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.drag = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.angDrag = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.color = new StaticArray<i32>(PHYS_MAX_BODIES);
    this.tag = new StaticArray<i32>(PHYS_MAX_BODIES);
    this.lastHitId = new StaticArray<i32>(PHYS_MAX_BODIES);
    this.hitMatrix = new StaticArray<u8>(PHYS_MAX_BODIES * PHYS_MAX_BODIES);
    this.actMoveMode = new StaticArray<u8>(PHYS_MAX_BODIES);
    this.actDirX = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.actDirY = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.actSpeed = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.actDist = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.actOriginX = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.actOriginY = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.actPhase = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.actSign = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.actSpinActive = new StaticArray<u8>(PHYS_MAX_BODIES);
    this.actSpinOmega = new StaticArray<f64>(PHYS_MAX_BODIES);
    this.cAx = new StaticArray<f64>(4);
    this.cAy = new StaticArray<f64>(4);
    this.cBx = new StaticArray<f64>(4);
    this.cBy = new StaticArray<f64>(4);
    this.tmpCpX = 0.0;
    this.tmpCpY = 0.0;

    this.sActive = new StaticArray<u8>(PHYS_MAX_SPRINGS);
    this.sA = new StaticArray<i32>(PHYS_MAX_SPRINGS);
    this.sB = new StaticArray<i32>(PHYS_MAX_SPRINGS);
    this.sAx = new StaticArray<f64>(PHYS_MAX_SPRINGS);
    this.sAy = new StaticArray<f64>(PHYS_MAX_SPRINGS);
    this.sRest = new StaticArray<f64>(PHYS_MAX_SPRINGS);
    this.sK = new StaticArray<f64>(PHYS_MAX_SPRINGS);
    this.sDamp = new StaticArray<f64>(PHYS_MAX_SPRINGS);

    this.gx = 0.0;
    this.gy = 420.0;
    this.hasBounds = true;
    this.customBounds = false;
    this.minX = 0.0;
    this.minY = 0.0;
    this.maxX = <f64>GFX_W;
    this.maxY = <f64>GFX_H;
    this.boundsBounce = 0.7;
    this.collisionMode = PHYS_MODE_GEOMETRY;
    this.pixelBgColor = -1;
    this.pixelBounce = 0.65;
    this.lastRayId = -1;
    this.lastRayX = 0.0;
    this.lastRayY = 0.0;
    this.lastRayDist = 0.0;
    this.reset();
  }

  reset(gx: f64 = 0.0, gy: f64 = 420.0, worldW: f64 = <f64>GFX_W, worldH: f64 = <f64>GFX_H): void {
    this.gx = gx;
    this.gy = gy;
    this.hasBounds = true;
    this.customBounds = false;
    this.minX = 0.0;
    this.minY = 0.0;
    this.maxX = worldW;
    this.maxY = worldH;
    this.boundsBounce = 0.7;
    this.collisionMode = PHYS_MODE_GEOMETRY;
    this.pixelBgColor = -1;
    this.pixelBounce = 0.65;
    this.lastRayId = -1;
    this.lastRayX = 0.0;
    this.lastRayY = 0.0;
    this.lastRayDist = 0.0;

    for (let i = 0; i < PHYS_MAX_BODIES; i++) {
      this.active[i] = 0;
      this.enabled[i] = 1;
      this.shape[i] = SHAPE_CIRCLE;
      this.isStatic[i] = 0;
      this.grounded[i] = 0;
      this.x[i] = 0.0;
      this.y[i] = 0.0;
      this.vx[i] = 0.0;
      this.vy[i] = 0.0;
      this.fx[i] = 0.0;
      this.fy[i] = 0.0;
      this.r[i] = 4.0;
      this.hw[i] = 4.0;
      this.hh[i] = 4.0;
      this.angle[i] = 0.0;
      this.omega[i] = 0.0;
      this.torque[i] = 0.0;
      this.mass[i] = 1.0;
      this.invMass[i] = 1.0;
      this.inertia[i] = 8.0;
      this.invInertia[i] = 0.125;
      this.restitution[i] = 0.7;
      this.friction[i] = 0.2;
      this.drag[i] = 0.005;
      this.angDrag[i] = 0.025;
      this.color[i] = 7;
      this.tag[i] = 0;
      this.lastHitId[i] = -1;
      this.actMoveMode[i] = 0;
      this.actDirX[i] = 1.0;
      this.actDirY[i] = 0.0;
      this.actSpeed[i] = 0.0;
      this.actDist[i] = 0.0;
      this.actOriginX[i] = 0.0;
      this.actOriginY[i] = 0.0;
      this.actPhase[i] = 0.0;
      this.actSign[i] = 1.0;
      this.actSpinActive[i] = 0;
      this.actSpinOmega[i] = 0.0;
    }
    for (let i = 0; i < this.hitMatrix.length; i++) {
      this.hitMatrix[i] = 0;
    }
    for (let i = 0; i < PHYS_MAX_SPRINGS; i++) {
      this.sActive[i] = 0;
      this.sA[i] = 0;
      this.sB[i] = -1;
      this.sAx[i] = 0.0;
      this.sAy[i] = 0.0;
      this.sRest[i] = 20.0;
      this.sK[i] = 40.0;
      this.sDamp[i] = 2.0;
    }
  }

  private validId(id: i32): bool {
    return id >= 0 && id < PHYS_MAX_BODIES;
  }

  private validSpringId(sid: i32): bool {
    return sid >= 0 && sid < PHYS_MAX_SPRINGS;
  }

  private clamp01(v: f64): f64 {
    return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v);
  }

  setGravity(gx: f64, gy: f64): void {
    this.gx = gx;
    this.gy = gy;
  }

  setBounds(enabled: bool, minX: f64, minY: f64, maxX: f64, maxY: f64, bounce: f64 = 0.7): void {
    this.hasBounds = enabled;
    this.customBounds = true;
    this.minX = minX < maxX ? minX : maxX;
    this.maxX = minX < maxX ? maxX : minX;
    this.minY = minY < maxY ? minY : maxY;
    this.maxY = minY < maxY ? maxY : minY;
    this.boundsBounce = this.clamp01(bounce);
  }

  syncDefaultBounds(worldW: f64, worldH: f64): void {
    if (!this.customBounds) {
      this.minX = 0.0;
      this.minY = 0.0;
      this.maxX = worldW;
      this.maxY = worldH;
    }
  }

  setCollisionMode(mode: i32, bgColor: i32 = -1, bounce: f64 = 0.65): void {
    this.collisionMode = mode < 0 ? 0 : (mode > 2 ? 2 : mode);
    this.pixelBgColor = bgColor < 0 ? -1 : (bgColor & 15);
    this.pixelBounce = this.clamp01(bounce);
  }

  setBall(
    id: i32,
    x: f64,
    y: f64,
    r: f64,
    mass: f64 = 1.0,
    col: i32 = 10,
    bounce: f64 = 0.7,
    fric: f64 = 0.2,
    angleDeg: f64 = 0.0
  ): void {
    if (!this.validId(id)) return;
    const rad = r < 1.0 ? 1.0 : (r > 160.0 ? 160.0 : r);
    const stat = mass <= 0.0;
    this.active[id] = 1;
    this.enabled[id] = 1;
    this.shape[id] = SHAPE_CIRCLE;
    this.isStatic[id] = stat ? 1 : 0;
    this.grounded[id] = 0;
    this.x[id] = x;
    this.y[id] = y;
    this.vx[id] = 0.0;
    this.vy[id] = 0.0;
    this.fx[id] = 0.0;
    this.fy[id] = 0.0;
    this.r[id] = rad;
    this.hw[id] = rad;
    this.hh[id] = rad;
    this.angle[id] = angleDeg * (Math.PI / 180.0);
    this.omega[id] = 0.0;
    this.torque[id] = 0.0;
    this.mass[id] = stat ? 0.0 : mass;
    this.invMass[id] = stat ? 0.0 : 1.0 / mass;
    const inert = stat ? 0.0 : 0.5 * mass * rad * rad;
    this.inertia[id] = inert;
    this.invInertia[id] = inert > 0.0001 ? 1.0 / inert : 0.0;
    this.restitution[id] = this.clamp01(bounce);
    this.friction[id] = this.clamp01(fric);
    this.drag[id] = 0.005;
    this.angDrag[id] = 0.025;
    this.color[id] = col & 15;
    this.tag[id] = 0;
    this.lastHitId[id] = -1;
    this.actMoveMode[id] = 0;
    this.actSign[id] = 1.0;
    this.actSpinActive[id] = 0;
    this.actSpinOmega[id] = 0.0;
  }

  setBox(
    id: i32,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    mass: f64 = 0.0,
    col: i32 = 6,
    bounce: f64 = 0.5,
    fric: f64 = 0.3,
    angleDeg: f64 = 0.0
  ): void {
    if (!this.validId(id)) return;
    const hwv = w * 0.5 < 1.0 ? 1.0 : w * 0.5;
    const hhv = h * 0.5 < 1.0 ? 1.0 : h * 0.5;
    const stat = mass <= 0.0;
    this.active[id] = 1;
    this.enabled[id] = 1;
    this.shape[id] = SHAPE_BOX;
    this.isStatic[id] = stat ? 1 : 0;
    this.grounded[id] = 0;
    this.x[id] = x;
    this.y[id] = y;
    this.vx[id] = 0.0;
    this.vy[id] = 0.0;
    this.fx[id] = 0.0;
    this.fy[id] = 0.0;
    this.r[id] = hwv > hhv ? hwv : hhv;
    this.hw[id] = hwv;
    this.hh[id] = hhv;
    this.angle[id] = angleDeg * (Math.PI / 180.0);
    this.omega[id] = 0.0;
    this.torque[id] = 0.0;
    this.mass[id] = stat ? 0.0 : mass;
    this.invMass[id] = stat ? 0.0 : 1.0 / mass;
    const inert = stat ? 0.0 : (mass * (hwv * hwv + hhv * hhv)) / 3.0;
    this.inertia[id] = inert;
    this.invInertia[id] = inert > 0.0001 ? 1.0 / inert : 0.0;
    this.restitution[id] = this.clamp01(bounce);
    this.friction[id] = this.clamp01(fric);
    this.drag[id] = 0.005;
    this.angDrag[id] = 0.025;
    this.color[id] = col & 15;
    this.tag[id] = 0;
    this.lastHitId[id] = -1;
    this.actMoveMode[id] = 0;
    this.actSign[id] = 1.0;
    this.actSpinActive[id] = 0;
    this.actSpinOmega[id] = 0.0;
  }

  setAngleDeg(id: i32, deg: f64): void {
    if (!this.validId(id) || this.active[id] == 0) return;
    this.angle[id] = deg * (Math.PI / 180.0);
  }

  getAngleDeg(id: i32): f64 {
    return this.validId(id) && this.active[id] != 0 ? this.angle[id] * (180.0 / Math.PI) : 0.0;
  }

  setOmegaDeg(id: i32, degPerSec: f64): void {
    if (!this.validId(id) || this.active[id] == 0 || this.isStatic[id] != 0) return;
    this.omega[id] = degPerSec * (Math.PI / 180.0);
  }

  getOmegaDeg(id: i32): f64 {
    return this.validId(id) && this.active[id] != 0 ? this.omega[id] * (180.0 / Math.PI) : 0.0;
  }

  addTorque(id: i32, t: f64): void {
    if (!this.validId(id) || this.active[id] == 0 || this.enabled[id] == 0 || this.isStatic[id] != 0) return;
    this.torque[id] += t;
  }

  setMoveDir(id: i32, dirDeg: f64, speed: f64): void {
    if (!this.validId(id) || this.active[id] == 0) return;
    const rad = dirDeg * (Math.PI / 180.0);
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    this.vx[id] = dx * speed;
    this.vy[id] = dy * speed;
    if (this.isStatic[id] != 0) {
      if (Math.abs(speed) > 0.0001) {
        this.actMoveMode[id] = 1;
        this.actDirX[id] = dx;
        this.actDirY[id] = dy;
        this.actSpeed[id] = speed;
        this.actDist[id] = 0.0;
        this.actSign[id] = 1.0;
      } else {
        this.actMoveMode[id] = 0;
      }
    } else {
      this.actMoveMode[id] = 0;
    }
  }

  setDrive(id: i32, dirDeg: f64, speed: f64, dist: f64 = 0.0): void {
    if (!this.validId(id) || this.active[id] == 0) return;
    if (Math.abs(speed) <= 0.0001) {
      this.actMoveMode[id] = 0;
      if (this.isStatic[id] != 0) {
        this.vx[id] = 0.0;
        this.vy[id] = 0.0;
      }
      return;
    }
    const rad = dirDeg * (Math.PI / 180.0);
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const absDist = Math.abs(dist);
    this.actDirX[id] = dx;
    this.actDirY[id] = dy;
    this.actSpeed[id] = speed;
    this.actDist[id] = absDist;
    this.actOriginX[id] = this.x[id];
    this.actOriginY[id] = this.y[id];
    this.actPhase[id] = 0.0;
    this.actSign[id] = 1.0;
    this.actMoveMode[id] = absDist > 0.0001 ? 2 : 1;
    this.vx[id] = dx * speed;
    this.vy[id] = dy * speed;
  }

  setSpin(id: i32, degPerSec: f64): void {
    if (!this.validId(id) || this.active[id] == 0) return;
    if (Math.abs(degPerSec) <= 0.0001) {
      this.actSpinActive[id] = 0;
      this.actSpinOmega[id] = 0.0;
      if (this.isStatic[id] != 0) {
        this.omega[id] = 0.0;
      }
      return;
    }
    const radPerSec = degPerSec * (Math.PI / 180.0);
    this.actSpinActive[id] = 1;
    this.actSpinOmega[id] = radPerSec;
    this.omega[id] = radPerSec;
  }

  setEnabled(id: i32, on: bool): void {
    if (!this.validId(id) || this.active[id] == 0) return;
    this.enabled[id] = on ? 1 : 0;
    if (!on) {
      this.grounded[id] = 0;
      this.lastHitId[id] = -1;
    }
  }

  deleteBody(id: i32): void {
    if (!this.validId(id)) return;
    this.active[id] = 0;
    this.enabled[id] = 0;
    this.grounded[id] = 0;
    this.lastHitId[id] = -1;
    this.actMoveMode[id] = 0;
    this.actSign[id] = 1.0;
    this.actSpinActive[id] = 0;
    this.actSpinOmega[id] = 0.0;
    for (let s = 0; s < PHYS_MAX_SPRINGS; s++) {
      if (this.sActive[s] != 0 && (this.sA[s] == id || this.sB[s] == id)) {
        this.sActive[s] = 0;
      }
    }
  }

  setPos(id: i32, x: f64, y: f64): void {
    if (!this.validId(id) || this.active[id] == 0) return;
    this.x[id] = x;
    this.y[id] = y;
  }

  setVel(id: i32, vx: f64, vy: f64): void {
    if (!this.validId(id) || this.active[id] == 0) return;
    this.vx[id] = vx;
    this.vy[id] = vy;
  }

  addForce(id: i32, fx: f64, fy: f64): void {
    if (!this.validId(id) || this.active[id] == 0 || this.enabled[id] == 0 || this.isStatic[id] != 0) return;
    this.fx[id] += fx;
    this.fy[id] += fy;
  }

  applyImpulse(id: i32, ix: f64, iy: f64): void {
    if (!this.validId(id) || this.active[id] == 0 || this.enabled[id] == 0 || this.isStatic[id] != 0) return;
    this.vx[id] += ix * this.invMass[id];
    this.vy[id] += iy * this.invMass[id];
  }

  setProps(id: i32, bounce: f64, fric: f64, drag: f64 = 0.005, tag: i32 = 0): void {
    if (!this.validId(id) || this.active[id] == 0) return;
    this.restitution[id] = this.clamp01(bounce);
    this.friction[id] = this.clamp01(fric);
    this.drag[id] = drag < 0.0 ? 0.0 : (drag > 1.0 ? 1.0 : drag);
    this.tag[id] = tag;
  }

  setSpring(sid: i32, a: i32, b: i32, restLen: f64, k: f64, damp: f64 = 2.0): void {
    if (!this.validSpringId(sid) || !this.validId(a) || !this.validId(b)) return;
    this.sActive[sid] = 1;
    this.sA[sid] = a;
    this.sB[sid] = b;
    this.sAx[sid] = 0.0;
    this.sAy[sid] = 0.0;
    this.sRest[sid] = restLen < 0.0 ? 0.0 : restLen;
    this.sK[sid] = k < 0.0 ? 0.0 : k;
    this.sDamp[sid] = damp < 0.0 ? 0.0 : damp;
  }

  setAnchorSpring(
    sid: i32,
    a: i32,
    ax: f64,
    ay: f64,
    restLen: f64,
    k: f64,
    damp: f64 = 2.0
  ): void {
    if (!this.validSpringId(sid) || !this.validId(a)) return;
    this.sActive[sid] = 1;
    this.sA[sid] = a;
    this.sB[sid] = -1;
    this.sAx[sid] = ax;
    this.sAy[sid] = ay;
    this.sRest[sid] = restLen < 0.0 ? 0.0 : restLen;
    this.sK[sid] = k < 0.0 ? 0.0 : k;
    this.sDamp[sid] = damp < 0.0 ? 0.0 : damp;
  }

  private fillBoxCorners(id: i32, outX: StaticArray<f64>, outY: StaticArray<f64>): void {
    const cx = this.x[id];
    const cy = this.y[id];
    const hw = this.hw[id];
    const hh = this.hh[id];
    const ang = this.angle[id];
    if (Math.abs(ang) <= 0.0001) {
      outX[0] = cx - hw; outY[0] = cy - hh;
      outX[1] = cx + hw; outY[1] = cy - hh;
      outX[2] = cx + hw; outY[2] = cy + hh;
      outX[3] = cx - hw; outY[3] = cy + hh;
      return;
    }
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const hwx = hw * ca;
    const hwy = hw * sa;
    const hhx = -hh * sa;
    const hhy = hh * ca;
    outX[0] = cx - hwx - hhx; outY[0] = cy - hwy - hhy;
    outX[1] = cx + hwx - hhx; outY[1] = cy + hwy - hhy;
    outX[2] = cx + hwx + hhx; outY[2] = cy + hwy + hhy;
    outX[3] = cx - hwx + hhx; outY[3] = cy - hwy + hhy;
  }

  private computeBoxBoxContact(i: i32, j: i32, nx: f64, ny: f64): void {
    this.fillBoxCorners(i, this.cAx, this.cAy);
    this.fillBoxCorners(j, this.cBx, this.cBy);

    // Support points of box i furthest along +n
    let maxDotI: f64 = -1e18;
    for (let k = 0; k < 4; k++) {
      const d = this.cAx[k] * nx + this.cAy[k] * ny;
      if (d > maxDotI) maxDotI = d;
    }
    let countI: i32 = 0;
    let firstI: i32 = 0;
    const tx = -ny;
    const ty = nx;
    let minTI: f64 = 1e18;
    let maxTI: f64 = -1e18;
    for (let k = 0; k < 4; k++) {
      const d = this.cAx[k] * nx + this.cAy[k] * ny;
      if (d >= maxDotI - 0.5) {
        if (countI == 0) firstI = k;
        countI++;
        const t = this.cAx[k] * tx + this.cAy[k] * ty;
        if (t < minTI) minTI = t;
        if (t > maxTI) maxTI = t;
      }
    }

    // Support points of box j furthest along -n
    let maxDotJ: f64 = -1e18;
    for (let k = 0; k < 4; k++) {
      const d = -(this.cBx[k] * nx + this.cBy[k] * ny);
      if (d > maxDotJ) maxDotJ = d;
    }
    let countJ: i32 = 0;
    let firstJ: i32 = 0;
    let minTJ: f64 = 1e18;
    let maxTJ: f64 = -1e18;
    for (let k = 0; k < 4; k++) {
      const d = -(this.cBx[k] * nx + this.cBy[k] * ny);
      if (d >= maxDotJ - 0.5) {
        if (countJ == 0) firstJ = k;
        countJ++;
        const t = this.cBx[k] * tx + this.cBy[k] * ty;
        if (t < minTJ) minTJ = t;
        if (t > maxTJ) maxTJ = t;
      }
    }

    if (countI == 1 && countJ >= 2) {
      this.tmpCpX = this.cAx[firstI];
      this.tmpCpY = this.cAy[firstI];
    } else if (countJ == 1 && countI >= 2) {
      this.tmpCpX = this.cBx[firstJ];
      this.tmpCpY = this.cBy[firstJ];
    } else if (countI == 1 && countJ == 1) {
      this.tmpCpX = 0.5 * (this.cAx[firstI] + this.cBx[firstJ]);
      this.tmpCpY = 0.5 * (this.cAy[firstI] + this.cBy[firstJ]);
    } else {
      const ov0 = minTI > minTJ ? minTI : minTJ;
      const ov1 = maxTI < maxTJ ? maxTI : maxTJ;
      const tMid = ov0 <= ov1 ? 0.5 * (ov0 + ov1) : 0.25 * (minTI + maxTI + minTJ + maxTJ);
      const nMid = 0.5 * (maxDotI - maxDotJ);
      this.tmpCpX = nMid * nx + tMid * tx;
      this.tmpCpY = nMid * ny + tMid * ty;
    }
  }

  private recordContactAt(
    i: i32,
    j: i32,
    nx: f64,
    ny: f64,
    pen: f64,
    cpX: f64,
    cpY: f64
  ): void {
    // Normal points from body i toward body j
    this.hitMatrix[i * PHYS_MAX_BODIES + j] = 1;
    this.hitMatrix[j * PHYS_MAX_BODIES + i] = 1;
    this.lastHitId[i] = j;
    this.lastHitId[j] = i;
    if (ny > 0.5) this.grounded[i] = 1;
    if (ny < -0.5) this.grounded[j] = 1;

    const invA = this.invMass[i];
    const invB = this.invMass[j];
    const invIA = this.invInertia[i];
    const invIB = this.invInertia[j];
    const invSum = invA + invB;
    if (invSum <= 0.0) return;

    const rAx = cpX - this.x[i];
    const rAy = cpY - this.y[i];
    const rBx = cpX - this.x[j];
    const rBy = cpY - this.y[j];

    const slop: f64 = 0.02;
    const percent: f64 = 0.92;
    const corrMag = pen > slop ? ((pen - slop) / invSum) * percent : 0.0;
    if (corrMag > 0.0) {
      const cx = corrMag * nx;
      const cy = corrMag * ny;
      if (this.isStatic[i] == 0) {
        this.x[i] -= cx * invA;
        this.y[i] -= cy * invA;
      }
      if (this.isStatic[j] == 0) {
        this.x[j] += cx * invB;
        this.y[j] += cy * invB;
      }
    }

    // Kinematic crush-rebound guard: if a motorized static wall (mass=0) pins a dynamic body
    // against bounds or another wall and keeps compressing it (>2.2 px), back off & reverse
    if (this.isStatic[i] != 0 && this.actMoveMode[i] != 0 && this.isStatic[j] == 0 && pen > 2.2) {
      const pushVel = this.vx[i] * nx + this.vy[i] * ny;
      if (pushVel > 5.0) {
        this.x[i] -= nx * pen * 0.5;
        this.y[i] -= ny * pen * 0.5;
        this.actSign[i] = -this.actSign[i];
        this.vx[i] = this.actDirX[i] * this.actSpeed[i] * this.actSign[i];
        this.vy[i] = this.actDirY[i] * this.actSpeed[i] * this.actSign[i];
        if (this.actMoveMode[i] == 2) {
          let ph =
            (this.x[i] - this.actOriginX[i]) * this.actDirX[i] +
            (this.y[i] - this.actOriginY[i]) * this.actDirY[i];
          if (ph < 0.0) ph = 0.0;
          if (ph > this.actDist[i]) ph = this.actDist[i];
          this.actPhase[i] = ph;
        }
      }
    } else if (this.isStatic[j] != 0 && this.actMoveMode[j] != 0 && this.isStatic[i] == 0 && pen > 2.2) {
      const pushVel = -(this.vx[j] * nx + this.vy[j] * ny);
      if (pushVel > 5.0) {
        this.x[j] += nx * pen * 0.5;
        this.y[j] += ny * pen * 0.5;
        this.actSign[j] = -this.actSign[j];
        this.vx[j] = this.actDirX[j] * this.actSpeed[j] * this.actSign[j];
        this.vy[j] = this.actDirY[j] * this.actSpeed[j] * this.actSign[j];
        if (this.actMoveMode[j] == 2) {
          let ph =
            (this.x[j] - this.actOriginX[j]) * this.actDirX[j] +
            (this.y[j] - this.actOriginY[j]) * this.actDirY[j];
          if (ph < 0.0) ph = 0.0;
          if (ph > this.actDist[j]) ph = this.actDist[j];
          this.actPhase[j] = ph;
        }
      }
    }

    const vAx = this.vx[i] - this.omega[i] * rAy;
    const vAy = this.vy[i] + this.omega[i] * rAx;
    const vBx = this.vx[j] - this.omega[j] * rBy;
    const vBy = this.vy[j] + this.omega[j] * rBx;
    const rvx = vBx - vAx;
    const rvy = vBy - vAy;
    const velAlongNormal = rvx * nx + rvy * ny;
    if (velAlongNormal > 0.0) return;

    const rAxN = rAx * ny - rAy * nx;
    const rBxN = rBx * ny - rBy * nx;
    const denom = invA + invB + rAxN * rAxN * invIA + rBxN * rBxN * invIB;
    if (denom <= 0.0) return;

    const e =
      this.restitution[i] < this.restitution[j]
        ? this.restitution[i]
        : this.restitution[j];
    const effE = Math.abs(velAlongNormal) < 18.0 ? 0.0 : e;
    const jImpulse = (-(1.0 + effE) * velAlongNormal) / denom;
    const ix = jImpulse * nx;
    const iy = jImpulse * ny;

    if (this.isStatic[i] == 0) {
      this.vx[i] -= ix * invA;
      this.vy[i] -= iy * invA;
      this.omega[i] -= (rAx * iy - rAy * ix) * invIA;
    }
    if (this.isStatic[j] == 0) {
      this.vx[j] += ix * invB;
      this.vy[j] += iy * invB;
      this.omega[j] += (rBx * iy - rBy * ix) * invIB;
    }

    // Tangential Coulomb friction at contact point
    const vAx2 = this.vx[i] - this.omega[i] * rAy;
    const vAy2 = this.vy[i] + this.omega[i] * rAx;
    const vBx2 = this.vx[j] - this.omega[j] * rBy;
    const vBy2 = this.vy[j] + this.omega[j] * rBx;
    const rvx2 = vBx2 - vAx2;
    const rvy2 = vBy2 - vAy2;
    const vn2 = rvx2 * nx + rvy2 * ny;
    let tx = rvx2 - vn2 * nx;
    let ty = rvy2 - vn2 * ny;
    const tLen = Math.sqrt(tx * tx + ty * ty);
    if (tLen > 0.0001) {
      tx /= tLen;
      ty /= tLen;
      const rAxT = rAx * ty - rAy * tx;
      const rBxT = rBx * ty - rBy * tx;
      const tDenom = invA + invB + rAxT * rAxT * invIA + rBxT * rBxT * invIB;
      if (tDenom > 0.0) {
        let jt = -(rvx2 * tx + rvy2 * ty) / tDenom;
        const mu = Math.sqrt(this.friction[i] * this.friction[j]);
        const maxJt = jImpulse * mu;
        if (jt > maxJt) jt = maxJt;
        if (jt < -maxJt) jt = -maxJt;
        const ftx = jt * tx;
        const fty = jt * ty;
        if (this.isStatic[i] == 0) {
          this.vx[i] -= ftx * invA;
          this.vy[i] -= fty * invA;
          this.omega[i] -= (rAx * fty - rAy * ftx) * invIA;
        }
        if (this.isStatic[j] == 0) {
          this.vx[j] += ftx * invB;
          this.vy[j] += fty * invB;
          this.omega[j] += (rBx * fty - rBy * ftx) * invIB;
        }
      }
    }
  }

  private resolveBodyVsStaticPlane(
    i: i32,
    nx: f64,
    ny: f64,
    pen: f64,
    cpX: f64,
    cpY: f64,
    planeBounce: f64
  ): void {
    const rAx = cpX - this.x[i];
    const rAy = cpY - this.y[i];
    this.x[i] -= nx * pen;
    this.y[i] -= ny * pen;

    const invM = this.invMass[i];
    const invI = this.invInertia[i];
    const vAx = this.vx[i] - this.omega[i] * rAy;
    const vAy = this.vy[i] + this.omega[i] * rAx;
    const vn = -(vAx * nx + vAy * ny);
    if (vn >= 0.0) return;

    const rAxN = rAx * ny - rAy * nx;
    const denom = invM + rAxN * rAxN * invI;
    if (denom <= 0.0) return;

    const e = this.restitution[i] < planeBounce ? this.restitution[i] : planeBounce;
    const effE = Math.abs(vn) < 18.0 ? 0.0 : e;
    const jImpulse = (-(1.0 + effE) * vn) / denom;
    const ix = jImpulse * nx;
    const iy = jImpulse * ny;

    this.vx[i] -= ix * invM;
    this.vy[i] -= iy * invM;
    this.omega[i] -= (rAx * iy - rAy * ix) * invI;

    const vAx2 = this.vx[i] - this.omega[i] * rAy;
    const vAy2 = this.vy[i] + this.omega[i] * rAx;
    const rvx2 = -vAx2;
    const rvy2 = -vAy2;
    const vn2 = rvx2 * nx + rvy2 * ny;
    let tx = rvx2 - vn2 * nx;
    let ty = rvy2 - vn2 * ny;
    const tLen = Math.sqrt(tx * tx + ty * ty);
    if (tLen > 0.0001) {
      tx /= tLen;
      ty /= tLen;
      const rAxT = rAx * ty - rAy * tx;
      const tDenom = invM + rAxT * rAxT * invI;
      if (tDenom > 0.0) {
        let jt = -(rvx2 * tx + rvy2 * ty) / tDenom;
        const maxJt = jImpulse * this.friction[i];
        if (jt > maxJt) jt = maxJt;
        if (jt < -maxJt) jt = -maxJt;
        const ftx = jt * tx;
        const fty = jt * ty;
        this.vx[i] -= ftx * invM;
        this.vy[i] -= fty * invM;
        this.omega[i] -= (rAx * fty - rAy * ftx) * invI;
      }
    }
  }

  private resolvePair(i: i32, j: i32): void {
    const sA = this.shape[i];
    const sB = this.shape[j];

    if (sA == SHAPE_CIRCLE && sB == SHAPE_CIRCLE) {
      const dx = this.x[j] - this.x[i];
      const dy = this.y[j] - this.y[i];
      const rSum = this.r[i] + this.r[j];
      const d2 = dx * dx + dy * dy;
      if (d2 >= rSum * rSum) return;
      const d = Math.sqrt(d2);
      const nx = d > 0.0001 ? dx / d : 0.0;
      const ny = d > 0.0001 ? dy / d : 1.0;
      const pen = d > 0.0001 ? rSum - d : rSum;
      const cpX = this.x[i] + nx * this.r[i];
      const cpY = this.y[i] + ny * this.r[i];
      this.recordContactAt(i, j, nx, ny, pen, cpX, cpY);
      return;
    }

    if (sA == SHAPE_BOX && sB == SHAPE_BOX) {
      const dx = this.x[j] - this.x[i];
      const dy = this.y[j] - this.y[i];
      const angA = this.angle[i];
      const angB = this.angle[j];
      if (Math.abs(angA) < 0.0001 && Math.abs(angB) < 0.0001) {
        const ox = this.hw[i] + this.hw[j] - Math.abs(dx);
        if (ox <= 0.0) return;
        const oy = this.hh[i] + this.hh[j] - Math.abs(dy);
        if (oy <= 0.0) return;
        if (ox < oy) {
          const nx = dx < 0.0 ? -1.0 : 1.0;
          this.computeBoxBoxContact(i, j, nx, 0.0);
          this.recordContactAt(i, j, nx, 0.0, ox, this.tmpCpX, this.tmpCpY);
        } else {
          const ny = dy < 0.0 ? -1.0 : 1.0;
          this.computeBoxBoxContact(i, j, 0.0, ny);
          this.recordContactAt(i, j, 0.0, ny, oy, this.tmpCpX, this.tmpCpY);
        }
        return;
      }

      // 4-axis SAT for Oriented Bounding Boxes (OBB)
      const cosA = Math.cos(angA);
      const sinA = Math.sin(angA);
      const cosB = Math.cos(angB);
      const sinB = Math.sin(angB);
      const uAx = cosA, uAy = sinA, vAx = -sinA, vAy = cosA;
      const uBx = cosB, uBy = sinB, vBx = -sinB, vBy = cosB;
      const hwA = this.hw[i], hhA = this.hh[i];
      const hwB = this.hw[j], hhB = this.hh[j];

      let minPen: f64 = 1e9;
      let bestNx: f64 = 1.0;
      let bestNy: f64 = 0.0;

      for (let axisIdx = 0; axisIdx < 4; axisIdx++) {
        let ax: f64 = 0.0;
        let ay: f64 = 0.0;
        if (axisIdx == 0) { ax = uAx; ay = uAy; }
        else if (axisIdx == 1) { ax = vAx; ay = vAy; }
        else if (axisIdx == 2) { ax = uBx; ay = uBy; }
        else { ax = vBx; ay = vBy; }

        const projA =
          hwA * Math.abs(uAx * ax + uAy * ay) +
          hhA * Math.abs(vAx * ax + vAy * ay);
        const projB =
          hwB * Math.abs(uBx * ax + uBy * ay) +
          hhB * Math.abs(vBx * ax + vBy * ay);
        const dist = Math.abs(dx * ax + dy * ay);
        const overlap = projA + projB - dist;
        if (overlap <= 0.0) return;
        if (overlap < minPen) {
          minPen = overlap;
          const sign = dx * ax + dy * ay < 0.0 ? -1.0 : 1.0;
          bestNx = ax * sign;
          bestNy = ay * sign;
        }
      }
      this.computeBoxBoxContact(i, j, bestNx, bestNy);
      this.recordContactAt(i, j, bestNx, bestNy, minPen, this.tmpCpX, this.tmpCpY);
      return;
    }

    // Circle vs Box (supports oriented boxes via local-frame rotation)
    const cIsI = sA == SHAPE_CIRCLE;
    const cIdx = cIsI ? i : j;
    const bIdx = cIsI ? j : i;

    const wx = this.x[cIdx] - this.x[bIdx];
    const wy = this.y[cIdx] - this.y[bIdx];
    const bAng = this.angle[bIdx];
    const cosA = Math.cos(bAng);
    const sinA = Math.sin(bAng);
    const relX = wx * cosA + wy * sinA;
    const relY = -wx * sinA + wy * cosA;
    const bhw = this.hw[bIdx];
    const bhh = this.hh[bIdx];
    const cr = this.r[cIdx];

    let clX = relX < -bhw ? -bhw : (relX > bhw ? bhw : relX);
    let clY = relY < -bhh ? -bhh : (relY > bhh ? bhh : relY);

    let dx = relX - clX;
    let dy = relY - clY;
    const inside = Math.abs(dx) < 0.0001 && Math.abs(dy) < 0.0001;

    let lnx: f64 = 0.0; // local normal from box toward circle
    let lny: f64 = 0.0;
    let pen: f64 = 0.0;

    if (!inside) {
      const d2 = dx * dx + dy * dy;
      if (d2 >= cr * cr) return;
      const d = Math.sqrt(d2);
      lnx = dx / d;
      lny = dy / d;
      pen = cr - d;
    } else {
      const px = bhw - Math.abs(relX);
      const py = bhh - Math.abs(relY);
      if (px < py) {
        lnx = relX < 0.0 ? -1.0 : 1.0;
        lny = 0.0;
        pen = px + cr;
      } else {
        lnx = 0.0;
        lny = relY < 0.0 ? -1.0 : 1.0;
        pen = py + cr;
      }
    }

    // Contact point in world coords and normal from box toward circle
    const cpX = this.x[bIdx] + clX * cosA - clY * sinA;
    const cpY = this.y[bIdx] + clX * sinA + clY * cosA;
    const nxCB = lnx * cosA - lny * sinA;
    const nyCB = lnx * sinA + lny * cosA;

    if (cIsI) {
      this.recordContactAt(i, j, -nxCB, -nyCB, pen, cpX, cpY);
    } else {
      this.recordContactAt(i, j, nxCB, nyCB, pen, cpX, cpY);
    }
  }

  private resolveBodyVsPixels(i: i32, gfx: GfxBuffer): void {
    const bg: i32 = this.pixelBgColor >= 0 ? (this.pixelBgColor & 15) : (gfx.bgColor & 15);
    const gw = gfx.width;
    const gh = gfx.height;
    const cx = this.x[i];
    const cy = this.y[i];

    if (this.shape[i] == SHAPE_CIRCLE) {
      const rad = this.r[i];
      const r2 = rad * rad;
      const stride: i32 = rad > 20.0 ? 2 : 1;
      let x0: i32 = <i32>Math.floor(cx - rad);
      let y0: i32 = <i32>Math.floor(cy - rad);
      let x1: i32 = <i32>Math.ceil(cx + rad);
      let y1: i32 = <i32>Math.ceil(cy + rad);
      if (x0 < 0) x0 = 0;
      if (y0 < 0) y0 = 0;
      if (x1 > gw - 1) x1 = gw - 1;
      if (y1 > gh - 1) y1 = gh - 1;

      let sumDx: f64 = 0.0;
      let sumDy: f64 = 0.0;
      let sumPx: f64 = 0.0;
      let sumPy: f64 = 0.0;
      let count: i32 = 0;

      for (let py = y0; py <= y1; py += stride) {
        const rowOff = py * gw;
        const dy = <f64>py + 0.5 - cy;
        for (let px = x0; px <= x1; px += stride) {
          if (<i32>gfx.pixels[rowOff + px] == bg) continue;
          const dx = <f64>px + 0.5 - cx;
          if (dx * dx + dy * dy <= r2) {
            sumDx += dx;
            sumDy += dy;
            sumPx += <f64>px + 0.5;
            sumPy += <f64>py + 0.5;
            count++;
          }
        }
      }
      if (count == 0) return;

      const dLen = Math.sqrt(sumDx * sumDx + sumDy * sumDy);
      const nx = dLen > 0.001 ? sumDx / dLen : 0.0;
      const ny = dLen > 0.001 ? sumDy / dLen : 1.0;

      let minProj: f64 = rad;
      let hasMin = false;
      for (let py = y0; py <= y1; py += stride) {
        const rowOff = py * gw;
        const dy = <f64>py + 0.5 - cy;
        for (let px = x0; px <= x1; px += stride) {
          if (<i32>gfx.pixels[rowOff + px] == bg) continue;
          const dx = <f64>px + 0.5 - cx;
          if (dx * dx + dy * dy <= r2) {
            const proj = dx * nx + dy * ny;
            if (proj >= 0.0 && (!hasMin || proj < minProj)) {
              minProj = proj;
              hasMin = true;
            }
          }
        }
      }
      let pen = hasMin ? rad - minProj : rad * 0.4;
      if (pen < 0.25) pen = 0.25;
      if (pen > rad * 0.85) pen = rad * 0.85;
      const cpX = sumPx / <f64>count;
      const cpY = sumPy / <f64>count;
      this.resolveBodyVsStaticPlane(i, nx, ny, pen, cpX, cpY, this.pixelBounce);
      if (ny > 0.5) this.grounded[i] = 1;
      this.lastHitId[i] = PHYS_HIT_PIXELS;
      return;
    }

    // SHAPE_BOX (OBB)
    const ang = this.angle[i];
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const hw = this.hw[i];
    const hh = this.hh[i];
    const absCos = Math.abs(cosA);
    const absSin = Math.abs(sinA);
    const extX = hw * absCos + hh * absSin;
    const extY = hw * absSin + hh * absCos;
    const stride: i32 = extX > 24.0 || extY > 24.0 ? 2 : 1;

    let x0: i32 = <i32>Math.floor(cx - extX);
    let y0: i32 = <i32>Math.floor(cy - extY);
    let x1: i32 = <i32>Math.ceil(cx + extX);
    let y1: i32 = <i32>Math.ceil(cy + extY);
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > gw - 1) x1 = gw - 1;
    if (y1 > gh - 1) y1 = gh - 1;

    let sumDx: f64 = 0.0;
    let sumDy: f64 = 0.0;
    let sumPx: f64 = 0.0;
    let sumPy: f64 = 0.0;
    let count: i32 = 0;

    for (let py = y0; py <= y1; py += stride) {
      const rowOff = py * gw;
      const dy = <f64>py + 0.5 - cy;
      for (let px = x0; px <= x1; px += stride) {
        if (<i32>gfx.pixels[rowOff + px] == bg) continue;
        const dx = <f64>px + 0.5 - cx;
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
          sumDx += dx;
          sumDy += dy;
          sumPx += <f64>px + 0.5;
          sumPy += <f64>py + 0.5;
          count++;
        }
      }
    }
    if (count == 0) return;

    const dLen = Math.sqrt(sumDx * sumDx + sumDy * sumDy);
    const nx = dLen > 0.001 ? sumDx / dLen : 0.0;
    const ny = dLen > 0.001 ? sumDy / dLen : 1.0;
    const cpX = sumPx / <f64>count;
    const cpY = sumPy / <f64>count;
    const boxExtent = hw * Math.abs(cosA * nx + sinA * ny) + hh * Math.abs(-sinA * nx + cosA * ny);

    let minProj: f64 = boxExtent;
    let hasMin = false;
    for (let py = y0; py <= y1; py += stride) {
      const rowOff = py * gw;
      const dy = <f64>py + 0.5 - cy;
      for (let px = x0; px <= x1; px += stride) {
        if (<i32>gfx.pixels[rowOff + px] == bg) continue;
        const dx = <f64>px + 0.5 - cx;
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
          const proj = dx * nx + dy * ny;
          if (proj >= 0.0 && (!hasMin || proj < minProj)) {
            minProj = proj;
            hasMin = true;
          }
        }
      }
    }
    const maxPen = hw < hh ? hw : hh;
    let pen = hasMin ? boxExtent - minProj : maxPen * 0.4;
    if (pen < 0.25) pen = 0.25;
    if (pen > maxPen) pen = maxPen;
    this.resolveBodyVsStaticPlane(i, nx, ny, pen, cpX, cpY, this.pixelBounce);
    if (ny > 0.5) this.grounded[i] = 1;
    this.lastHitId[i] = PHYS_HIT_PIXELS;
  }

  step(dt: f64 = 0.033, substeps: i32 = 4, gfx: GfxBuffer | null = null): void {
    const clampedDt = dt < 0.001 ? 0.001 : (dt > 0.1 ? 0.1 : dt);
    let steps = substeps < 1 ? 1 : (substeps > 16 ? 16 : substeps);
    let maxDisp: f64 = 0.0;
    for (let i = 0; i < PHYS_MAX_BODIES; i++) {
      if (this.active[i] == 0 || this.enabled[i] == 0) continue;
      const spd = Math.sqrt(this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i]);
      const disp = spd * clampedDt + Math.abs(this.omega[i]) * this.r[i] * clampedDt;
      if (disp > maxDisp) maxDisp = disp;
    }
    const needed = <i32>Math.ceil(maxDisp / 2.0);
    if (needed > steps) {
      steps = needed > 16 ? 16 : needed;
    }
    const sdt = clampedDt / <f64>steps;

    for (let i = 0; i < PHYS_MAX_BODIES; i++) {
      this.grounded[i] = 0;
      this.lastHitId[i] = -1;
    }
    for (let i = 0; i < this.hitMatrix.length; i++) {
      this.hitMatrix[i] = 0;
    }

    for (let stepIdx = 0; stepIdx < steps; stepIdx++) {
      // 1) Spring forces (Hooke + damping)
      for (let s = 0; s < PHYS_MAX_SPRINGS; s++) {
        if (this.sActive[s] == 0) continue;
        const a = this.sA[s];
        if (this.active[a] == 0 || this.enabled[a] == 0) continue;
        const b = this.sB[s];
        let bx: f64 = 0.0;
        let by: f64 = 0.0;
        let bvx: f64 = 0.0;
        let bvy: f64 = 0.0;
        let bDynamic = false;
        if (b >= 0) {
          if (this.active[b] == 0 || this.enabled[b] == 0) continue;
          bx = this.x[b];
          by = this.y[b];
          bvx = this.vx[b];
          bvy = this.vy[b];
          bDynamic = this.isStatic[b] == 0;
        } else {
          bx = this.sAx[s];
          by = this.sAy[s];
        }
        const dx = bx - this.x[a];
        const dy = by - this.y[a];
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 0.0001) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const stretch = dist - this.sRest[s];
        const relV = (bvx - this.vx[a]) * nx + (bvy - this.vy[a]) * ny;
        const forceMag = this.sK[s] * stretch + this.sDamp[s] * relV;
        const sfx = forceMag * nx;
        const sfy = forceMag * ny;
        if (this.isStatic[a] == 0) {
          this.vx[a] += sfx * this.invMass[a] * sdt;
          this.vy[a] += sfy * this.invMass[a] * sdt;
        }
        if (b >= 0 && bDynamic) {
          this.vx[b] -= sfx * this.invMass[b] * sdt;
          this.vy[b] -= sfy * this.invMass[b] * sdt;
        }
      }

      // 2) Semi-implicit Euler integration & per-body motion/spin activities
      for (let i = 0; i < PHYS_MAX_BODIES; i++) {
        if (this.active[i] == 0 || this.enabled[i] == 0) continue;
        const moveMode = this.actMoveMode[i];
        const spinOn = this.actSpinActive[i] != 0;
        const isStat = this.isStatic[i] != 0;
        if (isStat && moveMode == 0 && !spinOn) continue;

        if (moveMode == 1) {
          this.vx[i] = this.actDirX[i] * this.actSpeed[i] * this.actSign[i];
          this.vy[i] = this.actDirY[i] * this.actSpeed[i] * this.actSign[i];
          this.x[i] += this.vx[i] * sdt;
          this.y[i] += this.vy[i] * sdt;
          if (isStat && this.hasBounds) {
            let extX: f64 = this.shape[i] == SHAPE_CIRCLE ? this.r[i] : this.hw[i];
            let extY: f64 = this.shape[i] == SHAPE_CIRCLE ? this.r[i] : this.hh[i];
            if (this.shape[i] != SHAPE_CIRCLE && Math.abs(this.angle[i]) > 0.0001) {
              const ca = Math.abs(Math.cos(this.angle[i]));
              const sa = Math.abs(Math.sin(this.angle[i]));
              extX = this.hw[i] * ca + this.hh[i] * sa;
              extY = this.hw[i] * sa + this.hh[i] * ca;
            }
            let bounced = false;
            if (this.x[i] - extX < this.minX) {
              this.x[i] = this.minX + extX;
              bounced = true;
            } else if (this.x[i] + extX > this.maxX) {
              this.x[i] = this.maxX - extX;
              bounced = true;
            }
            if (this.y[i] - extY < this.minY) {
              this.y[i] = this.minY + extY;
              bounced = true;
            } else if (this.y[i] + extY > this.maxY) {
              this.y[i] = this.maxY - extY;
              bounced = true;
            }
            if (bounced) {
              this.actSign[i] = -this.actSign[i];
            }
          }
        } else if (moveMode == 2) {
          this.actPhase[i] += this.actSpeed[i] * this.actSign[i] * sdt;
          if (this.actPhase[i] >= this.actDist[i]) {
            this.actPhase[i] = this.actDist[i];
            this.actSign[i] = -1.0;
          } else if (this.actPhase[i] <= 0.0) {
            this.actPhase[i] = 0.0;
            this.actSign[i] = 1.0;
          }
          this.vx[i] = this.actDirX[i] * this.actSpeed[i] * this.actSign[i];
          this.vy[i] = this.actDirY[i] * this.actSpeed[i] * this.actSign[i];
          this.x[i] = this.actOriginX[i] + this.actDirX[i] * this.actPhase[i];
          this.y[i] = this.actOriginY[i] + this.actDirY[i] * this.actPhase[i];
        } else if (!isStat) {
          const ax = this.gx + this.fx[i] * this.invMass[i];
          const ay = this.gy + this.fy[i] * this.invMass[i];
          this.vx[i] += ax * sdt;
          this.vy[i] += ay * sdt;
          let damp = 1.0 - this.drag[i] * sdt * 60.0;
          if (damp < 0.5) damp = 0.5;
          if (damp > 1.0) damp = 1.0;
          this.vx[i] *= damp;
          this.vy[i] *= damp;
          this.x[i] += this.vx[i] * sdt;
          this.y[i] += this.vy[i] * sdt;
        }

        if (spinOn) {
          this.omega[i] = this.actSpinOmega[i];
          this.angle[i] += this.omega[i] * sdt;
        } else if (!isStat) {
          this.omega[i] += this.torque[i] * this.invInertia[i] * sdt;
          let aDamp = 1.0 - this.angDrag[i] * sdt * 60.0;
          if (aDamp < 0.5) aDamp = 0.5;
          if (aDamp > 1.0) aDamp = 1.0;
          this.omega[i] *= aDamp;
          if (this.omega[i] > 25.0) this.omega[i] = 25.0;
          if (this.omega[i] < -25.0) this.omega[i] = -25.0;
          this.angle[i] += this.omega[i] * sdt;
        }
      }

      // 3-4) 2-pass constraint solver per substep (prevents sandwich/pinning tunneling)
      for (let iter = 0; iter < 2; iter++) {
        // 3) Pairwise rigid-body contacts (Geometry & Hybrid modes)
        if (this.collisionMode != PHYS_MODE_PIXELS) {
          for (let i = 0; i < PHYS_MAX_BODIES; i++) {
            if (this.active[i] == 0 || this.enabled[i] == 0) continue;
            for (let j = i + 1; j < PHYS_MAX_BODIES; j++) {
              if (this.active[j] == 0 || this.enabled[j] == 0) continue;
              if (this.isStatic[i] != 0 && this.isStatic[j] != 0) continue;
              this.resolvePair(i, j);
            }
          }
        }

        // 3b) Pixel-buffer terrain collisions (Pixels & Hybrid modes)
        if (
          iter == 0 &&
          gfx != null &&
          (this.collisionMode == PHYS_MODE_PIXELS || this.collisionMode == PHYS_MODE_HYBRID)
        ) {
          for (let i = 0; i < PHYS_MAX_BODIES; i++) {
            if (this.active[i] == 0 || this.enabled[i] == 0 || this.isStatic[i] != 0) continue;
            this.resolveBodyVsPixels(i, gfx);
          }
        }

        // 4) World boundaries (corner-aware angular plane impulse for boxes + rolling contact for circles)
        if (this.hasBounds) {
        for (let i = 0; i < PHYS_MAX_BODIES; i++) {
          if (this.active[i] == 0 || this.enabled[i] == 0 || this.isStatic[i] != 0) continue;
          let hit = false;

          if (this.shape[i] == SHAPE_CIRCLE) {
            const rad = this.r[i];
            if (this.y[i] + rad > this.maxY) {
              const pen = this.y[i] + rad - this.maxY;
              this.resolveBodyVsStaticPlane(i, 0.0, 1.0, pen, this.x[i], this.maxY, this.boundsBounce);
              this.grounded[i] = 1;
              hit = true;
            } else if (this.y[i] - rad < this.minY) {
              const pen = this.minY - (this.y[i] - rad);
              this.resolveBodyVsStaticPlane(i, 0.0, -1.0, pen, this.x[i], this.minY, this.boundsBounce);
              hit = true;
            }
            if (this.x[i] - rad < this.minX) {
              const pen = this.minX - (this.x[i] - rad);
              this.resolveBodyVsStaticPlane(i, -1.0, 0.0, pen, this.minX, this.y[i], this.boundsBounce);
              hit = true;
            } else if (this.x[i] + rad > this.maxX) {
              const pen = this.x[i] + rad - this.maxX;
              this.resolveBodyVsStaticPlane(i, 1.0, 0.0, pen, this.maxX, this.y[i], this.boundsBounce);
              hit = true;
            }
          } else {
            this.fillBoxCorners(i, this.cAx, this.cAy);

            // Bottom wall (maxY)
            let maxBotPen: f64 = 0.0;
            for (let k = 0; k < 4; k++) {
              const p = this.cAy[k] - this.maxY;
              if (p > maxBotPen) maxBotPen = p;
            }
            if (maxBotPen > 0.0) {
              let sumX: f64 = 0.0;
              let cnt: i32 = 0;
              for (let k = 0; k < 4; k++) {
                if (this.cAy[k] - this.maxY >= maxBotPen - 0.3) {
                  sumX += this.cAx[k];
                  cnt++;
                }
              }
              const cpX = cnt > 0 ? sumX / <f64>cnt : this.x[i];
              this.resolveBodyVsStaticPlane(i, 0.0, 1.0, maxBotPen, cpX, this.maxY, this.boundsBounce);
              this.grounded[i] = 1;
              hit = true;
              this.fillBoxCorners(i, this.cAx, this.cAy);
            }

            // Top wall (minY)
            let maxTopPen: f64 = 0.0;
            for (let k = 0; k < 4; k++) {
              const p = this.minY - this.cAy[k];
              if (p > maxTopPen) maxTopPen = p;
            }
            if (maxTopPen > 0.0) {
              let sumX: f64 = 0.0;
              let cnt: i32 = 0;
              for (let k = 0; k < 4; k++) {
                if (this.minY - this.cAy[k] >= maxTopPen - 0.3) {
                  sumX += this.cAx[k];
                  cnt++;
                }
              }
              const cpX = cnt > 0 ? sumX / <f64>cnt : this.x[i];
              this.resolveBodyVsStaticPlane(i, 0.0, -1.0, maxTopPen, cpX, this.minY, this.boundsBounce);
              hit = true;
              this.fillBoxCorners(i, this.cAx, this.cAy);
            }

            // Left wall (minX)
            let maxLeftPen: f64 = 0.0;
            for (let k = 0; k < 4; k++) {
              const p = this.minX - this.cAx[k];
              if (p > maxLeftPen) maxLeftPen = p;
            }
            if (maxLeftPen > 0.0) {
              let sumY: f64 = 0.0;
              let cnt: i32 = 0;
              for (let k = 0; k < 4; k++) {
                if (this.minX - this.cAx[k] >= maxLeftPen - 0.3) {
                  sumY += this.cAy[k];
                  cnt++;
                }
              }
              const cpY = cnt > 0 ? sumY / <f64>cnt : this.y[i];
              this.resolveBodyVsStaticPlane(i, -1.0, 0.0, maxLeftPen, this.minX, cpY, this.boundsBounce);
              hit = true;
              this.fillBoxCorners(i, this.cAx, this.cAy);
            }

            // Right wall (maxX)
            let maxRightPen: f64 = 0.0;
            for (let k = 0; k < 4; k++) {
              const p = this.cAx[k] - this.maxX;
              if (p > maxRightPen) maxRightPen = p;
            }
            if (maxRightPen > 0.0) {
              let sumY: f64 = 0.0;
              let cnt: i32 = 0;
              for (let k = 0; k < 4; k++) {
                if (this.cAx[k] - this.maxX >= maxRightPen - 0.3) {
                  sumY += this.cAy[k];
                  cnt++;
                }
              }
              const cpY = cnt > 0 ? sumY / <f64>cnt : this.y[i];
              this.resolveBodyVsStaticPlane(i, 1.0, 0.0, maxRightPen, this.maxX, cpY, this.boundsBounce);
              hit = true;
            }
          }

          if (hit && this.lastHitId[i] < 0) {
            this.lastHitId[i] = PHYS_HIT_BOUNDS;
          }
        }
      }
      }
    }

    for (let i = 0; i < PHYS_MAX_BODIES; i++) {
      this.fx[i] = 0.0;
      this.fy[i] = 0.0;
      this.torque[i] = 0.0;
    }
  }

  drawAll(gfx: GfxBuffer, outlineCol: i32 = 7): void {
    gfx.active = true;
    // Draw springs first
    for (let s = 0; s < PHYS_MAX_SPRINGS; s++) {
      if (this.sActive[s] == 0) continue;
      const a = this.sA[s];
      if (this.active[a] == 0 || this.enabled[a] == 0) continue;
      const b = this.sB[s];
      let bx: f64 = this.sAx[s];
      let by: f64 = this.sAy[s];
      if (b >= 0) {
        if (this.active[b] == 0 || this.enabled[b] == 0) continue;
        bx = this.x[b];
        by = this.y[b];
      } else {
        gfx.fillRect(<i32>Math.round(bx) - 1, <i32>Math.round(by) - 1, 3, 3, 7);
      }
      gfx.line(
        <i32>Math.round(this.x[a]),
        <i32>Math.round(this.y[a]),
        <i32>Math.round(bx),
        <i32>Math.round(by),
        6
      );
    }

    // Draw bodies
    for (let i = 0; i < PHYS_MAX_BODIES; i++) {
      if (this.active[i] == 0 || this.enabled[i] == 0) continue;
      const col = this.color[i];
      if (this.shape[i] == SHAPE_CIRCLE) {
        const cx = <i32>Math.round(this.x[i]);
        const cy = <i32>Math.round(this.y[i]);
        const rr = <i32>Math.round(this.r[i]);
        gfx.fillCircle(cx, cy, rr, col);
        if (outlineCol >= 0) {
          gfx.circle(cx, cy, rr, outlineCol & 15);
        }
        if (Math.abs(this.angle[i]) > 0.0001 || Math.abs(this.omega[i]) > 0.05) {
          const sx = cx + <i32>Math.round(Math.cos(this.angle[i]) * this.r[i]);
          const sy = cy + <i32>Math.round(Math.sin(this.angle[i]) * this.r[i]);
          gfx.line(cx, cy, sx, sy, outlineCol >= 0 ? outlineCol & 15 : 7);
        }
      } else {
        const ang = this.angle[i];
        if (Math.abs(ang) <= 0.0001) {
          const x0 = <i32>Math.round(this.x[i] - this.hw[i]);
          const y0 = <i32>Math.round(this.y[i] - this.hh[i]);
          const bw = <i32>Math.round(this.hw[i] * 2.0);
          const bh = <i32>Math.round(this.hh[i] * 2.0);
          gfx.fillRect(x0, y0, bw, bh, col);
          if (outlineCol >= 0) {
            gfx.rect(x0, y0, bw, bh, outlineCol & 15);
          }
        } else {
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const hwx = this.hw[i] * ca;
          const hwy = this.hw[i] * sa;
          const hhx = -this.hh[i] * sa;
          const hhy = this.hh[i] * ca;
          const cx = this.x[i];
          const cy = this.y[i];
          const x0 = <i32>Math.round(cx - hwx - hhx);
          const y0 = <i32>Math.round(cy - hwy - hhy);
          const x1 = <i32>Math.round(cx + hwx - hhx);
          const y1 = <i32>Math.round(cy + hwy - hhy);
          const x2 = <i32>Math.round(cx + hwx + hhx);
          const y2 = <i32>Math.round(cy + hwy + hhy);
          const x3 = <i32>Math.round(cx - hwx + hhx);
          const y3 = <i32>Math.round(cy - hwy + hhy);
          gfx.fillTri(x0, y0, x1, y1, x2, y2, col);
          gfx.fillTri(x0, y0, x2, y2, x3, y3, col);
          if (outlineCol >= 0) {
            const oc = outlineCol & 15;
            gfx.line(x0, y0, x1, y1, oc);
            gfx.line(x1, y1, x2, y2, oc);
            gfx.line(x2, y2, x3, y3, oc);
            gfx.line(x3, y3, x0, y0, oc);
          }
        }
      }
    }
  }

  raycast(x0: f64, y0: f64, x1: f64, y1: f64): i32 {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const segLen = Math.sqrt(dx * dx + dy * dy);
    this.lastRayId = -1;
    this.lastRayX = x1;
    this.lastRayY = y1;
    this.lastRayDist = segLen;
    if (segLen < 0.0001) return -1;

    let bestT: f64 = 1.000001;
    let bestId: i32 = -1;

    for (let i = 0; i < PHYS_MAX_BODIES; i++) {
      if (this.active[i] == 0 || this.enabled[i] == 0) continue;
      if (this.shape[i] == SHAPE_CIRCLE) {
        const fx = x0 - this.x[i];
        const fy = y0 - this.y[i];
        const a = dx * dx + dy * dy;
        const b = 2.0 * (fx * dx + fy * dy);
        const c = fx * fx + fy * fy - this.r[i] * this.r[i];
        const disc = b * b - 4.0 * a * c;
        if (disc < 0.0) continue;
        const sq = Math.sqrt(disc);
        let t = (-b - sq) / (2.0 * a);
        if (t < 0.0) t = (-b + sq) / (2.0 * a);
        if (t >= 0.0 && t <= 1.0 && t < bestT) {
          bestT = t;
          bestId = i;
        }
      } else {
        const ang = this.angle[i];
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const wx0 = x0 - this.x[i];
        const wy0 = y0 - this.y[i];
        const lx0 = wx0 * ca + wy0 * sa;
        const ly0 = -wx0 * sa + wy0 * ca;
        const ldx = dx * ca + dy * sa;
        const ldy = -dx * sa + dy * ca;

        const minBx = -this.hw[i];
        const maxBx = this.hw[i];
        const minBy = -this.hh[i];
        const maxBy = this.hh[i];
        let tmin: f64 = 0.0;
        let tmax: f64 = 1.0;

        if (Math.abs(ldx) < 1e-9) {
          if (lx0 < minBx || lx0 > maxBx) continue;
        } else {
          const invDx = 1.0 / ldx;
          let t1 = (minBx - lx0) * invDx;
          let t2 = (maxBx - lx0) * invDx;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) continue;
        }

        if (Math.abs(ldy) < 1e-9) {
          if (ly0 < minBy || ly0 > maxBy) continue;
        } else {
          const invDy = 1.0 / ldy;
          let t1 = (minBy - ly0) * invDy;
          let t2 = (maxBy - ly0) * invDy;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) continue;
        }

        if (tmin >= 0.0 && tmin <= 1.0 && tmin < bestT) {
          bestT = tmin;
          bestId = i;
        }
      }
    }

    if (bestId >= 0) {
      this.lastRayId = bestId;
      this.lastRayX = x0 + dx * bestT;
      this.lastRayY = y0 + dy * bestT;
      this.lastRayDist = segLen * bestT;
    }
    return bestId;
  }

  getX(id: i32): f64 {
    return this.validId(id) && this.active[id] != 0 ? this.x[id] : 0.0;
  }

  getY(id: i32): f64 {
    return this.validId(id) && this.active[id] != 0 ? this.y[id] : 0.0;
  }

  isBodyEnabled(id: i32): i32 {
    return this.validId(id) && this.active[id] != 0 && this.enabled[id] != 0 ? 1 : 0;
  }

  getVx(id: i32): f64 {
    return this.validId(id) && this.active[id] != 0 ? this.vx[id] : 0.0;
  }

  getVy(id: i32): f64 {
    return this.validId(id) && this.active[id] != 0 ? this.vy[id] : 0.0;
  }

  isGrounded(id: i32): bool {
    return this.validId(id) && this.active[id] != 0 && this.enabled[id] != 0 && this.grounded[id] != 0;
  }

  getTag(id: i32): i32 {
    return this.validId(id) && this.active[id] != 0 ? this.tag[id] : 0;
  }

  getLastHit(id: i32): i32 {
    return this.validId(id) && this.active[id] != 0 && this.enabled[id] != 0 ? this.lastHitId[id] : -1;
  }

  didHitPair(a: i32, b: i32): bool {
    if (!this.validId(a) || !this.validId(b)) return false;
    return this.hitMatrix[a * PHYS_MAX_BODIES + b] != 0;
  }

  getActiveCount(): i32 {
    let n: i32 = 0;
    for (let i = 0; i < PHYS_MAX_BODIES; i++) {
      if (this.active[i] != 0 && this.enabled[i] != 0) n++;
    }
    return n;
  }
}
