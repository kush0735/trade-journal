// Review tab: turns a period of trades into findings, behaviour patterns,
// feedback on your notes, what-if rules and a written review you can keep.
import { THEMES, analyse, noteModel, textOf } from './notes.js';

let X; // helpers handed in from app.js
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sum = (a, f) => a.reduce((s, t) => s + f(t), 0);
const vari = a => { const m = mean(a); return a.length > 1 ? a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) : 0; };
const ord = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

export const RVR = { week: 'This week', lweek: 'Last week', month: 'This month', lmonth: 'Last month', '30': 'Last 30 days', '90': 'Last 90 days', all: 'All time', custom: 'Custom range' };

function period(UI, T) {
  const { today, addD, dowOf } = X, t = today(), r = UI.rvRange;
  const mon = addD(t, -((dowOf(t) + 6) % 7));
  let a, b;
  if (r === 'week') [a, b] = [mon, t];
  else if (r === 'lweek') [a, b] = [addD(mon, -7), addD(mon, -1)];
  else if (r === 'month') [a, b] = [t.slice(0, 8) + '01', t];
  else if (r === 'lmonth') { const f = addD(t.slice(0, 8) + '01', -1); [a, b] = [f.slice(0, 8) + '01', f]; }
  else if (r === '30') [a, b] = [addD(t, -29), t];
  else if (r === '90') [a, b] = [addD(t, -89), t];
  else if (r === 'custom') [a, b] = [UI.rvFrom || T[0]?.date || t, UI.rvTo || t];
  else [a, b] = [T[0]?.date || t, t];
  const len = Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
  return { a, b, pa: addD(a, -len), pb: addD(a, -1) };
}

// Per-trade context: position in the day, time since the last trade, losses before it.
export function bind(ctx) { X = ctx; }
export function context(T) {
  const byDay = new Map();
  for (const t of T) (byDay.get(t.date) || byDay.set(t.date, []).get(t.date)).push(t);
  for (const arr of byDay.values()) {
    let losses = 0, streak = 0;
    arr.forEach((t, i) => {
      const p = arr[i - 1];
      t.cx = { k: i + 1, prev: p || null, gap: p ? (X.secOf(t.et) - X.secOf(p.xt)) / 60 : null, lossesToday: losses, streak, dayN: arr.length };
      if (t.net < 0) { losses++; streak++; } else if (t.net > 0) streak = 0;
    });
  }
}

/* ---------- dimensions and rules ---------- */
const HOLD = t => t.hold < 120 ? 'under 2 min' : t.hold < 600 ? '2 to 10 min' : t.hold < 1800 ? '10 to 30 min' : '30 min or more';
export function dims(A) {
  const th = t => [...(A.per.get(t.id)?.themes.values() || [])].filter(x => x.th.kind !== 'context').map(x => x.th.id);
  return [
    { id: 'sess', name: 'Session', f: t => t.sess, lab: v => v + ' session', rule: v => ({ key: 'sess', v, label: 'No trades in the ' + v + ' session' }) },
    { id: 'setup', name: 'Setup', f: t => t.rv.setup || 'No setup', lab: v => v === 'No setup' ? 'Trades with no setup tagged' : v + ' setup', rule: v => ({ key: 'setup', v, label: v === 'No setup' ? 'Only trade setups from your list' : 'Stop trading ' + v + ' until it is reworked' }) },
    { id: 'hour', name: 'Entry hour', f: t => t.et.slice(11, 13) + ':00', lab: v => 'Entries between ' + v + ' and ' + String(+v.slice(0, 2) + 1).padStart(2, '0') + ':00', rule: v => ({ key: 'hour', v, label: 'No entries between ' + v + ' and ' + String(+v.slice(0, 2) + 1).padStart(2, '0') + ':00' }) },
    { id: 'dow', name: 'Weekday', f: t => X.DOW[t.dow], lab: v => ({ Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' })[v] + ' trades', rule: v => ({ key: 'dow', v, label: 'Smaller size or no trading on ' + v }) },
    { id: 'root', name: 'Instrument', f: t => t.root, lab: v => v + ' trades', rule: v => ({ key: 'root', v, label: 'Pause trading ' + v }) },
    { id: 'dir', name: 'Direction', f: t => t.long ? 'Long' : 'Short', lab: v => v + ' trades', rule: v => ({ key: 'dir', v, label: 'Only take ' + (v === 'Long' ? 'short' : 'long') + ' trades for now' }) },
    { id: 'align', name: 'Bias', f: t => t.align || null, lab: v => 'Trades ' + v.toLowerCase(), rule: v => v === 'Against bias' ? ({ key: 'align', v, label: 'No trades against your daily bias' }) : null },
    { id: 'grade', name: 'Grade', f: t => t.rv.grade || null, lab: v => v + ' graded trades', rule: v => ({ key: 'grade', v, label: 'Skip setups you would grade ' + v }) },
    { id: 'emotion', name: 'Emotion', f: t => t.rv.emotion || null, lab: v => 'Trades taken feeling ' + v.toLowerCase(), rule: v => ({ key: 'emotion', v, label: 'Stop trading when you feel ' + v.toLowerCase() }) },
    { id: 'mistake', name: 'Mistake', f: t => t.rv.mistakes?.length ? t.rv.mistakes : null, lab: v => 'Trades tagged ' + v, rule: v => ({ key: 'mistake', v, label: 'Zero "' + v + '" trades' }) },
    { id: 'plan', name: 'Plan', f: t => t.rv.plan == null ? null : t.rv.plan ? 'Followed plan' : 'Broke plan', lab: v => v === 'Broke plan' ? 'Trades where you broke your plan' : 'Trades where you followed your plan', rule: v => v === 'Broke plan' ? ({ key: 'plan', v, label: 'Every trade must follow the plan' }) : null },
    { id: 'pre', name: 'Pre-trade plan', f: t => (t.rv.pre || '').trim() ? 'Written' : (t.done ? 'Not written' : null), lab: v => v === 'Written' ? 'Trades with a written pre-trade plan' : 'Trades with no pre-trade plan', rule: v => v === 'Not written' ? ({ key: 'pre', v, label: 'Write the plan before every entry' }) : null },
    { id: 'k', name: 'Trade of the day', f: t => t.cx.k >= 4 ? '4th or later' : ord(t.cx.k), lab: v => v + ' trade of the day', rule: v => { const n = v === '4th or later' ? 3 : parseInt(v) - 1; return n >= 1 ? { key: 'max', v: n, label: 'Maximum ' + plural(n, 'trade') + ' a day' } : null; } },
    { id: 'cool', name: 'After a loss', f: t => t.cx.prev && t.cx.prev.net < 0 && t.cx.gap != null && t.cx.gap < 30 ? 'Within 30 min of a loss' : null, lab: v => 'Entries within 30 min of a loss', rule: () => ({ key: 'cool', v: 30, label: '30-minute break after every loss' }) },
    { id: 'streak', name: 'Losing streak', f: t => t.cx.lossesToday >= 2 ? 'After 2+ losses today' : null, lab: () => 'Trades after 2 or more losses that day', rule: () => ({ key: 'stop', v: 2, label: 'Stop for the day after 2 losses' }) },
    { id: 'hold', name: 'Hold time', f: HOLD, lab: v => 'Trades held ' + v, rule: () => null },
    { id: 'theme', name: 'Notes', f: t => { const a = th(t); return a.length ? a : null; }, lab: v => 'Notes describing ' + THEMES.find(x => x.id === v).label.toLowerCase(), rule: v => THEMES.find(x => x.id === v).kind === 'risk' ? ({ key: 'theme', v, label: 'No trade you would describe as "' + THEMES.find(x => x.id === v).label.toLowerCase() + '"' }) : null },
  ];
}
export function skips(r, A) {
  const has = t => A.per.get(t.id)?.themes.has(r.v);
  return {
    sess: t => t.sess === r.v, setup: t => (t.rv.setup || 'No setup') === r.v, hour: t => t.et.slice(11, 13) + ':00' === r.v, dow: t => X.DOW[t.dow] === r.v,
    root: t => t.root === r.v, dir: t => (t.long ? 'Long' : 'Short') === r.v, align: t => t.align === r.v, grade: t => t.rv.grade === r.v, emotion: t => t.rv.emotion === r.v,
    mistake: t => (t.rv.mistakes || []).includes(r.v), plan: t => t.rv.plan === false, pre: t => t.done && !(t.rv.pre || '').trim(),
    max: t => t.cx.k > r.v, cool: t => t.cx.prev && t.cx.prev.net < 0 && t.cx.gap != null && t.cx.gap < r.v, stop: t => t.cx.lossesToday >= r.v,
    anymistake: t => (t.rv.mistakes || []).length > 0, onlyA: t => !!t.rv.grade && !/^A/.test(t.rv.grade), theme: has,
  }[r.key] || (() => false);
}
export const ruleId = r => r.key + ':' + r.v;

/* ---------- findings ---------- */
export function findings(P, H, D) {
  const out = [];
  for (const d of D) {
    const vals = new Map();
    for (const t of P) { const v = d.f(t); if (v == null) continue; for (const x of [].concat(v)) (vals.get(x) || vals.set(x, []).get(x)).push(t); }
    for (const [v, a] of vals) {
      const b = P.filter(t => !a.includes(t));
      if (a.length < 3 || b.length < 3) continue;
      const ar = a.map(t => t.r), br = b.map(t => t.r), diff = mean(ar) - mean(br);
      const tstat = diff / Math.sqrt(vari(ar) / a.length + vari(br) / b.length || 1e-9);
      const impact = sum(a, t => t.net) - a.length * mean(b.map(t => t.net));
      const conf = Math.abs(tstat) >= 2.5 && a.length >= 8 ? 'High' : Math.abs(tstat) >= 1.5 && a.length >= 5 ? 'Medium' : 'Low';
      // Same pattern in history before this period?
      const ha = H.filter(t => [].concat(d.f(t) ?? []).includes(v)), hb = H.filter(t => !ha.includes(t));
      const hist = ha.length >= 3 && hb.length >= 3 ? { n: ha.length, avg: mean(ha.map(t => t.r)), rest: mean(hb.map(t => t.r)) } : null;
      if (Math.abs(diff) < 0.25) continue;
      out.push({ d, v, a, n: a.length, avg: mean(ar), rest: mean(br), diff, impact, conf, hist, rule: d.rule(v) });
    }
  }
  const score = f => Math.abs(f.impact) * (f.conf === 'High' ? 1.4 : f.conf === 'Medium' ? 1.1 : 0.7) * (f.hist && Math.sign(f.hist.avg - f.hist.rest) === Math.sign(f.diff) ? 1.3 : 1);
  const pick = list => { const seen = new Set(), res = []; for (const f of list.sort((x, y) => score(y) - score(x))) { const key = f.a.map(t => t.id).sort().join(); if (seen.has(key)) continue; seen.add(key); res.push(f); } return res; };
  return { leaks: pick(out.filter(f => f.impact < 0 && f.avg < 0.1)).slice(0, 6), edges: pick(out.filter(f => f.impact > 0 && f.avg > 0)).slice(0, 4) };
}

/* ---------- behaviour patterns ---------- */
function behaviours(P, all, c) {
  const { fR, money, hold } = X, out = [];
  const card = (title, value, body, tone) => out.push({ title, value, body, tone });
  const cmp = (a, b) => ({ a: mean(a.map(t => t.r)), b: mean(b.map(t => t.r)), na: a.length, nb: b.length });

  const rev = P.filter(t => t.cx.prev && t.cx.prev.net < 0 && t.cx.gap != null && t.cx.gap < 15), other = P.filter(t => !rev.includes(t));
  if (rev.length) { const m = cmp(rev, other); card('Quick re-entries after a loss', plural(rev.length, 'trade'), `Entered within 15 minutes of a losing trade: ${fR(m.a)} average, against ${fR(m.b)} on your other trades. Net ${money(sum(rev, t => t.net))}.`, m.a < m.b - 0.2 ? 'bad' : m.a > m.b ? 'good' : ''); }
  else card('Quick re-entries after a loss', 'None', 'You never re-entered within 15 minutes of a loss this period.', 'good');

  const ks = [1, 2, 3, 4].map(k => P.filter(t => (k < 4 ? t.cx.k === k : t.cx.k >= 4))).map((a, i) => ({ k: i + 1, n: a.length, r: mean(a.map(t => t.r)), net: sum(a, t => t.net) })).filter(x => x.n);
  if (ks.length > 1) {
    const bad = ks.find((x, i) => i > 0 && x.r < 0 && x.n >= 2);
    card('Trade number in the day', ks.map(x => (x.k < 4 ? ord(x.k) : '4th+') + ' ' + fR(x.r)).join(' · '), bad ? `Your ${bad.k < 4 ? ord(bad.k) : '4th and later'} trades of the day lose money (${fR(bad.r)} over ${bad.n}). Your first trade averages ${fR(ks[0].r)}.` : 'Later trades in the day hold up as well as the first. No sign of overtrading.', bad ? 'bad' : 'good');
  }

  const W = P.filter(t => t.net > 0), L = P.filter(t => t.net < 0);
  if (W.length >= 2 && L.length >= 2) {
    const med = a => { const s = a.map(t => t.hold).sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const hw = med(W), hl = med(L), ratio = hl / Math.max(1, hw);
    card('Holding losers vs winners', 'Winners ' + hold(hw) + ' · losers ' + hold(hl), ratio > 1.3 ? `You hold losing trades ${ratio.toFixed(1)}× longer than winners. Losers should be cut at the stop, not given time.` : ratio < 0.7 ? 'You cut losers quickly and give winners room. Keep it.' : 'Winners and losers are held for similar times.', ratio > 1.3 ? 'bad' : ratio < 0.7 ? 'good' : '');
    const tgt = +c.targetR || 2, avgW = mean(W.map(t => t.r)), small = W.filter(t => t.r < tgt * 0.5);
    card('Size of your winners', fR(avgW) + ' average win', `Your target is ${tgt}R. ${plural(small.length, 'winner')} of ${W.length} closed below ${(tgt / 2).toFixed(1)}R. ${avgW < tgt * 0.7 ? 'Winners are being cut well short of target.' : 'Winners mostly reach the plan.'}`, avgW < tgt * 0.7 ? 'bad' : 'good');
    const big = L.filter(t => t.r < -1.15), extra = sum(big, t => t.net + t.risk);
    card('Losses bigger than 1R', big.length ? plural(big.length, 'trade') : 'None', big.length ? `These went past your planned risk and cost an extra ${money(-extra)} beyond 1R. Check for moved stops or slippage.` : 'Every loss stayed within your planned risk.', big.length ? 'bad' : 'good');
  }

  const after = P.filter(t => t.cx.prev && t.cx.prev.net < 0), base = P.filter(t => t.cx.prev && t.cx.prev.net >= 0);
  if (after.length >= 2) {
    const qa = mean(after.map(t => t.q)), qb = mean(P.filter(t => !after.includes(t)).map(t => t.q));
    if (qa > qb * 1.2) card('Size after a loss', qa.toFixed(1) + ' vs ' + qb.toFixed(1) + ' contracts', 'You size up on the trade after a loss. That is how one bad trade becomes a bad day.', 'bad');
    else if (base.length) { const m = cmp(after, base); card('Trade after a loss', fR(m.a), `The trade that follows a loss averages ${fR(m.a)}; after a win it averages ${fR(m.b)}.`, m.a < m.b - 0.3 ? 'bad' : ''); }
  }

  const days = {}; for (const t of P) (days[t.date] ??= []).push(t);
  const dn = Object.values(days).map(a => sum(a, t => t.net)), red = dn.filter(x => x < 0);
  if (dn.length >= 3) {
    const worst = Math.min(...dn), avgGreen = mean(dn.filter(x => x > 0));
    card('Red days', `${red.length} of ${dn.length} days`, red.length && worst < -2 * avgGreen ? `Your worst day (${money(worst)}) wiped out ${(Math.abs(worst) / avgGreen).toFixed(1)} average green days. A daily loss limit would cap this.` : 'No single day did outsized damage.', red.length && worst < -2 * avgGreen ? 'bad' : 'good');
  }
  return out;
}

/* ---------- note feedback for one trade ---------- */
function tradeFeedback(t, A, model, themeStats) {
  const p = A.per.get(t.id), out = [], { fR } = X;
  if (!p) return t.done ? [{ tone: 'bad', txt: 'No notes on this trade. Without notes, the review cannot tell you why it happened.' }] : [];
  const risky = [...p.themes.values()].filter(x => x.th.kind === 'risk'), good = [...p.themes.values()].filter(x => x.th.kind === 'good');
  for (const x of risky.slice(0, 2)) {
    const s = themeStats.get(x.th.id);
    out.push({ tone: 'bad', txt: `You wrote “${x.hit}”. ${s && s.n >= 3 ? `Across ${s.n} trades where your notes describe ${x.th.label.toLowerCase()}, you average ${fR(s.avgR)} against ${fR(s.restR)} on the rest.` : `That points to ${x.th.label.toLowerCase()}.`}` });
  }
  if (t.rv.plan === true && (t.rv.mistakes || []).length) out.push({ tone: 'bad', txt: `Marked “followed plan” but also tagged ${t.rv.mistakes.join(', ')}. Both cannot be true; be strict with the plan flag.` });
  else if (t.rv.plan === true && risky.length) out.push({ tone: 'bad', txt: `Marked “followed plan”, yet the note describes ${risky[0].th.label.toLowerCase()}.` });
  if (/^A/.test(t.rv.grade || '') && (risky.length || (t.rv.mistakes || []).length)) out.push({ tone: 'bad', txt: `Graded ${t.rv.grade} with ${risky.length ? risky[0].th.label.toLowerCase() : 'a tagged mistake'} in the trade. Grade the execution, not the result.` });
  if (/calm|confident/i.test(t.rv.emotion || '') && p.sent < -0.35) out.push({ tone: 'bad', txt: `Emotion is tagged ${t.rv.emotion}, but the note reads negative. Which one is honest?` });
  if (!(t.rv.pre || '').trim()) out.push({ tone: '', txt: 'No pre-trade plan written. Writing entry, stop and target before the click is the cheapest edge there is.' });
  if (t.net < 0 && !(t.rv.lesson || '').trim()) out.push({ tone: '', txt: 'Losing trade with no lesson written.' });
  if (p.words < 8) out.push({ tone: '', txt: `The note is ${plural(p.words, 'word')} long. A few more lines on why you entered would make this trade reviewable.` });
  const m = model?.ready && model.pred.find(o => o.t === t);
  if (m && m.p >= 0.6) out.push({ tone: 'bad', txt: `This note reads like your losing trades: the notes model put it at a ${Math.round(m.p * 100)}% chance of a loss.` });
  if (good.length && t.net > 0 && !risky.length) out.push({ tone: 'good', txt: `Repeat this: the note describes ${good.map(x => x.th.label.toLowerCase()).join(' and ')}.` });
  return out.slice(0, 4);
}

/* ---------- view ---------- */
export function vReview(ctx) {
  X = ctx;
  const { T, C, UI, S, esc, money, fR, pct, cls, nice, stats } = X, c = C();
  if (!T.length) return `<section class="band wrap"><h1>Review</h1><div class="empty">No trades yet. <a href="#import">Import a Tradovate CSV</a> to start.</div></section>`;
  context(T);
  const pr = period(UI, T), P = T.filter(t => t.date >= pr.a && t.date <= pr.b), PV = T.filter(t => t.date >= pr.pa && t.date <= pr.pb), H = T.filter(t => t.date < pr.a);
  const A = analyse(T), D = dims(A), s = stats(P), ps = stats(PV), hs = stats(H);
  const ctl = `<div class="ctl"><select data-ui="rvRange" aria-label="Review period">${Object.entries(RVR).map(([k, v]) => `<option value="${k}"${UI.rvRange === k ? ' selected' : ''}>${v}</option>`).join('')}</select>${UI.rvRange === 'custom' ? `<input type="date" data-ui="rvFrom" value="${esc(UI.rvFrom)}" aria-label="From"><input type="date" data-ui="rvTo" value="${esc(UI.rvTo)}" aria-label="To">` : ''}</div>`;
  const head = `<div class="thead"><div><h1>Review</h1><p class="muted" style="margin:6px 0 0">${esc(nice(pr.a))} to ${esc(nice(pr.b))} · ${plural(s.n, 'trade')} · compared with the ${UI.rvRange === 'all' ? 'whole journal' : 'period before'} and your history</p></div></div>${ctl}`;
  if (!P.length) return `<section class="band wrap stack-gap">${head}<div class="panel empty">No trades in this period. Pick another period above.</div></section>`;

  /* --- verdict --- */
  const reviewed = P.filter(t => t.rv.plan != null || (t.rv.mistakes || []).length || t.done);
  const good = t => t.rv.plan !== false && !(t.rv.mistakes || []).length && ![...(A.per.get(t.id)?.themes.values() || [])].some(x => x.th.kind === 'risk');
  const Q = { ew: [], lw: [], gl: [], dl: [] };
  for (const t of reviewed) (good(t) ? (t.net > 0 ? Q.ew : Q.gl) : (t.net > 0 ? Q.lw : Q.dl)).push(t);
  const planRate = P.filter(t => t.rv.plan != null).length ? P.filter(t => t.rv.plan === true).length / P.filter(t => t.rv.plan != null).length : null;
  const cleanRate = reviewed.length ? reviewed.filter(good).length / reviewed.length : null;
  const noteRate = P.filter(t => A.per.has(t.id)).length / P.length;
  const revRate = 1 - P.filter(t => t.cx.prev && t.cx.prev.net < 0 && t.cx.gap != null && t.cx.gap < 15).length / P.length;
  const parts = [[planRate, 35], [cleanRate, 35], [revRate, 15], [noteRate, 15]].filter(x => x[0] != null);
  const score = Math.round(100 * sum(parts, x => x[0] * x[1]) / sum(parts, x => x[1]));
  const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
  const delta = (v, p) => p == null || v == null ? '' : `<small class="${cls(v - p)}">${v - p >= 0 ? '▲' : '▼'} vs ${money(p)} before</small>`;
  const k = (l, v, sm, c2 = '') => `<div class="kpi"><span>${l}</span><b class="${c2}">${v}</b><small>${sm}</small></div>`;
  const q = (l, a, tip, tone) => `<div class="quad ${tone}"><span>${l}</span><b>${a.length}</b><small>${money(sum(a, t => t.net))}</small><p>${tip}</p></div>`;
  const histR = hs.n ? hs.avgR : null;
  const headline = s.net >= 0 ? (score >= 75 ? 'Green period and the process held up.' : 'Green period, but the process slipped. Some of these wins came from luck.') : (score >= 75 ? 'Red period with a sound process. Losses like these are the cost of the edge.' : 'Red period, and the losses came mostly from execution, not the market.');

  const verdict = `<div class="panel"><div class="vhead"><div class="gradebox g${grade}"><b>${grade}</b><span>Process ${score}/100</span></div><div><h2>${esc(headline)}</h2>
<p class="muted" style="margin:6px 0 0">${money(s.net, 1)} · ${fR(s.R)} over ${plural(s.n, 'trade')} · expectancy ${fR(s.avgR)} per trade${histR != null ? ` against ${fR(histR)} in your history` : ''}.</p></div></div>
<div class="kpis" style="margin-top:14px">${k('Net', money(s.net, 1), delta(s.net, PV.length ? ps.net : null) || plural(s.n, 'trade'), cls(s.net))}${k('Win rate', pct(s.wr), PV.length ? 'Before: ' + pct(ps.wr) : s.w + ' W / ' + s.l + ' L')}
${k('Expectancy', fR(s.avgR), PV.length ? 'Before: ' + fR(ps.avgR) : 'Per trade', cls(s.avgR))}${k('Profit factor', s.pf == null ? '–' : s.pf.toFixed(2), PV.length && ps.pf != null ? 'Before: ' + ps.pf.toFixed(2) : '')}
${k('Followed plan', pct(planRate), planRate == null ? 'Not tagged yet' : 'Of trades with the flag set')}${k('Clean trades', pct(cleanRate), 'No mistake tags or risky notes')}${k('Notes written', pct(noteRate), plural(P.filter(t => A.per.has(t.id)).length, 'trade') + ' with notes')}${k('Max drawdown', money(s.dd), 'Inside the period', s.dd < 0 ? 'dn' : '')}</div>
<h3 style="margin:18px 0 8px">Process vs outcome</h3><p class="muted" style="margin:0 0 10px;font-size:14px">A “clean” trade followed the plan, has no mistake tags and no risky language in its notes. Lucky wins are the dangerous box: they pay you for habits that cost money later.</p>
<div class="quads">${q('Earned wins', Q.ew, 'Clean process, paid off. Repeat these.', 'g')}${q('Lucky wins', Q.lw, 'Broke process, still won. Treat as mistakes.', 'w')}${q('Good losses', Q.gl, 'Clean process, market said no. Accept them.', 'n')}${q('Deserved losses', Q.dl, 'Broke process and lost. This is the money to save.', 'b')}</div>
${reviewed.length < P.length ? `<p class="muted" style="font-size:13px;margin:10px 0 0">${plural(P.length - reviewed.length, 'trade')} not reviewed yet and left out of the boxes. <a href="#trades" data-act="needrev">Review them</a>.</p>` : ''}</div>`;

  /* --- findings --- */
  const F = findings(P, H, D);
  const fcard = (f, tone) => `<div class="find ${tone}"><div class="fh"><b>${esc(f.d.lab(f.v))}</b><span class="conf c${f.conf}">${f.conf} confidence</span></div>
<p>${plural(f.n, 'trade')}, ${fR(f.avg)} average against ${fR(f.rest)} on your other trades. ${f.impact < 0 ? 'Cost' : 'Added'} <b class="${cls(f.impact)}">${money(Math.abs(f.impact))}</b> compared with trading at your normal rate.</p>
${f.hist ? `<p class="muted">Before this period: ${fR(f.hist.avg)} over ${plural(f.hist.n, 'trade')} (rest ${fR(f.hist.rest)}). ${Math.sign(f.hist.avg - f.hist.rest) === Math.sign(f.diff) ? 'The pattern is long-running.' : 'This is new; it went the other way before.'}</p>` : `<p class="muted">Not enough history to check whether this is a long-running pattern.</p>`}
<p class="tr">${f.a.slice(-6).map(t => `<a href="#trade-${esc(t.id)}" class="${cls(t.net)}">#${t.n}</a>`).join(' ')}${f.a.length > 6 ? ' …' : ''}</p></div>`;
  const findHtml = `<div class="two"><div class="panel"><h2>Leaks</h2><p class="muted" style="margin:-4px 0 10px;font-size:14px">Where money went, ranked by cost. Each one is compared with your other trades in the period.</p>${F.leaks.length ? F.leaks.map(f => fcard(f, 'b')).join('') : '<p class="muted">No clear leaks in this period.</p>'}</div>
<div class="panel"><h2>Edges</h2><p class="muted" style="margin:-4px 0 10px;font-size:14px">What worked better than your average. Do more of these.</p>${F.edges.length ? F.edges.map(f => fcard(f, 'g')).join('') : '<p class="muted">No standout edges in this period.</p>'}</div></div>`;

  /* --- behaviour --- */
  const B = behaviours(P, T, c);
  const behHtml = `<div class="panel"><h2>Behaviour patterns</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Read from the timing and sequence of your trades, not from what you tagged.</p><div class="behs">${B.map(b => `<div class="beh ${b.tone}"><span>${esc(b.title)}</span><b>${esc(b.value)}</b><p>${esc(b.body)}</p></div>`).join('')}</div></div>`;

  /* --- notes coach --- */
  const themeStats = new Map(A.themeRows.map(r => [r.th.id, r]));
  const model = noteModel(H, P, A);
  const pNoted = P.filter(t => A.per.has(t.id));
  const trow = r => { const inP = r.trades.filter(t => P.includes(t)).length; return `<tr><td><b>${esc(r.th.label)}</b>${r.th.kind === 'risk' ? '' : r.th.kind === 'good' ? ' <span class="tag g">helps</span>' : ' <span class="tag">context</span>'}</td><td>${inP || '–'}</td><td>${r.n}</td><td class="${cls(r.avgR)}">${fR(r.avgR)}</td><td class="${cls(r.avgR - r.restR)}">${(r.avgR - r.restR >= 0 ? '+' : '') + (r.avgR - r.restR).toFixed(2)}R</td><td>${pct(r.wr)}</td></tr>`; };
  const rows = [...A.themeRows].sort((a, b) => (a.avgR - a.restR) * Math.sqrt(a.n) - (b.avgR - b.restR) * Math.sqrt(b.n));
  const worst = rows.filter(r => r.th.kind === 'risk' && r.n >= 3 && r.avgR < r.restR).slice(0, 3);
  const lessons = lessonLoops(T, A);
  const words = (list, tone) => list.length ? `<div class="chips">${list.map(w => `<span class="wchip ${tone}" title="${w.n} trades, ${pct(w.wr)} win rate">${esc(w.word)} <small>${fR(w.avgR)} · ${w.n}</small></span>`).join('')}</div>` : '<p class="muted">Not enough repeated wording yet.</p>';
  const notesHtml = !A.noted.length ? `<div class="panel"><h2>Notes coach</h2><div class="empty">None of your trades have notes yet. Write a pre-trade plan, post-trade notes or a lesson on each trade and this section starts reading them: the themes you write about, which words come before your losses, and feedback on each trade.</div></div>` :
    `<div class="panel stack-gap"><div><h2>Notes coach</h2><p class="muted" style="margin:4px 0 0;font-size:14px">Reads the pre-trade plan and notes on ${plural(A.noted.length, 'trade')} and links what you wrote to how the trades turned out. ${pNoted.length} of the ${P.length} trades in this period have notes.</p></div>
${worst.length ? `<div class="callout"><b>What your notes keep telling you</b>${worst.map(r => `<p><b>${esc(r.th.label)}</b> shows up in ${plural(r.n, 'note')}, and those trades average ${fR(r.avgR)} against ${fR(r.restR)}. ${esc(r.th.tip)}</p>`).join('')}</div>` : ''}
<div class="scroll"><table class="bk"><thead><tr><th>Theme in your notes</th><th>This period</th><th>All trades</th><th>Avg R</th><th>vs others</th><th>Win</th></tr></thead><tbody>${rows.map(trow).join('')}</tbody></table></div>
<div class="two"><div><h3>Words before losses</h3><p class="muted" style="font-size:13px;margin:4px 0 8px">Learned from your own notes: words and phrases that show up on trades that lose more than your average.</p>${words(A.lossWords, 'b')}</div>
<div><h3>Words before wins</h3><p class="muted" style="font-size:13px;margin:4px 0 8px">Wording that shows up on your better trades.</p>${words(A.winWords, 'g')}</div></div>
<div class="modelbox"><h3>Notes model</h3>${model.ready ? `<p>${model.cv ? `A model trained on the notes of your other trades (${model.n} with notes, each trade scored by a model that never saw it)` : `A model trained on the notes of your ${model.n} trades before this period`} predicted which trades here would lose. It called <b>${pct(model.acc)}</b> of them correctly, against ${pct(model.baseAcc)} for always guessing the most common result.${model.acc > model.baseAcc + 0.05 ? ' Your notes carry real signal about your outcomes.' : ' So far your notes do not predict outcomes much better than chance; more detail in the notes will help.'}</p>
${model.risky.length ? `<p class="muted">Strongest warning signs: ${esc(model.risky.join(', '))}.${model.safe.length ? ' Strongest good signs: ' + esc(model.safe.join(', ')) + '.' : ''}</p>` : ''}` : `<p class="muted">Needs at least 30 trades with notes before this period to train. ${model.need > 0 ? model.need + ' more to go.' : 'Pick a later period.'}</p>`}</div>
${lessons.length ? `<div><h3>Lessons you keep relearning</h3><p class="muted" style="font-size:13px;margin:4px 0 8px">The same lesson written again and again means it is not sticking yet.</p>${lessons.map(l => `<div class="loop"><b>${esc(l.th.label)}</b> written as a lesson ${l.n} times, first on ${esc(nice(l.first))}. Since then, ${l.th.kind === 'risk' ? 'the same problem' : 'the problem it is meant to fix'} showed up in your notes on ${plural(l.after, 'trade')}${l.after ? ` (${fR(l.afterR)} average)` : ''}.<p class="muted">Latest: “${esc(l.latest)}”</p></div>`).join('')}</div>` : ''}</div>`;

  /* --- per trade feedback --- */
  const fbList = P.map(t => ({ t, fb: tradeFeedback(t, A, model, themeStats) })).filter(x => x.fb.length);
  const fbHtml = `<div class="panel"><h2>Feedback on each trade</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">What stands out in the notes, tags and grade of every trade in the period.</p>${fbList.length ? fbList.map(({ t, fb }) => {
    const p = A.per.get(t.id), th = p ? [...p.themes.values()] : [];
    return `<div class="fb"><div class="fbh"><a href="#trade-${esc(t.id)}"><b>#${t.n}</b> ${esc(X.DOW[t.dow])} ${esc(t.date.slice(5).replace('-', '/'))} ${esc(X.tm(t.et))} · ${esc(t.root)} ${t.long ? 'Long' : 'Short'}${t.rv.setup ? ' · ' + esc(t.rv.setup) : ''}</a><b class="${cls(t.net)}">${money(t.net, 1)} · ${fR(t.r)}</b></div>
${th.length ? `<div class="chips" style="margin:6px 0">${th.map(x => `<span class="tag ${x.th.kind === 'risk' ? 'b' : x.th.kind === 'good' ? 'g' : ''}">${esc(x.th.label)}</span>`).join('')}</div>` : ''}
${p ? `<p class="quote">${esc((t.rv.notes || t.rv.pre || t.rv.lesson || '').slice(0, 220))}${(t.rv.notes || t.rv.pre || t.rv.lesson || '').length > 220 ? '…' : ''}</p>` : ''}
<ul>${fb.map(f => `<li class="${f.tone}">${esc(f.txt)}</li>`).join('')}</ul></div>`;
  }).join('') : '<p class="muted">Nothing to flag on these trades.</p>'}</div>`;

  /* --- what-if and rules --- */
  const cands = [];
  const addRule = r => { if (r && !cands.some(x => ruleId(x) === ruleId(r))) cands.push(r); };
  F.leaks.forEach(f => addRule(f.rule));
  let best = null; for (let n = 1; n <= 4; n++) { const kept = P.filter(t => t.cx.k <= n); const r = sum(kept, t => t.r); if (!best || r > best.r) best = { n, r }; }
  if (best && best.n < Math.max(...P.map(t => t.cx.k))) addRule({ key: 'max', v: best.n, label: 'Maximum ' + plural(best.n, 'trade') + ' a day' });
  addRule({ key: 'stop', v: 2, label: 'Stop for the day after 2 losses' });
  addRule({ key: 'cool', v: 30, label: '30-minute break after every loss' });
  if (P.some(t => (t.rv.mistakes || []).length)) addRule({ key: 'anymistake', v: 1, label: 'No trade that breaks a rule (zero mistake tags)' });
  if (P.some(t => t.rv.grade)) addRule({ key: 'onlyA', v: 1, label: 'Only A and A+ setups' });
  const sim = (ts, rules) => { const fs = rules.map(r => skips(r, A)); const kept = ts.filter(t => !fs.some(f => f(t))); return { kept, s: stats(kept) }; };
  const on = cands.filter(r => UI.rvRules.has(ruleId(r)));
  const combo = sim(P, on), comboH = sim(T, on);
  const dcell = (base, ts, r) => { const x = sim(ts, [r]); const d = x.s.net - base.net; return `<td class="${cls(d)}">${d >= 0 ? '+' : ''}${money(d)}</td><td class="muted">${ts.length - x.kept.length}</td>`; };
  const adopted = (S.days[pr.a] || {}).rwRules || [];
  const wiHtml = `<div class="panel"><h2>What if you had followed these rules?</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Each rule is replayed over this period and over your whole journal. Tick rules to combine them, then adopt the ones you will follow next period; the next review checks whether you kept them.</p>
<div class="scroll"><table class="bk wi"><thead><tr><th>Rule</th><th>This period</th><th>Skipped</th><th>All trades</th><th>Skipped</th><th></th></tr></thead><tbody>${cands.map(r => `<tr><td><label class="toggle" style="min-height:36px"><input type="checkbox" data-act="rvrule" data-v="${esc(ruleId(r))}" ${UI.rvRules.has(ruleId(r)) ? 'checked' : ''}> ${esc(r.label)}</label></td>${dcell(s, P, r)}${dcell(stats(T), T, r)}<td>${adopted.some(x => ruleId(x) === ruleId(r)) ? '<span class="tag g">Adopted</span>' : `<button class="btn" data-act="rvadopt" data-rule="${esc(JSON.stringify(r))}" data-id="${esc(pr.a)}">Adopt</button>`}</td></tr>`).join('')}</tbody></table></div>
${on.length ? `<div class="kpis" style="margin-top:14px">${k('Net with rules', money(combo.s.net, 1), 'Actual ' + money(s.net, 1), cls(combo.s.net))}${k('Expectancy', fR(combo.s.avgR), 'Actual ' + fR(s.avgR), cls(combo.s.avgR))}${k('Win rate', pct(combo.s.wr), 'Actual ' + pct(s.wr))}${k('Max drawdown', money(combo.s.dd), 'Actual ' + money(s.dd), combo.s.dd < 0 ? 'dn' : '')}${k('Trades', combo.s.n, plural(s.n - combo.s.n, 'trade') + ' skipped')}${k('All trades', money(comboH.s.net - stats(T).net, 1), 'Difference over your whole journal', cls(comboH.s.net - stats(T).net))}</div>
<div class="mini">${miniEq(P, combo.kept)}</div>` : '<p class="muted" style="margin-top:10px">Tick a rule to see the combined result and the equity curve with and without it.</p>'}</div>`;

  /* --- previous commitments --- */
  const prevKey = Object.keys(S.days).filter(d => d < pr.a && (S.days[d].rwRules || []).length).sort().at(-1);
  const prevRules = prevKey ? S.days[prevKey].rwRules : [];
  const commitHtml = prevRules.length ? `<div class="panel"><h2>Rules you committed to last review</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">From your review starting ${esc(nice(prevKey))}, checked against this period's trades.</p>${prevRules.map(r => { const br = P.filter(skips(r, A)); return `<div class="commit ${br.length ? 'b' : 'g'}"><b>${br.length ? '✗' : '✓'} ${esc(r.label)}</b><span>${br.length ? `Broken ${plural(br.length, 'time')}, net ${money(sum(br, t => t.net), 1)} on those trades: ${br.map(t => `<a href="#trade-${esc(t.id)}">#${t.n}</a>`).join(' ')}` : 'Kept all period.'}</span></div>`; }).join('')}</div>` : '';

  /* --- trades to revisit --- */
  const pick = [], addP = (t, why) => { if (t && !pick.some(x => x.t === t)) pick.push({ t, why }); };
  const byR = [...P].sort((a, b) => a.r - b.r);
  addP(byR[0]?.net < 0 ? byR[0] : null, 'Biggest loss of the period');
  addP(Q.dl.sort((a, b) => a.net - b.net)[0], 'Most expensive broken-process trade');
  addP(Q.lw.sort((a, b) => b.net - a.net)[0], 'Lucky win: it paid, but the process was off');
  addP(Q.ew.sort((a, b) => b.r - a.r)[0], 'Best clean trade: the one to copy');
  addP(Q.gl[0], 'Good loss: right process, wrong outcome. Nothing to fix');
  addP([...pNoted].sort((a, b) => A.per.get(a.id).sent - A.per.get(b.id).sent)[0], 'Most emotional note');
  const revHtml = `<div class="panel"><h2>Trades worth opening</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Skip the rest; these teach the most.</p><div class="scroll"><table class="tbl"><tbody>${pick.filter(x => x.t).map(({ t, why }) => `<tr data-go="trade-${esc(t.id)}"><td>${esc(why)}</td><td class="nw">#${t.n} ${esc(t.date.slice(5).replace('-', '/'))} ${esc(t.root)}</td><td class="num ${cls(t.net)}">${money(t.net, 1)}</td><td class="num ${cls(t.r)}">${fR(t.r)}</td></tr>`).join('')}</tbody></table></div></div>`;

  /* --- written review --- */
  const rv = S.days[pr.a] || {};
  const focus = [...F.leaks.slice(0, 3).map(f => f.rule?.label).filter(Boolean)];
  const keep = F.edges[0] ? F.edges[0].d.lab(F.edges[0].v) : null;
  const ta = (f, label, ph) => `<span class="lbl">${label}</span><textarea class="field" data-k="days" data-id="${esc(pr.a)}" data-f="${f}" placeholder="${esc(ph)}">${esc(rv[f] || '')}</textarea>`;
  const wrHtml = `<div class="panel"><h2>Your review</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Saved with this period, so you can come back to it.</p>
${focus.length || keep ? `<div class="callout"><b>Suggested focus for next period</b>${focus.length ? `<ol>${focus.map(f => `<li>${esc(f)}</li>`).join('')}</ol>` : ''}${keep ? `<p>Keep doing: ${esc(keep.toLowerCase())}.</p>` : ''}</div>` : ''}
${adopted.length ? `<span class="lbl">Rules adopted for next period</span><div class="chips">${adopted.map(r => `<span class="tag g">${esc(r.label)} <button class="x" data-act="rvdrop" data-id="${esc(pr.a)}" data-v="${esc(ruleId(r))}" aria-label="Remove rule">×</button></span>`).join('')}</div>` : ''}
<div class="two">${ta('rwWell', 'What went well', 'What to keep doing')}${ta('rwFix', 'What to fix', 'The one or two things that cost the most')}</div>${ta('rwNext', 'Plan for next period', 'Setups to focus on, sessions to skip, size, schedule…')}</div>`;

  return `<section class="band wrap stack-gap">${head}${verdict}${commitHtml}${findHtml}${behHtml}${notesHtml}${fbHtml}${wiHtml}${revHtml}${wrHtml}</section>`;
}

// Lessons written more than once about the same theme, and whether the issue
// kept showing up in notes afterwards.
function lessonLoops(T, A) {
  const out = [];
  for (const th of THEMES.filter(x => x.kind !== 'context')) {
    const L = T.filter(t => A.per.get(t.id)?.lessonThemes.has(th.id));
    if (L.length < 2) continue;
    const watch = th.kind === 'risk' ? [th.id] : th.counter || [];
    if (!watch.length) continue;
    const first = L[0].date, after = T.filter(t => t.date > first && watch.some(w => A.per.get(t.id)?.themes.has(w)));
    out.push({ th, n: L.length, first, after: after.length, afterR: mean(after.map(t => t.r)), latest: (L.at(-1).rv.lesson || '').slice(0, 160) });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, 4);
}

function miniEq(actual, kept) {
  const W = 1000, H = 220, pl = 10, pr = 10, pt = 14, pb = 18;
  const ks = new Set(kept); let a = 0, b = 0;
  const pa = [0, ...actual.map(t => (a += t.net))], pb2 = [0, ...actual.map(t => (b += ks.has(t) ? t.net : 0))];
  const mn = Math.min(0, ...pa, ...pb2), mx = Math.max(0, ...pa, ...pb2);
  const x = i => pl + (W - pl - pr) * i / Math.max(1, pa.length - 1), y = v => pt + (H - pt - pb) * (mx === mn ? .5 : (mx - v) / (mx - mn));
  const line = p => p.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Equity with and without the rules"><line x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" stroke="var(--mute)" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>
<path d="${line(pa)}" fill="none" stroke="var(--mute)" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="${line(pb2)}" fill="none" stroke="var(--acc)" stroke-width="2.4" vector-effect="non-scaling-stroke"/></svg>
<div class="legend"><span><i style="background:var(--mute)"></i>Actual</span><span><i style="background:var(--acc)"></i>With the ticked rules</span></div>`;
}
