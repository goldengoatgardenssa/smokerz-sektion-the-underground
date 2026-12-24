const API = window.__API || '';
const $ = (s) => document.querySelector(s);
const el = (t, c, txt) => { const n = document.createElement(t); if (c) n.className = c; if (txt != null) n.textContent = txt; return n; };
const UID = () => {
  let id = localStorage.getItem('sz-intel-id');
  if (!id) { id = 'i' + Math.random().toString(36).slice(2, 9); localStorage.setItem('sz-intel-id', id); }
  return id;
};
const u = UID();
$('#uName').textContent = localStorage.getItem('sz-intel-name') || 'anon';
$('#uEdit').onclick = () => {
  const n = prompt('display handle', localStorage.getItem('sz-intel-name') || 'anon');
  if (n) { localStorage.setItem('sz-intel-name', n.slice(0, 18)); $('#uName').textContent = n.slice(0, 18); }
};

const PLATS = [['stake', 'Stake'], ['shuffle', 'Shuffle'], ['thrill', 'Thrill'], ['rainbet', 'Rainbet'], ['goated', 'Goated'],
  ['winna', 'Winna'], ['razed', 'Razed'], ['gamba', 'Gamba'], ['qzino', 'Qzino'], ['degen', 'Degen'], ['other', 'Other']];
const state = { shown: 0, platform: new Set(), sort: 'newest', stale: false, last: Date.now(), newIds: new Set(), offset: 0, more: false };

/* ---------- url sync ---------- */
function readUrl() {
  const p = new URLSearchParams(location.search);
  state.platform = new Set((p.get('platform') || '').split(',').filter(Boolean));
  state.sort = p.get('sort') || 'newest';
  $('#fTld').value = p.get('tld') || '';
  $('#fState').value = p.get('state') || '';
  $('#fMin').value = p.get('min') || '';
  $('#fReq').value = p.get('req') || '';
  $('#fClaimed').value = p.get('claimed') || '';
  $('#fSort').value = state.sort;
  $('#q').value = p.get('q') || '';
}
function writeUrl(patch = {}) {
  const p = new URLSearchParams();
  if (state.platform.size) p.set('platform', [...state.platform].join(','));
  for (const [k, id] of [['tld', '#fTld'], ['state', '#fState'], ['min', '#fMin'], ['req', '#fReq'], ['claimed', '#fClaimed'], ['q', '#q']]) {
    const v = $(id).value.trim(); if (v) p.set(k, v);
  }
  if (state.sort !== 'newest') p.set('sort', state.sort);
  Object.entries(patch).forEach(([k, v]) => { if (v) p.set(k, v); else p.delete(k); });
  history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash);
}

/* ---------- rendering ---------- */
const fmtMoney = (v) => '$' + v.toFixed(2);
function when(ts) {
  const d = ts - Date.now();
  if (d < 0) return 'expired';
  const m = Math.round(d / 60000);
  if (m < 60) return m + 'm left';
  if (m < 1440) return Math.round(m / 60) + 'h left';
  return Math.round(m / 1440) + 'd left';
}
function row(it, onOpen) {
  const r = el('article', 'row');
  const mid = el('div');
  const meta = el('div', 'meta');
  const codeEl = el('code', '', it.spoiler);
  const cp = el('button', 'cp', 'copy');
  const open = el('button', 'cp open', 'open');
  cp.onclick = async (e) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(it.code).catch(() => {});
    cp.textContent = '✓';
    setTimeout(() => { cp.textContent = 'copy'; }, 1400);
  };
  open.onclick = (e) => { e.stopPropagation(); onOpen(it); };
  meta.append(codeEl, cp, open, el('span', 'tag', it.brand.toLowerCase()), el('span', 'tag ' + it.tld, '.' + it.tld));
  if (it.requirements) meta.append(el('span', 'tag req', it.requirements));
  if (it.state === 'expired') meta.append(el('span', 'tag exp', 'expired'));
  const sub = el('small');
  sub.append(document.createTextNode(`${it.source} · `), el('b', 'left', when(it.expires)));
  mid.append(meta, sub);
  r.append(mid, el('div', 'val', fmtMoney(it.value)));
  r.onmouseenter = () => { codeEl.textContent = it.code; };
  r.onmouseleave = () => { codeEl.textContent = it.spoiler; };
  r.onclick = () => onOpen(it);
  return r;
}
function skeletons(n) {
  const box = $('#feedList');
  box.innerHTML = '';
  for (let i = 0; i < n; i++) box.append(el('div', 'skel'));
}

/* ---------- feed ---------- */
async function loadStats() {
  try {
    const s = await fetch(API + '/api/leak/stats').then((r) => r.json());
    $('#sActive').textContent = s.active ?? 0;
    $('#sNew').textContent = s.newToday ?? 0;
    $('#sExp').textContent = s.expiring ?? 0;
    $('#sExp').classList.toggle('zero', !s.expiring);
    const mins = Math.round((s.medianLatencyMs || 0) / 60000);
    $('#sLat').textContent = !mins ? '—' : mins > 90 ? Math.round(mins / 60) + 'h' : mins + 'm';
    state.stale = false;
  } catch { $('#stale').classList.remove('hidden'); }
}
function chip() {
  const wrap = $('#laneChips');
  wrap.innerHTML = '';
  for (const [id, label] of PLATS) {
    const b = el('button', 'chip' + (state.platform.has(id) ? ' on' : ''), label);
    b.onclick = () => { state.platform.has(id) ? state.platform.delete(id) : state.platform.add(id); chip(); writeUrl(); loadFeed(true); };
    wrap.append(b);
  }
}
function query() {
  const p = new URLSearchParams({ u, sort: state.sort, limit: '30', offset: String(state.offset) });
  if (state.platform.size) p.set('platform', [...state.platform].join(','));
  for (const [k, id] of [['tld', '#fTld'], ['state', '#fState'], ['min', '#fMin'], ['req', '#fReq'], ['claimed', '#fClaimed'], ['q', '#q']]) {
    const v = $(id).value.trim(); if (v) p.set(k, v);
  }
  return p;
}
let feedBusy = false;
async function loadFeed(reset) {
  if (feedBusy) return;
  feedBusy = true;
  if (reset) { state.offset = 0; skeletons(6); $('#lanes').innerHTML = ''; }
  try {
    const res = await fetch(API + '/api/leak/feed?' + query());
    const data = await res.json();
    const box = $('#feedList');
    if (reset) box.innerHTML = '';
    if (!data.items.length && reset) box.append(el('p', 'note', 'no codes match that. loosen a filter.'));
    for (const it of data.items) box.append(row(it, openDetail));
    state.offset += data.items.length;
    $('#count').textContent = `${state.offset} shown${data.more ? ' · more available' : ''}`;
    state.more = data.more;
    $('#more').classList.toggle('hidden', !data.more);
    state.stale = false;
    if (window.innerWidth > 860) loadLanes();
  } catch {
    state.stale = true; $('#stale').classList.remove('hidden');
    if (reset) $('#feedList').innerHTML = '';
  } finally { feedBusy = false; }
}
async function loadLanes() {
  const wrap = $('#lanes');
  wrap.innerHTML = '';
  for (const [id, label] of PLATS.slice(0, 8)) {
    const lane = el('div', 'lane');
    const h = el('h4', '', label);
    h.append(el('span', '', ''));
    lane.append(h);
    try {
      const d = await fetch(API + '/api/leak/feed?limit=2&sort=newest&state=active&platform=' + id).then((r) => r.json());
      h.lastChild.textContent = d.items.length + ' live';
      for (const it of d.items) {
        const m = el('div', 'mini');
        const b = el('b', '', it.spoiler);
        m.append(b, document.createTextNode(' ' + fmtMoney(it.value) + ' · ' + when(it.expires)));
        m.title = 'click to copy · open for detail';
        m.onmouseenter = () => { b.textContent = it.code; };
        m.onmouseleave = () => { b.textContent = it.spoiler; };
        m.onclick = (e) => { if (e.shiftKey || e.altKey) { navigator.clipboard.writeText(it.code); return; } openDetail(it); };
        lane.append(m);
      }
    } catch { h.lastChild.textContent = '—'; }
    wrap.append(lane);
  }
}
async function pollNew() {
  try {
    const p = new URLSearchParams({ u, sort: 'newest', limit: '60', state: 'active' });
    const d = await fetch(API + '/api/leak/feed?' + p).then((r) => r.json());
    const fresh = d.items.filter((i) => i.detected > state.last);
    state.last = Date.now();
    if (fresh.length) {
      fresh.forEach((i) => state.newIds.add(i.id));
      const pill = $('#newPill');
      pill.textContent = fresh.length + ' new code' + (fresh.length > 1 ? 's' : '');
      pill.classList.remove('hidden');
      pill.onclick = () => { pill.classList.add('hidden'); state.newIds.clear(); loadFeed(true); };
    }
  } catch {}
}

/* ---------- detail ---------- */
async function openDetail(it) {
  const p = it.platform, c = it.code;
  location.hash = `#detail`;
  history.replaceState(null, '', `/code/${p}/${c}`);
  show('detail');
  const wrap = $('#detail');
  wrap.innerHTML = '<div class="skel" style="height:120px"></div>';
  const d = await fetch(API + '/api/leak/code/' + p + '/' + c + '?' + new URLSearchParams({ u })).then((r) => r.json()).catch(() => null);
  if (!d || !d.code) { wrap.innerHTML = '<p class="note">code not found.</p>'; return; }
  state.current = d.code;
  wrap.innerHTML = '';
  const card = el('div', 'card detail');
  const kick = el('div', 'note');
  const back = el('button', 'cp', '← feed');
  back.onclick = () => { history.replaceState(null, '', location.pathname.replace(/\/code\/.*/, '/leak.html')); show('feed'); };
  kick.append(back, document.createTextNode(' ' + d.code.brand + ' · ' + d.code.source + ' · manual claim only'));
  card.append(kick);
  card.append(el('div', 'big', d.code.code));
  const badge = el('div', 'stateLine');
  badge.append(el('span', 'tag ' + (d.code.state === 'expired' ? 'exp' : 'live'), d.code.state));
  badge.append(el('span', 'tag', when(d.code.expires)));
  card.append(badge);
  if (d.code.state === 'expired') card.append(el('div', 'warnbox', 'this code has expired — check the siblings below'));
  const kv = el('div');
  for (const [k, v] of [['value', fmtMoney(d.code.value)], ['tld', '.' + d.code.tld], ['requires', d.code.requirements || 'nothing'],
    ['posted', new Date(d.code.detected).toLocaleString()], ['expires', new Date(d.code.expires).toLocaleString()]]) {
    const r = el('div', 'kv'); r.append(el('span', '', k), el('b', '', v)); kv.append(r);
  }
  card.append(kv);
  const acts = el('div', 'detailActs');
  const cp = el('button', 'copy', 'copy code');
  let copied = false;
  cp.onclick = async () => {
    await navigator.clipboard.writeText(d.code.code).catch(() => {});
    cp.textContent = 'copied ✓';
    setTimeout(() => { cp.textContent = 'copy code'; }, 1600);
  };
  const link = el('button', 'cp', 'copy link');
  link.onclick = async () => {
    await navigator.clipboard.writeText(location.pathname + '?u=' + u).catch(() => {});
    link.textContent = 'link copied ✓';
  };
  const site = el('button', 'cp', 'open site');
  site.onclick = () => { const dom = d.code.platform + '.' + d.code.tld; location.href = 'https://' + dom; };
  acts.append(cp, link, site);
  card.append(acts);
  const grid = el('div', 'claimGrid');
  const mine = await fetch(API + '/api/leak/claims?' + new URLSearchParams({ u })).then((r) => r.json()).catch(() => null);
  const current = mine?.recent?.find((r) => r.id === d.code.id)?.state;
  const note = el('span', 'note mine');
  note.textContent = current ? 'you marked this ' + current : 'not marked yet';
  for (const s of ['claimed', 'exhausted', 'expired', 'skipped', 'clear']) {
    const b = el('button', (current === s ? 'on ' : '') + 'st-' + s, s);
    b.onclick = () => claim(d.code.id, s, b);
    grid.append(b);
  }
  card.append(el('h3', 'sub', 'mark it for yourself · self-reported'), grid, note);
  wrap.append(card);
  if (d.siblings?.length) {
    wrap.append(el('h3', 'sub', 'more from ' + d.code.brand));
    for (const s of d.siblings) wrap.append(row(s, openDetail));
  }
}
async function claim(id, s, btn) {
  const r = await fetch(API + '/api/leak/claim', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ u, id, state: s }) }).catch(() => null);
  if (!r?.ok) return;
  document.querySelectorAll('#detail .claimGrid button').forEach((b) => b.classList.remove('on'));
  if (s !== 'clear') btn.classList.add('on');
  const n = document.querySelector('#detail .mine');
  if (n) n.textContent = s === 'clear' ? 'not marked yet' : 'you marked this ' + s + ' · ' + new Date().toLocaleTimeString();
  loadClaims();
}

/* ---------- archive ---------- */
async function loadArchive(reset) {
  const win = Number($('#aWin').value);
  const p = new URLSearchParams({ u, q: $('#aQ').value, limit: '40', offset: String(reset ? 0 : Number($('#archList').dataset.off || 0)) });
  if ($('#aPlatform').value) p.set('platform', $('#aPlatform').value);
  if (win) p.set('since', String(win));
  const box = $('#archList');
  if (reset) { box.innerHTML = ''; for (let i = 0; i < 5; i++) box.append(el('div', 'skel')); box.dataset.off = '0'; }
  try {
    const d = await fetch(API + '/api/leak/feed?' + p).then((r) => r.json());
    if (reset) box.innerHTML = '';
    for (const it of d.items) box.append(row(it, openDetail));
    box.dataset.off = String(Number(box.dataset.off) + d.items.length);
    $('#aMore').classList.toggle('hidden', !d.more);
  } catch { $('#stale').classList.remove('hidden'); }
}

/* ---------- stats ---------- */
async function loadStatsView() {
  const box = $('#statsBody');
  box.innerHTML = '<div class="skel" style="height:200px"></div>';
  try {
    const s = await fetch(API + '/api/leak/stats').then((r) => r.json());
    box.innerHTML = '';
    const det = el('div', 'chart'); det.append(el('h3', 'sub', 'detections · last 7 days (peak ' + Math.max(...Object.values(s.byDay), 1) + ')'));
    const cv = el('canvas'); det.append(cv); box.append(det);
    const days = Object.keys(s.byDay).sort().slice(-7);
    const vals = days.map((d) => s.byDay[d]);
    const ctx = cv.getContext('2d');
    const W = cv.width = cv.clientWidth * 2, H = cv.height = 380;
    const max = Math.max(1, ...vals);
    ctx.strokeStyle = '#39ff9b'; ctx.fillStyle = '#39ff9b22'; ctx.lineWidth = 4;
    ctx.beginPath();
    vals.forEach((v, i) => {
      const x = (i / Math.max(1, vals.length - 1)) * (W - 60) + 30;
      const y = H - 46 - (v / max) * (H - 80);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke(); ctx.lineTo(W - 30, H - 46); ctx.lineTo(30, H - 46); ctx.fill();
    const today = new Date().toISOString().slice(0, 10);
    const partial = days[days.length - 1] === today;
    if (partial) {
      const x = W - 30, y = H - 46 - (vals[vals.length - 1] / max) * (H - 80);
      ctx.fillStyle = '#0b1013'; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8b9a92'; ctx.stroke();
      ctx.fillStyle = '#8b9a92'; ctx.font = '16px ui-monospace,monospace';
      ctx.fillText('today, partial', W - 160, H - 74);
    }
    ctx.fillStyle = '#8b9a92'; ctx.font = '18px ui-monospace,monospace';
    days.forEach((d, i) => {
      const x = (i / Math.max(1, vals.length - 1)) * (W - 60) + 30;
      ctx.fillText(d.slice(5), x - 16, H - 18);
      ctx.fillText(String(vals[i]), x - 8, H - 58 - (vals[i] / max) * (H - 80));
    });
    const plat = el('div', 'chart'); plat.append(el('h3', 'sub', 'detections by platform · 7 days'));
    const rows = Object.entries(s.byPlatform).sort((a, b) => b[1] - a[1]);
    const pmax = Math.max(1, ...rows.map((r) => r[1]));
    for (const [k, v] of rows) {
      const r = el('div', 'brow');
      r.append(el('span', '', k));
      const bar = el('i'); bar.style.width = Math.round((v / pmax) * 100) + '%';
      const track = el('div', 'btrack'); track.append(bar);
      r.append(track, el('b', '', String(v)));
      plat.append(r);
    }
    box.append(plat);
    const kpi = el('div', 'chart'); kpi.append(el('h3', 'sub', 'state'));
    for (const [k, v] of [['active now', s.active], ['expired', s.expired], ['generated all time', s.generated], ['median open window', Math.round(s.medianLatencyMs / 60000) + 'm']]) {
      const r = el('div', 'kv'); r.append(el('span', '', k), el('b', '', String(v))); kpi.append(r);
    }
    box.append(kpi);
  } catch { box.innerHTML = '<p class="warnbox">stats unavailable, retry.</p>'; }
}

/* ---------- claims ---------- */
async function loadClaims() {
  const c = await fetch(API + '/api/leak/claims?' + new URLSearchParams({ u })).then((r) => r.json()).catch(() => null);
  if (!c) return;
  const top = $('#claimTop');
  top.innerHTML = '';
  for (const [k, v] of [['checked today', c.today], ['all time', c.total], ['success', c.successRate + '%'], ['streak', c.streak + 'd']]) {
    const d = el('div'); d.append(el('b', '', String(v)), el('i', '', k)); top.append(d);
  }
  const grid = $('#claimGrid');
  grid.innerHTML = '';
  for (const [k, v] of [['claimed', c.claimed], ['exhausted', c.exhausted], ['expired', c.expired], ['skipped', c.skipped]]) {
    const b = el('button', '', `${k} ${v}`); b.onclick = () => { writeUrl({ claimed: k === 'claimed' ? 'yes' : '' }); show('feed'); loadFeed(true); }; grid.append(b);
  }
  const rec = $('#claimRecent');
  rec.innerHTML = '';
  for (const r of c.recent) {
    const n = el('div', 'row');
    n.append(el('div', 'val', fmtMoney(r.value)));
    const m = el('div'); m.append(el('div', 'meta', r.brand + ' · ' + r.spoiler), el('small', '', r.state + ' · ' + new Date(r.ts).toLocaleString()));
    n.append(m, el('span', 'tag', r.state));
    n.onclick = () => openDetail({ platform: r.platform, code: '' });
    rec.append(n);
  }
  if (!c.recent.length) rec.append(el('p', 'note', 'nothing checked off yet. claim from a code page.'));
}

/* ---------- alerts / settings / membership / ops ---------- */
async function loadAlerts() {
  const p = await fetch(API + '/api/leak/prefs?' + new URLSearchParams({ u })).then((r) => r.json()).catch(() => ({}));
  const card = $('#alertCard');
  card.innerHTML = '';
  const on = el('label', 'setRow');
  const cb = el('input'); cb.type = 'checkbox'; cb.checked = p.alerts?.enabled !== false;
  on.append(el('span', '', 'alerts enabled'), cb); card.append(on);
  for (const [id, label] of PLATS) {
    const r = el('label', 'setRow');
    const c = el('input'); c.type = 'checkbox'; c.checked = p.alerts?.[id] !== false; c.dataset.plat = id;
    r.append(el('span', '', label), c); card.append(r);
  }
  const mv = el('div', 'setRow');
  const mi = el('input'); mi.type = 'number'; mi.min = '0'; mi.value = p.alerts?.minValue ?? 5; mi.style.width = '88px';
  mv.append(el('span', '', 'min value $'), mi); card.append(mv);
  const qh = el('div', 'setRow');
  const qi = el('input'); qi.value = p.alerts?.quiet || '23-08'; qi.placeholder = '23-08';
  qh.append(el('span', '', 'quiet hours'), qi); card.append(qh);
  const dg = el('div', 'setRow');
  const dc = el('input'); dc.type = 'checkbox'; dc.checked = Boolean(p.alerts?.digest);
  dg.append(el('span', '', 'burst digest instead of one-by-one'), dc); card.append(dg);
  const save = el('button', 'copy', 'save alerts');
  save.onclick = async () => {
    const alerts = { enabled: cb.checked, minValue: Number(mi.value) || 0, quiet: qi.value, digest: dc.checked };
    for (const c of card.querySelectorAll('input[data-plat]')) alerts[c.dataset.plat] = c.checked;
    await fetch(API + '/api/leak/prefs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ u, alerts }) });
    save.textContent = 'saved';
  };
  card.append(el('p', 'note', 'one alert per code per user; quiet hours hold them for the digest.'), save);
}
async function loadSettings() {
  const p = await fetch(API + '/api/leak/prefs?' + new URLSearchParams({ u })).then((r) => r.json()).catch(() => ({}));
  const card = $('#setCard');
  card.innerHTML = '';
  const rows = [
    ['min value $', 'number', p.min_value ?? 2],
    ['currency', 'text', p.currency || 'usd'],
    ['density', 'text', p.density || 'cosy'],
    ['theme', 'text', p.theme || 'matriarch'],
  ];
  const inputs = {};
  for (const [label, type, val] of rows) {
    const r = el('div', 'setRow');
    const i = el('input'); i.type = type; i.value = val; i.style.width = '120px'; inputs[label] = i;
    r.append(el('span', '', label), i); card.append(r);
  }
  const mutedWrap = el('div', 'setRow');
  mutedWrap.append(el('span', '', 'muted platforms'));
  const chips = el('div', 'chips');
  for (const [id, label] of PLATS) {
    const b = el('button', 'chip' + (p.muted?.includes(id) ? ' on' : ''), label);
    b.onclick = () => b.classList.toggle('on');
    chips.append(b);
  }
  mutedWrap.append(chips); card.append(mutedWrap);
  const save = el('button', 'copy', 'save');
  save.onclick = async () => {
    const muted = [...chips.querySelectorAll('.chip.on')].map((b) => b.textContent.toLowerCase());
    await fetch(API + '/api/leak/prefs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ u, min_value: Number(inputs['min value $'].value) || 0, currency: inputs.currency.value, density: inputs.density.value, theme: inputs.theme.value, muted }) });
    save.textContent = 'saved';
  };
  card.append(save);
  const exp = el('button', 'ghost', 'export my data');
  exp.onclick = async () => {
    const [claims, prefs] = await Promise.all([
      fetch(API + '/api/leak/claims?' + new URLSearchParams({ u })).then((r) => r.json()),
      fetch(API + '/api/leak/prefs?' + new URLSearchParams({ u })).then((r) => r.json()),
    ]);
    const blob = new Blob([JSON.stringify({ id: u, claims, prefs }, null, 2)], { type: 'application/json' });
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'sektion-intel-' + u + '.json'; a.click();
  };
  card.append(exp);
  const del = el('button', 'ghost', 'delete my data');
  del.onclick = () => { if (confirm('clear local identity and prefs?')) { localStorage.removeItem('sz-intel-id'); localStorage.removeItem('sz-intel-name'); location.reload(); } };
  card.append(del);
}
function loadMembership() {
  const c = $('#memberCard');
  c.innerHTML = '';
  c.append(el('h3', 'sub', 'membership · no paywall'));
  c.append(el('p', 'note', 'every lane, every code, claims and archive are free. membership is the Discord and the drops, not a gate.'));
  const a = el('a', 'copy'); a.href = 'https://discord.gg/UQNa3x7ZUM'; a.textContent = 'join the discord'; a.style.display = 'inline-block'; a.style.marginTop = '12px';
  c.append(a);
  const list = el('div'); list.style.marginTop = '14px';
  for (const [k, v] of [['feed access', 'free'], ['archive 30d', 'free'], ['claims + streaks', 'free'], ['alerts', 'free, opt-in'], ['member perks', 'freebie drops, early ping']]) {
    const r = el('div', 'kv'); r.append(el('span', '', k), el('b', '', v)); list.append(r);
  }
  c.append(list);
}
async function loadOps() {
  const box = $('#opsBody');
  box.innerHTML = 'read only · no controls';
  try {
    const o = await fetch(API + '/api/leak/ops').then((r) => r.json());
    box.innerHTML = '<h3 class="sub">bot health</h3>';
    for (const [k, v] of [['status', o.bot.health], ['uptime', Math.round(o.bot.uptime / 60) + 'm'], ['lanes', o.bot.lanes], ['codes tracked', o.proof], ['median latency', o.latencyMs + 'm']]) {
      const r = el('div', 'kv'); r.append(el('span', '', k), el('b', '', String(v))); box.append(r);
    }
    box.append(el('h3', 'sub', 'lanes'));
    for (const l of o.lanes) {
      const r = el('div', 'kv');
      r.append(el('span', '', l.brand), el('b', '', l.active + ' active · last ' + Math.round((Date.now() - l.lastDetect) / 60000) + 'm'));
      box.append(r);
    }
    box.append(el('p', 'note', 'proof-check runs on every post; values are sourced, never guessed.'));
  } catch { box.textContent = 'ops unavailable'; }
}

/* ---------- routing ---------- */
function show(v) {
  document.querySelectorAll('.view').forEach((s) => s.classList.toggle('on', s.id === v));
  document.querySelectorAll('nav a, .bottom a').forEach((a) => a.classList.toggle('on', a.dataset.view === v));
  $('#sheet').classList.add('hidden');
  if (v === 'feed') loadFeed(true);
  if (v === 'archive') { loadArchive(true); }
  if (v === 'stats') loadStatsView();
  if (v === 'claims') loadClaims();
  if (v === 'alerts') loadAlerts();
  if (v === 'settings') loadSettings();
  if (v === 'membership') loadMembership();
  if (v === 'ops') loadOps();
  window.scrollTo({ top: 0 });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-view]');
  if (a) { e.preventDefault(); show(a.dataset.view); history.replaceState(null, '', '#' + a.dataset.view); }
});
$('#moreNav').onclick = () => $('#sheet').classList.toggle('hidden');
$('#sheetClose').onclick = () => $('#sheet').classList.add('hidden');

/* filters */
readUrl();
chip();
$('#fToggle').onclick = () => $('#filters').classList.toggle('open');
for (const id of ['#fTld', '#fState', '#fMin', '#fReq', '#fClaimed']) $(id).onchange = () => { writeUrl(); loadFeed(true); };
$('#fSort').onchange = () => { state.sort = $('#fSort').value; writeUrl(); loadFeed(true); };
$('#q').oninput = () => { writeUrl(); clearTimeout(window.__qt); window.__qt = setTimeout(() => loadFeed(true), 260); };
$('#more').onclick = () => loadFeed(false);
$('#aWin').onchange = () => loadArchive(true);
$('#aQ').oninput = () => { clearTimeout(window.__at); window.__at = setTimeout(() => loadArchive(true), 260); };
$('#aPlatform').onchange = () => loadArchive(true);
$('#aMore').onclick = () => loadArchive(false);
for (const [id, label] of PLATS) $('#aPlatform').append(new Option(label, id));

const deep = location.pathname.match(/\/code\/([^/]+)\/([^/]+)/);
if (deep) openDetail({ platform: deep[1], code: decodeURIComponent(deep[2]) });
else show((location.hash || '#feed').slice(1) || 'feed');

loadStats();
$('#stale').onclick = () => { $('#stale').classList.add('hidden'); loadStats(); loadFeed(true); };
setInterval(loadStats, 30000);
setInterval(pollNew, 20000);
