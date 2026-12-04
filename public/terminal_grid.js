// Pure terminal column/row & auto-fit font geometry helpers.

export const MIN_TERM_COLS = 40;
export const MAX_TERM_COLS = 132;
export const DEFAULT_TERM_COLS = 80;
export const TERMINAL_WIDTH_PRESETS = [72, 80, 132];

export function clampTermCols(cols) {
  const n = Number.parseInt(String(cols ?? ''), 10);
  if (!Number.isFinite(n)) return DEFAULT_TERM_COLS;
  return Math.max(MIN_TERM_COLS, Math.min(MAX_TERM_COLS, n));
}

export function computeTerminalGeometry({
  viewportWidth,
  viewportHeight,
  cols = DEFAULT_TERM_COLS,
  minRows = 24,
  charWidthRatio = 0.6,
  lineHeight = 1.28,
  paddingX = 48,
  paddingY = 54,
  minFontPx = 8,
  maxFontPx = 28,
  manualFontPx = null,
}) {
  const safeCols = clampTermCols(cols);
  const ratio = Number.isFinite(charWidthRatio) && charWidthRatio > 0.2 ? charWidthRatio : 0.6;
  const lh = Number.isFinite(lineHeight) && lineHeight > 0.5 ? lineHeight : 1.28;
  const availW = Math.max(160, (Number(viewportWidth) || 800) - paddingX);
  const availH = Math.max(120, (Number(viewportHeight) || 600) - paddingY);

  let fontSize;
  if (manualFontPx !== null && Number.isFinite(Number(manualFontPx)) && Number(manualFontPx) > 0) {
    fontSize = Math.max(minFontPx, Math.min(maxFontPx, Number(manualFontPx)));
  } else {
    const fitByWidth = availW / (safeCols * ratio);
    const fitByHeight = availH / (minRows * lh);
    const rawFit = Math.floor(Math.min(fitByWidth, fitByHeight) * 2) / 2;
    fontSize = Math.max(minFontPx, Math.min(maxFontPx, rawFit));
  }

  const visibleCols = Math.max(1, Math.floor(availW / (fontSize * ratio)));
  const visibleRows = Math.max(1, Math.floor(availH / (fontSize * lh)));

  return {
    cols: safeCols,
    rows: visibleRows,
    visibleCols,
    fontSize,
    overflowsWidth: visibleCols < safeCols,
  };
}

export function parseWidthCommand(line) {
  const trimmed = String(line || '').trim();
  const match = trimmed.match(/^(?:WIDTH|MARGIN)(?:\s+(.*))?$/i);
  if (!match) return { isWidthCmd: false };
  const arg = (match[1] || '').trim();
  if (!arg) return { isWidthCmd: true, cols: null };
  if (!/^\d+$/.test(arg)) {
    return {
      isWidthCmd: true,
      cols: null,
      error: '?OGILTIG BREDD (ANGE 40-132 KOLUMNER)',
    };
  }
  const n = Number.parseInt(arg, 10);
  if (n < MIN_TERM_COLS || n > MAX_TERM_COLS) {
    return {
      isWidthCmd: true,
      cols: null,
      error: '?OGILTIG BREDD (ANGE 40-132 KOLUMNER)',
    };
  }
  return { isWidthCmd: true, cols: n };
}
