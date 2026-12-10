import * as C from '../js/core.js';

const results = [];
function t(name, fn) {
  try { fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, err: e.message }); }
}
function eq(a, b, msg = '') {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error(`${msg} esperado ${B}, obtido ${A}`);
}
function near(a, b, tol = 1e-6, msg = '') {
  if (Math.abs(a - b) > tol) throw new Error(`${msg} esperado ≈${b}, obtido ${a}`);
}
function ok(v, msg = 'falhou') { if (!v) throw new Error(msg); }

// ---------------------------------------------------------- formatos
t('fmtClock', () => {
  eq(C.fmtClock(0), '0:00.0');
  eq(C.fmtClock(83456), '1:23.4');
  eq(C.fmtClock(3600000 + 61000 + 900), '1:01:01.9');
  eq(C.fmtClock(59999), '0:59.9');
  eq(C.fmtClock(100), '0:00.1');
});
t('fmtCountdown arredonda para cima', () => {
  eq(C.fmtCountdown(59901), '1:00.0');
  eq(C.fmtCountdown(50), '0:00.1');
  eq(C.fmtCountdown(0), '0:00.0');
});
t('fmtPace / fmtSpeed / fmtDist', () => {
  eq(C.fmtPace(258), '4:18');
  eq(C.fmtSpeed(13.96), '14,0');
  eq(C.fmtDist(850), '850 m');
  eq(C.fmtDist(1250), '1,25 km');
});
t('parseClock', () => {
  eq(C.parseClock('1:23.4'), 83400);
  eq(C.parseClock('83,4'), 83400);
  eq(C.parseClock('1:02:03.5'), 3723500);
  eq(C.parseClock('1:75'), null);
  eq(C.parseClock('abc'), null);
});
t('parseDurText', () => {
  eq(C.parseDurText('1:30'), 90);
  eq(C.parseDurText('90'), 90);
  eq(C.parseDurText('2 min'), 120);
  eq(C.parseDurText("1'30\""), 90);
  eq(C.parseDurText('30s'), 30);
});

// ---------------------------------------------------------- percursos
const R1 = C.normalizeRoute({ name: 'Exemplo', lapDistance: 400, points: [
  { name: 'Ponto 2', dist: 250 }, { name: 'Ponto 1', dist: 100 }, { name: 'Ponto 3', dist: 330 }] });
const R2 = C.normalizeRoute({ name: 'Rua', lapDistance: 1200, points: [
  { name: 'A', dist: 300 }, { name: 'B', dist: 700 }, { name: 'Meta', dist: 1200 }] });

t('normalizeRoute ordena pontos', () => eq(R1.points.map((p) => p.dist), [100, 250, 330]));
t('passInfo repete voltas', () => {
  eq([0, 1, 2, 3, 4, 5, 6].map((n) => C.passInfo(R1, n).dist), [100, 250, 330, 500, 650, 730, 900]);
  eq(C.passInfo(R1, 4).lap, 2);
  eq(C.passInfo(R1, 4).point.name, 'Ponto 2');
  eq([0, 1, 2, 3].map((n) => C.passInfo(R2, n).dist), [300, 700, 1200, 1500]);
});
t('validateRoute', () => {
  eq(C.validateRoute(R1), []);
  ok(C.validateRoute({ name: 'x', lapDistance: 400, points: [{ name: 'a', dist: 500 }] }).length === 1, 'ponto > volta');
  ok(C.validateRoute({ name: 'x', lapDistance: 400, points: [] }).length === 1, 'sem pontos');
  ok(C.validateRoute({ name: '', lapDistance: 0, points: [{ name: 'a', dist: 0 }] }).length >= 3, 'vários erros');
  ok(C.validateRoute({ name: 'x', lapDistance: 400, points: [{ name: 'a', dist: 100 }, { name: 'b', dist: 100 }] }).length === 1, 'duplicado');
});
t('routeSegments inclui ligação para a volta seguinte', () => {
  const s = C.routeSegments(R1);
  eq(s.map((x) => x.dist), [100, 150, 80, 170]);
  eq(C.routeSegments(R2).map((x) => x.dist), [300, 400, 500]);
});

// ---------------------------------------------------------- treinos
const P1 = { name: 'Teste', blocks: [
  C.newBlock({ name: 'Progressivo', type: 'progressive', duration: 180 }),
  C.newBlock({ name: 'Esforço', type: 'effort', duration: 60, reps: 2, rest: 90 }),
  C.newBlock({ name: 'Rápido', type: 'effort', duration: 30, reps: 3, rest: 30, restName: 'Lento', restAfterLast: false }),
] };
t('expandPlan', () => {
  const ivs = C.expandPlan(P1);
  eq(ivs.map((i) => i.name), ['Progressivo', 'Esforço', 'Recuperação', 'Esforço', 'Recuperação', 'Rápido', 'Lento', 'Rápido', 'Lento', 'Rápido']);
  eq(ivs.map((i) => i.dur / 1000), [180, 60, 90, 60, 90, 30, 30, 30, 30, 30]);
  eq(C.planTotalSec(P1), 630);
  eq(ivs[3].rep, 2);
  eq(ivs[2].type, 'recovery');
});

// ---------------------------------------------------------- cronómetro
function mkSession(plan, route = R1, ids = ['a', 'b', 'c']) {
  return {
    route, plan, intervals: C.expandPlan(plan), status: 'running', startWall: 1_000_000, pauses: [],
    ivLog: plan ? [{ i: 0, at: 0 }] : [], athletes: ids.map((id) => ({ id, name: id.toUpperCase(), startT: 0 })),
    passes: Object.fromEntries(ids.map((id) => [id, []])),
  };
}
t('elapsedAt com pausas', () => {
  const s = mkSession(P1);
  eq(C.elapsedAt(s, 1_010_000), 10000);
  s.pauses.push({ from: 1_010_000, to: 1_015_000 });
  eq(C.elapsedAt(s, 1_020_000), 15000);
  s.pauses.push({ from: 1_030_000, to: null });
  eq(C.elapsedAt(s, 1_090_000), 25000, 'pausa em curso congela');
  eq(C.elapsedAt({ ...s, status: 'ready' }, 2_000_000), 0);
  // instantes antes/durante uma pausa não podem descontar a pausa inteira
  eq(C.elapsedAt(s, 1_005_000), 5000, 'antes da 1.ª pausa');
  eq(C.elapsedAt(s, 1_012_000), 10000, 'durante a 1.ª pausa');
  eq(C.elapsedAt(s, 1_016_000), 11000, 'depois da 1.ª pausa');
});
t('syncTimeline: transições exatas e recuperação após ecrã bloqueado', () => {
  const s = mkSession(P1);
  eq(C.syncTimeline(s, 179_900).length, 0);
  const ch = C.syncTimeline(s, 180_000);
  eq(ch, [{ i: 1, at: 180_000 }]);
  // "bloqueio" de 5 minutos: salta vários intervalos de uma vez, com tempos exatos
  const ch2 = C.syncTimeline(s, 480_000);
  eq(ch2.map((c) => c.i), [2, 3, 4, 5]);
  eq(ch2.map((c) => c.at), [240_000, 330_000, 390_000, 480_000]);
  const st = C.timelineState(s, 485_000);
  eq(st.iv.name, 'Rápido');
  eq(st.remaining, 25_000);
  C.syncTimeline(s, 10_000_000);
  ok(C.timelineState(s, 10_000_000).done, 'treino concluído');
  eq(s.ivLog.at(-1).at, 630_000, 'fim exato');
});
t('skipInterval e intervalo manual', () => {
  const plan = { name: 'm', blocks: [C.newBlock({ name: 'Aquecimento', type: 'custom', duration: 0 }), C.newBlock({ name: 'Forte', duration: 60 })] };
  const s = mkSession(plan);
  eq(C.syncTimeline(s, 999_999).length, 0, 'manual não avança sozinho');
  C.skipInterval(s, 300_000);
  eq(C.timelineState(s, 330_000).iv.name, 'Forte');
  eq(C.timelineState(s, 330_000).remaining, 30_000);
  C.syncTimeline(s, 360_000);
  ok(C.timelineState(s, 360_000).done);
});
t('intervalo de cada passagem', () => {
  const s = mkSession(P1);
  C.syncTimeline(s, 700_000);
  const real = C.realizedIntervals(s, 700_000);
  eq(real[C.intervalIndexAt(real, 100_000)].iv.name, 'Progressivo');
  eq(real[C.intervalIndexAt(real, 200_000)].iv.name, 'Esforço');
  eq(real[C.intervalIndexAt(real, 250_000)].iv.name, 'Recuperação');
  ok(real[C.intervalIndexAt(real, 650_000)].after, 'após o treino');
});

// ---------------------------------------------------------- análise
t('athleteStats: ritmo, velocidade e acumulados', () => {
  // 100 m em 20 s, 250 m aos 50 s, 330 m aos 66 s, 500 m aos 100 s
  const passes = [{ t: 20000 }, { t: 50000 }, { t: 66000 }, { t: 100000 }];
  const st = C.athleteStats(R1, passes);
  eq(st.dist, 500);
  eq(st.segs.map((s) => s.d), [100, 150, 80, 170]);
  near(st.segs[0].pace, 200); // 3:20/km
  near(st.segs[0].speed, 18);
  near(st.segs[1].speed, 18);
  near(st.segs[2].speed, 18);
  near(st.segs[3].speed, 18);
  near(st.avgPace, 200);
  near(st.avgSpeed, 18);
  eq(st.next.point.name, 'Ponto 2');
  eq(st.next.dist, 650);
  eq(st.next.lap, 2);
  eq(st.last.lap, 2);
});
t('athleteStats com partida tardia (startT)', () => {
  const st = C.athleteStats(R2, [{ t: 160000 }], 100000);
  near(st.segs[0].speed, 18); // 300 m em 60 s
  near(st.avgSpeed, 18);
  eq(st.runTime, 60000);
});
t('tendência de velocidade entre segmentos', () => {
  const st = C.athleteStats(R2, [{ t: 60000 }, { t: 140000 }, { t: 220000 }]);
  // 300/60 =18 km/h, 400/80 = 18, 500/80 = 22.5
  near(st.segs[2].speed, 22.5);
  near(st.trend, 4.5);
  near(st.bestSpeed, 22.5);
});
t('intervalBreakdown', () => {
  const s = mkSession(P1, R2);
  C.syncTimeline(s, 700_000);
  const real = C.realizedIntervals(s, 700_000);
  const st = C.athleteStats(R2, [{ t: 60000 }, { t: 140000 }, { t: 220000 }], 0, real);
  const br = C.intervalBreakdown(st, real);
  // seg 3 (140–220 s, 500 m) fica metade no Progressivo (até 180 s) e metade no Esforço
  eq(br.length, 2);
  near(br[0].d, 950); eq(br[0].dt, 180000);
  near(br[1].d, 250); eq(br[1].dt, 40000);
  near(br[1].speed, 22.5);
  eq(br[0].passes + br[1].passes, 3);
});
t('validatePassTime', () => {
  const p = [{ t: 10000 }, { t: 20000 }, { t: 30000 }];
  eq(C.validatePassTime(p, 1, 15000), null);
  ok(C.validatePassTime(p, 1, 9000), 'antes da anterior');
  ok(C.validatePassTime(p, 1, 30000), 'depois da seguinte');
  ok(C.validatePassTime(p, 2, 40000, 0, 35000), 'depois do fim');
  ok(C.validatePassTime(p, 0, 0), 'igual à partida');
});

// ---------------------------------------------------------- importação texto
t('parsePlanText: exemplos do treinador', () => {
  const { plan, warnings } = C.parsePlanText(`Treino: Aula de quinta
3 minutos progressivos
4x 1 minuto de esforço + 1:30 de recuperação
2x 2:00 esforço + 1:30 recuperação
8x 30s rápidos + 30s lentos
Corrida contínua de 15 minutos`);
  eq(warnings, []);
  eq(plan.name, 'Aula de quinta');
  eq(plan.blocks.map((b) => [b.type, b.duration, b.reps, b.rest]), [
    ['progressive', 180, 1, 0], ['effort', 60, 4, 90], ['effort', 120, 2, 90], ['effort', 30, 8, 30], ['continuous', 900, 1, 0]]);
  eq(plan.blocks[1].name, 'Esforço');
  eq(plan.blocks[1].restName, 'Recuperação');
  eq(plan.blocks[3].restName, 'Lentos');
  eq(plan.blocks[4].name, 'Corrida contínua');
});
t('parsePlanText: formatos alternativos', () => {
  const { plan, warnings } = C.parsePlanText(`- 1'30" ritmo forte
- 10 min trote [personalizado]
5x (45s sprint + 1' caminhada)
Aquecimento livre
3x 1:00 forte + 1:00 médio + 1:00 lento`);
  eq(plan.blocks[0].duration, 90); eq(plan.blocks[0].type, 'effort');
  eq(plan.blocks[1].duration, 600); eq(plan.blocks[1].type, 'custom');
  eq([plan.blocks[2].reps, plan.blocks[2].duration, plan.blocks[2].rest], [5, 45, 60]);
  eq(plan.blocks[3].duration, 0, 'livre = manual');
  eq(plan.blocks.length, 4 + 9, '3 partes x 3 reps expandidas');
  eq(warnings.length, 1);
});
t('planToText ↔ parsePlanText (ida e volta)', () => {
  const txt = C.planToText({ name: 'Teste', blocks: P1.blocks });
  const back = C.parsePlanText(txt).plan;
  eq(C.expandPlan(back).map((i) => [i.name, i.dur, i.type]), C.expandPlan({ blocks: P1.blocks.map((b) => ({ ...b, restAfterLast: true })) }).map((i) => [i.name, i.dur, i.type]));
});
t('parseRouteText', () => {
  const { route, warnings } = C.parseRouteText(`Percurso: Parque
Volta: 400 m
Ponto 1: 100
Ponto 2: 250 m
Ponto 3 - 330
Distâncias: medidas`);
  eq(warnings, []);
  eq(route.name, 'Parque');
  eq(route.lapDistance, 400);
  eq(route.precise, true);
  eq(route.points.map((p) => [p.name, p.dist]), [['Ponto 1', 100], ['Ponto 2', 250], ['Ponto 3', 330]]);
  const r2 = C.parseRouteText('Volta: 1,2 km\nA: 300\nMeta: 1.2 km').route;
  eq(r2.lapDistance, 1200);
  eq(r2.points.map((p) => p.dist), [300, 1200]);
});

// ---------------------------------------------------------- exportação
t('crc32', () => eq(C.crc32(new TextEncoder().encode('123456789')), 0xcbf43926));
t('buildXlsx gera zip válido', () => {
  const b = C.buildXlsx([{ name: 'A', rows: [['x', 'y'], [1, 'ação & <teste>']] }]);
  eq([b[0], b[1], b[2], b[3]], [0x50, 0x4b, 0x03, 0x04]);
  const end = b.length - 22;
  eq([b[end], b[end + 1], b[end + 2], b[end + 3]], [0x50, 0x4b, 0x05, 0x06]);
});
t('csvFrom com BOM e ;', () => {
  const s = C.csvFrom([['a', 'b;c'], [1, 'x"y']]);
  eq(s, '﻿a;"b;c"\r\n1;"x""y"');
});
t('sessionTables', () => {
  const s = mkSession(P1, R1, ['a', 'b']);
  s.status = 'finished'; s.endElapsed = 700000;
  s.passes.a = [{ t: 20000 }, { t: 50000 }];
  C.syncTimeline(s, 700000);
  const tb = C.sessionTables(s);
  eq(tb.summary.length, 3);
  eq(tb.passes.length, 3);
  eq(tb.passes[1][3], 'Ponto 1');
  eq(tb.summary[1][2], 250);
});

// ---------------------------------------------------------- partida por série
const RE = C.normalizeRoute({ name: 'Effect', lapDistance: 339, points: [
  { id: 'p3', name: 'M3 Porta Effect', dist: 339 }, { id: 'p1', name: 'M1 Estrada', dist: 117 }, { id: 'p2', name: 'M2 Trás Effect', dist: 268 },
] });
t('passInfo sem partida mantém a sequência normal', () => {
  eq(C.passInfo(RE, 0).point.name, 'M1 Estrada'); eq(C.passInfo(RE, 0).dist, 117);
  eq(C.passInfo(RE, 2).point.name, 'M3 Porta Effect'); eq(C.passInfo(RE, 2).dist, 339);
  eq(C.passInfo(RE, 3).dist, 456); eq(C.passInfo(RE, 3).lap, 2);
});
t('passInfo a partir de um ponto intermédio', () => {
  eq(C.routeOrder(RE, 117).map((o) => [o.point.name, o.off]), [['M2 Trás Effect', 151], ['M3 Porta Effect', 222], ['M1 Estrada', 339]]);
  const i = C.passInfo(RE, 3, 117);
  eq([i.point.name, i.dist, i.lap], ['M2 Trás Effect', 490, 2]);
  eq(C.passInfo(RE, 0, 268).point.name, 'M3 Porta Effect'); eq(C.passInfo(RE, 0, 268).dist, 71);
});
t('resolveStart por nome (acentos, parcial, início)', () => {
  eq(C.resolveStart(RE, 'm2 tras effect').pos, 268);
  eq(C.resolveStart(RE, 'Trás').name, 'M2 Trás Effect');
  eq(C.resolveStart(RE, 'Porta').pos, 0);
  eq(C.resolveStart(RE, 'início').pos, 0);
  eq(C.resolveStart(RE, 'Effect'), null, 'ambíguo');
  eq(C.resolveStart(RE, 'xyz'), null);
});
const REAL = [
  { i: 0, start: 0, end: 180000, iv: { name: 'Prog', start: null } },
  { i: 1, start: 180000, end: 240000, iv: { name: '1\'', start: { pos: 268, name: 'M2' } } },
  { i: 2, start: 240000, end: 330000, iv: { name: 'Trote', start: null } },
  { i: 3, start: 330000, end: 450000, iv: { name: '2\'', start: { pos: 117, name: 'M1' } } },
];
t('athleteStats: séries recomeçam no ponto de partida', () => {
  const ps = [30000, 70000, 195000, 220000, 260000, 360000].map((t) => ({ t }));
  const st = C.athleteStats(RE, ps, 0, REAL);
  eq(st.segs.map((s) => s.pointName), ['M1 Estrada', 'M2 Trás Effect', 'M3 Porta Effect', 'M1 Estrada', 'M2 Trás Effect', 'M2 Trás Effect']);
  eq(st.segs.map((s) => s.d), [117, 151, 71, 117, 151, 151]);
  eq(st.segs.map((s) => s.dt), [30000, 40000, 15000, 25000, 40000, 30000]);
  eq(st.segs[2].runStart, 'M2'); eq(st.segs[5].runStart, 'M1'); eq(st.segs[3].runStart, null);
  eq(st.dist, 758); eq(st.runTime, 180000);
  near(st.avgSpeed, (758 / 180000) * 3600);
  eq([st.next.point.name, st.next.dist, st.next.from], ['M3 Porta Effect', 829, null]);
  eq(st.series, 3);
});
t('athleteStats: próximo ponto muda quando a série começa', () => {
  const ps = [30000, 70000, 195000, 220000, 260000].map((t) => ({ t }));
  const st = C.athleteStats(RE, ps, 0, REAL);
  eq([st.next.point.name, st.next.from, st.next.dist], ['M2 Trás Effect', 'M1', 607 + 151]);
  const st0 = C.athleteStats(RE, [], 0, REAL);
  eq(st0.next.from, 'M1');
});
t('athleteStats: atleta que entra a meio de uma série', () => {
  const st = C.athleteStats(RE, [{ t: 230000 }], 200000, REAL);
  eq([st.segs[0].pointName, st.segs[0].d, st.segs[0].dt], ['M3 Porta Effect', 71, 30000]);
});
t('parsePlanText com partida (@ e "partida:")', () => {
  const { plan } = C.parsePlanText('1:00 Rápido @ M2 Trás Effect + 1:30 Trote\n2\' Rápido (partida: Estrada)\nBriefing [manual]');
  eq(plan.blocks.map((b) => [b.name, b.duration, b.rest, b.start]), [['Rápido', 60, 90, 'M2 Trás Effect'], ['Rápido', 120, 0, 'Estrada'], ['Briefing', 0, 0, '']]);
  const back = C.parsePlanText(C.planToText(plan)).plan;
  eq(back.blocks.map((b) => b.start), ['M2 Trás Effect', 'Estrada', '']);
  const ivs = C.expandPlan(plan);
  eq(C.applyStarts(ivs, RE), []);
  eq(ivs.map((iv) => iv.start ? iv.start.pos : null), [268, null, 117, null]);
  const ivs2 = C.expandPlan({ blocks: [C.newBlock({ start: 'Ponte' })] });
  eq(C.applyStarts(ivs2, RE), ['Ponte']);
});

const IVS = [
  { name: 'Prog', type: 'progressive', dur: 180000, start: { pos: 117, name: 'M1' } },
  { name: 'Briefing', type: 'custom', dur: 0, start: null },
  { name: '1\'', type: 'effort', dur: 60000, start: { pos: 268, name: 'M2' } },
  { name: 'Trote', type: 'recovery', dur: 90000, isRest: true, start: null },
  { name: '2\'', type: 'effort', dur: 120000, start: { pos: 117, name: 'M1' } },
];
const realUpTo = (n, ends) => IVS.slice(0, n).map((iv, i) => ({ i, start: ends[i], end: ends[i + 1] ?? Infinity, iv }));
const ENDS = [0, 180000, 300000, 360000, 450000];
t('pendingStart: briefing/trote antes de série com partida', () => {
  eq(C.pendingStart(IVS, 1).name, 'M2');
  eq(C.pendingStart(IVS, 3).name, 'M1');
  eq(C.pendingStart(IVS, 0), null, 'esforço');
  eq(C.pendingStart(IVS, 2), null, 'série com partida');
});
t('durante o briefing o próximo ponto já é o da partida seguinte', () => {
  const st = C.athleteStats(RE, [{ t: 40000 }, { t: 100000 }], 0, realUpTo(2, ENDS), IVS);
  eq(st.segs.map((s) => s.pointName), ['M2 Trás Effect', 'M3 Porta Effect']);
  eq([st.next.point.name, st.next.from, st.next.pending], ['M3 Porta Effect', 'M2', true]);
});
t('passagem no trote antes da série: ponto da partida seguinte, não conta', () => {
  const ps = [{ t: 330000 }, { t: 400000 }, { t: 480000 }];
  const st = C.athleteStats(RE, ps, 0, realUpTo(5, ENDS), IVS);
  eq(st.segs.map((s) => s.pointName), ['M3 Porta Effect', 'M2 Trás Effect', 'M2 Trás Effect']);
  eq(st.segs.map((s) => s.untimed), [false, true, false]);
  eq(st.segs.map((s) => s.d), [71, 0, 151]);
  eq(st.dist, 222); eq(st.runTime, 30000 + 30000);
  eq([st.next.point.name, st.next.pending], ['M3 Porta Effect', false]);
});
t('resolveStart pelo código da marca', () => {
  const R = C.normalizeRoute({ lapDistance: 335, points: [{ id: 'a', name: 'M2 estrada', dist: 115 }, { id: 'b', name: 'M3 parte de trás', dist: 265 }, { id: 'c', name: 'M1 porta do Effect', dist: 335 }] });
  eq(C.resolveStart(R, 'M3 Trás Effect').pointId, 'b');
  eq(C.resolveStart(R, 'marca 1').pointId, 'c');
  eq(C.resolveStart(R, 'M3').pos, 265);
});

t('migratePlan: partida que ficou no nome (versão antiga)', () => {
  const plan = { blocks: [{ name: 'Rápido @ M3 Trás Effect', type: 'effort', duration: 60, reps: 1, rest: 90, restName: 'Trote' }, { name: 'Briefing', type: 'custom', duration: 0, reps: 1, rest: 0 }] };
  eq(C.migratePlan(plan), true);
  eq(plan.blocks.map((b) => [b.name, b.start]), [['Rápido', 'M3 Trás Effect'], ['Briefing', '']]);
  eq(C.migratePlan(plan), false, '2.ª vez');
  const ivs = [{ name: 'Prog @ M1', type: 'progressive', dur: 1000 }, { name: 'Trote', type: 'recovery', dur: 1000, isRest: true }];
  eq(C.migrateIntervals(ivs, RE), true);
  eq([ivs[0].name, ivs[0].start.pos], ['Prog', 117]);
});

t('seriesStats: ritmo e velocidade só da série atual', () => {
  const ps = [30000, 70000, 195000, 220000, 260000, 360000, 400000].map((t) => ({ t }));
  const st = C.athleteStats(RE, ps, 0, REAL);
  const ss = st.seriesStats;
  eq([ss.passes, ss.d, ss.dt, ss.current], [2, 151 + 71, 30000 + 40000, true]);
  near(ss.speed, (222 / 70000) * 3600);
  const st2 = C.athleteStats(RE, ps.slice(0, 5), 0, REAL); // já começou a série M1 sem passagens
  eq([st2.seriesStats.d, st2.seriesStats.current], [71 + 117 + 151, false]);
});
t('rankBySpeed: série, depois total, depois sem dados', () => {
  const mk = (id, s, a) => ({ id, name: id, stats: { seriesStats: s == null ? null : { speed: s }, avgSpeed: a } });
  eq(C.rankBySpeed([mk('Angela', 11, 12), mk('Ines', 15, 13), mk('Zé', null, null), mk('Sandra', 12, 14), mk('Ana', null, 13)]), ['Ines', 'Ana', 'Sandra', 'Angela', 'Zé']);
});

// ---------------------------------------------------------- relatório
const box = document.getElementById('out');
const fails = results.filter((r) => !r.ok);
box.innerHTML = `<h2 style="color:${fails.length ? '#ff4d4f' : '#39ff14'}">${results.length - fails.length}/${results.length} testes OK</h2>` +
  results.map((r) => `<div style="color:${r.ok ? '#8d97a3' : '#ff8587'}">${r.ok ? '✔' : '✘'} ${r.name}${r.ok ? '' : ' — ' + r.err}</div>`).join('');
window.__testResults = { total: results.length, failed: fails };
