// =====================================================================
// Running Coach Timer — interface
// =====================================================================
import * as C from './core.js';
import {
  state as S, load, saveConfig, saveActive, putSession, removeSession,
  exportAll, importAll, backupActive, getActiveBackup,
} from './store.js';

const APP_VERSION = '9'; // igual ao número da cache em sw.js

// ------------------------------------------------------------- utilitários
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const byName = (a, b) => a.name.localeCompare(b.name, 'pt', { sensitivity: 'base' });
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isTouch = matchMedia('(pointer: coarse)').matches;

const ICON = {
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M5 5l10 7-10 7zM19 5v14"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
};

const COLORS = ['', '#ff4d4f', '#ff7a45', '#ffb020', '#ffe14d', '#39ff14', '#2bd9a0', '#3aa0ff', '#7a7cff', '#b26bff', '#ff5ec4', '#9aa4ae'];

// ------------------------------------------------------------- estado de UI
const ui = {
  tab: 'aula',
  screen: null,
  params: {},
  draft: null,
  dirty: false,
  setup: null,
  lastCd: null,
  goFor: null,
  domCache: {},
};

// ------------------------------------------------------------- som / voz / ecrã
const Snd = {
  ctx: null,
  unlock() {
    try {
      if (S.settings.ignoreSilent && navigator.audioSession) navigator.audioSession.type = 'playback';
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state !== 'running') this.ctx.resume();
      const b = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = b;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch (e) { /* sem áudio */ }
  },
  tone(freq, dur, { vol = 0.6, type = 'sine', when = 0 } = {}) {
    if (!S.settings.sound || !this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + when;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
      g.gain.setValueAtTime(vol, t0 + Math.max(0.01, dur - 0.04));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
    } catch (e) {}
  },
  countdown() { if (S.settings.countdownBeeps) this.tone(880, 0.13, { vol: 0.5 }); },
  go() { this.tone(1320, 0.6, { vol: 0.6, type: 'square' }); },
  change(iv) {
    if (!iv) { this.tone(660, 0.22); this.tone(990, 0.22, { when: 0.25 }); this.tone(1320, 0.5, { when: 0.5 }); return; }
    if (iv.type === 'recovery') this.tone(520, 0.6, { type: 'triangle', vol: 0.7 });
    else { this.tone(1320, 0.16, { type: 'square', vol: 0.4 }); this.tone(1320, 0.45, { type: 'square', vol: 0.4, when: 0.2 }); }
  },
  pass() { if (S.settings.passBeep) this.tone(1600, 0.05, { vol: 0.3 }); },
  speak(text) {
    if (!S.settings.voice || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-PT';
      u.rate = 1.05;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (e) {}
  },
};
const speechDur = (ms) => {
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60), r = s % 60;
  const parts = [];
  if (m) parts.push(`${m} ${m === 1 ? 'minuto' : 'minutos'}`);
  if (r) parts.push(`${r} segundos`);
  return parts.join(' e ');
};
const buzz = (p) => {
  try {
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p);
  } catch (e) {}
};

let wakeLock = null;
async function updateWake() {
  const want = S.settings.keepAwake && S.active && S.active.status !== 'finished' && document.visibilityState === 'visible';
  if (want && !wakeLock && 'wakeLock' in navigator) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) {}
  } else if (!want && wakeLock) {
    try { await wakeLock.release(); } catch (e) {}
    wakeLock = null;
  }
}

// ------------------------------------------------------------- toast / folhas
function toast(msg, { action, onAction, ms = 2600 } = {}) {
  const root = $('#toast-root');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) el.querySelector('button').onclick = () => { el.remove(); onAction && onAction(); };
  root.appendChild(el);
  while (root.children.length > 3) root.firstChild.remove();
  setTimeout(() => el.remove(), action ? Math.max(ms, 5000) : ms);
}

const sheets = [];
function openSheet({ title, render, foot, actions = {}, full = false, backdropClose = true, onClose, onInput }) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="sheet ${full ? 'full' : ''}" role="dialog"><div class="sheet-head"><h2></h2><button class="icon-btn" data-close aria-label="Fechar">${ICON.x}</button></div><div class="sheet-body"></div><div class="sheet-foot"></div></div>`;
  const body = bg.querySelector('.sheet-body');
  const footEl = bg.querySelector('.sheet-foot');
  bg.querySelector('h2').textContent = title;
  const sh = {
    bg, body, actions, closed: false,
    refresh() {
      const st = body.scrollTop;
      body.innerHTML = render(sh);
      const f = foot ? foot(sh) : '';
      footEl.innerHTML = f;
      footEl.classList.toggle('hidden', !f);
      body.scrollTop = st;
    },
    close(silent) {
      if (sh.closed) return;
      sh.closed = true;
      bg.remove();
      const i = sheets.indexOf(sh);
      if (i >= 0) sheets.splice(i, 1);
      if (!silent && onClose) onClose();
    },
  };
  bg.addEventListener('click', (e) => {
    if (e.target === bg && backdropClose) return sh.close();
    if (e.target.closest('[data-close]')) return sh.close();
    const b = e.target.closest('[data-sact]');
    if (b && actions[b.dataset.sact]) actions[b.dataset.sact](b, e, sh);
  });
  if (onInput) bg.addEventListener('input', (e) => onInput(e, sh));
  $('#modal-root').appendChild(bg);
  sheets.push(sh);
  sh.refresh();
  return sh;
}

function confirmBox(title, msg, { ok = 'Confirmar', cancel = 'Cancelar', danger = false } = {}) {
  return new Promise((res) => {
    let done = false;
    const fin = (v) => { if (done) return; done = true; res(v); };
    openSheet({
      title,
      render: () => `<p class="muted">${msg}</p>`,
      foot: () => `<button class="btn" data-sact="no">${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-sact="yes">${esc(ok)}</button>`,
      actions: { yes: (b, e, sh) => { sh.close(true); fin(true); }, no: (b, e, sh) => { sh.close(true); fin(false); } },
      onClose: () => fin(false),
    });
  });
}

function promptBox(title, { value = '', label = '', placeholder = '', inputmode = 'text', ok = 'Guardar', help = '' } = {}) {
  return new Promise((res) => {
    let done = false;
    const fin = (v) => { if (done) return; done = true; res(v); };
    const sh = openSheet({
      title,
      render: () => `<label class="f"><span>${esc(label)}</span><input class="inp" id="prompt-inp" inputmode="${inputmode}" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off"></label>${help ? `<p class="small muted">${help}</p>` : ''}`,
      foot: () => `<button class="btn" data-sact="no">Cancelar</button><button class="btn primary" data-sact="yes">${esc(ok)}</button>`,
      actions: {
        yes: (b, e, s) => { const v = $('#prompt-inp', s.bg).value; s.close(true); fin(v); },
        no: (b, e, s) => { s.close(true); fin(null); },
      },
      onClose: () => fin(null),
    });
    const inp = $('#prompt-inp', sh.bg);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { sh.close(true); fin(inp.value); } });
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
  });
}

// ------------------------------------------------------------- partilha / download
async function deliverFile(filename, blob) {
  const file = new File([blob], filename, { type: blob.type });
  if (isIOS && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
  toast(`Ficheiro criado: ${filename}`);
}
const fileSafe = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\-]+/g, '_').replace(/_+/g, '_').slice(0, 60);

// ------------------------------------------------------------- navegação
function go(tab, screen = null, params = {}) {
  ui.tab = tab;
  ui.screen = screen;
  ui.params = params;
  render(true);
}

async function guardDraft() {
  if (ui.draft && ui.dirty) {
    const ok = await confirmBox('Alterações por guardar', 'Sair sem guardar as alterações?', { ok: 'Sair sem guardar', danger: true });
    if (!ok) return false;
  }
  ui.draft = null;
  ui.dirty = false;
  return true;
}

function render(resetScroll = false) {
  const view = $('#view');
  const st = view.scrollTop;
  const live = ui.tab === 'aula' && S.active && !ui.screen;
  document.body.classList.toggle('live', !!live);
  document.body.classList.toggle('hide-tabs', !!live);
  $$('#tabs button').forEach((b) => {
    b.classList.toggle('on', b.dataset.tab === ui.tab);
    if (b.dataset.tab === 'aula') b.querySelector('span').textContent = S.active ? 'Aula ●' : 'Aula';
  });
  let html = '';
  try {
    html = VIEWS[ui.tab]();
  } catch (e) {
    console.error(e);
    html = `<div class="errors">Erro ao mostrar o ecrã: ${esc(e.message)}</div><button class="btn" data-act="goHome">Voltar</button>`;
  }
  view.innerHTML = html;
  ui.domCache = {};
  view.scrollTop = resetScroll ? 0 : st;
  if (live) tick(true);
}

const VIEWS = {
  aula() {
    if (ui.screen === 'settings') return viewSettings();
    if (S.active) return viewLive();
    return viewSetup();
  },
  atletas() {
    if (ui.screen === 'athlete') return viewAthlete(ui.params.id);
    return viewAthletes();
  },
  percursos() {
    if (ui.screen === 'route') return viewRouteEditor();
    return viewRoutes();
  },
  treinos() {
    if (ui.screen === 'plan') return viewPlanEditor();
    return viewPlans();
  },
  historico() {
    if (ui.screen === 'session') return viewSession(ui.params.id);
    if (ui.screen === 'compare') return viewCompare();
    if (ui.screen === 'athlete') return viewAthlete(ui.params.id);
    return viewHistory();
  },
};

const backBtn = (act, label = 'Voltar') => `<button class="btn ghost sm" data-act="${act}" style="padding-left:4px">${ICON.back}${esc(label)}</button>`;

// =====================================================================
// AULA — preparação
// =====================================================================
function ensureSetup() {
  if (ui.setup) return ui.setup;
  const last = S.settings.lastSetup || {};
  const routeId = S.routes.find((r) => r.id === last.routeId) ? last.routeId : S.routes[0]?.id || '';
  const planId = S.plans.find((p) => p.id === last.planId) ? last.planId : '';
  const ids = (last.ids || []).filter((id) => S.athletes.find((a) => a.id === id));
  ui.setup = { routeId, planId, ids, name: '' };
  return ui.setup;
}

function routeSummary(r) {
  const pts = r.points.map((p) => `${esc(p.name)} <b>${C.fmtDist(p.dist)}</b>`).join(' · ');
  return `<div class="small muted">Volta ${C.fmtDist(r.lapDistance)} · ${r.points.length} ponto${r.points.length === 1 ? '' : 's'} ${r.precise ? '<span class="pill ok">medido</span>' : '<span class="pill est">≈ estimado</span>'}</div><div class="small" style="margin-top:4px">${pts}</div>`;
}

function timelineBar(plan) {
  const ivs = C.expandPlan(plan);
  const tot = ivs.reduce((a, b) => a + (b.dur || 30000), 0) || 1;
  return `<div class="timeline">${ivs.map((iv) => `<div title="${esc(iv.name)}" style="flex:${(iv.dur || 30000) / tot};background:${iv.color}${iv.dur ? '' : ';opacity:.45'}"></div>`).join('')}</div>`;
}

function planSummary(p) {
  const total = C.planTotalSec(p);
  const manual = C.planHasManual(p);
  return `${timelineBar(p)}<div class="small muted">${p.blocks.length} bloco${p.blocks.length === 1 ? '' : 's'} · ${C.expandPlan(p).length} intervalos · ${C.fmtDur(total)}${manual ? ' + manual' : ''}</div>
  <div class="small" style="margin-top:6px">${p.blocks.map((b) => `<div class="row" style="gap:6px;margin:3px 0"><span class="dot" style="background:${C.blockColor(b)}"></span><span>${b.reps > 1 ? `<b>${b.reps}×</b> ` : ''}${esc(b.name)} ${C.fmtDurHuman(b.duration)}${b.start ? ` <span class="accent">@ ${esc(b.start)}</span>` : ''}${b.rest > 0 ? ` <span class="muted">+ ${esc(b.restName || 'Recuperação')} ${C.fmtDurHuman(b.rest)}</span>` : ''}</span></div>`).join('')}</div>`;
}

function viewSetup() {
  const su = ensureSetup();
  const route = S.routes.find((r) => r.id === su.routeId);
  const plan = S.plans.find((p) => p.id === su.planId);
  const athletes = [...S.athletes].sort(byName);
  const sel = new Set(su.ids);
  const backup = getActiveBackup();
  return `
  <div class="topbar"><h1>Nova aula</h1><button class="icon-btn" data-act="openSettings" aria-label="Definições">${ICON.gear}</button></div>
  ${!S.storageOk ? '<div class="errors">Atenção: não foi possível gravar no armazenamento local.</div>' : ''}
  <label class="f"><span>Nome da aula (opcional)</span><input class="inp" id="setup-name" placeholder="Aula ${C.fmtDateTime(Date.now())}" value="${esc(su.name)}" autocomplete="off"></label>

  <h3>Percurso</h3>
  ${S.routes.length ? `
    <select class="inp" data-act-change="setupRoute">${S.routes.map((r) => `<option value="${r.id}" ${r.id === su.routeId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
    ${route ? `<div class="card" style="margin-top:8px">${routeSummary(route)}</div>` : ''}`
    : `<div class="empty">Ainda não há percursos.<br><br><button class="btn primary" data-act="newRoute">Criar percurso</button></div>`}

  <h3>Treino</h3>
  <select class="inp" data-act-change="setupPlan">
    <option value="">Sem treino — só cronómetro geral</option>
    ${S.plans.map((p) => `<option value="${p.id}" ${p.id === su.planId ? 'selected' : ''}>${esc(p.name)} (${C.fmtDur(C.planTotalSec(p))})</option>`).join('')}
  </select>
  ${plan ? `<div class="card" style="margin-top:8px">${planSummary(plan)}</div>` : ''}
  ${plan && route ? setupStartsHTML(plan, route) : ''}

  <div class="row between"><h3>Atletas <span class="badge-num">${sel.size}</span></h3>
    <div class="row" style="gap:6px"><button class="btn sm" data-act="setupAll">Todos</button><button class="btn sm" data-act="setupNone">Nenhum</button></div></div>
  <div class="row" style="margin-bottom:8px"><input class="inp grow" id="quick-ath" placeholder="Adicionar atleta rápido…" autocomplete="off" enterkeyhint="done"><button class="icon-btn" data-act="quickAddAthlete" aria-label="Adicionar">${ICON.plus}</button></div>
  ${athletes.length ? `<div class="list">${athletes.map((a) => `
    <div class="item sel-item ${sel.has(a.id) ? 'on' : ''}" data-act="setupToggle" data-id="${a.id}">
      <span class="title grow ellipsis">${esc(a.name)}</span>
      <input type="checkbox" ${sel.has(a.id) ? 'checked' : ''} style="width:24px;height:24px;accent-color:var(--accent);pointer-events:none">
    </div>`).join('')}</div>` : '<div class="empty">Adicione atletas acima ou no separador Atletas.</div>'}

  <div style="height:14px"></div>
  <button class="btn primary big block" data-act="prepareSession" ${!route || !sel.size ? 'style="opacity:.45"' : ''}>PREPARAR AULA</button>
  ${!route ? '<p class="small warn-t" style="text-align:center">Falta escolher o percurso (crie-o em Percursos).</p>'
    : !sel.size ? '<p class="small warn-t" style="text-align:center">Falta selecionar os atletas desta aula: toque nos nomes acima (ou em <b>Todos</b>) até ficarem com ✔ verde.</p>'
    : '<p class="small muted" style="text-align:center">Depois de preparar, todos começam em simultâneo ao tocar em INICIAR.</p>'}
  <p class="xs dim" style="text-align:center">Versão ${APP_VERSION}</p>
  `;
}

function setupStartsHTML(plan, route) {
  const ivs = C.expandPlan(plan);
  const missing = C.applyStarts(ivs, C.normalizeRoute(route));
  const sum = startsSummaryHTML(ivs);
  if (!sum && !missing.length) return `<div class="card small" style="margin-top:8px"><b>Partida de cada série</b><div class="muted" style="margin-top:4px">Nenhuma série tem partida definida: a sequência de pontos continua sempre de onde cada atleta ficou. Para definir, edite o treino (campo "Partida da série") ou toque em Alterar depois de preparar a aula.</div></div>`;
  return `<div class="card small" style="margin-top:8px"><b>Partida de cada série</b><div style="margin-top:6px">${sum}</div>
    ${missing.length ? `<div class="errors" style="margin-top:8px">Não existe${missing.length > 1 ? 'm' : ''} no percurso "${esc(route.name)}": ${missing.map((m) => `<b>${esc(m)}</b>`).join(', ')}. Essas séries continuam onde estão — pode escolher a partida depois de preparar a aula.</div>` : ''}
    <div class="xs muted" style="margin-top:6px">Pode alterar depois de preparar (e durante a aula, no menu ⋯).</div></div>`;
}

function createSession() {
  const su = ensureSetup();
  const route = C.normalizeRoute(S.routes.find((r) => r.id === su.routeId));
  const planSrc = S.plans.find((p) => p.id === su.planId);
  const plan = planSrc ? C.clone(planSrc) : null;
  const ids = su.ids.filter((id) => S.athletes.find((a) => a.id === id));
  const roster = ids.map((id) => S.athletes.find((a) => a.id === id)).sort(byName);
  const nameInput = $('#setup-name');
  const name = (nameInput && nameInput.value.trim()) || `Aula ${C.fmtDateTime(Date.now())}`;
  const intervals = C.expandPlan(plan);
  C.applyStarts(intervals, route);
  return {
    id: C.uid(),
    v: 1,
    name,
    createdAt: Date.now(),
    route,
    plan,
    intervals,
    athletes: roster.map((a) => ({ id: a.id, name: a.name, startT: 0 })),
    passes: Object.fromEntries(roster.map((a) => [a.id, []])),
    status: 'ready',
    startWall: null,
    pauses: [],
    ivLog: [],
    endElapsed: null,
    endedAt: null,
  };
}

// =====================================================================
// AULA — ecrã ao vivo
// =====================================================================
function viewLive() {
  const s = S.active;
  const view = S.settings.view || 'cards';
  const est = !s.route.precise;
  return `
  <div class="live-head" id="live-head">
    <div class="clock-row">
      <div class="gclock clock" id="gclock">0:00<span class="t">.0</span></div>
      <div class="right">
        <div class="status ${s.status}" id="lstatus">${{ ready: 'Pronto', running: 'Em curso', paused: 'Pausa', finished: 'Terminado' }[s.status]}</div>
        <div class="xs muted ellipsis" style="max-width:160px">${esc(s.route.name)}${est ? ' · <span class="warn-t">≈ estim.</span>' : ''}</div>
        <div class="xs muted ellipsis" style="max-width:160px" id="lplanpos">${s.plan ? esc(s.plan.name) : 'Sem treino'}</div>
      </div>
    </div>
    ${s.intervals.length ? `<div id="ivbox">${ivBoxInner()}</div>` : ''}
  </div>
  <div class="live-body">
    <div class="live-tools">
      <div class="seg">
        <button class="${view === 'cards' ? 'on' : ''}" data-act="setView" data-v="cards">Cartões</button>
        <button class="${view === 'grid' ? 'on' : ''}" data-act="setView" data-v="grid">Grelha</button>
        <button class="${view === 'table' ? 'on' : ''}" data-act="setView" data-v="table">Tabela</button>
      </div>
      ${view !== 'table' ? `<div id="order-tools">${orderToolsHTML()}</div>` : ''}
    </div>
    ${s.status === 'ready' ? `<div class="info" style="margin-bottom:10px">${s.athletes.length} atletas prontos. Toque em <b>INICIAR</b> para arrancar o cronómetro de todos em simultâneo${S.settings.startCountdown !== false ? ' (contagem 3-2-1)' : ''}.</div>
      ${s.intervals.length ? `<div class="card small" style="margin-bottom:10px"><div class="row between"><b>Partida de cada série</b><button class="btn sm" data-act="editStarts">Alterar</button></div><div id="ready-starts" style="margin-top:6px">${startsSummaryHTML(s.intervals) || 'Nenhuma partida definida: a sequência de pontos continua sempre.'}</div></div>` : ''}` : ''}
    <div id="athletes">${athletesHTML()}</div>
  </div>
  <div class="ctrl" id="ctrl">${ctrlHTML()}</div>`;
}

function ctrlHTML() {
  const s = S.active;
  if (s.status === 'ready') {
    return `<button class="btn more" data-act="liveMenu" aria-label="Mais">${ICON.more}</button>
      <button class="btn" data-act="cancelSession" style="flex:0 0 100px">Cancelar</button>
      <button class="btn primary" data-act="startSession" style="font-size:20px">${ICON.play} INICIAR</button>`;
  }
  if (s.status === 'paused') {
    return `<button class="btn primary" data-act="resumeSession">${ICON.play} Retomar</button>
      <button class="btn danger" data-act="finishSession">${ICON.stop} Terminar</button>
      <button class="btn more" data-act="liveMenu" aria-label="Mais">${ICON.more}</button>`;
  }
  const ts = C.timelineState(s, C.elapsedAt(s, Date.now()));
  const canSkip = ts.hasPlan && !ts.done;
  return `<button class="btn" data-act="pauseSession">${ICON.pause} Pausar</button>
    <button class="btn" data-act="skipInterval" ${canSkip ? '' : 'disabled'}>${ICON.next} ${ts.hasPlan && ts.iv && ts.iv.dur === 0 ? 'Avançar' : 'Seguinte'}</button>
    <button class="btn more" data-act="liveMenu" aria-label="Mais">${ICON.more}</button>`;
}

function ivBoxInner() {
  const s = S.active;
  const el = C.elapsedAt(s, Date.now());
  let ts = C.timelineState(s, el);
  if (s.status === 'ready') {
    const iv = s.intervals[0];
    ts = { hasPlan: true, iv, next: s.intervals[1], index: 0, total: s.intervals.length, remaining: iv.dur || null };
  }
  if (ts.done) {
    return `<div class="ivbox" style="--c:#6b7280"><div class="ivtop"><div><div class="ivname">Treino concluído</div><div class="ivnext">Cronómetro geral continua · passagens contam como "após o treino"</div></div><div class="ivcd clock" id="ivcd">+0:00.0</div></div></div>`;
  }
  const iv = ts.iv;
  const label = C.BLOCK_TYPES[iv.type]?.label || '';
  const manual = iv.dur === 0;
  return `<div class="ivbox" id="ivbox-el" style="--c:${iv.color}">
    <div class="ivtop">
      <div style="min-width:0">
        <div class="ivname ellipsis">${esc(iv.name)}</div>
        <div class="ivrep">${iv.reps > 1 ? `Rep ${iv.rep}/${iv.reps} · ` : ''}${esc(label)} · ${ts.index + 1}/${ts.total}</div>
        ${iv.start ? `<div class="ivrep ellipsis">Partida: <b>${esc(iv.start.name)}</b></div>` : ''}
      </div>
      <div class="right"><div class="ivcd clock" id="ivcd">${manual ? '0:00.0' : C.fmtCountdown(ts.remaining)}</div>${manual ? '<div class="xs" style="opacity:.75">manual · toque em Avançar</div>' : ''}</div>
    </div>
    <div class="ivnext ellipsis">Seguinte: ${ts.next ? `<b>${esc(ts.next.name)}</b> ${ts.next.dur ? C.fmtDur(ts.next.dur / 1000) : '(manual)'}${ts.next.reps > 1 ? ` · ${ts.next.rep}/${ts.next.reps}` : ''}${ts.next.start ? ` · partida <b>${esc(ts.next.start.name)}</b>` : ''}` : '<b>fim do treino</b>'}</div>
    <div class="bar" id="ivbar"></div>
  </div>`;
}

/** Intervalos realizados de uma sessão (na aula pronta, o 1.º intervalo conta como iniciado). */
function realizedOf(s) {
  if (s.status === 'ready') return s.intervals.length ? [{ i: 0, start: 0, end: Infinity, iv: s.intervals[0] }] : [];
  return C.realizedIntervals(s, s.status === 'finished' ? s.endElapsed : Infinity);
}

function athStats(s, a) {
  return C.athleteStats(s.route, s.passes[a.id] || [], a.startT || 0, realizedOf(s), s.intervals);
}

// ------------------------------------------------------------- ordem dos atletas
const bySpeed = () => S.settings.order === 'speed';

/** Recalcula a ordem "mais rápidos primeiro" (só em momentos seguros: mudança de bloco ou botão). */
function rerank(s = S.active) {
  if (!s) return;
  s.order = C.rankBySpeed(s.athletes.map((a) => ({ id: a.id, name: a.name, stats: athStats(s, a) })));
  saveActive();
}

function orderedAthletes(s) {
  if (!bySpeed() || !s.order) return s.athletes;
  const pos = new Map(s.order.map((id, i) => [id, i]));
  return [...s.athletes].sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9));
}

function orderToolsHTML() {
  return `<div class="row" style="gap:6px;margin-top:8px">
    <span class="small muted">Ordem</span>
    <div class="seg grow">
      <button class="${bySpeed() ? '' : 'on'}" data-act="setOrder" data-v="names">Nomes</button>
      <button class="${bySpeed() ? 'on' : ''}" data-act="setOrder" data-v="speed">Mais rápidos</button>
    </div>
    ${bySpeed() ? `<button class="btn sm" data-act="rerankNow" aria-label="Reordenar agora">↻ Agora</button>` : ''}
  </div>
  ${bySpeed() ? '<div class="xs muted" style="margin-top:4px">Pela velocidade da série · reordena sozinho em cada mudança de bloco</div>' : ''}`;
}

function athletesHTML() {
  const s = S.active;
  const view = S.settings.view || 'cards';
  if (!s.athletes.length) return '<div class="empty">Sem atletas nesta aula. Use ⋯ → Adicionar atleta.</div>';
  if (view === 'table') return liveTableHTML();
  const list = orderedAthletes(s);
  const rank = bySpeed() && s.order ? new Map(list.map((a, i) => [a.id, i + 1])) : null;
  if (view === 'grid') return `<div class="agrid">${list.map((a) => tileHTML(a, rank && rank.get(a.id))).join('')}</div>`;
  return list.map((a) => cardHTML(a, rank && rank.get(a.id))).join('');
}

/** Texto "ritmo · velocidade" da série (ou "Série ant." se já começou outra sem passagens). */
function seriesLine(st, est, short = false) {
  const ss = st.seriesStats;
  if (!ss || !ss.speed) return null;
  return { label: ss.current ? 'Série' : 'Série ant.', txt: `${est}${C.fmtPace(ss.pace)}/km · ${C.fmtSpeed(ss.speed)}${short ? '' : ' km/h'}`, ss };
}

function nextLabel(st) {
  const n = st.next;
  if (!n.point) return '';
  if (n.pending) return `${esc(n.point.name)} · série seguinte parte de ${esc(n.from)}`;
  return `${esc(n.point.name)} · ${C.fmtDist(n.dist)}${n.lap > 1 ? ` · V${n.lap}` : ''}${n.from ? ` · partida ${esc(n.from)}` : ''}`;
}

function cardHTML(a, rank = null) {
  const s = S.active;
  const st = athStats(s, a);
  const ss = st.seriesStats;
  const sLab = ss && !ss.current ? 'série ant.' : 'série';
  const est = s.route.precise ? '' : '≈';
  const canReg = s.status === 'running';
  const last = st.last;
  const trend = st.trend == null ? '' : st.trend >= 0
    ? `<span class="trend-up">▲${C.fmtSpeed(Math.abs(st.trend))}</span>`
    : `<span class="trend-down">▼${C.fmtSpeed(Math.abs(st.trend))}</span>`;
  return `<div class="ath" id="ath-${a.id}">
    <div class="ath-top">
      <div class="ath-name" data-act="editPasses" data-id="${a.id}">${rank ? `<span class="rank">${rank}º</span> ` : ''}${esc(a.name)}</div>
      <div class="ath-dist num">${st.count ? est + C.fmtDist(st.dist) : '0 m'}</div>
    </div>
    <div class="since tnum" style="margin-top:2px">${last
      ? `Seg. ${est}${C.fmtPace(last.pace)}/km · ${C.fmtSpeed(last.speed)} km/h ${trend} · <span data-since="${last.t}">há —</span>`
      : (a.startT ? `Entrou aos ${C.fmtClock(a.startT)}` : 'Sem passagens')}</div>
    <div class="ath-stats">
      <div class="stat"><div class="k">${last ? `Último · V${last.lap}` : 'Último ponto'}</div><div class="v">${last ? `${esc(last.pointName)} <small class="tnum">${C.fmtClock(last.t)}</small>` : '—'}</div></div>
      <div class="stat"><div class="k">Ritmo ${sLab}</div><div class="v tnum">${ss && ss.pace ? est + C.fmtPace(ss.pace) : '—'}<small>/km</small></div></div>
      <div class="stat"><div class="k">Vel. ${sLab}</div><div class="v tnum">${ss && ss.speed ? est + C.fmtSpeed(ss.speed) : '—'}<small> km/h</small></div></div>
    </div>
    <div class="ath-actions">
      <button class="reg" data-reg="${a.id}" ${canReg ? '' : 'disabled'}>REGISTAR PASSAGEM<small>→ ${nextLabel(st)}</small></button>
      <button class="undo" data-act="undoPass" data-id="${a.id}" ${st.count ? '' : 'disabled'}>${ICON.undo}VOLTAR<br>ATRÁS</button>
    </div>
  </div>`;
}

function tileHTML(a, rank = null) {
  const s = S.active;
  const st = athStats(s, a);
  const est = s.route.precise ? '' : '≈';
  const canReg = s.status === 'running';
  const last = st.last;
  const sl = seriesLine(st, est, true);
  const seg = last && last.speed && !last.untimed ? `${est}${C.fmtPace(last.pace)}/km · ${C.fmtSpeed(last.speed)}` : null;
  return `<div class="tile ${canReg ? '' : 'disabled'}" id="ath-${a.id}">
    <button class="tap" data-reg="${a.id}" ${canReg ? '' : 'disabled'}>
      <div class="tname">${rank ? `<span class="rank">${rank}º</span> ` : ''}${esc(a.name)}</div>
      <div class="tdist num">${st.count ? est + C.fmtDist(st.dist) : '0 m'}</div>
      <div class="tmeta tnum">${last ? `${esc(last.pointName)} V${last.lap} · ${C.fmtClock(last.t)}` : 'Sem passagens'}</div>
      <div class="tmeta tnum tser">${sl ? `<b>${sl.label}</b> ${sl.txt}` : '<b>Série</b> —'}</div>
      <div class="tmeta tnum">${seg ? `<b>Seg.</b> ${seg}` : '<b>Seg.</b> —'}</div>
      <div class="tnext">→ ${st.next.point ? esc(st.next.point.name) : ''}</div>
    </button>
    <button class="tundo" data-act="undoPass" data-id="${a.id}" aria-label="Voltar atrás" ${st.count ? '' : 'disabled'}>${ICON.undo}</button>
  </div>`;
}

function liveTableHTML() {
  const s = S.active;
  const est = s.route.precise ? '' : '≈';
  const rows = s.athletes.map((a) => ({ a, st: athStats(s, a) }))
    .sort((x, y) => y.st.dist - x.st.dist || (x.st.lastT ?? Infinity) - (y.st.lastT ?? Infinity));
  const best = Math.max(0, ...rows.map((r) => r.st.avgSpeed || 0));
  return `<div class="tbl-wrap"><table class="tbl">
    <thead><tr><th>Atleta</th><th>Dist.</th><th>Último</th><th>Ritmo</th><th>km/h</th><th>Seg.</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="click" data-act="editPasses" data-id="${r.a.id}">
      <td class="name"><span class="dim">${i + 1}.</span> ${esc(r.a.name)}</td>
      <td>${r.st.count ? est + C.fmtDist(r.st.dist) : '—'}</td>
      <td>${r.st.last ? `${esc(r.st.last.pointName)}<span class="sub">${C.fmtClock(r.st.last.t)}</span>` : '—'}</td>
      <td>${r.st.avgPace ? est + C.fmtPace(r.st.avgPace) : '—'}</td>
      <td class="${r.st.avgSpeed && r.st.avgSpeed === best ? 'best' : ''}">${C.fmtSpeed(r.st.avgSpeed)}</td>
      <td>${r.st.lastSpeed ? C.fmtSpeed(r.st.lastSpeed) : '—'}${r.st.trend == null ? '' : r.st.trend >= 0 ? ' <span class="trend-up">▲</span>' : ' <span class="trend-down">▼</span>'}</td>
    </tr>`).join('')}</tbody></table></div>
    <p class="small muted">Vista de comparação (ordenada por distância). Toque num atleta para ver/editar passagens. Para registar use Cartões ou Grelha.</p>`;
}

function refreshAthlete(aid, flash = false) {
  const s = S.active;
  if (!s) return;
  const view = S.settings.view || 'cards';
  if (view === 'table') { const box = $('#athletes'); if (box) box.innerHTML = athletesHTML(); return; }
  const el = $(`#ath-${aid}`);
  const a = s.athletes.find((x) => x.id === aid);
  if (!el || !a) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = view === 'grid' ? tileHTML(a) : cardHTML(a);
  const nu = tmp.firstElementChild;
  el.replaceWith(nu);
  if (flash) { nu.classList.add('flash'); }
}

function refreshLiveChrome() {
  const s = S.active;
  if (!s || ui.tab !== 'aula' || ui.screen) return;
  const ctrl = $('#ctrl');
  if (ctrl) ctrl.innerHTML = ctrlHTML();
  const box = $('#ivbox');
  if (box) { box.innerHTML = ivBoxInner(); ui.domCache = {}; }
  const st = $('#lstatus');
  if (st) { st.className = `status ${s.status}`; st.textContent = { ready: 'Pronto', running: 'Em curso', paused: 'Pausa', finished: 'Terminado' }[s.status]; }
}

// ------------------------------------------------------------- relógio
function setText(id, txt) {
  if (ui.domCache[id] === txt) return;
  const el = document.getElementById(id);
  if (!el) return;
  ui.domCache[id] = txt;
  el.textContent = txt;
}
function setClock(el, txt) {
  // separa décimas para estilo
  const key = 'gclock';
  if (ui.domCache[key] === txt) return;
  const node = document.getElementById(key);
  if (!node) return;
  ui.domCache[key] = txt;
  const i = txt.lastIndexOf('.');
  node.innerHTML = i > 0 ? `${txt.slice(0, i)}<span class="t">${txt.slice(i)}</span>` : txt;
}

let lastSinceUpdate = 0;
function tick(force = false) {
  const s = S.active;
  if (!s) return;
  const now = Date.now();
  const onLive = ui.tab === 'aula' && !ui.screen;
  if (s.status === 'running') {
    // contagem decrescente de partida
    if (now < s.startWall) {
      const sec = Math.ceil((s.startWall - now) / 1000);
      if (ui.lastCd !== `start:${sec}`) { ui.lastCd = `start:${sec}`; Snd.countdown(); buzz(40); }
      if (onLive) setClock(null, `−${sec}`);
      return;
    }
    if (ui.goFor !== s.id) {
      ui.goFor = s.id;
      if (now - s.startWall < 2000) { Snd.go(); buzz(200); const iv = s.intervals[0]; if (iv) Snd.speak(`${iv.name}${iv.dur ? ', ' + speechDur(iv.dur) : ''}`); }
    }
    const el = C.elapsedAt(s, now);
    const changes = C.syncTimeline(s, el);
    if (changes.length) {
      saveActive();
      const lastCh = changes.at(-1);
      const fresh = el - lastCh.at < 2500;
      const iv = s.intervals[lastCh.i];
      if (fresh) {
        Snd.change(iv);
        buzz([120, 60, 120]);
        if (iv) Snd.speak(`${iv.name}${iv.reps > 1 ? `, ${iv.rep} de ${iv.reps}` : ''}${iv.dur ? ', ' + speechDur(iv.dur) : ''}`);
        else Snd.speak('Treino concluído');
      } else if (onLive) {
        toast(`Intervalo atualizado: ${iv ? iv.name : 'treino concluído'}`);
      }
      if (onLive) {
        refreshLiveChrome();
        if (bySpeed()) rerank(); // reordenar só na mudança de bloco
        refreshAthletesAll(); // a partida de uma série muda o próximo ponto
        const b = $('#ivbox .ivbox');
        if (b) b.classList.add('ivflash');
      }
    }
    const ts = C.timelineState(s, el);
    if (ts.hasPlan && !ts.done && ts.remaining != null && ts.remaining > 0 && ts.remaining <= 3000) {
      const sec = Math.ceil(ts.remaining / 1000);
      const key = `${ts.index}:${sec}`;
      if (ui.lastCd !== key) { ui.lastCd = key; Snd.countdown(); }
    }
    if (onLive) paintClock(el, ts, now, force);
  } else if (onLive && (force || s.status === 'paused')) {
    const el = C.elapsedAt(s, now);
    paintClock(el, C.timelineState(s, el), now, true);
  }
}

function paintClock(el, ts, now, force) {
  const s = S.active;
  setClock(null, C.fmtClock(el));
  if (s.status === 'ready') return;
  if (ts.hasPlan) {
    if (ts.done) setText('ivcd', '+' + C.fmtClock(ts.sinceDone));
    else if (ts.iv.dur === 0) setText('ivcd', C.fmtClock(ts.inInterval));
    else {
      setText('ivcd', C.fmtCountdown(ts.remaining));
      const bar = document.getElementById('ivbar');
      if (bar) bar.style.width = `${(ts.progress * 100).toFixed(2)}%`;
      const cd = document.getElementById('ivcd');
      if (cd) cd.classList.toggle('warn', ts.remaining <= 3000 && s.status === 'running');
    }
  }
  if (force || now - lastSinceUpdate > 100) {
    lastSinceUpdate = now;
    for (const node of document.querySelectorAll('[data-since]')) {
      const t = +node.dataset.since;
      const txt = `há ${C.fmtClock(Math.max(0, el - t), true)}`;
      if (node.textContent !== txt) node.textContent = txt;
    }
  }
}

function loop() {
  try { tick(); } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
}
// rede de segurança quando o rAF é limitado (separador em segundo plano)
setInterval(() => { try { tick(); } catch (e) {} }, 250);

// ------------------------------------------------------------- registo de passagens
function registerPass(aid, wall) {
  const s = S.active;
  const el = $(`#ath-${aid}`);
  const reject = (msg) => {
    if (el) { el.classList.remove('reject'); void el.offsetWidth; el.classList.add('reject'); }
    buzz(80);
    if (msg) toast(msg);
  };
  if (!s) return;
  if (s.status === 'ready') return reject('Toque em INICIAR primeiro.');
  if (s.status === 'paused') return reject('Cronómetro em pausa.');
  if (s.status !== 'running') return;
  if (wall < s.startWall) return reject('Ainda não começou.');
  const a = s.athletes.find((x) => x.id === aid);
  if (!a) return;
  const arr = s.passes[aid] || (s.passes[aid] = []);
  const t = Math.round(C.elapsedAt(s, wall));
  const lastT = arr.length ? arr.at(-1).t : a.startT || 0;
  const gap = (S.settings.minGap || 0) * 1000;
  if (arr.length && t - lastT < gap) return reject(`Ignorado: toque repetido (< ${String(S.settings.minGap).replace('.', ',')} s)`);
  if (t <= lastT) return reject('Tempo inválido.');
  arr.push({ t, w: wall });
  saveActive();
  Snd.pass();
  buzz(25);
  refreshAthlete(aid, true);
}

async function undoPass(aid) {
  const s = S.active;
  if (!s) return;
  const arr = s.passes[aid] || [];
  if (!arr.length) return;
  const a = s.athletes.find((x) => x.id === aid);
  const lastName = athStats(s, a).last?.pointName || '';
  const removed = arr.pop();
  saveActive();
  refreshAthlete(aid);
  toast(`${a.name}: anulada ${lastName} (${C.fmtClock(removed.t)})`, {
    ms: 8000,
    action: 'Repor',
    onAction: () => {
      if (S.active !== s) return;
      const last = arr.at(-1);
      if (last && last.t >= removed.t) return toast('Não foi possível repor.');
      arr.push(removed);
      saveActive();
      refreshAthlete(aid, true);
    },
  });
}

// toque preciso: o tempo é o do instante em que o dedo toca (pointerdown),
// mas só regista se o dedo não arrastar (scroll).
let pending = null;
document.addEventListener('pointerdown', (e) => {
  Snd.ctx && Snd.ctx.state === 'running' ? null : Snd.unlock();
  const btn = e.target.closest('[data-reg]');
  if (!btn || btn.disabled) { pending = null; return; }
  pending = { id: btn.dataset.reg, wall: Date.now(), x: e.clientX, y: e.clientY, btn, pid: e.pointerId };
  btn.classList.add('down');
}, { passive: true });
document.addEventListener('pointermove', (e) => {
  if (!pending || e.pointerId !== pending.pid) return;
  if (Math.abs(e.clientX - pending.x) > 14 || Math.abs(e.clientY - pending.y) > 14) {
    pending.btn.classList.remove('down');
    pending = null;
  }
}, { passive: true });
document.addEventListener('pointerup', (e) => {
  if (!pending || e.pointerId !== pending.pid) return;
  const p = pending;
  pending = null;
  p.btn.classList.remove('down');
  const target = document.elementFromPoint(e.clientX, e.clientY);
  const btn = target && target.closest('[data-reg]');
  if (btn && btn.dataset.reg === p.id) registerPass(p.id, p.wall);
});
document.addEventListener('pointercancel', () => {
  if (pending) pending.btn.classList.remove('down');
  pending = null;
});

// ------------------------------------------------------------- controlo da sessão
async function startSession() {
  const s = S.active;
  if (!s || s.status !== 'ready') return;
  Snd.unlock();
  const lead = S.settings.startCountdown === false ? 0 : 3000;
  s.startWall = Date.now() + lead;
  s.status = 'running';
  s.ivLog = s.intervals.length ? [{ i: 0, at: 0 }] : [];
  ui.goFor = lead ? null : s.id;
  if (!lead) { Snd.go(); }
  ui.lastCd = null;
  saveActive();
  updateWake();
  render();
}

function pauseSession() {
  const s = S.active;
  if (!s || s.status !== 'running') return;
  const now = Date.now();
  if (now < s.startWall) return toast('Aguarde o início.');
  C.syncTimeline(s, C.elapsedAt(s, now));
  s.pauses.push({ from: now, to: null });
  s.status = 'paused';
  saveActive();
  refreshAthletesAll();
  refreshLiveChrome();
  tick(true);
}

function resumeSession() {
  const s = S.active;
  if (!s || s.status !== 'paused') return;
  const p = s.pauses.at(-1);
  if (p && p.to == null) p.to = Date.now();
  s.status = 'running';
  ui.lastCd = null;
  saveActive();
  refreshAthletesAll();
  refreshLiveChrome();
}

function refreshAthletesAll() {
  const box = $('#athletes');
  if (box) box.innerHTML = athletesHTML();
}

async function skipInterval() {
  const s = S.active;
  if (!s || s.status !== 'running') return;
  const el = C.elapsedAt(s, Date.now());
  C.syncTimeline(s, el);
  const ts = C.timelineState(s, el);
  if (!ts.hasPlan || ts.done) return;
  if (ts.iv.dur > 0) {
    const ok = await confirmBox('Saltar intervalo?', `Terminar já "<b>${esc(ts.iv.name)}</b>" e passar para "<b>${esc(ts.next ? ts.next.name : 'fim do treino')}</b>"?`, { ok: 'Saltar' });
    if (!ok) return;
  }
  const el2 = C.elapsedAt(s, Date.now());
  C.syncTimeline(s, el2);
  const n = C.skipInterval(s, el2);
  saveActive();
  if (n) {
    const iv = s.intervals[n.i];
    Snd.change(iv);
    if (iv) Snd.speak(iv.name);
  }
  refreshLiveChrome();
  if (bySpeed()) rerank();
  refreshAthletesAll();
}

/** Pergunta como terminar: 'save' | 'discard' | null (continuar). */
function askFinish(s) {
  const total = Object.values(s.passes).reduce((a, p) => a + p.length, 0);
  return new Promise((res) => {
    let done = false;
    const fin = (v) => { if (done) return; done = true; res(v); };
    openSheet({
      title: 'Terminar aula?',
      render: () => `<p class="muted">${s.athletes.length} atletas · ${total} passagens.</p>
        <div class="list">
          <button class="item btn primary" data-sact="save">${ICON.stop}<span class="grow" style="text-align:left"><b>Terminar e guardar</b><br><span class="small">Vai para o histórico; pode corrigir passagens depois.</span></span></button>
          <button class="item btn danger" data-sact="discard">✕<span class="grow" style="text-align:left"><b>Terminar sem guardar</b><br><span class="small">Para testes: os dados desta aula são apagados.</span></span></button>
          <button class="item btn" data-sact="cont">${ICON.play}<span class="grow" style="text-align:left">Continuar a aula</span></button>
        </div>`,
      actions: {
        save: (b, e, sh) => { fin('save'); sh.close(true); },
        discard: (b, e, sh) => { fin('discard'); sh.close(true); },
        cont: (b, e, sh) => { fin(null); sh.close(true); },
      },
      onClose: () => fin(null),
    });
  });
}

function discardSession(s) {
  S.active = null;
  saveActive();
  ui.setup = null;
  updateWake();
  render(true);
  toast('Aula terminada sem guardar.', {
    ms: 10000,
    action: 'Repor',
    onAction: () => {
      if (S.active) return toast('Já há outra aula ativa.');
      S.active = s;
      saveActive();
      updateWake();
      go('aula');
      render(true);
      toast('Aula reposta.');
    },
  });
}

async function finishSession() {
  const s = S.active;
  if (!s) return;
  const choice = await askFinish(s);
  if (!choice || S.active !== s) return;
  if (choice === 'discard') return discardSession(s);
  const now = Date.now();
  const el = C.elapsedAt(s, now);
  C.syncTimeline(s, el);
  const p = s.pauses.at(-1);
  if (p && p.to == null) p.to = now;
  s.endElapsed = el;
  s.endedAt = now;
  s.status = 'finished';
  backupActive();
  try {
    await putSession(s);
  } catch (e) {
    s.status = 'paused';
    s.pauses.push({ from: now, to: null });
    saveActive();
    console.error(e);
    return toast('Erro ao guardar no histórico. A aula continua guardada como ativa.');
  }
  S.active = null;
  saveActive();
  ui.setup = null;
  updateWake();
  toast('Aula guardada no histórico.');
  go('historico', 'session', { id: s.id });
}

function liveMenu() {
  const s = S.active;
  openSheet({
    title: 'Aula',
    render: () => `
      <div class="list">
        <button class="item btn" data-sact="add">${ICON.plus}<span class="grow" style="text-align:left">Adicionar atleta a esta aula</span></button>
        <button class="item btn" data-sact="edit">${ICON.edit}<span class="grow" style="text-align:left">Corrigir passagens de um atleta</span></button>
        ${s.intervals.length ? `<button class="item btn" data-sact="starts">🚩<span class="grow" style="text-align:left">Partida de cada série</span></button>` : ''}
        <button class="item btn" data-sact="sound">🔊<span class="grow" style="text-align:left">Som: <b>${S.settings.sound ? 'ligado' : 'desligado'}</b></span></button>
        <button class="item btn" data-sact="settings">${ICON.gear}<span class="grow" style="text-align:left">Definições</span></button>
        <button class="item btn" data-sact="tabs">☰<span class="grow" style="text-align:left">Ir para outros separadores (a aula continua)</span></button>
        ${s.status === 'running' || s.status === 'paused' ? `<button class="item btn danger" data-sact="finish">${ICON.stop}<span class="grow" style="text-align:left">Terminar aula (guardar ou não)</span></button>` : ''}
      </div>`,
    actions: {
      add: (b, e, sh) => { sh.close(true); addLatecomer(); },
      edit: (b, e, sh) => { sh.close(true); pickAthleteToEdit(); },
      starts: (b, e, sh) => { sh.close(true); openStartsEditor(); },
      sound: (b, e, sh) => { S.settings.sound = !S.settings.sound; saveConfig(); Snd.unlock(); sh.refresh(); },
      settings: (b, e, sh) => { sh.close(true); go('aula', 'settings'); },
      tabs: (b, e, sh) => { sh.close(true); go('historico'); },
      finish: (b, e, sh) => { sh.close(true); finishSession(); },
    },
  });
}

// ------------------------------------------------------------- partidas das séries
function startValue(st) {
  if (!st) return '';
  return st.pointId ? st.pointId : '@' + st.pos;
}
function startOptionsHTML(route, st) {
  const cur = startValue(st);
  const L = route.lapDistance;
  const hasEnd = route.points.some((p) => Math.abs(p.dist - L) < 1e-9);
  const opts = [['', '— continua onde está —']];
  if (!hasEnd) opts.push(['@0', 'Início da volta (0 m)']);
  for (const p of route.points) opts.push([p.id, `${p.name} (${C.fmtDist(p.dist)})`]);
  return opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
}
function startFromValue(route, v) {
  if (!v) return null;
  if (v[0] === '@') return { pos: +v.slice(1) || 0, name: 'Início da volta', pointId: '' };
  const p = route.points.find((x) => x.id === v);
  return p ? { pos: C.pointPos(route, p), name: p.name, pointId: p.id } : null;
}

/** Lista as partidas definidas (para a preparação e o ecrã "pronto"). */
function startsSummaryHTML(ivs) {
  const list = ivs.map((iv, i) => ({ iv, i })).filter((x) => x.iv.start);
  if (!list.length) return '';
  return list.map(({ iv }) => `<div class="row" style="gap:6px;margin:2px 0"><span class="dot" style="background:${iv.color}"></span><span>${esc(iv.name)}${iv.reps > 1 ? ` ${iv.rep}/${iv.reps}` : ''} → <b>${esc(iv.start.name)}</b></span></div>`).join('');
}

function openStartsEditor() {
  const s = S.active;
  if (!s || !s.intervals.length) return toast('Esta aula não tem treino.');
  openSheet({
    title: 'Partida de cada série',
    full: true,
    render: () => {
      const el = C.elapsedAt(s, Date.now());
      const ts = s.status === 'ready' ? { index: 0 } : C.timelineState(s, el);
      const cur = ts.done ? s.intervals.length : ts.index;
      return `<p class="small muted">Quando uma série com partida começa, a sequência de pontos de todos os atletas recomeça nesse ponto. O trajeto entre a última passagem e a partida (ex.: trote até à marca) não conta para distância nem ritmo.</p>
        <div class="list">${s.intervals.map((iv, i) => iv.isRest ? '' : `
          <div class="item" style="flex-direction:column;align-items:stretch;gap:6px;${i < cur ? 'opacity:.55' : ''}">
            <div class="row" style="gap:6px"><span class="dot" style="background:${iv.color}"></span><b class="grow ellipsis">${i + 1}. ${esc(iv.name)}${iv.reps > 1 ? ` ${iv.rep}/${iv.reps}` : ''}</b><span class="small muted">${iv.dur ? C.fmtDur(iv.dur / 1000) : 'manual'}${i === cur ? ' · <span class="accent">agora</span>' : i < cur ? ' · feito' : ''}</span></div>
            <select class="inp" data-start-iv="${i}">${startOptionsHTML(s.route, iv.start)}</select>
          </div>`).join('')}</div>`;
    },
    foot: () => '<button class="btn primary" data-close>Feito</button>',
    onInput: (e) => {
      const i = e.target.dataset.startIv;
      if (i == null) return;
      const iv = s.intervals[+i];
      iv.start = startFromValue(s.route, e.target.value);
      saveActive();
      refreshAthletesAll();
      refreshLiveChrome();
      const ready = $('#ready-starts');
      if (ready) ready.innerHTML = startsSummaryHTML(s.intervals) || 'Nenhuma partida definida: a sequência de pontos continua sempre.';
      toast(`${iv.name}: ${iv.start ? 'partida ' + iv.start.name : 'continua onde está'}`);
    },
  });
}

function pickAthleteToEdit() {
  const s = S.active;
  openSheet({
    title: 'Corrigir passagens',
    render: () => `<div class="list">${s.athletes.map((a) => `<button class="item btn" data-sact="pick" data-id="${a.id}"><span class="grow" style="text-align:left">${esc(a.name)}</span><span class="muted">${(s.passes[a.id] || []).length} pass.</span></button>`).join('')}</div>`,
    actions: { pick: (b, e, sh) => { sh.close(true); openPassEditor('active', b.dataset.id); } },
  });
}

function addLatecomer() {
  const s = S.active;
  const inSession = new Set(s.athletes.map((a) => a.id));
  const avail = S.athletes.filter((a) => !inSession.has(a.id)).sort(byName);
  const sh = openSheet({
    title: 'Adicionar atleta',
    render: () => `
      <p class="small muted">${s.status === 'ready' ? 'O atleta começa com os restantes.' : 'O atleta começa a contar a partir de agora (início individual).'}</p>
      <div class="row" style="margin-bottom:10px"><input class="inp grow" id="late-name" placeholder="Novo atleta…" autocomplete="off"><button class="btn primary" data-sact="new">Adicionar</button></div>
      ${avail.length ? `<div class="list">${avail.map((a) => `<button class="item btn" data-sact="pick" data-id="${a.id}"><span class="grow" style="text-align:left">${esc(a.name)}</span>${ICON.plus}</button>`).join('')}</div>` : '<p class="muted small">Todos os atletas da lista já estão na aula.</p>'}`,
    actions: {
      pick: (b, e, sh2) => { sh2.close(true); joinAthlete(S.athletes.find((a) => a.id === b.dataset.id)); },
      new: (b, e, sh2) => {
        const v = $('#late-name', sh2.bg).value.trim();
        if (!v) return;
        const a = { id: C.uid(), name: v, createdAt: Date.now() };
        S.athletes.push(a);
        saveConfig();
        sh2.close(true);
        joinAthlete(a);
      },
    },
  });
  return sh;
}

function joinAthlete(a) {
  const s = S.active;
  if (!a || !s) return;
  const startT = s.status === 'ready' ? 0 : Math.round(C.elapsedAt(s, Date.now()));
  s.athletes.push({ id: a.id, name: a.name, startT });
  s.passes[a.id] = [];
  saveActive();
  refreshAthletesAll();
  toast(`${a.name} entrou${startT ? ' aos ' + C.fmtClock(startT) : ''}.`);
}

// ------------------------------------------------------------- editor de passagens
function sessionRef(ref) {
  return ref === 'active' ? S.active : S.sessions.find((x) => x.id === ref);
}
async function persistRef(ref) {
  if (ref === 'active') saveActive();
  else await putSession(sessionRef(ref));
}

function openPassEditor(ref, aid) {
  const st = { sel: null };
  const getS = () => sessionRef(ref);
  const maxT = () => {
    const s = getS();
    return s.status === 'finished' ? s.endElapsed : C.elapsedAt(s, Date.now());
  };
  const after = async (msg) => {
    await persistRef(ref);
    if (ref === 'active') refreshAthlete(aid);
    else if (ui.tab === 'historico') render();
    if (msg) toast(msg);
    sh.refresh();
  };
  const readInput = () => C.parseClock($('#pe-time', sh.bg)?.value);

  const sh = openSheet({
    title: 'Passagens',
    full: true,
    backdropClose: false,
    render: () => {
      const s = getS();
      if (!s) return '<p>Sessão não encontrada.</p>';
      const a = s.athletes.find((x) => x.id === aid);
      if (!a) return '<p>Atleta não encontrado.</p>';
      const passes = s.passes[aid] || [];
      const realized = C.realizedIntervals(s, s.status === 'finished' ? s.endElapsed : Infinity);
      const stats = C.athleteStats(s.route, passes, a.startT || 0, realized, s.intervals);
      const est = s.route.precise ? '' : '≈';
      let editor = '';
      if (st.sel != null && passes[st.sel]) {
        const seg = stats.segs[st.sel];
        editor = `<div class="card" style="border-color:var(--accent);margin-bottom:12px">
          <div class="row between"><b>Passagem ${st.sel + 1} · ${esc(seg.pointName)} (V${seg.lap})</b><span class="muted small">${C.fmtDist(seg.dist)}</span></div>
          <label class="f" style="margin-top:10px"><span>Tempo (m:ss.d desde o início)</span><input class="inp num" id="pe-time" value="${C.fmtClock(passes[st.sel].t)}" inputmode="decimal" autocomplete="off"></label>
          <div class="grid3" style="grid-template-columns:repeat(4,1fr);margin-bottom:10px">
            <button class="btn sm" data-sact="nudge" data-d="-1000">−1 s</button><button class="btn sm" data-sact="nudge" data-d="-100">−0,1</button>
            <button class="btn sm" data-sact="nudge" data-d="100">+0,1</button><button class="btn sm" data-sact="nudge" data-d="1000">+1 s</button>
          </div>
          <div class="btn-row"><button class="btn primary" data-sact="save">Guardar tempo</button></div>
          <div class="btn-row" style="margin-top:8px"><button class="btn sm" data-sact="insert">Inserir passagem em falta antes</button><button class="btn sm danger" data-sact="del">Eliminar</button></div>
          <p class="xs muted" style="margin-top:8px">Eliminar ou inserir uma passagem desloca os pontos das passagens seguintes (a sequência é automática).</p>
        </div>`;
      }
      return `
        <div class="row between"><div><div style="font-size:20px;font-weight:800">${esc(a.name)}</div><div class="small muted">${esc(s.name)}</div></div>
          <div class="right"><div class="accent" style="font-size:20px;font-weight:800">${est}${C.fmtDist(stats.dist)}</div><div class="small muted">${stats.avgPace ? est + C.fmtPace(stats.avgPace) + '/km · ' + C.fmtSpeed(stats.avgSpeed) + ' km/h' : ''}</div></div></div>
        <div class="row small muted" style="margin:8px 0 12px">Partida do atleta: <b class="tnum">${C.fmtClock(a.startT || 0)}</b> <button class="btn sm ghost" data-sact="startT">alterar</button></div>
        ${editor}
        ${passes.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Ponto</th><th>Tempo</th><th>Parcial</th><th>km/h</th><th>Intervalo</th></tr></thead><tbody>
          ${stats.segs.map((g) => `<tr class="click" data-sact="sel" data-i="${g.n}" style="${st.sel === g.n ? 'background:var(--accent-soft)' : ''}">
            <td class="dim">${g.n + 1}</td><td>${g.runStart && !g.untimed ? `<div class="xs accent">▶ partida ${esc(g.runStart)}</div>` : ''}${esc(g.pointName)} <span class="dim">V${g.lap}</span>${g.untimed ? ' <span class="xs muted">(antes da série · não conta)</span>' : ''}${g.edited ? ' <span class="warn-t">✎</span>' : ''}</td>
            <td>${C.fmtClock(g.t)}</td><td>${C.fmtClock(g.dt)}</td><td>${C.fmtSpeed(g.speed)}</td>
            <td class="small">${g.ivIdx >= 0 ? `<span class="dot" style="background:${realized[g.ivIdx].iv.color}"></span> ${esc(C.ivLabel(realized[g.ivIdx]))}` : '—'}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">Sem passagens.</div>'}
        <div class="btn-row" style="margin-top:12px"><button class="btn sm" data-sact="append">+ Adicionar passagem no fim</button></div>
        <div class="hr"></div>
        <button class="btn sm danger" data-sact="remove">Retirar atleta desta aula</button>`;
    },
    foot: () => '<button class="btn" data-close>Fechar</button>',
    actions: {
      sel: (b) => { st.sel = +b.dataset.i === st.sel ? null : +b.dataset.i; sh.refresh(); sh.body.scrollTop = 0; },
      nudge: (b) => {
        const t = readInput();
        if (t == null) return toast('Tempo inválido.');
        $('#pe-time', sh.bg).value = C.fmtClock(Math.max(0, t + +b.dataset.d));
      },
      save: async () => {
        const s = getS();
        const a = s.athletes.find((x) => x.id === aid);
        const passes = s.passes[aid];
        const t = readInput();
        const err = C.validatePassTime(passes, st.sel, t, a.startT || 0, maxT());
        if (err) return toast(err);
        passes[st.sel] = { ...passes[st.sel], t, edited: true };
        await after('Tempo atualizado.');
      },
      del: async () => {
        const s = getS();
        const passes = s.passes[aid];
        const a = s.athletes.find((x) => x.id === aid);
        const seg = C.athleteStats(s.route, passes, a.startT || 0, realizedOf(s), s.intervals).segs[st.sel];
        const ok = await confirmBox('Eliminar passagem?', `Eliminar a passagem ${st.sel + 1} (${esc(seg ? seg.pointName : '')}, ${C.fmtClock(passes[st.sel].t)})? As passagens seguintes recuam um ponto na sequência.`, { ok: 'Eliminar', danger: true });
        if (!ok) return;
        passes.splice(st.sel, 1);
        st.sel = null;
        await after('Passagem eliminada.');
      },
      insert: async () => {
        const s = getS();
        const a = s.athletes.find((x) => x.id === aid);
        const passes = s.passes[aid];
        const i = st.sel;
        const lo = i > 0 ? passes[i - 1].t : a.startT || 0;
        const hi = passes[i].t;
        if (hi - lo < 200) return toast('Não há espaço entre as passagens.');
        const t = Math.round((lo + hi) / 2 / 100) * 100;
        passes.splice(i, 0, { t, w: null, edited: true, inserted: true });
        await after('Passagem inserida a meio — ajuste o tempo.');
      },
      append: async () => {
        const s = getS();
        const a = s.athletes.find((x) => x.id === aid);
        const passes = s.passes[aid];
        const mx = maxT();
        const lo = passes.length ? passes.at(-1).t : a.startT || 0;
        const v = await promptBox('Adicionar passagem', { label: 'Tempo (m:ss.d)', value: C.fmtClock(mx), inputmode: 'decimal', ok: 'Adicionar' });
        if (v == null) return;
        const t = C.parseClock(v);
        if (t == null || t <= lo || t > mx) return toast(`O tempo tem de estar entre ${C.fmtClock(lo)} e ${C.fmtClock(mx)}.`);
        passes.push({ t, w: null, edited: true, inserted: true });
        st.sel = passes.length - 1;
        await after('Passagem adicionada.');
      },
      startT: async () => {
        const s = getS();
        const a = s.athletes.find((x) => x.id === aid);
        const passes = s.passes[aid];
        const v = await promptBox('Partida do atleta', { label: 'Tempo de partida (m:ss.d) — 0:00.0 = início da aula', value: C.fmtClock(a.startT || 0), inputmode: 'decimal' });
        if (v == null) return;
        const t = C.parseClock(v);
        if (t == null || t < 0 || (passes.length && t >= passes[0].t)) return toast('Tempo de partida inválido.');
        a.startT = t;
        await after('Partida atualizada.');
      },
      remove: async () => {
        const s = getS();
        const a = s.athletes.find((x) => x.id === aid);
        const n = (s.passes[aid] || []).length;
        const ok = await confirmBox('Retirar atleta?', `Retirar <b>${esc(a.name)}</b> desta aula${n ? ` e apagar as suas ${n} passagens` : ''}? O atleta continua na lista geral.`, { ok: 'Retirar', danger: true });
        if (!ok) return;
        s.athletes = s.athletes.filter((x) => x.id !== aid);
        delete s.passes[aid];
        await persistRef(ref);
        sh.close(true);
        if (ref === 'active') refreshAthletesAll(); else render();
        toast(`${a.name} retirado da aula.`);
      },
    },
  });
  sh.bg.querySelector('h2').textContent = 'Passagens';
}

// =====================================================================
// ATLETAS
// =====================================================================
function athleteSessionCount(id) {
  return S.sessions.filter((s) => s.athletes.some((a) => a.id === id)).length;
}

function viewAthletes() {
  const list = [...S.athletes].sort(byName);
  return `
  <div class="topbar"><h1>Atletas</h1><span class="pill">${list.length}</span></div>
  <div class="row" style="margin-bottom:12px"><input class="inp grow" id="new-ath" placeholder="Nome do atleta" autocomplete="off" enterkeyhint="done"><button class="btn primary" data-act="addAthlete">${ICON.plus}Adicionar</button></div>
  ${list.length ? `<div class="list">${list.map((a) => `
    <div class="item">
      <div class="grow" data-act="openAthlete" data-id="${a.id}" style="cursor:pointer"><div class="title">${esc(a.name)}</div><div class="small muted">${athleteSessionCount(a.id)} sessões</div></div>
      <button class="icon-btn" data-act="renameAthlete" data-id="${a.id}" aria-label="Editar">${ICON.edit}</button>
      <button class="icon-btn" data-act="deleteAthlete" data-id="${a.id}" aria-label="Remover">${ICON.x}</button>
    </div>`).join('')}</div>` : '<div class="empty">Ainda não há atletas.<br>Escreva um nome acima e toque em Adicionar.</div>'}
  <p class="small muted" style="margin-top:14px">Toque num atleta para ver a evolução ao longo das sessões. Pode colar vários nomes de uma vez (um por linha) no campo acima.</p>`;
}

function addAthletesFromText(txt) {
  const names = txt.split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);
  const added = [];
  for (const n of names) {
    if (S.athletes.some((a) => a.name.toLowerCase() === n.toLowerCase())) continue;
    const a = { id: C.uid(), name: n, createdAt: Date.now() };
    S.athletes.push(a);
    added.push(a);
  }
  saveConfig();
  return added;
}

function viewAthlete(id) {
  const a = S.athletes.find((x) => x.id === id);
  const sessions = S.sessions.filter((s) => s.athletes.some((x) => x.id === id)).sort((x, y) => (x.startWall || x.createdAt) - (y.startWall || y.createdAt));
  const name = a ? a.name : sessions[0]?.athletes.find((x) => x.id === id)?.name || 'Atleta';
  const rows = sessions.map((s) => {
    const at = s.athletes.find((x) => x.id === id);
    const st = C.athleteStats(s.route, s.passes[id] || [], at.startT || 0, realizedOf(s), s.intervals);
    return { s, st };
  });
  const pts = rows.filter((r) => r.st.avgSpeed).map((r) => ({ label: C.fmtDate(r.s.startWall || r.s.createdAt), y: r.st.avgSpeed }));
  const back = ui.tab === 'historico' ? 'backToSession' : 'backAthletes';
  return `
  ${backBtn(back)}
  <h1>${esc(name)}</h1>
  <div class="kv">
    <div class="stat"><div class="k">Sessões</div><div class="v">${rows.length}</div></div>
    <div class="stat"><div class="k">Melhor vel.</div><div class="v">${C.fmtSpeed(Math.max(0, ...rows.map((r) => r.st.avgSpeed || 0)))}<small> km/h</small></div></div>
    <div class="stat"><div class="k">Dist. total</div><div class="v">${C.fmtDist(rows.reduce((t, r) => t + r.st.dist, 0))}</div></div>
  </div>
  <h3>Evolução da velocidade média</h3>
  ${pts.length >= 2 ? `<div class="card">${lineChart(pts, (v) => C.fmtSpeed(v))}</div>` : '<p class="muted small">São precisas pelo menos 2 sessões com passagens para mostrar a evolução.</p>'}
  <h3>Sessões</h3>
  ${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Aula</th><th>Dist.</th><th>Ritmo</th><th>km/h</th></tr></thead><tbody>
    ${[...rows].reverse().map((r) => `<tr class="click" data-act="openSession" data-id="${r.s.id}"><td>${C.fmtDate(r.s.startWall || r.s.createdAt)}</td><td class="name">${esc(r.s.name)}<div class="xs dim">${esc(r.s.route.name)}</div></td><td>${r.s.route.precise ? '' : '≈'}${C.fmtDist(r.st.dist)}</td><td>${C.fmtPace(r.st.avgPace)}</td><td>${C.fmtSpeed(r.st.avgSpeed)}</td></tr>`).join('')}
  </tbody></table></div>` : '<div class="empty">Ainda sem sessões.</div>'}
  `;
}

function lineChart(pts, fmt) {
  const W = 340, H = 150, pl = 34, pr = 10, pt = 14, pb = 26;
  const ys = pts.map((p) => p.y);
  let mn = Math.min(...ys), mx = Math.max(...ys);
  if (mx - mn < 0.5) { mn -= 0.5; mx += 0.5; }
  const pad = (mx - mn) * 0.15; mn -= pad; mx += pad;
  const x = (i) => pl + (pts.length === 1 ? 0 : (i * (W - pl - pr)) / (pts.length - 1));
  const y = (v) => pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const step = Math.ceil(pts.length / 6);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:auto">
    ${[mn + pad, (mn + mx) / 2, mx - pad].map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#262e38" stroke-width="1"/><text x="${pl - 4}" y="${y(v) + 4}" fill="#5c6670" font-size="10" text-anchor="end">${fmt(v)}</text>`).join('')}
    <path d="${path}" fill="none" stroke="#39ff14" stroke-width="2.5" stroke-linejoin="round"/>
    ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.y)}" r="3.5" fill="#39ff14"/>${i % step === 0 || i === pts.length - 1 ? `<text x="${x(i)}" y="${H - 8}" fill="#8d97a3" font-size="9.5" text-anchor="middle">${esc(p.label.slice(0, 5))}</text>` : ''}`).join('')}
  </svg>`;
}

// =====================================================================
// PERCURSOS
// =====================================================================
function viewRoutes() {
  return `
  <div class="topbar"><h1>Percursos</h1></div>
  <div class="btn-row" style="margin-bottom:12px"><button class="btn primary" data-act="newRoute">${ICON.plus}Novo percurso</button><button class="btn" data-act="importRoute">Importar texto</button></div>
  ${S.routes.length ? `<div class="list">${S.routes.map((r) => `
    <div class="item" data-act="editRoute" data-id="${r.id}" style="cursor:pointer;align-items:flex-start">
      <div class="grow"><div class="title">${esc(r.name)}</div>${routeSummary(r)}</div>${ICON.chev.replace('<svg', '<svg width="20" height="20" style="fill:none;stroke:#5c6670;stroke-width:2;flex:none"')}
    </div>`).join('')}</div>` : '<div class="empty">Crie o primeiro percurso: distância da volta e os pontos de passagem que quiser.</div>'}`;
}

function newRouteDraft() {
  return { id: C.uid(), name: '', lapDistance: 400, precise: false, points: [{ id: C.uid(), name: 'Ponto 1', dist: '' }] };
}

function routePreviewHTML(r) {
  const nr = C.normalizeRoute({ ...r, points: r.points.filter((p) => Number(p.dist) > 0) });
  const errs = C.validateRoute(r);
  if (!nr.points.length || !(nr.lapDistance > 0)) return '<p class="small muted">Defina a volta e os pontos para ver a sequência.</p>';
  const laps = [1, 2, 3];
  const segs = C.routeSegments(nr);
  return `
    ${errs.length ? `<div class="errors">${errs.map((e) => `<div>${esc(e)}</div>`).join('')}</div>` : ''}
    <div class="small"><b>Sequência de passagens (distância acumulada):</b></div>
    ${laps.map((l) => `<div class="small tnum" style="margin:4px 0"><span class="muted">V${l}:</span> ${nr.points.map((p, i) => `${esc(p.name)} <b>${C.fmtDist(C.passInfo(nr, (l - 1) * nr.points.length + i).dist)}</b>`).join(' · ')}</div>`).join('')}
    <div class="small muted" style="margin-top:4px">… e assim sucessivamente.</div>
    <div class="small" style="margin-top:10px"><b>Segmentos:</b></div>
    ${segs.map((s) => `<div class="small tnum muted">${esc(s.from)} → ${esc(s.to)}: <b style="color:#fff">${C.fmtDist(s.dist)}</b></div>`).join('')}`;
}

function viewRouteEditor() {
  const r = ui.draft;
  return `
  ${backBtn('cancelDraft', 'Percursos')}
  <h1>${ui.params.isNew ? 'Novo percurso' : 'Editar percurso'}</h1>
  <label class="f"><span>Nome</span><input class="inp" data-bind="name" value="${esc(r.name)}" placeholder="Ex.: Parque — circuito do lago" autocomplete="off"></label>
  <label class="f"><span>Distância total de uma volta (m)</span><input class="inp" data-bind="lapDistance" data-type="num" type="number" inputmode="decimal" step="any" value="${esc(r.lapDistance)}"></label>
  <label class="check"><input type="checkbox" data-bind="precise" data-type="bool" ${r.precise ? 'checked' : ''}><span>Distâncias medidas com precisão<br><span class="small muted">Se não, os resultados são marcados como estimativas (≈).</span></span></label>
  <h3>Pontos de passagem</h3>
  <p class="small muted" style="margin-top:-4px">Distância de cada ponto desde a partida, dentro da volta. A ordem é ajustada automaticamente pela distância.</p>
  <div id="pts">${r.points.map((p, i) => `
    <div class="pt-row">
      <div class="idx">${i + 1}</div>
      <input class="inp" data-bind="points.${i}.name" value="${esc(p.name)}" placeholder="Nome" autocomplete="off">
      <div class="unit"><input class="inp" data-bind="points.${i}.dist" data-type="num" type="number" inputmode="decimal" step="any" value="${esc(p.dist)}" placeholder="0"></div>
      <button class="icon-btn" data-act="delPoint" data-i="${i}" aria-label="Eliminar ponto">${ICON.x}</button>
    </div>`).join('')}</div>
  <button class="btn block" data-act="addPoint">${ICON.plus}Adicionar ponto</button>
  <h3>Pré-visualização</h3>
  <div class="card" id="route-preview">${routePreviewHTML(r)}</div>
  <div style="height:14px"></div>
  <button class="btn primary big block" data-act="saveRoute">Guardar percurso</button>
  ${ui.params.isNew ? '' : `<div class="btn-row" style="margin-top:10px"><button class="btn" data-act="dupRoute">${ICON.copy}Duplicar</button><button class="btn danger" data-act="delRoute">Eliminar</button></div>`}
  <div style="height:20px"></div>`;
}

function openImportSheet(kind) {
  const isPlan = kind === 'plan';
  const example = isPlan
    ? 'Treino: Intervalado misto\n3:00 Progressivo\n4x 1:00 Esforço + 1:30 Recuperação\n2x 2:00 Esforço + 1:30 Recuperação\n6x 30s Rápido + 30s Lento\nCorrida contínua de 15 minutos'
    : 'Percurso: Parque da cidade\nVolta: 400 m\nPonto 1: 100\nPonto 2: 250\nPonto 3: 330\nMeta: 400\nDistâncias: estimadas';
  let parsed = null;
  const sh = openSheet({
    title: isPlan ? 'Importar treino (texto)' : 'Importar percurso (texto)',
    full: true,
    backdropClose: false,
    render: () => `
      <p class="small muted">${isPlan
        ? 'Uma linha por bloco. Formato: <b>[N x] duração nome [+ descanso nome]</b>. Durações: 1:30, 90s, 2 min, 1\'30". Tipo detetado pelo nome (esforço, recuperação, progressivo, contínuo) ou entre [ ]. Use <b>[manual]</b> para blocos sem tempo. Partida da série: <b>@ nome do ponto</b> (ex.: 1:00 Rápido @ Estrada + 1:30 Trote).'
        : 'Linhas <b>Volta: 400</b> e <b>Nome do ponto: distância</b>. Opcional: <b>Distâncias: medidas</b> ou <b>estimadas</b>.'}</p>
      <textarea class="inp" id="imp-text" placeholder="${esc(example)}" spellcheck="false" autocapitalize="off"></textarea>
      <div class="btn-row" style="margin-top:8px"><button class="btn sm" data-sact="example">Usar exemplo</button><button class="btn sm" data-sact="preview">Pré-visualizar</button></div>
      <div id="imp-prev" style="margin-top:12px"></div>`,
    foot: () => '<button class="btn" data-close>Cancelar</button><button class="btn primary" data-sact="open">Abrir no editor</button>',
    actions: {
      example: () => { $('#imp-text', sh.bg).value = example; doPreview(); },
      preview: () => doPreview(),
      open: () => {
        doPreview();
        if (!parsed) return;
        const obj = isPlan ? parsed.plan : parsed.route;
        if (isPlan ? !obj.blocks.length : !obj.points.length) return toast('Nada para importar.');
        sh.close(true);
        ui.draft = obj;
        ui.dirty = true;
        go(isPlan ? 'treinos' : 'percursos', isPlan ? 'plan' : 'route', { isNew: true });
        toast('Reveja e toque em Guardar.');
      },
    },
  });
  function doPreview() {
    const txt = $('#imp-text', sh.bg).value;
    parsed = isPlan ? C.parsePlanText(txt) : C.parseRouteText(txt);
    const box = $('#imp-prev', sh.bg);
    const warn = parsed.warnings.length ? `<div class="notice" style="margin-bottom:8px">${parsed.warnings.map(esc).join('<br>')}</div>` : '';
    if (isPlan) box.innerHTML = warn + `<div class="card"><b>${esc(parsed.plan.name)}</b>${planSummary(parsed.plan)}</div>`;
    else box.innerHTML = warn + `<div class="card"><b>${esc(parsed.route.name)}</b>${routeSummary(parsed.route)}</div>`;
  }
  $('#imp-text', sh.bg).addEventListener('input', () => doPreview());
}

// =====================================================================
// TREINOS
// =====================================================================
function viewPlans() {
  return `
  <div class="topbar"><h1>Treinos</h1></div>
  <div class="btn-row" style="margin-bottom:12px"><button class="btn primary" data-act="newPlan">${ICON.plus}Novo treino</button><button class="btn" data-act="importPlan">Importar texto</button></div>
  ${S.plans.length ? `<div class="list">${S.plans.map((p) => `
    <div class="card" style="margin:0">
      <div class="row" data-act="editPlan" data-id="${p.id}" style="cursor:pointer"><div class="grow title" style="font-weight:700;font-size:17px">${esc(p.name)}</div><span class="pill">${C.fmtDur(C.planTotalSec(p))}</span></div>
      <div data-act="editPlan" data-id="${p.id}" style="cursor:pointer">${planSummary(p)}</div>
      <div class="btn-row" style="margin-top:10px"><button class="btn sm" data-act="editPlan" data-id="${p.id}">${ICON.edit}Editar</button><button class="btn sm" data-act="dupPlanList" data-id="${p.id}">${ICON.copy}Duplicar</button></div>
    </div>`).join('')}</div>` : '<div class="empty">Crie um treino com os blocos que quiser (esforço, recuperação, progressivo, contínuo…), ou importe a partir de texto.</div>'}`;
}

function durInput(path, sec, allowZeroLabel = false) {
  sec = Math.round(Number(sec) || 0);
  return `<div class="dur" data-dur="${path}"><input class="inp" data-durpart="m" type="number" inputmode="numeric" min="0" value="${Math.floor(sec / 60)}"><b>:</b><input class="inp" data-durpart="s" type="number" inputmode="numeric" min="0" max="59" value="${String(sec % 60).padStart(2, '0')}"><span class="small muted">${allowZeroLabel ? 'min:s' : 'min:s'}</span></div>`;
}

function viewPlanEditor() {
  const p = ui.draft;
  return `
  ${backBtn('cancelDraft', 'Treinos')}
  <h1>${ui.params.isNew ? 'Novo treino' : 'Editar treino'}</h1>
  <label class="f"><span>Nome do treino</span><input class="inp" data-bind="name" value="${esc(p.name)}" placeholder="Ex.: Intervalado 1' / 1'30" autocomplete="off"></label>
  <div class="card" id="plan-preview">${planPreviewHTML(p)}</div>
  <h3>Blocos</h3>
  ${p.blocks.map((b, i) => blockEditorHTML(b, i, p.blocks.length)).join('')}
  <datalist id="dl-points">${[...new Set(S.routes.flatMap((r) => r.points.map((pt) => pt.name)))].map((n) => `<option value="${esc(n)}">`).join('')}<option value="Início"></datalist>
  <button class="btn block" data-act="addBlock">${ICON.plus}Adicionar bloco</button>
  <div style="height:14px"></div>
  <button class="btn primary big block" data-act="savePlan">Guardar treino</button>
  <div class="btn-row" style="margin-top:10px">
    <button class="btn" data-act="planAsText">Ver como texto</button>
    ${ui.params.isNew ? '' : `<button class="btn" data-act="dupPlan">${ICON.copy}Duplicar</button><button class="btn danger" data-act="delPlan">Eliminar</button>`}
  </div>
  <div style="height:20px"></div>`;
}

function planPreviewHTML(p) {
  const total = C.planTotalSec(p);
  return `<div class="row between"><b>Duração total</b><span class="accent" style="font-weight:800;font-size:18px">${C.fmtDur(total)}${C.planHasManual(p) ? ' + manual' : ''}</span></div>${timelineBar(p)}
  <div class="legend">${Object.entries(C.BLOCK_TYPES).map(([k, t]) => `<span><span class="dot" style="background:${t.color}"></span>${t.label}</span>`).join('')}</div>`;
}

function blockEditorHTML(b, i, n) {
  const col = C.blockColor(b);
  return `<div class="card block-card" style="--c:${col}">
    <div class="block-head">
      <span class="n">${i + 1}</span>
      <span class="dot" style="background:${col}"></span>
      <b class="grow ellipsis">${esc(b.name || 'Bloco')}</b>
      <button class="icon-btn" data-act="blockUp" data-i="${i}" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="Subir">${ICON.up}</button>
      <button class="icon-btn" data-act="blockDown" data-i="${i}" ${i === n - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="Descer">${ICON.down}</button>
      <button class="icon-btn" data-act="blockDup" data-i="${i}" aria-label="Duplicar">${ICON.copy}</button>
      <button class="icon-btn" data-act="blockDel" data-i="${i}" aria-label="Eliminar">${ICON.x}</button>
    </div>
    <div class="grid2">
      <label class="f"><span>Nome</span><input class="inp" data-bind="blocks.${i}.name" value="${esc(b.name)}" autocomplete="off"></label>
      <label class="f"><span>Tipo</span><select class="inp" data-bind="blocks.${i}.type" data-rerender="1">${Object.entries(C.BLOCK_TYPES).map(([k, t]) => `<option value="${k}" ${b.type === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select></label>
    </div>
    <div class="grid2">
      <label class="f"><span>Duração ${b.duration > 0 ? '' : '<span class="warn-t">(0 = manual)</span>'}</span>${durInput(`blocks.${i}.duration`, b.duration)}</label>
      <label class="f"><span>Repetições</span><div class="row" style="gap:6px"><button class="icon-btn" data-act="repDec" data-i="${i}">−</button><input class="inp num" style="width:60px" data-bind="blocks.${i}.reps" data-type="int" type="number" inputmode="numeric" min="1" value="${b.reps}"><button class="icon-btn" data-act="repInc" data-i="${i}">+</button></div></label>
    </div>
    <div class="grid2">
      <label class="f"><span>Descanso entre reps</span>${durInput(`blocks.${i}.rest`, b.rest)}</label>
      <label class="f"><span>Nome do descanso</span><input class="inp" data-bind="blocks.${i}.restName" value="${esc(b.restName || '')}" placeholder="Recuperação" autocomplete="off"></label>
    </div>
    <label class="f"><span>Partida da série (opcional)</span><input class="inp" data-bind="blocks.${i}.start" value="${esc(b.start || '')}" list="dl-points" placeholder="Nome do ponto — vazio = continua onde está" autocomplete="off"></label>
    ${b.rest > 0 ? `<label class="check small"><input type="checkbox" data-bind="blocks.${i}.restAfterLast" data-type="bool" ${b.restAfterLast !== false ? 'checked' : ''}>Descanso também após a última repetição</label>` : ''}
    <div class="f"><span class="small muted" style="display:block;margin-bottom:6px;font-weight:600">Cor</span><div class="colors">${COLORS.map((c) => `<button data-act="blockColor" data-i="${i}" data-c="${c}" class="${(b.color || '') === c ? 'on' : ''}" style="background:${c || C.BLOCK_TYPES[b.type]?.color};${c ? '' : 'outline:2px dashed #fff3;outline-offset:2px'}" aria-label="${c || 'automática'}"></button>`).join('')}</div></div>
  </div>`;
}

// =====================================================================
// HISTÓRICO
// =====================================================================
function sessionDuration(s) { return s.endElapsed || 0; }

function viewHistory() {
  const list = S.sessions;
  return `
  <div class="topbar"><h1>Histórico</h1>${list.length >= 2 ? '<button class="btn sm" data-act="openCompare">Comparar</button>' : ''}</div>
  ${S.active ? `<div class="info" style="margin-bottom:12px">Há uma aula a decorrer. <button class="btn sm primary" data-act="goLive">Voltar à aula</button></div>` : ''}
  ${list.length ? `<div class="list">${list.map((s) => {
    const n = Object.values(s.passes).reduce((a, p) => a + p.length, 0);
    return `<div class="item" data-act="openSession" data-id="${s.id}" style="cursor:pointer;align-items:flex-start">
      <div class="grow"><div class="title">${esc(s.name)}</div>
      <div class="small muted">${C.fmtDateTime(s.startWall || s.createdAt)} · ${C.fmtClock(sessionDuration(s), false)}</div>
      <div class="small muted">${esc(s.route.name)}${s.plan ? ' · ' + esc(s.plan.name) : ''}</div>
      <div class="small"><span class="accent">${s.athletes.length}</span> atletas · ${n} passagens ${s.route.precise ? '' : '<span class="pill est">≈</span>'}</div></div>
      ${ICON.chev.replace('<svg', '<svg width="20" height="20" style="fill:none;stroke:#5c6670;stroke-width:2;flex:none"')}
    </div>`;
  }).join('')}</div>` : '<div class="empty">As aulas terminadas aparecem aqui.</div>'}
  <h3>Atletas</h3>
  <div class="list">${[...S.athletes].sort(byName).map((a) => `<div class="item" data-act="openAthleteHist" data-id="${a.id}" style="cursor:pointer;min-height:48px"><span class="grow">${esc(a.name)}</span><span class="small muted">${athleteSessionCount(a.id)} sessões</span></div>`).join('') || '<p class="muted small">—</p>'}</div>`;
}

function viewSession(id) {
  const s = S.sessions.find((x) => x.id === id);
  if (!s) return `${backBtn('backHistory')}<div class="empty">Sessão não encontrada.</div>`;
  const { realized, rows } = C.sessionSummary(s);
  const est = s.route.precise ? '' : '≈';
  const sortKey = ui.params.sort || 'dist';
  const sorters = {
    dist: (a, b) => b.stats.dist - a.stats.dist || (a.stats.lastT ?? 1e15) - (b.stats.lastT ?? 1e15),
    speed: (a, b) => (b.stats.avgSpeed || 0) - (a.stats.avgSpeed || 0),
    name: (a, b) => byName(a.athlete, b.athlete),
  };
  const sorted = [...rows].sort(sorters[sortKey] || sorters.dist);
  const best = Math.max(0, ...rows.map((r) => r.stats.avgSpeed || 0));
  const bestSeg = Math.max(0, ...rows.map((r) => r.stats.bestSpeed || 0));
  const workIvs = realized.map((r, k) => ({ r, k })).filter((x) => !x.r.after);
  const ivSel = ui.params.iv != null ? +ui.params.iv
    : (workIvs.find((x) => x.r.iv.type === 'effort') || workIvs.find((x) => x.r.iv.type !== 'recovery'))?.k ?? 0;
  const ivRows = realized.length ? rows.map((r) => {
    const br = C.intervalBreakdown(r.stats, realized).find((b) => b.ivIdx === ivSel);
    return { a: r.athlete, b: br };
  }).sort((x, y) => (y.b?.speed || 0) - (x.b?.speed || 0)) : [];
  const ivBest = Math.max(0, ...ivRows.map((r) => r.b?.speed || 0));
  return `
  ${backBtn('backHistory', 'Histórico')}
  <h1 style="margin-bottom:4px">${esc(s.name)}</h1>
  <div class="small muted">${C.fmtDateTime(s.startWall || s.createdAt)} · duração ${C.fmtClock(s.endElapsed)}</div>
  <div class="small muted">${esc(s.route.name)} (volta ${C.fmtDist(s.route.lapDistance)}, ${s.route.points.length} pontos) ${s.route.precise ? '<span class="pill ok">medido</span>' : '<span class="pill est">≈ estimativas</span>'}</div>
  <div class="small muted">${s.plan ? 'Treino: ' + esc(s.plan.name) : 'Sem treino'}</div>
  ${s.route.precise ? '' : '<div class="notice" style="margin-top:10px">Os pontos não foram medidos com precisão: distâncias, ritmos e velocidades são <b>estimativas</b> baseadas nas distâncias configuradas.</div>'}

  <div class="btn-row" style="margin-top:12px"><button class="btn sm" data-act="exportXlsx" data-id="${s.id}">Excel</button><button class="btn sm" data-act="exportCsv" data-id="${s.id}" data-k="passes">CSV passagens</button><button class="btn sm" data-act="exportCsv" data-id="${s.id}" data-k="summary">CSV resumo</button></div>

  <div class="row between"><h3>Resultados</h3>
    <div class="seg" style="width:190px"><button class="${sortKey === 'dist' ? 'on' : ''}" data-act="sessSort" data-k="dist">Dist.</button><button class="${sortKey === 'speed' ? 'on' : ''}" data-act="sessSort" data-k="speed">Vel.</button><button class="${sortKey === 'name' ? 'on' : ''}" data-act="sessSort" data-k="name">Nome</button></div></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Atleta</th><th>Dist.</th><th>Tempo</th><th>Ritmo</th><th>km/h</th><th>Melhor seg.</th></tr></thead><tbody>
    ${sorted.map((r) => `<tr class="click" data-act="sessAthlete" data-id="${r.athlete.id}">
      <td class="name">${esc(r.athlete.name)}</td><td>${r.stats.count ? est + C.fmtDist(r.stats.dist) : '—'}</td><td>${r.stats.count ? C.fmtClock(r.stats.runTime) : '—'}</td>
      <td>${est}${C.fmtPace(r.stats.avgPace)}</td><td class="${r.stats.avgSpeed && r.stats.avgSpeed === best ? 'best' : ''}">${C.fmtSpeed(r.stats.avgSpeed)}</td>
      <td class="${r.stats.bestSpeed && r.stats.bestSpeed === bestSeg ? 'best' : ''}">${C.fmtSpeed(r.stats.bestSpeed)}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="xs muted">Toque num atleta para ver segmentos, evolução da velocidade e corrigir passagens.</p>

  ${realized.length ? `
  <h3>Comparação por intervalo</h3>
  <select class="inp" data-act-change="sessIv">${realized.map((r, k) => `<option value="${k}" ${k === ivSel ? 'selected' : ''}>${k + 1}. ${esc(C.ivLabel(r))} (${C.fmtClock(r.start, false)}–${isFinite(r.end) ? C.fmtClock(r.end, false) : ''})</option>`).join('')}</select>
  <div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>Atleta</th><th>Dist.</th><th>Tempo</th><th>Ritmo</th><th>km/h</th></tr></thead><tbody>
  ${ivRows.map((r) => `<tr><td class="name">${esc(r.a.name)}</td>${r.b ? `<td>${est}${C.fmtDist(r.b.d)}</td><td>${C.fmtClock(r.b.dt)}</td><td>${C.fmtPace(r.b.pace)}</td><td class="${r.b.speed === ivBest ? 'best' : ''}">${C.fmtSpeed(r.b.speed)}</td>` : '<td colspan="4" class="dim">sem passagens neste intervalo</td>'}</tr>`).join('')}
  </tbody></table></div>
  <p class="xs muted">Estimativa: a distância de cada segmento é repartida pelos intervalos em proporção do tempo. Para intervalos curtos, use pontos de passagem mais próximos.</p>` : ''}

  <h3>Aula</h3>
  <div class="btn-row"><button class="btn" data-act="repeatSession" data-id="${s.id}">Repetir esta aula</button><button class="btn" data-act="renameSession" data-id="${s.id}">${ICON.edit}Renomear</button></div>
  <div class="btn-row" style="margin-top:8px"><button class="btn danger" data-act="deleteSession" data-id="${s.id}">Eliminar sessão</button></div>
  <div style="height:24px"></div>`;
}

function openSessionAthlete(sid, aid) {
  const sh = openSheet({
    title: 'Análise',
    full: true,
    render: () => {
      const s = S.sessions.find((x) => x.id === sid);
      const a = s.athletes.find((x) => x.id === aid);
      if (!a) return '<p>Atleta retirado.</p>';
      const realized = C.realizedIntervals(s, s.endElapsed);
      const st = C.athleteStats(s.route, s.passes[aid] || [], a.startT || 0, realized, s.intervals);
      const est = s.route.precise ? '' : '≈';
      const mx = Math.max(1, ...st.segs.map((g) => g.speed || 0));
      const br = C.intervalBreakdown(st, realized);
      return `
      <div style="font-size:22px;font-weight:800">${esc(a.name)}</div>
      <div class="small muted">${esc(s.name)} · ${C.fmtDate(s.startWall || s.createdAt)}</div>
      <div class="kv" style="margin-top:10px">
        <div class="stat"><div class="k">Distância</div><div class="v">${est}${C.fmtDist(st.dist)}</div></div>
        <div class="stat"><div class="k">Ritmo médio</div><div class="v">${est}${C.fmtPace(st.avgPace)}<small>/km</small></div></div>
        <div class="stat"><div class="k">Vel. média</div><div class="v">${C.fmtSpeed(st.avgSpeed)}<small> km/h</small></div></div>
      </div>
      <h3>Velocidade por segmento</h3>
      ${st.segs.length ? `<div class="card"><div class="bars">${st.segs.map((g) => `<div title="${C.fmtSpeed(g.speed)} km/h" style="height:${((g.speed || 0) / mx) * 100}%;background:${g.ivIdx >= 0 ? realized[g.ivIdx].iv.color : '#39ff14'}"></div>`).join('')}</div>
        <div class="row between xs muted"><span>início</span><span>máx ${C.fmtSpeed(mx)} km/h</span><span>fim</span></div></div>` : '<p class="muted">Sem passagens.</p>'}
      ${br.length ? `<h3>Por intervalo <span class="pill est" style="text-transform:none;letter-spacing:0">estimativa</span></h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Intervalo</th><th>Dist.</th><th>Tempo</th><th>Ritmo</th><th>km/h</th></tr></thead><tbody>
        ${br.map((b) => `<tr><td><span class="dot" style="background:${b.real.iv.color}"></span> ${esc(C.ivLabel(b.real))}</td><td>${est}${C.fmtDist(b.d)}</td><td>${C.fmtClock(b.dt)}</td><td>${C.fmtPace(b.pace)}</td><td>${C.fmtSpeed(b.speed)}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
      <h3>Segmentos</h3>
      ${st.segs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Ponto</th><th>Dist.</th><th>Tempo</th><th>Parcial</th><th>Ritmo</th><th>km/h</th><th>Ritmo acum.</th></tr></thead><tbody>
        ${st.segs.map((g, i) => {
          const prev = i ? st.segs[i - 1].speed : null;
          const tr = prev && g.speed ? (g.speed >= prev ? '<span class="trend-up">▲</span>' : '<span class="trend-down">▼</span>') : '';
          return `<tr><td class="dim">${g.n + 1}</td><td>${g.runStart && !g.untimed ? `<div class="xs accent">▶ partida ${esc(g.runStart)}</div>` : ''}${esc(g.pointName)} <span class="dim">V${g.lap}</span>${g.untimed ? ' <span class="xs muted">(não conta)</span>' : ''}</td><td>${C.fmtDist(g.dist)}</td><td>${C.fmtClock(g.t)}</td><td>${C.fmtClock(g.dt)}</td><td>${C.fmtPace(g.pace)}</td><td>${C.fmtSpeed(g.speed)} ${tr}</td><td>${C.fmtPace(g.cumPace)}</td></tr>`;
        }).join('')}
      </tbody></table></div>` : ''}
      <div class="btn-row" style="margin-top:14px"><button class="btn" data-sact="edit">${ICON.edit}Corrigir passagens</button><button class="btn" data-sact="evo">Evolução do atleta</button></div>`;
    },
    foot: () => '<button class="btn" data-close>Fechar</button>',
    actions: {
      edit: () => openPassEditor(sid, aid),
      evo: (b, e, s2) => { s2.close(true); go('historico', 'athlete', { id: aid, fromSession: sid }); },
    },
  });
  return sh;
}

function viewCompare() {
  const list = S.sessions;
  const a = ui.params.a || list[1]?.id;
  const b = ui.params.b || list[0]?.id;
  const sa = list.find((s) => s.id === a);
  const sb = list.find((s) => s.id === b);
  const opt = (sel) => list.map((s) => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${C.fmtDate(s.startWall || s.createdAt)} — ${esc(s.name)}</option>`).join('');
  let table = '';
  if (sa && sb) {
    const ra = new Map(C.sessionSummary(sa).rows.map((r) => [r.athlete.id, r]));
    const rb = new Map(C.sessionSummary(sb).rows.map((r) => [r.athlete.id, r]));
    const ids = [...new Set([...ra.keys(), ...rb.keys()])];
    const rows = ids.map((id) => ({ id, A: ra.get(id), B: rb.get(id) }))
      .sort((x, y) => ((x.A && x.B) === (y.A && y.B) ? 0 : x.A && x.B ? -1 : 1));
    table = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Atleta</th><th>Dist. A</th><th>Dist. B</th><th>km/h A</th><th>km/h B</th><th>Δ km/h</th><th>Ritmo A</th><th>Ritmo B</th></tr></thead><tbody>
      ${rows.map((r) => {
        const name = (r.A || r.B).athlete.name;
        const d = r.A && r.B && r.A.stats.avgSpeed && r.B.stats.avgSpeed ? r.B.stats.avgSpeed - r.A.stats.avgSpeed : null;
        return `<tr><td class="name">${esc(name)}</td><td>${r.A ? C.fmtDist(r.A.stats.dist) : '—'}</td><td>${r.B ? C.fmtDist(r.B.stats.dist) : '—'}</td>
          <td>${r.A ? C.fmtSpeed(r.A.stats.avgSpeed) : '—'}</td><td>${r.B ? C.fmtSpeed(r.B.stats.avgSpeed) : '—'}</td>
          <td class="${d == null ? '' : d >= 0 ? 'trend-up' : 'trend-down'}">${d == null ? '—' : (d >= 0 ? '+' : '−') + C.fmtSpeed(Math.abs(d))}</td>
          <td>${r.A ? C.fmtPace(r.A.stats.avgPace) : '—'}</td><td>${r.B ? C.fmtPace(r.B.stats.avgPace) : '—'}</td></tr>`;
      }).join('')}</tbody></table></div>
      ${!sa.route.precise || !sb.route.precise ? '<p class="xs muted">≈ Pelo menos uma das sessões usa distâncias estimadas.</p>' : ''}
      ${sa.route.id !== sb.route.id ? '<p class="xs warn-t">Atenção: percursos diferentes — compare sobretudo velocidades e ritmos.</p>' : ''}`;
  }
  return `
  ${backBtn('backHistory', 'Histórico')}
  <h1>Comparar sessões</h1>
  <label class="f"><span>Sessão A</span><select class="inp" data-act-change="cmpA">${opt(a)}</select></label>
  <label class="f"><span>Sessão B</span><select class="inp" data-act-change="cmpB">${opt(b)}</select></label>
  ${table}`;
}

// =====================================================================
// DEFINIÇÕES
// =====================================================================
function viewSettings() {
  const st = S.settings;
  const tg = (k, label, sub = '') => `<label class="check"><input type="checkbox" data-setting="${k}" ${st[k] !== false && st[k] ? 'checked' : ''}><span>${label}${sub ? `<br><span class="small muted">${sub}</span>` : ''}</span></label>`;
  const backup = getActiveBackup();
  return `
  ${backBtn('closeSettings')}
  <h1>Definições</h1>
  <h3>Som e avisos</h3>
  <div class="card">
    ${tg('sound', 'Sinais sonoros', 'Bips nas mudanças de intervalo. No iPhone o modo silencioso pode silenciar a app.')}
    ${tg('countdownBeeps', 'Contagem 3-2-1 antes de cada mudança')}
    ${tg('passBeep', 'Bip curto ao registar passagem')}
    ${tg('voice', 'Anunciar intervalos por voz')}
    ${tg('ignoreSilent', 'Tocar mesmo em modo silencioso', 'Usa a sessão de áudio "playback" (iOS 17+). Pode interromper música.')}
    <button class="btn sm" data-act="testSound">Testar som</button>
  </div>
  <h3>Cronómetro</h3>
  <div class="card">
    ${tg('startCountdown', 'Contagem 3-2-1 antes de INICIAR')}
    ${tg('keepAwake', 'Manter o ecrã ligado durante a aula')}
    <label class="f" style="margin-top:8px"><span>Proteção contra toque duplo (segundos)</span><input class="inp" type="number" inputmode="decimal" step="0.1" min="0" max="20" data-setting-num="minGap" value="${st.minGap}"></label>
    <p class="small muted">Ignora um segundo toque no mesmo atleta antes deste tempo.</p>
  </div>
  <h3>Dados e cópias de segurança</h3>
  <div class="card stack">
    <p class="small muted">Tudo fica guardado só neste dispositivo. Faça cópias regulares.<br>Armazenamento: ${S.idbOk ? 'IndexedDB + localStorage' : 'localStorage'} · ${S.sessions.length} sessões · ${S.athletes.length} atletas · ${S.routes.length} percursos · ${S.plans.length} treinos.</p>
    <button class="btn block" data-act="backupExport">Exportar cópia de segurança (JSON)</button>
    <label class="btn block" style="position:relative">Importar cópia / dados (JSON)<input type="file" accept=".json,application/json" data-act-file="backupImport" style="position:absolute;inset:0;opacity:0"></label>
    ${backup ? `<button class="btn block" data-act="restoreActive">Recuperar última aula terminada como ativa</button>` : ''}
    <button class="btn block danger" data-act="wipeAll">Apagar todos os dados…</button>
  </div>
  <p class="xs dim" style="text-align:center;margin-top:16px">Running Coach Timer v${APP_VERSION}</p>
  <div style="height:20px"></div>`;
}

// =====================================================================
// AÇÕES
// =====================================================================
const A = {
  goHome: () => go('aula'),
  goLive: () => go('aula'),
  openSettings: () => go('aula', 'settings'),
  closeSettings: () => go('aula'),

  // setup
  setupRoute: (el) => { ensureSetup().routeId = el.value; saveSetupPrefs(); render(); },
  setupPlan: (el) => { ensureSetup().planId = el.value; saveSetupPrefs(); render(); },
  setupToggle: (el) => {
    const su = ensureSetup();
    const id = el.dataset.id;
    su.ids = su.ids.includes(id) ? su.ids.filter((x) => x !== id) : [...su.ids, id];
    saveSetupPrefs();
    keepName();
    render();
  },
  setupAll: () => { keepName(); ensureSetup().ids = S.athletes.map((a) => a.id); saveSetupPrefs(); render(); },
  setupNone: () => { keepName(); ensureSetup().ids = []; saveSetupPrefs(); render(); },
  quickAddAthlete: () => {
    const inp = $('#quick-ath');
    const v = inp.value.trim();
    if (!v) return inp.focus();
    keepName();
    const added = addAthletesFromText(v);
    if (!added.length) return toast('Esse atleta já existe.');
    const su = ensureSetup();
    su.ids.push(...added.map((a) => a.id));
    saveSetupPrefs();
    render();
    $('#quick-ath')?.focus();
  },
  prepareSession: () => {
    keepName();
    const su = ensureSetup();
    const route = S.routes.find((r) => r.id === su.routeId);
    if (!route) return toast('Escolha um percurso.');
    const errs = C.validateRoute(route);
    if (errs.length) return toast('Percurso inválido: ' + errs[0]);
    if (!su.ids.length) return toast('Selecione os atletas desta aula (toque nos nomes ou em Todos).');
    try {
      S.active = createSession();
    } catch (e) {
      console.error(e);
      return toast('Erro ao preparar a aula: ' + e.message + '. Feche e volte a abrir a app.', { ms: 8000 });
    }
    saveActive();
    Snd.unlock();
    render(true);
  },
  cancelSession: async () => {
    const ok = await confirmBox('Cancelar aula?', 'A aula ainda não começou. Voltar à preparação?', { ok: 'Cancelar aula', cancel: 'Manter' });
    if (!ok) return;
    S.active = null;
    saveActive();
    render(true);
  },
  editStarts: () => openStartsEditor(),
  startSession: () => startSession(),
  pauseSession: () => pauseSession(),
  resumeSession: () => resumeSession(),
  skipInterval: () => skipInterval(),
  finishSession: () => finishSession(),
  liveMenu: () => liveMenu(),
  undoPass: (el) => undoPass(el.dataset.id),
  editPasses: (el) => openPassEditor('active', el.dataset.id),
  setView: (el) => { S.settings.view = el.dataset.v; saveConfig(); render(); },
  setOrder: (el) => {
    S.settings.order = el.dataset.v;
    saveConfig();
    if (bySpeed()) rerank();
    const t = $('#order-tools'); if (t) t.innerHTML = orderToolsHTML();
    refreshAthletesAll();
  },
  rerankNow: () => { rerank(); refreshAthletesAll(); toast('Ordenado pelos mais rápidos.', { ms: 1500 }); },

  // atletas
  addAthlete: () => {
    const inp = $('#new-ath');
    const v = inp.value.trim();
    if (!v) return inp.focus();
    const added = addAthletesFromText(v);
    if (!added.length) toast('Esse atleta já existe.');
    else toast(added.length > 1 ? `${added.length} atletas adicionados.` : `${added[0].name} adicionado.`);
    render();
    $('#new-ath')?.focus();
  },
  renameAthlete: async (el) => {
    const a = S.athletes.find((x) => x.id === el.dataset.id);
    const v = await promptBox('Editar atleta', { label: 'Nome', value: a.name });
    if (v == null || !v.trim()) return;
    a.name = v.trim();
    saveConfig();
    if (S.active) {
      const sa = S.active.athletes.find((x) => x.id === a.id);
      if (sa) { sa.name = a.name; saveActive(); }
    }
    render();
  },
  deleteAthlete: async (el) => {
    const i = S.athletes.findIndex((x) => x.id === el.dataset.id);
    const a = S.athletes[i];
    const ok = await confirmBox('Remover atleta?', `Remover <b>${esc(a.name)}</b> da lista? Os resultados no histórico mantêm-se.`, { ok: 'Remover', danger: true });
    if (!ok) return;
    S.athletes.splice(i, 1);
    saveConfig();
    render();
    toast(`${a.name} removido.`, { action: 'Anular', onAction: () => { S.athletes.push(a); saveConfig(); render(); } });
  },
  openAthlete: (el) => go('atletas', 'athlete', { id: el.dataset.id }),
  openAthleteHist: (el) => go('historico', 'athlete', { id: el.dataset.id }),
  backAthletes: () => go('atletas'),
  backToSession: () => (ui.params.fromSession ? go('historico', 'session', { id: ui.params.fromSession }) : go('historico')),

  // percursos
  newRoute: () => { ui.draft = newRouteDraft(); ui.dirty = false; go('percursos', 'route', { isNew: true }); },
  importRoute: () => openImportSheet('route'),
  editRoute: (el) => {
    const r = S.routes.find((x) => x.id === el.dataset.id);
    ui.draft = C.clone(r);
    ui.dirty = false;
    go('percursos', 'route', { isNew: false });
  },
  addPoint: () => {
    const r = ui.draft;
    const last = r.points.at(-1);
    r.points.push({ id: C.uid(), name: `Ponto ${r.points.length + 1}`, dist: '' });
    ui.dirty = true;
    render();
    const inputs = $$('#pts .pt-row');
    inputs.at(-1)?.querySelector('[data-type="num"]')?.focus();
    void last;
  },
  delPoint: (el) => { ui.draft.points.splice(+el.dataset.i, 1); ui.dirty = true; render(); },
  saveRoute: () => {
    const r = ui.draft;
    r.name = (r.name || '').trim();
    r.points.forEach((p) => { p.name = (p.name || '').trim(); });
    const errs = C.validateRoute(r);
    if (errs.length) { toast(errs[0]); $('#route-preview').innerHTML = routePreviewHTML(r); return; }
    const nr = C.normalizeRoute(r);
    const i = S.routes.findIndex((x) => x.id === nr.id);
    if (i >= 0) S.routes[i] = nr; else S.routes.push(nr);
    saveConfig();
    ui.draft = null;
    ui.dirty = false;
    toast('Percurso guardado.');
    go('percursos');
  },
  dupRoute: () => {
    const r = C.clone(ui.draft);
    r.id = C.uid();
    r.name = `${r.name} (cópia)`;
    r.points.forEach((p) => { p.id = C.uid(); });
    ui.draft = r;
    ui.dirty = true;
    go('percursos', 'route', { isNew: true });
    toast('Cópia criada — guarde para manter.');
  },
  delRoute: async () => {
    const r = ui.draft;
    const ok = await confirmBox('Eliminar percurso?', `Eliminar <b>${esc(r.name)}</b>? As sessões já guardadas não são afetadas.`, { ok: 'Eliminar', danger: true });
    if (!ok) return;
    const i = S.routes.findIndex((x) => x.id === r.id);
    const old = S.routes[i];
    if (i >= 0) S.routes.splice(i, 1);
    saveConfig();
    ui.draft = null; ui.dirty = false;
    go('percursos');
    toast('Percurso eliminado.', { action: 'Anular', onAction: () => { S.routes.splice(i, 0, old); saveConfig(); render(); } });
  },
  cancelDraft: async () => {
    const tab = ui.tab;
    if (!(await guardDraft())) return;
    go(tab);
  },

  // treinos
  newPlan: () => { ui.draft = { id: C.uid(), name: '', blocks: [C.newBlock()] }; ui.dirty = false; go('treinos', 'plan', { isNew: true }); },
  importPlan: () => openImportSheet('plan'),
  editPlan: (el) => { ui.draft = C.clone(S.plans.find((x) => x.id === el.dataset.id)); ui.dirty = false; go('treinos', 'plan', { isNew: false }); },
  dupPlanList: (el) => {
    const p = C.clone(S.plans.find((x) => x.id === el.dataset.id));
    p.id = C.uid(); p.name = `${p.name} (cópia)`; p.blocks.forEach((b) => { b.id = C.uid(); });
    S.plans.push(p);
    saveConfig();
    toast('Treino duplicado.');
    render();
  },
  addBlock: () => {
    const p = ui.draft;
    const last = p.blocks.at(-1);
    p.blocks.push(C.newBlock(last && last.type === 'effort' ? { type: 'recovery', name: 'Recuperação', duration: 90 } : {}));
    ui.dirty = true;
    render();
  },
  blockUp: (el) => moveBlock(+el.dataset.i, -1),
  blockDown: (el) => moveBlock(+el.dataset.i, 1),
  blockDup: (el) => {
    const i = +el.dataset.i;
    const b = { ...C.clone(ui.draft.blocks[i]), id: C.uid() };
    ui.draft.blocks.splice(i + 1, 0, b);
    ui.dirty = true;
    render();
  },
  blockDel: (el) => { ui.draft.blocks.splice(+el.dataset.i, 1); ui.dirty = true; render(); },
  repInc: (el) => { const b = ui.draft.blocks[+el.dataset.i]; b.reps = (Number(b.reps) || 1) + 1; ui.dirty = true; render(); },
  repDec: (el) => { const b = ui.draft.blocks[+el.dataset.i]; b.reps = Math.max(1, (Number(b.reps) || 1) - 1); ui.dirty = true; render(); },
  blockColor: (el) => { ui.draft.blocks[+el.dataset.i].color = el.dataset.c; ui.dirty = true; render(); },
  savePlan: () => {
    const p = ui.draft;
    p.name = (p.name || '').trim();
    const errs = C.validatePlan(p);
    if (errs.length) return toast(errs[0]);
    p.blocks.forEach((b) => { b.reps = Math.max(1, Math.floor(Number(b.reps) || 1)); });
    const i = S.plans.findIndex((x) => x.id === p.id);
    if (i >= 0) S.plans[i] = C.clone(p); else S.plans.push(C.clone(p));
    saveConfig();
    ui.draft = null; ui.dirty = false;
    toast('Treino guardado.');
    go('treinos');
  },
  dupPlan: () => {
    const p = C.clone(ui.draft);
    p.id = C.uid(); p.name = `${p.name} (cópia)`; p.blocks.forEach((b) => { b.id = C.uid(); });
    ui.draft = p; ui.dirty = true;
    go('treinos', 'plan', { isNew: true });
    toast('Cópia criada — guarde para manter.');
  },
  delPlan: async () => {
    const p = ui.draft;
    const ok = await confirmBox('Eliminar treino?', `Eliminar <b>${esc(p.name)}</b>? As sessões já guardadas não são afetadas.`, { ok: 'Eliminar', danger: true });
    if (!ok) return;
    const i = S.plans.findIndex((x) => x.id === p.id);
    const old = S.plans[i];
    if (i >= 0) S.plans.splice(i, 1);
    saveConfig();
    ui.draft = null; ui.dirty = false;
    go('treinos');
    toast('Treino eliminado.', { action: 'Anular', onAction: () => { S.plans.splice(i, 0, old); saveConfig(); render(); } });
  },
  planAsText: () => {
    const txt = C.planToText(ui.draft);
    openSheet({
      title: 'Treino em texto',
      render: () => `<p class="small muted">Este texto pode ser reutilizado em "Importar texto".</p><div class="pre" style="user-select:text;-webkit-user-select:text">${esc(txt)}</div>`,
      foot: () => '<button class="btn" data-sact="copy">Copiar</button><button class="btn primary" data-close>Fechar</button>',
      actions: { copy: async () => { try { await navigator.clipboard.writeText(txt); toast('Copiado.'); } catch (e) { toast('Não foi possível copiar.'); } } },
    });
  },

  // histórico
  openSession: (el) => go('historico', 'session', { id: el.dataset.id }),
  backHistory: () => go('historico'),
  sessSort: (el) => { ui.params.sort = el.dataset.k; render(); },
  sessIv: (el) => { ui.params.iv = +el.value; render(); },
  sessAthlete: (el) => openSessionAthlete(ui.params.id, el.dataset.id),
  openCompare: () => go('historico', 'compare', {}),
  cmpA: (el) => { ui.params.a = el.value; render(); },
  cmpB: (el) => { ui.params.b = el.value; render(); },
  exportXlsx: (el) => {
    const s = S.sessions.find((x) => x.id === el.dataset.id);
    const t = C.sessionTables(s);
    const info = [
      ['Aula', s.name], ['Data', C.fmtDateTime(s.startWall || s.createdAt)], ['Duração', C.fmtClock(s.endElapsed)],
      ['Percurso', s.route.name], ['Volta (m)', s.route.lapDistance],
      ['Pontos', s.route.points.map((p) => `${p.name} ${p.dist} m`).join(' | ')],
      ['Distâncias', s.route.precise ? 'medidas' : 'estimadas'],
      ['Treino', s.plan ? s.plan.name : '—'],
    ];
    const bytes = C.buildXlsx([
      { name: 'Resumo', rows: t.summary },
      { name: 'Passagens', rows: t.passes },
      { name: 'Intervalos', rows: t.intervals },
      { name: 'Aula', rows: [['Campo', 'Valor'], ...info] },
    ]);
    deliverFile(`${fileSafe(s.name)}.xlsx`, new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  },
  exportCsv: (el) => {
    const s = S.sessions.find((x) => x.id === el.dataset.id);
    const t = C.sessionTables(s);
    const rows = el.dataset.k === 'summary' ? t.summary : t.passes;
    const csv = C.csvFrom(C.rowsToPT(rows));
    deliverFile(`${fileSafe(s.name)}_${el.dataset.k === 'summary' ? 'resumo' : 'passagens'}.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  },
  repeatSession: (el) => {
    const s = S.sessions.find((x) => x.id === el.dataset.id);
    if (S.active) return toast('Já existe uma aula ativa.');
    if (!S.routes.find((r) => r.id === s.route.id)) { S.routes.push(C.clone(s.route)); saveConfig(); toast('Percurso desta aula recuperado.'); }
    if (s.plan && !S.plans.find((p) => p.id === s.plan.id)) { S.plans.push(C.clone(s.plan)); saveConfig(); }
    for (const a of s.athletes) if (!S.athletes.find((x) => x.id === a.id)) S.athletes.push({ id: a.id, name: a.name, createdAt: Date.now() });
    saveConfig();
    ui.setup = { routeId: s.route.id, planId: s.plan ? s.plan.id : '', ids: s.athletes.map((a) => a.id), name: '' };
    saveSetupPrefs();
    go('aula');
  },
  renameSession: async (el) => {
    const s = S.sessions.find((x) => x.id === el.dataset.id);
    const v = await promptBox('Renomear sessão', { label: 'Nome', value: s.name });
    if (v == null || !v.trim()) return;
    s.name = v.trim();
    await putSession(s);
    render();
  },
  deleteSession: async (el) => {
    const s = S.sessions.find((x) => x.id === el.dataset.id);
    const ok = await confirmBox('Eliminar sessão?', `Eliminar <b>${esc(s.name)}</b> e todas as suas passagens?`, { ok: 'Eliminar', danger: true });
    if (!ok) return;
    await removeSession(s.id);
    go('historico');
    toast('Sessão eliminada.', { action: 'Anular', onAction: async () => { await putSession(s); render(); } });
  },

  // definições
  testSound: () => { Snd.unlock(); setTimeout(() => { Snd.countdown(); Snd.change({ type: 'effort' }); Snd.speak('Teste de som'); }, 60); },
  backupExport: () => {
    const data = exportAll();
    const d = new Date();
    deliverFile(`coach-timer-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`, new Blob([JSON.stringify(data)], { type: 'application/json' }));
  },
  restoreActive: async () => {
    if (S.active) return toast('Já existe uma aula ativa.');
    const b = getActiveBackup();
    if (!b) return;
    const ok = await confirmBox('Recuperar aula?', `Reabrir "<b>${esc(b.name)}</b>" como aula ativa (em pausa)? A sessão no histórico mantém-se até a voltar a terminar.`, { ok: 'Recuperar' });
    if (!ok) return;
    const s = C.clone(b);
    const now = Date.now();
    // retoma em pausa exatamente no tempo em que terminou
    s.status = 'paused';
    s.endedAt = null;
    s.startWall = now - (b.endElapsed || 0);
    s.pauses = [{ from: now, to: null }];
    s.endElapsed = null;
    S.active = s;
    saveActive();
    go('aula');
  },
  wipeAll: async () => {
    const ok = await confirmBox('Apagar TODOS os dados?', 'Atletas, percursos, treinos e histórico serão apagados deste dispositivo. Exporte uma cópia antes. Esta ação não pode ser anulada.', { ok: 'Continuar', danger: true });
    if (!ok) return;
    const v = await promptBox('Confirmar', { label: 'Escreva APAGAR para confirmar', ok: 'Apagar tudo' });
    if (v !== 'APAGAR') return toast('Cancelado.');
    for (const s of [...S.sessions]) await removeSession(s.id);
    S.athletes = []; S.routes = []; S.plans = []; S.active = null;
    saveConfig(); saveActive();
    ui.setup = null;
    go('aula');
    toast('Dados apagados.');
  },
};

function keepName() {
  const inp = $('#setup-name');
  if (inp && ui.setup) ui.setup.name = inp.value;
}
function saveSetupPrefs() {
  const su = ensureSetup();
  S.settings.lastSetup = { routeId: su.routeId, planId: su.planId, ids: su.ids };
  saveConfig();
}
function moveBlock(i, d) {
  const b = ui.draft.blocks;
  const j = i + d;
  if (j < 0 || j >= b.length) return;
  [b[i], b[j]] = [b[j], b[i]];
  ui.dirty = true;
  render();
}

// ------------------------------------------------------------- ligação de eventos
document.addEventListener('click', (e) => {
  if (e.target.closest('.modal-bg')) return; // as folhas tratam os seus cliques
  const tabBtn = e.target.closest('#tabs [data-tab]');
  if (tabBtn) {
    (async () => {
      if (!(await guardDraft())) return;
      go(tabBtn.dataset.tab);
    })();
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = A[el.dataset.act];
  if (fn) fn(el, e);
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.closest('.modal-bg')) return;
  if (el.dataset.actChange && A[el.dataset.actChange]) return A[el.dataset.actChange](el, e);
  if (el.dataset.setting) {
    S.settings[el.dataset.setting] = el.checked;
    saveConfig();
    if (el.dataset.setting === 'keepAwake') updateWake();
    if (el.dataset.setting === 'ignoreSilent' || el.dataset.setting === 'sound') Snd.unlock();
    return;
  }
  if (el.dataset.settingNum) {
    const v = parseFloat(String(el.value).replace(',', '.'));
    if (isFinite(v) && v >= 0) { S.settings[el.dataset.settingNum] = v; saveConfig(); toast('Guardado.'); }
    return;
  }
  if (el.dataset.actFile && A[el.dataset.actFile]) return;
  if (el.dataset.bind && el.dataset.rerender) render();
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.closest('.modal-bg') || !ui.draft) return;
  let path = el.dataset.bind;
  let val;
  if (el.dataset.durpart) {
    const box = el.closest('[data-dur]');
    path = box.dataset.dur;
    const m = parseInt(box.querySelector('[data-durpart="m"]').value, 10) || 0;
    const s = parseInt(box.querySelector('[data-durpart="s"]').value, 10) || 0;
    val = Math.max(0, m * 60 + s);
  } else if (!path) return;
  else if (el.dataset.type === 'num') val = el.value === '' ? '' : parseFloat(String(el.value).replace(',', '.'));
  else if (el.dataset.type === 'int') val = parseInt(el.value, 10) || 1;
  else if (el.dataset.type === 'bool') val = el.checked;
  else val = el.value;
  setPath(ui.draft, path, val);
  ui.dirty = true;
  // pré-visualizações ao vivo
  if (ui.screen === 'route') $('#route-preview').innerHTML = routePreviewHTML(ui.draft);
  if (ui.screen === 'plan') {
    $('#plan-preview').innerHTML = planPreviewHTML(ui.draft);
    if (path.endsWith('.rest') || path.endsWith('.duration')) {
      // mostrar/esconder opção "descanso após última" sem perder foco
      const i = +path.split('.')[1];
      const b = ui.draft.blocks[i];
      const card = el.closest('.block-card');
      const has = card.querySelector('[data-bind$=".restAfterLast"]');
      if (path.endsWith('.rest') && (b.rest > 0) !== !!has) { const f = document.activeElement; const idx = $$('input', card).indexOf(f); render(); const nc = $$('.block-card')[i]; const ni = nc && $$('input', nc)[idx]; if (ni) ni.focus(); }
    }
    if (path.endsWith('.name')) {
      const i = +path.split('.')[1];
      const t = $$('.block-card')[i]?.querySelector('.block-head b');
      if (t) t.textContent = val || 'Bloco';
    }
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.actFile !== 'backupImport') return;
  const f = el.files && el.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (Array.isArray(data)) throw new Error('formato');
    const ok = await confirmBox('Importar dados?', `Ficheiro com ${(data.athletes || []).length} atletas, ${(data.routes || []).length} percursos, ${(data.plans || []).length} treinos e ${(data.sessions || []).length} sessões. Os dados são juntados aos existentes (itens com o mesmo identificador são atualizados).`, { ok: 'Importar' });
    if (!ok) return;
    const c = await importAll(data);
    toast(`Importado: ${c.athletes} atletas, ${c.routes} percursos, ${c.plans} treinos, ${c.sessions} sessões.`);
    ui.setup = null;
    render();
  } catch (err) {
    toast('Ficheiro inválido.');
  } finally {
    el.value = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'new-ath') A.addAthlete();
  if (e.target.id === 'quick-ath') A.quickAddAthlete();
});

// colar vários nomes no campo de atletas
document.addEventListener('paste', (e) => {
  if (e.target.id !== 'new-ath' && e.target.id !== 'quick-ath') return;
  const txt = (e.clipboardData || window.clipboardData).getData('text');
  if (!/\n/.test(txt)) return;
  e.preventDefault();
  const added = addAthletesFromText(txt);
  if (e.target.id === 'quick-ath') { const su = ensureSetup(); su.ids.push(...added.map((a) => a.id)); saveSetupPrefs(); }
  toast(`${added.length} atletas adicionados.`);
  render();
});

function setPath(obj, path, val) {
  const ks = path.split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  o[ks.at(-1)] = val;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    // recupera o cronómetro após bloqueio do ecrã / mudança de app
    if (S.active) { tick(true); refreshLiveChrome(); }
    updateWake();
  } else {
    if (S.active) saveActive();
  }
});
window.addEventListener('pagehide', () => { if (S.active) saveActive(); });
window.addEventListener('beforeunload', (e) => {
  if (S.active && S.active.status !== 'ready') { saveActive(); e.preventDefault(); e.returnValue = ''; }
});
// sincroniza se a aula ativa foi alterada noutro separador
window.addEventListener('storage', (e) => {
  if (e.key === 'stride.active.v1') {
    S.active = e.newValue ? JSON.parse(e.newValue) : null;
    render();
  }
});

// ------------------------------------------------------------- arranque
(async function init() {
  await load();
  if (S.settings.startCountdown === undefined) S.settings.startCountdown = true;
  // treinos/aulas criados em versões antigas: a partida "@ M3" ficou no nome do bloco
  let fixedPlans = 0;
  for (const p of S.plans) if (C.migratePlan(p)) fixedPlans++;
  if (fixedPlans) saveConfig();
  let fixedActive = false;
  if (S.active && S.active.intervals) {
    if (S.active.plan) C.migratePlan(S.active.plan);
    fixedActive = C.migrateIntervals(S.active.intervals, S.active.route);
    if (fixedActive) saveActive();
  }
  if (fixedPlans || fixedActive) setTimeout(() => toast(`Partidas das séries corrigidas (${fixedPlans} treino${fixedPlans === 1 ? '' : 's'}${fixedActive ? ' e a aula atual' : ''}).`, { ms: 6000 }), 900);
  if (S.active) {
    ui.tab = 'aula';
    if (S.active.status === 'running' || S.active.status === 'paused') {
      // recuperação após a app ter sido fechada
      C.syncTimeline(S.active, C.elapsedAt(S.active, Date.now()));
      ui.goFor = S.active.id;
      saveActive();
      setTimeout(() => toast('Aula recuperada — o cronómetro continuou a contar.'), 300);
    }
  }
  render(true);
  updateWake();
  requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch((e) => console.warn('SW', e));
    // nova versão instalada: recarrega já se não houver aula a decorrer; senão avisa
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      const busy = S.active && (S.active.status === 'running' || S.active.status === 'paused');
      if (busy) return toast('Há uma versão nova da app. Será usada quando reabrir a app depois da aula.', { ms: 6000 });
      reloaded = true;
      location.reload();
    });
  }
  window.__coach = { S, C, ui, registerPass, tick, render, go }; // apoio a testes
})();
