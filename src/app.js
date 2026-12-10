import * as api from './store.js';
import { vReview } from './review.js';
import { vInsights } from './insights.js';

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const P2=n=>String(n).padStart(2,'0');
const r2=v=>Math.round(v*100)/100;
const DEF={risk:100,targetR:2,start:25000,lossLimit:0,maxTrades:0,
 inst:[{root:'MES',name:'Micro E-mini S&P 500',tick:0.25,pv:5,comm:1},{root:'MNQ',name:'Micro E-mini Nasdaq-100',tick:0.25,pv:2,comm:1},{root:'MGC',name:'Micro Gold',tick:0.1,pv:10,comm:1}],
 setups:['FTM','8:00 Reversal','9:30 Reversal','8:00 Continuation','9:30 Continuation','8:30 Reversal'],
 mistakes:['FOMO entry','Moved stop','Early exit','Oversized','Revenge trade','No setup','Ignored session plan'],
 emotions:['Calm','Confident','Anxious','Frustrated','Bored'],grades:['A+','A','B','C'],
 sessions:[{t:'00:00',n:'Asia'},{t:'02:00',n:'London'},{t:'08:30',n:'NY AM'},{t:'11:30',n:'NY Lunch'},{t:'13:30',n:'NY PM'},{t:'16:00',n:'After Hours'},{t:'18:00',n:'Asia'}]};
const S={fills:new Map(),months:{},reviews:{},days:{},cfg:null,rd:{},live:false};
let T=[],EQ=[],USER=null;const assets=true;
const LS={get(k,d){try{const v=localStorage.getItem('tj.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('tj.'+k,JSON.stringify(v))}catch(e){}}};
const UI={range:LS.get('range','all'),inst:LS.get('inst','All'),from:LS.get('from',''),to:LS.get('to',''),cal:null,status:'all',setup:'',preview:null,
 rvRange:LS.get('rvRange','lweek'),rvFrom:LS.get('rvFrom',''),rvTo:LS.get('rvTo',''),rvRules:new Set(LS.get('rvRules',[]))};
const C=()=>Object.assign({},DEF,S.cfg||{});
const M=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money=(v,sign)=>v==null||isNaN(v)?'–':(sign&&v>0?'+':'')+M.format(v);
const short=v=>{const a=Math.abs(v),s=v>0?'+':v<0?'-':'';return s+'$'+(a>=1000?(a/1000).toFixed(1)+'k':Math.round(a))};
const fR=v=>v==null||isNaN(v)?'–':(v>0?'+':'')+v.toFixed(2)+'R';
const pct=v=>v==null?'–':Math.round(v*100)+'%';
const cls=v=>v>0?'up':v<0?'dn':'';
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const secOf=ts=>{const m=ts.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+):(\d+)/);return m?Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6])/1000:0};
const dowOf=d=>new Date(d+'T00:00:00Z').getUTCDay();
const addD=(d,n)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+P2(d.getMonth()+1)+'-'+P2(d.getDate())};
const nice=d=>{const [y,m,dd]=d.split('-');return DOW[dowOf(d)]+', '+MON[m-1]+' '+(+dd)};
const tm=ts=>ts.slice(11,16);
const hold=s=>{const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return h?h+'h '+P2(m)+'m':m+'m '+P2(x)+'s'};
const rootOf=sym=>{const m=String(sym).match(/^(.+?)[FGHJKMNQUVXZ]\d{1,2}$/);return m?m[1]:sym};
const inst=root=>C().inst.find(i=>i.root===root)||{root,tick:0,pv:0,comm:0,unknown:true};
const dec=root=>{const t=inst(root).tick;return t?Math.max(0,(String(t).split('.')[1]||'').length):2};
const px=(v,root)=>v==null?'–':Number(v).toLocaleString('en-US',{minimumFractionDigits:dec(root),maximumFractionDigits:dec(root)});
const sessOf=ts=>{const t=tm(ts),ss=[...C().sessions].sort((a,b)=>a.t<b.t?-1:1);let n=ss.at(-1)?.n||'';for(const s of ss)if(t>=s.t)n=s.n;return n};

function build(){
 const g=new Map();
 for(const f of S.fills.values()){const long=f.bt<=f.st,id=long?f.b:f.s;let t=g.get(id);if(!t){t={id,sym:f.sym,root:rootOf(f.sym),long,fills:[]};g.set(id,t)}t.fills.push(f)}
 const out=[];
 for(const t of g.values()){
  const I=inst(t.root);let q=0,xv=0,gross=0,et='',xt='';const xs=new Set();
  for(const f of t.fills){q+=f.q;xv+=(t.long?f.sp:f.bp)*f.q;gross+=f.p;const e=t.long?f.bt:f.st,x=t.long?f.st:f.bt;if(!et||e<et)et=e;if(x>xt)xt=x;xs.add(t.long?f.s:f.b)}
  t.fills.sort((a,b)=>(t.long?a.st:a.bt)<(t.long?b.st:b.bt)?-1:1);
  Object.assign(t,{q,ep:t.long?t.fills[0].bp:t.fills[0].sp,xp:xv/q,gross:r2(gross),comm:r2(q*(+I.comm||0)),et,xt,exits:xs.size,date:et.slice(0,10)});
  t.pts=t.long?t.xp-t.ep:t.ep-t.xp;t.ticks=I.tick?t.pts/I.tick:null;t.net=r2(t.gross-t.comm);t.hold=secOf(xt)-secOf(et);t.dow=dowOf(t.date);t.sess=sessOf(et);
  const rv=S.reviews[t.id]||{};t.rv=rv;t.risk=+rv.risk>0?+rv.risk:+C().risk||0;t.r=t.risk?t.net/t.risk:0;
  const dy=S.days[t.date]||{};t.bias=rv.bias||dy.bias||'';t.htf=dy.htf||'';
  t.align=!t.bias?'':t.bias==='Neutral'?'Neutral':((t.bias==='Bullish')===t.long?'With bias':'Against bias');
  t.res=t.net>0?'Win':t.net<0?'Loss':'Breakeven';t.done=!!rv.done;out.push(t)}
 out.sort((a,b)=>a.et<b.et?-1:a.et>b.et?1:0);out.forEach((t,i)=>t.n=i+1);return out}

function stats(ts){let w=0,l=0,gw=0,gl=0,net=0,R=0,eq=0,pk=0,dd=0;const dm={};
 for(const t of ts){net+=t.net;R+=t.r;if(t.net>0){w++;gw+=t.net}else if(t.net<0){l++;gl+=t.net}eq+=t.net;pk=Math.max(pk,eq);dd=Math.min(dd,eq-pk);(dm[t.date]??=[]).push(t)}
 const days=Object.entries(dm).map(([d,a])=>({d,net:a.reduce((s,t)=>s+t.net,0),n:a.length}));const n=ts.length;
 return{n,w,l,gw,gl,net,R,dd,days,wr:w+l?w/(w+l):null,pf:gl?gw/-gl:null,exp:n?net/n:null,avgR:n?R/n:null,aw:w?gw/w:null,al:l?gl/l:null,
  best:days.reduce((a,b)=>!a||b.net>a.net?b:a,null),worst:days.reduce((a,b)=>!a||b.net<a.net?b:a,null)}}

function bounds(){const t=today(),r=UI.range;
 if(r==='week')return[addD(t,-((dowOf(t)+6)%7)),t];if(r==='month')return[t.slice(0,8)+'01',t];
 if(r==='lmonth'){const f=addD(t.slice(0,8)+'01',-1).slice(0,8)+'01';return[f,addD(t.slice(0,8)+'01',-1)]}
 if(r==='30')return[addD(t,-29),t];if(r==='ytd')return[t.slice(0,4)+'-01-01',t];if(r==='custom')return[UI.from||'0000',UI.to||'9999'];return['0000','9999']}
const filt=ts=>{const[a,b]=bounds();return ts.filter(t=>t.date>=a&&t.date<=b&&(UI.inst==='All'||t.root===UI.inst))};
const RL={all:'All time',week:'This week',month:'This month',lmonth:'Last month','30':'Last 30 days',ytd:'Year to date',custom:'Custom range'};

/* ---------- saving ---------- */
const Q={};let stT;
function status(s){const el=$('#savestate');el.textContent=s;clearTimeout(stT);if(s==='Saved')stT=setTimeout(()=>el.textContent='',2500)}
function save(path,data,delay=0){const q=Q[path]??={};q.data=data;clearTimeout(q.t);status('Saving…');q.t=setTimeout(()=>flush(path),delay)}
async function flush(path){const q=Q[path];if(q.busy)return;while(q.data){const d=q.data;q.data=null;q.busy=true;
 try{const i=path.indexOf('/');await api.put(path.slice(0,i),path.slice(i+1),d);status('Saved')}catch(e){console.warn(e);status('Couldn’t save')}q.busy=false}}
function edit(kind,id,patch,delay){const store=kind==='days'?S.days:S.reviews;const cur=Object.assign({},store[id]||{},patch);store[id]=cur;save(kind+'/'+id,cur,delay);T=build()}

/* ---------- dialogs ---------- */
function ask(title,msg,word){return new Promise(res=>{const d=$('#dlg'),i=$('#dlgi');$('#dlgt').textContent=title;$('#dlgm').textContent=msg;i.style.display=word?'block':'none';i.value='';i.placeholder=word?'Type '+word:'';
 const done=v=>{d.close();$('#dlgo').onclick=$('#dlgc').onclick=null;res(v)};$('#dlgo').onclick=()=>{if(word&&i.value.trim()!==word){i.focus();return}done(true)};$('#dlgc').onclick=()=>done(false);d.showModal()})}

/* ---------- views ---------- */
const filters=()=>`<div class="ctl">
<select data-ui="range" aria-label="Date range">${Object.entries(RL).map(([k,v])=>`<option value="${k}"${UI.range===k?' selected':''}>${v}</option>`).join('')}</select>
${UI.range==='custom'?`<input type="date" data-ui="from" value="${esc(UI.from)}" aria-label="From"><input type="date" data-ui="to" value="${esc(UI.to)}" aria-label="To">`:''}
<select data-ui="inst" aria-label="Instrument">${['All',...new Set([...C().inst.map(i=>i.root),...T.map(t=>t.root)])].map(r=>`<option${UI.inst===r?' selected':''} value="${esc(r)}">${r==='All'?'All instruments':esc(r)}</option>`).join('')}</select></div>`;

function groupBy(ts,fn,order){const m=new Map();for(const t of ts){for(const k of [].concat(fn(t))){const a=m.get(k)||[];a.push(t);m.set(k,a)}}
 let rows=[...m].map(([k,a])=>{const s=stats(a);return{k,n:s.n,wr:s.wr,net:s.net,avgR:s.avgR}});
 if(order)rows.sort((a,b)=>order.indexOf(a.k)-order.indexOf(b.k));else rows.sort((a,b)=>b.net-a.net);return rows}
function bk(title,rows,note){if(!rows.length)return`<div class="panel"><h3>${title}</h3><p class="muted">No trades yet.</p></div>`;const mx=Math.max(...rows.map(r=>Math.abs(r.net)),1);
 return`<div class="panel"><h3>${title}</h3>${note?`<p class="muted" style="margin:-6px 0 8px;font-size:13px">${note}</p>`:''}<table class="bk"><thead><tr><th></th><th>Trades</th><th>Win</th><th>Net</th><th>Avg R</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.k)}<div class="barc"><i style="left:0;width:${Math.abs(r.net)/mx*100}%;background:var(--${r.net>=0?'up':'dn'})"></i></div></td><td>${r.n}</td><td>${pct(r.wr)}</td><td class="${cls(r.net)}">${money(r.net)}</td><td>${fR(r.avgR)}</td></tr>`).join('')}</tbody></table></div>`}

function vDash(){const ft=filt(T),s=stats(ft),all=stats(T);EQ=ft;const cf=C();
 const need=ft.filter(t=>!t.done).length;
 const breaks=s.days.filter(d=>(cf.lossLimit>0&&d.net<=-cf.lossLimit)||(cf.maxTrades>0&&d.n>cf.maxTrades)).length;
 const k=(l,v,sm,c='')=>`<div class="kpi"><span>${l}</span><b class="${c}">${v}</b><small>${sm}</small></div>`;
 return`<section class="band wrap hero">
<div class="readout"><div><h1 class="${cls(s.net)}">${money(s.net,1)}</h1><p class="sub">${s.n} trade${s.n===1?'':'s'} · ${RL[UI.range]} · ${UI.inst==='All'?'all instruments':esc(UI.inst)}</p></div>
<div class="bal"><span class="muted">Account balance</span><b>${money(cf.start+all.net)}</b></div></div>
<div class="fig eq" id="eq"><svg role="img" aria-label="Equity curve"></svg></div>${filters()}</section>
<section class="band wrap" style="padding-top:0"><div class="kpis">
${k('Win rate',pct(s.wr),s.w+' W / '+s.l+' L')}${k('Profit factor',s.pf==null?'–':s.pf.toFixed(2),'Won '+money(s.gw)+' / lost '+money(-s.gl))}
${k('Expectancy',money(s.exp),'Per trade',cls(s.exp))}${k('Average R',fR(s.avgR),'Total '+fR(s.R),cls(s.avgR))}
${k('Max drawdown',money(s.dd),cf.start?(Math.abs(s.dd)/cf.start*100).toFixed(1)+'% of start':'',s.dd<0?'dn':'')}
${k('Avg win / loss',s.aw&&s.al?(s.aw/-s.al).toFixed(2):'–',money(s.aw)+' / '+money(s.al))}
${k('Best day',s.best?money(s.best.net,1):'–',s.best?nice(s.best.d):'',s.best?cls(s.best.net):'')}${k('Worst day',s.worst?money(s.worst.net,1):'–',s.worst?nice(s.worst.d):'',s.worst?cls(s.worst.net):'')}
${k('To review',need,'<a href="#trades" data-act="needrev">Open list</a>')}${k('Rule breaks',cf.lossLimit||cf.maxTrades?breaks:'–',cf.lossLimit||cf.maxTrades?'Days over your limits':'Set limits in Settings',breaks?'dn':'')}
</div></section>
<section class="band wrap" style="padding-top:0"><div class="two">${vCal(ft)}<div class="stack-gap">${vHist(ft)}${vHours(ft)}</div></div></section>
<section class="band wrap" style="padding-top:0"><div class="grid">
${bk('By setup',groupBy(ft,t=>t.rv.setup||'No setup'))}${bk('By session',groupBy(ft,t=>t.sess,cf.sessions.map(x=>x.n)))}
${bk('With or against bias',groupBy(ft.filter(t=>t.align),t=>t.align,['With bias','Against bias','Neutral']),'Trades where a bias was set')}
${bk('By instrument',groupBy(ft,t=>t.root))}${bk('By weekday',groupBy(ft,t=>DOW[t.dow],DOW))}
${bk('By direction',groupBy(ft,t=>t.long?'Long':'Short',['Long','Short']))}${bk('By grade',groupBy(ft.filter(t=>t.rv.grade),t=>t.rv.grade,cf.grades))}
${bk('Followed plan',groupBy(ft.filter(t=>t.rv.plan!=null),t=>t.rv.plan?'Yes':'No',['Yes','No']))}
${bk('By mistake',groupBy(ft.filter(t=>(t.rv.mistakes||[]).length),t=>t.rv.mistakes),'A trade with two mistakes counts in both rows')}
${bk('By emotion',groupBy(ft.filter(t=>t.rv.emotion),t=>t.rv.emotion))}</div></section>`}

function vCal(ft){const months=[...new Set(ft.map(t=>t.date.slice(0,7)))].sort();let m=UI.cal&&months.includes(UI.cal)?UI.cal:months.at(-1)||today().slice(0,7);UI.cal=m;
 const i=months.indexOf(m),dm={};for(const t of ft)if(t.date.startsWith(m)){(dm[t.date]??={net:0,n:0});dm[t.date].net+=t.net;dm[t.date].n++}
 const tot=Object.values(dm).reduce((a,b)=>a+b.net,0),first=m+'-01',lead=dowOf(first),cf=C();let cells='';
 const mx=Math.max(1,...Object.values(dm).map(d=>Math.abs(d.net)));
 for(let k=0;k<lead;k++)cells+='<div class="c x"></div>';
 for(let d=first;d.startsWith(m);d=addD(d,1)){const v=dm[d];
  if(!v){cells+=`<div class="c"><span>${+d.slice(8)}</span></div>`;continue}
  const flag=(cf.lossLimit>0&&v.net<=-cf.lossLimit)||(cf.maxTrades>0&&v.n>cf.maxTrades);
  const bg=`color-mix(in srgb,var(--${v.net>=0?'up':'dn'}) ${Math.round(12+38*Math.abs(v.net)/mx)}%,var(--field))`;
  cells+=`<a href="#day-${d}" style="background:${bg}" aria-label="${nice(d)} ${money(v.net)}"><span>${+d.slice(8)}${flag?' <span class="flag" title="Over your limits">!</span>':''}</span><b>${short(v.net)}</b><small>${v.n} trade${v.n>1?'s':''}</small></a>`}
 const [y,mm]=m.split('-');
 return`<div class="panel"><div class="calhead"><h2>${MON[mm-1]} ${y} <span class="${cls(tot)}" style="font-size:16px">${money(tot,1)}</span></h2>
<button class="btn" data-act="cal" data-v="${esc(months[i-1]||'')}" ${i>0?'':'disabled'} aria-label="Previous month">‹</button><button class="btn" data-act="cal" data-v="${esc(months[i+1]||'')}" ${i>=0&&i<months.length-1?'':'disabled'} aria-label="Next month">›</button></div>
<div class="cal">${DOW.map(d=>`<div class="h">${d}</div>`).join('')}${cells}</div></div>`}

function vHist(ft){const B=[['≤ -1.5R',-1e9,-1.5],['-1.5 to -0.5',-1.5,-.5],['-0.5 to 0.5',-.5,.5],['0.5 to 1.5',.5,1.5],['1.5 to 2.5',1.5,2.5],['≥ 2.5R',2.5,1e9]];
 const c=B.map(b=>ft.filter(t=>t.r>b[1]&&t.r<=b[2]).length),mx=Math.max(1,...c);
 return`<div class="panel"><h3>R-multiple distribution</h3><div class="hist">${B.map((b,i)=>`<div><b>${c[i]}</b><i style="height:${c[i]/mx*100}%;background:var(--${b[2]<=-.5?'dn':b[1]>=.5?'up':'mute'})"></i><span>${b[0]}</span></div>`).join('')}</div></div>`}
function vHours(ft){const rows=groupBy(ft,t=>t.et.slice(11,13)+':00').sort((a,b)=>a.k<b.k?-1:1);const mx=Math.max(1,...rows.map(r=>Math.abs(r.net)));
 return`<div class="panel"><h3>P&amp;L by entry hour</h3>${rows.length?`<table class="bk"><tbody>${rows.map(r=>`<tr><td style="width:56px">${r.k}</td><td style="width:100%"><div class="barc" style="height:10px;margin:0"><i style="left:0;width:${Math.abs(r.net)/mx*100}%;background:var(--${r.net>=0?'up':'dn'})"></i></div></td><td class="${cls(r.net)}">${money(r.net)}</td><td class="muted">${r.n}</td></tr>`).join('')}</tbody></table>`:'<p class="muted">No trades yet.</p>'}</div>`}

function drawEq(){const el=$('#eq');if(!el)return;const svg=el.querySelector('svg'),W=el.clientWidth,H=el.clientHeight;if(!W)return;
 if(!EQ.length){svg.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="currentColor" opacity=".6">No trades in this range. Import a Tradovate CSV to start.</text>`;return}
 let c=0;const pts=[0,...EQ.map(t=>c+=t.net)],mn=Math.min(0,...pts),mx=Math.max(0,...pts),sm=W<520,pl=sm?6:64,pr=sm?60:90,pt=20,pb=26;
 const x=i=>pl+(W-pl-pr)*i/Math.max(1,pts.length-1),y=v=>pt+(H-pt-pb)*(mx===mn?.5:(mx-v)/(mx-mn));
 const line=pts.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+','+y(v).toFixed(1)).join('');let g='';
 const step=niceStep((mx-mn)/4);if(!sm)for(let v=Math.ceil(mn/step)*step;v<=mx;v+=step)g+=`<line x1="${pl}" x2="${W-pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pl-8}" y="${y(v)+4}" text-anchor="end" font-size="12" fill="var(--mute)">${esc(short(v).replace('+',''))}</text>`;
 const lx=x(pts.length-1),ly=y(pts.at(-1)),lc=pts.at(-1)>=0?'var(--up)':'var(--dn)';
 svg.innerHTML=`<defs><linearGradient id="eg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${lc}" stop-opacity=".22"/><stop offset="1" stop-color="${lc}" stop-opacity="0"/></linearGradient></defs>${g}
<line x1="${pl}" x2="${W-pr}" y1="${y(0)}" y2="${y(0)}" stroke="var(--mute)" stroke-dasharray="3 4"/>
<path d="${line}L${lx},${y(0)}L${x(0)},${y(0)}Z" fill="url(#eg)"/><path d="${line}" fill="none" stroke="${lc}" stroke-width="2.2" stroke-linejoin="round"/>
<line x1="${lx}" x2="${lx}" y1="${pt}" y2="${H-pb}" stroke="var(--acc)" stroke-width="1.5"/><circle cx="${lx}" cy="${ly}" r="5" fill="var(--acc)"/>
<text x="${lx+8}" y="${Math.max(pt+12,Math.min(H-pb-4,ly+4))}" font-size="13" font-weight="600" fill="var(--acc)">${esc(short(pts.at(-1)))}</text>
<text x="${x(0)}" y="${H-8}" font-size="12" fill="var(--mute)">${esc(nice(EQ[0].date))}</text><text x="${W-pr}" y="${H-8}" text-anchor="end" font-size="12" fill="var(--mute)">${esc(nice(EQ.at(-1).date))}</text>`}
const niceStep=v=>{if(v<=0)return 100;const p=10**Math.floor(Math.log10(v)),n=v/p;return(n<1.5?1:n<3?2:n<7?5:10)*p};
const roEq=new ResizeObserver(()=>drawEq());

function tradeRows(ts){return`<div class="scroll"><table class="tbl stack"><thead><tr><th>#</th><th>Entry</th><th>Instrument</th><th>Side</th><th>Setup</th><th class="num">Net</th><th class="num">R</th><th>Review</th></tr></thead><tbody>
${ts.map(t=>`<tr data-go="trade-${esc(t.id)}"><td class="muted">${t.n}</td><td class="nw">${esc(DOW[t.dow])} ${esc(t.date.slice(5).replace('-','/'))} ${esc(tm(t.et))} <span class="muted">${esc(t.sess)}</span></td><td>${esc(t.root)} <span class="muted">×${t.q}</span></td><td><span class="pill ${t.long?'long':'short'}">${t.long?'Long':'Short'}</span></td><td>${esc(t.rv.setup||'–')}</td><td class="num ${cls(t.net)}">${money(t.net)}</td><td class="num ${cls(t.r)}">${fR(t.r)}</td><td class="nw"><span class="dot${t.done?' on':''}"></span>${t.done?'Done':'To do'}${(t.rv.shots||[]).length?` <span class="muted">· ${(t.rv.shots||[]).length} img</span>`:''}</td></tr>`).join('')}</tbody></table></div>`}

function vTrades(){let ft=filt(T);const need=ft.filter(t=>!t.done).length;
 if(UI.status==='todo')ft=ft.filter(t=>!t.done);if(UI.status==='done')ft=ft.filter(t=>t.done);if(UI.setup)ft=ft.filter(t=>(t.rv.setup||'No setup')===UI.setup);
 const s=stats(ft);const seg=(v,l)=>`<button data-act="status" data-v="${v}" aria-pressed="${UI.status===v}">${l}</button>`;
 return`<section class="band wrap"><div class="thead"><h1>Trades</h1><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><p class="muted" style="margin:0">${s.n} shown · <span class="${cls(s.net)}">${money(s.net,1)}</span> · ${pct(s.wr)} win rate</p><a class="btn acc" href="#new-trade" style="display:inline-flex;align-items:center;text-decoration:none">+ Add trade</a></div></div>
${filters()}<div class="ctl"><div class="seg">${seg('all','All')}${seg('todo','To review ('+need+')')}${seg('done','Reviewed')}</div>
<select data-ui="setup" aria-label="Setup"><option value="">All setups</option>${[...C().setups,'No setup'].map(x=>`<option${UI.setup===x?' selected':''}>${esc(x)}</option>`).join('')}</select></div>
<div class="panel" style="margin-top:14px;padding:6px 8px">${ft.length?tradeRows([...ft].reverse()):`<div class="empty">${T.length?'No trades match these filters.':'No trades yet. <a href="#import">Import a Tradovate CSV</a> to start.'}</div>`}</div></section>`}

const chips=(kind,id,f,opts,cur,multi,extra=x=>'')=>`<div class="chips">${opts.map(o=>{const on=multi?(cur||[]).includes(o):cur===o;return`<button class="chip ${extra(o)}" data-act="chip" data-k="${kind}" data-id="${esc(id)}" data-f="${f}" data-v="${esc(o)}"${multi?' data-multi="1"':''} aria-pressed="${on}">${esc(o)}</button>`}).join('')}</div>`;
const biasCls=o=>o==='Bullish'?'bull':o==='Bearish'?'bear':'';
const ta=(kind,id,f,v,ph)=>`<textarea class="field" data-k="${kind}" data-id="${esc(id)}" data-f="${f}" placeholder="${esc(ph)}">${esc(v||'')}</textarea>`;
const shotGrid=(kind,id,shots)=>`<div class="shots">${(shots||[]).map((s,i)=>`<div class="shot"><img data-sid="${esc(s.id)}" alt="${esc(s.label||'Screenshot')}" loading="lazy" data-act="lb" data-k="${kind}" data-id="${esc(id)}" data-i="${i}"><div class="row"><select data-act="shotlabel" data-k="${kind}" data-id="${esc(id)}" data-i="${i}" aria-label="Label">${['Entry','Exit','HTF','Setup','Other'].map(l=>`<option${s.label===l?' selected':''}>${l}</option>`).join('')}</select><button class="btn danger" data-act="shotdel" data-k="${kind}" data-id="${esc(id)}" data-i="${i}">Delete</button></div></div>`).join('')}</div>
<div class="drop" data-drop="${kind}" data-id="${esc(id)}">${assets?`Drop images here, paste a screenshot, or <label>choose files<input type="file" accept="image/*" multiple hidden data-up="${kind}" data-id="${esc(id)}"></label>`:'Screenshot uploads need edit access to this journal.'}</div>`;

function dayCard(d){const dy=S.days[d]||{},cf=C();return`<div class="panel"><h2>Day plan · ${esc(nice(d))}</h2>
<span class="lbl">HTF bias</span>${chips('days',d,'htf',['Bullish','Bearish','Neutral'],dy.htf,0,biasCls)}
<span class="lbl">Daily bias <span class="muted">(applies to every trade this day)</span></span>${chips('days',d,'bias',['Bullish','Bearish','Neutral'],dy.bias,0,biasCls)}
<span class="lbl">Key levels and narrative</span>${ta('days',d,'levels',dy.levels,'HTF EQ, order blocks, liquidity targets…')}
<span class="lbl">Post-session notes</span>${ta('days',d,'post',dy.post,'How did the day go against the plan?')}</div>`}

function vDay(d){const ts=T.filter(t=>t.date===d),s=stats(ts),dy=S.days[d]||{};
 return`<section class="band wrap stack-gap"><div class="thead"><div><a href="#dashboard" class="muted">← Dashboard</a><h1 style="margin-top:6px">${esc(nice(d))}</h1></div><div style="text-align:right"><b class="${cls(s.net)}" style="font-size:28px">${money(s.net,1)}</b><div class="muted">${s.n} trade${s.n===1?'':'s'} · ${fR(s.R)}</div></div></div>
<div class="two">${dayCard(d)}<div class="panel"><h2>Day charts</h2><p class="muted" style="margin:-4px 0 10px;font-size:14px">HTF and pre-market screenshots for the whole day.</p>${shotGrid('days',d,dy.shots)}</div></div>
<div class="panel" style="padding:6px 8px">${ts.length?tradeRows(ts):'<div class="empty">No trades this day.</div>'}</div></section>`}

function vTrade(id){const i=T.findIndex(t=>t.id===id);if(i<0)return`<section class="band wrap"><div class="empty">This trade isn’t in the journal. <a href="#trades">Back to trades</a></div></section>`;
 const t=T[i],rv=t.rv,cf=C(),pv=T[i-1],nx=T[i+1],dy=S.days[t.date]||{};
 const f=(l,v,c='')=>`<div><span>${l}</span><b class="${c}">${v}</b></div>`;
 return`<section class="band wrap stack-gap"><div class="thead"><div><a href="#trades" class="muted">← Trades</a> · <a href="#day-${t.date}" class="muted">${esc(nice(t.date))}</a>
<h1 style="margin-top:6px">#${t.n} ${esc(t.root)} <span class="pill ${t.long?'long':'short'}" style="font-size:16px;vertical-align:middle">${t.long?'Long':'Short'} ×${t.q}</span></h1></div>
<div style="display:flex;gap:8px"><button class="btn" data-act="go" data-v="${pv?'trade-'+esc(pv.id):''}" ${pv?'':'disabled'}>‹ Prev</button><button class="btn" data-act="go" data-v="${nx?'trade-'+esc(nx.id):''}" ${nx?'':'disabled'}>Next ›</button></div></div>
<div class="panel"><div style="display:flex;flex-wrap:wrap;gap:8px 24px;align-items:baseline"><b class="${cls(t.net)}" style="font-size:36px">${money(t.net,1)}</b><b class="${cls(t.r)}" style="font-size:22px">${fR(t.r)}</b><span class="muted">${esc(t.sess)} · ${esc(tm(t.et))} → ${esc(tm(t.xt))}</span></div>
<div class="facts">${f('Entry',px(t.ep,t.root))}${f('Avg exit',px(t.xp,t.root))}${f('Points',(t.pts>0?'+':'')+px(t.pts,t.root),cls(t.pts))}${f('Ticks',t.ticks==null?'–':(t.ticks>0?'+':'')+t.ticks.toFixed(1))}
${f('Gross',money(t.gross),cls(t.gross))}${f('Commission',money(t.comm))}${f('Hold',hold(t.hold))}${f('Exits',t.exits)}${f('Risk',money(t.risk)+(+rv.risk>0?' (custom)':''))}</div>
<details style="margin-top:12px"><summary class="muted" style="cursor:pointer;min-height:32px">Fills</summary><div class="scroll"><table class="tbl"><thead><tr><th>Qty</th><th>Buy</th><th>Sell</th><th>Bought</th><th>Sold</th><th class="num">P&amp;L</th></tr></thead><tbody>${t.fills.map(x=>`<tr><td>${x.q}</td><td>${px(x.bp,t.root)}</td><td>${px(x.sp,t.root)}</td><td class="nw">${esc(tm(x.bt))}</td><td class="nw">${esc(tm(x.st))}</td><td class="num ${cls(x.p)}">${money(x.p)}</td></tr>`).join('')}</tbody></table></div></details></div>
<div class="two"><div class="panel"><h2>Bias</h2>
<span class="lbl">HTF bias for the day</span>${chips('days',t.date,'htf',['Bullish','Bearish','Neutral'],dy.htf,0,biasCls)}
<span class="lbl">Daily bias <span class="muted">(shared by all trades on ${esc(nice(t.date))})</span></span>${chips('days',t.date,'bias',['Bullish','Bearish','Neutral'],dy.bias,0,biasCls)}
<span class="lbl">Bias for this trade, if it changed during the day</span>${chips('reviews',t.id,'bias',['Bullish','Bearish','Neutral'],rv.bias,0,biasCls)}
<p style="margin:14px 0 0">${t.align?`<span class="align ${t.align==='With bias'?'w':t.align==='Against bias'?'a':''}">${esc(t.align)}</span>`:'<span class="muted">Set a bias to see whether this trade went with it.</span>'}</p></div>
<div class="panel"><h2>Execution</h2><span class="lbl">Setup</span><select class="field" data-act="sel" data-k="reviews" data-id="${esc(t.id)}" data-f="setup"><option value="">Choose a setup</option>${cf.setups.map(x=>`<option${rv.setup===x?' selected':''}>${esc(x)}</option>`).join('')}</select>
<span class="lbl">Grade</span>${chips('reviews',t.id,'grade',cf.grades,rv.grade)}
<span class="lbl">Followed plan</span>${chips('reviews',t.id,'plan',['Yes','No'],rv.plan==null?null:rv.plan?'Yes':'No')}
<span class="lbl">Mistakes</span>${chips('reviews',t.id,'mistakes',cf.mistakes,rv.mistakes,1)}
<span class="lbl">Emotion</span>${chips('reviews',t.id,'emotion',cf.emotions,rv.emotion)}
<span class="lbl">Risk for this trade ($), if not your usual ${money(cf.risk)}</span><input class="field" type="number" inputmode="decimal" min="0" step="1" data-k="reviews" data-id="${esc(t.id)}" data-f="risk" data-num="1" value="${esc(rv.risk||'')}" placeholder="${esc(cf.risk)}"></div></div>
<div class="panel"><h2>Notes</h2><div class="two"><div><span class="lbl">Pre-trade plan</span>${ta('reviews',t.id,'pre',rv.pre,'What were you waiting for, where was the stop and target?')}</div>
<div><span class="lbl">Post-trade notes</span>${ta('reviews',t.id,'notes',rv.notes,'What happened and how you managed it')}</div></div>
<span class="lbl">Lesson</span>${ta('reviews',t.id,'lesson',rv.lesson,'One thing to repeat or change')}</div>
<div class="panel"><h2>Screenshots</h2>${shotGrid('reviews',t.id,rv.shots)}</div>
<div class="panel" style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between">
<label class="toggle"><input type="checkbox" data-act="done" data-id="${esc(t.id)}" ${t.done?'checked':''}> Review complete</label>
<div style="display:flex;gap:8px;flex-wrap:wrap">${nx?`<button class="btn pri" data-act="go" data-v="trade-${esc(nx.id)}">Next trade ›</button>`:''}${t.id.startsWith('M')?`<a class="btn" href="#edit-${esc(t.id)}" style="display:inline-flex;align-items:center;text-decoration:none">Edit trade</a>`:''}<button class="btn danger" data-act="deltrade" data-id="${esc(t.id)}">Delete trade</button></div></div></section>`}

function vImport(){const p=UI.preview;
 return`<section class="band wrap stack-gap"><div class="thead"><h1>Import trades</h1><a class="btn" href="#new-trade" style="display:inline-flex;align-items:center;text-decoration:none">+ Add a trade by hand</a></div>
<div class="panel"><h2>Tradovate performance CSV</h2><p class="muted" style="margin:4px 0 0">Use the Performance export from Tradovate, the same file you used to paste into the RAW_Fills tab. Fills already in the journal are skipped, so importing the same file twice is safe.</p>
<div class="drop" data-drop="csv">Drop the CSV here or <label>choose a file<input type="file" accept=".csv,text/csv" hidden data-csv="1"></label></div>
${p?(p.err?`<p class="dn" style="margin-top:12px">${esc(p.err)}</p>`:`<div style="margin-top:14px"><p><b>${p.add.length}</b> new fill${p.add.length===1?'':'s'} from ${esc(nice(p.from))} to ${esc(nice(p.to))}${p.dup?`, ${p.dup} already in the journal`:''}.</p>
${p.unk.length?`<p class="dn">Not set up in Settings: ${esc(p.unk.join(', '))}. These trades import with $0 commission and no tick size until you add them.</p>`:''}
<button class="btn acc" data-act="doimport" ${p.add.length?'':'disabled'}>Import ${p.add.length} fill${p.add.length===1?'':'s'}</button> <button class="btn" data-act="cancelimport">Cancel</button></div>`):''}</div>
<div class="panel"><h2>Back up and restore</h2><p class="muted" style="margin:4px 0 12px">Download your trades for a spreadsheet, or a full backup you can restore later. A backup copied from the Claude version of this journal restores here too.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="dlcsv">Download trades (CSV)</button><button class="btn" data-act="dljson">Download full backup</button><label class="btn" style="display:inline-flex;align-items:center">Restore from file<input type="file" accept=".json,application/json" hidden data-restore="1"></label></div>
<details style="margin-top:12px"><summary class="muted" style="cursor:pointer;min-height:32px">Paste a backup instead</summary><textarea class="field" id="bk" placeholder="Paste the backup JSON here"></textarea><button class="btn" data-act="restorepaste" style="margin-top:8px">Restore pasted backup</button></details></div>
<div class="panel"><h2>Remove fills</h2><p class="muted" style="margin:4px 0 12px">Deletes every imported fill. Your notes, bias and screenshots stay, and come back if you re-import the same trades.</p><button class="btn danger" data-act="clearfills" ${S.fills.size?'':'disabled'}>Delete all ${S.fills.size} fills</button></div></section>`}

function vSettings(){const c=C(),n=(f,l,v,h='')=>`<label><span class="lbl">${l}</span><input class="field" type="number" inputmode="decimal" step="any" name="${f}" value="${esc(v||'')}" placeholder="${h}"></label>`;
 const area=(f,l,v)=>`<label><span class="lbl">${l} <span class="muted">(one per line)</span></span><textarea class="field" name="${f}" rows="7">${esc(v)}</textarea></label>`;
 return`<section class="band wrap stack-gap"><h1>Settings</h1><form id="setf" class="stack-gap">
<div class="panel"><h2>Risk and account</h2><div class="grid" style="gap:0 14px">${n('risk','Fixed risk per trade ($)',c.risk)}${n('targetR','Target per trade (R)',c.targetR)}${n('start','Starting balance ($)',c.start)}${n('lossLimit','Daily loss limit ($)',c.lossLimit,'Off')}${n('maxTrades','Max trades per day',c.maxTrades,'Off')}</div></div>
<div class="panel"><h2>Instruments</h2><div class="scroll"><table class="tbl" id="insts"><thead><tr><th>Root</th><th>Name</th><th>Tick size</th><th>Point value ($)</th><th>Commission per contract, round trip ($)</th><th></th></tr></thead><tbody>
${c.inst.map(i=>instRow(i)).join('')}</tbody></table></div><button type="button" class="btn" data-act="addinst" style="margin-top:10px">Add instrument</button></div>
<div class="panel"><h2>Lists</h2><div class="grid" style="gap:0 14px">${area('setups','Setups',c.setups.join('\n'))}${area('mistakes','Mistakes',c.mistakes.join('\n'))}${area('emotions','Emotions',c.emotions.join('\n'))}${area('grades','Grades',c.grades.join('\n'))}
${area('sessions','Session start times, ET (HH:MM Name)',c.sessions.map(s=>s.t+' '+s.n).join('\n'))}</div></div>
<div style="display:flex;gap:10px;align-items:center"><button class="btn pri" type="submit">Save settings</button><span class="muted" id="setmsg"></span></div></form>
<div class="panel"><h2>Account</h2><p class="muted" style="margin:4px 0 12px">Signed in as ${esc(USER?.email||'')}</p><button class="btn" data-act="signout">Sign out</button></div></section>`}
const instRow=i=>`<tr><td><input class="field" name="root" value="${esc(i.root)}" style="width:80px"></td><td><input class="field" name="name" value="${esc(i.name||'')}"></td><td><input class="field" name="tick" type="number" step="any" value="${esc(i.tick)}" style="width:90px"></td><td><input class="field" name="pv" type="number" step="any" value="${esc(i.pv)}" style="width:100px"></td><td><input class="field" name="comm" type="number" step="any" value="${esc(i.comm)}" style="width:100px"></td><td><button type="button" class="btn danger" data-act="delinst" aria-label="Remove">×</button></td></tr>`;

/* ---------- manual trade entry ---------- */
const nowLocal=()=>{const d=new Date();return today()+'T'+P2(d.getHours())+':'+P2(d.getMinutes())};
const exitRow=(x={})=>`<div class="xrow">
<label><span class="lbl">Qty</span><input class="field" name="xq" type="number" min="1" step="1" inputmode="numeric" value="${esc(x.q||'')}" required></label>
<label><span class="lbl">Exit price</span><input class="field" name="xp" type="number" step="any" inputmode="decimal" value="${esc(x.p??'')}" required></label>
<label><span class="lbl">Exit time</span><input class="field" name="xt" type="datetime-local" step="1" value="${esc(x.t||'')}" required></label>
<button type="button" class="btn danger" data-act="delexit" aria-label="Remove exit">×</button></div>`;
function vEntry(id){let t=null;if(id){t=T.find(x=>x.id===id);if(!t||!id.startsWith('M'))return`<section class="band wrap"><div class="empty">Only trades added by hand can be edited here. <a href="#trades">Back to trades</a></div></section>`}
 const c=C(),roots=c.inst.map(i=>i.root);const et=t?t.et.slice(0,19):nowLocal();
 const exits=t?t.fills.map(f=>({q:f.q,p:t.long?f.sp:f.bp,t:(t.long?f.st:f.bt).slice(0,19)})):[{t:''}];
 return`<section class="band wrap stack-gap"><div><a href="${t?'#trade-'+esc(t.id):'#trades'}" class="muted">← ${t?'Back to trade':'Trades'}</a><h1 style="margin-top:6px">${t?'Edit trade':'Add a trade'}</h1></div>
<form id="entryf" class="panel" data-id="${esc(id||'')}" novalidate>
<div class="grid" style="gap:0 14px;grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr))">
<label><span class="lbl">Instrument</span><select class="field" name="root">${roots.map(r=>`<option${t&&t.root===r?' selected':''}>${esc(r)}</option>`).join('')}</select></label>
<label><span class="lbl">Contract month <span class="muted">(optional, e.g. Z6)</span></span><input class="field" name="mon" maxlength="3" value="${esc(t?t.sym.slice(t.root.length):'')}" autocapitalize="characters"></label>
<div><span class="lbl">Direction</span><div class="seg" style="display:flex"><button type="button" data-act="dir" data-v="Long" aria-pressed="${!t||t.long}" style="flex:1">Long</button><button type="button" data-act="dir" data-v="Short" aria-pressed="${!!t&&!t.long}" style="flex:1">Short</button></div><input type="hidden" name="dir" value="${!t||t.long?'Long':'Short'}"></div>
<label><span class="lbl">Entry price</span><input class="field" name="ep" type="number" step="any" inputmode="decimal" value="${esc(t?t.ep:'')}" required></label>
<label><span class="lbl">Entry time (ET)</span><input class="field" name="et" type="datetime-local" step="1" value="${esc(et)}" required></label></div>
<h3 style="margin-top:20px">Exits</h3><p class="muted" style="margin:4px 0 0;font-size:14px">Add a row for each partial exit. Total contracts come from these rows.</p>
<div id="exits">${exits.map(exitRow).join('')}</div>
<button type="button" class="btn" data-act="addexit" style="margin-top:10px">+ Add exit</button>
<div id="entryprev" class="muted" style="margin-top:16px;font-size:15px"></div>
<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><button class="btn pri" type="submit">${t?'Save changes':'Add trade'}</button><a class="btn" href="${t?'#trade-'+esc(t.id):'#trades'}" style="display:inline-flex;align-items:center;text-decoration:none">Cancel</a></div>
<p id="entrymsg" class="dn" style="margin:12px 0 0"></p></form></section>`}
function readEntry(f){const g=n=>f.querySelector(`[name=${n}]`).value.trim(),root=g('root'),I=inst(root),long=g('dir')==='Long',ep=+g('ep');
 const sec=v=>v.length===16?v+':00':v;const et=sec(g('et'));
 const xs=[...f.querySelectorAll('.xrow')].map(r=>({q:+r.querySelector('[name=xq]').value,p:+r.querySelector('[name=xp]').value,t:sec(r.querySelector('[name=xt]').value)}));
 let err='';if(!g('ep')||!ep)err='Enter the entry price.';else if(!g('et'))err='Enter the entry time.';else if(!xs.length)err='Add at least one exit.';
 else if(xs.some(x=>!(x.q>0)||!x.p||!x.t))err='Fill in contracts, price and time for every exit.';else if(xs.some(x=>x.t<=et))err='Each exit time must be after the entry time.';
 else if(!I.pv)err='Set a point value for '+root+' in Settings first.';
 const pnl=xs.reduce((a,x)=>a+(long?x.p-ep:ep-x.p)*x.q*(+I.pv||0),0),q=xs.reduce((a,x)=>a+x.q,0);
 return{err,root,long,ep,et,xs,pnl:r2(pnl),q,sym:root+g('mon').toUpperCase(),comm:r2(q*(+I.comm||0))}}
function entryPreview(){const f=$('#entryf');if(!f)return;const e=readEntry(f),el=$('#entryprev');
 el.innerHTML=e.q&&e.ep&&e.xs.every(x=>x.p)?`${e.q} contract${e.q>1?'s':''} · gross <b class="${cls(e.pnl)}">${money(e.pnl,1)}</b> · net after commission <b class="${cls(e.pnl-e.comm)}">${money(e.pnl-e.comm,1)}</b>`:''}
async function saveEntry(f){const e=readEntry(f),msg=$('#entrymsg');if(e.err){msg.textContent=e.err;return}msg.textContent='';
 const old=f.dataset.id,id=old||'M'+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,5).toUpperCase(),I=inst(e.root);
 const rows=e.xs.map((x,i)=>{const xid=id+'-X'+(i+1),p=r2((e.long?x.p-e.ep:e.ep-x.p)*x.q*I.pv);
  return e.long?{sym:e.sym,b:id,s:xid,q:x.q,bp:e.ep,sp:x.p,p,bt:e.et,st:x.t}:{sym:e.sym,b:xid,s:id,q:x.q,bp:x.p,sp:e.ep,p,bt:x.t,st:e.et}});
 status('Saving…');try{if(old){const t=T.find(x=>x.id===old);if(t)await api.deleteFills(new Set(t.fills.map(x=>x.b+'-'+x.s)))}
  await api.insertFills(rows);await reload();status('Saved');location.hash='trade-'+id}catch(err){console.warn(err);status('Couldn’t save');msg.textContent='Couldn’t save: '+(err.message||err)}}

/* ---------- render ---------- */
let pendingRender=false;
function busy(){const a=document.activeElement;return a&&$('#main').contains(a)&&(a.tagName==='TEXTAREA'||(a.tagName==='INPUT'&&a.type!=='checkbox'&&a.type!=='file'))}
function changed(){T=build();if(busy()){pendingRender=true;return}render(true)}
// Grow note boxes to fit their text so notes read without inner scrolling
function fit(t){t.style.height='auto';t.style.height=(t.scrollHeight+2)+'px'}
function fitAll(){requestAnimationFrame(()=>document.querySelectorAll('textarea.field').forEach(t=>{if(t.offsetParent)fit(t)}))}
addEventListener('resize',()=>fitAll());
document.addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS')fitAll()},true);
function render(keep){const h=location.hash.slice(1)||'dashboard';const v=h.startsWith('trade-')||h==='new-trade'||h.startsWith('edit-')?'trades':h.startsWith('day-')?'dashboard':h;
 for(const a of document.querySelectorAll('#nav a'))a.toggleAttribute('aria-current',a.getAttribute('href')==='#'+v);
 if(!S.rd.f||!S.rd.r)return;const y=window.scrollY;let html;
 if(h.startsWith('trade-'))html=vTrade(h.slice(6));else if(h==='new-trade')html=vEntry();else if(h.startsWith('edit-'))html=vEntry(h.slice(5));else if(h.startsWith('day-'))html=vDay(h.slice(4));
 else if(h==='trades')html=vTrades();else if(h==='review')html=vReview({T,C,UI,S,esc,money,fR,pct,cls,nice,stats,today,addD,dowOf,DOW,secOf,hold,tm});else if(h==='insights')html=vInsights({T,C,UI,S,esc,money,fR,pct,cls,nice,stats,today,addD,dowOf,DOW,secOf,hold,tm});else if(h==='import')html=vImport();else if(h==='settings')html=vSettings();else html=vDash();
 $('#main').innerHTML=html;hydrate();fitAll();entryPreview();roEq.disconnect();if($('#eq')){roEq.observe($('#eq'));drawEq()}
 if(keep)window.scrollTo(0,y)}
addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});
$('#main').addEventListener('focusout',()=>setTimeout(()=>{if(pendingRender&&!busy()){pendingRender=false;render(true)}},150));

/* ---------- events ---------- */
const main=$('#main');
main.addEventListener('click',async e=>{const el=e.target.closest('[data-act],[data-go]');if(!el)return;
 if(el.dataset.go&&!el.dataset.act){location.hash=el.dataset.go;return}
 const a=el.dataset.act,k=el.dataset.k,id=el.dataset.id;
 if(a==='go'&&el.dataset.v)location.hash=el.dataset.v;
 else if(a==='cal'&&el.dataset.v){UI.cal=el.dataset.v;render(true)}
 else if(a==='needrev'){UI.status='todo'}
 else if(a==='status'){UI.status=el.dataset.v;render(true)}
 else if(a==='chip'){const store=k==='days'?S.days:S.reviews,cur=store[id]||{},v=el.dataset.v;let val;
  if(el.dataset.multi){const arr=[...(cur[el.dataset.f]||[])];const j=arr.indexOf(v);j<0?arr.push(v):arr.splice(j,1);val=arr}
  else if(el.dataset.f==='plan'){const b=v==='Yes';val=cur.plan===b?null:b}else val=cur[el.dataset.f]===v?'':v;
  edit(k,id,{[el.dataset.f]:val},0);render(true)}
 else if(a==='lb')openLb(k,id,+el.dataset.i);
 else if(a==='shotdel'){if(!await ask('Delete this screenshot?','It is removed from the journal for good.'))return;const store=k==='days'?S.days:S.reviews,shots=[...((store[id]||{}).shots||[])],[s]=shots.splice(+el.dataset.i,1);
  edit(k,id,{shots},0);render(true);if(s)api.removeShot(s.id).catch(()=>{})}
 else if(a==='deltrade'){const t=T.find(x=>x.id===id);if(!t||!await ask('Delete this trade?','Its fills are removed. Notes and screenshots stay and return if you import it again.'))return;await removeFills(new Set(t.fills.map(f=>f.b+'-'+f.s)));location.hash='trades'}
 else if(a==='doimport')doImport();else if(a==='cancelimport'){UI.preview=null;render(true)}
 else if(a==='clearfills'){if(!await ask('Delete all fills?','Every imported trade is removed. Type DELETE to confirm.','DELETE'))return;await removeFills(null)}
 else if(a==='dlcsv')download('trades-'+today()+'.csv',tradesCSV(),'text/csv');else if(a==='dljson')download('journal-backup-'+today()+'.json',JSON.stringify({fills:[...S.fills.values()],reviews:S.reviews,days:S.days,settings:C()}),'application/json');
 else if(a==='restorepaste')restore($('#bk').value);else if(a==='signout'){await api.signOut();location.reload()}
 else if(a==='addexit'){const rows=[...document.querySelectorAll('.xrow')],last=rows.at(-1);$('#exits').insertAdjacentHTML('beforeend',exitRow({t:last?last.querySelector('[name=xt]').value:''}));entryPreview()}
 else if(a==='delexit'){if(document.querySelectorAll('.xrow').length>1)el.closest('.xrow').remove();entryPreview()}
 else if(a==='dir'){for(const b of el.parentNode.children)b.setAttribute('aria-pressed',b===el);el.closest('div').parentNode.querySelector('[name=dir]').value=el.dataset.v;entryPreview()}
 else if(a==='addinst'){$('#insts tbody').insertAdjacentHTML('beforeend',instRow({root:'',name:'',tick:'',pv:'',comm:''}))}
 else if(a==='delinst')el.closest('tr').remove();
 else if(a==='rvrule'){const v=el.dataset.v;UI.rvRules.has(v)?UI.rvRules.delete(v):UI.rvRules.add(v);LS.set('rvRules',[...UI.rvRules]);render(true)}
 else if(a==='rvadopt'){const r=JSON.parse(el.dataset.rule),cur=(S.days[id]||{}).rwRules||[];if(!cur.some(x=>x.key===r.key&&String(x.v)===String(r.v)))edit('days',id,{rwRules:[...cur,r]},0);render(true)}
 else if(a==='rvdrop'){const cur=(S.days[id]||{}).rwRules||[];edit('days',id,{rwRules:cur.filter(x=>x.key+':'+x.v!==el.dataset.v)},0);render(true)}});
main.addEventListener('change',e=>{const el=e.target;
 if(el.dataset.ui){UI[el.dataset.ui]=el.value;LS.set(el.dataset.ui,el.value);if(el.dataset.ui==='inst'||el.dataset.ui==='range')UI.cal=null;render(true);return}
 if(el.dataset.act==='sel'){edit(el.dataset.k,el.dataset.id,{[el.dataset.f]:el.value},0);return}
 if(el.dataset.act==='shotlabel'){const store=el.dataset.k==='days'?S.days:S.reviews,shots=[...((store[el.dataset.id]||{}).shots||[])];shots[+el.dataset.i]={...shots[+el.dataset.i],label:el.value};edit(el.dataset.k,el.dataset.id,{shots},0);return}
 if(el.dataset.act==='done'){edit('reviews',el.dataset.id,{done:el.checked},0);return}
 if(el.dataset.up)addShots(el.dataset.up,el.dataset.id,[...el.files]);
 if(el.dataset.csv&&el.files[0])readCSV(el.files[0]);
 if(el.dataset.restore&&el.files[0])el.files[0].text().then(restore)});
main.addEventListener('input',e=>{const el=e.target;if(!el.dataset.f||el.dataset.act)return;const v=el.dataset.num?(el.value===''?'':+el.value):el.value;edit(el.dataset.k,el.dataset.id,{[el.dataset.f]:v},800)});
main.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='entryf')saveEntry(e.target);else saveSettings(e.target)});
main.addEventListener('input',e=>{if(e.target.closest('#entryf'))entryPreview()});
main.addEventListener('input',e=>{if(e.target.matches('textarea.field'))fit(e.target)});
main.addEventListener('dragover',e=>{const d=e.target.closest('[data-drop]');if(d){e.preventDefault();d.classList.add('over')}});
main.addEventListener('dragleave',e=>{const d=e.target.closest('[data-drop]');if(d)d.classList.remove('over')});
main.addEventListener('drop',e=>{const d=e.target.closest('[data-drop]');if(!d)return;e.preventDefault();d.classList.remove('over');const fs=[...e.dataTransfer.files];
 if(d.dataset.drop==='csv'){if(fs[0])readCSV(fs[0])}else addShots(d.dataset.drop,d.dataset.id,fs)});
document.addEventListener('paste',e=>{const d=$('[data-drop]:not([data-drop=csv])');if(!d)return;const fs=[...(e.clipboardData?.files||[])].filter(f=>f.type.startsWith('image/'));if(fs.length){e.preventDefault();addShots(d.dataset.drop,d.dataset.id,fs)}});

async function copy(txt,msg){try{await navigator.clipboard.writeText(txt);status(msg)}catch(e){status('Copy was blocked')}}
function tradesCSV(){const q=v=>{v=String(v??'');return/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const h=['#','Entry','Exit','Instrument','Direction','Contracts','Entry Price','Avg Exit','Gross','Commission','Net','R','Session','Setup','Grade','Followed Plan','Mistakes','Emotion','HTF Bias','Bias','Pre-trade plan','Notes','Lesson'];
 return[h,...T.map(t=>[t.n,t.et.replace('T',' '),t.xt.replace('T',' '),t.root,t.long?'Long':'Short',t.q,t.ep,r2(t.xp),t.gross,t.comm,t.net,r2(t.r),t.sess,t.rv.setup,t.rv.grade,t.rv.plan==null?'':t.rv.plan?'Yes':'No',(t.rv.mistakes||[]).join('; '),t.rv.emotion,t.htf,t.bias,t.rv.pre,t.rv.notes,t.rv.lesson])].map(r=>r.map(q).join(',')).join('\n')}

/* ---------- screenshots ---------- */
async function shrink(file){if(file.size<1.5e6)return file;try{const b=await createImageBitmap(file),sc=Math.min(1,2400/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*sc);c.height=Math.round(b.height*sc);c.getContext('2d').drawImage(b,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(x=>r(x||file),'image/jpeg',.86))}catch(e){return file}}
async function addShots(kind,id,files){
 for(const file of files.filter(f=>f.type.startsWith('image/'))){status('Uploading…');try{const a={id:await api.uploadShot(await shrink(file))};const store=kind==='days'?S.days:S.reviews,shots=[...((store[id]||{}).shots||[])];
  shots.push({id:a.id,label:kind==='days'?'HTF':['Entry','Exit'][shots.length]||'Other'});edit(kind,id,{shots},0);render(true)}catch(e){console.warn(e);status('Upload failed')}}}
let LB=[],LBi=0;const lb=$('#lb');
function openLb(kind,id,i){LB=(((kind==='days'?S.days:S.reviews)[id]||{}).shots)||[];LBi=i;showLb();lb.classList.add('on')}
function showLb(){const s=LB[LBi];if(!s)return;lb.querySelector('img').src='';api.shotUrls([s.id]).then(u=>{if(LB[LBi]===s)lb.querySelector('img').src=u[s.id]});$('#lbc').textContent=(s.label||'Screenshot')+' · '+(LBi+1)+' of '+LB.length}
$('#lbx').onclick=()=>lb.classList.remove('on');$('#lbp').onclick=()=>{LBi=(LBi-1+LB.length)%LB.length;showLb()};$('#lbn').onclick=()=>{LBi=(LBi+1)%LB.length;showLb()};
lb.addEventListener('click',e=>{if(e.target===lb)lb.classList.remove('on')});
addEventListener('keydown',e=>{if(!lb.classList.contains('on'))return;if(e.key==='Escape')lb.classList.remove('on');if(e.key==='ArrowLeft')$('#lbp').click();if(e.key==='ArrowRight')$('#lbn').click()});

/* ---------- import ---------- */
function parseCSV(s){const rows=[];let row=[],f='',q=false;for(let i=0;i<s.length;i++){const c=s[i];
 if(q){if(c==='"'){if(s[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===','){row.push(f);f=''}
 else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=c}
 if(f||row.length){row.push(f);rows.push(row)}return rows.filter(r=>r.some(x=>x.trim()))}
const num=s=>{s=String(s).trim();const neg=/^-|^\(|\$\(|-\$/.test(s);const v=parseFloat(s.replace(/[^0-9.]/g,''));return isNaN(v)?0:neg?-v:v};
function nts(s){s=String(s).trim();let m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
 if(m){let h=+m[4];if(m[7])h=h%12+(m[7].toUpperCase()==='PM'?12:0);return`${m[3]}-${P2(m[1])}-${P2(m[2])}T${P2(h)}:${m[5]}:${m[6]||'00'}`}
 m=s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);return m?`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]||'00'}`:null}
async function readCSV(file){const rows=parseCSV(await file.text());const h=(rows[0]||[]).map(x=>x.trim().toLowerCase());
 const need=['symbol','buyfillid','sellfillid','qty','buyprice','sellprice','pnl','boughttimestamp','soldtimestamp'],ix={};
 for(const n of need)ix[n]=h.indexOf(n);const miss=need.filter(n=>ix[n]<0);
 if(miss.length){UI.preview={err:'This file is missing the columns: '+miss.join(', ')+'. Use the Tradovate Performance export.'};render(true);return}
 const add=[],seen=new Set();let dup=0,bad=0;
 for(const r of rows.slice(1)){const f={sym:r[ix.symbol].trim(),b:r[ix.buyfillid].trim(),s:r[ix.sellfillid].trim(),q:num(r[ix.qty]),bp:num(r[ix.buyprice]),sp:num(r[ix.sellprice]),p:num(r[ix.pnl]),bt:nts(r[ix.boughttimestamp]),st:nts(r[ix.soldtimestamp])};
  if(!f.sym||!f.b||!f.s||!f.q||!f.bt||!f.st){bad++;continue}const key=f.b+'-'+f.s;if(S.fills.has(key)||seen.has(key)){dup++;continue}seen.add(key);add.push(f)}
 const ds=add.map(f=>(f.bt<f.st?f.bt:f.st).slice(0,10)).sort();
 const unk=[...new Set(add.map(f=>rootOf(f.sym)))].filter(r=>!C().inst.some(i=>i.root===r));
 UI.preview=add.length||dup?{add,dup,from:ds[0]||today(),to:ds.at(-1)||today(),unk}:{err:'No fills found in this file'+(bad?' ('+bad+' rows could not be read)':'')+'.'};render(true)}
async function doImport(){const p=UI.preview;if(!p||!p.add)return;status('Importing…');
 try{await api.insertFills(p.add);UI.preview=null;await reload();status('Saved');location.hash='trades'}catch(e){console.warn(e);status('Import failed: '+(e.message||e))}}
async function removeFills(keys){status('Deleting…');try{await api.deleteFills(keys);await reload();status('Saved')}catch(e){console.warn(e);status('Couldn’t delete')}}
async function restore(txt){let b;try{b=JSON.parse(txt)}catch(e){status('That is not a backup file');return}
 if(!b||!Array.isArray(b.fills)){status('That is not a backup file');return}
 if(!await ask('Restore this backup?',`${b.fills.length} fills, ${Object.keys(b.reviews||{}).length} reviews and ${Object.keys(b.days||{}).length} day notes are added. Existing notes for the same trades are replaced.`))return;
 status('Restoring…');try{await api.insertFills(b.fills.filter(f=>f&&f.b&&f.s&&f.bt&&f.st));
  for(const [k,v] of Object.entries(b.reviews||{}))await api.put('reviews',k,{...v,shots:(v.shots||[]).filter(x=>String(x.id).includes('/'))});
  for(const [k,v] of Object.entries(b.days||{}))await api.put('days',k,v);
  if(b.settings)await api.put('settings','me',b.settings);await reload();status('Saved');location.hash='dashboard'}catch(e){console.warn(e);status('Restore failed')}}
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
function saveSettings(form){const fd=new FormData(form),c=C(),lines=n=>String(fd.get(n)||'').split('\n').map(x=>x.trim()).filter(Boolean);
 const out={...c,risk:+fd.get('risk')||0,targetR:+fd.get('targetR')||2,start:+fd.get('start')||0,lossLimit:+fd.get('lossLimit')||0,maxTrades:+fd.get('maxTrades')||0,
  setups:lines('setups'),mistakes:lines('mistakes'),emotions:lines('emotions'),grades:lines('grades'),
  sessions:lines('sessions').map(l=>{const m=l.match(/^(\d{1,2}):(\d{2})\s+(.+)$/);return m?{t:P2(m[1])+':'+m[2],n:m[3]}:null}).filter(Boolean),
  inst:[...form.querySelectorAll('#insts tbody tr')].map(tr=>{const g=n=>tr.querySelector(`[name=${n}]`).value.trim();return{root:g('root').toUpperCase(),name:g('name'),tick:+g('tick')||0,pv:+g('pv')||0,comm:+g('comm')||0}}).filter(i=>i.root)};
 S.cfg=out;save('settings/me',out,0);T=build();$('#setmsg').textContent='Saved. Stats now use these settings.'}

async function hydrate(){const im=[...document.querySelectorAll('img[data-sid]')];if(!im.length)return;
 try{const u=await api.shotUrls([...new Set(im.map(x=>x.dataset.sid))]);for(const x of im)if(u[x.dataset.sid])x.src=u[x.dataset.sid]}catch(e){console.warn(e)}}
async function reload(){const d=await api.loadAll();S.fills=new Map(d.fills.map(f=>[f.b+'-'+f.s,f]));S.reviews=d.reviews;S.days=d.days;S.cfg=d.settings;S.rd.f=S.rd.r=1;S.live=true;changed()}

/* ---------- sign in ---------- */
function vAuth(msg=''){return`<section class="band wrap" style="max-width:440px"><h1 style="font-size:36px;margin-bottom:8px">Trade Journal</h1><p class="muted" style="margin:0 0 18px">Sign in to open your journal.</p>
<form id="authf" class="panel"><label><span class="lbl">Email</span><input class="field" type="email" name="email" autocomplete="email" required></label>
<label><span class="lbl">Password</span><input class="field" type="password" name="password" autocomplete="current-password" minlength="8" required></label>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button class="btn pri" name="go" value="in">Sign in</button><button class="btn" name="go" value="up">Create account</button><button class="btn" type="button" data-auth="reset">Forgot password</button></div>
<p id="authmsg" class="muted" style="margin:12px 0 0">${esc(msg)}</p></form></section>`}
function vNewPass(){return`<section class="band wrap" style="max-width:440px"><form id="passf" class="panel"><h2>Choose a new password</h2><label><span class="lbl">New password</span><input class="field" type="password" name="password" autocomplete="new-password" minlength="8" required></label><button class="btn pri" style="margin-top:14px">Save password</button><p id="authmsg" class="muted"></p></form></section>`}
document.addEventListener('submit',async e=>{const f=e.target;if(f.id!=='authf'&&f.id!=='passf')return;e.preventDefault();e.stopPropagation();const m=$('#authmsg'),fd=new FormData(f);
 if(f.id==='passf'){const r=await api.updatePassword(fd.get('password'));m.textContent=r.error?r.error.message:'Password saved.';if(!r.error)setTimeout(()=>{location.hash='';location.reload()},800);return}
 const go=e.submitter?.value,em=fd.get('email'),pw=fd.get('password');m.textContent='Working…';
 const r=go==='up'?await api.signUp(em,pw):await api.signIn(em,pw);
 if(r.error){m.textContent=r.error.message;return}
 if(go==='up'&&!r.data.session){m.textContent='Check your email to confirm the account, then sign in.';return}},true);
document.addEventListener('click',async e=>{if(e.target.dataset?.auth!=='reset')return;const em=$('#authf [name=email]').value;if(!em){$('#authmsg').textContent='Enter your email first.';return}
 const r=await api.resetPassword(em);$('#authmsg').textContent=r.error?r.error.message:'Check your email for a reset link.'});

/* ---------- start ---------- */
render();
(async()=>{if(!api.configured){$('#main').innerHTML='<div class="band wrap empty">Supabase is not set up yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README).</div>';return}
 let started=false;const start=async u=>{USER=u;if(!u){started=false;$('#main').innerHTML=vAuth();return}if(started)return;started=true;
  try{await reload()}catch(e){console.warn(e);$('#main').innerHTML=`<div class="band wrap empty">Couldn’t load the journal: ${esc(e.message||e)}</div>`}};
 let recovering=false;api.onAuth((u,ev)=>{if(ev==='PASSWORD_RECOVERY'){recovering=true;$('#main').innerHTML=vNewPass();return}if(!recovering)start(u)});
 if(location.hash.includes('type=recovery'))return;
 start(await api.getUser());
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&USER&&!busy()&&!Object.values(Q).some(q=>q.data||q.busy))reload().catch(()=>{})})})();
