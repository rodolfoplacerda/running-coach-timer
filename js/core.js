// =====================================================================
// Running Coach Timer — núcleo de cálculo (sem dependências de UI)
// Nada aqui fixa distâncias, percursos ou treinos: tudo vem dos dados.
// =====================================================================

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- formatos
const pad = (n, l = 2) => String(n).padStart(l, '0');

/** ms -> "m:ss.d" (ou "h:mm:ss.d"). Trunca às décimas. */
export function fmtClock(ms, tenths = true) {
  if (ms == null || !isFinite(ms)) return '--:--';
  const neg = ms < 0;
  ms = Math.abs(ms);
  const tt = Math.floor(ms / 100 + 1e-9);
  const d = tt % 10;
  const totalS = Math.floor(tt / 10);
  const s = totalS % 60;
  const m = Math.floor(totalS / 60) % 60;
  const h = Math.floor(totalS / 3600);
  let out = h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  if (tenths) out += `.${d}`;
  return (neg ? '-' : '') + out;
}

/** Contagem decrescente: arredonda para cima nas décimas (nunca mostra 0 antes do fim). */
export function fmtCountdown(ms) {
  if (ms == null || !isFinite(ms)) return '--:--';
  return fmtClock(Math.max(0, Math.ceil(ms / 100) * 100));
}

/** segundos -> "m:ss" */
export function fmtDur(sec) {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Duração legível curta: 90 -> "1:30", 60 -> "1 min", 30 -> "30 s" */
export function fmtDurHuman(sec) {
  sec = Math.round(sec || 0);
  if (sec === 0) return 'manual';
  if (sec < 60) return `${sec} s`;
  if (sec % 60 === 0) return `${sec / 60} min`;
  return fmtDur(sec);
}

const num = (v, dec) =>
  Number(v).toFixed(dec).replace('.', ',');

/** metros -> "850 m" / "1,25 km" */
export function fmtDist(m) {
  if (m == null || !isFinite(m)) return '—';
  if (Math.abs(m) < 1000) return `${Math.round(m)} m`;
  return `${num(m / 1000, 2)} km`;
}

/** s/km -> "4:18" */
export function fmtPace(secPerKm) {
  if (!secPerKm || !isFinite(secPerKm) || secPerKm <= 0) return '—';
  if (secPerKm > 59 * 60) return '—';
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

export function fmtSpeed(kmh) {
  if (!kmh || !isFinite(kmh) || kmh <= 0) return '—';
  return num(kmh, 1);
}

export function fmtNumPT(v, dec = 1) {
  if (v == null || !isFinite(v)) return '';
  return num(v, dec);
}

export function fmtDate(ts) {
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
export function fmtDateTime(ts) {
  const d = new Date(ts);
  return `${fmtDate(ts)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Lê "1:23.4", "83.4", "83,4", "1:02:03.5" -> ms (null se inválido) */
export function parseClock(str) {
  if (str == null) return null;
  str = String(str).trim().replace(',', '.');
  if (!str) return null;
  const parts = str.split(':');
  if (parts.length > 3) return null;
  let total = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!/^\d+(\.\d*)?$/.test(p)) return null;
    const v = parseFloat(p);
    if (i < parts.length - 1 && p.includes('.')) return null;
    if (i > 0 && v >= 60) return null;
    total = total * 60 + v;
  }
  return Math.round(total * 1000);
}

/** Lê "1:30", "90", "1'30", "1m30s", "2 min" -> segundos (null se inválido) */
export function parseDurText(str) {
  if (str == null) return null;
  const s = String(str).trim().toLowerCase().replace(',', '.');
  if (!s) return null;
  let m;
  if ((m = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/))) {
    if (m[3] != null) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    return +m[1] * 60 + +m[2];
  }
  if ((m = s.match(/^(\d+(?:\.\d+)?)$/))) return Math.round(+m[1]);
  const d = findDuration(s);
  if (d && d.rest.trim() === '') return d.sec;
  return null;
}

// ---------------------------------------------------------------- percursos
/** Ordena pontos por distância. Devolve cópia. */
export function normalizeRoute(route) {
  const r = clone(route);
  r.lapDistance = Number(r.lapDistance) || 0;
  r.points = (r.points || [])
    .map((p) => ({ ...p, dist: Number(p.dist) }))
    .sort((a, b) => a.dist - b.dist);
  return r;
}

export function validateRoute(route) {
  const errs = [];
  if (!route.name || !route.name.trim()) errs.push('Indique um nome para o percurso.');
  const L = Number(route.lapDistance);
  if (!(L > 0)) errs.push('A distância da volta tem de ser maior que 0.');
  const pts = route.points || [];
  if (!pts.length) errs.push('Crie pelo menos um ponto de passagem.');
  const seen = new Set();
  pts.forEach((p, i) => {
    const d = Number(p.dist);
    const label = p.name || `Ponto ${i + 1}`;
    if (!(d > 0)) errs.push(`"${label}": a distância tem de ser maior que 0.`);
    else if (L > 0 && d > L + 1e-9)
      errs.push(`"${label}": ${d} m é maior que a volta (${L} m).`);
    if (seen.has(d)) errs.push(`Há dois pontos com a mesma distância (${d} m).`);
    seen.add(d);
    if (!p.name || !String(p.name).trim()) errs.push(`O ponto ${i + 1} não tem nome.`);
  });
  return errs;
}

/**
 * Pontos pela ordem em que são encontrados a partir da posição 'startPos' (m desde a
 * origem da volta), com a distância 'off' desde essa posição (0 < off <= volta).
 */
export function routeOrder(route, startPos = 0) {
  const L = Number(route.lapDistance) || 0;
  return route.points
    .map((p, idx) => {
      let off = L > 0 ? (((p.dist - startPos) % L) + L) % L : p.dist - startPos;
      if (off < 1e-9) off = L;
      return { idx, point: p, off };
    })
    .sort((a, b) => a.off - b.off);
}

/**
 * Informação da n-ésima passagem (0-based) num percurso repetido em voltas,
 * a partir da posição 'startPos' (0 = origem da volta). dist = distância desde a partida.
 */
export function passInfo(route, n, startPos = 0) {
  const P = route.points.length;
  if (!P || n < 0) return { lap: 0, idx: -1, point: null, dist: 0 };
  const order = routeOrder(route, startPos);
  const lap = Math.floor(n / P);
  const o = order[n % P];
  return { lap: lap + 1, idx: o.idx, point: o.point, dist: lap * route.lapDistance + o.off };
}

/** Posição (m desde a origem da volta) de um ponto de partida; normaliza para [0, volta). */
export function pointPos(route, point) {
  const L = Number(route.lapDistance) || 0;
  return L > 0 ? ((point.dist % L) + L) % L : point.dist;
}

/**
 * Encontra o ponto de partida pelo nome (sem acentos/maiúsculas; aceita nome parcial
 * se for único). "Início", "origem" ou "0" = origem da volta. Devolve {pos, name, pointId} ou null.
 */
export function resolveStart(route, name) {
  if (!route || name == null) return null;
  const q = strip(String(name)).replace(/\s+/g, ' ').trim();
  if (!q) return null;
  if (/^(0|0 ?m|inicio|inicio da volta|origem|partida)$/.test(q)) return { pos: 0, name: 'Início da volta', pointId: '' };
  const pts = route.points || [];
  const norm = (p) => strip(p.name || '').replace(/\s+/g, ' ').trim();
  let hit = pts.filter((p) => norm(p) === q);
  if (hit.length !== 1) hit = pts.filter((p) => norm(p).includes(q) || q.includes(norm(p)));
  if (hit.length !== 1) {
    // código da marca: "M3", "marca 3", "m3 tras" → ponto cujo nome começa por M3
    const code = (s) => { const m = s.replace(/^marca\s*/, 'm').match(/^([a-z]{0,2}\d+)\b/); return m ? m[1] : null; };
    const c = code(q);
    if (c) hit = pts.filter((p) => code(norm(p)) === c);
  }
  if (hit.length !== 1) return null;
  return { pos: pointPos(route, hit[0]), name: hit[0].name, pointId: hit[0].id || '' };
}

/** Distância do segmento i -> i+1 (para mostrar no editor). */
export function routeSegments(route) {
  const out = [];
  let prev = 0;
  route.points.forEach((p, i) => {
    out.push({ from: i === 0 ? 'Partida' : route.points[i - 1].name, to: p.name, dist: p.dist - prev });
    prev = p.dist;
  });
  if (route.points.length && route.lapDistance > prev)
    out.push({ from: route.points.at(-1).name, to: `${route.points[0].name} (volta seguinte)`, dist: route.lapDistance - prev + route.points[0].dist, wrap: true });
  return out;
}

// ---------------------------------------------------------------- treinos
export const BLOCK_TYPES = {
  effort: { label: 'Esforço', color: '#ff4d4f' },
  recovery: { label: 'Recuperação', color: '#3aa0ff' },
  progressive: { label: 'Progressivo', color: '#ffb020' },
  continuous: { label: 'Contínuo', color: '#2bd9a0' },
  custom: { label: 'Personalizado', color: '#b26bff' },
};

export const blockColor = (b) =>
  (b && b.color) || (BLOCK_TYPES[b && b.type] || BLOCK_TYPES.custom).color;

export function newBlock(partial = {}) {
  return {
    id: uid(),
    name: 'Esforço',
    type: 'effort',
    duration: 60,
    reps: 1,
    rest: 0,
    restName: 'Recuperação',
    restAfterLast: true,
    color: '',
    start: '', // ponto de partida da série (nome); '' = continua onde estava
    ...partial,
  };
}

/** Expande os blocos num alinhamento linear de intervalos. dur em ms (0 = manual). */
export function expandPlan(plan) {
  const out = [];
  if (!plan || !plan.blocks) return out;
  plan.blocks.forEach((b, bi) => {
    const reps = Math.max(1, Math.floor(Number(b.reps) || 1));
    for (let r = 1; r <= reps; r++) {
      out.push({
        blockIdx: bi,
        rep: r,
        reps,
        name: b.name || BLOCK_TYPES[b.type]?.label || 'Bloco',
        type: b.type || 'custom',
        color: blockColor(b),
        dur: Math.max(0, Math.round((Number(b.duration) || 0) * 1000)),
        isRest: false,
        startName: (b.start || '').trim(),
      });
      const rest = Number(b.rest) || 0;
      if (rest > 0 && (r < reps || b.restAfterLast !== false)) {
        out.push({
          blockIdx: bi,
          rep: r,
          reps,
          name: b.restName || 'Recuperação',
          type: 'recovery',
          color: BLOCK_TYPES.recovery.color,
          dur: Math.round(rest * 1000),
          isRest: true,
        });
      }
    }
  });
  return out;
}

/** Separa "Nome @ Partida" (forma guardada por versões antigas) em nome + partida. */
function splitStart(name) {
  const m = String(name || '').match(/^(.*?)\s*@\s*(.+)$/);
  return m ? { name: m[1].trim(), start: m[2].trim() } : null;
}

/**
 * Corrige treinos importados numa versão antiga, em que a partida ("@ M3") ficou no nome
 * do bloco. Devolve true se alterou alguma coisa.
 */
export function migratePlan(plan) {
  let changed = false;
  for (const b of (plan && plan.blocks) || []) {
    if (b.start) continue;
    const sp = splitStart(b.name);
    if (sp) { b.name = sp.name || BLOCK_TYPES[b.type]?.label || 'Bloco'; b.start = sp.start; changed = true; }
    else if (b.start == null) { b.start = ''; }
  }
  return changed;
}

/** O mesmo para os intervalos de uma aula já preparada numa versão antiga. */
export function migrateIntervals(intervals, route) {
  let changed = false;
  for (const iv of intervals || []) {
    if (iv.isRest || iv.start || iv.startName) continue;
    const sp = splitStart(iv.name);
    if (!sp) continue;
    iv.name = sp.name || iv.name;
    iv.startName = sp.start;
    iv.start = resolveStart(route, sp.start);
    changed = true;
  }
  return changed;
}

/**
 * Associa a cada intervalo o ponto de partida definido no treino (iv.start = {pos, name, pointId}).
 * Devolve os nomes que não existem no percurso.
 */
export function applyStarts(intervals, route) {
  const missing = [];
  for (const iv of intervals) {
    if (!iv.startName) { iv.start = null; continue; }
    iv.start = resolveStart(route, iv.startName);
    if (!iv.start && !missing.includes(iv.startName)) missing.push(iv.startName);
  }
  return missing;
}

export function planTotalSec(plan) {
  return expandPlan(plan).reduce((a, iv) => a + iv.dur, 0) / 1000;
}
export function planHasManual(plan) {
  return expandPlan(plan).some((iv) => iv.dur === 0);
}

export function validatePlan(plan) {
  const errs = [];
  if (!plan.name || !plan.name.trim()) errs.push('Indique um nome para o treino.');
  if (!plan.blocks || !plan.blocks.length) errs.push('Adicione pelo menos um bloco.');
  (plan.blocks || []).forEach((b, i) => {
    if (!(Number(b.reps) >= 1)) errs.push(`Bloco ${i + 1}: repetições inválidas.`);
    if (!(Number(b.duration) >= 0)) errs.push(`Bloco ${i + 1}: duração inválida.`);
    if (!(Number(b.rest) >= 0)) errs.push(`Bloco ${i + 1}: descanso inválido.`);
  });
  return errs;
}

// ---------------------------------------------------------------- sessão / cronómetro
/**
 * Sessão:
 *  status: 'ready' | 'running' | 'paused' | 'finished'
 *  startWall: epoch ms do INICIAR
 *  pauses: [{from, to}] em epoch ms (to=null se pausa em curso)
 *  ivLog: [{i, at}] — índice do intervalo e tempo decorrido (ms) em que começou.
 *         i === intervals.length significa "treino concluído".
 */
export function elapsedAt(session, now) {
  if (!session || session.status === 'ready' || !session.startWall) return 0;
  if (session.status === 'finished') return session.endElapsed || 0;
  let paused = 0;
  for (const p of session.pauses || []) {
    if (p.from >= now) continue; // pausa posterior ao instante pedido
    const to = p.to == null ? now : Math.min(p.to, now);
    paused += Math.max(0, to - p.from);
  }
  return Math.max(0, now - session.startWall - paused);
}

/**
 * Avança o alinhamento de intervalos até ao tempo decorrido (recupera corretamente
 * após o ecrã bloquear). Devolve a lista de transições ocorridas.
 */
export function syncTimeline(session, elapsed) {
  const ivs = session.intervals || [];
  const changes = [];
  if (!ivs.length || !session.ivLog || !session.ivLog.length) return changes;
  let cur = session.ivLog[session.ivLog.length - 1];
  let guard = 0;
  while (cur.i < ivs.length && guard++ < 10000) {
    const iv = ivs[cur.i];
    if (iv.dur <= 0) break; // intervalo manual
    const end = cur.at + iv.dur;
    if (elapsed + 1e-6 < end) break;
    cur = { i: cur.i + 1, at: end };
    session.ivLog.push(cur);
    changes.push(cur);
  }
  return changes;
}

/** Saltar para o intervalo seguinte (ou concluir) no instante 'elapsed'. */
export function skipInterval(session, elapsed) {
  const ivs = session.intervals || [];
  const cur = session.ivLog.at(-1);
  if (!cur || cur.i >= ivs.length) return null;
  const next = { i: cur.i + 1, at: elapsed, skipped: true };
  session.ivLog.push(next);
  return next;
}

/** Estado atual do treino no instante 'elapsed' (após syncTimeline). */
export function timelineState(session, elapsed) {
  const ivs = session.intervals || [];
  if (!ivs.length) return { hasPlan: false };
  const cur = session.ivLog?.length ? session.ivLog.at(-1) : { i: 0, at: 0 };
  if (cur.i >= ivs.length) {
    return { hasPlan: true, done: true, index: ivs.length, total: ivs.length, sinceDone: elapsed - cur.at };
  }
  const iv = ivs[cur.i];
  const inIv = elapsed - cur.at;
  return {
    hasPlan: true,
    done: false,
    index: cur.i,
    total: ivs.length,
    iv,
    next: ivs[cur.i + 1] || null,
    startedAt: cur.at,
    inInterval: inIv,
    remaining: iv.dur > 0 ? iv.dur - inIv : null,
    progress: iv.dur > 0 ? Math.min(1, inIv / iv.dur) : null,
  };
}

/** Intervalos efetivamente realizados [{i, start, end, iv}] */
export function realizedIntervals(session, endElapsed) {
  const ivs = session.intervals || [];
  const log = session.ivLog || [];
  const out = [];
  for (let k = 0; k < log.length; k++) {
    const e = log[k];
    const nextAt = k + 1 < log.length ? log[k + 1].at : endElapsed;
    if (e.i >= ivs.length) {
      out.push({ i: e.i, start: e.at, end: nextAt, iv: { name: 'Após o treino', type: 'free', color: '#6b7280', dur: 0 }, after: true });
    } else {
      out.push({ i: e.i, start: e.at, end: nextAt, iv: ivs[e.i] });
    }
  }
  return out;
}

/** Índice (em realizedIntervals) do intervalo que contém o instante t. */
export function intervalIndexAt(realized, t) {
  let lo = 0, hi = realized.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (realized[mid].start <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

// ---------------------------------------------------------------- análise
/** Intervalo de transição (descanso, recuperação/trote ou bloco manual como um briefing). */
export const isTransition = (iv) => !!iv && (iv.isRest || iv.type === 'recovery' || iv.dur === 0);

/**
 * Partida "pendente": se o intervalo 'cur' é uma transição e, sem esforço pelo meio, o próximo
 * bloco tem partida definida, os atletas já estão a caminho desse ponto — devolve essa partida.
 */
export function pendingStart(intervals, cur) {
  if (!intervals || cur == null || cur < 0 || cur >= intervals.length) return null;
  if (intervals[cur].start || !isTransition(intervals[cur])) return null;
  for (let j = cur + 1; j < intervals.length; j++) {
    if (intervals[j].start) return intervals[j].start;
    if (!isTransition(intervals[j])) return null;
  }
  return null;
}

/**
 * Partidas de série já ocorridas: [{at, pos, name, ivIdx, pending}] por ordem de tempo.
 * pending = início da transição (briefing/trote) antes de uma série com partida: a posição
 * passa logo a ser a da partida, mas as passagens nessa transição não contam para ritmo/distância.
 */
export function seriesStarts(realized, intervals = null) {
  const out = [];
  (realized || []).forEach((r, k) => {
    if (r.after) return;
    const s = r.iv && r.iv.start;
    if (s) { out.push({ at: r.start, pos: s.pos, name: s.name, ivIdx: k, pending: false }); return; }
    const ps = pendingStart(intervals, r.i);
    if (!ps) return;
    const prev = out.at(-1);
    if (prev && prev.pending && prev.pos === ps.pos && prev.ivIdx === k - 1) return; // mesma transição em cadeia
    out.push({ at: r.start, pos: ps.pos, name: ps.name, ivIdx: k, pending: true });
  });
  return out;
}

/**
 * Estatísticas de um atleta.
 * passes: [{t}] ordenadas; startT: instante de partida do atleta (ms, normalmente 0).
 * realized: intervalos realizados. Quando um intervalo tem ponto de partida (iv.start),
 * a sequência de pontos recomeça nesse ponto no instante em que o intervalo começa;
 * o tempo e a distância entre a última passagem anterior e essa partida não contam
 * (deslocação/recuperação não medida). Distância, tempo e médias somam só segmentos medidos.
 * intervals: alinhamento completo (para saber a partida da série seguinte durante briefing/trote:
 * a posição assume logo essa partida, independentemente de onde o atleta ficou).
 */
export function athleteStats(route, passes, startT = 0, realized = null, intervals = null) {
  const starts = seriesStarts(realized, intervals);
  const segs = [];
  let run = { at: startT, pos: 0, name: '', k: -1, pending: false }; // troço atual (k = índice em starts)
  let runN = 0; // passagens no troço atual
  let runIdx = 0;
  let prevRunD = 0;
  let prevT = startT;
  let cumD = 0;
  let cumT = 0;
  let k = -1;
  const latestBefore = (t) => {
    while (k + 1 < starts.length && starts[k + 1].at < t) k++;
    return k;
  };
  passes.forEach((p, i) => {
    const kk = latestBefore(p.t);
    if (kk > run.k && kk >= 0) {
      const st = starts[kk];
      run = { at: Math.max(st.at, startT), pos: st.pos, name: st.name, k: kk, pending: st.pending };
      if (segs.length) runIdx++;
      runN = 0;
      prevRunD = 0;
      prevT = run.at;
    }
    const info = passInfo(route, runN, run.pos);
    const untimed = run.pending; // passagem durante briefing/trote antes da série: não conta
    const d = untimed ? 0 : info.dist - prevRunD;
    const dt = untimed ? 0 : p.t - prevT;
    cumD += d;
    cumT += Math.max(0, dt);
    const seg = {
      untimed,
      n: i,
      lap: info.lap,
      pointIdx: info.idx,
      pointName: info.point ? info.point.name : '?',
      dist: cumD, // distância medida acumulada na sessão
      runDist: info.dist, // distância desde a partida da série
      run: runIdx,
      runStart: runN === 0 ? (run.name || null) : null, // 1.ª passagem de uma série com partida definida
      t: p.t,
      t0: prevT,
      d,
      dt,
      pace: d > 0 && dt > 0 ? dt / d : null, // s/km (ms/m == s/km)
      speed: d > 0 && dt > 0 ? (d / dt) * 3600 : null, // km/h (m/ms*3600)
      cumPace: cumD > 0 && cumT > 0 ? cumT / cumD : null,
      cumSpeed: cumD > 0 && cumT > 0 ? (cumD / cumT) * 3600 : null,
      edited: !!p.edited,
      ivIdx: realized ? intervalIndexAt(realized, p.t) : -1,
    };
    segs.push(seg);
    runN++;
    prevRunD = info.dist;
    prevT = p.t;
  });
  const last = segs.at(-1) || null;
  const prev = segs.length > 1 ? segs.at(-2) : null;
  const speeds = segs.map((s) => s.speed).filter((v) => v);
  // próxima passagem: se começou uma série depois da última passagem, recomeça nesse ponto
  let next;
  const lastK = starts.length - 1;
  const lastStart = lastK >= 0 ? starts[lastK] : null;
  if (lastStart && lastK > run.k && (!last || lastStart.at >= last.t)) {
    const info = passInfo(route, 0, lastStart.pos);
    next = { ...info, dist: cumD + info.dist, from: lastStart.name, pending: lastStart.pending };
  } else {
    const info = passInfo(route, runN, run.pos);
    next = { ...info, dist: cumD + (run.pending ? 0 : info.dist - prevRunD), from: run.pending ? run.name : null, pending: run.pending };
  }
  // série = último troço com passagens medidas (desde a última partida definida)
  let sr = null;
  for (let i = segs.length - 1; i >= 0; i--) if (!segs[i].untimed) { sr = segs[i].run; break; }
  let seriesStats = null;
  if (sr != null) {
    const ss = segs.filter((s) => s.run === sr && !s.untimed);
    const sd = ss.reduce((a, s) => a + s.d, 0);
    const sdt = ss.reduce((a, s) => a + Math.max(0, s.dt), 0);
    seriesStats = {
      run: sr,
      passes: ss.length,
      d: sd,
      dt: sdt,
      pace: sd > 0 && sdt > 0 ? sdt / sd : null,
      speed: sd > 0 && sdt > 0 ? (sd / sdt) * 3600 : null,
      // false quando já começou (ou está para começar) outra série sem passagens
      current: sr === runIdx && !next.from && !run.pending,
    };
  }
  return {
    count: segs.length,
    segs,
    seriesStats,
    dist: cumD,
    lastT: last ? last.t : null,
    runTime: cumT,
    avgPace: last ? last.cumPace : null,
    avgSpeed: last ? last.cumSpeed : null,
    last,
    lastSpeed: last ? last.speed : null,
    prevSpeed: prev ? prev.speed : null,
    trend: last && prev && last.speed && prev.speed && last.run === prev.run ? last.speed - prev.speed : null,
    bestSpeed: speeds.length ? Math.max(...speeds) : null,
    worstSpeed: speeds.length ? Math.min(...speeds) : null,
    next,
    series: runIdx + (segs.length ? 1 : 0),
  };
}

/**
 * Ordena atletas do mais rápido para o mais lento: velocidade média da última série;
 * sem série, velocidade média total; sem dados, no fim (por nome). rows: [{id, name, stats}]
 */
export function rankBySpeed(rows) {
  const key = (r) => (r.stats.seriesStats && r.stats.seriesStats.speed) || r.stats.avgSpeed || 0;
  return [...rows]
    .sort((a, b) => key(b) - key(a) || String(a.name).localeCompare(String(b.name), 'pt'))
    .map((r) => r.id);
}

/**
 * Resumo por intervalo. A distância de cada segmento é repartida pelos intervalos
 * em proporção do tempo que o segmento passou em cada um (velocidade constante
 * dentro do segmento) — estimativa tanto melhor quanto mais próximos forem os pontos.
 */
export function intervalBreakdown(stats, realized) {
  const map = new Map();
  const get = (k) => map.get(k) || (map.set(k, { ivIdx: k, d: 0, dt: 0, passes: 0 }), map.get(k));
  for (const s of stats.segs) {
    if (s.ivIdx >= 0) get(s.ivIdx).passes++;
    if (!(s.dt > 0) || s.t0 == null) continue;
    for (let k = 0; k < realized.length; k++) {
      const r = realized[k];
      const ov = Math.min(r.end, s.t) - Math.max(r.start, s.t0);
      if (ov <= 0) continue;
      const e = get(k);
      e.d += (s.d * ov) / s.dt;
      e.dt += ov;
    }
  }
  return [...map.values()]
    .sort((a, b) => a.ivIdx - b.ivIdx)
    .map((r) => ({
      ...r,
      real: realized[r.ivIdx],
      pace: r.d > 0 ? r.dt / r.d : null,
      speed: r.d > 0 ? (r.d / r.dt) * 3600 : null,
    }));
}

/** Resumo de uma sessão inteira para todos os atletas. */
export function sessionSummary(session) {
  const route = session.route;
  const end = session.status === 'finished' ? session.endElapsed : null;
  const realized = realizedIntervals(session, end ?? Infinity);
  const rows = session.athletes.map((a) => {
    const st = athleteStats(route, session.passes[a.id] || [], a.startT || 0, realized, session.intervals);
    return { athlete: a, stats: st };
  });
  return { realized, rows };
}

// ---------------------------------------------------------------- correções
/** Verifica se o tempo t é válido para a passagem idx (entre a anterior e a seguinte). */
export function validatePassTime(passes, idx, t, startT = 0, maxT = Infinity) {
  if (t == null || !isFinite(t)) return 'Tempo inválido.';
  const lo = idx > 0 ? passes[idx - 1].t : startT;
  const hi = idx < passes.length - 1 ? passes[idx + 1].t : maxT;
  if (t <= lo) return `Tem de ser depois de ${fmtClock(lo)}.`;
  if (t >= hi && hi !== Infinity) return `Tem de ser antes de ${fmtClock(hi)}.`;
  return null;
}

// ---------------------------------------------------------------- importação por texto
const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Encontra uma duração dentro de um texto. Devolve {sec, rest} ou null. */
export function findDuration(text) {
  const patterns = [
    // 1:30:00 ou 1:30
    /(\d+):(\d{1,2})(?::(\d{1,2}))?/,
    // 1'30" / 1'30 / 1' / 30"
    /(\d+)\s*'\s*(\d{1,2})?\s*(?:"|'')?/,
    // 1min30s / 1 min 30 / 1 minuto e 30 segundos / 2 min
    /(\d+(?:[.,]\d+)?)\s*(?:h|hora|horas)\b(?:\s*e?\s*(\d+)\s*(?:min|m|minutos?)?)?/,
    /(\d+(?:[.,]\d+)?)\s*(?:min|mins|minuto|minutos|m)\b\.?(?:\s*e?\s*(\d+)\s*(?:s|seg|segs|segundos?|")?)?/,
    /(\d+(?:[.,]\d+)?)\s*(?:s|seg|segs|segundo|segundos|")(?![a-z])/,
  ];
  const low = text.toLowerCase();
  for (let k = 0; k < patterns.length; k++) {
    const m = low.match(patterns[k]);
    if (!m) continue;
    let sec;
    if (k === 0) sec = m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
    else if (k === 1) sec = +m[1] * 60 + (m[2] ? +m[2] : 0);
    else if (k === 2) sec = parseFloat(m[1].replace(',', '.')) * 3600 + (m[2] ? +m[2] * 60 : 0);
    else if (k === 3) sec = parseFloat(m[1].replace(',', '.')) * 60 + (m[2] ? +m[2] : 0);
    else sec = parseFloat(m[1].replace(',', '.'));
    const rest = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
    return { sec: Math.round(sec), rest };
  }
  return null;
}

export function inferType(name, fallback) {
  const s = strip(name || '');
  if (/\[(esforco|effort)\]/.test(s)) return 'effort';
  if (/\[(recuperacao|recovery|descanso)\]/.test(s)) return 'recovery';
  if (/\[(progressivo|progressiva|progressive)\]/.test(s)) return 'progressive';
  if (/\[(continuo|continua|continuous)\]/.test(s)) return 'continuous';
  if (/\[(personalizado|custom)\]/.test(s)) return 'custom';
  if (/progress/.test(s)) return 'progressive';
  if (/recup|lento|trote|descans|pausa|caminh|leve|rest|easy|suave/.test(s)) return 'recovery';
  if (/continu/.test(s)) return 'continuous';
  if (/esforc|rapid|forte|sprint|intens|fast|vivo|maxim|ritmo/.test(s)) return 'effort';
  return fallback;
}

const cleanName = (s) =>
  s.replace(/\[[^\]]*\]/g, '')
    .replace(/^[\s\-–—:·,.]+|[\s\-–—:·,]+$/g, '')
    .replace(/^(de|a|em)\s+/i, '')
    .replace(/\s+(de|a|em)$/i, '')
    .trim();

const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Converte texto livre num treino. Uma linha por bloco. Exemplos:
 *   Treino: Intervalado curto
 *   3:00 Progressivo
 *   4x 1:00 Esforço + 1:30 Recuperação
 *   8x 30s rápido + 30s lento
 *   Corrida contínua de 15 minutos
 *   Aquecimento livre [manual]
 */
export function parsePlanText(text) {
  const lines = String(text || '').split(/\r?\n/);
  const plan = { id: uid(), name: '', blocks: [] };
  const warnings = [];
  for (let raw of lines) {
    let line = raw.trim().replace(/^[-•*·]\s*/, '');
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const nm = line.match(/^(treino|nome|plano|titulo|título)\s*:\s*(.+)$/i);
    if (nm) { plan.name = nm[2].trim(); continue; }
    if (/^\d+\s*[.)]\s+/.test(line)) line = line.replace(/^\d+\s*[.)]\s+/, '');
    let reps = 1;
    const rm = line.match(/^(\d+)\s*[x×X]\s*\(?\s*/);
    if (rm) { reps = +rm[1]; line = line.slice(rm[0].length).replace(/\)\s*$/, ''); }
    const parts = line.split(/\s*\+\s*/).filter(Boolean);
    const parsed = parts.map((p0, k) => {
      // ponto de partida da série: "@ Nome" no fim ou "(partida: Nome)"
      let p = p0;
      let start = '';
      const sm = p.match(/@\s*([^@]+)$/) || p.match(/\(?\s*partida\s*:\s*([^)]+)\)?/i);
      if (sm) { start = sm[1].trim(); p = (p.slice(0, sm.index) + ' ' + p.slice(sm.index + sm[0].length)).trim(); }
      const manual = /\[manual\]|\blivre\b/i.test(p) && !findDuration(p);
      const d = findDuration(p);
      let name = cleanName(d ? d.rest : p);
      const fallback = k > 0 ? 'recovery' : parts.length > 1 ? 'effort' : 'custom';
      const type = inferType(p, fallback);
      if (!name) name = BLOCK_TYPES[type].label;
      return { name: capital(name), type, sec: d ? d.sec : manual ? 0 : null, start };
    });
    if (parsed.some((p) => p.sec == null)) {
      warnings.push(`Linha ignorada (sem duração): "${raw.trim()}"`);
      continue;
    }
    if (parsed.length <= 2) {
      const w = parsed[0];
      const r = parsed[1];
      plan.blocks.push(newBlock({
        name: w.name, type: w.type, duration: w.sec, reps,
        rest: r ? r.sec : 0, restName: r ? r.name : 'Recuperação', start: w.start,
      }));
    } else {
      // grupo com 3+ partes: expande em blocos individuais repetidos
      for (let r = 0; r < reps; r++)
        parsed.forEach((p) => plan.blocks.push(newBlock({ name: p.name, type: p.type, duration: p.sec, reps: 1, rest: 0, start: p.start })));
      warnings.push(`"${raw.trim()}" tem ${parsed.length} partes: foi expandido em blocos individuais.`);
    }
  }
  if (!plan.name) plan.name = 'Treino importado';
  return { plan, warnings };
}

/** Converte um treino em texto (formato aceite por parsePlanText). */
export function planToText(plan) {
  const lines = [`Treino: ${plan.name}`];
  for (const b of plan.blocks) {
    const tag = `[${BLOCK_TYPES[b.type]?.label.toLowerCase() || 'personalizado'}]`;
    const dur = b.duration > 0 ? fmtDur(b.duration) : '[manual]';
    let l = `${b.reps > 1 ? b.reps + 'x ' : ''}${dur} ${b.name} ${b.duration > 0 ? tag : ''}`.trim();
    if (b.start) l += ` @ ${b.start}`;
    if (b.rest > 0) l += ` + ${fmtDur(b.rest)} ${b.restName || 'Recuperação'}`;
    lines.push(l);
  }
  return lines.join('\n');
}

/**
 * Converte texto num percurso. Exemplo:
 *   Percurso: Pista do parque
 *   Volta: 400 m
 *   Ponto 1: 100
 *   Ponto 2: 250 m
 *   Meta: 400
 *   Distâncias: estimadas   (ou "medidas")
 */
export function parseRouteText(text) {
  const route = { id: uid(), name: '', lapDistance: 0, precise: false, points: [] };
  const warnings = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim().replace(/^[-•*·]\s*/, '');
    if (!line || line.startsWith('#')) continue;
    const low = strip(line);
    let m;
    if ((m = line.match(/^(percurso|nome|circuito)\s*:\s*(.+)$/i))) { route.name = m[2].trim(); continue; }
    if (/^(distancias|precisao|medicao)\s*:/.test(low)) { route.precise = /medid|precis|exat/.test(low.split(':')[1]); continue; }
    if ((m = low.match(/^(volta|distancia da volta|distancia total|total)\s*:?\s*(\d+(?:[.,]\d+)?)\s*(km|m)?/))) {
      let v = parseFloat(m[2].replace(',', '.'));
      if (m[3] === 'km') v *= 1000;
      route.lapDistance = v;
      continue;
    }
    m = line.match(/^(.*?)[\s:=\-–]*(\d+(?:[.,]\d+)?)\s*(km|m|metros)?\s*$/i);
    if (m && m[1].trim()) {
      let v = parseFloat(m[2].replace(',', '.'));
      if (m[3] && m[3].toLowerCase() === 'km') v *= 1000;
      route.points.push({ id: uid(), name: m[1].replace(/[\s:=\-–]+$/, '').trim(), dist: v });
    } else warnings.push(`Linha ignorada: "${raw.trim()}"`);
  }
  route.points.sort((a, b) => a.dist - b.dist);
  if (!route.lapDistance && route.points.length) {
    route.lapDistance = route.points.at(-1).dist;
    warnings.push(`Distância da volta não indicada: assumida ${route.lapDistance} m (último ponto).`);
  }
  if (!route.name) route.name = 'Percurso importado';
  return { route, warnings };
}

// ---------------------------------------------------------------- exportação
export function csvFrom(rows, sep = ';') {
  const esc = (v) => {
    if (v == null) return '';
    const s = String(v);
    return s.includes(sep) || s.includes('"') || /[\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(esc).join(sep)).join('\r\n');
}

// --- XLSX mínimo (zip sem compressão) ---
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipStore(files /* [{name, data:string|Uint8Array}] */) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true);
    lh.setUint16(12, dosDate, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true);
    ch.setUint16(14, dosDate, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint16(30, 0, true);
    ch.setUint16(32, 0, true);
    ch.setUint16(34, 0, true);
    ch.setUint16(36, 0, true);
    ch.setUint32(38, 0, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const total = all.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}

const xmlEsc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

const colName = (i) => {
  let s = '';
  i++;
  while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
  return s;
};

/** sheets: [{name, rows:[[...]]}] — números ficam como números. */
export function buildXlsx(sheets) {
  const safe = sheets.map((s, i) => ({
    ...s,
    name: (String(s.name || `Folha${i + 1}`).replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31)) || `Folha${i + 1}`,
  }));
  const files = [];
  files.push({
    name: '[Content_Types].xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${safe.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
  });
  files.push({
    name: '_rels/.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  });
  files.push({
    name: 'xl/workbook.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${safe.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
  });
  files.push({
    name: 'xl/_rels/workbook.xml.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${safe.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${safe.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  });
  files.push({
    name: 'xl/styles.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  });
  safe.forEach((s, si) => {
    const rows = s.rows.map((row, ri) => {
      const cells = row.map((v, ci) => {
        const ref = colName(ci) + (ri + 1);
        const st = ri === 0 ? ' s="1"' : '';
        if (v == null || v === '') return '';
        if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
        return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
      }).join('');
      return `<row r="${ri + 1}">${cells}</row>`;
    }).join('');
    files.push({
      name: `xl/worksheets/sheet${si + 1}.xml`,
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${rows}</sheetData></worksheet>`,
    });
  });
  return zipStore(files);
}

/** Tabelas de exportação de uma sessão (usadas em CSV e Excel). */
export function sessionTables(session) {
  const { realized, rows } = sessionSummary(session);
  const est = session.route.precise ? '' : ' (estimativa)';
  const r1 = (v) => (v == null ? '' : Math.round(v * 10) / 10);
  const r2 = (v) => (v == null ? '' : Math.round(v * 100) / 100);
  const secs = (ms) => (ms == null ? '' : Math.floor(ms / 100 + 1e-9) / 10); // igual ao cronómetro (trunca às décimas)
  const summary = [[
    'Atleta', 'Passagens', 'Distância (m)', 'Tempo (s)', 'Tempo', `Ritmo médio (min/km)${est}`,
    `Velocidade média (km/h)${est}`, 'Melhor segmento (km/h)', 'Pior segmento (km/h)', 'Último ponto', 'Volta',
  ]];
  const passes = [[
    'Atleta', 'Nº', 'Volta', 'Ponto', 'Distância acumulada (m)', 'Tempo (s)', 'Tempo',
    'Segmento (m)', 'Tempo segmento (s)', 'Ritmo segmento (min/km)', 'Velocidade segmento (km/h)',
    'Ritmo médio acumulado (min/km)', 'Velocidade média acumulada (km/h)', 'Intervalo', 'Editada',
  ]];
  const intervals = [['Atleta', 'Intervalo', 'Tipo', 'Início', 'Distância (m)', 'Tempo (s)', 'Ritmo (min/km)', 'Velocidade (km/h)', 'Passagens']];
  for (const { athlete, stats } of rows) {
    summary.push([
      athlete.name, stats.count, r1(stats.dist), secs(stats.runTime), fmtClock(stats.runTime),
      fmtPace(stats.avgPace), r2(stats.avgSpeed), r2(stats.bestSpeed), r2(stats.worstSpeed),
      stats.last ? stats.last.pointName : '', stats.last ? stats.last.lap : '',
    ]);
    for (const s of stats.segs) {
      const iv = s.ivIdx >= 0 ? realized[s.ivIdx] : null;
      passes.push([
        athlete.name, s.n + 1, s.lap, s.pointName, r1(s.dist), secs(s.t), fmtClock(s.t),
        r1(s.d), secs(s.dt), fmtPace(s.pace), r2(s.speed), fmtPace(s.cumPace), r2(s.cumSpeed),
        iv ? ivLabel(iv) : '', s.edited ? 'sim' : '',
      ]);
    }
    for (const b of intervalBreakdown(stats, realized)) {
      intervals.push([
        athlete.name, ivLabel(b.real), BLOCK_TYPES[b.real.iv.type]?.label || '', fmtClock(b.real.start),
        r1(b.d), secs(b.dt), fmtPace(b.pace), r2(b.speed), b.passes,
      ]);
    }
  }
  return { summary, passes, intervals };
}

export function ivLabel(real) {
  if (!real) return '';
  const iv = real.iv;
  if (real.after) return iv.name;
  return iv.reps > 1 ? `${iv.name} ${iv.rep}/${iv.reps}` : iv.name;
}

/** Converte valores numéricos para formato PT (vírgula decimal) para CSV. */
export function rowsToPT(rows) {
  return rows.map((r) => r.map((v) => (typeof v === 'number' ? String(v).replace('.', ',') : v)));
}
