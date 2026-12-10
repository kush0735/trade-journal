// Insights tab: reads the whole journal at once and turns the numbers into
// plain-language findings: where results and discipline turned, what changed
// around each turn, what to eliminate / reduce / improve / keep, and how your
// habits are trending. Everything is computed in the browser.
import { THEMES, analyse } from './notes.js';
import { bind, context, dims, findings, skips, ruleId } from './review.js';

let X;
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sum = (a, f) => a.reduce((s, t) => s + f(t), 0);
const vari = a => { const m = mean(a); return a.length > 1 ? a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) : 0; };
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const pc = x => Math.round(100 * x) + '%';
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- trade features: yes/no facts used to explain changes ---------- */
function features(T, A, c) {
  const th = id => t => !!A.per.get(t.id)?.themes.has(id);
  const F = [
    { id: 'mistake', label: 'trades with a mistake tag', f: t => (t.rv.mistakes || []).length > 0, ctl: true },
    { id: 'broke', label: 'trades where you broke the plan', f: t => t.rv.plan === false, ctl: true },
    { id: 'k2', label: 'second or later trades of the day', f: t => t.cx.k >= 2, ctl: true },
    { id: 'k3', label: 'third or later trades of the day', f: t => t.cx.k >= 3, ctl: true },
    { id: 'quick', label: 'entries within 30 min of a loss', f: t => !!(t.cx.prev && t.cx.prev.net < 0 && t.cx.gap != null && t.cx.gap < 30), ctl: true },
    { id: 'two', label: 'trades after 2+ losses that day', f: t => t.cx.lossesToday >= 2, ctl: true },
    { id: 'nopre', label: 'trades with no pre-trade plan written', f: t => !(t.rv.pre || '').trim(), ctl: true },
    { id: 'against', label: 'trades against your bias', f: t => t.align === 'Against bias', ctl: true },
    { id: 'upset', label: 'trades taken not calm', f: t => !!t.rv.emotion && !/calm|confident|focused|neutral/i.test(t.rv.emotion), ctl: true },
    { id: 'fast', label: 'trades held under 2 minutes', f: t => t.hold < 120 },
    { id: 'big', label: 'losses bigger than 1R', f: t => t.r < -1.15, ctl: true },
  ];
  for (const m of c.mistakes || []) F.push({ id: 'm:' + m, label: '"' + m + '" trades', f: t => (t.rv.mistakes || []).includes(m), ctl: true });
  for (const x of THEMES.filter(x => x.kind !== 'context')) F.push({ id: 't:' + x.id, label: 'notes describing ' + x.label.toLowerCase(), f: th(x.id), ctl: x.kind === 'risk', good: x.kind === 'good' });
  for (const s of [...new Set(T.map(t => t.sess))].filter(Boolean)) F.push({ id: 's:' + s, label: s + ' session trades', f: t => t.sess === s });
  for (const r of [...new Set(T.map(t => t.root))]) F.push({ id: 'r:' + r, label: r + ' trades', f: t => t.root === r });
  for (const s of [...new Set(T.map(t => t.rv.setup).filter(Boolean))]) F.push({ id: 'u:' + s, label: s + ' trades', f: t => t.rv.setup === s });
  // How each fact relates to results across the whole journal
  for (const x of F) {
    const a = T.filter(x.f), b = T.filter(t => !x.f(t));
    x.n = a.length; x.eff = a.length >= 3 && b.length >= 3 ? mean(a.map(t => t.r)) - mean(b.map(t => t.r)) : 0;
    x.avg = mean(a.map(t => t.r)); x.rest = mean(b.map(t => t.r));
  }
  return F.filter(x => x.n);
}
const share = (ts, f) => ts.length ? ts.filter(f.f).length / ts.length : 0;

/* ---------- turning points (binary segmentation on a series) ---------- */
function turns(vals, minSeg, tMin, maxCp = 3) {
  const cps = [];
  const split = (i0, i1) => {
    if (cps.length >= maxCp || i1 - i0 < 2 * minSeg) return;
    let best = null;
    for (let k = i0 + minSeg; k <= i1 - minSeg; k++) {
      const a = vals.slice(i0, k), b = vals.slice(k, i1);
      const t = (mean(b) - mean(a)) / Math.sqrt(vari(a) / a.length + vari(b) / b.length || 1e-9);
      if (!best || Math.abs(t) > Math.abs(best.t)) best = { k, t };
    }
    if (best && Math.abs(best.t) >= tMin) { cps.push(best); split(i0, best.k); split(best.k, i1); }
  };
  split(0, vals.length);
  return cps.sort((a, b) => a.k - b.k);
}

// What changed between two stretches of trades, ranked by how much it explains the shift.
function drivers(before, after, F, dir) {
  return F.filter(x => x.n >= 3 && Math.abs(x.eff) >= 0.2).map(x => {
    const sb = share(before, x), sa = share(after, x), d = sa - sb;
    return { x, sb, sa, d, score: d * x.eff };
  }).filter(o => Math.abs(o.d) >= 0.12 && Math.sign(o.score) === dir)
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score)).slice(0, 4);
}

function conf(n, t) { return Math.abs(t) >= 2.5 && n >= 30 ? 'High' : Math.abs(t) >= 1.8 && n >= 15 ? 'Medium' : 'Low'; }

/* ---------- view ---------- */
export function vInsights(ctx) {
  X = ctx; bind(ctx);
  const { T, C, S, esc, money, fR, cls, nice, stats } = X, c = C();
  const head = `<div class="thead"><div><h1>Insights</h1><p class="muted" style="margin:6px 0 0">Your whole journal in plain language: what is working, what is not, and when it changed.</p></div></div>`;
  if (T.length < 8) return `<section class="band wrap stack-gap">${head}<div class="panel empty">Insights needs at least 8 trades to find patterns. You have ${T.length}.</div></section>`;
  context(T);
  const A = analyse(T), F = features(T, A, c), s = stats(T), n = T.length;
  const clean = t => t.rv.plan !== false && !(t.rv.mistakes || []).length && ![...(A.per.get(t.id)?.themes.values() || [])].some(x => x.th.kind === 'risk');
  const days = [...new Set(T.map(t => t.date))];
  const range = `${nice(T[0].date)} to ${nice(T.at(-1).date)}`;
  const tpd = ts => ts.length / Math.max(1, new Set(ts.map(t => t.date)).size);
  const sample = n < 30 ? 'early read' : n < 100 ? 'building' : 'solid';

  /* --- phases and turning points --- */
  const minSeg = Math.max(5, Math.round(n / 8));
  const rCps = turns(T.map(t => t.r), minSeg, 1.6).map(o => ({ ...o, kind: 'Results' }));
  const pCps = turns(T.map(t => clean(t) ? 1 : 0), minSeg, 1.8, 2).map(o => ({ ...o, kind: 'Discipline' }));
  const bounds = [0, ...rCps.map(o => o.k), n];
  const phases = bounds.slice(1).map((b, i) => { const ts = T.slice(bounds[i], b), st = stats(ts); return { ts, st, a: ts[0].date, b: ts.at(-1).date, clean: mean(ts.map(t => clean(t) ? 1 : 0)), tpd: tpd(ts) }; });
  const allCps = [...rCps, ...pCps.filter(p => !rCps.some(r => Math.abs(r.k - p.k) <= 2))].sort((a, b) => a.k - b.k);
  const turnInfo = allCps.map(cp => {
    const prev = allCps.filter(o => o.k < cp.k).at(-1)?.k ?? 0, next = allCps.find(o => o.k > cp.k)?.k ?? n;
    const before = T.slice(prev, cp.k), after = T.slice(cp.k, next), up = cp.t > 0;
    const val = ts => cp.kind === 'Results' ? fR(mean(ts.map(t => t.r))) + ' per trade' : pc(mean(ts.map(t => clean(t) ? 1 : 0))) + ' clean trades';
    const dr = drivers(before, after, F, up ? 1 : -1);
    // The trade that opened the new stretch, and the first trade in it that shows the top driver
    const first = after[0], trig = dr[0] && dr[0].d > 0 ? after.find(dr[0].x.f) : null;
    return { cp, up, before, after, dr, first, trig, val, conf: conf(before.length + after.length, cp.t), tb: tpd(before), ta: tpd(after) };
  });

  /* --- where you are now --- */
  const recentN = Math.max(8, Math.round(n / 3)), R = T.slice(-recentN), E = T.slice(0, -recentN), rs = stats(R), es = stats(E);
  const nowDir = E.length >= 5 ? (rs.avgR > es.avgR + 0.2 ? 'up' : rs.avgR < es.avgR - 0.2 ? 'down' : 'flat') : 'flat';

  /* --- eliminate / reduce / improve / keep --- */
  const D = dims(A), FD = findings(T, [], D);
  const ctlDims = new Set(['mistake', 'theme', 'plan', 'cool', 'streak', 'k', 'align', 'emotion', 'pre', 'grade']);
  const elim = [], reduce = [], improve = [], keep = [];
  for (const f of FD.leaks) {
    const item = { title: cap(f.d.lab(f.v)), body: `${plural(f.n, 'trade')} averaging ${fR(f.avg)} against ${fR(f.rest)} on everything else.`, money: f.impact, conf: f.conf, rule: f.rule, ts: f.a };
    (ctlDims.has(f.d.id) && f.avg < -0.3 ? elim : reduce).push(item);
  }
  for (const f of FD.edges) keep.push({ title: cap(f.d.lab(f.v)), body: `${plural(f.n, 'trade')} averaging ${fR(f.avg)} against ${fR(f.rest)} on everything else. Do more of these.`, money: f.impact, conf: f.conf, ts: f.a });
  const W = T.filter(t => t.net > 0), L = T.filter(t => t.net < 0), tgt = +c.targetR || 2;
  if (W.length >= 3 && mean(W.map(t => t.r)) < tgt * 0.7) {
    const avgW = mean(W.map(t => t.r)), gap = sum(W, t => Math.max(0, tgt - t.r) * t.risk) * 0.3;
    improve.push({ title: 'Let winners reach the target', body: `Your winners average ${fR(avgW)} against a ${tgt}R target. If even 30% of the missing distance had been captured, that is about ${money(gap)} more.`, money: gap });
  }
  const big = L.filter(t => t.r < -1.15);
  if (big.length) improve.push({ title: 'Keep every loss at 1R', body: `${big.length} ${big.length === 1 ? 'loss' : 'losses'} went past the planned stop and cost ${money(-sum(big, t => t.net + t.risk))} beyond 1R.`, money: -sum(big, t => t.net + t.risk), ts: big });
  const noSetup = T.filter(t => !t.rv.setup).length;
  if (noSetup / n > 0.3) improve.push({ title: 'Tag the setup on every trade', body: `${noSetup} of ${n} trades have no setup tagged, so the app cannot tell you which of your setups${(c.setups || []).length ? ' (' + c.setups.slice(0, 4).join(', ') + (c.setups.length > 4 ? '…' : '') + ')' : ''} actually makes money. This is the biggest blind spot in your data.` });
  const noPre = T.filter(t => !(t.rv.pre || '').trim()).length;
  if (noPre / n > 0.3) { const a = T.filter(t => (t.rv.pre || '').trim()), b = T.filter(t => !(t.rv.pre || '').trim()); improve.push({ title: 'Write the plan before the entry', body: `${noPre} of ${n} trades have no pre-trade plan.${a.length >= 3 && b.length >= 3 ? ` Trades with one average ${fR(mean(a.map(t => t.r)))}, trades without average ${fR(mean(b.map(t => t.r)))}.` : ''}` }); }
  const noFlag = T.filter(t => t.rv.plan == null).length;
  if (noFlag / n > 0.3) improve.push({ title: 'Set "followed plan" on every trade', body: `${noFlag} of ${n} trades have no plan flag, so discipline is only partly measured.` });

  /* --- best vs worst version --- */
  const byR = [...T].sort((a, b) => b.r - a.r), qn = Math.max(4, Math.round(n / 4)), top = byR.slice(0, qn), bot = byR.slice(-qn);
  const prof = F.filter(x => x.n >= 3).map(x => ({ x, a: share(top, x), b: share(bot, x) })).filter(o => Math.abs(o.a - o.b) >= 0.2).sort((p, q) => Math.abs(q.a - q.b) - Math.abs(p.a - p.b));
  const bestF = prof.filter(o => o.a > o.b).slice(0, 5), worstF = prof.filter(o => o.b > o.a).slice(0, 5);
  const kTop = mean(top.map(t => t.cx.k)), kBot = mean(bot.map(t => t.cx.k));

  /* --- habit trends --- */
  const habits = F.filter(x => x.ctl && x.n >= 3).map(x => ({ x, e: share(E, x), r: share(R, x) })).filter(h => E.length >= 5 && Math.abs(h.r - h.e) >= 0.1)
    .map(h => ({ ...h, better: (h.x.good ? h.r > h.e : h.r < h.e) })).sort((a, b) => Math.abs(b.r - b.e) - Math.abs(a.r - a.e)).slice(0, 8);
  const metric = (label, fe, fr, higherBetter, fmt) => ({ label, e: fe, r: fr, better: higherBetter ? fr >= fe : fr <= fe, fmt });
  const core = E.length >= 5 ? [
    metric('Expectancy per trade', es.avgR, rs.avgR, true, fR),
    metric('Win rate', es.wr ?? 0, rs.wr ?? 0, true, pc),
    metric('Clean trades', mean(E.map(t => clean(t) ? 1 : 0)), mean(R.map(t => clean(t) ? 1 : 0)), true, pc),
    metric('Trades per day', tpd(E), tpd(R), false, x => x.toFixed(1)),
  ] : [];

  /* --- state effects --- */
  const st = [];
  const addSt = (label, a, b, bl) => { if (a.length >= 3 && b.length >= 3) st.push({ label, a: mean(a.map(t => t.r)), b: mean(b.map(t => t.r)), na: a.length, bl }); };
  addSt('Right after a loss (same day)', T.filter(t => t.cx.prev && t.cx.prev.net < 0), T.filter(t => t.cx.prev && t.cx.prev.net >= 0), 'after a win');
  addSt('After 2 losses that day', T.filter(t => t.cx.lossesToday >= 2), T.filter(t => t.cx.lossesToday < 2), 'otherwise');
  addSt('First trade of the day', T.filter(t => t.cx.k === 1), T.filter(t => t.cx.k > 1), 'later trades');
  const firstOf = new Map(); for (const t of T) if (!firstOf.has(t.date)) firstOf.set(t.date, t);
  const dayNet = new Map(); for (const t of T) dayNet.set(t.date, (dayNet.get(t.date) || 0) + t.net);
  const afterRed = [], afterGreen = []; days.forEach((d, i) => { if (!i) return; (dayNet.get(days[i - 1]) < 0 ? afterRed : afterGreen).push(firstOf.get(d)); });
  addSt('First trade after a red day', afterRed, afterGreen, 'after a green day');
  addSt('Trade after a 2R+ winner', T.filter(t => t.cx.prev && t.cx.prev.r >= 2), T.filter(t => t.cx.prev && t.cx.prev.r < 2), 'after smaller results');

  /* --- rules scorecard --- */
  const adopted = Object.entries(S.days).filter(([, v]) => (v.rwRules || []).length).flatMap(([d, v]) => v.rwRules.map(r => ({ d, r })));
  const rules = []; for (const o of adopted) if (!rules.some(x => ruleId(x.r) === ruleId(o.r))) rules.push(o);
  const score = rules.map(({ d, r }) => { const ts = T.filter(t => t.date >= d), br = ts.filter(skips(r, A)); return { d, r, n: ts.length, br, kept: ts.length ? 1 - br.length / ts.length : null, cost: sum(br, t => t.net) }; });

  /* --- the one-paragraph summary --- */
  const sent = [];
  sent.push(`Across ${plural(n, 'trade')} on ${plural(days.length, 'day')} you are ${s.net >= 0 ? 'up' : 'down'} ${money(Math.abs(s.net))} (${fR(s.R)}), ${fR(s.avgR)} per trade with a ${pc(s.wr ?? 0)} win rate.`);
  if (keep[0]) sent.push(`You make your money on ${keep[0].title.charAt(0).toLowerCase() + keep[0].title.slice(1)} (${fR(FD.edges[0].avg)} a trade).`);
  if (elim[0] || reduce[0]) { const l = elim[0] || reduce[0]; sent.push(`Most of what you give back comes from ${l.title.charAt(0).toLowerCase() + l.title.slice(1)}, which cost about ${money(Math.abs(l.money))}.`); }
  const lastTurn = turnInfo.filter(x => x.cp.kind === 'Results').at(-1);
  if (lastTurn) sent.push(`Your results turned ${lastTurn.up ? 'up' : 'down'} from ${nice(lastTurn.first.date)}${lastTurn.dr[0] ? `, when ${lastTurn.dr[0].x.label} went from ${pc(lastTurn.dr[0].sb)} to ${pc(lastTurn.dr[0].sa)} of your trades` : ''}.`);
  else {
    const dt = turnInfo.at(-1);
    sent.push(dt ? `Results have no clear turning point yet, but your discipline turned ${dt.up ? 'up' : 'down'} from ${nice(dt.first.date)}${dt.dr[0] ? `, when ${dt.dr[0].x.label} went from ${pc(dt.dr[0].sb)} to ${pc(dt.dr[0].sa)} of your trades` : ''}.` : 'There is no clear turning point in your results or discipline yet.');
  }
  sent.push(nowDir === 'up' ? `Your last ${recentN} trades are better than before (${fR(rs.avgR)} against ${fR(es.avgR)}).` : nowDir === 'down' ? `Your last ${recentN} trades are worse than before (${fR(rs.avgR)} against ${fR(es.avgR)}). This is the stretch to fix first.` : `Your last ${recentN} trades are in line with the rest (${fR(rs.avgR)} a trade).`);

  /* ---------- html ---------- */
  const tl = (ts, tone) => ts?.length ? `<p class="tr">${ts.slice(-8).map(t => `<a href="#trade-${esc(t.id)}" class="${cls(t.net)}">#${t.n}</a>`).join(' ')}${ts.length > 8 ? ' …' : ''}</p>` : '';
  const k = (l, v, sm, c2 = '') => `<div class="kpi"><span>${l}</span><b class="${c2}">${v}</b><small>${sm}</small></div>`;

  const sumHtml = `<div class="panel"><div class="fh"><h2>Your trading in one paragraph</h2><span class="conf">${plural(n, 'trade')} · ${sample}</span></div><p class="lead">${esc(sent.join(' '))}</p>
<div class="kpis" style="margin-top:14px">${k('Net', money(s.net, 1), range, cls(s.net))}${k('Expectancy', fR(s.avgR), 'Per trade', cls(s.avgR))}${k('Win rate', pc(s.wr ?? 0), s.w + ' W / ' + s.l + ' L')}${k('Profit factor', s.pf == null ? '–' : s.pf.toFixed(2), 'Gross won ÷ gross lost')}${k('Clean trades', pc(mean(T.map(t => clean(t) ? 1 : 0))), 'No mistakes or risky notes')}${k('Trades per day', tpd(T).toFixed(1), plural(days.length, 'trading day'))}</div>
${n < 30 ? `<p class="muted" style="font-size:13px;margin:10px 0 0">With ${n} trades, treat these as early signals. Patterns marked Low confidence can still be noise; they firm up around 30 to 50 trades.</p>` : ''}</div>`;

  const phaseRows = phases.map((p, i) => `<tr><td><b>Phase ${i + 1}</b><br><span class="muted">${esc(nice(p.a))} – ${esc(nice(p.b))}</span></td><td>${p.ts.length}</td><td class="${cls(p.st.avgR)}">${fR(p.st.avgR)}</td><td>${pc(p.st.wr ?? 0)}</td><td>${pc(p.clean)}</td><td>${p.tpd.toFixed(1)}</td><td class="${cls(p.st.net)}">${money(p.st.net)}</td></tr>`).join('');
  const turnHtml = turnInfo.map(o => `<div class="find ${o.up ? 'g' : 'b'}"><div class="fh"><b>${o.cp.kind} turned ${o.up ? 'up' : 'down'} on ${esc(nice(o.first.date))}</b><span class="conf c${o.conf}">${o.conf} confidence</span></div>
<p>${esc(o.val(o.before))} over the ${plural(o.before.length, 'trade')} before, ${esc(o.val(o.after))} over the ${plural(o.after.length, 'trade')} after. Trades per day went from ${o.tb.toFixed(1)} to ${o.ta.toFixed(1)}.</p>
${o.dr.length ? `<p><b>What changed:</b></p><ul class="dr">${o.dr.map(d => `<li>${esc(cap(d.x.label))}: ${pc(d.sb)} → <b>${pc(d.sa)}</b> of trades. Across your journal these average ${fR(d.x.avg)} against ${fR(d.x.rest)}.</li>`).join('')}</ul>` : '<p class="muted">No single habit changed enough to explain it; this may be market conditions.</p>'}
<p class="muted">It started with <a href="#trade-${esc(o.first.id)}">trade #${o.first.n}</a> (${esc(nice(o.first.date))}, ${fR(o.first.r)})${o.trig && o.trig !== o.first ? `; the first trade showing the main change was <a href="#trade-${esc(o.trig.id)}">#${o.trig.n}</a> (${esc(nice(o.trig.date))}, ${fR(o.trig.r)})` : ''}.${(o.trig || o.first).rv.notes ? ` You wrote: “${esc((o.trig || o.first).rv.notes.split('\n')[0].slice(0, 140))}”` : ''}</p></div>`).join('');
  const tlHtml = `<div class="panel"><h2>Timeline and turning points</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Cumulative R across every trade. Shaded phases are stretches where your results stayed at one level; each break is explained below.</p>
<div class="mini">${chart(T, phases, allCps)}</div>
${phases.length > 1 ? `<div class="scroll" style="margin-top:12px"><table class="bk"><thead><tr><th>Phase</th><th>Trades</th><th>Avg R</th><th>Win</th><th>Clean</th><th>Per day</th><th>Net</th></tr></thead><tbody>${phaseRows}</tbody></table></div>` : ''}
${turnHtml || `<p class="muted" style="margin-top:12px">No turning point stands out yet. Results and discipline have been steady, or there are not enough trades to separate a real change from noise.</p>`}</div>`;

  const col = (title, tone, list, empty, sub) => `<div class="erik ${tone}"><h3>${title}</h3><p class="muted" style="font-size:13px;margin:2px 0 8px">${sub}</p>${list.length ? list.slice(0, 4).map(it => `<div class="find ${tone === 'keep' ? 'g' : tone === 'improve' ? '' : 'b'}"><div class="fh"><b>${esc(it.title)}</b>${it.conf ? `<span class="conf c${it.conf}">${it.conf}</span>` : ''}</div><p>${esc(it.body)}${it.money ? ` <b class="${tone === 'keep' ? 'up' : tone === 'improve' ? '' : 'dn'}">${tone === 'keep' ? '+' : tone === 'improve' ? '≈ ' : '−'}${money(Math.abs(it.money))}</b>` : ''}</p>${it.rule ? `<p class="muted">Rule: ${esc(it.rule.label)}</p>` : ''}${tl(it.ts)}</div>`).join('') : `<p class="muted">${empty}</p>`}</div>`;
  const erkHtml = `<div class="panel"><h2>Eliminate, reduce, improve, keep</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Ranked by money across your whole journal. Eliminate = habits you control that lose clearly. Reduce = conditions that underperform; trade them less or smaller. Improve = execution and journaling gaps. Keep = what pays you.</p>
<div class="erk">${col('Eliminate', 'elim', elim, 'Nothing you control is losing clearly.', 'Stop doing these')}${col('Reduce', 'reduce', reduce, 'No weak conditions stand out.', 'Less often or smaller size')}${col('Improve', 'improve', improve, 'No execution gaps stand out.', 'Execution and journaling')}${col('Keep', 'keep', keep, 'No standout edge yet.', 'Your edge')}</div></div>`;

  const bwRows = [...bestF.map(o => ({ o, g: 1 })), ...worstF.map(o => ({ o, g: 0 }))];
  const bwHtml = `<div class="panel"><h2>Your best version vs your worst version</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Your best ${qn} trades (avg ${fR(mean(top.map(t => t.r)))}) against your worst ${qn} (avg ${fR(mean(bot.map(t => t.r)))}): the traits that separate them most. Trade number in the day: ${kTop.toFixed(1)} on your best, ${kBot.toFixed(1)} on your worst.</p>
${bwRows.length ? `<div class="scroll"><table class="bk"><thead><tr><th>Trait</th><th>Best ${qn}</th><th>Worst ${qn}</th><th></th></tr></thead><tbody>${bwRows.map(({ o, g }) => `<tr><td>${esc(cap(o.x.label))}</td><td>${pc(o.a)}</td><td>${pc(o.b)}</td><td class="${g ? 'up' : 'dn'}">${g ? 'Best-version trait' : 'Worst-version trait'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Your best and worst trades look alike so far; the difference is mostly the market.</p>'}</div>`;

  const trendHtml = E.length >= 5 ? `<div class="panel"><h2>Habit trends</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Your last ${recentN} trades (${esc(nice(R[0].date))} on) against the ${plural(E.length, 'trade')} before. Shows whether lessons are sticking.</p>
<div class="scroll"><table class="bk"><thead><tr><th>Measure</th><th>Before</th><th>Recent</th><th></th></tr></thead><tbody>${core.map(m => `<tr><td><b>${m.label}</b></td><td>${m.fmt(m.e)}</td><td>${m.fmt(m.r)}</td><td class="${m.better ? 'up' : 'dn'}">${m.better ? '▲ better' : '▼ worse'}</td></tr>`).join('')}
${habits.map(h => `<tr><td>${esc(cap(h.x.label))}</td><td>${pc(h.e)}</td><td>${pc(h.r)}</td><td class="${h.better ? 'up' : 'dn'}">${h.better ? '▲ better' : '▼ worse'}</td></tr>`).join('')}</tbody></table></div>
${habits.length ? '' : '<p class="muted">Your habits have been stable between the two stretches.</p>'}</div>` : '';

  const stHtml = st.length ? `<div class="panel"><h2>How you trade in different states</h2><p class="muted" style="margin:-4px 0 12px;font-size:14px">Your results depending on what just happened.</p><div class="behs">${st.map(o => { const bad = o.a < o.b - 0.3, good = o.a > o.b + 0.3; return `<div class="beh ${bad ? 'bad' : good ? 'good' : ''}"><span>${esc(o.label)}</span><b>${fR(o.a)} <small class="muted">over ${o.na}</small></b><p>Against ${fR(o.b)} ${esc(o.bl)}. ${bad ? 'This state costs you; have a rule for it.' : good ? 'You handle this state well.' : 'No real difference.'}</p></div>`; }).join('')}</div></div>` : '';

  const rlHtml = `<div class="panel"><h2>Rules scorecard</h2>${score.length ? `<p class="muted" style="margin:-4px 0 12px;font-size:14px">Every rule you adopted in a review, checked against every trade since.</p>${score.map(o => `<div class="commit ${o.br.length ? 'b' : 'g'}"><b>${o.br.length ? '✗' : '✓'} ${esc(o.r.label)}</b><span>Adopted ${esc(nice(o.d))}. ${o.n ? `Kept on ${pc(o.kept)} of ${plural(o.n, 'trade')} since.${o.br.length ? ` Broken ${plural(o.br.length, 'time')}, ${money(o.cost, 1)} on those trades.` : ''}` : 'No trades since.'}</span></div>`).join('')}` : `<p class="muted" style="margin:0">No rules adopted yet. In the <a href="#review">Review</a> tab, adopt rules from “What if you had followed these rules?” and this scorecard tracks them.${elim[0]?.rule ? ` Start with: <b>${esc(elim[0].rule.label)}</b>.` : ''}</p>`}</div>`;

  return `<section class="band wrap stack-gap">${head}${sumHtml}${tlHtml}${erkHtml}${bwHtml}${trendHtml}${stHtml}${rlHtml}</section>`;
}

function chart(T, phases, cps) {
  const W = 1000, H = 240, pl = 10, pr = 10, pt = 14, pb = 22;
  let a = 0; const eq = [0, ...T.map(t => (a += t.r))];
  const mn = Math.min(0, ...eq), mx = Math.max(0, ...eq);
  const x = i => pl + (W - pl - pr) * i / Math.max(1, eq.length - 1), y = v => pt + (H - pt - pb) * (mx === mn ? .5 : (mx - v) / (mx - mn));
  let i0 = 0;
  const bands = phases.map(p => { const i1 = i0 + p.ts.length, r = `<rect x="${x(i0)}" y="${pt}" width="${x(i1) - x(i0)}" height="${H - pt - pb}" fill="var(--${p.st.avgR >= 0 ? 'up' : 'dn'})" opacity=".07"/>`; i0 = i1; return r; }).join('');
  const marks = cps.map(c => `<line x1="${x(c.k)}" x2="${x(c.k)}" y1="${pt}" y2="${H - pb}" stroke="var(--${c.kind === 'Results' ? 'acc' : 'mute'})" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>`).join('');
  const line = eq.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cumulative R with phases and turning points">${bands}<line x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" stroke="var(--mute)" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>${marks}<path d="${line}" fill="none" stroke="var(--ink)" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg>
<div class="legend"><span><i style="background:var(--ink)"></i>Cumulative R</span><span><i style="background:var(--acc)"></i>Results turn</span><span><i style="background:var(--mute)"></i>Discipline turn</span></div>`;
}
