// Pure BASIC <-> interactive 2D physical objects synchronization (zero DOM dependencies).
import { DEFAULT_CONSOLE_STARTER } from './terminal_editor.js';

export const DEFAULT_PHYSICS_SCENE_HEADER = [
  '10 REM === INTERAKTIV 2D FYSIK-SCEN ===',
  '20 PHYSINIT 0, 420',
  '30 PHYSBOUNDS 0, 14, 320, 196, 0.72',
];

export const DEFAULT_PHYSICS_SCENE_LOOP = [
  '500 GCLS 1',
  '510 FRECT 0, 0, 320, 13, 0',
  '520 GTEXT 6, 3, "2D FYSIK-SCEN  RITA NYA OBJEKT!", 7, 1',
  '530 LINE 0, 13, 319, 13, 12',
  '540 PHYSSTEP 0.033, 4',
  '550 PHYSDRAW 7',
  '560 PSTEP 1',
  '570 PDRAW',
  '580 VSYNC 25',
  '590 GOTO 500',
];

export const DEFAULT_PHYSICS_SCENE_STARTER = [
  ...DEFAULT_PHYSICS_SCENE_HEADER,
  '100 PHYSBOX 0, 160, 188, 220, 10, 0, 4, 0.4, 0.4',
  '110 PHYSBALL 1, 130, 50, 10, 1, 10, 0.8, 0.2',
  ...DEFAULT_PHYSICS_SCENE_LOOP,
].join('\n');

const ACTIVE_OBJ_RE = /^(\s*)(\d+)(\s+)(PHYSBALL|PHYSBOX)\s+(.+)$/i;
const DISABLED_OBJ_RE = /^(\s*)(\d+)(\s+)REM\s+\[OFF\]\s+(PHYSBALL|PHYSBOX)\s+(.+)$/i;

function splitTrailingRemark(rawArgs) {
  const s = String(rawArgs || '');
  const colonIdx = s.indexOf(':');
  const tickIdx = s.indexOf("'");
  let cut = s.length;
  if (colonIdx >= 0 && colonIdx < cut) cut = colonIdx;
  if (tickIdx >= 0 && tickIdx < cut) cut = tickIdx;
  return s.slice(0, cut).trim();
}

function parseNumericArgList(rawArgs) {
  const cleaned = splitTrailingRemark(rawArgs);
  return cleaned
    .split(',')
    .map((part) => Number(part.trim()))
    .map((n) => (Number.isFinite(n) ? n : NaN));
}

export function normalizeAngleDeg(deg) {
  const n = Number(deg);
  if (!Number.isFinite(n)) return 0;
  let a = Math.round(n) % 360;
  if (a < 0) a += 360;
  return a === 0 ? 0 : a;
}

export function parsePhysicsObjectsFromCode(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const objects = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let enabled = true;
    let match = line.match(ACTIVE_OBJ_RE);
    if (!match) {
      match = line.match(DISABLED_OBJ_RE);
      enabled = false;
    }
    if (!match) continue;

    const lineNum = Number(match[2]);
    const cmd = match[4].toUpperCase();
    const args = parseNumericArgList(match[5]);
    if (args.length < 4 || Number.isNaN(args[0]) || Number.isNaN(args[1]) || Number.isNaN(args[2])) {
      continue;
    }

    const id = Math.trunc(args[0]);
    const x = args[1];
    const y = args[2];

    if (cmd === 'PHYSBALL') {
      const r = !Number.isNaN(args[3]) ? args[3] : 8;
      const mass = args.length >= 5 && !Number.isNaN(args[4]) ? args[4] : 1;
      const color = args.length >= 6 && !Number.isNaN(args[5]) ? Math.trunc(args[5]) & 15 : 10;
      const bounce = args.length >= 7 && !Number.isNaN(args[6]) ? args[6] : 0.7;
      const fric = args.length >= 8 && !Number.isNaN(args[7]) ? args[7] : 0.2;
      const angle = args.length >= 9 && !Number.isNaN(args[8]) ? normalizeAngleDeg(args[8]) : 0;
      objects.push({
        lineIndex: i,
        lineNum,
        enabled,
        kind: 'ball',
        id,
        x,
        y,
        r,
        w: r * 2,
        h: r * 2,
        mass,
        color,
        bounce,
        fric,
        angle,
        isStatic: mass <= 0,
      });
    } else {
      const w = !Number.isNaN(args[3]) ? args[3] : 20;
      const h = args.length >= 5 && !Number.isNaN(args[4]) ? args[4] : 20;
      const mass = args.length >= 6 && !Number.isNaN(args[5]) ? args[5] : 0;
      const color = args.length >= 7 && !Number.isNaN(args[6]) ? Math.trunc(args[6]) & 15 : 6;
      const bounce = args.length >= 8 && !Number.isNaN(args[7]) ? args[7] : 0.5;
      const fric = args.length >= 9 && !Number.isNaN(args[8]) ? args[8] : 0.3;
      const angle = args.length >= 10 && !Number.isNaN(args[9]) ? normalizeAngleDeg(args[9]) : 0;
      objects.push({
        lineIndex: i,
        lineNum,
        enabled,
        kind: 'box',
        id,
        x,
        y,
        r: Math.max(w, h) * 0.5,
        w,
        h,
        mass,
        color,
        bounce,
        fric,
        angle,
        isStatic: mass <= 0,
      });
    }
  }

  return objects;
}

export function allocateNextPhysicsId(objects) {
  const used = new Set();
  for (const obj of objects || []) {
    if (Number.isInteger(obj.id) && obj.id >= 0 && obj.id < 64) {
      used.add(obj.id);
    }
  }
  for (let id = 0; id < 64; id++) {
    if (!used.has(id)) return id;
  }
  return 63;
}

export function formatPhysicsObjectLine(lineNum, obj) {
  const id = Math.max(0, Math.min(63, Math.trunc(Number(obj.id) || 0)));
  const x = Math.round(Number(obj.x) || 0);
  const y = Math.round(Number(obj.y) || 0);
  const color = Math.trunc(Number(obj.color ?? (obj.kind === 'ball' ? 10 : 6))) & 15;
  const mass = Number(obj.mass ?? (obj.kind === 'ball' ? 1 : 0));
  const ang = normalizeAngleDeg(obj.angle || 0);

  if (obj.kind === 'ball') {
    const r = Math.max(2, Math.round(Number(obj.r) || 8));
    const bounce = obj.bounce ?? 0.75;
    const fric = obj.fric ?? 0.2;
    const base = `${lineNum} PHYSBALL ${id}, ${x}, ${y}, ${r}, ${mass}, ${color}, ${bounce}, ${fric}`;
    return ang !== 0 ? `${base}, ${ang}` : base;
  }

  const w = Math.max(4, Math.round(Number(obj.w) || 24));
  const h = Math.max(4, Math.round(Number(obj.h) || 12));
  const bounce = obj.bounce ?? (mass <= 0 ? 0.5 : 0.45);
  const fric = obj.fric ?? 0.3;
  const base = `${lineNum} PHYSBOX ${id}, ${x}, ${y}, ${w}, ${h}, ${mass}, ${color}, ${bounce}, ${fric}`;
  return ang !== 0 ? `${base}, ${ang}` : base;
}

export function hasPhysicsLoop(text) {
  return /\b(?:PHYSINIT|PHYSSTEP|PHYSDRAW)\b/i.test(String(text || ''));
}

function getLineNumAt(line) {
  const m = String(line || '').match(/^\s*(\d+)\b/);
  return m ? Number(m[1]) : null;
}

function isScaffoldReplaceable(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed || trimmed === '10') return true;
  const norm = trimmed.replace(/\r\n?/g, '\n');
  return norm === DEFAULT_CONSOLE_STARTER.trim();
}

export function insertPhysicsObjectIntoCode(text, rawObj) {
  let workingText = String(text || '');
  if (!hasPhysicsLoop(workingText) && isScaffoldReplaceable(workingText)) {
    workingText = [...DEFAULT_PHYSICS_SCENE_HEADER, ...DEFAULT_PHYSICS_SCENE_LOOP].join('\n');
  }

  const lines = workingText.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  const existingObjects = parsePhysicsObjectsFromCode(workingText);
  const id = Number.isInteger(rawObj && rawObj.id)
    ? rawObj.id
    : allocateNextPhysicsId(existingObjects);
  const obj = { ...rawObj, id };

  let loopStartIdx = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (/\b(?:PHYSSTEP|PHYSDRAW|VSYNC|GOTO)\b/i.test(lines[i])) {
      loopStartIdx = i;
      break;
    }
  }

  let insertAfterIdx = -1;
  for (let i = 0; i < loopStartIdx; i++) {
    if (/\b(?:PHYSBALL|PHYSBOX|PHYSBOUNDS|PHYSINIT)\b/i.test(lines[i])) {
      insertAfterIdx = i;
    }
  }

  if (insertAfterIdx < 0) {
    insertAfterIdx = loopStartIdx > 0 ? loopStartIdx - 1 : lines.length - 1;
  }

  const prevNum = insertAfterIdx >= 0 ? getLineNumAt(lines[insertAfterIdx]) : null;
  const nextNum =
    insertAfterIdx + 1 < lines.length ? getLineNumAt(lines[insertAfterIdx + 1]) : null;

  let newLineNum = 100;
  if (prevNum !== null && nextNum !== null) {
    const gap = nextNum - prevNum;
    if (gap <= 1) {
      const bareStmt = formatPhysicsObjectLine(prevNum, obj).replace(/^\d+\s+/, '');
      lines[insertAfterIdx] = `${lines[insertAfterIdx]} : ${bareStmt}`;
      return {
        text: lines.join('\n'),
        lineIndex: insertAfterIdx,
        lineNum: prevNum,
        id,
      };
    }
    const desired = prevNum + 10;
    newLineNum = desired < nextNum ? desired : prevNum + Math.max(1, Math.floor(gap / 2));
  } else if (prevNum !== null) {
    newLineNum = prevNum + 10;
  } else if (nextNum !== null) {
    newLineNum = nextNum > 10 ? nextNum - 10 : Math.max(1, nextNum - 1);
  }

  const newLine = formatPhysicsObjectLine(newLineNum, obj);
  const targetIdx = insertAfterIdx + 1;
  lines.splice(targetIdx, 0, newLine);

  return {
    text: lines.join('\n'),
    lineIndex: targetIdx,
    lineNum: newLineNum,
    id,
  };
}

export function togglePhysicsObjectInCode(text, lineIndex) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) {
    return { text: String(text || ''), enabled: false };
  }
  const line = lines[lineIndex];
  const activeMatch = line.match(ACTIVE_OBJ_RE);
  if (activeMatch) {
    lines[lineIndex] = `${activeMatch[1]}${activeMatch[2]}${activeMatch[3]}REM [OFF] ${activeMatch[4]} ${activeMatch[5]}`;
    return { text: lines.join('\n'), enabled: false };
  }
  const disabledMatch = line.match(DISABLED_OBJ_RE);
  if (disabledMatch) {
    lines[lineIndex] = `${disabledMatch[1]}${disabledMatch[2]}${disabledMatch[3]}${disabledMatch[4]} ${disabledMatch[5]}`;
    return { text: lines.join('\n'), enabled: true };
  }
  return { text: lines.join('\n'), enabled: true };
}

export function setAllPhysicsObjectsEnabled(text, enabled) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let changed = 0;
  for (let i = 0; i < lines.length; i++) {
    if (enabled) {
      const m = lines[i].match(DISABLED_OBJ_RE);
      if (m) {
        lines[i] = `${m[1]}${m[2]}${m[3]}${m[4]} ${m[5]}`;
        changed++;
      }
    } else {
      const m = lines[i].match(ACTIVE_OBJ_RE);
      if (m) {
        lines[i] = `${m[1]}${m[2]}${m[3]}REM [OFF] ${m[4]} ${m[5]}`;
        changed++;
      }
    }
  }
  return { text: lines.join('\n'), changed };
}

export function removePhysicsObjectFromCode(text, lineIndex) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) {
    return { text: String(text || '') };
  }
  lines.splice(lineIndex, 1);
  if (lines.length === 0 || (lines.length === 1 && lines[0].trim() === '')) {
    return { text: '10 ' };
  }
  return { text: lines.join('\n') };
}

export const PHYSICS_PARAM_SCHEMA = {
  ball: [
    { key: 'id', label: 'Objekt-ID', desc: 'Unikt nummer (0–63) som identifierar objektet i fysikmotorn och koden.', min: 0, max: 63, step: 1 },
    { key: 'x', label: 'Position X', desc: 'Vågrät mittpunkt på 320×200-skärmen (0 = vänster, 319 = höger).', min: -100, max: 420, step: 1 },
    { key: 'y', label: 'Position Y', desc: 'Lodrät mittpunkt på skärmen (0 = topp, 199 = botten).', min: -100, max: 300, step: 1 },
    { key: 'r', label: 'Radie', desc: 'Bollens radie i pixlar (t.ex. 4–60).', min: 2, max: 120, step: 1 },
    { key: 'mass', label: 'Massa', desc: 'Vikt i fysikmotorn. 0 = fast/orörlig boll, >0 = påverkas av tyngdkraft och krockar.', min: 0, max: 100, step: 0.1 },
    { key: 'color', label: 'Färg (0–15)', desc: 'Färgindex ur konsolens 16-färgspalett.', min: 0, max: 15, step: 1 },
    { key: 'bounce', label: 'Studs (elasticitet)', desc: 'Hur mycket fart som bevaras vid krock (0.0 = ingen studs, 1.0 = full studs).', min: 0, max: 1, step: 0.05 },
    { key: 'fric', label: 'Friktion', desc: 'Ytfriktion mot golv och andra objekt (0.0 = halt som is, 1.0 = starkt grepp).', min: 0, max: 1, step: 0.05 },
    { key: 'angle', label: 'Vinkel (grader)', desc: 'Startvinkel i grader (0–359°). Visar rotationsriktning på bollen.', min: -360, max: 360, step: 5 },
  ],
  box: [
    { key: 'id', label: 'Objekt-ID', desc: 'Unikt nummer (0–63) som identifierar objektet i fysikmotorn och koden.', min: 0, max: 63, step: 1 },
    { key: 'x', label: 'Position X', desc: 'Vågrät mittpunkt på 320×200-skärmen (0 = vänster, 319 = höger).', min: -100, max: 420, step: 1 },
    { key: 'y', label: 'Position Y', desc: 'Lodrät mittpunkt på skärmen (0 = topp, 199 = botten).', min: -100, max: 300, step: 1 },
    { key: 'w', label: 'Bredd', desc: 'Lådans bredd i pixlar.', min: 4, max: 320, step: 1 },
    { key: 'h', label: 'Höjd', desc: 'Lådans höjd i pixlar.', min: 4, max: 200, step: 1 },
    { key: 'mass', label: 'Massa', desc: '0 = fast vägg/ramp, >0 = rörlig låda.', min: 0, max: 100, step: 0.1 },
    { key: 'color', label: 'Färg (0–15)', desc: 'Färgindex ur konsolens 16-färgspalett.', min: 0, max: 15, step: 1 },
    { key: 'bounce', label: 'Studs (elasticitet)', desc: 'Hur mycket fart som bevaras vid krock (0.0 = ingen studs, 1.0 = full studs).', min: 0, max: 1, step: 0.05 },
    { key: 'fric', label: 'Friktion', desc: 'Ytfriktion mot golv och andra objekt (0.0 = halt som is, 1.0 = starkt grepp).', min: 0, max: 1, step: 0.05 },
    { key: 'angle', label: 'Vinkel (grader)', desc: 'Lutning/rotation i grader (0–359°), t.ex. 15–30° för en ramp.', min: -360, max: 360, step: 5 },
  ],
};

export function getPhysicsObjectClickTarget(lineText, colIdx) {
  const s = String(lineText || '');
  const c = Number(colIdx);
  if (!Number.isFinite(c)) return false;
  const m = s.match(/^\s*\d+\s+(?:REM\s+\[OFF\]\s+)?(PHYSBALL|PHYSBOX)(?:\s+(\d+))?/i);
  if (!m) return false;
  const cmdIdx = s.toUpperCase().indexOf(m[1].toUpperCase());
  if (cmdIdx < 0) return false;
  const endIdx = cmdIdx + m[1].length + (m[2] !== undefined ? 1 + m[2].length : 0);
  return c >= cmdIdx && c <= endIdx;
}

export function updatePhysicsObjectInCode(text, lineIndex, patch = {}) {
  const objects = parsePhysicsObjectsFromCode(text);
  const existing = objects.find((o) => o.lineIndex === lineIndex);
  if (!existing) {
    return { text: String(text || ''), obj: null };
  }
  const nextKind =
    patch.kind === 'ball' || patch.kind === 'box' ? patch.kind : existing.kind;
  const nextEnabled =
    patch.enabled !== undefined ? Boolean(patch.enabled) : existing.enabled;
  const updated = {
    ...existing,
    ...patch,
    kind: nextKind,
    enabled: nextEnabled,
    angle: normalizeAngleDeg(patch.angle !== undefined ? patch.angle : existing.angle || 0),
  };
  if (nextKind === 'ball' && patch.r === undefined && existing.kind === 'box') {
    updated.r = Math.max(4, Math.round(Math.min(existing.w, existing.h) * 0.5));
  }
  if (nextKind === 'box' && patch.w === undefined && existing.kind === 'ball') {
    updated.w = Math.max(8, Math.round(existing.r * 2));
    updated.h = Math.max(8, Math.round(existing.r * 2));
  }
  updated.isStatic = Number(updated.mass) <= 0;

  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const formatted = formatPhysicsObjectLine(existing.lineNum, updated);
  if (!updated.enabled) {
    lines[lineIndex] = formatted.replace(/^(\s*\d+\s+)/, '$1REM [OFF] ');
  } else {
    lines[lineIndex] = formatted;
  }
  return { text: lines.join('\n'), obj: updated };
}

export function hitTestPhysicsObjects(objects, px, py) {
  if (!Array.isArray(objects)) return null;
  for (let i = objects.length - 1; i >= 0; i--) {
    const obj = objects[i];
    if (!obj || !obj.enabled) continue;
    if (obj.kind === 'ball') {
      const dist = Math.hypot(px - obj.x, py - obj.y);
      if (dist <= Math.max(4, obj.r) + 3) {
        return obj;
      }
    } else {
      const ang = ((obj.angle || 0) * Math.PI) / 180;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dx = px - obj.x;
      const dy = py - obj.y;
      const lx = dx * ca + dy * sa;
      const ly = -dx * sa + dy * ca;
      if (Math.abs(lx) <= obj.w * 0.5 + 3 && Math.abs(ly) <= obj.h * 0.5 + 3) {
        return obj;
      }
    }
  }
  return null;
}
