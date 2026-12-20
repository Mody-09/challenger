// سيرفر لعبة "عالم كونكر" — Node.js + ws
process.env.TZ = 'Africa/Cairo';
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;
const DF = path.join(__dirname, 'data.json'), IDX = path.join(__dirname, 'index.html');

let S = { ent: {}, res: {} };
try { S = JSON.parse(fs.readFileSync(DF, 'utf8')); } catch (e) {}
let dirty = 0;
const save = () => { dirty = 1; };
setInterval(() => { if (dirty) { dirty = 0; fs.writeFile(DF, JSON.stringify(S), () => {}); } }, 5000);

const srv = http.createServer((q, r) => {
  if (q.url === '/healthz') { r.end('ok'); return; }
  fs.readFile(IDX, (e, d) => {
    if (e) { r.writeHead(500); r.end('index.html missing'); return; }
    r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    r.end(d);
  });
});
const wss = new WebSocketServer({ server: srv, maxPayload: 4096 });

const PL = new Map(); let nid = 1;
const CX = 1000, safe = p => Math.max(Math.abs(p.x - CX), Math.abs(p.y - CX)) < 160;
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').slice(0, n);
const num = (v, a, b, d) => { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const CLS = ['w', 'a', 'm'];
const send = (p, m) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(m)); };
const pad = n => String(n).padStart(2, '0');
const dk = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

// بطولة السبت 9 مساءً بتوقيت القاهرة (ساعة واحدة)
function nextEv() {
  const d = new Date(), n = new Date(d);
  n.setHours(21, 0, 0, 0);
  n.setDate(d.getDate() + (6 - d.getDay() + 7) % 7);
  if (n.getTime() + 3600000 < d.getTime()) n.setDate(n.getDate() + 7);
  return n;
}
function prevKey() { const n = nextEv(); n.setDate(n.getDate() - 7); return [dk(n), n]; }
function arState(p) {
  const n = nextEv(), now = Date.now(), open = now >= n.getTime() && now < n.getTime() + 3600000;
  const r = S.res[prevKey()[0]];
  return { t: 'ar', open, next: Math.max(0, n.getTime() - now), reg: !!(S.ent[dk(n)] && S.ent[dk(n)][p.tok]), last: r ? { champ: r.champ, n: r.n } : null };
}
function compute(k) {
  const real = Object.entries(S.ent[k] || {}).map(([tok, e]) => ({ tok, n: e.n, pw: e.pw })).sort((a, b) => a.tok > b.tok ? 1 : -1);
  if (!real.length) return;
  const avg = real.reduce((a, e) => a + e.pw, 0) / real.length, BN = ['خالد', 'سيف', 'ريم', 'نور', 'عمر', 'هدى', 'زياد', 'ليلى'];
  const E = real.slice(); let i = 0;
  while (E.length < 8 || (E.length & (E.length - 1))) { E.push({ tok: null, n: BN[i % 8], pw: avg * (0.6 + 0.4 * Math.random()) }); i++; }
  E.sort(() => Math.random() - 0.5);
  const duel = (a, b) => { let x = a * 10, y = b * 10; for (let j = 0; j < 200 && x > 0 && y > 0; j++) { y -= a * (0.5 + Math.random()); x -= b * (0.5 + Math.random()); } return x > 0; };
  let rd = E;
  while (rd.length > 1) { const nx = []; for (let j = 0; j < rd.length; j += 2) nx.push(duel(rd[j].pw, rd[j + 1].pw) ? rd[j] : rd[j + 1]); rd = nx; }
  S.res[k] = { champ: rd[0].n, tok: rd[0].tok, n: real.length, claimed: false };
  save();
}
setInterval(() => {
  const [k, n] = prevKey();
  if (Date.now() >= n.getTime() + 3600000 && S.ent[k] && !S.res[k]) compute(k);
}, 20000);

wss.on('connection', ws => {
  if (PL.size >= 100) { ws.close(); return; }
  const p = { ws, id: 'p' + (nid++), tok: '', n: 'لاعب', p: { x: 1000, y: 1070, c: 'w', l: 1, w: 0, n: 'لاعب' }, last: 0, cm: 0, by: {}, ok: 0 };
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    const now = Date.now();
    if (m.t === 'hi') {
      p.tok = clean(m.k, 40) || p.id; p.n = clean(m.n, 14) || 'لاعب';
      p.p.c = CLS.includes(m.c) ? m.c : 'w'; p.p.l = num(m.l, 1, 99, 1) | 0; p.p.n = p.n;
      p.ok = 1; PL.set(p.id, p); send(p, { t: 'hi', id: p.id }); return;
    }
    if (!p.ok) return;
    if (m.t === 'pr' && m.p && typeof m.p === 'object') {
      const q = m.p; p.n = clean(q.n, 14) || p.n;
      p.p = { x: num(q.x, 0, 2000, 1000), y: num(q.y, 0, 2000, 1070), c: CLS.includes(q.c) ? q.c : 'w', l: num(q.l, 1, 99, 1) | 0, w: num(q.w, 0, 1e6, 0), n: p.n };
    } else if (m.t === 'ev' && m.d && typeof m.d === 'object') {
      if (m.tp === 'chat') {
        if (now - p.cm < 800) return; p.cm = now;
        const t = clean(m.d.t, 120); if (!t) return;
        const o = JSON.stringify({ t: 'ev', tp: 'chat', from: p.id, d: { t } });
        for (const x of PL.values()) if (x.ws.readyState === 1) x.ws.send(o);
      } else if (m.tp === 'hit') {
        const t = PL.get(String(m.d.to)); if (!t || t === p || now - p.last < 120) return;
        if (safe(p.p) || safe(t.p) || Math.hypot(p.p.x - t.p.x, p.p.y - t.p.y) > 320) return;
        p.last = now; t.by[p.id] = now;
        send(t, { t: 'ev', tp: 'hit', from: p.id, d: { to: t.id, d: Math.round(num(m.d.d, 1, Math.max(40, p.p.w), 1)) } });
      } else if (m.tp === 'kill') {
        const k = PL.get(String(m.d.to)); if (!k || !p.by[k.id] || now - p.by[k.id] > 8000) return;
        delete p.by[k.id];
        send(k, { t: 'ev', tp: 'kill', from: p.id, d: { to: k.id, g: Math.round(num(m.d.g, 0, 2000 + p.p.l * 300, 0)) } });
      }
    } else if (m.t === 'ar') {
      send(p, arState(p));
    } else if (m.t === 'reg') {
      const n = nextEv(), now2 = Date.now();
      if (now2 >= n.getTime() && now2 < n.getTime() + 3600000) {
        const k = dk(n); S.ent[k] = S.ent[k] || {};
        S.ent[k][p.tok] = { n: p.n, pw: num(m.pw, 1, 1e6, 1) }; save();
        const ks = Object.keys(S.ent).sort(); while (ks.length > 6) delete S.ent[ks.shift()];
      }
      send(p, arState(p));
    } else if (m.t === 'claim') {
      for (const k in S.res) { const r = S.res[k]; if (r.tok && r.tok === p.tok && !r.claimed) { r.claimed = true; save(); send(p, { t: 'dm', n: 50 }); break; } }
    }
  });
  ws.on('close', () => { PL.delete(p.id); });
  ws.on('error', () => {});
});

setInterval(() => {
  if (PL.size < 2) return;
  const l = [...PL.values()].filter(x => x.ok).map(x => ({ id: x.id, p: x.p })), o = JSON.stringify({ t: 'pr', l });
  for (const x of PL.values()) if (x.ws.readyState === 1) x.ws.send(o);
}, 100);

srv.listen(PORT, () => console.log('Server on ' + PORT));
