// Pure virtual workspace filesystem for text & BASIC files with folders (zero DOM dependencies).

export const WORKSPACE_FS_STORAGE_KEY = 'basm_workspace_fs_v1';

let idCounter = 1;
function makeId(prefix = 'node') {
  idCounter = (idCounter + 1) % 1000000;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

function cloneState(state) {
  const nodes = {};
  for (const [id, n] of Object.entries((state && state.nodes) || {})) {
    nodes[id] = {
      ...n,
      children: Array.isArray(n.children) ? [...n.children] : [],
    };
  }
  return {
    version: 1,
    activeFileId: state && state.activeFileId ? state.activeFileId : null,
    selectedFolderId: state && state.selectedFolderId ? state.selectedFolderId : 'root',
    nodes,
  };
}

export function createDefaultWorkspaceFS() {
  const now = Date.now();
  return {
    version: 1,
    activeFileId: 'file_welcome',
    selectedFolderId: 'folder_notes',
    nodes: {
      root: {
        id: 'root',
        name: 'Mina filer',
        type: 'folder',
        parentId: null,
        expanded: true,
        updatedAt: now,
        children: ['folder_notes', 'folder_basic'],
      },
      folder_notes: {
        id: 'folder_notes',
        name: 'Anteckningar',
        type: 'folder',
        parentId: 'root',
        expanded: true,
        updatedAt: now,
        children: ['file_welcome', 'file_todo'],
      },
      folder_basic: {
        id: 'folder_basic',
        name: 'BASIC-projekt',
        type: 'folder',
        parentId: 'root',
        expanded: true,
        updatedAt: now,
        children: ['file_demo_bas'],
      },
      file_welcome: {
        id: 'file_welcome',
        name: 'välkommen.txt',
        type: 'file',
        parentId: 'folder_notes',
        updatedAt: now,
        content: [
          'Välkommen till text- och filredigeraren i BASIC-WASM!',
          '',
          'Här kan du skriva helt vanlig text (.txt, .md, anteckningar, kod)',
          'samt organisera dina filer i mappar.',
          '',
          'Tips:',
          '- Klicka på "+ Fil" eller "+ Mapp" för att skapa nya filer och mappar.',
          '- Dra och släpp filer eller mappar för att flytta dem mellan mappar.',
          '- Tryck Ctrl+S för att spara manuellt (sparas annars automatiskt i webbläsaren).',
          '- Klicka på "📂 Lokal mapp" om du vill öppna och redigera en riktig mapp på datorn.',
          '- Filer som slutar på .bas kan köras direkt med "▶ Kör i BASIC" eller F5.',
        ].join('\n'),
      },
      file_todo: {
        id: 'file_todo',
        name: 'att-göra.md',
        type: 'file',
        parentId: 'folder_notes',
        updatedAt: now,
        content: [
          '# Att göra',
          '',
          '- [x] Prova textredigeraren med filer och mappar',
          '- [ ] Testa olika grafikupplösningar med GRES 480, 270',
          '- [ ] Skriv egna anteckningar eller BASIC-program',
        ].join('\n'),
      },
      file_demo_bas: {
        id: 'file_demo_bas',
        name: 'studsboll.bas',
        type: 'file',
        parentId: 'folder_basic',
        updatedAt: now,
        content: [
          'REM Enkel 2D-fysik sparad som .bas-fil',
          'GRES 320, 200',
          'PHYSINIT 0, 420',
          'PHYSBOUNDS 0, 14, 320, 196, 0.8',
          'PHYSBOX 0, 160, 185, 220, 10, 0, 4, 0.5, 0.3, 355',
          'PHYSBALL 1, 110, 45, 11, 1, 10, 0.85, 0.2',
          '',
          'LOOP:',
          'GCLS 1',
          'GTEXT 8, 4, "FIL: STUDSBOLL.BAS", 7, 1',
          'PHYSSTEP 0.033, 4',
          'PHYSDRAW 7',
          'VSYNC 25',
          'GOTO LOOP',
        ].join('\n'),
      },
    },
  };
}

export function serializeWorkspaceFS(state) {
  return JSON.stringify(state);
}

export function deserializeWorkspaceFS(raw) {
  if (!raw) return createDefaultWorkspaceFS();
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || !parsed.nodes || !parsed.nodes.root) {
      return createDefaultWorkspaceFS();
    }
    const clean = cloneState(parsed);
    const root = clean.nodes.root;
    if (!root || root.type !== 'folder') {
      return createDefaultWorkspaceFS();
    }
    root.parentId = null;
    // Rebuild valid parent/children links and verify active ids
    for (const [id, node] of Object.entries(clean.nodes)) {
      if (node.type === 'folder') {
        node.children = Array.isArray(node.children)
          ? node.children.filter((cid) => Boolean(clean.nodes[cid]))
          : [];
        node.expanded = node.expanded !== false;
      } else {
        node.type = 'file';
        node.content = typeof node.content === 'string' ? node.content : '';
        delete node.children;
      }
      if (id !== 'root' && (!node.parentId || !clean.nodes[node.parentId])) {
        node.parentId = 'root';
        if (!root.children.includes(id)) root.children.push(id);
      }
    }
    if (!clean.selectedFolderId || !clean.nodes[clean.selectedFolderId] || clean.nodes[clean.selectedFolderId].type !== 'folder') {
      clean.selectedFolderId = 'root';
    }
    if (clean.activeFileId && (!clean.nodes[clean.activeFileId] || clean.nodes[clean.activeFileId].type !== 'file')) {
      clean.activeFileId = null;
    }
    return clean;
  } catch {
    return createDefaultWorkspaceFS();
  }
}

export function normalizeNodeName(name) {
  const s = String(name || '').trim();
  if (!s) return { ok: false, name: '', error: 'Namnet kan inte vara tomt.' };
  if (s === '.' || s === '..' || s.includes('/') || s.includes('\\') || s.includes('..')) {
    return { ok: false, name: s, error: 'Namnet får inte innehålla / , \\ eller "..".' };
  }
  if (/[\x00-\x1f]/.test(s)) {
    return { ok: false, name: s, error: 'Namnet innehåller ogiltiga tecken.' };
  }
  return { ok: true, name: s };
}

export function isBasicFileName(name) {
  return /\.bas$/i.test(String(name || '').trim());
}

export function getNodePath(state, nodeId) {
  if (!state || !state.nodes || !state.nodes[nodeId]) return '';
  if (nodeId === 'root') return state.nodes.root.name || 'Mina filer';
  const parts = [];
  let cur = state.nodes[nodeId];
  let guard = 0;
  while (cur && cur.id !== 'root' && guard++ < 64) {
    parts.unshift(cur.name);
    cur = cur.parentId ? state.nodes[cur.parentId] : null;
  }
  return parts.join('/');
}

export function getChildren(state, folderId = 'root') {
  if (!state || !state.nodes) return [];
  const folder = state.nodes[folderId];
  if (!folder || folder.type !== 'folder' || !Array.isArray(folder.children)) return [];
  const list = folder.children.map((id) => state.nodes[id]).filter(Boolean);
  list.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name, 'sv', { sensitivity: 'base' });
  });
  return list;
}

export function hasSiblingName(state, parentId, name, excludeId = null) {
  const folder = state && state.nodes ? state.nodes[parentId] : null;
  if (!folder || folder.type !== 'folder' || !Array.isArray(folder.children)) return false;
  const target = String(name || '').trim().toLowerCase();
  return folder.children.some((cid) => {
    if (cid === excludeId) return false;
    const child = state.nodes[cid];
    return child && child.name.toLowerCase() === target;
  });
}

function collectFolderIds(state, folderId) {
  const folder = state.nodes[folderId];
  if (!folder || folder.type !== 'folder') return 'root';
  return folderId;
}

export function createFolder(state, parentId, name) {
  const norm = normalizeNodeName(name);
  if (!norm.ok) return { state, node: null, error: norm.error };
  const next = cloneState(state);
  const pid = collectFolderIds(next, parentId || next.selectedFolderId || 'root');
  if (hasSiblingName(next, pid, norm.name)) {
    return { state, node: null, error: `Det finns redan ett objekt med namnet "${norm.name}".` };
  }
  const id = makeId('dir');
  const node = {
    id,
    name: norm.name,
    type: 'folder',
    parentId: pid,
    expanded: true,
    updatedAt: Date.now(),
    children: [],
  };
  next.nodes[id] = node;
  next.nodes[pid].children.push(id);
  next.nodes[pid].expanded = true;
  next.selectedFolderId = id;
  return { state: next, node };
}

export function createFile(state, parentId, name, content = '') {
  const norm = normalizeNodeName(name);
  if (!norm.ok) return { state, node: null, error: norm.error };
  const next = cloneState(state);
  const pid = collectFolderIds(next, parentId || next.selectedFolderId || 'root');
  if (hasSiblingName(next, pid, norm.name)) {
    return { state, node: null, error: `Det finns redan en fil med namnet "${norm.name}".` };
  }
  const id = makeId('file');
  const node = {
    id,
    name: norm.name,
    type: 'file',
    parentId: pid,
    updatedAt: Date.now(),
    content: String(content || ''),
  };
  next.nodes[id] = node;
  next.nodes[pid].children.push(id);
  next.nodes[pid].expanded = true;
  next.activeFileId = id;
  next.selectedFolderId = pid;
  return { state: next, node };
}

export function renameNode(state, nodeId, newName) {
  if (nodeId === 'root') {
    return { state, node: null, error: 'Rotmappen kan inte byta namn.' };
  }
  const norm = normalizeNodeName(newName);
  if (!norm.ok) return { state, node: null, error: norm.error };
  const next = cloneState(state);
  const node = next.nodes[nodeId];
  if (!node) return { state, node: null, error: 'Objektet hittades inte.' };
  const pid = node.parentId || 'root';
  if (hasSiblingName(next, pid, norm.name, nodeId)) {
    return { state, node: null, error: `Det finns redan ett objekt med namnet "${norm.name}".` };
  }
  node.name = norm.name;
  node.updatedAt = Date.now();
  return { state: next, node };
}

function collectSubtreeIds(nodes, id, acc = []) {
  const n = nodes[id];
  if (!n) return acc;
  acc.push(id);
  if (n.type === 'folder' && Array.isArray(n.children)) {
    for (const cid of n.children) {
      collectSubtreeIds(nodes, cid, acc);
    }
  }
  return acc;
}

export function deleteNode(state, nodeId) {
  if (nodeId === 'root') {
    return { state, deletedIds: [], error: 'Rotmappen kan inte tas bort.' };
  }
  const next = cloneState(state);
  const node = next.nodes[nodeId];
  if (!node) return { state, deletedIds: [], error: 'Objektet hittades inte.' };
  const parent = next.nodes[node.parentId];
  if (parent && Array.isArray(parent.children)) {
    parent.children = parent.children.filter((cid) => cid !== nodeId);
  }
  const deletedIds = collectSubtreeIds(next.nodes, nodeId, []);
  const deletedSet = new Set(deletedIds);
  for (const id of deletedIds) {
    delete next.nodes[id];
  }
  if (next.selectedFolderId && deletedSet.has(next.selectedFolderId)) {
    next.selectedFolderId = parent ? parent.id : 'root';
  }
  if (next.activeFileId && deletedSet.has(next.activeFileId)) {
    const firstRemainingFile = Object.values(next.nodes).find((n) => n.type === 'file');
    next.activeFileId = firstRemainingFile ? firstRemainingFile.id : null;
  }
  return { state: next, deletedIds };
}

function isDescendant(nodes, ancestorId, candidateId) {
  let cur = nodes[candidateId];
  let guard = 0;
  while (cur && guard++ < 64) {
    if (cur.id === ancestorId) return true;
    cur = cur.parentId ? nodes[cur.parentId] : null;
  }
  return false;
}

export function moveNode(state, nodeId, targetFolderId) {
  if (nodeId === 'root') {
    return { state, error: 'Rotmappen kan inte flyttas.' };
  }
  const next = cloneState(state);
  const node = next.nodes[nodeId];
  const target = next.nodes[targetFolderId];
  if (!node || !target || target.type !== 'folder') {
    return { state, error: 'Ogiltig målmapp.' };
  }
  if (node.parentId === targetFolderId) {
    return { state: next };
  }
  if (node.type === 'folder' && isDescendant(next.nodes, nodeId, targetFolderId)) {
    return { state, error: 'Kan inte flytta en mapp in i sig själv eller en undermapp.' };
  }
  if (hasSiblingName(next, targetFolderId, node.name, nodeId)) {
    return { state, error: `Målmappen innehåller redan "${node.name}".` };
  }
  const oldParent = next.nodes[node.parentId];
  if (oldParent && Array.isArray(oldParent.children)) {
    oldParent.children = oldParent.children.filter((cid) => cid !== nodeId);
  }
  node.parentId = targetFolderId;
  node.updatedAt = Date.now();
  target.children.push(nodeId);
  target.expanded = true;
  return { state: next };
}

export function updateFileContent(state, fileId, content) {
  const next = cloneState(state);
  const file = next.nodes[fileId];
  if (!file || file.type !== 'file') {
    return { state, node: null };
  }
  file.content = String(content ?? '');
  file.updatedAt = Date.now();
  return { state: next, node: file };
}

export function toggleFolderExpanded(state, folderId, expanded = undefined) {
  const next = cloneState(state);
  const folder = next.nodes[folderId];
  if (!folder || folder.type !== 'folder') return { state };
  folder.expanded = expanded === undefined ? !folder.expanded : Boolean(expanded);
  return { state: next };
}

export function getWordAndLineStats(text) {
  const s = String(text || '');
  const lines = s.length === 0 ? 1 : s.replace(/\r\n?/g, '\n').split('\n').length;
  const trimmed = s.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  return { lines, words, chars: s.length };
}
