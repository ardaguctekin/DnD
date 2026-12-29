// Synchronous SQLite transactions. A truncated write must never replace a good save.
export const STATE_BYTES = 8 * 1024 * 1024;
export const IMAGE_BYTES = 9_000_000;
const CHUNK = 512 * 1024;
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8',{fatal:true});

export class Problem extends Error {
  constructor(status,message) { super(message); this.status=status; }
}
export function check(ok,message='Geçersiz kayıt.',status=400) {
  if (!ok) throw new Problem(status,message);
}
export class Slots {
  constructor(storage) {
    this.store = storage;
    this.sql = storage.sql;
    this.exists=!!this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='chunks'").toArray().length;
  }
  ensure() {
    if(this.exists) return;
    this.sql.exec('CREATE TABLE IF NOT EXISTS chunks (slot TEXT, part INTEGER, body BLOB NOT NULL, PRIMARY KEY(slot,part)) WITHOUT ROWID');
    this.exists=true;
  }
  read(slot) {
    if(!this.exists) return null;
    const pieces = this.sql.exec('SELECT body FROM chunks WHERE slot=? ORDER BY part',slot).toArray();
    if (!pieces.length) return null;
    const out = new Uint8Array(pieces.reduce((n,x)=>n+x.body.byteLength,0));
    let pos=0;
    for (const {body} of pieces) { out.set(new Uint8Array(body),pos); pos+=body.byteLength; }
    return out;
  }
  write(slot,bytes) {
    this.ensure();
    this.store.transactionSync(()=>{
      let i=0;
      for(let off=0;off<bytes.length;off+=CHUNK)
        this.sql.exec('INSERT INTO chunks VALUES(?,?,?) ON CONFLICT(slot,part) DO UPDATE SET body=excluded.body',
          slot,i++,bytes.slice(off,off+CHUNK).buffer);
      this.sql.exec('DELETE FROM chunks WHERE slot=? AND part>=?',slot,i);
    });
  }
  save(slot,state) {
    const bytes = enc.encode(JSON.stringify({schema:1,savedAt:Date.now(),state}));
    check(bytes.length<=STATE_BYTES,'Kayıt 8 MiB sınırını aştı.',413);
    this.write(slot,bytes);
  }
  has(slot) {
    return this.exists && !!this.sql.exec('SELECT 1 FROM chunks WHERE slot=? LIMIT 1',slot).toArray().length;
  }
  load(slot) { return this.record(slot)?.state ?? null; }
  record(slot) {
    const bytes = this.read(slot);
    if(!bytes) return null;
    const data = JSON.parse(dec.decode(bytes));
    check(data.schema===1 && data.state?.v===1,'Kayıt sürümü desteklenmiyor.',409);
    return data;
  }
  image(name,bytes) {
    const used=this.sql.exec("SELECT coalesce(sum(length(body)),0) AS total FROM chunks WHERE slot LIKE 'img:%'").one().total;
    check(used+bytes.length<=128*1024**2,'Oda için 128 MiB görsel alanı doldu.',413);
    this.write('img:'+name,bytes);
  }
}
export async function bodyBytes(req,max) {
  check(req.body && Number(req.headers.get('content-length')||0)<=max,'Dosya sınırı aşıldı.',413);
  const parts = [];
  let n=0;
  for await(const chunk of req.body) {
    n+=chunk.byteLength;
    check(n<=max,'Dosya sınırı aşıldı.',413);
    parts.push(chunk);
  }
  const bytes=new Uint8Array(n);
  let i=0;
  for(const p of parts){ bytes.set(p,i); i+=p.byteLength; }
  return bytes;
}
export function format(bytes) {
  const starts=(a,n=0)=>a.every((x,i)=>bytes[i+n]===x);
  if(starts([137,80,78,71,13,10,26,10])) return 'png';
  if(starts([255,216,255])) return 'jpg';
  if(starts([82,73,70,70]) && starts([87,69,66,80],8)) return 'webp';
  throw new Problem(415,'PNG, JPG ya da WebP yükle.');
}
export function portable(S) {
  const state=JSON.parse(JSON.stringify(S,(k,v)=>k==='token'||k==='mediaKey'?undefined:v));
  for(const p of Object.values(state.players)) p.online=false;
  return {format:'zar-ve-kul',version:1,state};
}
export function parse(text) {
  try {
    return JSON.parse(text,(k,v)=>{
      check(!['__proto__','constructor','prototype'].includes(k));
      return v;
    });
  } catch {throw new Problem(400,'Dosya geçerli bir oyun kaydı değil.');}
}
const dict=o=>o && typeof o==='object' && !Array.isArray(o);
export function restore(data,current,pid) {
  check(data?.format==='zar-ve-kul' && data.version===1,'Kayıt biçimi tanınmadı.');
  const S=data.state;
  check(S?.v===1 && dict(S.players) && dict(S.scenes) && dict(S.actors) && dict(S.set) &&
    Array.isArray(S.log) && Array.isArray(S.journal) && dict(S.stash) && dict(S.shop) &&
    ['setup','play'].includes(S.phase) && (!S.scene || S.scenes[S.scene]) &&
    (!S.plan || (dict(S.plan.nodes) && Array.isArray(S.plan.links))));
  for(const [id,s] of Object.entries(S.scenes)) {
    check(s?.id===id && Number.isInteger(s.w) && Number.isInteger(s.h) && s.w>0 && s.h>0 &&
      s.w<=48 && s.h<=48 && s.fl?.length===s.w*s.h && dict(s.ob),'Harita kaydı geçersiz.');
  }
  for(const [id,a] of Object.entries(S.actors)) {
    check(a?.id===id && ['pc','mon'].includes(a.kind) && (!a.scene||S.scenes[a.scene]) &&
      Number.isFinite(a.hp),'Karakter kaydı geçersiz.');
    if(a.owner && !Object.hasOwn(current.players,a.owner)) a.owner=pid;
  }
  if(S.combat){
    const {order,i}=S.combat;
    check(Array.isArray(order) && Number.isInteger(i) && i>=0 && i<order.length &&
      order.every(k=>Object.hasOwn(S.actors,k)),'Savaş sırası geçersiz.');
  }
  const allowed=['actors','scenes','scene','plan','stash','journal','time','codex','combat'];
  check(!S.cloudUndo || (Array.isArray(S.cloudUndo) && S.cloudUndo.length<=25));
  for(const frame of [S.cloudRetry,...(S.cloudUndo||[])].filter(Boolean)){
    check(dict(frame) && dict(frame.actors) && dict(frame.scenes) &&
      Object.keys(frame).every(k=>allowed.includes(k)),'Geri alma kaydı geçersiz.');
    for(const a of Object.values(frame.actors))
      if(a.owner && !Object.hasOwn(current.players,a.owner)) a.owner=pid;
  }
  // Never allow an imported file to grant, replace or revoke credentials.
  S.code=current.code;
  S.players=structuredClone(current.players);
  return S;
}
