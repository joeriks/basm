// Pure in-terminal BASIC code editor state machine (zero DOM dependencies).

export function parseLineNumber(line) {
  const m = String(line || '').match(/^\s*(\d+)\b/);
  return m ? Number(m[1]) : null;
}

export function computeNextLineNumber(lines, row) {
  if (!Array.isArray(lines) || row < 0 || row >= lines.length) return null;
  const curNum = parseLineNumber(lines[row]);
  if (curNum === null) return null;

  const nextNum = row + 1 < lines.length ? parseLineNumber(lines[row + 1]) : null;
  if (nextNum === null) {
    return curNum + 10;
  }
  if (nextNum - curNum >= 2) {
    return curNum + Math.floor((nextNum - curNum) / 2);
  }
  return null;
}

export function countUnnumberedCodeLines(lines) {
  if (!Array.isArray(lines)) return 0;
  let count = 0;
  for (const line of lines) {
    const t = String(line || '').trim();
    if (t.length > 0 && !/^\d/.test(t)) {
      count++;
    }
  }
  return count;
}

export const EDITOR_HOT_RELOAD_DEBOUNCE_MS = 450;

export const HOTRELOAD_CODE = {
  EMPTY: 0,
  UPDATED_IDLE: 1,
  PRESERVED: 2,
  RESTARTED: 3,
};

export const DEFAULT_CONSOLE_STARTER = [
  '10 REM 320X200 KONSOL-DEMOKOD (PILAR/WASD STYR BOLLEN)',
  '20 X=160: Y=105: S=0',
  '30 GCLS 1',
  '40 FRECT 0,170,320,30,3',
  '50 LINE 0,170,319,170,11',
  '60 FCIRCLE 265,36,18,10: CIRCLE 265,36,21,9',
  '70 FTRI 35,170,85,115,135,170,5',
  '80 FCIRCLE X,Y,10,12: CIRCLE X,Y,10,7',
  '90 GTEXT 8,8,"KONSOL 320X200 · STYR MED PILAR/WASD",7,1',
  '100 VSYNC 33',
  '110 K$=INKEY$',
  '120 IF K$="A" OR K$="a" THEN X=X-4',
  '130 IF K$="D" OR K$="d" THEN X=X+4',
  '140 IF K$="W" OR K$="w" THEN Y=Y-4',
  '150 IF K$="S" OR K$="s" THEN Y=Y+4',
  '160 GOTO 30',
].join('\n');

export function shouldAutoRunOnHotReload({ hotReloadEnabled, workspaceMode, loadedLineCount }) {
  return Boolean(
    hotReloadEnabled &&
      (workspaceMode === 'split' || workspaceMode === 'console') &&
      Number(loadedLineCount) > 0
  );
}

export function clampSplitPercent(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n)) return 50;
  return Math.max(25, Math.min(75, Math.round(n)));
}

export class TerminalCodeEditor {
  constructor(initialText = '') {
    this.lines = ['10 '];
    this.row = 0;
    this.col = 3;
    this.preferredCol = 3;
    this.dirty = false;
    this.loadText(initialText);
  }

  loadText(text = '') {
    const normalized = String(text || '').replace(/\r\n?/g, '\n');
    if (normalized.trim().length === 0) {
      this.lines = ['10 '];
      this.row = 0;
      this.col = 3;
      this.preferredCol = 3;
      this.dirty = false;
      return;
    }
    const split = normalized.split('\n');
    while (split.length > 1 && split[split.length - 1] === '') {
      split.pop();
    }
    this.lines = split;
    this.row = 0;
    this.col = 0;
    this.preferredCol = 0;
    this.dirty = false;
  }

  getText() {
    return this.lines.join('\n');
  }

  currentLine() {
    return this.lines[this.row] ?? '';
  }

  setCursor(row, col) {
    const maxRow = Math.max(0, this.lines.length - 1);
    this.row = Math.max(0, Math.min(maxRow, Number(row) || 0));
    const maxCol = this.currentLine().length;
    this.col = Math.max(0, Math.min(maxCol, Number(col) || 0));
    this.preferredCol = this.col;
  }

  moveUp() {
    if (this.row > 0) {
      this.row--;
      this.col = Math.min(this.preferredCol, this.currentLine().length);
    } else {
      this.col = 0;
      this.preferredCol = 0;
    }
  }

  moveDown() {
    if (this.row < this.lines.length - 1) {
      this.row++;
      this.col = Math.min(this.preferredCol, this.currentLine().length);
    } else {
      this.col = this.currentLine().length;
      this.preferredCol = this.col;
    }
  }

  moveLeft() {
    if (this.col > 0) {
      this.col--;
    } else if (this.row > 0) {
      this.row--;
      this.col = this.currentLine().length;
    }
    this.preferredCol = this.col;
  }

  moveRight() {
    const len = this.currentLine().length;
    if (this.col < len) {
      this.col++;
    } else if (this.row < this.lines.length - 1) {
      this.row++;
      this.col = 0;
    }
    this.preferredCol = this.col;
  }

  moveHome() {
    this.col = 0;
    this.preferredCol = 0;
  }

  moveEnd() {
    this.col = this.currentLine().length;
    this.preferredCol = this.col;
  }

  pageUp(pageRows = 15) {
    const step = Math.max(1, Number(pageRows) || 15);
    this.row = Math.max(0, this.row - step);
    this.col = Math.min(this.preferredCol, this.currentLine().length);
  }

  pageDown(pageRows = 15) {
    const step = Math.max(1, Number(pageRows) || 15);
    this.row = Math.min(this.lines.length - 1, this.row + step);
    this.col = Math.min(this.preferredCol, this.currentLine().length);
  }

  insertChar(ch) {
    const s = String(ch || '');
    if (!s) return;
    const line = this.currentLine();
    this.lines[this.row] = line.slice(0, this.col) + s + line.slice(this.col);
    this.col += s.length;
    this.preferredCol = this.col;
    this.dirty = true;
  }

  insertText(str) {
    const normalized = String(str || '').replace(/\r\n?/g, '\n');
    if (!normalized) return;
    const parts = normalized.split('\n');
    const line = this.currentLine();
    const before = line.slice(0, this.col);
    const after = line.slice(this.col);

    if (parts.length === 1) {
      this.lines[this.row] = before + parts[0] + after;
      this.col += parts[0].length;
    } else {
      const inserted = [before + parts[0]];
      for (let i = 1; i < parts.length - 1; i++) {
        inserted.push(parts[i]);
      }
      const lastPart = parts[parts.length - 1];
      inserted.push(lastPart + after);
      this.lines.splice(this.row, 1, ...inserted);
      this.row += parts.length - 1;
      this.col = lastPart.length;
    }
    this.preferredCol = this.col;
    this.dirty = true;
  }

  insertNewLine() {
    const line = this.currentLine();
    const before = line.slice(0, this.col);
    const after = line.slice(this.col);

    if (after.length === 0 && before.trim().length > 0) {
      const nextNum = computeNextLineNumber(this.lines, this.row);
      const nextLine = nextNum !== null ? `${nextNum} ` : '';
      this.lines.splice(this.row + 1, 0, nextLine);
      this.row++;
      this.col = nextLine.length;
    } else {
      this.lines[this.row] = before;
      this.lines.splice(this.row + 1, 0, after);
      this.row++;
      this.col = 0;
    }
    this.preferredCol = this.col;
    this.dirty = true;
  }

  insertLineBelow() {
    this.col = this.currentLine().length;
    this.preferredCol = this.col;
    this.insertNewLine();
  }

  backspace() {
    if (this.col > 0) {
      const line = this.currentLine();
      this.lines[this.row] = line.slice(0, this.col - 1) + line.slice(this.col);
      this.col--;
      this.preferredCol = this.col;
      this.dirty = true;
      return;
    }
    if (this.row > 0) {
      const prev = this.lines[this.row - 1];
      const cur = this.currentLine();
      this.lines.splice(this.row, 1);
      this.row--;
      this.col = prev.length;
      this.lines[this.row] = prev + cur;
      this.preferredCol = this.col;
      this.dirty = true;
    }
  }

  deleteForward() {
    const line = this.currentLine();
    if (this.col < line.length) {
      this.lines[this.row] = line.slice(0, this.col) + line.slice(this.col + 1);
      this.preferredCol = this.col;
      this.dirty = true;
      return;
    }
    if (this.row < this.lines.length - 1) {
      const next = this.lines[this.row + 1];
      this.lines.splice(this.row + 1, 1);
      this.lines[this.row] = line + next;
      this.preferredCol = this.col;
      this.dirty = true;
    }
  }

  deleteLine() {
    if (this.lines.length <= 1) {
      this.lines = [''];
      this.row = 0;
      this.col = 0;
    } else {
      this.lines.splice(this.row, 1);
      if (this.row >= this.lines.length) {
        this.row = this.lines.length - 1;
      }
      this.col = Math.min(this.col, this.currentLine().length);
    }
    this.preferredCol = this.col;
    this.dirty = true;
  }

  handleKey({ key, ctrlKey = false, altKey = false, metaKey = false, pageRows = 15 }) {
    if (ctrlKey && !altKey && !metaKey) {
      const k = String(key || '').toLowerCase();
      if (k === 's') return { handled: true, action: 'save' };
      if (k === 'd') {
        this.deleteLine();
        return { handled: true, action: 'edit' };
      }
      if (k === 'r') return { handled: true, action: 'run' };
      return { handled: false, action: null };
    }

    if (altKey || metaKey) {
      return { handled: false, action: null };
    }

    switch (key) {
      case 'ArrowUp':
        this.moveUp();
        return { handled: true, action: 'move' };
      case 'ArrowDown':
        this.moveDown();
        return { handled: true, action: 'move' };
      case 'ArrowLeft':
        this.moveLeft();
        return { handled: true, action: 'move' };
      case 'ArrowRight':
        this.moveRight();
        return { handled: true, action: 'move' };
      case 'Home':
        this.moveHome();
        return { handled: true, action: 'move' };
      case 'End':
        this.moveEnd();
        return { handled: true, action: 'move' };
      case 'PageUp':
        this.pageUp(pageRows);
        return { handled: true, action: 'move' };
      case 'PageDown':
        this.pageDown(pageRows);
        return { handled: true, action: 'move' };
      case 'Enter':
        this.insertNewLine();
        return { handled: true, action: 'edit' };
      case 'Backspace':
        this.backspace();
        return { handled: true, action: 'edit' };
      case 'Delete':
        this.deleteForward();
        return { handled: true, action: 'edit' };
      case 'Tab':
        this.insertText('  ');
        return { handled: true, action: 'edit' };
      case 'F5':
        return { handled: true, action: 'run' };
      case 'Escape':
        return { handled: true, action: 'exit' };
      default:
        if (typeof key === 'string' && key.length === 1) {
          this.insertChar(key);
          return { handled: true, action: 'edit' };
        }
        return { handled: false, action: null };
    }
  }
}
