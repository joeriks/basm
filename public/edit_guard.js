// Pure fullscreen & program-editing guards shared between the browser UI and unit tests.

export function isProgramEditCommand(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed) return false;
  if (/^\d+/.test(trimmed)) return true;
  return /^(?:NEW|SCRATCH|DELETE|DEL)(?:\s|$|\d|-)/i.test(trimmed);
}

export function isFullscreenActive(doc, win, fallbackFullscreen = false) {
  if (fallbackFullscreen) return true;
  const hasDomFs = Boolean(
    doc &&
      (doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement)
  );
  if (hasDomFs) return true;
  if (win && typeof win.matchMedia === 'function') {
    try {
      if (win.matchMedia('(display-mode: fullscreen)').matches) {
        return true;
      }
    } catch {
      // Ignore matchMedia errors
    }
  }
  if (
    win &&
    win.screen &&
    win.screen.width > 0 &&
    win.screen.height > 0 &&
    Math.abs(Number(win.innerWidth) - Number(win.screen.width)) <= 2 &&
    Math.abs(Number(win.innerHeight) - Number(win.screen.height)) <= 2
  ) {
    return true;
  }
  return false;
}

export function canEditProgram(isFullscreen) {
  return Boolean(isFullscreen);
}

export function shouldBlockTerminalSubmission({ status, needInputStatus, line, isFullscreen }) {
  if (status === needInputStatus) return false;
  if (canEditProgram(isFullscreen)) return false;
  return isProgramEditCommand(line);
}

export function shouldBlockTerminalPaste({ status, needInputStatus, text, isFullscreen }) {
  if (status === needInputStatus) return false;
  if (canEditProgram(isFullscreen)) return false;
  return String(text || '')
    .split(/\r?\n/)
    .some((line) => isProgramEditCommand(line));
}
