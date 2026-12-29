import { setIcons } from './susle.js';
// Ortak durum ve küçük yardımcılar
import * as R from '/shared/rules.js'; import { ACTS, ITEMS, CLASSES, RACES } from '/shared/data.js'; import { MONSTERS } from '/shared/monsters.js';
export const S = { actors: {} }, U = { pid: null, sel: null, cur: null, tab: 'sheet', hot: 'all', busy: false, sheet: null, logs: [], unread: 0, tool: null, dmtab: 'fight', follow: true, panel: false };
export const pf = { ui: innerWidth >= 2300 ? 1.25 : innerHeight < 740 ? .85 : 1, names: 'hov', log: 1, ask: 1, spd: 1, fol: 1, flt: 1, coach: 1, tts: 0, ...(() => { try { return JSON.parse(localStorage.pf || '{}'); } catch { return {}; } })() }; export const savePf = () => { try { localStorage.pf = JSON.stringify(pf); } catch { } }; U.follow = !!pf.fol;
export const $ = s => document.querySelector(s); export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let IC = {}; export const loadIcons = async () => { IC = await (await fetch('/assets/icons.json', { cache: 'no-cache' })).json(); setIcons(IC); }; export const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 512 512" aria-hidden="true">${IC[n] || IC['cog'] || ''}</svg>`;
/** Masayı kuran */ export const isHost = () => S.players?.[U.pid]?.role === 'dm';
/** DM koltuğunda oturan: oyuncu gözüyle oynayan masa kurucusu burada sayılmaz */ export const isDM = () => isHost() && !(S.players[U.pid].eye && S.phase !== 'setup'); export const all = () => Object.values(S.actors); export const act = id => S.actors[id]; export const pcs = () => all().filter(R.isPC); export const mine = a => !!a && (isDM() || a.owner === U.pid); export const own = a => !!a && a.owner === U.pid; export const sel = () => act(U.sel); export const curA = () => S.combat ? act(S.combat.order[S.combat.i]) : null; export const inC = a => !!S.combat && !!a && S.combat.order.includes(a.id); export const myTurn = () => { const a = curA(); return !!a && mine(a) && !(R.isPC(a) && a.bot); };
export const colorOf = a => R.isPC(a) ? S.players?.[a.owner]?.color || '#5fb7a5' : a.team === 'foe' ? '#e0503f' : a.team === 'pc' ? '#5cc48a' : '#d6c36a'; export const here = () => all().filter(a => a.scene === S.map?.id);
let ws = null; export const net = { on: null, close: null }; let n = 0; const acks = new Map();
export const cloud=!!document.querySelector('meta[name="zk-cloud"]');
export function connect(first) {
  return new Promise((res,rej)=>{
    let suffix='';
    if(cloud) {
      if(first.c==='create') {
        suffix='?new=1';
        if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
          const roomKey=prompt('Yeni masa açma anahtarı');
          if(!roomKey) return rej(Error('Masa açılmadı.'));
          first={...first,roomKey};
        }
      } else suffix='?room='+encodeURIComponent(first.code);
    }
    const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws'+suffix);
    ws?.close();
    ws=socket;
    let ready=Promise.resolve(),opened=false;
    socket.onopen=()=>{opened=true;socket.send(JSON.stringify(first));res();};
    socket.onerror=()=>rej(new Error('Sunucuya bağlanılamadı.'));
    socket.onmessage=e=>{
      const m=JSON.parse(e.data);
      if(m.hi && cloud) {
        ready=fetch('/api/session',{method:'POST',headers:{'x-room':m.hi.code,'x-token':m.hi.token}})
          .then(r=>{if(!r.ok) throw Error();})
          .catch(()=>toast('Görsel oturumu açılamadı. Sayfayı yenile.'));
      }
      ready.then(()=>{
        if(socket!==ws) return;
        if(m.reload) return location.reload();
        if(m.ack!==undefined) {const f=acks.get(m.ack);acks.delete(m.ack);f?.();return;}
        net.on(m);
      });
    };
    socket.onclose=e=>{
      if(socket!==ws) return;
      for(const f of acks.values()) f();
      acks.clear();
      if(e.code===4003 || e.code===4010) {
        if(U.joined) {U.joined=false;toast('Oturum durdu. Yeniden bağlanmak için sayfayı yenile.');}
        return;
      }
      if(opened) net.close?.();
    };
  });
}
export function send(c, o = {}) {
  if (ws?.readyState !== 1) return Promise.resolve();
  const k = ++n;
  ws.send(JSON.stringify({ c, _n: k, ...o }));
  // These messages go straight to the server and have no command acknowledgement.
  if (c === 'ping' || c === 'chat' || c === 'ans') return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(() => { if (acks.delete(k)) resolve(); }, 90000);
    acks.set(k, () => { clearTimeout(timer); resolve(); });
  });
}
export function checkSaveReady() {
  if (ws?.readyState !== 1) throw Error('Kayıt için bağlantının kurulmasını bekle.');
  // The HTTP save request could otherwise overtake the last WebSocket command.
  if (acks.size) throw Error('Son hamle tamamlanınca tekrar kaydet.');
}
let tt; export function toast(t) { const d = document.createElement('div'); d.textContent = t; $('#toast').append(d); setTimeout(() => d.remove(), 3100); }
export function banner(t, s = '', cl = '') { $('#banner').className = cl; $('#banner').innerHTML = `<div>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</div>`; clearTimeout(tt); tt = setTimeout(() => $('#banner').innerHTML = '', cl ? 1500 : 2200); }
export const fmt = t => esc(t).replace(/@(.+?)@/g, '<span class="nm">$1</span>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)_(.+?)_(?=$|\s)/g, '$1<i>$2</i>');
export function html(el, h) { if (el._h === h) return false; const f = document.activeElement; if (el.contains(f) && /INPUT|TEXTAREA|SELECT/.test(f.tagName)) { el._p = h; return false; } const st = [...el.querySelectorAll('[data-scroll]'), el].map(x => [x.dataset?.scroll, x.scrollTop]); el._h = h; el.innerHTML = h; for (const [k, v] of st) { const q = k ? el.querySelector(`[data-scroll="${k}"]`) : el; if (q) q.scrollTop = v; } return true; }
export const A = {}; export const redraw = { f: () => { } }; export const draw = () => redraw.f();
export function modal(h, cls = '') { const m = $('#modal'); m._h = null; m.className = cls; m.innerHTML = h; m.querySelector('[autofocus]')?.focus(); return m; } export const closeModal = () => { const m = $('#modal'); m._k = null; m.className = ''; m.innerHTML = ''; m._h = null; }; A.close = closeModal; export const win = (t, b, w = '') => `<div class="win ${w}" role="dialog" aria-label="${esc(t)}"><h2>${esc(t)}</h2><button class="x" data-do="close" aria-label="Kapat">✕</button>${b}</div>`;
export function confirmBox(t, yes, f) { modal(win(t, `<div class="row"><button class="btn pri grow" data-do="yes">${esc(yes)}</button><button class="btn grow" data-do="close">Vazgeç</button></div>`)); A.yes = () => { closeModal(); f(); }; }
export async function shrink(file, max = 2200) { const u = URL.createObjectURL(file), im = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('Resim okunamadı.')); i.src = u; }); const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); return { b: await new Promise(r => c.toBlob(r, 'image/jpeg', .86)), w: c.width, h: c.height }; }
export async function upload(file, max) { const { b, w, h } = await shrink(file, max); const r = await fetch('/upload', { method: 'POST', body: b, headers: { 'x-room': S.code, 'x-token': localStorage['tok:' + S.code] || '' } }); if (!r.ok) throw new Error('Yüklenemedi.'); return { ...(await r.json()), w, h }; }
export const pickFile = acc => new Promise(r => { const i = document.createElement('input'); i.type = 'file'; i.accept = acc; i.onchange = () => r(i.files[0]); i.click(); }); export const saveFile = (n, o) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o)], { type: 'application/json' })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
export { R, ACTS, ITEMS, CLASSES, RACES, MONSTERS };
