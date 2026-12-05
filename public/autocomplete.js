// Pure command and game-filename autocomplete helpers for the BASIC terminal REPL.

export const REPL_COMMANDS = [
  { name: 'OLD', trailingSpace: true, description: 'Ladda inbyggt spel i minnet' },
  { name: 'LOAD', trailingSpace: true, description: 'Ladda inbyggt spel i minnet' },
  { name: 'RUN', trailingSpace: false, description: 'Kör programmet i minnet' },
  { name: 'LIST', trailingSpace: false, description: 'Visa programkod (LIST [från-till])' },
  { name: 'EDIT', trailingSpace: false, description: 'Öppna redigeringsläge (navigera & ändra kod med pilar)' },
  { name: 'ED', trailingSpace: false, description: 'Kortkommando för EDIT' },
  { name: 'SPLIT', trailingSpace: false, description: 'Split-läge: kör till vänster och redigera till höger' },
  { name: 'CONSOLE', trailingSpace: false, description: 'Konsol 320×200: bit-grafik till vänster och kod till höger' },
  { name: 'GFX', trailingSpace: false, description: 'Kortkommando för CONSOLE (320×200 grafik)' },
  { name: 'CATALOG', trailingSpace: false, description: 'Lista klassiska spel och nya exempel' },
  { name: 'CAT', trailingSpace: false, description: 'Kortkommando för CATALOG' },
  { name: 'DIR', trailingSpace: false, description: 'Lista alla inbyggda spel' },
  { name: 'RELOAD', trailingSpace: false, description: 'Ladda om aktiv .BAS utan WASM-omladdning' },
  { name: 'RL', trailingSpace: false, description: 'Kortkommando för RELOAD' },
  { name: 'NEW', trailingSpace: false, description: 'Rensa program i minnet' },
  { name: 'SCRATCH', trailingSpace: false, description: 'Rensa program i minnet' },
  { name: 'DELETE', trailingSpace: true, description: 'Radera programrader' },
  { name: 'DEL', trailingSpace: true, description: 'Kortkommando för DELETE' },
  { name: 'CONT', trailingSpace: false, description: 'Fortsätt efter STOP eller Ctrl+C' },
  { name: 'CLEAR', trailingSpace: false, description: 'Nollställ variabler i minnet' },
  { name: 'CLS', trailingSpace: false, description: 'Rensa terminalfönstret' },
  { name: 'WIDTH', trailingSpace: true, description: 'Ändra skärmbredd (40-132 kolumner)' },
  { name: 'MARGIN', trailingSpace: true, description: 'Alias för WIDTH (40-132 kolumner)' },
  { name: 'AUTOCOMPLETE', trailingSpace: true, description: 'Slå på/av autocomplete (ON|OFF)' },
  { name: 'HELP', trailingSpace: false, description: 'Visa terminalkommandon' },
  { name: 'BYE', trailingSpace: false, description: 'Avsluta aktiv session' },
  { name: 'PRINT', trailingSpace: true, description: 'Utvärdera och skriv ut direktuttryck' },
];

const WIDTH_PRESETS = [
  { value: '72', detail: '72 kolumner (ASR-33)' },
  { value: '80', detail: '80 kolumner (VT100)' },
  { value: '132', detail: '132 kolumner (LA36)' },
];

const AUTOCOMPLETE_ARGS = [
  { value: 'ON', detail: 'Aktivera autocomplete' },
  { value: 'OFF', detail: 'Stäng av autocomplete' },
];

export function getCommonPrefix(strings) {
  if (!strings || strings.length === 0) return '';
  let prefix = String(strings[0] || '').toUpperCase();
  for (let i = 1; i < strings.length; i++) {
    const s = String(strings[i] || '').toUpperCase();
    let j = 0;
    const max = Math.min(prefix.length, s.length);
    while (j < max && prefix.charCodeAt(j) === s.charCodeAt(j)) {
      j++;
    }
    prefix = prefix.slice(0, j);
    if (!prefix) break;
  }
  return prefix;
}

export function getAutocompleteSuggestions(inputLine, manifest = []) {
  const raw = String(inputLine || '');
  const trimmedLeft = raw.replace(/^\s+/, '');
  if (!trimmedLeft || /^\d/.test(trimmedLeft)) return [];

  // File completion for OLD <name> / LOAD <name>
  const fileMatch = trimmedLeft.match(/^(OLD|LOAD)\s+("?)([^\s"]*)$/i);
  if (fileMatch) {
    const verb = fileMatch[1].toUpperCase();
    const quote = fileMatch[2] || '';
    const query = (fileMatch[3] || '').toUpperCase();
    const list = Array.isArray(manifest) ? manifest : [];

    const prefixHits = [];
    const substringHits = [];
    for (const entry of list) {
      const id = String(entry.id || '').toUpperCase();
      const fname = String(entry.filename || '').toUpperCase();
      const title = String(entry.title || '').toUpperCase();
      if (!id) continue;
      if (!query || id.startsWith(query) || fname.startsWith(query) || title.startsWith(query)) {
        prefixHits.push(entry);
      } else if (id.includes(query) || title.includes(query)) {
        substringHits.push(entry);
      }
    }

    const chosen = prefixHits.length > 0 ? prefixHits : substringHits;
    chosen.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    return chosen.map((entry) => {
      const idUpper = String(entry.id).toUpperCase();
      const baseDetail = entry.description || entry.filename || '';
      const detail = entry.library === 'examples' ? `[NYA EXEMPEL] ${baseDetail}` : baseDetail;
      return {
        value: `${verb} ${quote}${idUpper}`,
        label: idUpper,
        detail,
        kind: 'file',
      };
    });
  }

  // Width presets for WIDTH <cols> / MARGIN <cols>
  const widthMatch = trimmedLeft.match(/^(WIDTH|MARGIN)\s+(\S*)$/i);
  if (widthMatch) {
    const verb = widthMatch[1].toUpperCase();
    const query = widthMatch[2] || '';
    return WIDTH_PRESETS
      .filter((p) => !query || p.value.startsWith(query))
      .map((p) => ({
        value: `${verb} ${p.value}`,
        label: p.value,
        detail: p.detail,
        kind: 'arg',
      }));
  }

  // Arguments for AUTOCOMPLETE <ON|OFF>
  const acMatch = trimmedLeft.match(/^AUTOCOMPLETE\s+(\S*)$/i);
  if (acMatch) {
    const query = (acMatch[1] || '').toUpperCase();
    return AUTOCOMPLETE_ARGS
      .filter((a) => !query || a.value.startsWith(query))
      .map((a) => ({
        value: `AUTOCOMPLETE ${a.value}`,
        label: a.value,
        detail: a.detail,
        kind: 'arg',
      }));
  }

  // Bare command completion (no whitespace yet)
  if (!/\s/.test(trimmedLeft)) {
    const upper = trimmedLeft.toUpperCase();
    return REPL_COMMANDS
      .filter((cmd) => cmd.name.startsWith(upper))
      .map((cmd) => ({
        value: cmd.name + (cmd.trailingSpace ? ' ' : ''),
        label: cmd.name,
        detail: cmd.description,
        kind: 'command',
      }));
  }

  return [];
}

export function computeTabCompletion(inputLine, suggestions, activeIdx = 0) {
  if (!Array.isArray(suggestions) || suggestions.length === 0) {
    return { nextValue: null, accepted: false };
  }
  if (suggestions.length === 1) {
    return { nextValue: suggestions[0].value, accepted: true };
  }

  const trimmedLeft = String(inputLine || '').replace(/^\s+/, '');
  const common = getCommonPrefix(suggestions.map((s) => s.value));
  if (common.length > trimmedLeft.length) {
    return { nextValue: common, accepted: false };
  }

  const safeIdx = Math.max(0, Math.min(activeIdx, suggestions.length - 1));
  return { nextValue: suggestions[safeIdx].value, accepted: true };
}

export function parseAutocompleteCommand(line) {
  const trimmed = String(line || '').trim();
  const match = trimmed.match(/^AUTOCOMPLETE(?:\s+(.*))?$/i);
  if (!match) return { isCmd: false };
  const arg = (match[1] || '').trim().toUpperCase();
  if (!arg) return { isCmd: true, enabled: null };
  if (arg === 'ON' || arg === 'PÅ' || arg === '1') {
    return { isCmd: true, enabled: true };
  }
  if (arg === 'OFF' || arg === 'AV' || arg === '0') {
    return { isCmd: true, enabled: false };
  }
  return {
    isCmd: true,
    enabled: null,
    error: '?ANVÄND: AUTOCOMPLETE ON|OFF',
  };
}
