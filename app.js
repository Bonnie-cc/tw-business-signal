{
const D = window.DATA, $ = id => document.getElementById(id);
// 燈號定義：c 為單項得分，lo/hi 為綜合分數區間
const LIGHTS = [
  {c:1,name:'藍燈',mood:'低迷',lo:9,hi:16},{c:2,name:'黃藍燈',mood:'轉向',lo:17,hi:22},
  {c:3,name:'綠燈',mood:'穩定',lo:23,hi:31},{c:4,name:'黃紅燈',mood:'轉向',lo:32,hi:37},
  {c:5,name:'紅燈',mood:'熱絡',lo:38,hi:45}];
const HEAD = {1:'景氣低迷，亮藍燈',2:'景氣偏弱，亮黃藍燈',3:'景氣穩定，亮綠燈',4:'景氣偏熱，亮黃紅燈',5:'景氣熱絡，亮紅燈'};
const lightOf = s => LIGHTS.find(l => s <= l.hi);
const months = s => { const [y,m] = s.start.split('-').map(Number); return s.values.map((v,i) => { const k = y*12+m-1+i; return {y:Math.floor(k/12), m:k%12+1, v}; }); };
const ym = p => `${p.y} 年 ${p.m} 月`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const lamp = c => `<span class="lamp" style="--c:var(--r${c})">${LIGHTS[c-1].name}</span>`;

const helpBtn = (k, label) => `<button type="button" class="help" data-help="${k}" aria-expanded="false" aria-label="說明：${label}">?</button>`;

// 主視覺
const score = months(D.score), now = score.at(-1), prev = score.at(-2), L = lightOf(now.v);
document.documentElement.style.setProperty('--lamp', `var(--r${L.c})`);
let run = 0; while (run < score.length && lightOf(score.at(-1-run).v) === L) run++;
const diff = now.v - prev.v;
$('month').textContent = `${ym(now)}景氣對策信號`;
$('headline').textContent = HEAD[L.c];
const future = new Date(D.nextSignal.replace(' ', 'T') + ':00+08:00') > new Date();
$('stats').innerHTML = [
  [`較 ${prev.m} 月`, diff ? `${diff>0?'+':'−'}${Math.abs(diff)} 分` : '持平'],
  [`連續${L.name}`, `${run} 個月`],
  future && ['下次發布', esc(D.nextSignal.slice(5,10).replace('-','/')) + `<small>${esc(D.nextSignal.slice(11))}</small>`]
].filter(Boolean).map(([k,v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
$('updated').textContent = `景氣指標數據到 ${ym(now)}，PMI、NMI 到 ${ym(months(D.series.pmi).at(-1))}。`;
// 五張燈號玻璃卡：當月的那張放大，刻度標出分數落在區間的哪裡
$('lights').innerHTML = LIGHTS.map(l => {
  const name = `<i class="dot"></i><span class="nm">${l.name}</span><span class="md">${l.mood}</span>`, range = `${l.lo}–${l.hi} 分`;
  if (l !== L) return `<li style="--c:var(--r${l.c})">${name}<span class="rg">${range}</span></li>`;
  const notch = Array.from({length: l.hi-l.lo+1}, (_,i) => `<i class="${l.lo+i<=now.v?'f':''}" style="--i:${i}"></i>`).join('');
  return `<li class="on" aria-current="true" style="--c:var(--r${l.c})"><i class="dot"></i><span class="nm">${l.name}${helpBtn('light', l.name+'代表什麼')}</span><span class="md">${l.mood}</span><p class="big"><b>${now.v}</b>分</p><div class="notch"><span>${l.lo}</span><div>${notch}</div><span>${l.hi}</span></div></li>`;
}).join('');
$('year').innerHTML = score.slice(-13).map((p,i,a) => `<li class="${i===a.length-1?'on':''}" style="--c:var(--r${lightOf(p.v).c});--i:${i}" title="${ym(p)}，${lightOf(p.v).name}"><b>${p.v}</b><span>${p.m===1||!i ? `${p.y}/${p.m}` : `${p.m} 月`}</span></li>`).join('');

// 走勢圖
let count = 61, pts = [], geo = null, sel = null;
const box = $('chart');
function draw() {
  const W = box.clientWidth, H = box.clientHeight, l = 30, r = W<520 ? 12 : 64, t = 12, b = 28;
  pts = count ? score.slice(-count) : score;
  const X = i => l + i/(pts.length-1)*(W-l-r), Y = v => t + (45.5-v)/37*(H-t-b);
  geo = {X, Y, W, H, b, t};
  const bands = LIGHTS.map(q => `<rect x="${l}" y="${Y(q.hi+.5)}" width="${W-l-r}" height="${Y(q.lo-.5)-Y(q.hi+.5)-2}" fill="var(--r${q.c})" opacity=".13"/>` +
    (r>20 ? `<text x="${W-r+10}" y="${(Y(q.hi)+Y(q.lo))/2+4}">${q.name}</text>` : '')).join('');
  const ys = [16.5,22.5,31.5,37.5].map(v => `<text x="${l-8}" y="${Y(v)+4}" text-anchor="end">${Math.ceil(v)}</text>`).join('');
  const step = count===13 ? (W<520?4:2) : count===61 ? 12 : (W<520?120:60);
  const ticks = pts.map((p,i) => { const k = p.y*12+p.m-1; if (k%step || X(i)>W-r-12 || X(i)<l+10) return ''; return `<text x="${X(i)}" y="${H-6}" text-anchor="middle">${count===13 ? `${p.y}/${p.m}` : p.y}</text>`; }).join('');
  const line = pts.map((p,i) => `${i?'L':'M'}${X(i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('');
  const dots = (count===13 ? pts.map((p,i)=>[p,i]) : [[pts.at(-1),pts.length-1]]).map(([p,i]) => `<circle class="pt" cx="${X(i)}" cy="${Y(p.v)}" r="6" fill="var(--r${lightOf(p.v).c})" stroke="#fff" stroke-width="2"/>`).join('');
  box.innerHTML = `<svg aria-hidden="true">${bands}${ys}${ticks}<path class="ln" pathLength="1" d="${line}" fill="none" stroke="var(--ink)" stroke-width="${count?2.4:1.6}" stroke-linejoin="round"/>${dots}<g id="cur"></g></svg><div class="tip" id="tip" hidden></div>`;
  const vs = pts.map(p=>p.v), hi = Math.max(...vs), lo = Math.min(...vs);
  $('range').textContent = `${ym(pts[0])}到 ${ym(pts.at(-1))}，最高 ${hi} 分，最低 ${lo} 分。`;
  box.setAttribute('aria-label', `景氣對策信號分數走勢。${$('range').textContent}可用左右鍵逐月查看。`);
  $('rows').innerHTML = pts.slice().reverse().map(p => `<tr><td>${p.y}-${String(p.m).padStart(2,'0')}</td><td>${p.v}</td><td>${lamp(lightOf(p.v).c)}</td></tr>`).join('');
  document.querySelectorAll('.seg button').forEach(e => e.setAttribute('aria-pressed', +e.dataset.n===count));
  sel = null;
}
function show(i) {
  sel = Math.max(0, Math.min(pts.length-1, i));
  const p = pts[sel], x = geo.X(sel), tip = $('tip');
  $('cur').innerHTML = `<line x1="${x}" x2="${x}" y1="${geo.t}" y2="${geo.H-geo.b}" stroke="var(--ink)" opacity=".45"/><circle cx="${x}" cy="${geo.Y(p.v)}" r="6" fill="var(--r${lightOf(p.v).c})" stroke="#fff" stroke-width="2"/>`;
  tip.hidden = false; tip.innerHTML = `${ym(p)}<br><b>${p.v} 分</b> ${lamp(lightOf(p.v).c)}`;
  const w = tip.offsetWidth; tip.style.left = `${x+14+w > geo.W ? x-14-w : x+14}px`;
  tip.style.top = geo.Y(p.v) < geo.H/2 ? `${geo.H-geo.b-tip.offsetHeight-10}px` : '14px';
}
function hide() { sel = null; if ($('tip')) { $('tip').hidden = true; $('cur').innerHTML = ''; } }
const pick = e => { const x = e.clientX - box.getBoundingClientRect().left; show(Math.round((x-geo.X(0))/(geo.X(1)-geo.X(0)))); };
box.addEventListener('pointermove', pick); box.addEventListener('pointerdown', pick);
box.addEventListener('pointerleave', hide); box.addEventListener('blur', hide);
box.addEventListener('keydown', e => { const d = {ArrowLeft:-1,ArrowRight:1}[e.key]; if (d) { e.preventDefault(); show((sel ?? pts.length-1) + (sel===null?0:d)); } });
document.querySelectorAll('.seg button').forEach(e => e.addEventListener('click', () => { count = +e.dataset.n; draw(); }));

// 構成項目：有變化的排最前面
const [cy, cm] = D.components.month.split('-').map(Number), stale = cy !== now.y || cm !== now.m, pm = (cm+10)%12+1;
const parts = D.components.items.slice().sort((a,b) => (b.now!==b.prev)-(a.now!==a.prev)), changed = parts.filter(p => p.now!==p.prev).length;
$('partnote').textContent = (stale ? `這裡是 ${cy} 年 ${cm} 月的燈號，${now.m} 月尚未更新` : changed ? `和 ${pm} 月相比，${changed} 項燈號改變` : `和 ${pm} 月相比，燈號都沒有改變`);
$('partlist').innerHTML = parts.map(p => `<li class="${p.now!==p.prev?'chg':''}" style="--c:var(--r${p.now})"><span class="name">${esc(p.name)}</span><span>${p.now!==p.prev ? lamp(p.prev)+'<span class="to">轉為</span>' : ''}${lamp(p.now)}</span><span class="bar">${[1,2,3,4,5].map(i=>`<i class="${i<=p.now?'f':''}"></i>`).join('')}<b>${p.now} 分</b></span></li>`).join('');

// 九片玻璃：高度就是該項得分
{
  const w = 34, dx = 62, dy = 34, unit = 46, H = 330;
  $('panes').innerHTML = `<svg viewBox="0 0 ${9*w+dx+16} ${H}">` + `<defs>${LIGHTS.map(l=>`<linearGradient id="g${l.c}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="var(--r${l.c})" stop-opacity=".62"/><stop offset=".55" stop-color="var(--r${l.c})" stop-opacity=".24"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient>`).join('')}</defs>` +
    parts.map((p,i) => { const x = 8+i*w, b = H-10, t = b-p.now*unit-10; return `<path style="--i:${i}" d="M${x} ${t}L${x+dx} ${t-dy}V${b-dy}L${x} ${b}Z" fill="url(#g${p.now})" stroke="#fff" stroke-opacity=".9" stroke-width="1.4" stroke-linejoin="round"/>`; }).join('') + '</svg>';
}

// 其他指標
const CARDS = [
  {k:'leading',n:'領先指標',q:'未來幾個月可能往哪走',note:'另有一項「製造業營業氣候測驗點」，官方開放檔案沒有提供數值。'},{k:'coincident',n:'同時指標',q:'目前的景氣狀況'},{k:'lagging',n:'落後指標',q:'先前的轉折是否確認'},
  {k:'pmi',n:'製造業 PMI',q:'高於 50% 代表擴張，低於 50% 代表緊縮',pct:1},{k:'nmi',n:'非製造業 NMI',q:'高於 50% 代表擴張，低於 50% 代表緊縮',pct:1}];
$('cards').innerHTML = CARDS.map(c => {
  const s = D.series[c.k], top = `<article class="card tile ${c.k}"><h3>${c.n}${c.pct ? helpBtn('pmi', 'PMI 和 NMI 是什麼') : ''}</h3><button type="button" class="more" data-k="${c.k}" aria-expanded="false" aria-label="${c.n}詳細內容"></button><p class="q">${c.q}</p>`;
  if (!s) return top + `<p class="empty">數據尚未接上。</p></article>`;
  const a = months(s), z = a.at(-1), y = a.at(-2), dp = c.pct?1:2, d = +(z.v-y.v).toFixed(dp), g = Math.sign(d);
  let n = 0; while (n < a.length-1 && Math.sign(+(a.at(-1-n).v-a.at(-2-n).v).toFixed(dp)) === g) n++;
  const side = q => Math.sign(q.v-50); let same = 0; while (same < a.length && side(a.at(-1-same)) === side(z)) same++;
  const chg = d ? `${d>0?'▲':'▼'} ${Math.abs(d).toFixed(dp)}${c.pct?' 個百分點':''}` : '持平';
  return top + `<p class="v">${z.v.toFixed(dp)}${c.pct?'<small>%</small>':''}</p><p class="d">${chg}<span class="q">，${ym(z)}${c.pct ? `，連續 ${same} 個月${z.v>50?'擴張':z.v<50?'緊縮':'持平'}` : d && n>1 ? `，連續 ${n} 個月${d>0?'上升':'下降'}` : ''}</span></p>` +
    (c.pct ? `<div class="meter"><i style="left:${z.v}%"></i><span style="left:0">0%</span><span style="left:50%">50%</span><span style="left:100%">100%</span></div>` : '') +
    `<div class="spark" data-k="${c.k}"></div><p class="q">${c.pct ? '近 5 年走勢，虛線是 50%' : '不含趨勢指數，近 5 年'}</p>` + `</article>`;
}).join('');
function sparks() {
  document.querySelectorAll('.spark').forEach(e => {
    const v = D.series[e.dataset.k].values.slice(-61), W = e.clientWidth, H = e.clientHeight, pct = e.dataset.k.endsWith('mi'), lo = Math.min(...v, ...(pct?[50]:[])), hi = Math.max(...v, ...(pct?[50]:[]));
    const X = i => 2+i/(v.length-1)*(W-14), Y = q => 8+(hi-q)/(hi-lo||1)*(H*.62), p = v.map((q,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${Y(q).toFixed(1)}`).join('');
    e.innerHTML = `<svg aria-hidden="true"><defs><linearGradient id="a-${e.dataset.k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".24"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path class="pt" d="${p}H${W}V${H}H2Z" fill="url(#a-${e.dataset.k})"/>${pct?`<line x1="0" x2="${W}" y1="${Y(50)}" y2="${Y(50)}" stroke="var(--ink)" stroke-dasharray="3 5" opacity=".55"/>`:""}<path class="ln" pathLength="1" d="${p}" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"/><circle class="pt" cx="${X(v.length-1)}" cy="${Y(v.at(-1))}" r="5" fill="var(--ink)" stroke="#fff" stroke-width="2"/></svg>`;
  });
}
// 名詞說明
const LIGHT_TEXT = {
  1:'景氣低迷，九項數據大多偏弱。', 2:'景氣偏弱，是需要留意的燈號，接下來可能回穩，也可能再轉弱。', 3:'景氣穩定，沒有明顯過熱或轉弱。',
  4:'景氣偏熱，是需要留意的燈號，接下來可能更熱，也可能降溫。', 5:'景氣熱絡，九項數據大多表現強勁。'};
// 示意圖：同一個景氣循環，三種指標先後到達高點
const wave = (peak, color) => { let d = ''; for (let x = 6; x <= 294; x += 4) d += `${d?'L':'M'}${x} ${(76-34*Math.cos((x-peak)/230*2*Math.PI)).toFixed(1)}`; return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/><path d="M${peak} 42V118" stroke="${color}" stroke-dasharray="2 4" opacity=".6"/><circle cx="${peak}" cy="42" r="4.5" fill="${color}" stroke="#fff" stroke-width="1.6"/>`; };
const HELP = {
  signal: ['景氣對策信號', '把九項經濟數據各給 1 到 5 分，加總後用五種燈號表示景氣冷熱。最低 9 分，最高 45 分。'],
  light: [`${L.name}代表什麼`, `綜合分數 ${L.lo} 到 ${L.hi} 分。${LIGHT_TEXT[L.c]}`, '燈號描述的是整體經濟的冷熱，不等於每個人的感受，也不是投資建議。'],
  three: ['三種指標，差在先後', '<b>領先指標</b>通常比景氣早變動，用來看未來幾個月。', '<b>同時指標</b>和景氣同步，反映現在。', '<b>落後指標</b>較晚變動，用來確認轉折。',
    `<svg viewBox="0 0 300 140" role="img" aria-label="示意圖：領先指標最先到達高點，接著是同時指標，最後是落後指標">${wave(80,'#e8451f')}${wave(142,'#191716')}${wave(204,'#9a8f89')}${[[80,'領先'],[142,'同時'],[204,'落後']].map(([x,t])=>`<text x="${x}" y="28" text-anchor="middle">${t}</text>`).join('')}<path d="M6 120H292M287 116l5 4-5 4" fill="none" stroke="#57514e"/><text x="292" y="136" text-anchor="end" class="s">時間</text><text x="6" y="136" class="s">示意圖，非實際數據</text></svg>`],
  trend: ['不含趨勢指數', '扣掉經濟長期成長的部分，只看景氣的起伏。', '高於 100，代表高於長期趨勢；低於 100，代表低於長期趨勢。'],
  pmi: ['PMI 和 NMI', '每月調查企業的採購與營運主管，看業務比上個月好還是差。PMI 看製造業，NMI 看服務業等非製造業。', '高於 50% 代表擴張，低於 50% 代表緊縮。']
};
const pop = document.createElement('div'); pop.className = 'pop'; pop.id = 'pop'; pop.hidden = true; pop.tabIndex = -1; pop.setAttribute('role', 'dialog'); document.body.append(pop);
let helpFrom = null;
function closeHelp(back) {
  if (!helpFrom) return;
  helpFrom.setAttribute('aria-expanded', 'false'); pop.hidden = true; if (back) helpFrom.focus({preventScroll:true}); helpFrom = null;
}
function openHelp(b) {
  const [title, ...ps] = HELP[b.dataset.help]; closeHelp(); helpFrom = b; b.setAttribute('aria-expanded', 'true');
  pop.innerHTML = `<h4>${title}</h4>${ps.map(t => t.startsWith('<svg') ? t : `<p>${t}</p>`).join('')}`; pop.setAttribute('aria-label', title); pop.hidden = false;
  const r = b.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = document.documentElement.clientWidth;
  const x = Math.max(16, Math.min(vw-w-16, r.left+r.width/2-w/2)), up = r.bottom+12+h > innerHeight && r.top-12-h > 0;
  pop.style.left = `${x+scrollX}px`; pop.style.top = `${(up ? r.top-12-h : r.bottom+12)+scrollY}px`;
  pop.focus({preventScroll:true});
}
// 用 capture 先攔下，點「？」時才不會同時展開卡片
document.addEventListener('click', e => {
  const b = e.target.closest('.help');
  if (b) { e.stopPropagation(); b === helpFrom ? closeHelp() : openHelp(b); }
  else if (helpFrom && !pop.contains(e.target)) closeHelp();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeHelp(true); });
addEventListener('resize', () => closeHelp());

// 點卡片展開：完整走勢＋構成項目
const detail = document.createElement('section'); detail.className = 'card detail'; detail.id = 'detail'; let open = null;
const MONEY = {'千元':1e3,'百萬元':1e6,'新臺幣百萬元':1e6,'十億元':1e9,'10億元':1e9};
function amount(v, unit) {
  const f = MONEY[unit], n = (x,d) => x.toLocaleString('zh-TW', {minimumFractionDigits:d, maximumFractionDigits:d});
  if (f) return v*f >= 1e12 ? [n(v*f/1e12,2),'兆元'] : [n(v*f/1e8,0),'億元'];
  if (/%|百分比/.test(unit)) return [n(v,2),'%'];
  return [n(v, v>=1000?0:v>=20?1:2), /=100|家數/.test(unit) ? '' : esc(unit)];
}
function partCard(s) {
  const a = months(s), z = a.at(-1), y = a.at(-13), [num,u] = amount(z.v, s.unit), pp = /%|百分比/.test(s.unit), pt = /家數/.test(s.unit);
  const d = y && (pp||pt ? z.v-y.v : y.v>0 ? (z.v/y.v-1)*100 : null), sg = d>0?'+':d<0?'−':'';
  const lo = Math.min(...s.values), hi = Math.max(...s.values), P = s.values.map((v,i) => `${i?'L':'M'}${(i/(s.values.length-1)*200).toFixed(1)} ${(4+(hi-v)/(hi-lo||1)*40).toFixed(1)}`).join('');
  return `<li><h4>${esc(s.name.replace(/\([^)]*、[^)]*\)/,'').replace('數M1B','數 M1B'))}</h4><p class="pv">${num}<small>${u}</small></p><p class="q">${z.y}/${z.m}${d==null?'':`，較去年同月 ${sg}${Math.abs(d).toFixed(pp?2:1)}${pp?' 個百分點':pt?' 點':'%'}`}</p><svg viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true"><path d="${P}" fill="none" stroke="var(--accent)" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg></li>`;
}
function place() {
  const after = innerWidth <= 860 ? open : open === 'pmi' || open === 'nmi' ? 'nmi' : 'lagging';
  document.querySelector(`.tile.${after}`).after(detail);
}
function toggle(k) {
  closeHelp();
  open = open === k ? null : k;
  document.querySelectorAll('.more').forEach(b => b.setAttribute('aria-expanded', b.dataset.k === open));
  document.querySelectorAll('.tile').forEach(t => t.classList.toggle('open', t.classList.contains(open)));
  if (!open) return detail.remove();
  const c = CARDS.find(q => q.k === open), a = months(D.series[open]), vs = a.map(p => p.v), hi = a[vs.indexOf(Math.max(...vs))], lo = a[vs.indexOf(Math.min(...vs))], dp = c.pct?1:2, u = c.pct?'%':'', list = D.detail[open];
  detail.innerHTML = `<h3>${c.n}${c.pct?' ':''}完整走勢${c.pct ? '' : helpBtn('trend', '不含趨勢指數是什麼')}</h3><p class="q">${c.pct ? '虛線是 50%，以上代表擴張' : '不含趨勢指數，虛線 100 是長期趨勢水準'}。最高 ${hi.v.toFixed(dp)}${u}（${ym(hi)}），最低 ${lo.v.toFixed(dp)}${u}（${ym(lo)}）。</p><div class="chart full" id="full"></div>` +
    (list ? `<h3>構成項目</h3><p class="q">數值為官方原始數據，小圖是近 5 年走勢。${c.note||''}</p><ul class="items">${list.map(partCard).join('')}</ul>` : '');
  place(); detail.setAttribute('aria-label', `${c.n}詳細內容`); full(a, c.pct?50:100, dp, u);
  detail.scrollIntoView({block:'nearest', behavior: document.documentElement.classList.contains('anim') ? 'smooth' : 'auto'});
}
function full(a, base, dp, u) {
  const el = $('full'), W = el.clientWidth, H = el.clientHeight, l = 34, r = 12, t = 10, b = 28, vs = a.map(p=>p.v), lo = Math.min(base,...vs), hi = Math.max(base,...vs);
  const X = i => l+i/(a.length-1)*(W-l-r), Y = v => t+(hi-v)/(hi-lo)*(H-t-b), gap = [2,5,10,20].find(g => (hi-lo)/g <= 6), every = (a.length>240 ? (W<520?10:5) : (W<520?4:2));
  let ys = ''; for (let v = Math.ceil(lo/gap)*gap; v <= hi; v += gap) ys += `<line x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--ink)" ${v===base?'stroke-dasharray="3 5" opacity=".6"':'opacity=".09"'}/><text x="${l-8}" y="${Y(v)+4}" text-anchor="end">${v}</text>`;
  const xs = a.map((p,i) => p.m===1 && p.y%every===0 && X(i)>l+8 && X(i)<W-r-14 ? `<text x="${X(i)}" y="${H-6}" text-anchor="middle">${p.y}</text>` : '').join('');
  el.innerHTML = `<svg role="img" aria-label="完整走勢圖">${ys}${xs}<path d="${a.map((p,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('')}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/><g></g></svg><div class="tip" hidden></div>`;
  const g = el.querySelector('g'), tip = el.querySelector('.tip');
  el.onpointermove = el.onpointerdown = e => {
    const i = Math.max(0, Math.min(a.length-1, Math.round((e.clientX-el.getBoundingClientRect().left-l)/(W-l-r)*(a.length-1)))), p = a[i], x = X(i);
    g.innerHTML = `<line x1="${x}" x2="${x}" y1="${t}" y2="${H-b}" stroke="var(--ink)" opacity=".4"/><circle cx="${x}" cy="${Y(p.v)}" r="5.5" fill="var(--accent)" stroke="#fff" stroke-width="2"/>`;
    tip.hidden = false; tip.innerHTML = `${ym(p)}<br><b>${p.v.toFixed(dp)}${u}</b>`;
    tip.style.left = `${x+14+tip.offsetWidth > W ? x-14-tip.offsetWidth : x+14}px`; tip.style.top = Y(p.v) < H/2 ? `${H-b-tip.offsetHeight-8}px` : '10px';
  };
  el.onpointerleave = () => { tip.hidden = true; g.innerHTML = ''; };
}
document.querySelectorAll('.tile').forEach(t => t.addEventListener('click', () => toggle(t.querySelector('.more').dataset.k)));
let lastW = 0;
new ResizeObserver(() => { if (box.clientWidth !== lastW) { lastW = box.clientWidth; draw(); sparks(); if (open) { const k = open; open = null; toggle(k); } } }).observe(box);

// 動態效果：捲到才播、只播一次；裝置設定「減少動態效果」時全部關閉
if (document.documentElement.classList.contains('anim')) {
  const num = document.querySelector('.big b'), t0 = performance.now(), T = 1100;
  const tick = t => { const k = Math.min(1, Math.max(0, (t-t0)/T)); num.textContent = Math.round(now.v*(1-(1-k)**3)); if (k < 1) requestAnimationFrame(tick); };
  num.textContent = 0; requestAnimationFrame(tick);
  const items = [box, $('panes'), ...document.querySelectorAll('.tile')], go = e => e.classList.add('go');
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { go(e.target); seen.unobserve(e.target); } }), {threshold: .35});
  items.forEach(e => seen.observe(e));
  // 走勢圖畫完後移除動畫，切換期間時就不會重播
  box.addEventListener('animationend', e => { if (e.target.classList.contains('ln')) box.classList.add('done'); });
  addEventListener('beforeprint', () => items.forEach(go));
}
// 玻璃反光跟著游標
document.querySelectorAll('.lights li,.tile').forEach(e => e.addEventListener('pointermove', v => {
  const r = e.getBoundingClientRect(); e.style.setProperty('--mx', `${v.clientX-r.left}px`); e.style.setProperty('--my', `${v.clientY-r.top}px`);
}));
}
