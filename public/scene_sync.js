// Pure BASIC <-> interactive 2D physical objects synchronization (zero DOM dependencies).
import { DEFAULT_CONSOLE_STARTER } from './terminal_editor.js';

export const DEFAULT_PHYSICS_SCENE_HEADER = [
  'REM === INTERAKTIV 2D FYSIK-SCEN ===',
  'PHYSINIT 0, 420',
  'PHYSBOUNDS 0, 14, 320, 196, 0.72',
];

export const DEFAULT_PHYSICS_SCENE_LOOP = [
  '',
  'GRAFIK:',
  'GCLS 1',
  'FRECT 0, 0, 320, 13, 0',
  'GTEXT 6, 3, "2D FYSIK-SCEN  RITA NYA OBJEKT!", 7, 1',
  'LINE 0, 13, 319, 13, 12',
  'PHYSSTEP 0.033, 4',
  'PHYSDRAW 7',
  'PSTEP 1',
  'PDRAW',
  'VSYNC 25',
  'GOTO GRAFIK',
];

export const DEFAULT_PHYSICS_SCENE_STARTER = [
  ...DEFAULT_PHYSICS_SCENE_HEADER,
  'PHYSBOX 0, 160, 188, 220, 10, 0, 4, 0.4, 0.4',
  'PHYSBALL 1, 130, 50, 10, 1, 10, 0.8, 0.2',
  ...DEFAULT_PHYSICS_SCENE_LOOP,
].join('\n');

const ACTIVE_OBJ_RE = /^(\s*)(?:(\d+)(\s+))?(PHYSBALL|PHYSBOX)\s+(.+)$/i;
const DISABLED_OBJ_RE = /^(\s*)(?:(\d+)(\s+))?REM\s+\[OFF\]\s+(PHYSBALL|PHYSBOX)\s+(.+)$/i;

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

    const lineNum = match[2] ? Number(match[2]) : null;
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
  const hasLineNum = lineNum !== null && lineNum !== undefined && lineNum !== '' && Number.isFinite(Number(lineNum));
  const prefix = hasLineNum ? `${Math.trunc(Number(lineNum))} ` : '';

  if (obj.kind === 'ball') {
    const r = Math.max(2, Math.round(Number(obj.r) || 8));
    const bounce = obj.bounce ?? 0.75;
    const fric = obj.fric ?? 0.2;
    const base = `${prefix}PHYSBALL ${id}, ${x}, ${y}, ${r}, ${mass}, ${color}, ${bounce}, ${fric}`;
    return ang !== 0 ? `${base}, ${ang}` : base;
  }

  const w = Math.max(4, Math.round(Number(obj.w) || 24));
  const h = Math.max(4, Math.round(Number(obj.h) || 12));
  const bounce = obj.bounce ?? (mass <= 0 ? 0.5 : 0.45);
  const fric = obj.fric ?? 0.3;
  const base = `${prefix}PHYSBOX ${id}, ${x}, ${y}, ${w}, ${h}, ${mass}, ${color}, ${bounce}, ${fric}`;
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

  const usesNumbers = lines.some((l) => /^\s*\d+\b/.test(l));

  let loopStartIdx = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (
      /^\s*(?:GRAFIK|LOOP|MAIN|START)\s*:/i.test(lines[i]) ||
      /\b(?:PHYSSTEP|PHYSDRAW|VSYNC|GOTO)\b/i.test(lines[i])
    ) {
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

  let newLineNum = null;
  if (usesNumbers) {
    const prevNum = insertAfterIdx >= 0 ? getLineNumAt(lines[insertAfterIdx]) : null;
    const nextNum =
      insertAfterIdx + 1 < lines.length ? getLineNumAt(lines[insertAfterIdx + 1]) : null;

    newLineNum = 100;
    if (prevNum !== null && nextNum !== null) {
      const gap = nextNum - prevNum;
      if (gap <= 1) {
        const bareStmt = formatPhysicsObjectLine(null, obj);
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
    const prefix = `${activeMatch[1] || ''}${activeMatch[2] || ''}${activeMatch[3] || ''}`;
    lines[lineIndex] = `${prefix}REM [OFF] ${activeMatch[4]} ${activeMatch[5]}`;
    return { text: lines.join('\n'), enabled: false };
  }
  const disabledMatch = line.match(DISABLED_OBJ_RE);
  if (disabledMatch) {
    const prefix = `${disabledMatch[1] || ''}${disabledMatch[2] || ''}${disabledMatch[3] || ''}`;
    lines[lineIndex] = `${prefix}${disabledMatch[4]} ${disabledMatch[5]}`;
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
        const prefix = `${m[1] || ''}${m[2] || ''}${m[3] || ''}`;
        lines[i] = `${prefix}${m[4]} ${m[5]}`;
        changed++;
      }
    } else {
      const m = lines[i].match(ACTIVE_OBJ_RE);
      if (m) {
        const prefix = `${m[1] || ''}${m[2] || ''}${m[3] || ''}`;
        lines[i] = `${prefix}REM [OFF] ${m[4]} ${m[5]}`;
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
    { key: 'x', label: 'Position X', desc: 'Vågrät mittpunkt på grafikskärmen (0 = vänster).', min: -200, max: 740, step: 1 },
    { key: 'y', label: 'Position Y', desc: 'Lodrät mittpunkt på grafikskärmen (0 = topp).', min: -200, max: 500, step: 1 },
    { key: 'r', label: 'Radie', desc: 'Bollens radie i pixlar (t.ex. 4–60).', min: 2, max: 160, step: 1 },
    { key: 'mass', label: 'Massa', desc: 'Vikt i fysikmotorn. 0 = fast/orörlig boll, >0 = påverkas av tyngdkraft och krockar.', min: 0, max: 100, step: 0.1 },
    { key: 'color', label: 'Färg (0–15)', desc: 'Färgindex ur konsolens 16-färgspalett.', min: 0, max: 15, step: 1 },
    { key: 'bounce', label: 'Studs (elasticitet)', desc: 'Hur mycket fart som bevaras vid krock (0.0 = ingen studs, 1.0 = full studs).', min: 0, max: 1, step: 0.05 },
    { key: 'fric', label: 'Friktion', desc: 'Ytfriktion mot golv och andra objekt (0.0 = halt som is, 1.0 = starkt grepp).', min: 0, max: 1, step: 0.05 },
    { key: 'angle', label: 'Vinkel (grader)', desc: 'Startvinkel i grader (0–359°). Visar rotationsriktning på bollen.', min: -360, max: 360, step: 5 },
  ],
  box: [
    { key: 'id', label: 'Objekt-ID', desc: 'Unikt nummer (0–63) som identifierar objektet i fysikmotorn och koden.', min: 0, max: 63, step: 1 },
    { key: 'x', label: 'Position X', desc: 'Vågrät mittpunkt på grafikskärmen (0 = vänster).', min: -200, max: 740, step: 1 },
    { key: 'y', label: 'Position Y', desc: 'Lodrät mittpunkt på grafikskärmen (0 = topp).', min: -200, max: 500, step: 1 },
    { key: 'w', label: 'Bredd', desc: 'Lådans bredd i pixlar.', min: 4, max: 640, step: 1 },
    { key: 'h', label: 'Höjd', desc: 'Lådans höjd i pixlar.', min: 4, max: 400, step: 1 },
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
  const m = s.match(/^\s*(?:\d+\s+)?(?:REM\s+\[OFF\]\s+)?(PHYSBALL|PHYSBOX)(?:\s+(\d+))?/i);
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
  const origLine = lines[lineIndex] || '';
  const leadIndent = (origLine.match(/^(\s*)/) || ['', ''])[1];
  const formatted = formatPhysicsObjectLine(existing.lineNum, updated);
  if (!updated.enabled) {
    lines[lineIndex] = formatted.match(/^\d+\s+/)
      ? `${leadIndent}${formatted.replace(/^(\d+\s+)/, '$1REM [OFF] ')}`
      : `${leadIndent}REM [OFF] ${formatted}`;
  } else {
    lines[lineIndex] = `${leadIndent}${formatted}`;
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

const ACTIVITY_LINE_RE =
  /^\s*(?:(\d+)\s+)?(REM\s+\[OFF\]\s+)?(PHYSMOVE|PHYSDRIVE|PHYSSPIN|PHYSVEL|PHYSOMEGA|PHYSANGVEL|PHYSFORCE|PHYSIMP)\s+(.+)$/i;

function summarizeActivity(cmd, args) {
  const dir = args.length >= 2 && Number.isFinite(args[1]) ? normalizeAngleDeg(args[1]) : 0;
  const v2 = args.length >= 3 && Number.isFinite(args[2]) ? Math.round(args[2] * 100) / 100 : 0;
  const v3 = args.length >= 4 && Number.isFinite(args[3]) ? Math.round(args[3] * 100) / 100 : 0;
  switch (cmd) {
    case 'PHYSMOVE':
      return `→ Startfart ${dir}° · ${Math.round(v2)} px/s`;
    case 'PHYSDRIVE':
      return v3 > 0
        ? `⇄ Patrull ${dir}° · ${Math.round(v2)} px/s · ${Math.round(v3)} px`
        : `⇒ Motor ${dir}° · ${Math.round(v2)} px/s`;
    case 'PHYSSPIN':
    case 'PHYSOMEGA':
    case 'PHYSANGVEL': {
      const degS = args.length >= 2 && Number.isFinite(args[1]) ? Math.round(args[1]) : 90;
      return `↻ Snurra ${degS}°/s`;
    }
    case 'PHYSVEL':
      return `→ Fart (${Math.round(dir)}, ${Math.round(v2)})`;
    case 'PHYSFORCE':
      return `⚡ Kraft (${Math.round(dir)}, ${Math.round(v2)})`;
    case 'PHYSIMP':
      return `💥 Impuls (${Math.round(dir)}, ${Math.round(v2)})`;
    default:
      return cmd;
  }
}

export function parseObjectActivitiesFromCode(text, targetId = null) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(ACTIVITY_LINE_RE);
    if (!m) continue;
    const lineNum = m[1] ? Number(m[1]) : null;
    const enabled = !m[2];
    const cmd = m[3].toUpperCase();
    const args = parseNumericArgList(m[4]);
    if (args.length < 1 || Number.isNaN(args[0])) continue;
    const id = Math.trunc(args[0]);
    if (targetId !== null && targetId !== undefined && id !== Math.trunc(Number(targetId))) {
      continue;
    }
    const summary = summarizeActivity(cmd, args);
    const dirDeg =
      cmd === 'PHYSMOVE' || cmd === 'PHYSDRIVE'
        ? normalizeAngleDeg(args.length >= 2 && !Number.isNaN(args[1]) ? args[1] : 0)
        : null;
    const speed =
      cmd === 'PHYSMOVE' || cmd === 'PHYSDRIVE'
        ? args.length >= 3 && !Number.isNaN(args[2])
          ? args[2]
          : cmd === 'PHYSMOVE'
            ? 100
            : 80
        : cmd === 'PHYSSPIN' && args.length >= 2 && !Number.isNaN(args[1])
          ? args[1]
          : null;
    const dist =
      cmd === 'PHYSDRIVE' && args.length >= 4 && !Number.isNaN(args[3]) ? Math.max(0, args[3]) : 0;

    out.push({
      lineIndex: i,
      lineNum,
      enabled,
      cmd,
      id,
      args,
      dirDeg,
      speed,
      dist,
      summary,
    });
  }
  return out;
}

export function formatObjectActivityLine(lineNum, activity) {
  const id = Math.max(0, Math.min(63, Math.trunc(Number(activity && activity.id) || 0)));
  const hasLineNum =
    lineNum !== null && lineNum !== undefined && lineNum !== '' && Number.isFinite(Number(lineNum));
  const prefix = hasLineNum ? `${Math.trunc(Number(lineNum))} ` : '';
  const type = String((activity && (activity.cmd || activity.type)) || 'PHYSMOVE').toUpperCase();

  if (type === 'PHYSSPIN' || type === 'SPIN') {
    const degPerSec = Math.round(Number(activity.degPerSec ?? activity.speed ?? 90) || 0);
    return `${prefix}PHYSSPIN ${id}, ${degPerSec}`;
  }
  if (type === 'PHYSDRIVE' || type === 'DRIVE' || type === 'PATROL') {
    const dirDeg = normalizeAngleDeg(activity.dirDeg ?? activity.dir ?? 0);
    const speed = Math.round(Number(activity.speed ?? 80) || 0);
    const dist = Math.max(0, Math.round(Number(activity.dist ?? 0) || 0));
    return dist > 0 || type === 'PATROL'
      ? `${prefix}PHYSDRIVE ${id}, ${dirDeg}, ${speed}, ${dist > 0 ? dist : 80}`
      : `${prefix}PHYSDRIVE ${id}, ${dirDeg}, ${speed}`;
  }

  // Default: PHYSMOVE
  const dirDeg = normalizeAngleDeg(activity.dirDeg ?? activity.dir ?? 0);
  const speed = Math.round(Number(activity.speed ?? 120) || 0);
  return `${prefix}PHYSMOVE ${id}, ${dirDeg}, ${speed}`;
}

export function insertObjectActivityIntoCode(text, objectLineIndex, activity) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const targetId = Math.max(0, Math.min(63, Math.trunc(Number(activity && activity.id) || 0)));
  const usesNumbers = lines.some((l) => /^\s*\d+\b/.test(l));

  let afterIdx =
    objectLineIndex >= 0 && objectLineIndex < lines.length
      ? objectLineIndex
      : lines.length - 1;

  // Keep consecutive setup activities for this object grouped together after its definition line
  for (let i = afterIdx + 1; i < lines.length; i++) {
    const m = lines[i].match(ACTIVITY_LINE_RE);
    if (!m) break;
    const args = parseNumericArgList(m[4]);
    if (args.length < 1 || Math.trunc(args[0]) !== targetId) break;
    afterIdx = i;
  }

  let newLineNum = null;
  if (usesNumbers) {
    const prevNum = afterIdx >= 0 ? getLineNumAt(lines[afterIdx]) : null;
    const nextNum = afterIdx + 1 < lines.length ? getLineNumAt(lines[afterIdx + 1]) : null;
    newLineNum = 105;
    if (prevNum !== null && nextNum !== null) {
      const gap = nextNum - prevNum;
      if (gap <= 1) {
        const bareStmt = formatObjectActivityLine(null, { ...activity, id: targetId });
        lines[afterIdx] = `${lines[afterIdx]} : ${bareStmt}`;
        return {
          text: lines.join('\n'),
          lineIndex: afterIdx,
          lineNum: prevNum,
        };
      }
      newLineNum = prevNum + Math.max(1, Math.min(5, Math.floor(gap / 2)));
    } else if (prevNum !== null) {
      newLineNum = prevNum + 5;
    } else if (nextNum !== null) {
      newLineNum = Math.max(1, nextNum - 5);
    }
  }

  const lineStr = formatObjectActivityLine(newLineNum, { ...activity, id: targetId });
  const insertIdx = afterIdx + 1;
  lines.splice(insertIdx, 0, lineStr);
  return {
    text: lines.join('\n'),
    lineIndex: insertIdx,
    lineNum: newLineNum,
  };
}

export function removeObjectActivityFromCode(text, activityLineIndex) {
  return removePhysicsObjectFromCode(text, activityLineIndex);
}

const PHYSMODE_LINE_RE = /^(\s*(?:\d+\s+)?)(PHYSMODE)\s+(.+)$/i;

export function getPhysicsModeFromCode(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(PHYSMODE_LINE_RE);
    if (!m) continue;
    const args = parseNumericArgList(m[3]);
    if (args.length >= 1 && !Number.isNaN(args[0])) {
      const mode = Math.trunc(args[0]);
      return mode < 0 ? 0 : (mode > 2 ? 2 : mode);
    }
  }
  return 0;
}

export function setPhysicsModeInCode(text, mode) {
  const clamped = Math.max(0, Math.min(2, Math.trunc(Number(mode) || 0)));
  let workingText = String(text || '');
  if (!hasPhysicsLoop(workingText) && isScaffoldReplaceable(workingText)) {
    workingText = DEFAULT_PHYSICS_SCENE_STARTER;
  }

  const lines = workingText.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(PHYSMODE_LINE_RE);
    if (m) {
      const rawTail = splitTrailingRemark(m[3]);
      const parts = rawTail.split(',').map((s) => s.trim()).filter(Boolean);
      const tailRest = parts.length > 1 ? `, ${parts.slice(1).join(', ')}` : '';
      lines[i] = `${m[1]}PHYSMODE ${clamped}${tailRest}`;
      return { text: lines.join('\n'), mode: clamped, lineIndex: i };
    }
  }

  const usesNumbers = lines.some((l) => /^\s*\d+\b/.test(l));
  let afterIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/\b(?:PHYSBOUNDS|PHYSINIT)\b/i.test(lines[i])) {
      afterIdx = i;
    }
  }
  if (afterIdx < 0) afterIdx = 0;

  let newLineNum = null;
  if (usesNumbers) {
    const prevNum = getLineNumAt(lines[afterIdx]);
    const nextNum = afterIdx + 1 < lines.length ? getLineNumAt(lines[afterIdx + 1]) : null;
    newLineNum = 35;
    if (prevNum !== null && nextNum !== null) {
      const gap = nextNum - prevNum;
      if (gap <= 1) {
        lines[afterIdx] = `${lines[afterIdx]} : PHYSMODE ${clamped}`;
        return { text: lines.join('\n'), mode: clamped, lineIndex: afterIdx };
      }
      newLineNum = prevNum + Math.max(1, Math.min(5, Math.floor(gap / 2)));
    } else if (prevNum !== null) {
      newLineNum = prevNum + 5;
    }
  }

  const lineStr = newLineNum !== null ? `${newLineNum} PHYSMODE ${clamped}` : `PHYSMODE ${clamped}`;
  const insertIdx = afterIdx + 1;
  lines.splice(insertIdx, 0, lineStr);
  return { text: lines.join('\n'), mode: clamped, lineIndex: insertIdx };
}

export const GFX_RESOLUTIONS = [
  { w: 160, h: 100, label: '160×100 (Retro låg)' },
  { w: 256, h: 192, label: '256×192 (4:3 Retro)' },
  { w: 320, h: 200, label: '320×200 (Standard)' },
  { w: 320, h: 240, label: '320×240 (4:3 QVGA)' },
  { w: 480, h: 270, label: '480×270 (16:9 Bred)' },
  { w: 640, h: 400, label: '640×400 (Hög)' },
];

export const GFX_MIN_W = 64;
export const GFX_MIN_H = 64;
export const GFX_MAX_W = 640;
export const GFX_MAX_H = 400;

export function clampGfxResolution(w, h) {
  const nw = Math.trunc(Number(w));
  const nh = Math.trunc(Number(h));
  const cw = Number.isFinite(nw) ? Math.max(GFX_MIN_W, Math.min(GFX_MAX_W, nw)) : 320;
  const ch = Number.isFinite(nh) ? Math.max(GFX_MIN_H, Math.min(GFX_MAX_H, nh)) : 200;
  return { w: cw, h: ch };
}

const GRES_LINE_RE = /^(\s*(?:\d+\s+)?)(GRES|GFXRES)\s+(.+)$/i;
const PHYSBOUNDS_LINE_RE = /^(\s*(?:\d+\s+)?)(PHYSBOUNDS)\s+(.+)$/i;
const STARTER_HUD_FRECT_RE = /^(\s*(?:\d+\s+)?)FRECT\s+0\s*,\s*0\s*,\s*(\d+)\s*,\s*13\s*,\s*0(\s*)$/i;
const STARTER_HUD_LINE_RE = /^(\s*(?:\d+\s+)?)LINE\s+0\s*,\s*13\s*,\s*(\d+)\s*,\s*13\s*,\s*12(\s*)$/i;

export function getGfxResolutionFromCode(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(GRES_LINE_RE);
    if (!m) continue;
    const args = parseNumericArgList(m[3]);
    if (args.length >= 2 && !Number.isNaN(args[0]) && !Number.isNaN(args[1])) {
      return clampGfxResolution(args[0], args[1]);
    }
  }
  return { w: 320, h: 200 };
}

function adaptStarterBoundsAndHud(lines, prevW, prevH, nextW, nextH) {
  for (let i = 0; i < lines.length; i++) {
    const bm = lines[i].match(PHYSBOUNDS_LINE_RE);
    if (bm) {
      const rawTail = splitTrailingRemark(bm[3]);
      const parts = rawTail.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 4) {
        const x1 = Number(parts[2]);
        const y1 = Number(parts[3]);
        if (x1 === prevW && (y1 === prevH || y1 === prevH - 4)) {
          parts[2] = String(nextW);
          parts[3] = String(y1 === prevH - 4 ? Math.max(20, nextH - 4) : nextH);
          lines[i] = `${bm[1]}${bm[2]} ${parts.join(', ')}`;
        }
      }
      continue;
    }
    const fm = lines[i].match(STARTER_HUD_FRECT_RE);
    if (fm && Number(fm[2]) === prevW) {
      lines[i] = `${fm[1]}FRECT 0, 0, ${nextW}, 13, 0${fm[3] || ''}`;
      continue;
    }
    const lm = lines[i].match(STARTER_HUD_LINE_RE);
    if (lm && Number(lm[2]) === prevW - 1) {
      lines[i] = `${lm[1]}LINE 0, 13, ${nextW - 1}, 13, 12${lm[3] || ''}`;
    }
  }
}

export function setGfxResolutionInCode(text, w, h) {
  const { w: cw, h: ch } = clampGfxResolution(w, h);
  const raw = String(text || '');
  const prev = getGfxResolutionFromCode(raw);
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '10') {
    const lineStr = trimmed === '10' ? `10 GRES ${cw}, ${ch}` : `GRES ${cw}, ${ch}`;
    return { text: lineStr, w: cw, h: ch, lineIndex: 0 };
  }

  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  let gresIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(GRES_LINE_RE);
    if (m) {
      lines[i] = `${m[1]}GRES ${cw}, ${ch}`;
      gresIdx = i;
      break;
    }
  }

  if (gresIdx >= 0) {
    adaptStarterBoundsAndHud(lines, prev.w, prev.h, cw, ch);
    return { text: lines.join('\n'), w: cw, h: ch, lineIndex: gresIdx };
  }

  const usesNumbers = lines.some((l) => /^\s*\d+\b/.test(l));
  let insertIdx = 0;
  while (
    insertIdx < lines.length &&
    (lines[insertIdx].trim() === '' || /^\s*(?:\d+\s+)?(?:REM\b|')/i.test(lines[insertIdx]))
  ) {
    insertIdx++;
  }
  if (insertIdx >= lines.length) {
    insertIdx = lines.length;
  }

  if (!usesNumbers) {
    lines.splice(insertIdx, 0, `GRES ${cw}, ${ch}`);
    adaptStarterBoundsAndHud(lines, prev.w, prev.h, cw, ch);
    return { text: lines.join('\n'), w: cw, h: ch, lineIndex: insertIdx };
  }

  const prevNum = insertIdx > 0 ? getLineNumAt(lines[insertIdx - 1]) : null;
  const nextNum = insertIdx < lines.length ? getLineNumAt(lines[insertIdx]) : null;
  let newLineNum = 10;

  if (prevNum !== null && nextNum !== null) {
    const gap = nextNum - prevNum;
    if (gap <= 1) {
      const m = lines[insertIdx].match(/^(\s*\d+\s+)(.*)$/);
      if (m) {
        lines[insertIdx] = `${m[1]}GRES ${cw}, ${ch} : ${m[2]}`;
        adaptStarterBoundsAndHud(lines, prev.w, prev.h, cw, ch);
        return { text: lines.join('\n'), w: cw, h: ch, lineIndex: insertIdx };
      }
    }
    newLineNum = prevNum + Math.max(1, Math.min(5, Math.floor(gap / 2)));
  } else if (prevNum === null && nextNum !== null) {
    if (nextNum <= 1) {
      const m = lines[insertIdx].match(/^(\s*\d+\s+)(.*)$/);
      if (m) {
        lines[insertIdx] = `${m[1]}GRES ${cw}, ${ch} : ${m[2]}`;
        adaptStarterBoundsAndHud(lines, prev.w, prev.h, cw, ch);
        return { text: lines.join('\n'), w: cw, h: ch, lineIndex: insertIdx };
      }
    }
    newLineNum = nextNum > 5 ? nextNum - 5 : nextNum - 1;
  } else if (prevNum !== null) {
    newLineNum = prevNum + 10;
  }

  lines.splice(insertIdx, 0, `${newLineNum} GRES ${cw}, ${ch}`);
  adaptStarterBoundsAndHud(lines, prev.w, prev.h, cw, ch);
  return { text: lines.join('\n'), w: cw, h: ch, lineIndex: insertIdx };
}
