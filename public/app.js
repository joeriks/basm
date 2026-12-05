import { isFullscreenActive } from './edit_guard.js';
import {
  clampTermCols,
  computeTerminalGeometry,
  parseWidthCommand,
} from './terminal_grid.js';
import {
  getAutocompleteSuggestions,
  computeTabCompletion,
  parseAutocompleteCommand,
} from './autocomplete.js';
import {
  TerminalCodeEditor,
  clampSplitPercent,
  EDITOR_HOT_RELOAD_DEBOUNCE_MS,
  HOTRELOAD_CODE,
  DEFAULT_CONSOLE_STARTER,
  shouldAutoRunOnHotReload,
} from './terminal_editor.js';
import {
  DEFAULT_PHYSICS_SCENE_STARTER,
  normalizeAngleDeg,
  parsePhysicsObjectsFromCode,
  allocateNextPhysicsId,
  insertPhysicsObjectIntoCode,
  updatePhysicsObjectInCode,
  togglePhysicsObjectInCode,
  setAllPhysicsObjectsEnabled,
  removePhysicsObjectFromCode,
  hitTestPhysicsObjects,
  parseObjectActivitiesFromCode,
  insertObjectActivityIntoCode,
  removeObjectActivityFromCode,
  getPhysicsModeFromCode,
  setPhysicsModeInCode,
  getGfxResolutionFromCode,
  setGfxResolutionInCode,
} from './scene_sync.js';
import {
  COMMAND_PARAM_SCHEMAS,
  parseCommandAtColumn,
  updateCommandInCode,
} from './cmd_editor.js';
import {
  WORKSPACE_FS_STORAGE_KEY,
  createDefaultWorkspaceFS,
  serializeWorkspaceFS,
  deserializeWorkspaceFS,
  isBasicFileName,
  getNodePath,
  getChildren,
  createFolder,
  createFile,
  renameNode,
  deleteNode,
  moveNode,
  updateFileContent,
  toggleFolderExpanded,
  getWordAndLineStats,
} from './workspace_fs.js';

const STATUS = {
  IDLE: 0,
  RUNNING: 1,
  NEED_INPUT: 2,
  SLEEPING: 3,
  STOPPED: 4,
  HALTED: 5,
  ERROR: 6,
};

const MAX_TERM_CHARS = 90000;

const GFX_PALETTE_HEX = [
  '#0a0c12', '#1d2b53', '#7e2553', '#008751',
  '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8',
  '#ff004d', '#ffa300', '#ffec27', '#00e436',
  '#29adff', '#83769c', '#ff77a8', '#ffccaa',
];

class BellSynth {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  unlock() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      try {
        this.ctx = new AudioContext();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  ring() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } catch {
      // Ignore audio errors when context isn't active
    }
  }
}

class BasicTerminalApp {
  constructor() {
    this.wasm = null;
    this.memory = null;
    this.encoder = new TextEncoder();
    this.decoder = new TextDecoder('utf-8');
    this.bell = new BellSynth();

    this.classicManifest = [];
    this.examplesManifest = [];
    this.manifest = [];
    this.currentGame = null;

    // Terminal text & inline line editing state
    this.termText = '';
    this.promptVisible = false;
    this.inputLine = '';
    this.cursorPos = 0;
    this.history = [];
    this.historyIdx = -1;

    // Execution scheduler
    this.rafId = 0;
    this.sleepTimer = 0;
    this.termCols = clampTermCols(localStorage.getItem('basic_term_cols') || 80);
    this.termRows = 24;
    this.fontAuto = localStorage.getItem('basic_font_auto') !== 'off';
    this.fontSize = Number(localStorage.getItem('basic_font_size') || 16);
    this.fallbackFullscreen = false;
    this.autocompleteEnabled = localStorage.getItem('basic_autocomplete') === 'on';
    this.acSuggestions = [];
    this.acIndex = 0;
    this.acDismissed = false;
    this.termEditor = new TerminalCodeEditor('');
    this.workspaceMode = 'terminal'; // 'terminal' | 'edit' | 'split' | 'console' | 'files'
    this.splitLeftPct = clampSplitPercent(localStorage.getItem('basic_split_left') || 50);
    const savedFilesPct = Number(localStorage.getItem('basic_files_left_pct') || 28);
    this.filesLeftPct = Number.isFinite(savedFilesPct) ? Math.max(18, Math.min(55, Math.round(savedFilesPct))) : 28;
    this.editorHotReload = localStorage.getItem('basic_editor_hotreload') === 'on';
    this.editHotReloadTimer = 0;
    this.editConfirmDiscard = false;
    this.editFlashMsg = '';
    this.editFlashWarn = false;
    this._editorLineEls = [];
    this._editorPrevRow = -1;
    this._scrollPending = false;
    this._lastAcRenderKey = '';
    this._cachedCharRatioFont = '';
    this._cachedCharRatio = 0.6;
    this.workspaceFS = deserializeWorkspaceFS(localStorage.getItem(WORKSPACE_FS_STORAGE_KEY));
    this.localDirHandle = null;
    this.localDirHandles = new Map();
    this.localFileHandles = new Map();
    this.filesInlineState = null;
    this.filesAutoSaveTimer = 0;
    this.filesConfirmRefreshDiscard = false;
    this._filesDragNodeId = null;
    this.libraryActiveTab = 'classic';

    this.bindDom();
    this.applySavedPrefs();
    this.bindEvents();
  }

  bindDom() {
    this.appEl = document.getElementById('app');
    this.appDockEl = document.getElementById('appDock');
    this.workspaceShell = document.getElementById('workspaceShell');
    this.splitResizer = document.getElementById('splitResizer');
    this.toolbarEl = document.getElementById('toolbar');
    this.activeAppPill = document.getElementById('activeAppPill');
    this.toolbarRunActions = document.getElementById('toolbarRunActions');
    this.statusPill = document.getElementById('statusPill');
    this.gridPill = document.getElementById('gridPill');
    this.stageEl = document.getElementById('terminalStage');
    this.scrollEl = document.getElementById('terminalScroll');
    this.screenEl = document.getElementById('terminalScreen');
    this.outputEl = document.getElementById('terminalOutput');
    this.promptLineEl = document.getElementById('promptLine');
    this.inputBeforeEl = document.getElementById('inputBefore');
    this.cursorBlockEl = document.getElementById('cursorBlock');
    this.inputAfterEl = document.getElementById('inputAfter');
    this.autocompleteGhostEl = document.getElementById('autocompleteGhost');
    this.autocompleteBoxEl = document.getElementById('autocompleteBox');
    this.mobileInputEl = document.getElementById('mobileInput');

    this.btnTerminalMode = document.getElementById('btnTerminalMode');
    this.btnLibrary = document.getElementById('btnLibrary');
    this.btnEditMode = document.getElementById('btnEditMode');
    this.btnSplitMode = document.getElementById('btnSplitMode');
    this.btnConsoleMode = document.getElementById('btnConsoleMode');
    this.btnFilesMode = document.getElementById('btnFilesMode');
    this.btnSettings = document.getElementById('btnSettings');
    this.btnSettingsClose = document.getElementById('btnSettingsClose');
    this.settingsPopover = document.getElementById('settingsPopover');
    this.btnEditor = document.getElementById('btnEditor');
    this.btnRun = document.getElementById('btnRun');
    this.btnBreak = document.getElementById('btnBreak');
    this.btnClear = document.getElementById('btnClear');
    this.themeSelect = document.getElementById('themeSelect');
    this.colsSelect = document.getElementById('colsSelect');
    this.btnFontDown = document.getElementById('btnFontDown');
    this.btnFontUp = document.getElementById('btnFontUp');
    this.btnFontAuto = document.getElementById('btnFontAuto');
    this.btnAutocomplete = document.getElementById('btnAutocomplete');
    this.btnCrt = document.getElementById('btnCrt');
    this.btnSound = document.getElementById('btnSound');
    this.btnFullscreen = document.getElementById('btnFullscreen');
    this.fullscreenIconEl = document.getElementById('fullscreenIcon');
    this.fullscreenLabelEl = document.getElementById('fullscreenLabel');

    this.libraryDrawer = document.getElementById('libraryDrawer');
    this.libraryDrawerSub = document.getElementById('libraryDrawerSub');
    this.tabLibClassic = document.getElementById('tabLibClassic');
    this.tabLibExamples = document.getElementById('tabLibExamples');
    this.editorDrawer = document.getElementById('editorDrawer');
    this.drawerBackdrop = document.getElementById('drawerBackdrop');
    this.librarySearch = document.getElementById('librarySearch');
    this.libraryList = document.getElementById('libraryList');
    this.gameCountBadge = document.getElementById('gameCountBadge');
    this.exampleCountBadge = document.getElementById('exampleCountBadge');

    this.codeEditor = document.getElementById('codeEditor');
    this.editorFileLabel = document.getElementById('editorFileLabel');
    this.btnLoadAndRun = document.getElementById('btnLoadAndRun');
    this.btnLoadOnly = document.getElementById('btnLoadOnly');
    this.fileUploadInput = document.getElementById('fileUploadInput');
    this.btnDownloadBas = document.getElementById('btnDownloadBas');
    this.btnClearEditor = document.getElementById('btnClearEditor');
    this.labelUploadBas = document.getElementById('labelUploadBas');

    this.terminalEditorEl = document.getElementById('terminalEditor');
    this.termEditorBadge = document.getElementById('termEditorBadge');
    this.termEditorTitle = document.getElementById('termEditorTitle');
    this.termEditorDirty = document.getElementById('termEditorDirty');
    this.btnTermEditRun = document.getElementById('btnTermEditRun');
    this.btnTermEditRunBasic = document.getElementById('btnTermEditRunBasic');
    this.btnTermEditSave = document.getElementById('btnTermEditSave');
    this.btnTermEditDownload = document.getElementById('btnTermEditDownload');
    this.btnTermEditHotReload = document.getElementById('btnTermEditHotReload');
    this.btnTermEditCopy = document.getElementById('btnTermEditCopy');
    this.btnTermEditPaste = document.getElementById('btnTermEditPaste');
    this.btnTermEditClear = document.getElementById('btnTermEditClear');
    this.btnTermEditNewLine = document.getElementById('btnTermEditNewLine');
    this.btnTermEditToggleSplit = document.getElementById('btnTermEditToggleSplit');
    this.btnTermEditClose = document.getElementById('btnTermEditClose');
    this.termEditorViewport = document.getElementById('termEditorViewport');
    this.termEditorPos = document.getElementById('termEditorPos');
    this.termEditorMsg = document.getElementById('termEditorMsg');

    this.filesStageEl = document.getElementById('filesStage');
    this.filesSourceBadge = document.getElementById('filesSourceBadge');
    this.btnFilesNewFile = document.getElementById('btnFilesNewFile');
    this.btnFilesNewFolder = document.getElementById('btnFilesNewFolder');
    this.filesUploadInput = document.getElementById('filesUploadInput');
    this.btnFilesFromBasic = document.getElementById('btnFilesFromBasic');
    this.btnFilesMountLocal = document.getElementById('btnFilesMountLocal');
    this.btnFilesRefreshLocal = document.getElementById('btnFilesRefreshLocal');
    this.filesSearchInput = document.getElementById('filesSearch');
    this.filesInlineForm = document.getElementById('filesInlineForm');
    this.filesInlineLabel = document.getElementById('filesInlineLabel');
    this.filesInlineInput = document.getElementById('filesInlineInput');
    this.filesInlineSelect = document.getElementById('filesInlineSelect');
    this.btnFilesInlineOk = document.getElementById('btnFilesInlineOk');
    this.btnFilesInlineCancel = document.getElementById('btnFilesInlineCancel');
    this.filesTreeEl = document.getElementById('filesTree');
    this.filesFooterEl = document.getElementById('filesFooter');

    this.consoleStageEl = document.getElementById('consoleStage');
    this.consoleTitleEl = document.getElementById('consoleTitle');
    this.consoleScreenWrap = document.getElementById('consoleScreenWrap');
    this.gfxCanvas = document.getElementById('gfxCanvas');
    this.gfxOverlayCanvas = document.getElementById('gfxOverlayCanvas');
    this.consolePaletteEl = document.getElementById('consolePalette');
    this.consoleObjectsEl = document.getElementById('consoleObjects');
    this.objEditorModalEl = document.getElementById('objEditorModal');
    this.objModalTopControlsEl = document.getElementById('objModalTopControls');
    this.objModalTitleEl = document.getElementById('objModalTitle');
    this.objModalSubEl = document.getElementById('objModalSub');
    this.btnObjModalClose = document.getElementById('btnObjModalClose');
    this.btnObjModalInfo = document.getElementById('btnObjModalInfo');
    this.objModalShowInfo = localStorage.getItem('basic_obj_modal_info') === 'on';
    this.btnObjModalBall = document.getElementById('btnObjModalBall');
    this.btnObjModalBox = document.getElementById('btnObjModalBox');
    this.objModalEnabledInput = document.getElementById('objModalEnabled');
    this.objModalFieldsEl = document.getElementById('objModalFields');
    this.objModalActivitiesEl = document.getElementById('objModalActivities');
    this.objModalCodePreviewEl = document.getElementById('objModalCodePreview');
    this.btnObjModalSave = document.getElementById('btnObjModalSave');
    this.btnObjModalDelete = document.getElementById('btnObjModalDelete');
    this.btnObjModalCancel = document.getElementById('btnObjModalCancel');
    this._objModalState = null;
    this.btnObjAllOn = document.getElementById('btnObjAllOn');
    this.btnObjAllOff = document.getElementById('btnObjAllOff');
    this.btnDrawPlay = document.getElementById('btnDrawPlay');
    this.btnDrawSelect = document.getElementById('btnDrawSelect');
    this.btnDrawBall = document.getElementById('btnDrawBall');
    this.btnDrawBox = document.getElementById('btnDrawBox');
    this.btnDrawWall = document.getElementById('btnDrawWall');
    this.btnNewPhysScene = document.getElementById('btnNewPhysScene');
    this.physModeSelect = document.getElementById('physModeSelect');
    this.gfxResSelect = document.getElementById('gfxResSelect');
    this.consoleLogEl = document.getElementById('consoleLog');
    this.gfxCtx = this.gfxCanvas ? this.gfxCanvas.getContext('2d') : null;
    this.gfxOverlayCtx = this.gfxOverlayCanvas ? this.gfxOverlayCanvas.getContext('2d') : null;
    this.gfxImageData = null;
    this.consoleDrawTool = 'play';
    this.consoleDrawColor = 10;
    this.selectedObjLineIndex = -1;
    this._drawDrag = null;
    this._editGizmoDrag = null;
    this.initConsolePalette();
    this.setConsoleDrawTool('play');
  }

  initConsolePalette() {
    if (!this.consolePaletteEl) return;
    this.consolePaletteEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < GFX_PALETTE_HEX.length; i++) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'console-swatch' + (i === this.consoleDrawColor ? ' active' : '');
      chip.dataset.colorIdx = String(i);
      chip.title = `Färg ${i} (${GFX_PALETTE_HEX[i]}) — välj färg / byt färg på markerat objekt`;
      const dot = document.createElement('span');
      dot.className = 'console-swatch-dot';
      dot.style.background = GFX_PALETTE_HEX[i];
      const lbl = document.createElement('span');
      lbl.textContent = String(i);
      chip.appendChild(dot);
      chip.appendChild(lbl);
      chip.addEventListener('click', () => {
        this.setConsoleDrawColor(i);
        const sel = this.getSelectedPhysicsObject();
        if (sel && this.consoleDrawTool === 'select') {
          this.applySelectedObjectPatch({ color: i }, `Färg #${sel.id} → ${i}`);
          return;
        }
        if (this.consoleDrawTool === 'play' && this.workspaceMode === 'console' && this.termEditor) {
          this.termEditor.insertText(String(i));
          this.editConfirmDiscard = false;
          this.renderEditMode();
          this.scheduleEditorHotReload();
          if (this.terminalEditorEl) this.terminalEditorEl.focus();
        }
      });
      frag.appendChild(chip);
    }
    this.consolePaletteEl.appendChild(frag);
  }

  setConsoleDrawColor(colorIdx) {
    this.consoleDrawColor = Math.max(0, Math.min(15, Number(colorIdx) || 0));
    if (!this.consolePaletteEl) return;
    for (const btn of this.consolePaletteEl.querySelectorAll('.console-swatch')) {
      btn.classList.toggle('active', Number(btn.dataset.colorIdx) === this.consoleDrawColor);
    }
  }

  setConsoleDrawTool(tool) {
    const valid =
      tool === 'select' || tool === 'ball' || tool === 'box' || tool === 'wall' ? tool : 'play';
    this.consoleDrawTool = valid;
    this._drawDrag = null;
    this._editGizmoDrag = null;
    if (this.consoleScreenWrap) {
      this.consoleScreenWrap.classList.toggle(
        'draw-mode',
        valid === 'ball' || valid === 'box' || valid === 'wall'
      );
      this.consoleScreenWrap.classList.toggle('select-mode', valid === 'select');
    }
    if (this.btnDrawPlay) this.btnDrawPlay.classList.toggle('active', valid === 'play');
    if (this.btnDrawSelect) this.btnDrawSelect.classList.toggle('active', valid === 'select');
    if (this.btnDrawBall) this.btnDrawBall.classList.toggle('active', valid === 'ball');
    if (this.btnDrawBox) this.btnDrawBox.classList.toggle('active', valid === 'box');
    if (this.btnDrawWall) this.btnDrawWall.classList.toggle('active', valid === 'wall');

    if (valid === 'select') {
      const sel = this.getSelectedPhysicsObject();
      this.drawSelectionGizmo(sel);
    } else {
      this.clearOverlayCanvas();
    }
  }

  getLivePhysicsObjects() {
    if (!this.termEditor) return [];
    const objects = parsePhysicsObjectsFromCode(this.termEditor.getText());
    if (
      !this.wasm ||
      typeof this.wasm.getPhysBodyActive !== 'function' ||
      typeof this.wasm.getPhysBodyX !== 'function' ||
      typeof this.wasm.getPhysBodyY !== 'function'
    ) {
      return objects;
    }
    const getAng =
      typeof this.wasm.getPhysBodyAngleDeg === 'function'
        ? (id) => normalizeAngleDeg(this.wasm.getPhysBodyAngleDeg(id))
        : null;
    return objects.map((obj) => {
      if (!obj.enabled || this.wasm.getPhysBodyActive(obj.id) !== 1) {
        return obj;
      }
      const lx = this.wasm.getPhysBodyX(obj.id);
      const ly = this.wasm.getPhysBodyY(obj.id);
      if (!Number.isFinite(lx) || !Number.isFinite(ly)) return obj;
      return {
        ...obj,
        x: Math.round(lx * 10) / 10,
        y: Math.round(ly * 10) / 10,
        angle: getAng ? getAng(obj.id) : obj.angle,
      };
    });
  }

  getSelectedPhysicsObject() {
    if (!this.termEditor || this.selectedObjLineIndex < 0) return null;
    const objects = this.getLivePhysicsObjects();
    const found = objects.find((o) => o.lineIndex === this.selectedObjLineIndex) || null;
    if (!found) {
      this.selectedObjLineIndex = -1;
    }
    return found;
  }

  selectPhysicsObject(lineIndex, { focusEditor = false } = {}) {
    this.selectedObjLineIndex = Number.isInteger(lineIndex) ? lineIndex : -1;
    const obj = this.getSelectedPhysicsObject();
    if (obj) {
      this.setConsoleDrawColor(obj.color);
      this.termEditor.setCursor(obj.lineIndex, 0);
      this.renderEditMode();
      if (focusEditor && this.terminalEditorEl) {
        this.terminalEditorEl.focus();
      }
    } else {
      this.renderConsoleObjects();
    }
    if (this.consoleDrawTool === 'select') {
      this.drawSelectionGizmo(obj);
    }
  }

  applySelectedObjectPatch(patch, flashMsg = '') {
    const sel = this.getSelectedPhysicsObject();
    if (!sel) return;
    const res = updatePhysicsObjectInCode(this.termEditor.getText(), sel.lineIndex, patch);
    if (!res.obj) return;
    this.selectedObjLineIndex = sel.lineIndex;
    this.applyCodeEditAndSync(res.text, {
      cursorRow: sel.lineIndex,
      cursorCol: 0,
      runScene: true,
      flashMsg: flashMsg || `Uppdaterade objekt #${sel.id}`,
    });
  }

  deleteSelectedObject() {
    const sel = this.getSelectedPhysicsObject();
    if (!sel) return;
    const res = removePhysicsObjectFromCode(this.termEditor.getText(), sel.lineIndex);
    this.selectedObjLineIndex = -1;
    this.clearOverlayCanvas();
    this.applyCodeEditAndSync(res.text, {
      cursorRow: Math.max(0, sel.lineIndex - 1),
      cursorCol: 0,
      runScene: true,
      flashMsg: `🗑 Tog bort objekt #${sel.id}`,
    });
  }

  getObjectHandles(obj) {
    const angRad = ((obj.angle || 0) * Math.PI) / 180;
    const ca = Math.cos(angRad);
    const sa = Math.sin(angRad);
    const rotDist = (obj.kind === 'ball' ? obj.r : obj.h * 0.5) + 16;
    const rotX = obj.x + sa * rotDist;
    const rotY = obj.y - ca * rotDist;

    let resX = obj.x + obj.r;
    let resY = obj.y;
    if (obj.kind !== 'ball') {
      const hw = obj.w * 0.5;
      const hh = obj.h * 0.5;
      resX = obj.x + hw * ca - hh * sa;
      resY = obj.y + hw * sa + hh * ca;
    }
    return {
      rot: { x: rotX, y: rotY },
      resize: { x: resX, y: resY },
    };
  }

  drawSelectionGizmo(obj) {
    this.clearOverlayCanvas();
    if (!obj || !this.gfxOverlayCtx) return;
    const ctx = this.gfxOverlayCtx;
    const angRad = ((obj.angle || 0) * Math.PI) / 180;
    const handles = this.getObjectHandles(obj);
    ctx.save();
    ctx.strokeStyle = '#fff1e8';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    if (obj.kind === 'ball') {
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, obj.r + 1.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(angRad);
      ctx.strokeRect(-obj.w * 0.5 - 1, -obj.h * 0.5 - 1, obj.w + 2, obj.h + 2);
      ctx.restore();
    }

    // Rotation stem & knob
    ctx.setLineDash([]);
    ctx.strokeStyle = '#29adff';
    ctx.beginPath();
    ctx.moveTo(obj.x, obj.y);
    ctx.lineTo(handles.rot.x, handles.rot.y);
    ctx.stroke();
    ctx.fillStyle = '#29adff';
    ctx.beginPath();
    ctx.arc(handles.rot.x, handles.rot.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0a0c12';
    ctx.stroke();

    // Resize handle square
    ctx.fillStyle = '#ffec27';
    ctx.fillRect(Math.round(handles.resize.x) - 3, Math.round(handles.resize.y) - 3, 6, 6);
    ctx.strokeStyle = '#0a0c12';
    ctx.strokeRect(Math.round(handles.resize.x) - 3, Math.round(handles.resize.y) - 3, 6, 6);

    // Motion direction arrow(s) from object activities (PHYSMOVE / PHYSDRIVE)
    if (this.termEditor) {
      const motionActs = parseObjectActivitiesFromCode(this.termEditor.getText(), obj.id).filter(
        (a) => a.enabled && (a.cmd === 'PHYSMOVE' || a.cmd === 'PHYSDRIVE')
      );
      for (const act of motionActs) {
        const rad = ((act.dirDeg || 0) * Math.PI) / 180;
        const speed = Number(act.speed ?? 100);
        const sign = speed < 0 ? -1 : 1;
        const dx = Math.cos(rad) * sign;
        const dy = Math.sin(rad) * sign;
        const len = Math.max(16, Math.min(44, Math.abs(speed) * 0.25));
        const ax = obj.x + dx * len;
        const ay = obj.y + dy * len;
        ctx.strokeStyle = act.cmd === 'PHYSDRIVE' ? '#00e436' : '#ffa300';
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(obj.x, obj.y);
        ctx.lineTo(ax, ay);
        ctx.stroke();
        // Arrowhead
        const head = 4.5;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - dx * head - dy * (head * 0.6), ay - dy * head + dx * (head * 0.6));
        ctx.lineTo(ax - dx * head + dy * (head * 0.6), ay - dy * head - dx * (head * 0.6));
        ctx.closePath();
        ctx.fill();
      }
      ctx.lineWidth = 1;
    }

    // Compact badge
    const label = `#${obj.id} ${Math.round(obj.x)},${Math.round(obj.y)} ${normalizeAngleDeg(obj.angle || 0)}°`;
    ctx.font = 'bold 9px monospace';
    const tw = ctx.measureText(label).width + 6;
    const bx = Math.max(2, Math.min(318 - tw, Math.round(obj.x - tw / 2)));
    const by = Math.max(15, Math.round(obj.y - (obj.kind === 'ball' ? obj.r : obj.h * 0.5) - 18));
    ctx.fillStyle = 'rgba(10, 12, 18, 0.85)';
    ctx.fillRect(bx, by, tw, 11);
    ctx.fillStyle = '#fff1e8';
    ctx.fillText(label, bx + 3, by + 8.5);
    ctx.restore();
  }

  openObjectEditorModal(lineIndex, { focusActivities = false } = {}) {
    if (!this.objEditorModalEl || !this.termEditor) return;
    const lineText = this.termEditor.lines[lineIndex] || '';
    const parsed = parseCommandAtColumn(lineText, null);
    if (!parsed) return;
    this.openCommandEditorModal(lineIndex, parsed, { focusActivities });
  }

  openCommandEditorModal(lineIndex, parsed, { focusActivities = false } = {}) {
    if (!this.objEditorModalEl || !this.termEditor || !parsed) return;
    const isPhysObj = parsed.cmd === 'PHYSBALL' || parsed.cmd === 'PHYSBOX';
    if (isPhysObj) {
      this.selectedObjLineIndex = lineIndex;
    }
    const lineText = this.termEditor.lines[lineIndex] || '';
    const syncKey = `${lineIndex}\0${lineText}\0${parsed.cmd}\0${parsed.stmtStart ?? -1}`;
    this._objModalState = {
      lineIndex,
      lineNum: parsed.lineNum,
      cmd: parsed.cmd,
      schema: parsed.schema,
      enabled: parsed.enabled,
      isSingleStmt: parsed.isSingleStmt,
      parsed,
      values: { ...parsed.values },
      exprKeys: new Set(parsed.exprKeys || []),
      _syncKey: syncKey,
    };
    this.renderObjectEditorModalFields();
    this.objEditorModalEl.classList.remove('hidden');
    if (this.termEditor.row !== lineIndex) {
      this.termEditor.setCursor(lineIndex, Math.max(0, parsed.stmtStart || 0), false);
      this.renderEditMode();
    }
    if (focusActivities && this.objModalActivitiesEl && !this.objModalActivitiesEl.classList.contains('hidden')) {
      this.objModalActivitiesEl.scrollIntoView({ block: 'start' });
      const selEl = this.objModalActivitiesEl.querySelector('.obj-act-select');
      if (selEl) selEl.focus();
    }
  }

  renderEmptyLinePropertiesCard(row, lineText, syncKey) {
    if (!this.objEditorModalEl || !this.objModalFieldsEl) return;
    const trimmed = String(lineText || '').trim();
    this._objModalState = {
      lineIndex: row,
      lineNum: null,
      cmd: '',
      schema: { title: '', desc: '', infoOnly: true, params: [] },
      enabled: true,
      isSingleStmt: true,
      parsed: null,
      values: {},
      exprKeys: new Set(),
      _syncKey: syncKey,
    };
    if (this.objModalTitleEl) {
      this.objModalTitleEl.textContent = trimmed ? `Rad #${row + 1}` : `Tom rad #${row + 1}`;
    }
    if (this.objModalSubEl) {
      this.objModalSubEl.textContent = 'Aktuell markerad rad i koden';
    }
    if (this.objModalTopControlsEl) {
      this.objModalTopControlsEl.classList.add('hidden');
    }
    if (this.objModalActivitiesEl) {
      this.objModalActivitiesEl.classList.add('hidden');
      this.objModalActivitiesEl.innerHTML = '';
    }
    if (this.btnObjModalSave) this.btnObjModalSave.classList.add('hidden');
    if (this.btnObjModalDelete) this.btnObjModalDelete.classList.add('hidden');
    if (this.objModalCodePreviewEl) {
      this.objModalCodePreviewEl.classList.toggle('hidden', !trimmed);
      this.objModalCodePreviewEl.textContent = lineText || '';
    }
    this.objModalFieldsEl.innerHTML = '';
    const infoBox = document.createElement('div');
    infoBox.className = 'obj-modal-info';
    const p = document.createElement('p');
    p.textContent = trimmed
      ? 'Den här raden innehåller ett variabeluttryck eller en tilldelning utan redigerbara kommandoparametrar.'
      : 'Den här raden är tom. Skriv ett BASIC-kommando eller flytta markören till en annan rad för att visa dess parametrar.';
    infoBox.appendChild(p);
    this.objModalFieldsEl.appendChild(infoBox);
  }

  syncPropertiesCardToCursor() {
    if (
      !this.objEditorModalEl ||
      this.objEditorModalEl.classList.contains('hidden') ||
      !this.termEditor
    ) {
      return;
    }
    if (this.workspaceMode === 'files') {
      const f = this.getActiveWorkspaceFile();
      if (!f || !isBasicFileName(f.name)) {
        this.closeObjectEditorModal();
        return;
      }
    }
    if (document.activeElement && this.objEditorModalEl.contains(document.activeElement)) {
      return;
    }
    const { row, col, lines } = this.termEditor;
    const lineText = lines[row] || '';
    const parsed = parseCommandAtColumn(lineText, col) || parseCommandAtColumn(lineText, null);
    const syncKey = `${row}\0${lineText}\0${parsed ? parsed.cmd : ''}\0${parsed ? parsed.stmtStart ?? -1 : -1}`;
    if (this._objModalState && this._objModalState._syncKey === syncKey) {
      return;
    }
    if (!parsed) {
      this.renderEmptyLinePropertiesCard(row, lineText, syncKey);
      return;
    }
    const isPhysObj = parsed.cmd === 'PHYSBALL' || parsed.cmd === 'PHYSBOX';
    if (isPhysObj) {
      this.selectedObjLineIndex = row;
    }
    this._objModalState = {
      lineIndex: row,
      lineNum: parsed.lineNum,
      cmd: parsed.cmd,
      schema: parsed.schema,
      enabled: parsed.enabled,
      isSingleStmt: parsed.isSingleStmt,
      parsed,
      values: { ...parsed.values },
      exprKeys: new Set(parsed.exprKeys || []),
      _syncKey: syncKey,
    };
    this.renderObjectEditorModalFields();
  }

  closeObjectEditorModal() {
    if (!this.objEditorModalEl) return;
    this.objEditorModalEl.classList.add('hidden');
    this._objModalState = null;
  }

  updateObjectModalPreview() {
    const state = this._objModalState;
    if (!state || !this.objModalCodePreviewEl || !this.termEditor) return;
    if (state.schema && state.schema.infoOnly) {
      this.objModalCodePreviewEl.textContent = this.termEditor.lines[state.lineIndex] || '';
      return;
    }
    const res = updateCommandInCode(
      this.termEditor.getText(),
      state.lineIndex,
      state.parsed,
      state.values,
      {
        enabled: state.enabled,
        nextCmd: state.cmd,
        exprKeys: state.exprKeys,
      }
    );
    this.objModalCodePreviewEl.textContent = res.lineText || '';
  }

  _formatModalTitle(state) {
    const rowLabel = state.lineNum !== null ? `rad ${state.lineNum}` : `rad #${state.lineIndex + 1}`;
    const hasId = state.schema.params.some((p) => p.key === 'id') && state.values.id !== undefined;
    const idTxt = hasId ? ` ${state.values.id}` : '';
    const verb = state.schema && state.schema.infoOnly ? 'Info' : 'Redigera';
    return `${verb}: ${state.cmd}${idTxt} (${rowLabel})`;
  }

  setObjModalShowInfo(show, persist = true) {
    this.objModalShowInfo = Boolean(show);
    if (persist) {
      localStorage.setItem('basic_obj_modal_info', this.objModalShowInfo ? 'on' : 'off');
    }
    if (this.objEditorModalEl) {
      this.objEditorModalEl.classList.toggle('show-info', this.objModalShowInfo);
    }
    if (this.btnObjModalInfo) {
      this.btnObjModalInfo.classList.toggle('active', this.objModalShowInfo);
      this.btnObjModalInfo.setAttribute('aria-pressed', String(this.objModalShowInfo));
    }
    if (this.objModalFieldsEl) {
      const colBtn = this.objModalFieldsEl.querySelector('.obj-cols-info-toggle');
      if (colBtn) {
        colBtn.textContent = this.objModalShowInfo ? 'Info ▾' : '+ Info';
        colBtn.title = this.objModalShowInfo
          ? 'Dölj infokolumnen för kompaktare vy'
          : 'Klicka för att visa infokolumnen';
      }
    }
  }

  renderObjectEditorModalFields() {
    const state = this._objModalState;
    if (!state || !this.objModalFieldsEl) return;
    const { cmd, schema, values, exprKeys } = state;
    const isPhysObj = cmd === 'PHYSBALL' || cmd === 'PHYSBOX';
    const isInfoOnly = Boolean(schema.infoOnly);

    if (this.objEditorModalEl) {
      this.objEditorModalEl.classList.toggle('is-info-only', isInfoOnly || schema.params.length === 0);
      this.objEditorModalEl.classList.toggle('show-info', this.objModalShowInfo);
    }
    if (this.objModalTitleEl) {
      this.objModalTitleEl.textContent = this._formatModalTitle(state);
    }
    if (this.objModalSubEl) {
      this.objModalSubEl.textContent = `${schema.title} — ${schema.desc}`;
    }
    if (this.objModalTopControlsEl) {
      const showEnable = state.isSingleStmt && !isInfoOnly;
      this.objModalTopControlsEl.classList.toggle('hidden', !isPhysObj && !showEnable);
    }
    if (this.btnObjModalBall) {
      const kindWrap = this.btnObjModalBall.parentElement;
      if (kindWrap) kindWrap.classList.toggle('hidden', !isPhysObj);
      this.btnObjModalBall.classList.toggle('active', cmd === 'PHYSBALL');
    }
    if (this.btnObjModalBox) {
      this.btnObjModalBox.classList.toggle('active', cmd === 'PHYSBOX');
    }
    if (this.objModalEnabledInput) {
      const enableWrap = this.objModalEnabledInput.parentElement;
      if (enableWrap) enableWrap.classList.toggle('hidden', !state.isSingleStmt || isInfoOnly);
      this.objModalEnabledInput.checked = Boolean(state.enabled);
    }
    if (this.btnObjModalSave) {
      this.btnObjModalSave.classList.toggle('hidden', isInfoOnly);
    }
    if (this.btnObjModalDelete) {
      this.btnObjModalDelete.classList.toggle('hidden', !isPhysObj);
    }
    if (this.objModalCodePreviewEl) {
      this.objModalCodePreviewEl.classList.toggle(
        'hidden',
        isInfoOnly && Boolean(state.parsed && state.parsed.isLabel)
      );
    }

    this.objModalFieldsEl.innerHTML = '';
    const frag = document.createDocumentFragment();

    if (schema.params.length === 0 || isInfoOnly) {
      const infoBox = document.createElement('div');
      infoBox.className = 'obj-modal-info';
      const descP = document.createElement('p');
      descP.textContent = schema.desc || '';
      infoBox.appendChild(descP);

      if (schema.syntax) {
        const syn = document.createElement('div');
        syn.className = 'obj-info-syntax';
        const lbl = document.createElement('span');
        lbl.textContent = 'Syntax';
        const codeEl = document.createElement('code');
        codeEl.textContent = schema.syntax;
        syn.appendChild(lbl);
        syn.appendChild(codeEl);
        infoBox.appendChild(syn);
      }
      if (schema.example) {
        const ex = document.createElement('div');
        ex.className = 'obj-info-example';
        const lbl = document.createElement('span');
        lbl.textContent = 'Exempel';
        const codeEl = document.createElement('code');
        codeEl.textContent = schema.example;
        ex.appendChild(lbl);
        ex.appendChild(codeEl);
        infoBox.appendChild(ex);
      }
      if (!isInfoOnly && schema.params.length === 0) {
        const note = document.createElement('p');
        note.textContent = 'Denna instruktion tar inga parametrar (du kan fortfarande tända/släcka raden ovan).';
        infoBox.appendChild(note);
      }
      frag.appendChild(infoBox);
    }

    if (schema.params.length > 0) {
      const colHdr = document.createElement('div');
      colHdr.className = 'obj-modal-cols-header';
      const cName = document.createElement('span');
      cName.textContent = 'Egenskap';
      const cValWrap = document.createElement('div');
      cValWrap.className = 'obj-cols-val-wrap';
      const cVal = document.createElement('span');
      cVal.textContent = 'Värde';
      const colInfoBtn = document.createElement('button');
      colInfoBtn.type = 'button';
      colInfoBtn.className = 'obj-cols-info-toggle';
      colInfoBtn.textContent = this.objModalShowInfo ? 'Info ▾' : '+ Info';
      colInfoBtn.title = this.objModalShowInfo
        ? 'Dölj infokolumnen för kompaktare vy'
        : 'Klicka för att visa infokolumnen';
      colInfoBtn.addEventListener('click', () => {
        this.setObjModalShowInfo(!this.objModalShowInfo, true);
      });
      cValWrap.appendChild(cVal);
      cValWrap.appendChild(colInfoBtn);
      colHdr.appendChild(cName);
      colHdr.appendChild(cValWrap);
      frag.appendChild(colHdr);
    }

    for (const field of schema.params) {
      const row = document.createElement('div');
      row.className = 'obj-modal-row';
      row.title = field.desc || '';

      const lbl = document.createElement('label');
      lbl.className = 'obj-modal-label';
      lbl.textContent = field.label;

      const ctrl = document.createElement('div');
      ctrl.className = 'obj-modal-ctrl';

      const isTextOrExpr = field.type === 'text' || exprKeys.has(field.key);
      const input = document.createElement('input');
      input.type = isTextOrExpr ? 'text' : 'number';
      if (!isTextOrExpr) {
        if (field.min !== undefined) input.min = String(field.min);
        if (field.max !== undefined) input.max = String(field.max);
        if (field.step !== undefined) input.step = String(field.step);
      }
      input.value = String(values[field.key] ?? field.defaultVal ?? 0);
      lbl.htmlFor = `objModalField_${field.key}`;
      input.id = `objModalField_${field.key}`;

      input.addEventListener('input', () => {
        if (field.type === 'text' || exprKeys.has(field.key)) {
          values[field.key] = input.value;
        } else {
          const val = Number(input.value);
          if (!Number.isFinite(val)) return;
          values[field.key] = field.type === 'angle' ? normalizeAngleDeg(val) : val;
          if (field.key === 'id' && this.objModalTitleEl) {
            this.objModalTitleEl.textContent = this._formatModalTitle(state);
          }
        }
        this.updateObjectModalPreview();
      });
      ctrl.appendChild(input);

      if (field.type !== 'text') {
        const fxBtn = document.createElement('button');
        fxBtn.type = 'button';
        fxBtn.className = 'btn btn-mini btn-toggle' + (exprKeys.has(field.key) ? ' active' : '');
        fxBtn.textContent = 'fx';
        fxBtn.title = 'Växla mellan fast tal och BASIC-uttryck/variabel';
        fxBtn.addEventListener('click', () => {
          if (exprKeys.has(field.key)) {
            const parsedNum = Number(values[field.key]);
            exprKeys.delete(field.key);
            values[field.key] = Number.isFinite(parsedNum) ? parsedNum : (field.defaultVal ?? 0);
          } else {
            exprKeys.add(field.key);
            values[field.key] = String(values[field.key] ?? field.defaultVal ?? 0);
          }
          this.renderObjectEditorModalFields();
        });
        ctrl.appendChild(fxBtn);
      }

      if (!exprKeys.has(field.key) && field.type === 'mass') {
        const toggleMassBtn = document.createElement('button');
        toggleMassBtn.type = 'button';
        toggleMassBtn.className = 'btn btn-mini';
        const syncMassBtn = () => {
          toggleMassBtn.textContent = Number(values[field.key]) <= 0 ? 'Fast (0)' : 'Rörlig (1)';
        };
        syncMassBtn();
        toggleMassBtn.addEventListener('click', () => {
          values[field.key] = Number(values[field.key]) <= 0 ? 1 : 0;
          input.value = String(values[field.key]);
          syncMassBtn();
          this.updateObjectModalPreview();
        });
        ctrl.appendChild(toggleMassBtn);
      } else if (!exprKeys.has(field.key) && field.type === 'angle') {
        for (const [txt, delta, isAbs] of [
          ['↺ -15°', -15, false],
          ['↻ +15°', 15, false],
          ['0°', 0, true],
        ]) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-mini';
          btn.textContent = txt;
          btn.addEventListener('click', () => {
            values[field.key] = normalizeAngleDeg(isAbs ? 0 : (Number(values[field.key]) || 0) + delta);
            input.value = String(values[field.key]);
            this.updateObjectModalPreview();
          });
          ctrl.appendChild(btn);
        }
      } else if (!exprKeys.has(field.key) && field.type === 'color') {
        const pal = document.createElement('div');
        pal.className = 'obj-modal-palette';
        for (let ci = 0; ci < GFX_PALETTE_HEX.length; ci++) {
          const sw = document.createElement('button');
          sw.type = 'button';
          sw.className =
            'obj-modal-swatch' + ((Math.trunc(Number(values[field.key]) || 0) & 15) === ci ? ' active' : '');
          sw.style.background = GFX_PALETTE_HEX[ci];
          sw.title = `Färg ${ci}`;
          sw.addEventListener('click', () => {
            values[field.key] = ci;
            input.value = String(ci);
            for (const el of pal.querySelectorAll('.obj-modal-swatch')) {
              el.classList.remove('active');
            }
            sw.classList.add('active');
            this.updateObjectModalPreview();
          });
          pal.appendChild(sw);
        }
        ctrl.appendChild(pal);
      } else if (!exprKeys.has(field.key) && field.type === 'bool01') {
        const toggleBoolBtn = document.createElement('button');
        toggleBoolBtn.type = 'button';
        toggleBoolBtn.className = 'btn btn-mini';
        const syncBoolBtn = () => {
          toggleBoolBtn.textContent = Number(values[field.key]) ? 'På (1)' : 'Av (0)';
        };
        syncBoolBtn();
        toggleBoolBtn.addEventListener('click', () => {
          values[field.key] = Number(values[field.key]) ? 0 : 1;
          input.value = String(values[field.key]);
          syncBoolBtn();
          this.updateObjectModalPreview();
        });
        ctrl.appendChild(toggleBoolBtn);
      }

      const descDiv = document.createElement('div');
      descDiv.className = 'obj-modal-desc';
      descDiv.textContent = field.desc || '';

      row.appendChild(lbl);
      row.appendChild(ctrl);
      row.appendChild(descDiv);
      frag.appendChild(row);
    }

    this.objModalFieldsEl.appendChild(frag);
    this.renderObjectEditorModalActivities();
    this.updateObjectModalPreview();
  }

  renderObjectEditorModalActivities() {
    if (!this.objModalActivitiesEl || !this.termEditor) return;
    const state = this._objModalState;
    const isPhysObj = state && (state.cmd === 'PHYSBALL' || state.cmd === 'PHYSBOX');
    this.objModalActivitiesEl.classList.toggle('hidden', !isPhysObj);
    if (!isPhysObj) {
      this.objModalActivitiesEl.innerHTML = '';
      return;
    }

    const objId = Math.trunc(Number(state.values.id) || 0);
    const acts = parseObjectActivitiesFromCode(this.termEditor.getText(), objId);
    this.objModalActivitiesEl.innerHTML = '';

    const hdr = document.createElement('div');
    hdr.className = 'obj-act-header';
    hdr.innerHTML = `<span>⚡ Aktiviteter (#${objId})</span><span>${acts.length} st</span>`;
    this.objModalActivitiesEl.appendChild(hdr);

    const listEl = document.createElement('div');
    listEl.className = 'obj-act-list';
    if (acts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'obj-act-empty';
      empty.textContent = 'Inga aktiviteter ännu — lägg till rörelse i en riktning, patrull eller rotation nedan.';
      listEl.appendChild(empty);
    } else {
      for (const act of acts) {
        const item = document.createElement('div');
        item.className = 'obj-act-item' + (act.enabled ? '' : ' is-off');
        const rowLbl = act.lineNum !== null ? `r.${act.lineNum}` : `r.#${act.lineIndex + 1}`;
        const labelSpan = document.createElement('span');
        labelSpan.textContent = `${act.summary} (${rowLbl})`;

        const btns = document.createElement('div');
        btns.className = 'obj-act-row';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-mini';
        editBtn.textContent = '⚙';
        editBtn.title = 'Redigera aktivitetens parametrar';
        editBtn.addEventListener('click', () => {
          this.openObjectEditorModal(act.lineIndex);
        });
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-mini btn-danger';
        delBtn.textContent = '✕';
        delBtn.title = 'Ta bort aktivitet från koden';
        delBtn.addEventListener('click', () => {
          const res = removeObjectActivityFromCode(this.termEditor.getText(), act.lineIndex);
          this.applyCodeEditAndSync(res.text, {
            runScene: true,
            flashMsg: `🗑 Tog bort aktivitet från objekt #${objId}`,
          });
          const refreshedObj = parsePhysicsObjectsFromCode(res.text).find((o) => o.id === objId);
          if (refreshedObj) {
            state.lineIndex = refreshedObj.lineIndex;
          }
          this.renderObjectEditorModalActivities();
        });
        btns.appendChild(editBtn);
        btns.appendChild(delBtn);

        item.appendChild(labelSpan);
        item.appendChild(btns);
        listEl.appendChild(item);
      }
    }
    this.objModalActivitiesEl.appendChild(listEl);

    // Add new activity form
    const form = document.createElement('div');
    form.className = 'obj-act-form';

    const row1 = document.createElement('div');
    row1.className = 'obj-act-row';
    const sel = document.createElement('select');
    sel.className = 'obj-act-select';
    for (const [val, txt] of [
      ['move', '→ Skjut iväg (PHYSMOVE)'],
      ['drive', '⇒ Konstant motor (PHYSDRIVE)'],
      ['patrol', '⇄ Patrull fram/tillbaka (PHYSDRIVE)'],
      ['spin', '↻ Kontinuerlig rotation (PHYSSPIN)'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = txt;
      sel.appendChild(opt);
    }
    row1.appendChild(sel);

    const row2 = document.createElement('div');
    row2.className = 'obj-act-row';

    const dirWrap = document.createElement('label');
    dirWrap.className = 'obj-act-num';
    dirWrap.textContent = 'Riktning (°) ';
    const dirInput = document.createElement('input');
    dirInput.type = 'number';
    dirInput.min = '-360';
    dirInput.max = '360';
    dirInput.step = '5';
    dirInput.value = '0';
    dirWrap.appendChild(dirInput);

    const spdWrap = document.createElement('label');
    spdWrap.className = 'obj-act-num';
    const spdLbl = document.createElement('span');
    spdLbl.textContent = 'Fart (px/s)';
    const spdInput = document.createElement('input');
    spdInput.type = 'number';
    spdInput.min = '-2000';
    spdInput.max = '2000';
    spdInput.step = '10';
    spdInput.value = '120';
    spdWrap.appendChild(spdLbl);
    spdWrap.appendChild(spdInput);

    const distWrap = document.createElement('label');
    distWrap.className = 'obj-act-num';
    distWrap.textContent = 'Sträcka (px) ';
    const distInput = document.createElement('input');
    distInput.type = 'number';
    distInput.min = '10';
    distInput.max = '640';
    distInput.step = '10';
    distInput.value = '80';
    distWrap.appendChild(distInput);

    row2.appendChild(dirWrap);
    row2.appendChild(spdWrap);
    row2.appendChild(distWrap);

    const compass = document.createElement('div');
    compass.className = 'obj-act-compass';
    for (const [lbl, deg] of [
      ['→ 0°', 0],
      ['↘ 45°', 45],
      ['↓ 90°', 90],
      ['← 180°', 180],
      ['↑ 270°', 270],
      ['↗ 315°', 315],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-mini';
      b.textContent = lbl;
      b.addEventListener('click', () => {
        dirInput.value = String(deg);
      });
      compass.appendChild(b);
    }

    const syncActKindUI = () => {
      const k = sel.value;
      const isSpin = k === 'spin';
      dirWrap.style.display = isSpin ? 'none' : '';
      compass.style.display = isSpin ? 'none' : '';
      distWrap.style.display = k === 'patrol' ? '' : 'none';
      spdLbl.textContent = isSpin ? '°/sek' : 'Fart (px/s)';
      if (isSpin && spdInput.value === '120') spdInput.value = '90';
      if (!isSpin && spdInput.value === '90' && k === 'move') spdInput.value = '120';
    };
    sel.addEventListener('change', syncActKindUI);
    syncActKindUI();

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn-mini btn-accent';
    addBtn.textContent = '⚡ + Lägg till aktivitet';
    addBtn.addEventListener('click', () => {
      const k = sel.value;
      const payload =
        k === 'spin'
          ? { id: objId, cmd: 'PHYSSPIN', degPerSec: Number(spdInput.value) || 90 }
          : k === 'drive'
            ? { id: objId, cmd: 'PHYSDRIVE', dirDeg: Number(dirInput.value) || 0, speed: Number(spdInput.value) || 80, dist: 0 }
            : k === 'patrol'
              ? { id: objId, cmd: 'PHYSDRIVE', dirDeg: Number(dirInput.value) || 0, speed: Number(spdInput.value) || 80, dist: Number(distInput.value) || 80 }
              : { id: objId, cmd: 'PHYSMOVE', dirDeg: Number(dirInput.value) || 0, speed: Number(spdInput.value) || 120 };
      const ins = insertObjectActivityIntoCode(this.termEditor.getText(), state.lineIndex, payload);
      this.applyCodeEditAndSync(ins.text, {
        cursorRow: ins.lineIndex,
        cursorCol: 0,
        runScene: true,
        flashMsg: `⚡ Lade till aktivitet på objekt #${objId}`,
      });
      const refreshedObj = parsePhysicsObjectsFromCode(ins.text).find((o) => o.id === objId);
      if (refreshedObj) {
        state.lineIndex = refreshedObj.lineIndex;
      }
      this.renderObjectEditorModalActivities();
    });

    row1.appendChild(addBtn);
    form.appendChild(row1);
    form.appendChild(row2);
    form.appendChild(compass);
    this.objModalActivitiesEl.appendChild(form);
  }

  saveObjectEditorModal() {
    const state = this._objModalState;
    if (!state || !this.termEditor) return;
    const lineIndex = state.lineIndex;
    const cmd = state.cmd;
    const hasId = state.schema.params.some((p) => p.key === 'id') && state.values.id !== undefined;
    const idLabel = hasId ? ` ${state.values.id}` : '';
    const res = updateCommandInCode(
      this.termEditor.getText(),
      lineIndex,
      state.parsed,
      state.values,
      {
        enabled: state.enabled,
        nextCmd: cmd,
        exprKeys: state.exprKeys,
      }
    );
    this.closeObjectEditorModal();
    if (cmd === 'PHYSBALL' || cmd === 'PHYSBOX') {
      this.selectedObjLineIndex = lineIndex;
    }
    this.applyCodeEditAndSync(res.text, {
      cursorRow: lineIndex,
      cursorCol: 0,
      runScene: true,
      flashMsg: `⚙ Sparade ${cmd}${idLabel}`,
    });
  }

  clearOverlayCanvas() {
    if (!this.gfxOverlayCtx || !this.gfxOverlayCanvas) return;
    this.gfxOverlayCtx.clearRect(0, 0, this.gfxOverlayCanvas.width, this.gfxOverlayCanvas.height);
  }

  syncGfxCanvasResolution(w, h) {
    const cw = Math.max(64, Math.min(640, Math.trunc(Number(w) || 320)));
    const ch = Math.max(64, Math.min(400, Math.trunc(Number(h) || 200)));
    if (this.gfxCanvas && (this.gfxCanvas.width !== cw || this.gfxCanvas.height !== ch)) {
      this.gfxCanvas.width = cw;
      this.gfxCanvas.height = ch;
      this.gfxImageData = null;
    }
    if (this.gfxOverlayCanvas && (this.gfxOverlayCanvas.width !== cw || this.gfxOverlayCanvas.height !== ch)) {
      this.gfxOverlayCanvas.width = cw;
      this.gfxOverlayCanvas.height = ch;
    }
    if (this.consoleScreenWrap) {
      this.consoleScreenWrap.style.aspectRatio = `${cw} / ${ch}`;
    }
    if (this.consoleTitleEl) {
      this.consoleTitleEl.textContent = `KONSOL ${cw}×${ch} · 16 FÄRGER`;
    }
  }

  syncGfxResSelectUI(w, h) {
    if (!this.gfxResSelect) return;
    const key = `${w}x${h}`;
    const existingCustom = this.gfxResSelect.querySelector('option[data-custom="1"]');
    const hasPreset = Array.from(this.gfxResSelect.options).some(
      (opt) => opt.dataset.custom !== '1' && opt.value === key
    );
    if (hasPreset) {
      if (existingCustom) existingCustom.remove();
      this.gfxResSelect.value = key;
    } else {
      const opt = existingCustom || document.createElement('option');
      opt.dataset.custom = '1';
      opt.value = key;
      opt.textContent = `${w}×${h} (Anpassad)`;
      if (!existingCustom) this.gfxResSelect.appendChild(opt);
      this.gfxResSelect.value = key;
    }
  }

  canvasPointFromMouseEvent(e) {
    const w = (this.gfxCanvas && this.gfxCanvas.width) || 320;
    const h = (this.gfxCanvas && this.gfxCanvas.height) || 200;
    if (!this.gfxCanvas) return { x: Math.floor(w / 2), y: Math.floor(h / 2) };
    const rect = this.gfxCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: Math.floor(w / 2), y: Math.floor(h / 2) };
    const x = Math.max(0, Math.min(w - 1, Math.round(((e.clientX - rect.left) / rect.width) * w)));
    const y = Math.max(0, Math.min(h - 1, Math.round(((e.clientY - rect.top) / rect.height) * h)));
    return { x, y };
  }

  drawOverlayPreview(drag) {
    this.clearOverlayCanvas();
    if (!drag || !this.gfxOverlayCtx) return;
    const ctx = this.gfxOverlayCtx;
    const hex = GFX_PALETTE_HEX[this.consoleDrawColor] || '#ffec27';
    ctx.save();
    ctx.strokeStyle = hex;
    ctx.fillStyle = hex + '55';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    if (drag.tool === 'ball') {
      const dx = drag.x1 - drag.x0;
      const dy = drag.y1 - drag.y0;
      const r = Math.max(5, Math.min(60, Math.round(Math.hypot(dx, dy))));
      ctx.beginPath();
      ctx.arc(drag.x0, drag.y0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const x = Math.min(drag.x0, drag.x1);
      const y = Math.min(drag.y0, drag.y1);
      const w = Math.max(8, Math.abs(drag.x1 - drag.x0));
      const h = Math.max(8, Math.abs(drag.y1 - drag.y0));
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
    ctx.restore();
  }

  applyCodeEditAndSync(nextText, { cursorRow = null, cursorCol = 0, runScene = true, flashMsg = '' } = {}) {
    this.termEditor.loadText(nextText);
    if (cursorRow !== null && cursorRow >= 0) {
      this.termEditor.setCursor(cursorRow, cursorCol);
    }
    this.termEditor.dirty = true;
    this.editConfirmDiscard = false;
    this.editFlashMsg = flashMsg;
    this.editFlashWarn = false;
    this.renderEditMode();
    if (runScene && this.workspaceMode !== 'terminal') {
      this.saveEditMode(true);
    } else {
      this.scheduleEditorHotReload();
    }
  }

  renderConsoleObjects() {
    if (!this.consoleObjectsEl || !this.termEditor) return;
    const codeText = this.termEditor.getText();
    if (this.physModeSelect) {
      this.physModeSelect.value = String(getPhysicsModeFromCode(codeText));
    }
    const res = getGfxResolutionFromCode(codeText);
    this.syncGfxResSelectUI(res.w, res.h);
    const objects = parsePhysicsObjectsFromCode(codeText);
    this.consoleObjectsEl.innerHTML = '';
    const selectedObj = objects.find((o) => o.lineIndex === this.selectedObjLineIndex) || null;
    if (!selectedObj) this.selectedObjLineIndex = -1;
    if (this.consoleDrawTool === 'select' && !this._editGizmoDrag) {
      this.drawSelectionGizmo(selectedObj);
    }

    if (objects.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'console-objects-empty';
      empty.textContent = 'Inga PHYSBALL/PHYSBOX-rader i koden ännu — välj ● Boll, ■ Låda eller ▬ Vägg och rita på skärmen.';
      this.consoleObjectsEl.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    const activeActIds = new Set(
      parseObjectActivitiesFromCode(this.termEditor.getText())
        .filter((a) => a.enabled)
        .map((a) => a.id)
    );
    for (const obj of objects) {
      const isSelected = obj.lineIndex === this.selectedObjLineIndex;
      const chip = document.createElement('div');
      chip.className =
        'console-obj-chip' + (obj.enabled ? '' : ' is-off') + (isSelected ? ' selected' : '');

      const labelBtn = document.createElement('button');
      labelBtn.type = 'button';
      labelBtn.className = 'console-obj-label';
      const rowLabel = obj.lineNum !== null ? obj.lineNum : `#${obj.lineIndex + 1}`;
      labelBtn.title = `Rad ${rowLabel}: markera objekt #${obj.id} för redigering/rotation`;
      const dot = document.createElement('span');
      dot.className = 'console-swatch-dot';
      dot.style.background = GFX_PALETTE_HEX[obj.color & 15] || '#fff';
      const txt = document.createElement('span');
      const kindIcon = obj.kind === 'ball' ? '●' : (obj.isStatic ? '▬' : '■');
      const angTxt = obj.angle ? ` ${obj.angle}°` : '';
      const actBadge = activeActIds.has(obj.id) ? ' ⚡' : '';
      txt.textContent = `${kindIcon} #${obj.id}${angTxt}${actBadge} (r.${rowLabel})`;
      labelBtn.appendChild(dot);
      labelBtn.appendChild(txt);
      labelBtn.addEventListener('click', () => {
        this.selectedObjLineIndex = obj.lineIndex;
        if (this.consoleDrawTool === 'play') {
          this.setConsoleDrawTool('select');
        }
        this.selectPhysicsObject(obj.lineIndex, { focusEditor: false });
        this.openObjectEditorModal(obj.lineIndex);
      });

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'console-obj-toggle' + (obj.enabled ? ' on' : '');
      toggleBtn.textContent = obj.enabled ? 'På' : 'Av';
      toggleBtn.title = obj.enabled ? 'Släck objekt (REM [OFF] i kod)' : 'Tänd objekt igen';
      toggleBtn.addEventListener('click', () => {
        const res = togglePhysicsObjectInCode(this.termEditor.getText(), obj.lineIndex);
        this.applyCodeEditAndSync(res.text, {
          cursorRow: obj.lineIndex,
          cursorCol: 0,
          runScene: true,
          flashMsg: `${res.enabled ? '💡 Tände' : '○ Släckte'} objekt #${obj.id}`,
        });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'console-obj-del';
      delBtn.textContent = '✕';
      delBtn.title = `Ta bort objekt #${obj.id} från koden`;
      delBtn.addEventListener('click', () => {
        const res = removePhysicsObjectFromCode(this.termEditor.getText(), obj.lineIndex);
        this.applyCodeEditAndSync(res.text, {
          cursorRow: Math.max(0, obj.lineIndex - 1),
          cursorCol: 0,
          runScene: true,
          flashMsg: `Tog bort objekt #${obj.id}`,
        });
      });

      chip.appendChild(labelBtn);
      chip.appendChild(toggleBtn);
      chip.appendChild(delBtn);
      frag.appendChild(chip);
    }
    this.consoleObjectsEl.appendChild(frag);
  }

  blitGfxCanvas() {
    if (!this.wasm || !this.gfxCanvas || !this.gfxCtx) return;
    if (typeof this.wasm.getGfxBufPtr !== 'function') return;
    const w = typeof this.wasm.getGfxWidth === 'function' ? this.wasm.getGfxWidth() : 320;
    const h = typeof this.wasm.getGfxHeight === 'function' ? this.wasm.getGfxHeight() : 200;
    const sizeChanged = this.gfxCanvas.width !== w || this.gfxCanvas.height !== h;
    if (sizeChanged) {
      this.syncGfxCanvasResolution(w, h);
    }
    const dirty = typeof this.wasm.isGfxDirty === 'function' ? this.wasm.isGfxDirty() !== 0 : true;
    if (!sizeChanged && !dirty && this.gfxImageData) {
      return;
    }
    const ptr = this.wasm.getGfxBufPtr();
    if (!this.gfxImageData || this.gfxImageData.width !== w || this.gfxImageData.height !== h) {
      this.gfxImageData = this.gfxCtx.createImageData(w, h);
    }
    const src = new Uint8ClampedArray(this.memory.buffer, ptr, w * h * 4);
    this.gfxImageData.data.set(src);
    this.gfxCtx.putImageData(this.gfxImageData, 0, 0);
    if (this.consoleDrawTool === 'select' && this.selectedObjLineIndex >= 0 && !this._editGizmoDrag) {
      const liveSel = this.getSelectedPhysicsObject();
      if (liveSel) {
        this.drawSelectionGizmo(liveSel);
      }
    }
  }

  applySavedPrefs() {
    const theme = localStorage.getItem('basic_theme') || 'vt100-green';
    document.documentElement.setAttribute('data-theme', theme);
    this.themeSelect.value = theme;

    const crt = localStorage.getItem('basic_crt') || 'on';
    document.documentElement.setAttribute('data-crt', crt);
    this.btnCrt.classList.toggle('active', crt === 'on');

    const sound = localStorage.getItem('basic_sound') || 'on';
    this.bell.enabled = sound === 'on';
    this.btnSound.classList.toggle('active', this.bell.enabled);

    this.setTermColsSelectValue(this.termCols);
    this.btnFontAuto.classList.toggle('active', this.fontAuto);
    this.setAutocompleteEnabled(this.autocompleteEnabled);
    this.applySplitPercent(this.splitLeftPct, false);
    this.applyFilesPercent(this.filesLeftPct, false);
    this.setObjModalShowInfo(this.objModalShowInfo, false);
    this.setEditorHotReload(this.editorHotReload, false);
    this.setFontSize(this.fontSize);
  }

  applySplitPercent(pct, persist = true) {
    this.splitLeftPct = clampSplitPercent(pct);
    document.documentElement.style.setProperty('--split-left', `${this.splitLeftPct}%`);
    if (persist) {
      localStorage.setItem('basic_split_left', String(this.splitLeftPct));
    }
  }

  applyFilesPercent(pct, persist = true) {
    const n = Number(pct);
    this.filesLeftPct = Number.isFinite(n) ? Math.max(18, Math.min(55, Math.round(n))) : 28;
    document.documentElement.style.setProperty('--files-left', `${this.filesLeftPct}%`);
    if (persist) {
      localStorage.setItem('basic_files_left_pct', String(this.filesLeftPct));
    }
  }

  setAutocompleteEnabled(enabled) {
    this.autocompleteEnabled = Boolean(enabled);
    localStorage.setItem('basic_autocomplete', this.autocompleteEnabled ? 'on' : 'off');
    if (this.btnAutocomplete) {
      this.btnAutocomplete.classList.toggle('active', this.autocompleteEnabled);
      this.btnAutocomplete.textContent = this.autocompleteEnabled
        ? 'Autocomplete: PÅ'
        : 'Autocomplete';
    }
    this.acDismissed = false;
    this.acIndex = 0;
    this.renderInputLine();
  }

  measureCharWidthRatio() {
    const cs = this.screenEl ? getComputedStyle(this.screenEl) : null;
    const fontFamily = (cs && cs.fontFamily) || 'monospace';
    if (this._cachedCharRatioFont === fontFamily && this._cachedCharRatio > 0) {
      return this._cachedCharRatio;
    }
    if (!this._measureCanvas) {
      this._measureCanvas = document.createElement('canvas');
    }
    const ctx = this._measureCanvas.getContext('2d');
    if (!ctx) return 0.6;
    ctx.font = `20px ${fontFamily}`;
    const width = ctx.measureText('M'.repeat(80)).width;
    if (!Number.isFinite(width) || width <= 0) return 0.6;
    this._cachedCharRatioFont = fontFamily;
    this._cachedCharRatio = width / (80 * 20);
    return this._cachedCharRatio;
  }

  setTermColsSelectValue(cols) {
    if (!this.colsSelect) return;
    const strVal = String(cols);
    const hasPreset = Array.from(this.colsSelect.options).some(
      (opt) => opt.value === strVal && opt.dataset.custom !== 'true'
    );
    let customOpt = this.colsSelect.querySelector('option[data-custom="true"]');
    if (hasPreset) {
      if (customOpt) customOpt.remove();
      this.colsSelect.value = strVal;
    } else {
      if (!customOpt) {
        customOpt = document.createElement('option');
        customOpt.dataset.custom = 'true';
        this.colsSelect.appendChild(customOpt);
      }
      customOpt.value = strVal;
      customOpt.textContent = `${strVal} kol (anpassad)`;
      this.colsSelect.value = strVal;
    }
  }

  setTermCols(cols) {
    this.termCols = clampTermCols(cols);
    localStorage.setItem('basic_term_cols', String(this.termCols));
    this.setTermColsSelectValue(this.termCols);
    this.syncTerminalGeometry();
  }

  syncTerminalGeometry() {
    const viewportWidth =
      (this.scrollEl && this.scrollEl.clientWidth) || window.innerWidth || 800;
    const viewportHeight =
      (this.scrollEl && this.scrollEl.clientHeight) || window.innerHeight || 600;
    const geom = computeTerminalGeometry({
      viewportWidth,
      viewportHeight,
      cols: this.termCols,
      charWidthRatio: this.measureCharWidthRatio(),
      manualFontPx: this.fontAuto ? null : this.fontSize,
    });

    this.termRows = geom.rows;
    this.renderedFontSize = geom.fontSize;
    document.documentElement.style.setProperty('--term-cols', String(geom.cols));
    document.documentElement.style.setProperty('--term-font-size', `${geom.fontSize}px`);
    if (this.gridPill) {
      this.gridPill.textContent = `${geom.cols}×${geom.rows}`;
      this.gridPill.title = geom.overflowsWidth
        ? `${geom.cols} kolumner × ${geom.rows} synliga rader (horisontell rullning aktiv)`
        : `${geom.cols} kolumner × ${geom.rows} synliga rader (${geom.fontSize}px)`;
    }
    if (this.wasm && typeof this.wasm.setTerminalSize === 'function') {
      this.wasm.setTerminalSize(geom.cols, geom.rows);
    }
  }

  setFontSize(px) {
    this.fontSize = Math.max(8, Math.min(28, px));
    document.documentElement.style.setProperty('--term-font-size', `${this.fontSize}px`);
    localStorage.setItem('basic_font_size', String(this.fontSize));
  }

  async start() {
    await Promise.all([this.loadWasm(), this.loadManifest()]);
    this.syncTerminalGeometry();
    this.printBanner();
    this.showReadyPrompt();
    this.connectDevHotReload();
    this.stageEl.focus();
  }

  async loadWasm() {
    const imports = {
      env: {
        abort: (msg, file, line, col) => {
          this.appendOutput(`\n?WASM ABORT (${line}:${col})\n`);
        },
        hostRandom: () => Math.random(),
        hostTimeMs: () => Date.now(),
        hostBell: () => this.bell.ring(),
      },
    };

    let result;
    if (typeof WebAssembly.instantiateStreaming === 'function') {
      try {
        result = await WebAssembly.instantiateStreaming(fetch('./basic.wasm'), imports);
      } catch {
        const buf = await (await fetch('./basic.wasm')).arrayBuffer();
        result = await WebAssembly.instantiate(buf, imports);
      }
    } else {
      const buf = await (await fetch('./basic.wasm')).arrayBuffer();
      result = await WebAssembly.instantiate(buf, imports);
    }

    this.wasm = result.instance.exports;
    this.memory = this.wasm.memory;
    this.wasm.init();
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    this.wasm.setSeed(seed);
  }

  getEntryUrl(entry) {
    if (!entry) return '';
    if (entry.path) return entry.path;
    const baseDir = entry.library === 'examples' ? './examples' : './games';
    return `${baseDir}/${entry.filename}`;
  }

  async fetchManifestList(url, defaultLibrary) {
    try {
      const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return [];
      const items = await res.json();
      if (!Array.isArray(items)) return [];
      return items.map((item) => ({
        ...item,
        library: item.library || defaultLibrary,
        path: item.path || `${defaultLibrary === 'examples' ? './examples' : './games'}/${item.filename}`,
      }));
    } catch {
      return [];
    }
  }

  async loadManifest() {
    const [classic, examples] = await Promise.all([
      this.fetchManifestList('./games/manifest.json', 'classic'),
      this.fetchManifestList('./examples/manifest.json', 'examples'),
    ]);
    this.classicManifest = classic;
    this.examplesManifest = examples;
    this.manifest = [...classic, ...examples];
    if (this.gameCountBadge) {
      this.gameCountBadge.textContent = String(classic.length);
    }
    if (this.exampleCountBadge) {
      this.exampleCountBadge.textContent = String(examples.length);
    }
    this.renderLibrary(this.librarySearch ? this.librarySearch.value : '');
  }

  printBanner() {
    this.appendOutput(
      'DEC BASIC-PLUS / EDUSYSTEM WEBASSEMBLY VM\n' +
      `101 BASIC COMPUTER GAMES (1975): ${this.classicManifest.length} KLASSIKER · NYA EXEMPEL: ${this.examplesManifest.length}\n` +
      'SKRIV "CATALOG" / "CATALOG NYA", "OLD <NAMN>" + "RUN" ELLER ÖPPNA BIBLIOTEK.\n' +
      'TRYCK F2 FÖR REDIGERING, F3 FÖR SPLIT-LÄGE, ALT+ENTER / F11 FÖR HELSKÄRM.\n' +
      'SKRIV "WIDTH 72|80|132" FÖR BREDD, CTRL+C FÖR ATT AVBRYTA.\n\n'
    );
  }

  writeInBuf(str) {
    const bytes = this.encoder.encode(str);
    const cap = this.wasm.getInBufCap();
    const len = Math.min(bytes.length, cap);
    const ptr = this.wasm.getInBufPtr();
    new Uint8Array(this.memory.buffer, ptr, len).set(bytes.subarray(0, len));
    return len;
  }

  drainWasmOut() {
    if (this.wasm.getScreenClearedFlag() !== 0) {
      this.clearTerminalScreen();
    }
    this.blitGfxCanvas();
    const len = this.wasm.getOutBufLen();
    if (len <= 0) return '';
    const ptr = this.wasm.getOutBufPtr();
    const copy = new Uint8Array(this.memory.buffer, ptr, len).slice();
    this.wasm.clearOutBuf();
    return this.decoder.decode(copy);
  }

  exportWasmProgram() {
    const len = this.wasm.exportProgramSource();
    if (len <= 0) return '';
    const ptr = this.wasm.getOutBufPtr();
    const copy = new Uint8Array(this.memory.buffer, ptr, len).slice();
    this.wasm.clearOutBuf();
    return this.decoder.decode(copy);
  }

  getChainTarget() {
    const len = this.wasm.getChainTargetLen();
    if (len <= 0) return '';
    const ptr = this.wasm.getOutBufPtr();
    const copy = new Uint8Array(this.memory.buffer, ptr, len).slice();
    this.wasm.clearOutBuf();
    return this.decoder.decode(copy);
  }

  appendOutput(text) {
    if (!text) return;
    this.termText += text;
    if (this.termText.length > MAX_TERM_CHARS) {
      this.termText = this.termText.slice(this.termText.length - MAX_TERM_CHARS);
    }
    this.outputEl.textContent = this.termText;
    if (this.consoleLogEl) {
      this.consoleLogEl.textContent = this.termText.split('\n').slice(-6).join('\n');
      this.consoleLogEl.scrollTop = this.consoleLogEl.scrollHeight;
    }
    this.scrollToBottom();
  }

  clearTerminalScreen() {
    this.termText = '';
    this.outputEl.textContent = '';
    if (this.consoleLogEl) {
      this.consoleLogEl.textContent = '';
    }
  }

  scrollToBottom() {
    if (this._scrollPending || !this.scrollEl) return;
    this._scrollPending = true;
    requestAnimationFrame(() => {
      this._scrollPending = false;
      if (this.scrollEl) {
        this.scrollEl.scrollTop = this.scrollEl.scrollHeight;
      }
    });
  }

  renderInputLine() {
    const active = this.promptVisible || (this.wasm && this.wasm.getStatus() === STATUS.NEED_INPUT);
    this.promptLineEl.style.display = active ? 'inline' : 'none';
    if (!active) {
      this.updateAutocomplete();
      return;
    }
    const before = this.inputLine.slice(0, this.cursorPos);
    const under = this.cursorPos < this.inputLine.length ? this.inputLine[this.cursorPos] : '\u00a0';
    const after = this.cursorPos < this.inputLine.length ? this.inputLine.slice(this.cursorPos + 1) : '';
    this.inputBeforeEl.textContent = before;
    this.cursorBlockEl.textContent = under;
    this.inputAfterEl.textContent = after;
    this.updateAutocomplete();
    this.scrollToBottom();
  }

  updateAutocomplete() {
    if (!this.autocompleteGhostEl || !this.autocompleteBoxEl) return;
    const isPromptRepl =
      this.autocompleteEnabled &&
      this.promptVisible &&
      (!this.wasm || this.wasm.getStatus() !== STATUS.NEED_INPUT) &&
      !this.acDismissed;

    this.acSuggestions = isPromptRepl
      ? getAutocompleteSuggestions(this.inputLine, this.manifest)
      : [];

    if (this.acIndex >= this.acSuggestions.length) {
      this.acIndex = 0;
    }
    if (this.acIndex < 0) {
      this.acIndex = 0;
    }

    const activeSug = this.acSuggestions[this.acIndex] || null;
    if (
      activeSug &&
      this.cursorPos === this.inputLine.length &&
      this.inputLine.length > 0 &&
      activeSug.value.toUpperCase().startsWith(this.inputLine.toUpperCase()) &&
      activeSug.value.length > this.inputLine.length
    ) {
      this.autocompleteGhostEl.textContent = activeSug.value.slice(this.inputLine.length);
    } else {
      this.autocompleteGhostEl.textContent = '';
    }

    if (this.acSuggestions.length === 0) {
      if (this._lastAcRenderKey !== '') {
        this._lastAcRenderKey = '';
        this.autocompleteBoxEl.classList.add('hidden');
        this.autocompleteBoxEl.innerHTML = '';
      }
      return;
    }

    const maxVisible = 8;
    const start = Math.max(0, Math.min(this.acIndex - 3, this.acSuggestions.length - maxVisible));
    const end = Math.min(this.acSuggestions.length, start + maxVisible);
    const renderKey = `${start}:${end}:${this.acIndex}:${this.acSuggestions
      .slice(start, end)
      .map((s) => s.value)
      .join('|')}:${this.acSuggestions.length}`;
    if (renderKey === this._lastAcRenderKey) {
      return;
    }
    this._lastAcRenderKey = renderKey;

    this.autocompleteBoxEl.classList.remove('hidden');
    this.autocompleteBoxEl.innerHTML = '';

    const listEl = document.createElement('div');
    listEl.className = 'autocomplete-items';

    for (let i = start; i < end; i++) {
      const sug = this.acSuggestions[i];
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'autocomplete-item' + (i === this.acIndex ? ' active' : '');
      itemBtn.setAttribute('role', 'option');
      itemBtn.setAttribute('aria-selected', String(i === this.acIndex));

      const labelEl = document.createElement('span');
      labelEl.className = 'autocomplete-item-label';
      labelEl.textContent = sug.label;

      const detailEl = document.createElement('span');
      detailEl.className = 'autocomplete-item-detail';
      detailEl.textContent = sug.detail || '';

      itemBtn.appendChild(labelEl);
      itemBtn.appendChild(detailEl);
      itemBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.applyAutocompleteValue(sug.value);
      });
      listEl.appendChild(itemBtn);
    }

    const hintEl = document.createElement('div');
    hintEl.className = 'autocomplete-hint';
    const totalSuffix =
      this.acSuggestions.length > maxVisible ? ` · ${this.acSuggestions.length} träffar` : '';
    hintEl.textContent = `Tab: komplettera · ↑/↓: välj · →: acceptera · Esc: stäng${totalSuffix}`;

    this.autocompleteBoxEl.appendChild(listEl);
    this.autocompleteBoxEl.appendChild(hintEl);
  }

  applyAutocompleteValue(val) {
    this.inputLine = val;
    this.cursorPos = val.length;
    this.acDismissed = false;
    this.acIndex = 0;
    this.renderInputLine();
    this.stageEl.focus();
  }

  showReadyPrompt() {
    if (this.termText.length > 0 && !this.termText.endsWith('\n')) {
      this.appendOutput('\n');
    }
    this.appendOutput('READY\n');
    this.promptVisible = true;
    this.inputLine = '';
    this.cursorPos = 0;
    this.updateStatusBadge();
    this.renderInputLine();
  }

  updateStatusBadge() {
    if (!this.wasm) return;
    if (this.workspaceMode === 'edit') {
      this.statusPill.className = 'status-pill status-edit';
      this.statusPill.textContent = 'EDIT';
      return;
    }
    const st = this.wasm.getStatus();
    this.statusPill.className = 'status-pill';
    if (st === STATUS.RUNNING || st === STATUS.SLEEPING) {
      this.statusPill.textContent = 'RUNNING';
      this.statusPill.classList.add('status-running');
    } else if (st === STATUS.NEED_INPUT) {
      this.statusPill.textContent = 'INPUT';
      this.statusPill.classList.add('status-input');
    } else if (st === STATUS.STOPPED) {
      this.statusPill.textContent = 'STOPPED';
    } else if (st === STATUS.ERROR) {
      this.statusPill.textContent = 'ERROR';
    } else {
      this.statusPill.textContent = 'READY';
    }
  }

  cancelTimers() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.sleepTimer) {
      clearTimeout(this.sleepTimer);
      this.sleepTimer = 0;
    }
  }

  scheduleExecution() {
    this.cancelTimers();
    const st = this.wasm.getStatus();
    this.updateStatusBadge();

    if (st === STATUS.RUNNING) {
      this.promptVisible = false;
      this.renderInputLine();
      this.rafId = requestAnimationFrame(() => this.runFrame());
      return;
    }

    if (st === STATUS.SLEEPING) {
      this.promptVisible = false;
      this.renderInputLine();
      const ms = Math.max(10, Math.min(2500, this.wasm.getSleepMs() || 200));
      this.sleepTimer = setTimeout(() => {
        this.sleepTimer = 0;
        this.wasm.contRun();
        const out = this.drainWasmOut();
        if (out) this.appendOutput(out);
        this.scheduleExecution();
      }, ms);
      return;
    }

    if (st === STATUS.NEED_INPUT) {
      this.promptVisible = false;
      this.inputLine = '';
      this.cursorPos = 0;
      this.renderInputLine();
      if (!this.isEditorFocused()) {
        if (this.workspaceMode === 'console' && this.consoleStageEl) {
          this.consoleStageEl.focus();
        } else {
          this.stageEl.focus();
        }
      }
      return;
    }

    if (st === STATUS.HALTED) {
      const chain = this.getChainTarget();
      if (chain) {
        this.handleChain(chain);
        return;
      }
      this.showReadyPrompt();
      return;
    }

    // IDLE, STOPPED, ERROR
    this.showReadyPrompt();
  }

  runFrame() {
    this.rafId = 0;
    const st = this.wasm.step(2000);
    const out = this.drainWasmOut();
    if (out) this.appendOutput(out);
    if (st === STATUS.RUNNING) {
      this.rafId = requestAnimationFrame(() => this.runFrame());
      this.updateStatusBadge();
    } else {
      this.scheduleExecution();
    }
  }

  async handleChain(targetName) {
    const clean = targetName.trim().toLowerCase().replace(/\.bas$/i, '');
    const entry = this.manifest.find((m) => m.id === clean);
    if (!entry) {
      this.showReadyPrompt();
      return;
    }
    try {
      const res = await fetch(`${this.getEntryUrl(entry)}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) {
        this.showReadyPrompt();
        return;
      }
      const src = await res.text();
      this.currentGame = entry;
      const len = this.writeInBuf(src);
      this.wasm.loadProgram(len);
      this.syncEditorFromWasm();
      this.wasm.startRun(-1);
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      this.scheduleExecution();
    } catch {
      this.showReadyPrompt();
    }
  }

  syncEditorFromWasm() {
    const src = this.exportWasmProgram();
    this.codeEditor.value = src;
    if (this.currentGame) {
      this.editorFileLabel.textContent = `${this.currentGame.title} (${this.currentGame.filename})`;
    } else {
      const n = this.wasm ? this.wasm.getLineCount() : 0;
      this.editorFileLabel.textContent = n > 0 ? `${n} rader i minnet` : 'Inget program inläst';
    }
  }

  persistWorkspaceFS() {
    if (this.localDirHandle) return;
    try {
      localStorage.setItem(WORKSPACE_FS_STORAGE_KEY, serializeWorkspaceFS(this.workspaceFS));
    } catch {
      // Ignore quota errors
    }
  }

  getActiveWorkspaceFile() {
    const id = this.workspaceFS && this.workspaceFS.activeFileId;
    const node = id && this.workspaceFS.nodes ? this.workspaceFS.nodes[id] : null;
    return node && node.type === 'file' ? node : null;
  }

  getSelectedWorkspaceFolderId() {
    const id = this.workspaceFS && this.workspaceFS.selectedFolderId;
    const node = id && this.workspaceFS.nodes ? this.workspaceFS.nodes[id] : null;
    return node && node.type === 'folder' ? id : 'root';
  }

  cancelFilesAutoSaveTimer() {
    if (this.filesAutoSaveTimer) {
      clearTimeout(this.filesAutoSaveTimer);
      this.filesAutoSaveTimer = 0;
    }
  }

  scheduleFilesAutoSave() {
    if (this.workspaceMode !== 'files' || this.localDirHandle) return;
    this.cancelFilesAutoSaveTimer();
    this.filesAutoSaveTimer = setTimeout(() => {
      this.filesAutoSaveTimer = 0;
      const f = this.getActiveWorkspaceFile();
      if (!f || this.workspaceMode !== 'files') return;
      const nextText = this.termEditor.getText();
      if (f.content !== nextText) {
        const res = updateFileContent(this.workspaceFS, f.id, nextText);
        this.workspaceFS = res.state;
        this.persistWorkspaceFS();
      }
    }, 600);
  }

  syncFilesEditorToolbar() {
    const inFiles = this.workspaceMode === 'files';
    const activeFile = inFiles ? this.getActiveWorkspaceFile() : null;
    const isBas = Boolean(activeFile && isBasicFileName(activeFile.name));
    if (this.termEditorBadge) {
      this.termEditorBadge.textContent = inFiles ? (isBas ? 'BAS' : 'TEXT') : 'EDIT';
    }
    if (this.btnTermEditRun) this.btnTermEditRun.classList.toggle('hidden', inFiles);
    if (this.btnTermEditHotReload) this.btnTermEditHotReload.classList.toggle('hidden', inFiles);
    if (this.btnTermEditToggleSplit) this.btnTermEditToggleSplit.classList.toggle('hidden', inFiles);
    if (this.btnTermEditRunBasic) this.btnTermEditRunBasic.classList.toggle('hidden', !(inFiles && isBas));
    if (this.btnTermEditDownload) this.btnTermEditDownload.classList.toggle('hidden', !(inFiles && activeFile));
    if (this.filesSourceBadge) {
      this.filesSourceBadge.textContent = this.localDirHandle ? `📂 ${this.localDirHandle.name}` : 'Webbläsare';
      this.filesSourceBadge.classList.toggle('is-local', Boolean(this.localDirHandle));
    }
    if (this.btnFilesMountLocal) {
      this.btnFilesMountLocal.textContent = this.localDirHandle ? '✕ Stäng lokal mapp' : '📂 Lokal mapp';
    }
    if (this.btnFilesRefreshLocal) {
      this.btnFilesRefreshLocal.classList.toggle('hidden', !this.localDirHandle);
    }
  }

  async saveActiveWorkspaceFile({ silent = false } = {}) {
    this.cancelFilesAutoSaveTimer();
    this.filesConfirmRefreshDiscard = false;
    const f = this.getActiveWorkspaceFile();
    if (!f) {
      if (!silent) {
        this.editFlashWarn = true;
        this.editFlashMsg = 'Ingen fil vald — skapa en ny fil med "+ Fil".';
        this.updateEditStatusBar();
      }
      return false;
    }
    const content = this.termEditor.getText();
    if (this.localDirHandle) {
      const fh = this.localFileHandles.get(f.id);
      if (fh && typeof fh.createWritable === 'function') {
        try {
          const writable = await fh.createWritable();
          await writable.write(content);
          await writable.close();
        } catch (err) {
          this.editFlashWarn = true;
          this.editFlashMsg = `Kunde inte skriva till lokal fil: ${err.message}`;
          this.updateEditStatusBar();
          return false;
        }
      }
    }
    const res = updateFileContent(this.workspaceFS, f.id, content);
    this.workspaceFS = res.state;
    this.persistWorkspaceFS();
    this.termEditor.dirty = false;
    this.editConfirmDiscard = false;
    if (!silent) {
      this.editFlashWarn = false;
      this.editFlashMsg = `✓ Sparad: ${getNodePath(this.workspaceFS, f.id)}`;
      this.updateEditStatusBar();
    }
    return true;
  }

  async openWorkspaceFile(fileId, { focusEditor = false, saveCurrentFirst = true } = {}) {
    if (saveCurrentFirst && this.workspaceMode === 'files' && this.termEditor.dirty) {
      await this.saveActiveWorkspaceFile({ silent: true });
    }
    this.filesConfirmRefreshDiscard = false;
    const node = this.workspaceFS.nodes[fileId];
    if (!node || node.type !== 'file') return;
    if (this.localDirHandle) {
      const fh = this.localFileHandles.get(fileId);
      if (fh) {
        try {
          const diskFile = await fh.getFile();
          const txt = await diskFile.text();
          node.content = txt;
          node._loadedFromDisk = true;
        } catch (err) {
          this.editFlashWarn = true;
          this.editFlashMsg = `Kunde inte läsa filen: ${err.message}`;
        }
      }
    }
    this.workspaceFS.activeFileId = fileId;
    if (node.parentId) this.workspaceFS.selectedFolderId = node.parentId;
    this.persistWorkspaceFS();
    this.termEditor.loadText(node.content || '', { plainText: !isBasicFileName(node.name) });
    this._editorPrevRow = -1;
    this.editFlashWarn = false;
    this.syncFilesEditorToolbar();
    if (!isBasicFileName(node.name)) {
      this.closeObjectEditorModal();
    }
    this.renderFilesTree();
    this.renderEditMode();
    if (focusEditor && this.terminalEditorEl) {
      this.terminalEditorEl.focus();
    }
  }

  async runActiveWorkspaceBasicFile() {
    const f = this.getActiveWorkspaceFile();
    if (!f || !isBasicFileName(f.name) || !this.wasm) return;
    await this.saveActiveWorkspaceFile({ silent: true });
    const src = this.termEditor.getText();
    this.cancelTimers();
    this.cancelEditHotReloadTimer();
    this.currentGame = { id: f.id, title: f.name, filename: f.name };
    const len = this.writeInBuf(src);
    this.wasm.loadProgram(len);
    this.syncEditorFromWasm();
    const isGfx = /\b(?:GCLS|GRES|GFXRES|PSET|LINE|RECT|FRECT|CIRCLE|FCIRCLE|PHYSINIT|PHYSDRAW)\b/i.test(src);
    this.setWorkspaceMode(isGfx ? 'console' : 'split', {
      force: true,
      preserveBuffer: false,
      focusTarget: isGfx ? 'console' : 'terminal',
    });
    this.appendOutput(`RUN ${f.name}\n`);
    this.wasm.startRun(-1);
    const out = this.drainWasmOut();
    if (out) this.appendOutput(out);
    this.scheduleExecution();
  }

  downloadActiveWorkspaceFile() {
    const f = this.getActiveWorkspaceFile();
    if (!f) return;
    const text = this.termEditor.getText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name || 'fil.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  showFilesInlineForm({ mode, label, defaultValue = '', targetId = null }) {
    if (!this.filesInlineForm) return;
    this.filesInlineState = { mode, targetId };
    if (this.filesInlineLabel) this.filesInlineLabel.textContent = label || '';
    const isSelect = mode === 'move' || mode === 'delete';
    if (this.filesInlineInput) {
      this.filesInlineInput.classList.toggle('hidden', mode === 'move' || mode === 'delete');
      this.filesInlineInput.value = defaultValue;
    }
    if (this.filesInlineSelect) {
      this.filesInlineSelect.classList.toggle('hidden', mode !== 'move');
      if (mode === 'move') {
        this.filesInlineSelect.innerHTML = '';
        const collectFolders = (fid, prefix = '') => {
          const folder = this.workspaceFS.nodes[fid];
          if (!folder || folder.type !== 'folder') return;
          const opt = document.createElement('option');
          opt.value = fid;
          opt.textContent = prefix ? `${prefix}/${folder.name}` : folder.name;
          this.filesInlineSelect.appendChild(opt);
          for (const child of getChildren(this.workspaceFS, fid)) {
            if (child.type === 'folder') {
              collectFolders(child.id, prefix ? `${prefix}/${folder.name}` : folder.name);
            }
          }
        };
        collectFolders('root', '');
      }
    }
    this.filesInlineForm.classList.remove('hidden');
    if (!isSelect && this.filesInlineInput) {
      this.filesInlineInput.focus();
      this.filesInlineInput.select();
    } else if (mode === 'move' && this.filesInlineSelect) {
      this.filesInlineSelect.focus();
    } else if (this.btnFilesInlineOk) {
      this.btnFilesInlineOk.focus();
    }
  }

  hideFilesInlineForm() {
    this.filesInlineState = null;
    if (this.filesInlineForm) this.filesInlineForm.classList.add('hidden');
  }

  async submitFilesInlineForm() {
    const st = this.filesInlineState;
    if (!st) return;
    const val = this.filesInlineInput ? this.filesInlineInput.value.trim() : '';

    if (st.mode === 'new-file') {
      const parentId = st.targetId || this.getSelectedWorkspaceFolderId();
      if (this.localDirHandle) {
        const dirH = this.localDirHandles.get(parentId);
        if (!dirH || !val || val.includes('/') || val.includes('\\')) {
          this.editFlashWarn = true;
          this.editFlashMsg = 'Ogiltigt filnamn.';
          this.updateEditStatusBar();
          return;
        }
        try {
          const fh = await dirH.getFileHandle(val, { create: true });
          const res = createFile(this.workspaceFS, parentId, val, '');
          if (res.error) {
            this.editFlashWarn = true;
            this.editFlashMsg = res.error;
            this.updateEditStatusBar();
            return;
          }
          res.node._loadedFromDisk = true;
          this.workspaceFS = res.state;
          this.localFileHandles.set(res.node.id, fh);
          this.hideFilesInlineForm();
          await this.openWorkspaceFile(res.node.id, { focusEditor: true });
          return;
        } catch (err) {
          this.editFlashWarn = true;
          this.editFlashMsg = `Kunde inte skapa lokal fil: ${err.message}`;
          this.updateEditStatusBar();
          return;
        }
      }
      const res = createFile(this.workspaceFS, parentId, val, '');
      if (res.error) {
        this.editFlashWarn = true;
        this.editFlashMsg = res.error;
        this.updateEditStatusBar();
        return;
      }
      this.workspaceFS = res.state;
      this.persistWorkspaceFS();
      this.hideFilesInlineForm();
      await this.openWorkspaceFile(res.node.id, { focusEditor: true });
      return;
    }

    if (st.mode === 'new-folder') {
      const parentId = st.targetId || this.getSelectedWorkspaceFolderId();
      if (this.localDirHandle) {
        const dirH = this.localDirHandles.get(parentId);
        if (!dirH || !val || val.includes('/') || val.includes('\\')) {
          this.editFlashWarn = true;
          this.editFlashMsg = 'Ogiltigt mappnamn.';
          this.updateEditStatusBar();
          return;
        }
        try {
          const subH = await dirH.getDirectoryHandle(val, { create: true });
          const res = createFolder(this.workspaceFS, parentId, val);
          if (res.error) {
            this.editFlashWarn = true;
            this.editFlashMsg = res.error;
            this.updateEditStatusBar();
            return;
          }
          this.workspaceFS = res.state;
          this.localDirHandles.set(res.node.id, subH);
          this.hideFilesInlineForm();
          this.renderFilesTree();
          return;
        } catch (err) {
          this.editFlashWarn = true;
          this.editFlashMsg = `Kunde inte skapa lokal mapp: ${err.message}`;
          this.updateEditStatusBar();
          return;
        }
      }
      const res = createFolder(this.workspaceFS, parentId, val);
      if (res.error) {
        this.editFlashWarn = true;
        this.editFlashMsg = res.error;
        this.updateEditStatusBar();
        return;
      }
      this.workspaceFS = res.state;
      this.persistWorkspaceFS();
      this.hideFilesInlineForm();
      this.renderFilesTree();
      return;
    }

    if (st.mode === 'rename') {
      if (this.localDirHandle) {
        this.editFlashWarn = true;
        this.editFlashMsg = 'Byt namn stöds endast i webbläsarlagring (stäng lokal mapp först).';
        this.updateEditStatusBar();
        this.hideFilesInlineForm();
        return;
      }
      const res = renameNode(this.workspaceFS, st.targetId, val);
      if (res.error) {
        this.editFlashWarn = true;
        this.editFlashMsg = res.error;
        this.updateEditStatusBar();
        return;
      }
      this.workspaceFS = res.state;
      this.persistWorkspaceFS();
      this.hideFilesInlineForm();
      this.syncFilesEditorToolbar();
      this.renderFilesTree();
      this.updateEditStatusBar();
      return;
    }

    if (st.mode === 'move') {
      if (this.localDirHandle) {
        this.editFlashWarn = true;
        this.editFlashMsg = 'Flytt stöds endast i webbläsarlagring.';
        this.updateEditStatusBar();
        this.hideFilesInlineForm();
        return;
      }
      const targetFolderId = this.filesInlineSelect ? this.filesInlineSelect.value : 'root';
      const res = moveNode(this.workspaceFS, st.targetId, targetFolderId);
      if (res.error) {
        this.editFlashWarn = true;
        this.editFlashMsg = res.error;
        this.updateEditStatusBar();
        return;
      }
      this.workspaceFS = res.state;
      this.persistWorkspaceFS();
      this.hideFilesInlineForm();
      this.renderFilesTree();
      this.updateEditStatusBar();
      return;
    }

    if (st.mode === 'delete') {
      const node = this.workspaceFS.nodes[st.targetId];
      if (!node || node.id === 'root') {
        this.hideFilesInlineForm();
        return;
      }
      if (this.localDirHandle) {
        const parentH = this.localDirHandles.get(node.parentId || 'root');
        if (parentH && typeof parentH.removeEntry === 'function') {
          try {
            await parentH.removeEntry(node.name, { recursive: node.type === 'folder' });
          } catch (err) {
            this.editFlashWarn = true;
            this.editFlashMsg = `Kunde inte ta bort från datorn: ${err.message}`;
            this.updateEditStatusBar();
            this.hideFilesInlineForm();
            return;
          }
        }
      }
      const wasActiveId = this.workspaceFS.activeFileId;
      const res = deleteNode(this.workspaceFS, st.targetId);
      if (res.error) {
        this.editFlashWarn = true;
        this.editFlashMsg = res.error;
        this.updateEditStatusBar();
        this.hideFilesInlineForm();
        return;
      }
      for (const did of res.deletedIds) {
        this.localDirHandles.delete(did);
        this.localFileHandles.delete(did);
      }
      this.workspaceFS = res.state;
      this.persistWorkspaceFS();
      this.hideFilesInlineForm();
      if (res.deletedIds.includes(wasActiveId)) {
        const nextFile = this.getActiveWorkspaceFile();
        if (nextFile) {
          await this.openWorkspaceFile(nextFile.id);
        } else {
          this.termEditor.loadText('', { plainText: true });
          this.syncFilesEditorToolbar();
          this.renderFilesTree();
          this.renderEditMode();
        }
      } else {
        this.renderFilesTree();
      }
    }
  }

  async loadLocalDirectoryHandle(dirHandle, { preservePaths = false } = {}) {
    if (!dirHandle) return;
    const expandedPaths = new Set();
    let prevActivePath = null;
    let prevSelectedFolderPath = null;
    if (preservePaths && this.workspaceFS && this.workspaceFS.nodes) {
      if (this.workspaceFS.activeFileId) {
        prevActivePath = getNodePath(this.workspaceFS, this.workspaceFS.activeFileId);
      }
      if (this.workspaceFS.selectedFolderId) {
        prevSelectedFolderPath = getNodePath(this.workspaceFS, this.workspaceFS.selectedFolderId);
      }
      for (const [id, node] of Object.entries(this.workspaceFS.nodes)) {
        if (id !== 'root' && node.type === 'folder' && node.expanded) {
          expandedPaths.add(getNodePath(this.workspaceFS, id));
        }
      }
    }

    this.localDirHandle = dirHandle;
    this.localDirHandles.clear();
    this.localFileHandles.clear();
    this.filesConfirmRefreshDiscard = false;

    const now = Date.now();
    const state = {
      version: 1,
      activeFileId: null,
      selectedFolderId: 'root',
      nodes: {
        root: {
          id: 'root',
          name: dirHandle.name || 'Lokal mapp',
          type: 'folder',
          parentId: null,
          expanded: true,
          updatedAt: now,
          children: [],
        },
      },
    };
    this.localDirHandles.set('root', dirHandle);

    const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build']);
    let idSeq = 1;
    let firstFileId = null;
    const scanDir = async (handle, parentId, depth, relPrefix) => {
      if (depth > 4) return;
      for await (const [name, entry] of handle.entries()) {
        if (Object.keys(state.nodes).length > 500) break;
        const relPath = relPrefix ? `${relPrefix}/${name}` : name;
        if (entry.kind === 'directory') {
          if (SKIP_DIRS.has(name)) continue;
          const fid = `ldir_${idSeq++}`;
          const expanded = preservePaths ? expandedPaths.has(relPath) : depth < 1;
          state.nodes[fid] = {
            id: fid,
            name,
            type: 'folder',
            parentId,
            expanded,
            updatedAt: now,
            children: [],
          };
          state.nodes[parentId].children.push(fid);
          this.localDirHandles.set(fid, entry);
          if (preservePaths && relPath === prevSelectedFolderPath) {
            state.selectedFolderId = fid;
          }
          await scanDir(entry, fid, depth + 1, relPath);
        } else if (entry.kind === 'file') {
          const fileObj = await entry.getFile();
          if (fileObj.size > 512 * 1024) continue;
          const fid = `lfile_${idSeq++}`;
          state.nodes[fid] = {
            id: fid,
            name,
            type: 'file',
            parentId,
            updatedAt: fileObj.lastModified || now,
            content: '',
            _loadedFromDisk: false,
          };
          state.nodes[parentId].children.push(fid);
          this.localFileHandles.set(fid, entry);
          if (!firstFileId) firstFileId = fid;
          if (preservePaths && relPath === prevActivePath) {
            state.activeFileId = fid;
          }
        }
      }
    };

    await scanDir(dirHandle, 'root', 0, '');
    if (!state.activeFileId) {
      state.activeFileId = firstFileId;
    }

    this.workspaceFS = state;
    this.syncFilesEditorToolbar();
    if (state.activeFileId) {
      await this.openWorkspaceFile(state.activeFileId, {
        focusEditor: false,
        saveCurrentFirst: false,
      });
    } else {
      this.termEditor.loadText('', { plainText: true });
      this.renderFilesTree();
      this.renderEditMode();
    }
  }

  async mountLocalDirectory() {
    if (typeof window.showDirectoryPicker !== 'function') {
      this.editFlashWarn = true;
      this.editFlashMsg = 'Lokal mapp-API stöds bara i Chromium-webbläsare (Chrome/Edge). Använd Importera/Ladda ner istället!';
      this.updateEditStatusBar();
      return;
    }
    try {
      const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      await this.loadLocalDirectoryHandle(dirHandle, { preservePaths: false });
      this.editFlashWarn = false;
      this.editFlashMsg = `📂 Öppnade lokal mapp: ${dirHandle.name}`;
      this.updateEditStatusBar();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      this.editFlashWarn = true;
      this.editFlashMsg = `Kunde inte öppna lokal mapp: ${err.message}`;
      this.updateEditStatusBar();
    }
  }

  async refreshLocalDirectory() {
    if (!this.localDirHandle) return;
    if (this.termEditor.dirty && !this.filesConfirmRefreshDiscard) {
      this.filesConfirmRefreshDiscard = true;
      this.editFlashWarn = true;
      this.editFlashMsg =
        'Osparade ändringar! Tryck Ctrl+S först, eller klicka ↻ Uppdatera igen för att läsa om från disk.';
      this.updateEditStatusBar();
      return;
    }
    try {
      await this.loadLocalDirectoryHandle(this.localDirHandle, { preservePaths: true });
      this.editFlashWarn = false;
      this.editFlashMsg = `↻ Uppdaterade lokal mapp: ${this.localDirHandle.name}`;
      this.updateEditStatusBar();
    } catch (err) {
      this.editFlashWarn = true;
      this.editFlashMsg = `Kunde inte uppdatera lokal mapp: ${err.message}`;
      this.updateEditStatusBar();
    }
  }

  async unmountLocalDirectory() {
    this.localDirHandle = null;
    this.localDirHandles.clear();
    this.localFileHandles.clear();
    this.filesConfirmRefreshDiscard = false;
    this.workspaceFS = deserializeWorkspaceFS(localStorage.getItem(WORKSPACE_FS_STORAGE_KEY));
    this.syncFilesEditorToolbar();
    const f = this.getActiveWorkspaceFile();
    if (f) {
      await this.openWorkspaceFile(f.id, { focusEditor: false });
    } else {
      this.termEditor.loadText('', { plainText: true });
      this.renderFilesTree();
      this.renderEditMode();
    }
    this.editFlashWarn = false;
    this.editFlashMsg = 'Återgick till webbläsarens filer';
    this.updateEditStatusBar();
  }

  renderFilesTree() {
    if (!this.filesTreeEl) return;
    const query = (this.filesSearchInput ? this.filesSearchInput.value : '').trim().toLowerCase();
    const nodes = this.workspaceFS.nodes;
    const activeId = this.workspaceFS.activeFileId;
    const selFolderId = this.getSelectedWorkspaceFolderId();
    const frag = document.createDocumentFragment();

    let totalFiles = 0;
    let totalFolders = 0;
    for (const [id, n] of Object.entries(nodes)) {
      if (id === 'root') continue;
      if (n.type === 'folder') totalFolders++;
      else totalFiles++;
    }

    const matchesFilter = (nodeId) => {
      if (!query) return true;
      const n = nodes[nodeId];
      if (!n) return false;
      if (n.name.toLowerCase().includes(query)) return true;
      if (n.type === 'folder') {
        return n.children.some((cid) => matchesFilter(cid));
      }
      return false;
    };

    const renderNodeRow = (node, depth) => {
      if (!matchesFilter(node.id)) return;
      const row = document.createElement('div');
      const isFolder = node.type === 'folder';
      const isActiveFile = !isFolder && node.id === activeId;
      const isSelFolder = isFolder && node.id === selFolderId;
      row.className =
        'files-node-row' +
        (isActiveFile ? ' active' : '') +
        (isSelFolder ? ' selected-folder' : '');
      row.style.paddingLeft = `${6 + depth * 14}px`;
      row.setAttribute('role', 'treeitem');
      if (node.id !== 'root' && !this.localDirHandle) {
        row.draggable = true;
        row.addEventListener('dragstart', (e) => {
          this._filesDragNodeId = node.id;
          if (e.dataTransfer) e.dataTransfer.setData('text/plain', node.id);
        });
      }
      if (isFolder && !this.localDirHandle) {
        row.addEventListener('dragover', (e) => {
          if (!this._filesDragNodeId || this._filesDragNodeId === node.id) return;
          e.preventDefault();
          row.classList.add('drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('drag-over');
          const dragId = this._filesDragNodeId;
          this._filesDragNodeId = null;
          if (!dragId || dragId === node.id) return;
          const res = moveNode(this.workspaceFS, dragId, node.id);
          if (res.error) {
            this.editFlashWarn = true;
            this.editFlashMsg = res.error;
            this.updateEditStatusBar();
            return;
          }
          this.workspaceFS = res.state;
          this.persistWorkspaceFS();
          this.renderFilesTree();
        });
      }

      const chev = document.createElement('span');
      chev.className = 'files-node-chevron';
      chev.textContent = isFolder ? (node.expanded || query ? '▾' : '▸') : '';

      const icon = document.createElement('span');
      icon.className = 'files-node-icon';
      icon.textContent = isFolder
        ? (node.expanded || query ? '📂' : '📁')
        : (isBasicFileName(node.name) ? '🖥' : '📄');

      const nameEl = document.createElement('span');
      nameEl.className = 'files-node-name';
      nameEl.textContent = node.name;
      nameEl.title = getNodePath(this.workspaceFS, node.id);

      const actions = document.createElement('div');
      actions.className = 'files-node-actions';
      const mkBtn = (txt, title, cls, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'files-node-act-btn' + (cls ? ` ${cls}` : '');
        b.textContent = txt;
        b.title = title;
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onClick();
        });
        return b;
      };

      if (isFolder) {
        actions.appendChild(
          mkBtn('+📄', 'Ny fil i denna mapp', '', () => {
            this.workspaceFS.selectedFolderId = node.id;
            this.showFilesInlineForm({
              mode: 'new-file',
              label: `Ny fil i ${node.name}:`,
              defaultValue: 'anteckning.txt',
              targetId: node.id,
            });
          })
        );
        actions.appendChild(
          mkBtn('+📁', 'Ny undermapp', '', () => {
            this.workspaceFS.selectedFolderId = node.id;
            this.showFilesInlineForm({
              mode: 'new-folder',
              label: `Ny mapp i ${node.name}:`,
              defaultValue: 'Ny mapp',
              targetId: node.id,
            });
          })
        );
      }
      if (node.id !== 'root') {
        if (!this.localDirHandle) {
          actions.appendChild(
            mkBtn('✎', 'Byt namn', '', () => {
              this.showFilesInlineForm({
                mode: 'rename',
                label: `Byt namn på ${node.name}:`,
                defaultValue: node.name,
                targetId: node.id,
              });
            })
          );
          actions.appendChild(
            mkBtn('⇄', 'Flytta till annan mapp', '', () => {
              this.showFilesInlineForm({
                mode: 'move',
                label: `Flytta "${node.name}" till:`,
                targetId: node.id,
              });
            })
          );
        }
        actions.appendChild(
          mkBtn('🗑', 'Ta bort', 'danger', () => {
            this.showFilesInlineForm({
              mode: 'delete',
              label: `Ta bort "${node.name}"${isFolder ? ' och dess innehåll' : ''}?`,
              targetId: node.id,
            });
          })
        );
      }

      row.appendChild(chev);
      row.appendChild(icon);
      row.appendChild(nameEl);
      row.appendChild(actions);

      row.addEventListener('click', () => {
        if (isFolder) {
          this.workspaceFS.selectedFolderId = node.id;
          if (!query) {
            const toggled = toggleFolderExpanded(this.workspaceFS, node.id);
            this.workspaceFS = toggled.state;
          }
          this.persistWorkspaceFS();
          this.renderFilesTree();
        } else {
          this.openWorkspaceFile(node.id, { focusEditor: true });
        }
      });

      frag.appendChild(row);
      if (isFolder && (node.expanded || query)) {
        for (const child of getChildren(this.workspaceFS, node.id)) {
          renderNodeRow(child, depth + 1);
        }
      }
    };

    if (nodes.root) {
      renderNodeRow(nodes.root, 0);
    }
    this.filesTreeEl.innerHTML = '';
    if (!frag.hasChildNodes()) {
      const empty = document.createElement('div');
      empty.className = 'files-empty';
      empty.textContent = 'Inga matchande filer eller mappar.';
      this.filesTreeEl.appendChild(empty);
    } else {
      this.filesTreeEl.appendChild(frag);
    }
    if (this.filesFooterEl) {
      const selPath = getNodePath(this.workspaceFS, selFolderId) || 'Mina filer';
      this.filesFooterEl.textContent = `Aktiv mapp: ${selPath} · ${totalFolders} mappar, ${totalFiles} filer`;
    }
  }

  getProgramLabel() {
    if (this.workspaceMode === 'files') {
      const f = this.getActiveWorkspaceFile();
      return f ? getNodePath(this.workspaceFS, f.id) : 'Ingen fil vald';
    }
    if (this.currentGame) {
      return `${this.currentGame.title} (${this.currentGame.filename})`;
    }
    const n = this.wasm ? this.wasm.getLineCount() : 0;
    return n > 0 ? `${n} rader i minnet` : 'Nytt program';
  }

  isEditorFocused() {
    return Boolean(
      this.workspaceMode !== 'terminal' &&
        this.terminalEditorEl &&
        (document.activeElement === this.terminalEditorEl ||
          this.terminalEditorEl.contains(document.activeElement))
    );
  }

  cancelEditHotReloadTimer() {
    if (this.editHotReloadTimer) {
      clearTimeout(this.editHotReloadTimer);
      this.editHotReloadTimer = 0;
    }
  }

  setEditorHotReload(enabled, persist = true) {
    this.editorHotReload = Boolean(enabled);
    if (persist) {
      localStorage.setItem('basic_editor_hotreload', this.editorHotReload ? 'on' : 'off');
    }
    if (this.btnTermEditHotReload) {
      this.btnTermEditHotReload.classList.toggle('active', this.editorHotReload);
      this.btnTermEditHotReload.setAttribute('aria-pressed', String(this.editorHotReload));
      this.btnTermEditHotReload.textContent = this.editorHotReload ? 'Hotreload: PÅ' : 'Hotreload';
    }
    if (this.workspaceMode === 'files') return;
    if (!this.editorHotReload) {
      this.cancelEditHotReloadTimer();
      if (this.workspaceMode !== 'terminal' && this.editFlashMsg.startsWith('⚡ Hotreload')) {
        this.editFlashMsg = '';
        this.editFlashWarn = false;
        this.renderEditMode();
      }
      return;
    }
    if (this.workspaceMode !== 'terminal') {
      if (this.termEditor.dirty) {
        this.applyEditorHotReload();
      } else {
        this.editFlashMsg = '⚡ Hotreload aktiv (uppdaterar automatiskt)';
        this.editFlashWarn = false;
        this.renderEditMode();
      }
    }
  }

  scheduleEditorHotReload() {
    if (this.workspaceMode === 'files') {
      this.scheduleFilesAutoSave();
      return;
    }
    if (!this.editorHotReload || this.workspaceMode === 'terminal') return;
    this.cancelEditHotReloadTimer();
    this.editHotReloadTimer = setTimeout(() => {
      this.editHotReloadTimer = 0;
      this.applyEditorHotReload();
    }, EDITOR_HOT_RELOAD_DEBOUNCE_MS);
  }

  commitTermEditorToWasm() {
    const src = this.termEditor.getText();
    const len = this.writeInBuf(src);
    const count = this.wasm.loadProgram(len);
    this.termEditor.dirty = false;
    this.editConfirmDiscard = false;
    this.syncEditorFromWasm();
    return { count };
  }

  applyEditorHotReload() {
    if (!this.wasm || !this.editorHotReload || this.workspaceMode === 'terminal' || this.workspaceMode === 'files') return;
    const src = this.termEditor.getText();
    const len = this.writeInBuf(src);
    const code = this.wasm.hotReloadProgram(len);
    const count = this.wasm.getLineCount();
    const changed =
      typeof this.wasm.getHotReloadChangedLines === 'function'
        ? this.wasm.getHotReloadChangedLines()
        : 0;
    const curLine = this.wasm.getCurrentLine();

    if (code === HOTRELOAD_CODE.EMPTY) {
      this.editFlashWarn = true;
      this.editFlashMsg =
        '⚡ WASM Hotreload: väntar på körbar BASIC-kod (aktivt program fortsätter)';
      this.updateEditStatusBar();
      return;
    }

    this.termEditor.dirty = false;
    this.editConfirmDiscard = false;

    if (code === HOTRELOAD_CODE.PRESERVED) {
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      const st = this.wasm.getStatus();
      this.updateStatusBadge();
      if ((st === STATUS.RUNNING || st === STATUS.SLEEPING) && !this.rafId && !this.sleepTimer) {
        this.scheduleExecution();
      }
      this.editFlashWarn = false;
      const lineInfo = curLine > 0 ? `, fortsätter rad ${curLine}` : '';
      this.editFlashMsg = `⚡ WASM Hotreload: live-patchad (${changed} ändr.${lineInfo})`;
      this.updateEditStatusBar();
      return;
    }

    if (code === HOTRELOAD_CODE.RESTARTED) {
      this.cancelTimers();
      this.clearTerminalScreen();
      this.appendOutput(`[WASM HOTRELOAD] Strukturell ändring → omstartad (${count} RADER)\nRUN\n`);
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      this.scheduleExecution();
      this.editFlashWarn = false;
      this.editFlashMsg = `⚡ WASM Hotreload: omstartad (${count} rader)`;
      this.updateEditStatusBar();
      return;
    }

    // HOTRELOAD_CODE.UPDATED_IDLE
    if (
      shouldAutoRunOnHotReload({
        hotReloadEnabled: this.editorHotReload,
        workspaceMode: this.workspaceMode,
        loadedLineCount: count,
      })
    ) {
      this.cancelTimers();
      this.clearTerminalScreen();
      this.appendOutput(`[WASM HOTRELOAD] ${this.getProgramLabel()} (${count} RADER)\nRUN\n`);
      this.wasm.startRun(-1);
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      this.scheduleExecution();
    }

    this.editFlashWarn = unnumbered > 0 || count === 0;
    if (unnumbered > 0) {
      this.editFlashMsg = `⚡ WASM Hotreload (${count} rader) · Obs: ${unnumbered} rad(er) saknar radnummer`;
    } else if (count === 0) {
      this.editFlashMsg = '⚡ WASM Hotreload: väntar på giltigt radnummer';
    } else {
      this.editFlashMsg =
        this.workspaceMode === 'split' || this.workspaceMode === 'console'
          ? `⚡ WASM Hotreload: körs live (${count} rader)`
          : `⚡ WASM Hotreload: uppdaterad (${count} rader)`;
    }
    this.updateEditStatusBar();
  }

  setWorkspaceMode(mode, { force = false, preserveBuffer = false, focusTarget = null } = {}) {
    if (
      mode !== 'terminal' &&
      mode !== 'edit' &&
      mode !== 'split' &&
      mode !== 'console' &&
      mode !== 'files'
    ) {
      return;
    }

    const wasEditorOpen = this.workspaceMode !== 'terminal';
    const nextEditorOpen = mode !== 'terminal';
    const wasFilesMode = this.workspaceMode === 'files';
    const nextFilesMode = mode === 'files';

    if (wasFilesMode && !nextFilesMode) {
      this.cancelFilesAutoSaveTimer();
      if (!this.localDirHandle && this.termEditor.dirty) {
        const f = this.getActiveWorkspaceFile();
        if (f) {
          const res = updateFileContent(this.workspaceFS, f.id, this.termEditor.getText());
          this.workspaceFS = res.state;
          this.persistWorkspaceFS();
          this.termEditor.dirty = false;
        }
      }
      this.hideFilesInlineForm();
    }

    if (wasEditorOpen && !nextEditorOpen && !force && this.termEditor.dirty && !this.editConfirmDiscard) {
      this.editConfirmDiscard = true;
      this.editFlashMsg = 'Osparade ändringar! Tryck Ctrl+S för att spara eller Esc igen för att kasta.';
      this.editFlashWarn = true;
      this.renderEditMode();
      if (this.terminalEditorEl) this.terminalEditorEl.focus();
      return;
    }

    if (nextEditorOpen) {
      this.closeAllDrawers();
      if (this.autocompleteBoxEl) {
        this.acDismissed = true;
        this.updateAutocomplete();
      }
      if (nextFilesMode) {
        if (!wasFilesMode) {
          this.cancelTimers();
          this.cancelEditHotReloadTimer();
          const activeFile = this.getActiveWorkspaceFile();
          if (activeFile) {
            this.termEditor.loadText(activeFile.content || '', {
              plainText: !isBasicFileName(activeFile.name),
            });
          } else {
            this.termEditor.loadText('', { plainText: true });
          }
          this._editorPrevRow = -1;
          this.closeObjectEditorModal();
        }
      } else {
        if (!preserveBuffer || wasFilesMode) {
          let src = this.wasm ? this.exportWasmProgram() : '';
          if (mode === 'console' && this.wasm && this.wasm.getLineCount() === 0) {
            src = DEFAULT_CONSOLE_STARTER;
            const len = this.writeInBuf(src);
            this.wasm.loadProgram(len);
            this.syncEditorFromWasm();
          }
          this.termEditor.loadText(src, { plainText: false });
          this._editorPrevRow = -1;
        } else {
          this.termEditor.plainText = false;
        }
        if (mode === 'edit') {
          this.cancelTimers();
        }
      }
      this.editConfirmDiscard = false;
      if (!wasEditorOpen || wasFilesMode !== nextFilesMode) {
        this.editFlashMsg = '';
        this.editFlashWarn = false;
      }
    } else {
      this.cancelEditHotReloadTimer();
      this.cancelFilesAutoSaveTimer();
      this.termEditor.plainText = false;
      this.editConfirmDiscard = false;
      this.editFlashMsg = '';
      this.editFlashWarn = false;
    }

    this.closeSettingsPopover();
    this.workspaceMode = mode;

    if (this.workspaceShell) {
      this.workspaceShell.classList.toggle('mode-edit', mode === 'edit');
      this.workspaceShell.classList.toggle('mode-split', mode === 'split');
      this.workspaceShell.classList.toggle('mode-console', mode === 'console');
      this.workspaceShell.classList.toggle('mode-files', mode === 'files');
    }
    if (this.terminalEditorEl) {
      this.terminalEditorEl.setAttribute('aria-hidden', String(!nextEditorOpen));
    }
    if (this.consoleStageEl) {
      this.consoleStageEl.setAttribute('aria-hidden', String(mode !== 'console'));
    }
    if (this.filesStageEl) {
      this.filesStageEl.setAttribute('aria-hidden', String(mode !== 'files'));
    }
    if (this.btnTerminalMode) {
      this.btnTerminalMode.classList.toggle('active', mode === 'terminal');
    }
    if (this.btnEditMode) {
      this.btnEditMode.classList.toggle('active', mode === 'edit');
    }
    if (this.btnSplitMode) {
      this.btnSplitMode.classList.toggle('active', mode === 'split');
    }
    if (this.btnConsoleMode) {
      this.btnConsoleMode.classList.toggle('active', mode === 'console');
    }
    if (this.btnFilesMode) {
      this.btnFilesMode.classList.toggle('active', mode === 'files');
    }
    if (this.activeAppPill) {
      const appLabels = {
        terminal: 'Terminal',
        console: 'Konsol',
        split: 'Split',
        edit: 'Kod',
        files: 'Filer',
      };
      this.activeAppPill.textContent = appLabels[mode] || 'Terminal';
    }
    if (this.toolbarRunActions) {
      this.toolbarRunActions.classList.toggle('hidden', mode === 'files');
    }
    if (this.btnTermEditToggleSplit) {
      this.btnTermEditToggleSplit.textContent = mode === 'edit' ? '◫ Split' : '⛶ Hel';
      this.btnTermEditToggleSplit.title =
        mode === 'edit'
          ? 'Visa körläge till vänster och redigering till höger (F3)'
          : 'Visa enbart redigering i full bredd (F2)';
    }

    this.syncFilesEditorToolbar();
    this.updateStatusBadge();
    if (mode === 'files') {
      this.renderFilesTree();
    }
    if (nextEditorOpen) {
      this.renderEditMode();
    } else {
      this.renderInputLine();
    }
    if (mode === 'console') {
      this.blitGfxCanvas();
    }

    requestAnimationFrame(() => this.syncTerminalGeometry());

    const target = focusTarget || (nextEditorOpen ? 'editor' : 'terminal');
    if (target === 'editor' && this.terminalEditorEl) {
      this.terminalEditorEl.focus();
    } else if (target === 'console' && this.consoleStageEl) {
      this.consoleStageEl.focus();
    } else if (target === 'files' && this.filesStageEl) {
      this.filesStageEl.focus();
    } else if (this.stageEl) {
      this.stageEl.focus();
    }
  }

  saveEditMode(autoRun = false) {
    if (this.workspaceMode === 'files') {
      const f = this.getActiveWorkspaceFile();
      if (autoRun && f && isBasicFileName(f.name)) {
        this.runActiveWorkspaceBasicFile();
      } else {
        this.saveActiveWorkspaceFile();
      }
      return;
    }
    if (!this.wasm) return;
    this.cancelEditHotReloadTimer();
    const { count } = this.commitTermEditorToWasm();

    if (autoRun) {
      this.editFlashMsg = '';
      this.editFlashWarn = false;
      if (this.workspaceMode === 'edit') {
        this.setWorkspaceMode('terminal', { force: true, focusTarget: 'terminal' });
      } else if (this.workspaceMode === 'split') {
        this.renderEditMode();
        this.stageEl.focus();
      } else if (this.workspaceMode === 'console') {
        this.clearTerminalScreen();
        this.renderEditMode();
        if (this.consoleStageEl) this.consoleStageEl.focus();
      }
      if (this.termText.length > 0 && !this.termText.endsWith('\n')) {
        this.appendOutput('\n');
      }
      this.appendOutput('RUN\n');
      this.wasm.startRun(-1);
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      this.scheduleExecution();
      return;
    }

    this.editFlashWarn = false;
    this.editFlashMsg = `✓ Sparad i minnet (${count} rader)`;
    this.renderEditMode();
    if (this.terminalEditorEl) this.terminalEditorEl.focus();
  }

  createEditorLineEl() {
    const lineEl = document.createElement('div');
    lineEl.className = 'term-editor-line';

    const gutter = document.createElement('span');
    gutter.className = 'term-editor-gutter';

    const code = document.createElement('span');
    code.className = 'term-editor-code';

    lineEl.appendChild(gutter);
    lineEl.appendChild(code);
    lineEl._gutterEl = gutter;
    lineEl._codeEl = code;
    lineEl._cachedRow = -1;
    lineEl._cachedText = null;
    lineEl._cachedSelKey = '';
    lineEl._wasActive = false;
    return lineEl;
  }

  getLineSelectionCols(rowIdx, lineLen, selRange) {
    if (!selRange || rowIdx < selRange.startRow || rowIdx > selRange.endRow) {
      return null;
    }
    const c0 = rowIdx === selRange.startRow ? selRange.startCol : 0;
    const c1 = rowIdx === selRange.endRow ? selRange.endCol : lineLen;
    return {
      c0: Math.max(0, Math.min(lineLen, c0)),
      c1: Math.max(0, Math.min(lineLen, c1)),
      includeTrail: rowIdx < selRange.endRow,
    };
  }

  renderEditorLineContent(lineEl, rowIdx, lineText, isActive, col, selCols = null) {
    if (lineEl._cachedRow !== rowIdx) {
      lineEl.dataset.row = String(rowIdx);
      lineEl._gutterEl.textContent = String(rowIdx + 1);
      lineEl._cachedRow = rowIdx;
    }
    const selKey = selCols ? `${selCols.c0}:${selCols.c1}:${selCols.includeTrail ? 1 : 0}` : '';
    if (
      !isActive &&
      !lineEl._wasActive &&
      lineEl._cachedText === lineText &&
      lineEl._cachedSelKey === selKey
    ) {
      return;
    }
    if (lineEl._wasActive !== isActive) {
      lineEl.classList.toggle('active', isActive);
    }

    const code = lineEl._codeEl;
    if (!isActive && !selCols) {
      lineEl._wasActive = false;
      lineEl._cachedText = lineText;
      lineEl._cachedSelKey = '';
      code.textContent = lineText.length > 0 ? lineText : ' ';
      return;
    }

    lineEl._wasActive = isActive;
    lineEl._cachedText = isActive ? null : lineText;
    lineEl._cachedSelKey = selKey;

    const nodes = [];
    const safeCol = isActive ? Math.max(0, Math.min(col, lineText.length)) : -1;

    const pushSegment = (startIdx, endIdx, selected) => {
      if (endIdx <= startIdx) return;
      const chunk = lineText.slice(startIdx, endIdx);
      if (selected) {
        const sp = document.createElement('span');
        sp.className = 'term-editor-sel';
        sp.textContent = chunk;
        nodes.push(sp);
      } else {
        nodes.push(document.createTextNode(chunk));
      }
    };

    const s0 = selCols ? selCols.c0 : -1;
    const s1 = selCols ? selCols.c1 : -1;

    // Walk breakpoints across [0..lineText.length] and optionally cursor at safeCol
    const pts = [0, lineText.length];
    if (selCols) {
      if (s0 > 0 && s0 < lineText.length) pts.push(s0);
      if (s1 > 0 && s1 < lineText.length) pts.push(s1);
    }
    if (isActive && safeCol > 0 && safeCol < lineText.length) {
      pts.push(safeCol);
      if (safeCol + 1 < lineText.length) pts.push(safeCol + 1);
    } else if (isActive && safeCol === 0 && lineText.length > 0) {
      pts.push(1);
    }
    pts.sort((a, b) => a - b);

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (b <= a) continue;
      if (isActive && a === safeCol) {
        const cursor = document.createElement('span');
        cursor.className = 'term-editor-cursor';
        cursor.textContent = lineText[a];
        nodes.push(cursor);
      } else {
        const selected = Boolean(selCols && a >= s0 && b <= s1);
        pushSegment(a, b, selected);
      }
    }

    if (selCols && selCols.includeTrail && !(isActive && safeCol === lineText.length)) {
      const trail = document.createElement('span');
      trail.className = 'term-editor-sel';
      trail.textContent = '\u00a0';
      nodes.push(trail);
    }
    if (isActive && safeCol === lineText.length) {
      const cursor = document.createElement('span');
      cursor.className = 'term-editor-cursor';
      cursor.textContent = '\u00a0';
      nodes.push(cursor);
    }
    if (nodes.length === 0) {
      nodes.push(document.createTextNode(' '));
    }
    code.replaceChildren(...nodes);
  }

  updateEditStatusBar() {
    if (this.termEditorTitle) {
      this.termEditorTitle.textContent = this.getProgramLabel();
    }
    if (this.termEditorDirty) {
      this.termEditorDirty.classList.toggle('hidden', !this.termEditor.dirty);
    }
    if (this.termEditorPos) {
      const { lines, row, col } = this.termEditor;
      const sel = this.termEditor.hasSelection() ? this.termEditor.getSelectedText() : '';
      const selInfo = sel ? ` · Markerat: ${sel.length} tkn` : '';
      if (this.workspaceMode === 'files') {
        const stats = getWordAndLineStats(this.termEditor.getText());
        this.termEditorPos.textContent = `Rad ${row + 1}/${lines.length} · Kol ${col + 1} · ${stats.words} ord · ${stats.chars} tkn${selInfo}`;
      } else {
        this.termEditorPos.textContent = `Rad ${row + 1}/${lines.length} · Kol ${col + 1}${selInfo}`;
      }
    }
    if (this.termEditorMsg) {
      this.termEditorMsg.textContent = this.editFlashMsg || '';
      this.termEditorMsg.classList.toggle('warn', Boolean(this.editFlashWarn));
    }
  }

  renderEditMode() {
    const vp = this.termEditorViewport;
    if (!vp) return;

    const { lines, row, col } = this.termEditor;
    const selRange = this.termEditor.getSelectionRange();
    const sameCount = this._editorLineEls.length === lines.length;

    if (
      sameCount &&
      !selRange &&
      !this._editorHadSel &&
      this._editorPrevRow >= 0 &&
      this._editorPrevRow < lines.length
    ) {
      if (this._editorPrevRow !== row) {
        this.renderEditorLineContent(
          this._editorLineEls[this._editorPrevRow],
          this._editorPrevRow,
          lines[this._editorPrevRow],
          false,
          0,
          null
        );
      }
      this.renderEditorLineContent(this._editorLineEls[row], row, lines[row], true, col, null);
    } else {
      if (this._editorLineEls.length < lines.length) {
        const frag = document.createDocumentFragment();
        while (this._editorLineEls.length < lines.length) {
          const el = this.createEditorLineEl();
          this._editorLineEls.push(el);
          frag.appendChild(el);
        }
        vp.appendChild(frag);
      } else if (this._editorLineEls.length > lines.length) {
        while (this._editorLineEls.length > lines.length) {
          const el = this._editorLineEls.pop();
          el.remove();
        }
      }
      for (let i = 0; i < lines.length; i++) {
        const selCols = this.getLineSelectionCols(i, lines[i].length, selRange);
        this.renderEditorLineContent(this._editorLineEls[i], i, lines[i], i === row, col, selCols);
      }
    }

    this._editorPrevRow = row;
    this._editorHadSel = Boolean(selRange);
    const activeLineEl = this._editorLineEls[row] || null;
    if (activeLineEl) {
      const top = activeLineEl.offsetTop;
      const bottom = top + activeLineEl.offsetHeight;
      if (top < vp.scrollTop) {
        vp.scrollTop = top;
      } else if (bottom > vp.scrollTop + vp.clientHeight) {
        vp.scrollTop = bottom - vp.clientHeight;
      }
    }
    if (this.workspaceMode !== 'files') {
      this.renderConsoleObjects();
    }
    this.updateEditStatusBar();
    this.syncPropertiesCardToCursor();
  }

  async copyTextToClipboard(text, label = 'kod') {
    if (!text) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        this.editFlashWarn = false;
        this.editFlashMsg = `✓ Kopierade ${label} (${text.length} tecken)`;
        this.updateEditStatusBar();
        return true;
      }
    } catch {
      // Fallback below
    }
    return false;
  }

  clearAllEditorCode() {
    if (this.workspaceMode === 'files') {
      this.termEditor.clearAll();
      this.editConfirmDiscard = false;
      this.editFlashWarn = false;
      this.editFlashMsg = '✓ Filinnehåll rensat';
      this.renderEditMode();
      this.scheduleEditorHotReload();
      if (this.terminalEditorEl) this.terminalEditorEl.focus();
      return;
    }
    this.cancelTimers();
    this.cancelEditHotReloadTimer();
    this.termEditor.clearAll();
    if (this.wasm) {
      this.wasm.loadProgram(0);
      if (typeof this.wasm.clearGfx === 'function') {
        this.wasm.clearGfx(0);
        this.blitGfxCanvas();
      }
      this.updateStatusBadge();
    }
    this.syncEditorFromWasm();
    this.editConfirmDiscard = false;
    this.editFlashWarn = false;
    this.editFlashMsg = '✓ All kod rensad';
    this.renderEditMode();
    if (this.terminalEditorEl) this.terminalEditorEl.focus();
  }

  async loadGameEntry(entry, autoRun) {
    this.closeAllDrawers();
    this.cancelTimers();
    this.cancelEditHotReloadTimer();
    try {
      const res = await fetch(`${this.getEntryUrl(entry)}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const src = await res.text();
      this.currentGame = entry;
      const len = this.writeInBuf(src);
      this.wasm.loadProgram(len);
      this.syncEditorFromWasm();
      if (autoRun && entry.dialect && entry.dialect.includes('GFX') && this.workspaceMode !== 'console') {
        this.setWorkspaceMode('console', { force: true, preserveBuffer: false, focusTarget: 'console' });
      } else if (this.workspaceMode === 'files') {
        this.setWorkspaceMode(autoRun ? 'split' : 'edit', {
          force: true,
          preserveBuffer: false,
          focusTarget: autoRun ? 'terminal' : 'editor',
        });
      } else if (this.workspaceMode !== 'terminal') {
        if (this.workspaceMode === 'edit' && autoRun) {
          this.setWorkspaceMode('terminal', { force: true, focusTarget: 'terminal' });
        } else {
          this.termEditor.loadText(this.exportWasmProgram(), { plainText: false });
          this.editFlashMsg = '';
          this.editConfirmDiscard = false;
          this.renderEditMode();
        }
      }
      if (this.termText.length > 0 && !this.termText.endsWith('\n')) {
        this.appendOutput('\n');
      }
      this.appendOutput(`LOADED ${entry.filename} (${this.wasm.getLineCount()} LINES)\n`);
      if (autoRun) {
        this.appendOutput('RUN\n');
        this.wasm.startRun(-1);
        const out = this.drainWasmOut();
        if (out) this.appendOutput(out);
        this.scheduleExecution();
      } else {
        this.showReadyPrompt();
      }
      if (this.workspaceMode === 'console' && this.consoleStageEl) {
        this.consoleStageEl.focus();
      } else if (this.workspaceMode !== 'edit') {
        this.stageEl.focus();
      }
    } catch (err) {
      this.appendOutput(`\n?Kunde inte ladda ${entry.filename}: ${err.message}\n`);
      this.showReadyPrompt();
    }
  }

  async hotReloadCurrentGame(autoRun, prefix = '[RELOAD]') {
    if (!this.currentGame) {
      if (this.termText.length > 0 && !this.termText.endsWith('\n')) {
        this.appendOutput('\n');
      }
      this.appendOutput('?INGET PROGRAM ATT LADDA OM (KÖR OLD <NAMN> FÖRST)\n');
      this.showReadyPrompt();
      return;
    }
    const entry = this.currentGame;
    this.cancelEditHotReloadTimer();
    try {
      const res = await fetch(`${this.getEntryUrl(entry)}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const src = await res.text();
      const len = this.writeInBuf(src);
      let hrCode = HOTRELOAD_CODE.UPDATED_IDLE;
      if (autoRun && typeof this.wasm.hotReloadProgram === 'function') {
        hrCode = this.wasm.hotReloadProgram(len);
      } else {
        this.cancelTimers();
        this.wasm.loadProgram(len);
      }
      this.syncEditorFromWasm();
      if (this.workspaceMode !== 'terminal') {
        this.termEditor.loadText(this.exportWasmProgram());
        this.editFlashMsg =
          hrCode === HOTRELOAD_CODE.PRESERVED
            ? `${prefix} ${entry.filename} live-patchad`
            : `${prefix} ${entry.filename} omladdad`;
        this.editFlashWarn = false;
        this.editConfirmDiscard = false;
        this.renderEditMode();
      }
      if (hrCode === HOTRELOAD_CODE.PRESERVED) {
        const out = this.drainWasmOut();
        if (out) this.appendOutput(out);
        this.updateStatusBadge();
        const st = this.wasm.getStatus();
        if ((st === STATUS.RUNNING || st === STATUS.SLEEPING) && !this.rafId && !this.sleepTimer) {
          this.scheduleExecution();
        }
      } else {
        if (this.termText.length > 0 && !this.termText.endsWith('\n')) {
          this.appendOutput('\n');
        }
        this.appendOutput(
          `${prefix} ${entry.filename} (${this.wasm.getLineCount()} RADER, UTAN WASM-OMLADDNING)\n`
        );
        if (autoRun) {
          if (hrCode !== HOTRELOAD_CODE.RESTARTED) {
            this.appendOutput('RUN\n');
            this.wasm.startRun(-1);
          }
          const out = this.drainWasmOut();
          if (out) this.appendOutput(out);
          this.scheduleExecution();
        } else {
          this.showReadyPrompt();
        }
      }
      if (this.workspaceMode !== 'edit' && !this.isEditorFocused()) {
        this.stageEl.focus();
      }
    } catch (err) {
      this.appendOutput(`\n?Kunde inte ladda om ${entry.filename}: ${err.message}\n`);
      this.showReadyPrompt();
    }
  }

  connectDevHotReload() {
    if (typeof EventSource !== 'function') return;
    const host = window.location && window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') return;
    try {
      const es = new EventSource('./__dev/events');
      this._devEvents = es;
      es.addEventListener('message', async (ev) => {
        let msg = null;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (!msg || msg.type !== 'bas-changed') return;
        await this.loadManifest();
        if (this.currentGame && this.currentGame.id === msg.id) {
          const updated =
            this.manifest.find(
              (m) => m.id === msg.id && (!msg.library || m.library === msg.library)
            ) || this.manifest.find((m) => m.id === msg.id);
          if (updated) this.currentGame = updated;
          const st = this.wasm ? this.wasm.getStatus() : STATUS.IDLE;
          const wasActive =
            st === STATUS.RUNNING || st === STATUS.SLEEPING || st === STATUS.NEED_INPUT;
          await this.hotReloadCurrentGame(wasActive, '[HOT-RELOAD]');
        }
      });
    } catch {
      // Ignore SSE errors in static hosting (e.g. GitHub Pages)
    }
  }

  loadCustomSource(src, label, autoRun) {
    this.cancelTimers();
    this.cancelEditHotReloadTimer();
    this.currentGame = null;
    const len = this.writeInBuf(src);
    this.wasm.loadProgram(len);
    this.editorFileLabel.textContent = label || `${this.wasm.getLineCount()} rader i minnet`;
    this.codeEditor.value = src;
    if (this.termText.length > 0 && !this.termText.endsWith('\n')) {
      this.appendOutput('\n');
    }
    this.appendOutput(`LOADED ${label || 'PROGRAM'} (${this.wasm.getLineCount()} LINES)\n`);
    if (autoRun) {
      this.appendOutput('RUN\n');
      this.wasm.startRun(-1);
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      this.scheduleExecution();
    } else {
      this.showReadyPrompt();
    }
  }

  async submitLine(line) {
    this.bell.unlock();
    const st = this.wasm.getStatus();
    if (st === STATUS.NEED_INPUT) {
      this.appendOutput(line + '\n');
      this.inputLine = '';
      this.cursorPos = 0;
      const len = this.writeInBuf(line);
      this.wasm.provideInput(len);
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      this.scheduleExecution();
      return;
    }

    // Echo user REPL line
    this.appendOutput(line + '\n');
    this.promptVisible = false;
    this.inputLine = '';
    this.cursorPos = 0;
    this.renderInputLine();

    const trimmed = line.trim();
    if (trimmed) {
      if (this.history[this.history.length - 1] !== trimmed) {
        this.history.push(trimmed);
      }
      this.historyIdx = this.history.length;
    } else {
      this.showReadyPrompt();
      return;
    }

    const acCmd = parseAutocompleteCommand(trimmed);
    if (acCmd.isCmd) {
      if (acCmd.error) {
        this.appendOutput(`${acCmd.error}\n`);
      } else {
        const nextState = acCmd.enabled === null ? !this.autocompleteEnabled : acCmd.enabled;
        this.setAutocompleteEnabled(nextState);
        this.appendOutput(
          nextState
            ? 'AUTOCOMPLETE AKTIVERAD (ANVÄND TAB FÖR KOMPLETTERING)\n'
            : 'AUTOCOMPLETE AVSTÄNGD\n'
        );
      }
      this.showReadyPrompt();
      return;
    }

    const widthCmd = parseWidthCommand(trimmed);
    if (widthCmd.isWidthCmd) {
      if (widthCmd.error) {
        this.appendOutput(`${widthCmd.error}\n`);
      } else if (widthCmd.cols === null) {
        const scaleLabel = this.fontAuto ? 'AUTO-SKALA PÅ' : `${this.fontSize}PX`;
        this.appendOutput(
          `TERMINAL: ${this.termCols} KOLUMNER X ${this.termRows} RADER (${scaleLabel})\n`
        );
      } else {
        this.setTermCols(widthCmd.cols);
        this.appendOutput(
          `TERMINALBREDD SATT TILL ${this.termCols} KOLUMNER (${this.termCols}×${this.termRows})\n`
        );
      }
      this.showReadyPrompt();
      return;
    }

    const upper = trimmed.toUpperCase();

    // Terminal REPL extensions: CATALOG / CAT / DIR, RELOAD / RL, and OLD <name> / LOAD <name>
    const catalogMatch = upper.match(/^(?:CATALOG|CAT|DIR)(?:\s+([A-Z0-9_-]+))?$/);
    if (catalogMatch) {
      const arg = catalogMatch[1] || '';
      const filter =
        arg === 'NYA' || arg === 'EXEMPEL' || arg === 'EXAMPLES'
          ? 'examples'
          : arg === 'KLASSIKER' || arg === 'CLASSIC' || arg === '1975'
            ? 'classic'
            : 'all';
      this.printCatalog(filter);
      this.showReadyPrompt();
      return;
    }

    if (upper === 'RELOAD' || upper === 'RL') {
      await this.hotReloadCurrentGame(false);
      return;
    }

    if (upper === 'EDIT' || upper === 'ED') {
      this.setWorkspaceMode('edit');
      return;
    }

    if (upper === 'SPLIT') {
      this.setWorkspaceMode('split');
      return;
    }

    if (upper === 'CONSOLE' || upper === 'GFX') {
      this.setWorkspaceMode('console');
      return;
    }

    if (upper === 'FILES' || upper === 'TEXT') {
      this.setWorkspaceMode('files');
      return;
    }

    const oldMatch = upper.match(/^(?:OLD|LOAD)\s+"?([^"\s]+)"?$/);
    if (oldMatch) {
      const q = oldMatch[1].toLowerCase().replace(/\.bas$/i, '');
      const entry = this.manifest.find(
        (m) => m.id === q || m.title.toLowerCase() === q
      );
      if (!entry) {
        this.appendOutput(`?PROGRAM NOT FOUND: ${oldMatch[1]}\n`);
        this.showReadyPrompt();
        return;
      }
      await this.loadGameEntry(entry, false);
      return;
    }

    const len = this.writeInBuf(trimmed);
    const nextSt = this.wasm.evalLine(len);
    const out = this.drainWasmOut();
    if (out) this.appendOutput(out);

    // Keep editor synchronized if program lines were added/edited/cleared
    if (/^\d+/.test(trimmed) || /^(NEW|SCRATCH|DELETE|DEL)\b/i.test(trimmed)) {
      if (/^(NEW|SCRATCH)\b/i.test(trimmed)) this.currentGame = null;
      this.syncEditorFromWasm();
    }

    if (nextSt === STATUS.RUNNING || nextSt === STATUS.NEED_INPUT || nextSt === STATUS.SLEEPING) {
      this.scheduleExecution();
    } else if (/^\d+/.test(trimmed)) {
      // Entering a numbered program line keeps quiet READY feel or re-prompts cleanly
      this.promptVisible = true;
      this.renderInputLine();
    } else {
      this.showReadyPrompt();
    }
  }

  formatCatalogSection(heading, items) {
    if (!items.length) return '';
    const perRow = Math.max(3, Math.floor(this.termCols / 12));
    let out = `=== ${heading} (${items.length}) ===\n`;
    for (let i = 0; i < items.length; i++) {
      out += items[i].id.toUpperCase().padEnd(11, ' ');
      if ((i + 1) % perRow === 0) out += '\n';
    }
    if (!out.endsWith('\n')) out += '\n';
    return out + '\n';
  }

  printCatalog(filter = 'all') {
    let out = '';
    let shown = 0;
    if (filter === 'all' || filter === 'examples') {
      out += this.formatCatalogSection('NYA EXEMPEL', this.examplesManifest);
      shown += this.examplesManifest.length;
    }
    if (filter === 'all' || filter === 'classic') {
      out += this.formatCatalogSection('101 BASIC COMPUTER GAMES 1975', this.classicManifest);
      shown += this.classicManifest.length;
    }
    if (shown === 0) {
      this.appendOutput('INGA PROGRAM INLADDADE.\n');
      return;
    }
    out += `TOTALT ${shown} PROGRAM. SKRIV "OLD <NAMN>" SEDAN "RUN".\n`;
    this.appendOutput(out);
  }

  handleBreak() {
    this.cancelTimers();
    const st = this.wasm.getStatus();
    if (st === STATUS.RUNNING || st === STATUS.NEED_INPUT || st === STATUS.SLEEPING) {
      this.wasm.breakExecution();
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      this.showReadyPrompt();
    } else {
      this.appendOutput(this.inputLine + '^C\n');
      this.inputLine = '';
      this.cursorPos = 0;
      this.showReadyPrompt();
    }
  }

  setLibraryTab(tab) {
    this.libraryActiveTab = tab === 'examples' ? 'examples' : 'classic';
    const isExamples = this.libraryActiveTab === 'examples';
    if (this.tabLibClassic) {
      this.tabLibClassic.classList.toggle('active', !isExamples);
      this.tabLibClassic.setAttribute('aria-selected', String(!isExamples));
    }
    if (this.tabLibExamples) {
      this.tabLibExamples.classList.toggle('active', isExamples);
      this.tabLibExamples.setAttribute('aria-selected', String(isExamples));
    }
    if (this.libraryDrawerSub) {
      this.libraryDrawerSub.textContent = isExamples
        ? 'Egna BASIC-program och interaktiva demos (examples/)'
        : '101 BASIC Computer Games (March 1975 · Public Domain)';
    }
    if (this.librarySearch) {
      this.librarySearch.placeholder = isExamples
        ? 'Sök nya exempel...'
        : 'Sök spel, beskrivning eller dialekt...';
    }
    this.renderLibrary(this.librarySearch ? this.librarySearch.value : '');
  }

  openLibraryTab(tab = this.libraryActiveTab) {
    this.setLibraryTab(tab);
    this.openDrawer(this.libraryDrawer);
    if (this.librarySearch) this.librarySearch.focus();
  }

  renderLibrary(query) {
    if (this.libraryActiveTab === 'examples') {
      this.renderProgramList(
        this.libraryList,
        this.examplesManifest,
        query,
        'Inga nya exempel matchade sökningen.'
      );
      return;
    }
    this.renderProgramList(
      this.libraryList,
      this.classicManifest,
      query,
      'Inga klassiska spel matchade sökningen.'
    );
  }

  toggleSettingsPopover(forceState = undefined) {
    if (!this.settingsPopover) return;
    const isHidden = this.settingsPopover.classList.contains('hidden');
    const nextOpen = forceState === undefined ? isHidden : Boolean(forceState);
    this.settingsPopover.classList.toggle('hidden', !nextOpen);
    if (this.btnSettings) {
      this.btnSettings.classList.toggle('active', nextOpen);
      this.btnSettings.setAttribute('aria-expanded', String(nextOpen));
    }
  }

  closeSettingsPopover() {
    this.toggleSettingsPopover(false);
  }

  renderProgramList(listEl, items, query, emptyText) {
    if (!listEl) return;
    const q = String(query || '').trim().toLowerCase();
    const filtered = q
      ? items.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            m.id.includes(q) ||
            m.description.toLowerCase().includes(q) ||
            m.dialect.toLowerCase().includes(q)
        )
      : items;

    listEl.innerHTML = '';
    if (filtered.length === 0) {
      const emptyEl = document.createElement('p');
      emptyEl.className = 'drawer-sub';
      emptyEl.textContent = emptyText;
      listEl.appendChild(emptyEl);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const entry of filtered) {
      const card = document.createElement('div');
      card.className = 'game-card';

      const meta = document.createElement('div');
      meta.className = 'game-meta';

      const title = document.createElement('div');
      title.className = 'game-title';
      title.textContent = `${entry.title}`;

      const desc = document.createElement('div');
      desc.className = 'game-desc';
      desc.textContent = entry.description;

      const tags = document.createElement('div');
      tags.className = 'game-tags';
      tags.textContent = `${entry.filename} · ${entry.lines} rader · ${entry.dialect}`;

      meta.appendChild(title);
      meta.appendChild(desc);
      meta.appendChild(tags);

      const actions = document.createElement('div');
      actions.className = 'game-actions';

      const btnPlay = document.createElement('button');
      btnPlay.type = 'button';
      btnPlay.className = 'btn btn-accent';
      btnPlay.textContent = 'Spela';
      btnPlay.addEventListener('click', () => this.loadGameEntry(entry, true));

      const btnLoad = document.createElement('button');
      btnLoad.type = 'button';
      btnLoad.className = 'btn';
      btnLoad.textContent = 'Ladda';
      btnLoad.addEventListener('click', () => this.loadGameEntry(entry, false));

      actions.appendChild(btnPlay);
      actions.appendChild(btnLoad);

      card.appendChild(meta);
      card.appendChild(actions);
      frag.appendChild(card);
    }
    listEl.appendChild(frag);
  }

  openDrawer(drawerEl) {
    this.closeAllDrawers();
    this.closeSettingsPopover();
    drawerEl.classList.add('open');
    drawerEl.setAttribute('aria-hidden', 'false');
    this.drawerBackdrop.classList.remove('hidden');
  }

  closeAllDrawers() {
    this.libraryDrawer.classList.remove('open');
    this.libraryDrawer.setAttribute('aria-hidden', 'true');
    this.editorDrawer.classList.remove('open');
    this.editorDrawer.setAttribute('aria-hidden', 'true');
    this.drawerBackdrop.classList.add('hidden');
  }

  isFullscreen() {
    return isFullscreenActive(document, window, this.fallbackFullscreen);
  }

  syncFullscreenState() {
    const isFs = this.isFullscreen();
    this.appEl.classList.toggle('is-fullscreen', isFs);
    if (this.toolbarEl) this.toolbarEl.classList.remove('revealed');
    if (this.appDockEl) this.appDockEl.classList.remove('revealed');
    if (this.fullscreenIconEl) this.fullscreenIconEl.textContent = isFs ? '✕' : '⛶';
    if (this.fullscreenLabelEl) this.fullscreenLabelEl.textContent = isFs ? 'Avsluta' : 'Full';
    if (this.btnFullscreen) this.btnFullscreen.classList.toggle('active', isFs);
    this.syncTerminalGeometry();
  }

  getNativeFullscreenElement() {
    return (
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement ||
      null
    );
  }

  async toggleFullscreen() {
    const nativeEl = this.getNativeFullscreenElement();
    if (nativeEl) {
      this.fallbackFullscreen = false;
      const exitFn =
        document.exitFullscreen ||
        document.webkitExitFullscreen ||
        document.mozCancelFullScreen ||
        document.msExitFullscreen;
      if (typeof exitFn === 'function') {
        try {
          await Promise.resolve(exitFn.call(document));
        } catch {
          // Ignore exit errors
        }
      }
      this.syncFullscreenState();
      return;
    }

    if (this.fallbackFullscreen) {
      this.fallbackFullscreen = false;
      this.syncFullscreenState();
      return;
    }

    if (isFullscreenActive(document, window, false)) {
      if (this.termText.length > 0 && !this.termText.endsWith('\n')) {
        this.appendOutput('\n');
      }
      this.appendOutput('TRYCK F11 FÖR ATT AVSLUTA WEBBLÄSARENS HELSKÄRMSLÄGE.\n');
      const st = this.wasm ? this.wasm.getStatus() : STATUS.IDLE;
      if (st !== STATUS.RUNNING && st !== STATUS.SLEEPING && st !== STATUS.NEED_INPUT) {
        this.showReadyPrompt();
      }
      this.syncFullscreenState();
      return;
    }

    const targets = [document.documentElement, this.appEl];
    for (const el of targets) {
      if (!el) continue;
      const reqFn =
        el.requestFullscreen ||
        el.webkitRequestFullscreen ||
        el.mozRequestFullScreen ||
        el.msRequestFullscreen;
      if (typeof reqFn !== 'function') continue;
      try {
        await Promise.resolve(reqFn.call(el));
        this.fallbackFullscreen = false;
        this.syncFullscreenState();
        return;
      } catch {
        // Try next target or fall back to in-viewport fullscreen
      }
    }

    this.fallbackFullscreen = true;
    this.syncFullscreenState();
  }

  pushInteractiveKey(e) {
    const st = this.wasm ? this.wasm.getStatus() : STATUS.IDLE;
    if (
      (st === STATUS.RUNNING || st === STATUS.SLEEPING) &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      typeof this.wasm.pushKey === 'function'
    ) {
      let code = 0;
      if (e.key === 'ArrowUp') code = 87;
      else if (e.key === 'ArrowDown') code = 83;
      else if (e.key === 'ArrowLeft') code = 65;
      else if (e.key === 'ArrowRight') code = 68;
      else if (e.key === 'Enter') code = 13;
      else if (e.key.length === 1) code = e.key.toUpperCase().charCodeAt(0);
      if (code > 0) {
        e.preventDefault();
        this.wasm.pushKey(code);
        return true;
      }
    }
    return false;
  }

  bindEvents() {
    // Focus terminal stage on click
    this.stageEl.addEventListener('mousedown', (e) => {
      if (window.getSelection && window.getSelection().toString()) return;
      this.stageEl.focus();
      this.mobileInputEl.focus({ preventScroll: true });
      this.stageEl.focus();
    });

    // Global shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.altKey && e.key === 'Enter') {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }
      if (e.key === 'F1' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        this.setWorkspaceMode('terminal');
        return;
      }
      if (e.key === 'F2' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (this.workspaceMode === 'edit') {
          this.setWorkspaceMode('terminal');
        } else {
          this.setWorkspaceMode('edit', { preserveBuffer: this.workspaceMode !== 'terminal' });
        }
        return;
      }
      if (e.key === 'F3' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (this.workspaceMode === 'split') {
          this.setWorkspaceMode('terminal');
        } else {
          this.setWorkspaceMode('split', { preserveBuffer: this.workspaceMode !== 'terminal' });
        }
        return;
      }
      if (e.key === 'F4' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (this.workspaceMode === 'console') {
          this.setWorkspaceMode('terminal');
        } else {
          this.setWorkspaceMode('console', { preserveBuffer: this.workspaceMode !== 'terminal' });
        }
        return;
      }
      if (e.key === 'F7' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (this.workspaceMode === 'files') {
          this.setWorkspaceMode('terminal');
        } else {
          this.setWorkspaceMode('files');
        }
        return;
      }
      if (
        e.key === 'F6' &&
        (this.workspaceMode === 'split' ||
          this.workspaceMode === 'console' ||
          this.workspaceMode === 'files') &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        if (this.isEditorFocused()) {
          if (this.workspaceMode === 'console' && this.consoleStageEl) this.consoleStageEl.focus();
          else if (this.workspaceMode === 'files' && this.filesStageEl) this.filesStageEl.focus();
          else this.stageEl.focus();
        } else if (this.terminalEditorEl) {
          this.terminalEditorEl.focus();
        }
        return;
      }
      if (e.key === 'F5' && this.workspaceMode !== 'terminal' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        this.saveEditMode(true);
        return;
      }
      if (e.ctrlKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 's' && this.workspaceMode !== 'terminal') {
          e.preventDefault();
          this.saveEditMode(false);
          return;
        }
        if (k === 'k') {
          e.preventDefault();
          if (this.libraryDrawer.classList.contains('open') && this.libraryActiveTab === 'classic') {
            this.closeAllDrawers();
          } else {
            this.openLibraryTab('classic');
          }
          return;
        }
        if (k === 'j') {
          e.preventDefault();
          if (this.libraryDrawer.classList.contains('open') && this.libraryActiveTab === 'examples') {
            this.closeAllDrawers();
          } else {
            this.openLibraryTab('examples');
          }
          return;
        }
        if (k === 'e') {
          e.preventDefault();
          if (this.editorDrawer.classList.contains('open')) this.closeAllDrawers();
          else {
            this.syncEditorFromWasm();
            this.openDrawer(this.editorDrawer);
            this.codeEditor.focus();
          }
          return;
        }
        if (k === 'm') {
          e.preventDefault();
          if (this.toolbarEl) this.toolbarEl.classList.toggle('revealed');
          if (this.appDockEl) this.appDockEl.classList.toggle('revealed');
          return;
        }
        if (k === 'r') {
          e.preventDefault();
          if (this.workspaceMode !== 'terminal') {
            this.saveEditMode(true);
          } else {
            this.btnRun.click();
          }
          return;
        }
      }
      if (e.key === 'Escape') {
        if (this.settingsPopover && !this.settingsPopover.classList.contains('hidden')) {
          e.preventDefault();
          this.closeSettingsPopover();
          return;
        }
        if (this.filesInlineState && this.filesInlineForm && !this.filesInlineForm.classList.contains('hidden')) {
          e.preventDefault();
          this.hideFilesInlineForm();
          return;
        }
        if (this.objEditorModalEl && !this.objEditorModalEl.classList.contains('hidden')) {
          e.preventDefault();
          this.closeObjectEditorModal();
          return;
        }
        const inEditor = this.isEditorFocused();
        if (
          this.workspaceMode === 'edit' ||
          ((this.workspaceMode === 'split' ||
            this.workspaceMode === 'console' ||
            this.workspaceMode === 'files') &&
            inEditor)
        ) {
          e.preventDefault();
          this.setWorkspaceMode('terminal');
          return;
        }
        if (this.autocompleteBoxEl && !this.autocompleteBoxEl.classList.contains('hidden')) {
          e.preventDefault();
          this.acDismissed = true;
          this.updateAutocomplete();
          this.stageEl.focus();
          return;
        }
        if (
          this.libraryDrawer.classList.contains('open') ||
          this.editorDrawer.classList.contains('open')
        ) {
          this.closeAllDrawers();
          this.stageEl.focus();
        } else if (this.fallbackFullscreen) {
          e.preventDefault();
          this.fallbackFullscreen = false;
          this.syncFullscreenState();
          this.stageEl.focus();
        }
      }
    });

    // In-terminal code editor keyboard & mouse navigation + multi-line selection & clipboard
    if (this.terminalEditorEl) {
      this.terminalEditorEl.addEventListener('keydown', (e) => {
        const tTag = e.target && e.target.tagName;
        if (
          tTag === 'INPUT' ||
          tTag === 'SELECT' ||
          tTag === 'TEXTAREA' ||
          (this.objEditorModalEl && this.objEditorModalEl.contains(e.target))
        ) {
          return;
        }
        if (
          e.key === 'F1' ||
          e.key === 'F2' ||
          e.key === 'F3' ||
          e.key === 'F4' ||
          e.key === 'F5' ||
          e.key === 'F6' ||
          e.key === 'F7' ||
          e.key === 'F11' ||
          (e.altKey && e.key === 'Enter')
        ) {
          return;
        }
        if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'v') {
          // Let native paste event fire
          return;
        }
        const vpHeight = (this.termEditorViewport && this.termEditorViewport.clientHeight) || 360;
        const pageRows = Math.max(5, Math.floor(vpHeight / 22));
        const res = this.termEditor.handleKey({
          key: e.key,
          shiftKey: e.shiftKey,
          ctrlKey: e.ctrlKey,
          altKey: e.altKey,
          metaKey: e.metaKey,
          pageRows,
        });
        if (!res.handled) return;
        e.preventDefault();
        e.stopPropagation();

        if (res.action === 'save') {
          this.saveEditMode(false);
        } else if (res.action === 'run') {
          this.saveEditMode(true);
        } else if (res.action === 'exit') {
          this.setWorkspaceMode('terminal');
        } else if (res.action === 'copy') {
          this.copyTextToClipboard(res.text, this.termEditor.hasSelection() ? 'markering' : 'rad');
        } else if (res.action === 'cut') {
          this.copyTextToClipboard(res.text, 'utklipp');
          this.editConfirmDiscard = false;
          this.renderEditMode();
          this.scheduleEditorHotReload();
        } else {
          this.editConfirmDiscard = false;
          if (res.action !== 'select') {
            this.editFlashMsg = '';
            this.editFlashWarn = false;
          }
          this.renderEditMode();
          if (res.action === 'edit') {
            this.scheduleEditorHotReload();
          }
        }
      });
    }

    if (this.termEditorViewport) {
      const editorPosFromEvent = (e) => {
        const lineEl = e.target && e.target.closest ? e.target.closest('.term-editor-line') : null;
        if (lineEl) {
          const rowIdx = Number(lineEl.dataset.row);
          const codeEl = lineEl.querySelector('.term-editor-code');
          let colIdx = 0;
          if (codeEl) {
            const rect = codeEl.getBoundingClientRect();
            const fontSizePx = parseFloat(getComputedStyle(this.termEditorViewport).fontSize || '14') || 14;
            const charW = (this.measureCharWidthRatio() || 0.6) * fontSizePx;
            colIdx = Math.max(0, Math.round((e.clientX - rect.left) / Math.max(4, charW)));
          }
          return { rowIdx, colIdx };
        }
        if (this._editorLineEls.length === 0) return null;
        const rect = this.termEditorViewport.getBoundingClientRect();
        if (e.clientY < rect.top) return { rowIdx: 0, colIdx: 0 };
        const lastRow = this.termEditor.lines.length - 1;
        return { rowIdx: lastRow, colIdx: (this.termEditor.lines[lastRow] || '').length };
      };

      let editorSelecting = false;
      let editorClickStart = null;
      this.termEditorViewport.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const pos = editorPosFromEvent(e);
        if (pos) {
          this.termEditor.setCursor(pos.rowIdx, pos.colIdx, e.shiftKey);
          editorSelecting = true;
          editorClickStart = {
            rowIdx: pos.rowIdx,
            colIdx: pos.colIdx,
            shiftKey: e.shiftKey,
            detail: e.detail,
          };
          this.editConfirmDiscard = false;
          this.editFlashMsg = '';
          this.editFlashWarn = false;
          this.renderEditMode();
        }
        if (this.terminalEditorEl) {
          requestAnimationFrame(() => this.terminalEditorEl.focus());
        }
      });
      window.addEventListener('mousemove', (e) => {
        if (!editorSelecting) return;
        const pos = editorPosFromEvent(e);
        if (!pos) return;
        this.termEditor.setCursor(pos.rowIdx, pos.colIdx, true);
        this.renderEditMode();
      });
      window.addEventListener('mouseup', () => {
        const wasSelecting = editorSelecting;
        const clickStart = editorClickStart;
        editorSelecting = false;
        editorClickStart = null;
        if (
          wasSelecting &&
          clickStart &&
          !clickStart.shiftKey &&
          clickStart.detail === 1 &&
          !this.termEditor.hasSelection()
        ) {
          const lineText = this.termEditor.lines[clickStart.rowIdx] || '';
          const parsedCmd = parseCommandAtColumn(lineText, clickStart.colIdx);
          if (parsedCmd) {
            this.openCommandEditorModal(clickStart.rowIdx, parsedCmd);
          }
        }
      });
      this.termEditorViewport.addEventListener('dblclick', (e) => {
        const lineEl = e.target && e.target.closest ? e.target.closest('.term-editor-line') : null;
        if (!lineEl) return;
        const rowIdx = Number(lineEl.dataset.row);
        const lineLen = (this.termEditor.lines[rowIdx] || '').length;
        this.termEditor.setCursor(rowIdx, 0, false);
        this.termEditor.setCursor(rowIdx, lineLen, true);
        this.renderEditMode();
      });
    }

    // 320x200 graphics console keyboard, interactive 2D drawing/editing & focus handlers
    if (this.consoleStageEl) {
      this.consoleStageEl.addEventListener('mousedown', (e) => {
        const tag = e.target && e.target.tagName;
        if (e.target !== this.gfxCanvas && tag !== 'INPUT') {
          this.consoleStageEl.focus();
        }
      });
      this.consoleStageEl.addEventListener('keydown', (e) => {
        this.bell.unlock();
        const activeTag = document.activeElement && document.activeElement.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
        if (e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'c') {
          e.preventDefault();
          this.handleBreak();
          return;
        }
        if (
          this.consoleDrawTool === 'select' &&
          this.selectedObjLineIndex >= 0 &&
          (e.key === 'Delete' || e.key === 'Backspace')
        ) {
          e.preventDefault();
          this.deleteSelectedObject();
          return;
        }
        this.pushInteractiveKey(e);
      });
    }

    if (this.gfxCanvas) {
      this.gfxCanvas.addEventListener('mousedown', (e) => {
        if (this.consoleStageEl) this.consoleStageEl.focus();
        if (e.button !== 0) return;
        const pt = this.canvasPointFromMouseEvent(e);

        if (this.consoleDrawTool === 'play') {
          const hit = hitTestPhysicsObjects(this.getLivePhysicsObjects(), pt.x, pt.y);
          if (hit) {
            e.preventDefault();
            this.selectedObjLineIndex = hit.lineIndex;
            this.selectPhysicsObject(hit.lineIndex, { focusEditor: false });
            this.openObjectEditorModal(hit.lineIndex);
          }
          return;
        }

        e.preventDefault();

        if (this.consoleDrawTool === 'select') {
          const gw = (this.gfxCanvas && this.gfxCanvas.width) || 320;
          const handleHitR = Math.max(7, Math.round(gw / 36));
          const curSel = this.getSelectedPhysicsObject();
          if (curSel) {
            const handles = this.getObjectHandles(curSel);
            if (Math.hypot(pt.x - handles.rot.x, pt.y - handles.rot.y) <= handleHitR) {
              this._editGizmoDrag = {
                mode: 'rotate',
                lineIndex: curSel.lineIndex,
                startX: pt.x,
                startY: pt.y,
                moved: true,
                draft: { ...curSel },
              };
              this.drawSelectionGizmo(this._editGizmoDrag.draft);
              return;
            }
            if (Math.hypot(pt.x - handles.resize.x, pt.y - handles.resize.y) <= handleHitR) {
              this._editGizmoDrag = {
                mode: 'resize',
                lineIndex: curSel.lineIndex,
                startX: pt.x,
                startY: pt.y,
                moved: true,
                draft: { ...curSel },
              };
              this.drawSelectionGizmo(this._editGizmoDrag.draft);
              return;
            }
          }

          const objects = this.getLivePhysicsObjects();
          const hit = hitTestPhysicsObjects(objects, pt.x, pt.y);
          if (hit) {
            this.selectedObjLineIndex = hit.lineIndex;
            this.selectPhysicsObject(hit.lineIndex, { focusEditor: false });
            this._editGizmoDrag = {
              mode: 'move',
              lineIndex: hit.lineIndex,
              startX: pt.x,
              startY: pt.y,
              moved: false,
              offsetX: pt.x - hit.x,
              offsetY: pt.y - hit.y,
              draft: { ...hit },
            };
          } else {
            this.selectPhysicsObject(-1, { focusEditor: false });
          }
          return;
        }

        this._drawDrag = {
          tool: this.consoleDrawTool,
          x0: pt.x,
          y0: pt.y,
          x1: pt.x,
          y1: pt.y,
        };
        this.drawOverlayPreview(this._drawDrag);
      });
      window.addEventListener('mousemove', (e) => {
        if (this._editGizmoDrag) {
          const pt = this.canvasPointFromMouseEvent(e);
          const drag = this._editGizmoDrag;
          if (!drag.moved && (drag.mode !== 'move' || Math.hypot(pt.x - drag.startX, pt.y - drag.startY) >= 2)) {
            drag.moved = true;
          }
          if (!drag.moved) return;
          const d = drag.draft;
          const gw = (this.gfxCanvas && this.gfxCanvas.width) || 320;
          const gh = (this.gfxCanvas && this.gfxCanvas.height) || 200;
          if (drag.mode === 'move') {
            d.x = Math.max(0, Math.min(gw - 1, Math.round(pt.x - drag.offsetX)));
            d.y = Math.max(0, Math.min(gh - 1, Math.round(pt.y - drag.offsetY)));
          } else if (drag.mode === 'rotate') {
            let deg = Math.round((Math.atan2(pt.y - d.y, pt.x - d.x) * 180) / Math.PI + 90);
            if (e.shiftKey) deg = Math.round(deg / 15) * 15;
            d.angle = normalizeAngleDeg(deg);
          } else if (drag.mode === 'resize') {
            if (d.kind === 'ball') {
              const maxR = Math.max(60, Math.round(Math.min(gw, gh) * 0.45));
              d.r = Math.max(4, Math.min(maxR, Math.round(Math.hypot(pt.x - d.x, pt.y - d.y))));
              d.w = d.r * 2;
              d.h = d.r * 2;
            } else {
              const ang = ((d.angle || 0) * Math.PI) / 180;
              const ca = Math.cos(ang);
              const sa = Math.sin(ang);
              const dx = pt.x - d.x;
              const dy = pt.y - d.y;
              const lx = dx * ca + dy * sa;
              const ly = -dx * sa + dy * ca;
              d.w = Math.max(8, Math.min(gw, Math.round(Math.abs(lx) * 2)));
              d.h = Math.max(6, Math.min(gh, Math.round(Math.abs(ly) * 2)));
            }
          }
          this.drawSelectionGizmo(d);
          return;
        }
        if (!this._drawDrag) return;
        const pt = this.canvasPointFromMouseEvent(e);
        this._drawDrag.x1 = pt.x;
        this._drawDrag.y1 = pt.y;
        this.drawOverlayPreview(this._drawDrag);
      });
      window.addEventListener('mouseup', () => {
        if (this._editGizmoDrag) {
          const drag = this._editGizmoDrag;
          this._editGizmoDrag = null;
          this.selectedObjLineIndex = drag.lineIndex;
          if (!drag.moved) {
            this.openObjectEditorModal(drag.lineIndex);
            return;
          }
          const d = drag.draft;
          const patch =
            d.kind === 'ball'
              ? { x: d.x, y: d.y, r: d.r, angle: d.angle }
              : { x: d.x, y: d.y, w: d.w, h: d.h, angle: d.angle };
          const res = updatePhysicsObjectInCode(this.termEditor.getText(), drag.lineIndex, patch);
          if (res.obj) {
            const label =
              drag.mode === 'rotate'
                ? `↻ Roterade #${res.obj.id} till ${res.obj.angle}°`
                : drag.mode === 'resize'
                ? `↔ Ändrade storlek på #${res.obj.id}`
                : `✥ Flyttade #${res.obj.id} till ${res.obj.x},${res.obj.y}`;
            this.applyCodeEditAndSync(res.text, {
              cursorRow: drag.lineIndex,
              cursorCol: 0,
              runScene: true,
              flashMsg: label,
            });
          }
          return;
        }
        if (!this._drawDrag) return;
        const drag = this._drawDrag;
        this._drawDrag = null;
        this.clearOverlayCanvas();

        const currentText = this.termEditor.getText();
        const existing = parsePhysicsObjectsFromCode(currentText);
        const nextId = allocateNextPhysicsId(existing);
        let obj;
        if (drag.tool === 'ball') {
          const r = Math.max(5, Math.min(60, Math.round(Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0))));
          obj = {
            kind: 'ball',
            id: nextId,
            x: drag.x0,
            y: drag.y0,
            r,
            mass: 1,
            color: this.consoleDrawColor,
            bounce: 0.75,
            fric: 0.2,
          };
        } else {
          const xMin = Math.min(drag.x0, drag.x1);
          const yMin = Math.min(drag.y0, drag.y1);
          const w = Math.max(10, Math.abs(drag.x1 - drag.x0));
          const h = Math.max(8, Math.abs(drag.y1 - drag.y0));
          const isWall = drag.tool === 'wall';
          obj = {
            kind: 'box',
            id: nextId,
            x: Math.round(xMin + w / 2),
            y: Math.round(yMin + h / 2),
            w,
            h,
            mass: isWall ? 0 : 1,
            color: this.consoleDrawColor,
            bounce: isWall ? 0.5 : 0.45,
            fric: 0.3,
          };
        }

        const inserted = insertPhysicsObjectIntoCode(currentText, obj);
        this.selectedObjLineIndex = inserted.lineIndex;
        const rowLabel = inserted.lineNum !== null ? ` på rad ${inserted.lineNum}` : ` på rad #${inserted.lineIndex + 1}`;
        this.applyCodeEditAndSync(inserted.text, {
          cursorRow: inserted.lineIndex,
          cursorCol: 0,
          runScene: true,
          flashMsg: `✦ Ritade ${obj.kind === 'ball' ? 'boll' : (obj.mass === 0 ? 'vägg' : 'låda')} #${inserted.id}${rowLabel}`,
        });
      });
      this.gfxCanvas.addEventListener('dblclick', (e) => {
        if (this.consoleDrawTool !== 'select' && this.consoleDrawTool !== 'play') return;
        const pt = this.canvasPointFromMouseEvent(e);
        const hit = hitTestPhysicsObjects(this.getLivePhysicsObjects(), pt.x, pt.y);
        if (hit) {
          this.openObjectEditorModal(hit.lineIndex);
        }
      });
    }

    // Terminal typing handler
    this.stageEl.addEventListener('keydown', (e) => {
      this.bell.unlock();
      if (e.ctrlKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'c') {
          e.preventDefault();
          this.handleBreak();
          return;
        }
        if (k === 'l') {
          e.preventDefault();
          this.clearTerminalScreen();
          return;
        }
        if (k === 'v') {
          // Let native paste event fire
          return;
        }
      }

      if (this.pushInteractiveKey(e)) return;

      const active = this.promptVisible || (this.wasm && this.wasm.getStatus() === STATUS.NEED_INPUT);
      if (!active) return;

      if (e.key === 'Tab') {
        if (this.autocompleteEnabled && this.promptVisible) {
          e.preventDefault();
          if (this.acDismissed) {
            this.acDismissed = false;
            this.updateAutocomplete();
          }
          if (this.acSuggestions.length > 0) {
            if (e.shiftKey) {
              this.acIndex = (this.acIndex - 1 + this.acSuggestions.length) % this.acSuggestions.length;
              this.updateAutocomplete();
            } else {
              const res = computeTabCompletion(this.inputLine, this.acSuggestions, this.acIndex);
              if (res.nextValue) {
                this.applyAutocompleteValue(res.nextValue);
              }
            }
          }
        }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        this.acDismissed = false;
        this.submitLine(this.inputLine);
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        this.acDismissed = false;
        if (this.cursorPos > 0) {
          this.inputLine =
            this.inputLine.slice(0, this.cursorPos - 1) +
            this.inputLine.slice(this.cursorPos);
          this.cursorPos--;
          this.renderInputLine();
        }
        return;
      }
      if (e.key === 'Delete') {
        e.preventDefault();
        this.acDismissed = false;
        if (this.cursorPos < this.inputLine.length) {
          this.inputLine =
            this.inputLine.slice(0, this.cursorPos) +
            this.inputLine.slice(this.cursorPos + 1);
          this.renderInputLine();
        }
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (this.cursorPos > 0) {
          this.cursorPos--;
          this.renderInputLine();
        }
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (
          this.cursorPos === this.inputLine.length &&
          this.autocompleteEnabled &&
          this.promptVisible &&
          !this.acDismissed &&
          this.acSuggestions.length > 0
        ) {
          this.applyAutocompleteValue(this.acSuggestions[this.acIndex].value);
          return;
        }
        if (this.cursorPos < this.inputLine.length) {
          this.cursorPos++;
          this.renderInputLine();
        }
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        this.cursorPos = 0;
        this.renderInputLine();
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        this.cursorPos = this.inputLine.length;
        this.renderInputLine();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (
          this.autocompleteEnabled &&
          this.promptVisible &&
          !this.acDismissed &&
          this.acSuggestions.length > 0
        ) {
          this.acIndex = (this.acIndex - 1 + this.acSuggestions.length) % this.acSuggestions.length;
          this.updateAutocomplete();
          return;
        }
        if (this.promptVisible && this.history.length > 0) {
          if (this.historyIdx > 0) this.historyIdx--;
          else this.historyIdx = 0;
          this.inputLine = this.history[this.historyIdx] || '';
          this.cursorPos = this.inputLine.length;
          this.renderInputLine();
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (
          this.autocompleteEnabled &&
          this.promptVisible &&
          !this.acDismissed &&
          this.acSuggestions.length > 0
        ) {
          this.acIndex = (this.acIndex + 1) % this.acSuggestions.length;
          this.updateAutocomplete();
          return;
        }
        if (this.promptVisible && this.history.length > 0) {
          if (this.historyIdx < this.history.length - 1) {
            this.historyIdx++;
            this.inputLine = this.history[this.historyIdx];
          } else {
            this.historyIdx = this.history.length;
            this.inputLine = '';
          }
          this.cursorPos = this.inputLine.length;
          this.renderInputLine();
        }
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
        e.preventDefault();
        this.acDismissed = false;
        this.inputLine =
          this.inputLine.slice(0, this.cursorPos) +
          e.key +
          this.inputLine.slice(this.cursorPos);
        this.cursorPos++;
        this.renderInputLine();
      }
    });

    // Multi-line paste support into terminal or in-terminal editor
    window.addEventListener('paste', (e) => {
      if (
        this.workspaceMode !== 'terminal' &&
        this.terminalEditorEl &&
        (document.activeElement === this.terminalEditorEl ||
          this.terminalEditorEl.contains(document.activeElement))
      ) {
        const text = e.clipboardData ? e.clipboardData.getData('text') : '';
        if (!text) return;
        e.preventDefault();
        this.termEditor.insertText(text);
        this.editConfirmDiscard = false;
        this.editFlashMsg = '';
        this.editFlashWarn = false;
        this.renderEditMode();
        this.scheduleEditorHotReload();
        return;
      }
      if (document.activeElement !== this.stageEl) return;
      const text = e.clipboardData ? e.clipboardData.getData('text') : '';
      if (!text) return;
      e.preventDefault();
      const lines = text.split(/\r?\n/);
      if (lines.length === 1) {
        this.inputLine =
          this.inputLine.slice(0, this.cursorPos) +
          lines[0] +
          this.inputLine.slice(this.cursorPos);
        this.cursorPos += lines[0].length;
        this.renderInputLine();
      } else {
        for (const l of lines) {
          if (l.trim().length > 0) {
            this.submitLine(l);
          }
        }
      }
    });

    // Drag-and-drop .bas file onto terminal
    this.stageEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.stageEl.classList.add('drag-over');
    });
    this.stageEl.addEventListener('dragleave', () => {
      this.stageEl.classList.remove('drag-over');
    });
    this.stageEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      this.stageEl.classList.remove('drag-over');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      const text = await file.text();
      this.loadCustomSource(text, file.name, false);
    });

    // App-Dock & Settings controls
    if (this.btnTerminalMode) {
      this.btnTerminalMode.addEventListener('click', () => {
        this.setWorkspaceMode('terminal');
      });
    }
    if (this.btnLibrary) {
      this.btnLibrary.addEventListener('click', () => {
        this.openLibraryTab(this.libraryActiveTab);
      });
    }
    if (this.btnEditMode) {
      this.btnEditMode.addEventListener('click', () => {
        if (this.workspaceMode !== 'edit') {
          this.setWorkspaceMode('edit', {
            preserveBuffer: this.workspaceMode !== 'terminal' && this.workspaceMode !== 'files',
          });
        } else if (this.terminalEditorEl) {
          this.terminalEditorEl.focus();
        }
      });
    }
    if (this.btnSplitMode) {
      this.btnSplitMode.addEventListener('click', () => {
        if (this.workspaceMode !== 'split') {
          this.setWorkspaceMode('split', {
            preserveBuffer: this.workspaceMode !== 'terminal' && this.workspaceMode !== 'files',
          });
        } else if (this.stageEl) {
          this.stageEl.focus();
        }
      });
    }
    if (this.btnConsoleMode) {
      this.btnConsoleMode.addEventListener('click', () => {
        if (this.workspaceMode !== 'console') {
          this.setWorkspaceMode('console', {
            preserveBuffer: this.workspaceMode !== 'terminal' && this.workspaceMode !== 'files',
          });
        } else if (this.consoleStageEl) {
          this.consoleStageEl.focus();
        }
      });
    }
    if (this.btnFilesMode) {
      this.btnFilesMode.addEventListener('click', () => {
        if (this.workspaceMode !== 'files') {
          this.setWorkspaceMode('files');
        } else if (this.filesStageEl) {
          this.filesStageEl.focus();
        }
      });
    }
    if (this.btnSettings) {
      this.btnSettings.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleSettingsPopover();
      });
    }
    if (this.btnSettingsClose) {
      this.btnSettingsClose.addEventListener('click', () => this.closeSettingsPopover());
    }
    window.addEventListener('mousedown', (e) => {
      if (!this.settingsPopover || this.settingsPopover.classList.contains('hidden')) return;
      if (this.settingsPopover.contains(e.target)) return;
      if (this.btnSettings && this.btnSettings.contains(e.target)) return;
      this.closeSettingsPopover();
    });
    if (this.btnTermEditRun) {
      this.btnTermEditRun.addEventListener('click', () => this.saveEditMode(true));
    }
    if (this.btnTermEditRunBasic) {
      this.btnTermEditRunBasic.addEventListener('click', () => this.runActiveWorkspaceBasicFile());
    }
    if (this.btnTermEditSave) {
      this.btnTermEditSave.addEventListener('click', () => this.saveEditMode(false));
    }
    if (this.btnTermEditDownload) {
      this.btnTermEditDownload.addEventListener('click', () => this.downloadActiveWorkspaceFile());
    }
    if (this.btnTermEditHotReload) {
      this.btnTermEditHotReload.addEventListener('click', () => {
        this.setEditorHotReload(!this.editorHotReload, true);
        if (this.terminalEditorEl) this.terminalEditorEl.focus();
      });
    }
    if (this.btnTermEditCopy) {
      this.btnTermEditCopy.addEventListener('click', async () => {
        const hasSel = this.termEditor.hasSelection();
        const text = hasSel ? this.termEditor.getSelectedText() : this.termEditor.getText();
        await this.copyTextToClipboard(text, hasSel ? 'markering' : 'all kod');
        if (this.terminalEditorEl) this.terminalEditorEl.focus();
      });
    }
    if (this.btnTermEditPaste) {
      this.btnTermEditPaste.addEventListener('click', async () => {
        try {
          if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
            const text = await navigator.clipboard.readText();
            if (text) {
              this.termEditor.insertText(text);
              this.editConfirmDiscard = false;
              this.editFlashMsg = `✓ Klistrade in (${text.length} tecken)`;
              this.editFlashWarn = false;
              this.renderEditMode();
              this.scheduleEditorHotReload();
            }
          } else {
            this.editFlashMsg = 'Tryck Ctrl+V i editorn för att klistra in.';
            this.updateEditStatusBar();
          }
        } catch {
          this.editFlashMsg = 'Tryck Ctrl+V i editorn för att klistra in.';
          this.updateEditStatusBar();
        }
        if (this.terminalEditorEl) this.terminalEditorEl.focus();
      });
    }
    if (this.btnTermEditClear) {
      this.btnTermEditClear.addEventListener('click', () => {
        this.clearAllEditorCode();
      });
    }
    if (this.btnDrawPlay) {
      this.btnDrawPlay.addEventListener('click', () => {
        this.setConsoleDrawTool('play');
        if (this.consoleStageEl) this.consoleStageEl.focus();
      });
    }
    if (this.btnDrawSelect) {
      this.btnDrawSelect.addEventListener('click', () => this.setConsoleDrawTool('select'));
    }
    if (this.btnDrawBall) {
      this.btnDrawBall.addEventListener('click', () => this.setConsoleDrawTool('ball'));
    }
    if (this.btnObjModalInfo) {
      this.btnObjModalInfo.addEventListener('click', () => {
        this.setObjModalShowInfo(!this.objModalShowInfo, true);
      });
    }
    if (this.btnObjModalClose) {
      this.btnObjModalClose.addEventListener('click', () => this.closeObjectEditorModal());
    }
    if (this.btnObjModalCancel) {
      this.btnObjModalCancel.addEventListener('click', () => this.closeObjectEditorModal());
    }
    if (this.btnObjModalBall) {
      this.btnObjModalBall.addEventListener('click', () => {
        const state = this._objModalState;
        if (!state || state.cmd === 'PHYSBALL') return;
        const v = state.values;
        v.r = Math.max(4, Math.round(Math.min(Number(v.w) || 16, Number(v.h) || 16) * 0.5));
        state.cmd = 'PHYSBALL';
        state.schema = COMMAND_PARAM_SCHEMAS.PHYSBALL;
        this.renderObjectEditorModalFields();
      });
    }
    if (this.btnObjModalBox) {
      this.btnObjModalBox.addEventListener('click', () => {
        const state = this._objModalState;
        if (!state || state.cmd === 'PHYSBOX') return;
        const v = state.values;
        v.w = Math.max(8, Math.round((Number(v.r) || 8) * 2));
        v.h = Math.max(8, Math.round((Number(v.r) || 8) * 2));
        state.cmd = 'PHYSBOX';
        state.schema = COMMAND_PARAM_SCHEMAS.PHYSBOX;
        this.renderObjectEditorModalFields();
      });
    }
    if (this.objModalEnabledInput) {
      this.objModalEnabledInput.addEventListener('change', () => {
        if (!this._objModalState) return;
        this._objModalState.enabled = Boolean(this.objModalEnabledInput.checked);
        this.updateObjectModalPreview();
      });
    }
    if (this.btnObjModalSave) {
      this.btnObjModalSave.addEventListener('click', () => this.saveObjectEditorModal());
    }
    if (this.btnObjModalDelete) {
      this.btnObjModalDelete.addEventListener('click', () => {
        const state = this._objModalState;
        if (!state) return;
        const id = state.values.id;
        const lineIndex = state.lineIndex;
        this.closeObjectEditorModal();
        const res = removePhysicsObjectFromCode(this.termEditor.getText(), lineIndex);
        this.selectedObjLineIndex = -1;
        this.clearOverlayCanvas();
        this.applyCodeEditAndSync(res.text, {
          cursorRow: Math.max(0, lineIndex - 1),
          cursorCol: 0,
          runScene: true,
          flashMsg: `🗑 Tog bort objekt #${id}`,
        });
      });
    }
    if (this.btnDrawBox) {
      this.btnDrawBox.addEventListener('click', () => this.setConsoleDrawTool('box'));
    }
    if (this.btnDrawWall) {
      this.btnDrawWall.addEventListener('click', () => this.setConsoleDrawTool('wall'));
    }
    if (this.btnNewPhysScene) {
      this.btnNewPhysScene.addEventListener('click', () => {
        let starter = DEFAULT_PHYSICS_SCENE_STARTER;
        if (this.gfxResSelect && this.gfxResSelect.value) {
          const [sw, sh] = this.gfxResSelect.value.split('x').map(Number);
          if (sw > 0 && sh > 0 && (sw !== 320 || sh !== 200)) {
            starter = setGfxResolutionInCode(starter, sw, sh).text;
          }
        }
        this.applyCodeEditAndSync(starter, {
          cursorRow: 0,
          cursorCol: 0,
          runScene: true,
          flashMsg: '✦ Laddade ny 2D fysikscen',
        });
      });
    }
    if (this.physModeSelect) {
      this.physModeSelect.addEventListener('change', () => {
        const mode = Number(this.physModeSelect.value) || 0;
        const res = setPhysicsModeInCode(this.termEditor.getText(), mode);
        const modeNames = ['Geometri', 'Pixlar', 'Hybrid'];
        this.applyCodeEditAndSync(res.text, {
          cursorRow: res.lineIndex,
          cursorCol: 0,
          runScene: true,
          flashMsg: `⚙ Fysikläge: ${modeNames[res.mode] || 'Geometri'} (PHYSMODE ${res.mode})`,
        });
      });
    }
    if (this.gfxResSelect) {
      this.gfxResSelect.addEventListener('change', () => {
        const [w, h] = String(this.gfxResSelect.value || '320x200').split('x').map(Number);
        const res = setGfxResolutionInCode(this.termEditor.getText(), w, h);
        this.syncGfxCanvasResolution(res.w, res.h);
        this.applyCodeEditAndSync(res.text, {
          cursorRow: res.lineIndex,
          cursorCol: 0,
          runScene: true,
          flashMsg: `🖥 Upplösning: ${res.w}×${res.h} (GRES ${res.w}, ${res.h})`,
        });
      });
    }
    if (this.btnFilesNewFile) {
      this.btnFilesNewFile.addEventListener('click', () => {
        const fid = this.getSelectedWorkspaceFolderId();
        const folder = this.workspaceFS.nodes[fid];
        this.showFilesInlineForm({
          mode: 'new-file',
          label: `Ny fil i ${folder ? folder.name : 'Mina filer'}:`,
          defaultValue: 'anteckning.txt',
          targetId: fid,
        });
      });
    }
    if (this.btnFilesNewFolder) {
      this.btnFilesNewFolder.addEventListener('click', () => {
        const fid = this.getSelectedWorkspaceFolderId();
        const folder = this.workspaceFS.nodes[fid];
        this.showFilesInlineForm({
          mode: 'new-folder',
          label: `Ny mapp i ${folder ? folder.name : 'Mina filer'}:`,
          defaultValue: 'Ny mapp',
          targetId: fid,
        });
      });
    }
    if (this.filesUploadInput) {
      this.filesUploadInput.addEventListener('change', async () => {
        const files = Array.from(this.filesUploadInput.files || []);
        this.filesUploadInput.value = '';
        if (files.length === 0) return;
        const folderId = this.getSelectedWorkspaceFolderId();
        let lastCreatedId = null;
        for (const f of files) {
          const text = await f.text();
          let name = f.name || 'importerad.txt';
          let created = createFile(this.workspaceFS, folderId, name, text);
          if (created.error) {
            const dot = name.lastIndexOf('.');
            const stem = dot > 0 ? name.slice(0, dot) : name;
            const ext = dot > 0 ? name.slice(dot) : '';
            for (let n = 2; n <= 99; n++) {
              const candidate = `${stem}-${n}${ext}`;
              created = createFile(this.workspaceFS, folderId, candidate, text);
              if (!created.error) break;
            }
          }
          if (!created.error && created.node) {
            if (this.localDirHandle) {
              const dirH = this.localDirHandles.get(folderId);
              if (dirH && typeof dirH.getFileHandle === 'function') {
                try {
                  const fh = await dirH.getFileHandle(created.node.name, { create: true });
                  const wr = await fh.createWritable();
                  await wr.write(text);
                  await wr.close();
                  created.node._loadedFromDisk = true;
                  this.localFileHandles.set(created.node.id, fh);
                } catch {
                  // Ignore local write error
                }
              }
            }
            this.workspaceFS = created.state;
            lastCreatedId = created.node.id;
          }
        }
        this.persistWorkspaceFS();
        if (lastCreatedId) {
          await this.openWorkspaceFile(lastCreatedId, { focusEditor: true });
        } else {
          this.renderFilesTree();
        }
      });
    }
    if (this.btnFilesFromBasic) {
      this.btnFilesFromBasic.addEventListener('click', async () => {
        const src = (this.wasm ? this.exportWasmProgram() : '') || DEFAULT_PHYSICS_SCENE_STARTER;
        const baseName =
          this.currentGame && this.currentGame.filename
            ? this.currentGame.filename.replace(/\.bas$/i, '')
            : 'program';
        const folderId = this.getSelectedWorkspaceFolderId();
        let res = createFile(this.workspaceFS, folderId, `${baseName}.bas`, src);
        if (res.error) {
          for (let n = 2; n <= 99; n++) {
            res = createFile(this.workspaceFS, folderId, `${baseName}-${n}.bas`, src);
            if (!res.error) break;
          }
        }
        if (!res.error && res.node) {
          if (this.localDirHandle) {
            const dirH = this.localDirHandles.get(folderId);
            if (dirH && typeof dirH.getFileHandle === 'function') {
              try {
                const fh = await dirH.getFileHandle(res.node.name, { create: true });
                const wr = await fh.createWritable();
                await wr.write(src);
                await wr.close();
                res.node._loadedFromDisk = true;
                this.localFileHandles.set(res.node.id, fh);
              } catch {
                // Ignore local write error
              }
            }
          }
          this.workspaceFS = res.state;
          this.persistWorkspaceFS();
          await this.openWorkspaceFile(res.node.id, { focusEditor: true });
        }
      });
    }
    if (this.btnFilesMountLocal) {
      this.btnFilesMountLocal.addEventListener('click', () => {
        if (this.localDirHandle) {
          this.unmountLocalDirectory();
        } else {
          this.mountLocalDirectory();
        }
      });
    }
    if (this.btnFilesRefreshLocal) {
      this.btnFilesRefreshLocal.addEventListener('click', () => {
        this.refreshLocalDirectory();
      });
    }
    if (this.filesSearchInput) {
      this.filesSearchInput.addEventListener('input', () => this.renderFilesTree());
    }
    if (this.btnFilesInlineOk) {
      this.btnFilesInlineOk.addEventListener('click', () => this.submitFilesInlineForm());
    }
    if (this.btnFilesInlineCancel) {
      this.btnFilesInlineCancel.addEventListener('click', () => this.hideFilesInlineForm());
    }
    if (this.filesInlineInput) {
      this.filesInlineInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.submitFilesInlineForm();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.hideFilesInlineForm();
        }
      });
    }
    if (this.btnObjAllOn) {
      this.btnObjAllOn.addEventListener('click', () => {
        const res = setAllPhysicsObjectsEnabled(this.termEditor.getText(), true);
        if (res.changed > 0) {
          this.applyCodeEditAndSync(res.text, {
            runScene: true,
            flashMsg: `💡 Tände ${res.changed} 2D-objekt`,
          });
        }
      });
    }
    if (this.btnObjAllOff) {
      this.btnObjAllOff.addEventListener('click', () => {
        const res = setAllPhysicsObjectsEnabled(this.termEditor.getText(), false);
        if (res.changed > 0) {
          this.applyCodeEditAndSync(res.text, {
            runScene: true,
            flashMsg: `○ Släckte ${res.changed} 2D-objekt`,
          });
        }
      });
    }
    if (this.btnTermEditNewLine) {
      this.btnTermEditNewLine.addEventListener('click', () => {
        this.termEditor.insertLineBelow();
        this.editConfirmDiscard = false;
        this.editFlashMsg = '';
        this.editFlashWarn = false;
        this.renderEditMode();
        this.scheduleEditorHotReload();
        if (this.terminalEditorEl) this.terminalEditorEl.focus();
      });
    }
    if (this.btnTermEditToggleSplit) {
      this.btnTermEditToggleSplit.addEventListener('click', () => {
        const nextMode = this.workspaceMode === 'edit' ? 'split' : 'edit';
        this.setWorkspaceMode(nextMode, { preserveBuffer: true });
      });
    }
    if (this.btnTermEditClose) {
      this.btnTermEditClose.addEventListener('click', () => this.setWorkspaceMode('terminal'));
    }
    if (this.splitResizer && this.workspaceShell) {
      let dragging = false;
      this.splitResizer.addEventListener('mousedown', (e) => {
        if (
          this.workspaceMode !== 'split' &&
          this.workspaceMode !== 'console' &&
          this.workspaceMode !== 'files'
        ) {
          return;
        }
        e.preventDefault();
        dragging = true;
        this.splitResizer.classList.add('dragging');
      });
      window.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const rect = this.workspaceShell.getBoundingClientRect();
        if (rect.width <= 0) return;
        const pct = ((e.clientX - rect.left) / rect.width) * 100;
        if (this.workspaceMode === 'files') {
          this.applyFilesPercent(pct, false);
        } else {
          this.applySplitPercent(pct, false);
          this.syncTerminalGeometry();
        }
      });
      window.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        this.splitResizer.classList.remove('dragging');
        if (this.workspaceMode === 'files') {
          this.applyFilesPercent(this.filesLeftPct, true);
        } else {
          this.applySplitPercent(this.splitLeftPct, true);
          this.syncTerminalGeometry();
        }
      });
      this.splitResizer.addEventListener('dblclick', () => {
        if (this.workspaceMode === 'files') {
          this.applyFilesPercent(28, true);
        } else {
          this.applySplitPercent(50, true);
          this.syncTerminalGeometry();
        }
      });
    }
    if (this.btnEditor) {
      this.btnEditor.addEventListener('click', () => {
        this.closeSettingsPopover();
        this.syncEditorFromWasm();
        this.openDrawer(this.editorDrawer);
        this.codeEditor.focus();
      });
    }
    this.btnRun.addEventListener('click', () => {
      this.bell.unlock();
      this.cancelTimers();
      this.closeAllDrawers();
      if (this.wasm.getLineCount() === 0) {
        this.appendOutput('\n?INGET PROGRAM INLÄST\n');
        this.showReadyPrompt();
        return;
      }
      if (this.termText.length > 0 && !this.termText.endsWith('\n')) {
        this.appendOutput('\n');
      }
      this.appendOutput('RUN\n');
      this.wasm.startRun(-1);
      const out = this.drainWasmOut();
      if (out) this.appendOutput(out);
      this.scheduleExecution();
      this.stageEl.focus();
    });
    this.btnBreak.addEventListener('click', () => {
      this.handleBreak();
      this.stageEl.focus();
    });
    this.btnClear.addEventListener('click', () => {
      this.clearTerminalScreen();
      this.stageEl.focus();
    });

    this.themeSelect.addEventListener('change', () => {
      const v = this.themeSelect.value;
      document.documentElement.setAttribute('data-theme', v);
      localStorage.setItem('basic_theme', v);
      this.stageEl.focus();
    });
    this.colsSelect.addEventListener('change', () => {
      this.setTermCols(this.colsSelect.value);
      this.stageEl.focus();
    });
    this.btnFontDown.addEventListener('click', () => {
      const base = this.fontAuto ? (this.renderedFontSize || this.fontSize) : this.fontSize;
      this.fontAuto = false;
      localStorage.setItem('basic_font_auto', 'off');
      this.btnFontAuto.classList.remove('active');
      this.setFontSize(base - 1);
      this.syncTerminalGeometry();
      this.stageEl.focus();
    });
    this.btnFontUp.addEventListener('click', () => {
      const base = this.fontAuto ? (this.renderedFontSize || this.fontSize) : this.fontSize;
      this.fontAuto = false;
      localStorage.setItem('basic_font_auto', 'off');
      this.btnFontAuto.classList.remove('active');
      this.setFontSize(base + 1);
      this.syncTerminalGeometry();
      this.stageEl.focus();
    });
    this.btnFontAuto.addEventListener('click', () => {
      this.fontAuto = !this.fontAuto;
      localStorage.setItem('basic_font_auto', this.fontAuto ? 'on' : 'off');
      this.btnFontAuto.classList.toggle('active', this.fontAuto);
      this.syncTerminalGeometry();
      this.stageEl.focus();
    });
    this.btnAutocomplete.addEventListener('click', () => {
      this.setAutocompleteEnabled(!this.autocompleteEnabled);
      this.stageEl.focus();
    });
    this.btnCrt.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-crt') === 'on' ? 'off' : 'on';
      document.documentElement.setAttribute('data-crt', next);
      this.btnCrt.classList.toggle('active', next === 'on');
      localStorage.setItem('basic_crt', next);
      this.stageEl.focus();
    });
    this.btnSound.addEventListener('click', () => {
      this.bell.enabled = !this.bell.enabled;
      this.btnSound.classList.toggle('active', this.bell.enabled);
      localStorage.setItem('basic_sound', this.bell.enabled ? 'on' : 'off');
      if (this.bell.enabled) this.bell.ring();
      this.stageEl.focus();
    });
    this.btnFullscreen.addEventListener('click', () => {
      this.toggleFullscreen().finally(() => this.stageEl.focus());
    });

    const onNativeFsChange = () => {
      if (this.getNativeFullscreenElement()) {
        this.fallbackFullscreen = false;
      }
      this.syncFullscreenState();
    };
    document.addEventListener('fullscreenchange', onNativeFsChange);
    document.addEventListener('webkitfullscreenchange', onNativeFsChange);
    document.addEventListener('mozfullscreenchange', onNativeFsChange);
    document.addEventListener('MSFullscreenChange', onNativeFsChange);
    if (typeof window.matchMedia === 'function') {
      const fsMedia = window.matchMedia('(display-mode: fullscreen)');
      if (typeof fsMedia.addEventListener === 'function') {
        fsMedia.addEventListener('change', () => this.syncFullscreenState());
      }
    }
    window.addEventListener('resize', () => {
      this.syncFullscreenState();
      this.syncTerminalGeometry();
    });
    if (typeof ResizeObserver === 'function' && this.scrollEl) {
      this._resizeObserver = new ResizeObserver(() => this.syncTerminalGeometry());
      this._resizeObserver.observe(this.scrollEl);
    }

    // Drawers
    this.drawerBackdrop.addEventListener('click', () => {
      this.closeAllDrawers();
      this.stageEl.focus();
    });
    for (const btn of document.querySelectorAll('.close-drawer')) {
      btn.addEventListener('click', () => {
        this.closeAllDrawers();
        this.stageEl.focus();
      });
    }
    if (this.tabLibClassic) {
      this.tabLibClassic.addEventListener('click', () => {
        this.setLibraryTab('classic');
        if (this.librarySearch) this.librarySearch.focus();
      });
    }
    if (this.tabLibExamples) {
      this.tabLibExamples.addEventListener('click', () => {
        this.setLibraryTab('examples');
        if (this.librarySearch) this.librarySearch.focus();
      });
    }
    if (this.librarySearch) {
      this.librarySearch.addEventListener('input', () => {
        this.renderLibrary(this.librarySearch.value);
      });
    }

    // Editor controls
    this.btnLoadAndRun.addEventListener('click', () => {
      this.closeAllDrawers();
      this.loadCustomSource(this.codeEditor.value, 'EDITOR.BAS', true);
      this.stageEl.focus();
    });
    this.btnLoadOnly.addEventListener('click', () => {
      this.closeAllDrawers();
      this.loadCustomSource(this.codeEditor.value, 'EDITOR.BAS', false);
      this.stageEl.focus();
    });
    this.fileUploadInput.addEventListener('change', async () => {
      const f = this.fileUploadInput.files && this.fileUploadInput.files[0];
      if (!f) return;
      const text = await f.text();
      this.codeEditor.value = text;
      this.editorFileLabel.textContent = f.name;
      this.fileUploadInput.value = '';
    });
    this.btnDownloadBas.addEventListener('click', () => {
      const text = this.codeEditor.value || this.exportWasmProgram();
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = this.currentGame ? this.currentGame.filename : 'program.bas';
      a.click();
      URL.revokeObjectURL(url);
    });
    this.btnClearEditor.addEventListener('click', () => {
      this.currentGame = null;
      this.codeEditor.value = '';
      this.editorFileLabel.textContent = 'Nytt program';
      this.codeEditor.focus();
    });

    this.syncFullscreenState();
  }
}

const app = new BasicTerminalApp();
app.start().catch((err) => {
  console.error(err);
  const el = document.getElementById('terminalOutput');
  if (el) el.textContent = `?FATAL INIT ERROR: ${err.message}\n`;
});
