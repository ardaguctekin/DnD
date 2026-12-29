import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import os from 'node:os'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module'; import { Room } from './room.js'; import { applyPack, cleanMon, cleanItem, cleanSpell } from '../shared/extra.js';
import { campaignSummary } from './campaign.js';
const { WebSocketServer } = createRequire(import.meta.url)('./vendor/ws/index.js');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PUB = path.join(ROOT, 'public'), SHR = path.join(ROOT, 'shared'), SAVE = process.env.SAVE_DIR || path.join(ROOT, 'saves'), UP = path.join(SAVE, 'up'); fs.mkdirSync(UP, { recursive: true });
const PORT = +process.env.PORT || 3777; const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
// ---- ev yapımı içerik klasörü: icerik/*.json açılışta okunur ----
const PACK = path.join(ROOT, 'icerik'), pack = { monsters: {}, items: {}, spells: {} }; try { for (const f of fs.readdirSync(PACK).filter(f => f.endsWith('.json') && !f.startsWith('ORNEK')).sort()) try { const d = JSON.parse(fs.readFileSync(path.join(PACK, f), 'utf8').replace(/^\uFEFF/, '')); let n = 0; for (const k in pack) for (const [i, v] of Object.entries(d[k] || {})) { pack[k]['x_' + i.replace(/^x_/, '').replace(/[^\w]/g, '')] = { monsters: cleanMon, items: cleanItem, spells: cleanSpell }[k](v); n++; } console.log(`İçerik paketi: ${f} (${n} parça)`); } catch (e) { console.error(`İçerik paketi okunamadı: ${f}: ${e.message}`); } } catch { } applyPack(pack);
// ---- odalar ve kayıt ----
const rooms = new Map(), timers = new Map(); const file = c => path.join(SAVE, c + '.json');
function write(r) {
  const f = file(r.S.code), t = f + '.tmp';
  try {
    fs.writeFileSync(t, JSON.stringify(r.S));
    fs.renameSync(t, f);
    return true;
  } catch (e) {
    // Keep the last good file intact even if the disk is full.
    console.error('Kayıt yazılamadı:', e.message);
    return false;
  }
}
const save = r => { if (timers.has(r)) return; timers.set(r, setTimeout(() => { timers.delete(r); write(r); }, 2000)); }; const flush = () => { for (const [r, t] of timers) { clearTimeout(t); write(r); } timers.clear(); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { closing = true; flush(); child?.kill(); process.exit(0); });
process.on('uncaughtException', e => console.error('Hata:', e)); process.on('unhandledRejection', e => console.error('Hata:', e));
function getRoom(code) { code = String(code || '').toUpperCase(); if (!/^[A-Z0-9]{5}$/.test(code)) return null; if (rooms.has(code)) return rooms.get(code); if (!fs.existsSync(file(code))) return null; try { const S = JSON.parse(fs.readFileSync(file(code), 'utf8')); for (const p of Object.values(S.players)) p.online = false; const r = new Room(S, save); rooms.set(code, r); const c = S.combat && S.actors[S.combat.order[S.combat.i]]; if (c && r.E.isAI(c)) { const g = ++r.E.gen; setTimeout(() => r.enqueue(() => r.E.runAI(c, g)), 4000); } return r; } catch (e) { console.error('Kayıt okunamadı', code, e.message); return null; } }
function newRoom(name) { const A = 'ABCDEFGHJKLMNPRSTUVYZ23456789'; let c; do c = Array.from({ length: 5 }, () => A[crypto.randomInt(A.length)]).join(''); while (fs.existsSync(file(c)) || rooms.has(c)); const r = new Room(Room.fresh(c, String(name || 'Yeni Macera').slice(0, 60)), save); rooms.set(c, r); save(r); return r; }
// ---- http ----
const cache = new Map();
function serve(req, res, f, long) {
  let st; try { st = fs.statSync(f); if (!st.isFile()) throw 0; } catch { res.writeHead(404); return res.end('Bulunamadı'); } const ext = path.extname(f), tag = `"${st.size}-${Math.floor(st.mtimeMs)}"`; if (req.headers['if-none-match'] === tag) { res.writeHead(304); return res.end(); }
  const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', ETag: tag, 'Cache-Control': long ? 'public, max-age=86400' : 'no-cache', 'X-Content-Type-Options': 'nosniff' }; const gz = /gzip/.test(req.headers['accept-encoding'] || '') && ['.html', '.js', '.css', '.json', '.glb', '.svg'].includes(ext);
  if (!gz) { res.writeHead(200, h); return fs.createReadStream(f).pipe(res); } let c = cache.get(f); if (!c || c.tag !== tag) { c = { tag, b: zlib.gzipSync(fs.readFileSync(f)) }; cache.set(f, c); } res.writeHead(200, { ...h, 'Content-Encoding': 'gzip', 'Content-Length': c.b.length }); res.end(c.b);
}
const safe = (base, p) => { const f = path.normalize(path.join(base, p)); return f.startsWith(base + path.sep) ? f : null; };
const server = http.createServer((req, res) => {
  let u; try { u = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (req.method === 'POST' && (u === '/api/campaign' || u === '/api/save')) {
    const code = req.headers['x-room'], token = req.headers['x-token'];
    const reply = (status, body) => {
      res.writeHead(status, {'Content-Type':'application/json', 'Cache-Control':'private, no-store'});
      res.end(JSON.stringify(body));
    };
    if (!/^[A-Z0-9]{5}$/.test(code || '')) return reply(400, {error:'Oda kodu geçersiz.'});
    const room = rooms.get(code);
    const denied = () => reply(403, {error:'Kayıt için yetkin yok.'});
    const failed = () => reply(503, {error:'Kayıt dosyasına erişilemedi.'});
    if (u === '/api/save') {
      if (campaignSummary(room?.S, token)?.role !== 'dm') return denied();
      if (room.asks.size) return reply(409, {error:'Devam eden hamlenin bitmesini bekle.'});
      return room.enqueue(() => {
        if (campaignSummary(room.S, token)?.role !== 'dm') return denied();
        return write(room) ? reply(200, {ok:true}) : failed();
      });
    }
    try {
      const stat = fs.statSync(file(code), {throwIfNoEntry:false});
      if (!room && !stat) return reply(404, {error:'Oda bulunamadı.'});
      // Do not start timers or AI just to read a saved room.
      const state = room?.S ?? JSON.parse(fs.readFileSync(file(code), 'utf8'));
      if (state.code !== code) return failed();
      const item = campaignSummary(state, token, stat?.mtimeMs);
      return item ? reply(200, item) : denied();
    } catch { return failed(); }
  }
  if (req.method === 'POST' && u === '/upload') { // resim yükleme: yalnızca odadaki oyuncular
    const r = getRoom(req.headers['x-room']), ok = r && Object.values(r.S.players).some(p => p.token === req.headers['x-token'] && !p.kicked); if (!ok) { res.writeHead(403); return res.end(); } const B = []; let n = 0; req.on('data', d => { n += d.length; if (n > 9e6) { res.writeHead(413); res.end(); req.destroy(); } else B.push(d); }); req.on('end', () => { if (res.writableEnded) return; const b = Buffer.concat(B); const t = b[0] === 0x89 && b[1] === 0x50 ? 'png' : b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null; if (!t) { res.writeHead(415); return res.end('PNG, JPG ya da WebP yükle.'); } const name = crypto.createHash('sha1').update(b).digest('hex').slice(0, 20) + '.' + t; fs.writeFileSync(path.join(UP, name), b); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ url: '/up/' + name })); }); return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (u === '/icerik.json') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(JSON.stringify(pack)); }
  if (u === '/link') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ url: tunnel(), lan: lan() })); }
  if (u === '/' || /^\/oda\/[A-Za-z0-9]{5}$/.test(u)) return serve(req, res, path.join(PUB, 'index.html')); let f; if (u.startsWith('/shared/')) f = safe(SHR, u.slice(8)); else if (u.startsWith('/up/')) f = safe(UP, u.slice(4)); else f = safe(PUB, u.slice(1)); if (!f) { res.writeHead(404); return res.end(); } serve(req, res, f, /^\/(fonts|up)\//.test(u));
});
// ---- internete açma: Cloudflare hızlı tüneli, olmazsa localhost.run (ssh) ----
let pub = process.env.PUBLIC_URL || null, child = null, fails = 0, closing = false; const tunnel = () => pub;
function openTunnel(kind) {
  if (process.env.PUBLIC_URL || closing) return; const cf = process.env.CLOUDFLARED; if (kind === 'cf' && !cf) return; let got = false, buf = '';
  const [cmd, args, re] = kind === 'cf' ? [cf, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], /https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com/] : ['ssh', ['-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30', '-R', `80:localhost:${PORT}`, 'nokey@localhost.run'], /https:\/\/[a-z0-9]+\.lhr\.life/];
  let c; try { c = child = spawn(cmd, args, { stdio: [kind === 'cf' ? 'ignore' : 'pipe', 'pipe', 'pipe'], windowsHide: true }); } catch { return; }
  const see = d => { buf = (buf + d).slice(-6000); const m = buf.match(re); if (m && !got) { got = true; fails = 0; pub = m[0]; console.log(`\n  ARKADASLARINA GONDER:  ${pub}\n  (Oyundaki "Davet et" dugmesi oda baglantisini hazir verir.)\n\n  Bu pencere acik kaldigi surece oyun calisir.\n`); } }; c.stdout.on('data', see); c.stderr.on('data', see);
  const giveUp = setTimeout(() => { if (!got) c.kill(); }, 45000); c.on('error', () => { }); c.on('close', () => { clearTimeout(giveUp); if (closing) return; if (got) { pub = null; console.log('  Baglanti koptu, yeni adres aliniyor...'); } if (++fails > 6) return console.log('  Internet baglantisi acilamadi. OKU-BENI dosyasindaki diger yollara bak.'); const next = kind === 'cf' && !got ? 'ssh' : cf ? 'cf' : 'ssh'; if (kind === 'cf' && !got) console.log('  Cloudflare baglanamadi, yedek yol deneniyor...'); setTimeout(() => openTunnel(next), 3000); });
}
// Some restricted hosts allow localhost but cannot enumerate LAN adapters.
const lan = () => {
  try {
    return Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${PORT}`);
  } catch { return []; }
};
// ---- websocket ----
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4e6 });
wss.on('connection', ws => {
  let room = null, tk = 60; const iv = setInterval(() => { tk = Math.min(60, tk + 15); }, 1000); ws.alive = true; ws.on('pong', () => { ws.alive = true; });
  ws.on('message', d => { if (--tk < 0) return; let m; try { m = JSON.parse(d); } catch { return; } if (!room) { if (m.c === 'create') { room = newRoom(m.name); room.join(ws, null, m.player); if (m.adv) room.enqueue(async () => { room.loadAdventure(String(m.adv)); room.sync(); }); } else if (m.c === 'join') { room = getRoom(m.code); if (!room) return ws.send(JSON.stringify({ err: 'Bu kodla bir oda bulunamadı.' })); if (!m.token && !m.player) { room = null; return ws.send(JSON.stringify({ need: 1 })); } if (m.token && !campaignSummary(room.S, m.token)) { room = null; return ws.send(JSON.stringify({ err:'Oturum geçersiz veya erişim kaldırıldı.' })); } if (!room.join(ws, m.token, m.player)) room = null; } return; } room.handle(ws, m); });
  ws.on('close', () => { clearInterval(iv); room?.leave(ws); }); ws.on('error', () => {});
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 25000);
server.on('error', e => { if (e.code === 'EADDRINUSE') { console.log(`\n  ${PORT} numarali kapi dolu: oyun zaten acik olabilir. http://localhost:${PORT} adresini dene.\n`); process.exit(1); } throw e; });
server.listen(PORT, () => { console.log(`\n  Zar ve Kul hazir.\n\n  Sen (DM):          http://localhost:${PORT}\n  Ayni agdakiler:    ${lan().join('  ') || '-'}`); if (process.env.CLOUDFLARED) { console.log('\n  Internet adresi aliniyor...'); openTunnel('cf'); } if (process.env.OPEN_BROWSER && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}`], { stdio: 'ignore', windowsHide: true }).on('error', () => { }); });
