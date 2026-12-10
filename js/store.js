// Armazenamento local persistente.
//  - Configuração (atletas, percursos, treinos, definições) e aula ativa: localStorage (escrita síncrona = sem perdas).
//  - Histórico de sessões: IndexedDB (mais espaço). Fallback para localStorage.

const KEY = 'stride.data.v1';
const ACTIVE = 'stride.active.v1';
const ACTIVE_PREV = 'stride.active.prev.v1';
const LS_SESSIONS = 'stride.sessions.v1';

export const DEFAULT_SETTINGS = {
  minGap: 1.5, // s — proteção contra toque duplo
  sound: true,
  countdownBeeps: true,
  passBeep: true,
  voice: false,
  ignoreSilent: false,
  keepAwake: true,
  view: 'cards', // cards | grid | table
};

export const state = {
  athletes: [],
  routes: [],
  plans: [],
  settings: { ...DEFAULT_SETTINGS },
  active: null,
  sessions: [],
  storageOk: true,
  idbOk: false,
};

// ------------------------------------------------------------- IndexedDB
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('sem IndexedDB'));
    const req = indexedDB.open('stride', 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' });
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  return dbp;
}
function tx(mode, fn) {
  return db().then(
    (d) =>
      new Promise((res, rej) => {
        const t = d.transaction('sessions', mode);
        const st = t.objectStore('sessions');
        const r = fn(st);
        t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      })
  );
}

// ------------------------------------------------------------- load / save
export async function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      state.athletes = d.athletes || [];
      state.routes = d.routes || [];
      state.plans = d.plans || [];
      state.settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) };
    }
    const a = localStorage.getItem(ACTIVE);
    state.active = a ? JSON.parse(a) : null;
  } catch (e) {
    console.error(e);
    state.storageOk = false;
  }
  try {
    state.sessions = (await tx('readonly', (st) => st.getAll())) || [];
    state.idbOk = true;
    // migra eventuais sessões guardadas em fallback
    const ls = localStorage.getItem(LS_SESSIONS);
    if (ls) {
      const arr = JSON.parse(ls);
      for (const s of arr) if (!state.sessions.find((x) => x.id === s.id)) { await tx('readwrite', (st) => st.put(s)); state.sessions.push(s); }
      localStorage.removeItem(LS_SESSIONS);
    }
  } catch (e) {
    console.warn('IndexedDB indisponível, a usar localStorage', e);
    state.idbOk = false;
    try { state.sessions = JSON.parse(localStorage.getItem(LS_SESSIONS) || '[]'); } catch { state.sessions = []; }
  }
  state.sessions.sort((a, b) => (b.startWall || b.createdAt) - (a.startWall || a.createdAt));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

export function saveConfig() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      v: 1, athletes: state.athletes, routes: state.routes, plans: state.plans, settings: state.settings,
    }));
    state.storageOk = true;
  } catch (e) {
    state.storageOk = false;
    console.error(e);
  }
}

export function saveActive() {
  try {
    if (state.active) localStorage.setItem(ACTIVE, JSON.stringify(state.active));
    else localStorage.removeItem(ACTIVE);
    state.storageOk = true;
  } catch (e) {
    state.storageOk = false;
    console.error(e);
  }
}

/** Guarda cópia da aula ativa antes de ser fechada (rede de segurança). */
export function backupActive() {
  try { if (state.active) localStorage.setItem(ACTIVE_PREV, JSON.stringify(state.active)); } catch {}
}
export function getActiveBackup() {
  try { return JSON.parse(localStorage.getItem(ACTIVE_PREV) || 'null'); } catch { return null; }
}

export async function putSession(s) {
  const i = state.sessions.findIndex((x) => x.id === s.id);
  if (i >= 0) state.sessions[i] = s; else state.sessions.unshift(s);
  state.sessions.sort((a, b) => (b.startWall || b.createdAt) - (a.startWall || a.createdAt));
  if (state.idbOk) {
    await tx('readwrite', (st) => st.put(JSON.parse(JSON.stringify(s))));
  } else {
    localStorage.setItem(LS_SESSIONS, JSON.stringify(state.sessions));
  }
}

export async function removeSession(id) {
  state.sessions = state.sessions.filter((s) => s.id !== id);
  if (state.idbOk) await tx('readwrite', (st) => st.delete(id));
  else localStorage.setItem(LS_SESSIONS, JSON.stringify(state.sessions));
}

// ------------------------------------------------------------- backup completo
export function exportAll() {
  return {
    app: 'running-coach-timer',
    v: 1,
    exportedAt: Date.now(),
    athletes: state.athletes,
    routes: state.routes,
    plans: state.plans,
    settings: state.settings,
    sessions: state.sessions,
    active: state.active,
  };
}

/** Junta (merge) dados importados, sem duplicar ids. Devolve contagens. */
export async function importAll(data, { replace = false } = {}) {
  const c = { athletes: 0, routes: 0, plans: 0, sessions: 0 };
  if (replace) {
    state.athletes = []; state.routes = []; state.plans = [];
  }
  for (const k of ['athletes', 'routes', 'plans']) {
    for (const item of data[k] || []) {
      if (!item || !item.id) continue;
      const i = state[k].findIndex((x) => x.id === item.id);
      if (i >= 0) state[k][i] = item; else state[k].push(item);
      c[k]++;
    }
  }
  if (data.settings && replace) state.settings = { ...DEFAULT_SETTINGS, ...data.settings };
  saveConfig();
  for (const s of data.sessions || []) {
    if (!s || !s.id) continue;
    await putSession(s);
    c.sessions++;
  }
  return c;
}
