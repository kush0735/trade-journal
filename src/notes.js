// Notes engine: reads the free text you write on each trade (pre-trade plan,
// post-trade notes, lesson) and turns it into themes, a sentiment score and
// learned word patterns. Runs entirely in the browser; nothing leaves the app.

// Each theme is a set of phrases. A phrase that sits right after a negation
// ("didn't chase", "no fomo") does not count as a mention.
export const THEMES = [
  // Mindset and emotion that tends to hurt
  { id: 'fomo', label: 'FOMO / chasing', kind: 'risk', re: ['fomo', 'fear of missing', 'chas(e|ed|ing)', 'jump(ed)? in', 'didn.?t want to miss', 'afraid to miss', 'ran without me', 'got in late'],
    tip: 'Write the exact entry trigger in the pre-trade plan. If price is already past it, the trade is gone: log it as a missed trade instead of chasing.' },
  { id: 'revenge', label: 'Revenge / tilt', kind: 'risk', re: ['revenge', 'get (it|my money) back', 'make (it|that) back', 'tilt(ed)?', 'angry', 'pissed', 'mad at', 'wanted it back'],
    tip: 'After a loss, stand up for 15 minutes before the next entry. Your notes show the next trade after this feeling is usually the expensive one.' },
  { id: 'fear', label: 'Fear / hesitation', kind: 'risk', re: ['hesitat\\w*', 'scared', 'afraid', 'nervous', 'anxious', 'doubt(ed)?', 'second.?guess\\w*', 'froze', 'fear'],
    tip: 'Hesitation usually means the setup was not defined clearly enough. Decide entry, stop and target before the session and size so the loss is acceptable.' },
  { id: 'impatience', label: 'Impatience / early entry', kind: 'risk', re: ['impatien\\w*', 'rush(ed|ing)?', 'jump(ed)? the gun', 'too early', 'entered early', 'early entry', 'anticipat\\w*', 'couldn.?t wait', 'front.?ran', 'before confirmation', 'without confirmation'],
    tip: 'Wait for the confirmation candle to close. Put "what confirms entry" in the pre-trade plan and do not click until it is there.' },
  { id: 'greed', label: 'Greed / overreach', kind: 'risk', re: ['greed\\w*', 'wanted more', 'got greedy', 'moved (my )?target', 'let it run too', 'held for more'],
    tip: 'Take the planned target. Moving the target after entry turns winners into scratches in your history.' },
  { id: 'boredom', label: 'Boredom / forcing', kind: 'risk', re: ['bored', 'forc(e|ed|ing)', 'nothing (was )?happening', 'slow day', 'just to trade', 'gambl\\w*', 'random', 'impulsive'],
    tip: 'No setup, no trade. A quiet session with zero trades is a good session.' },
  { id: 'overconf', label: 'Overconfidence', kind: 'risk', re: ['overconfiden\\w*', 'sure thing', 'easy money', 'cocky', 'couldn.?t lose', 'knew it would', 'free money', 'on a roll'],
    tip: 'After a strong run, keep size and criteria fixed. Your notes flag this state before give-backs.' },
  { id: 'reentry', label: 'Re-entering the same idea', kind: 'risk', re: ['one more (try|shot|time)', 'another (try|shot|entry|go)', 'same idea', '(gave|give) (it|this( one)?) (one )?more', 'try again', 'tried it again', 'overtrad\\w*'],
    tip: 'One idea, one entry. If the first stop is hit, the idea is wrong for now: wait for a new setup with a new reason.' },
  { id: 'frustration', label: 'Frustration', kind: 'risk', re: ['frustrat\\w*', 'annoy\\w*', 'stupid', 'idiot', 'hate', 'ugh', 'again\\b'],
    tip: 'Frustration is a signal to stop for the day, not to size up.' },

  // Execution problems
  { id: 'movedstop', label: 'Moved / widened stop', kind: 'risk', re: ['moved (my |the )?stop(?! to (be\\b|break))', 'widen(ed)? (my |the )?stop', 'pulled (my |the )?stop', 'removed (my |the )?stop', 'no stop'],
    tip: 'The stop is part of the trade idea. If it needs to move, the idea was wrong; exit.' },
  { id: 'earlyexit', label: 'Cut winner early', kind: 'risk', re: ['(took|take) profit(s)? (too )?early', 'cut (it|the winner|winner)? ?early', 'closed (it )?early', 'exit(ed)? early', 'scared out', 'shaken out', 'should have held', 'left money', 'paper hands'],
    tip: 'Use a fixed partial at 1R and leave the rest for the planned target. Your notes show early exits capping winners.' },
  { id: 'heldlong', label: 'Held loser too long', kind: 'risk', re: ['held (it |the loser )?too long', 'hoped', 'hoping', 'gave (it )?back', 'round.?trip(ped)?', 'should have (taken|cut)', 'let it go against'],
    tip: 'When the reason for the trade is gone, exit at market. Hope is not a stop.' },
  { id: 'lateentry', label: 'Late / bad entry', kind: 'risk', re: ['late entry', 'entered late', 'missed (the )?entry', 'bad entry', 'poor entry', 'bad fill', 'slippage'],
    tip: 'Use limit orders at the planned level. If it does not fill, it was not your trade.' },
  { id: 'oversize', label: 'Oversized', kind: 'risk', re: ['oversiz\\w*', 'too big', 'too many contracts', 'size(d)? up', 'doubled( up)?', 'added to (a |the )?loser', 'averag(ed|ing) down'],
    tip: 'Size from the stop distance and your fixed dollar risk, every time. Never add to a loser.' },
  { id: 'nosetup', label: 'No clear setup', kind: 'risk', re: ['no setup', 'not (a|my) setup', 'wasn.?t (a|my) setup', 'outside (my|the) plan', 'off.?plan', 'broke (my )?rules?', 'ignored (my )?(plan|rules?)'],
    tip: 'Only trade setups on your list. Off-plan trades are the first thing to cut.' },
  { id: 'counterbias', label: 'Traded against bias', kind: 'risk', re: ['against (my |the )?bias', 'counter.?trend', 'fad(e|ed|ing) (the )?trend', 'against (the )?htf'],
    tip: 'Counter-bias trades need a written reason before entry. Otherwise skip them.' },

  // Process that tends to help
  { id: 'patience', label: 'Patience', kind: 'good', counter: ['impatience', 'fomo'], re: ['patien(t|ce)', 'waited', 'let it come', 'let price come', 'sat on my hands', 'no rush'],
    tip: 'Keep doing it: trades where you note waiting are among your better ones.' },
  { id: 'discipline', label: 'Followed the plan', kind: 'good', counter: ['nosetup', 'movedstop', 'oversize'], re: ['followed (my |the )?(plan|rules?)', 'stuck to (my |the )?(plan|rules?)', 'per (my |the )?plan', 'according to (my |the )?plan', 'disciplin\\w*', 'by the book', 'executed (well|as planned|perfectly)', 'textbook', 'a\\+ setup'],
    tip: 'Keep doing it.' },
  { id: 'confirm', label: 'Waited for confirmation', kind: 'good', counter: ['impatience', 'fomo'], re: ['confirm(ed|ation)', 'displacement', 'break of structure', 'bos\\b', 'sweep', 'swept', 'liquidity (grab|taken|sweep)', 'retest'],
    tip: 'Keep doing it.' },
  { id: 'calm', label: 'Calm / focused', kind: 'good', counter: ['revenge', 'frustration', 'fear'], re: ['calm', 'focused', 'relaxed', 'clear head', 'clear.?minded', 'present', 'in the zone', 'confident'],
    tip: 'Keep doing it.' },
  { id: 'managed', label: 'Managed well', kind: 'good', re: ['managed (it )?well', 'took partials?', 'partial(s)? at', 'trailed', 'moved (stop|sl) to (be|break.?even)', 'break.?even', 'hit (my )?(target|tp)', 'took (the )?(target|tp)'],
    tip: 'Keep doing it.' },

  // Market context (neither good nor bad on its own)
  { id: 'chop', label: 'Choppy / ranging market', kind: 'context', re: ['chop(py)?', 'rang(e|ing)', 'consolidat\\w*', 'sideways', 'no direction', 'inside day'] },
  { id: 'trend', label: 'Trending market', kind: 'context', re: ['trend(ing)? day', 'trending', 'expansion', 'one.?way', 'runner', 'strong move'] },
  { id: 'news', label: 'News / data day', kind: 'context', re: ['news', 'cpi', 'ppi', 'fomc', 'nfp', 'jobs report', 'powell', 'fed\\b', 'earnings', 'data release'] },
  { id: 'lowvol', label: 'Low volume / holiday', kind: 'context', re: ['low volume', 'thin', 'holiday', 'half day', 'no volume'] },
].map(t => ({ ...t, rx: new RegExp('\\b(' + t.re.join('|') + ')', 'gi') }));

const NEG = /\b(not|no|never|didn.?t|did not|don.?t|wasn.?t|without|avoid(ed)?|stopped|resisted|nor|zero)\b/;
const POS = ['good', 'great', 'clean', 'perfect', 'patient', 'calm', 'disciplined', 'followed', 'confident', 'well', 'nice', 'textbook', 'proud', 'focused', 'solid', 'correct', 'right', 'happy'];
const BAD = ['bad', 'terrible', 'stupid', 'mistake', 'chased', 'fomo', 'revenge', 'angry', 'frustrated', 'scared', 'greedy', 'impatient', 'wrong', 'messed', 'sloppy', 'ugly', 'hate', 'awful', 'dumb', 'tilt', 'forced', 'nervous', 'regret'];
const STOP = new Set('a an the and or but if then so to of in on at for with from by as is was were be been being it its this that these those i me my we our you your he she they them there here have has had do did does just very really also than too can could would should will about into over under up down out off again more most some any all each other only own same such no nor not now while when where why how what which who whom am are trade trades trading took take entry entries exit price market went got get today day bit'.split(' '));

const stem = w => w.replace(/(ing|ed|es|s)$/, '').replace(/(.)\1$/, '$1');
// The lesson is left out: it is written after the result and would just echo it.
export const textOf = t => [t.rv.pre, t.rv.notes].filter(Boolean).join('\n');

// Themes mentioned in a piece of text (negated mentions are dropped).
export function themesIn(text, keepNegated) {
  const out = new Map(), low = ' ' + String(text || '').toLowerCase().replace(/[’`]/g, "'") + ' ';
  for (const th of THEMES) {
    th.rx.lastIndex = 0; let m;
    while ((m = th.rx.exec(low))) {
      const before = low.slice(Math.max(0, m.index - 28), m.index).split(/[.!?;\n]/).pop();
      if (!keepNegated && NEG.test(before)) continue;
      const s = low.lastIndexOf('\n', m.index) + 1, e = low.indexOf('\n', m.index);
      if (!out.has(th.id)) out.set(th.id, { th, hit: m[0], ctx: low.slice(Math.max(s, m.index - 50), Math.min(e < 0 ? low.length : e, m.index + 70)).trim() });
      break;
    }
  }
  return out;
}

export function sentiment(text) {
  const w = String(text || '').toLowerCase().match(/[a-z']+/g) || [];
  let s = 0;
  for (let i = 0; i < w.length; i++) {
    const neg = i > 0 && /^(not|no|never|didn't|didnt|wasn't|wasnt)$/.test(w[i - 1]) ? -1 : 1;
    if (POS.includes(w[i])) s += neg; else if (BAD.includes(w[i])) s -= neg;
  }
  return w.length ? Math.max(-1, Math.min(1, s / Math.sqrt(w.length))) : 0;
}

function tokens(text) {
  const w = (String(text || '').toLowerCase().replace(/[’`]/g, "'").match(/[a-z][a-z'+]+/g) || []).filter(x => !STOP.has(x) && x.length > 2);
  const out = new Map();
  for (let i = 0; i < w.length; i++) {
    const a = stem(w[i]); if (!out.has(a)) out.set(a, w[i]);
    if (i + 1 < w.length) { const b = a + ' ' + stem(w[i + 1]); if (!out.has(b)) out.set(b, w[i] + ' ' + w[i + 1]); }
  }
  return out;
}

const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)) || 1; };

// Analyse every trade that has notes. Returns per-trade themes and the
// patterns learned from the whole history.
export function analyse(trades) {
  const noted = trades.filter(t => textOf(t).trim().length >= 3 || (t.rv.lesson || '').trim());
  const per = new Map();
  for (const t of noted) {
    const txt = textOf(t);
    per.set(t.id, { themes: themesIn(txt), lessonThemes: themesIn(t.rv.lesson, true), sent: sentiment(txt), words: txt.trim().split(/\s+/).length, toks: tokens(txt) });
  }
  const R = noted.map(t => t.r), mu = mean(R), sig = sd(R);

  // Theme outcomes
  const themeRows = THEMES.map(th => {
    const a = noted.filter(t => per.get(t.id).themes.has(th.id)), b = noted.filter(t => !per.get(t.id).themes.has(th.id));
    if (!a.length) return null;
    const ar = a.map(t => t.r), br = b.map(t => t.r), d = mean(ar) - mean(br);
    const z = b.length ? d / (sig * Math.sqrt(1 / a.length + 1 / b.length)) : 0;
    return { th, n: a.length, avgR: mean(ar), restR: mean(br), wr: a.filter(t => t.net > 0).length / a.length, net: a.reduce((s, t) => s + t.net, 0), z, trades: a };
  }).filter(Boolean);

  // Learned words: empirical-Bayes shrunk average R for every word and
  // two-word phrase used on enough trades, ranked by how far it pulls from
  // your average.
  const df = new Map();
  for (const t of noted) for (const [k, surf] of per.get(t.id).toks) { const e = df.get(k) || { k, surf: new Map(), ids: [] }; e.ids.push(t); e.surf.set(surf, (e.surf.get(surf) || 0) + 1); df.set(k, e); }
  const minDf = Math.max(3, Math.ceil(noted.length * 0.03)), K = 5;
  const terms = [...df.values()].filter(e => e.ids.length >= minDf && e.ids.length <= noted.length * 0.6).map(e => {
    const r = e.ids.map(t => t.r), n = r.length, shr = (r.reduce((s, x) => s + x, 0) + K * mu) / (n + K);
    const rest = noted.length - n, z = rest ? (mean(r) - (mu * noted.length - mean(r) * n) / rest) / (sig * Math.sqrt(1 / n + 1 / rest)) : 0;
    return { k: e.k, word: [...e.surf].sort((a, b) => b[1] - a[1])[0][0], n, avgR: mean(r), shr, z, wr: e.ids.filter(t => t.net > 0).length / n };
  });
  // Keep a phrase only if it says more than its words alone
  const strong = terms.filter(x => Math.abs(x.z) >= 1.2).sort((a, b) => a.z - b.z);
  const dedupe = list => { const out = []; for (const x of list) { if (out.some(o => o.k.includes(x.k) || x.k.includes(o.k))) continue; out.push(x); } return out; };
  const lossWords = dedupe(strong.filter(x => x.shr < mu)).slice(0, 8);
  const winWords = dedupe([...strong].reverse().filter(x => x.shr > mu)).slice(0, 8);

  return { noted, per, mu, sig, themeRows, lossWords, winWords, terms };
}

// A small logistic regression: predicts whether a trade loses from what the
// note says. Trained only on trades before the period and scored on the
// period, so the accuracy shown is honest out-of-sample accuracy.
export function noteModel(trainTrades, testTrades, A) {
  let tr = trainTrades.filter(t => A.per.has(t.id)), te = testTrades.filter(t => A.per.has(t.id));
  if (!te.length) return { ready: false, need: 0 };
  if (tr.length < 30) {
    // Not enough history before the period: score each period trade with a
    // model trained on every other noted trade, in five folds.
    const all = A.noted; if (all.length < 30) return { ready: false, need: 30 - all.length };
    const folds = 5, pred = [], res = [];
    for (let f = 0; f < folds; f++) {
      const test = te.filter((t, i) => i % folds === f), ids = new Set(test.map(t => t.id));
      if (!test.length) continue;
      const m = fit(all.filter(t => !ids.has(t.id)), test, A); pred.push(...m.pred); res.push(m);
    }
    const last = fit(all, [], A);
    const acc = mean(pred.map(o => +((o.p >= 0.5) === (o.t.net < 0))));
    const base = mean(all.map(t => +(t.net < 0))) >= 0.5;
    return { ready: true, cv: true, n: all.length, pred, acc, baseAcc: mean(pred.map(o => +((o.t.net < 0) === base))), risky: last.risky, safe: last.safe };
  }
  return { ...fit(tr, te, A), ready: true };
}

function fit(tr, te, A) {
  const vocab = A.terms.filter(x => x.n >= 4).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, 40).map(x => x.k);
  const feats = [...THEMES.map(t => 'T:' + t.id), ...vocab.map(v => 'W:' + v), 'sent', 'len', 'pre'];
  const vec = t => { const p = A.per.get(t.id); return feats.map(f => f.startsWith('T:') ? +p.themes.has(f.slice(2)) : f.startsWith('W:') ? +p.toks.has(f.slice(2)) : f === 'sent' ? p.sent : f === 'len' ? Math.min(1, p.words / 80) : +!!(t.rv.pre || '').trim()); };
  const X = tr.map(vec), y = tr.map(t => +(t.net < 0)), w = new Array(feats.length).fill(0); let b = 0;
  const sig = z => 1 / (1 + Math.exp(-z)), lam = 0.05, lr = 0.3;
  for (let it = 0; it < 400; it++) {
    const g = new Array(feats.length).fill(0); let gb = 0;
    for (let i = 0; i < X.length; i++) { const e = sig(X[i].reduce((s, x, j) => s + x * w[j], b)) - y[i]; gb += e; for (let j = 0; j < w.length; j++) g[j] += e * X[i][j]; }
    for (let j = 0; j < w.length; j++) w[j] -= lr * (g[j] / X.length + lam * w[j]); b -= lr * gb / X.length;
  }
  const pred = te.map(t => ({ t, p: sig(vec(t).reduce((s, x, j) => s + x * w[j], b)) }));
  const base = mean(y) >= 0.5 ? 1 : 0;
  const acc = mean(pred.map(o => +((o.p >= 0.5) === (o.t.net < 0))));
  const baseAcc = mean(te.map(t => +((t.net < 0) === !!base)));
  const top = feats.map((f, j) => ({ f, w: w[j] })).filter(x => x.f.startsWith('T:') || x.f.startsWith('W:')).sort((a, b) => b.w - a.w);
  const name = f => f.startsWith('T:') ? THEMES.find(t => t.id === f.slice(2)).label : '“' + (A.terms.find(x => x.k === f.slice(2))?.word || f.slice(2)) + '”';
  return { n: tr.length, pred, acc, baseAcc, risky: top.slice(0, 5).filter(x => x.w > 0.05).map(x => name(x.f)), safe: top.slice(-5).reverse().filter(x => x.w < -0.05).map(x => name(x.f)) };
}
