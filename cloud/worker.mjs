import { DurableObject } from 'cloudflare:workers';
import { randomBytes, randomInt } from 'node:crypto';
import { CloudRoom } from './table.mjs';
import { campaignSummary } from '../server/campaign.js';
import { catalogs, emptyPack } from './catalog.mjs';
import { applyPack } from '../shared/extra.js';
import basePack from '../dist/static/icerik.json';
import { Slots, Problem, check, bodyBytes, format, parse, portable, restore, IMAGE_BYTES, STATE_BYTES } from './storage.mjs';

const alphabet='ABCDEFGHJKLMNPRSTUVYZ23456789';
const codeRE=/^[A-Z0-9]{5}$/;
const imageRE=/^\/up\/([A-Z0-9]{5})-([0-9a-f]{32})\.(png|jpg|webp)$/;
const privateHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...privateHeaders,...extra}});
const error=e=>e instanceof Problem ? json({error:e.message},e.status) : json({error:'İşlem tamamlanamadı. Kayıt alanını ve kotayı kontrol et.'},503);
const newCode=()=>Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('');
const dev=u=>['127.0.0.1','localhost','[::1]'].includes(u.hostname);
const send=(socket,msg)=>{ if(socket.readyState===1) socket.send(JSON.stringify(msg)); };

export default {
  async fetch(req,env) {
    try {
      const url=new URL(req.url), path=url.pathname;
      if(path==='/link') return json({url:url.origin,lan:[],cloud:true});
      if(/^\/oda\/[a-z0-9]{5}$/i.test(path)) return env.ASSETS.fetch(new URL('/',url));
      const im=imageRE.exec(path);
      const ws=path==='/ws';
      if(!ws && !im && path!=='/upload' && !path.startsWith('/api/')) return new Response(null,{status:404});
      if(!im) check(req.headers.get('Origin')===url.origin,'Geçersiz kaynak.',403);
      if(ws) check(req.headers.get('Upgrade')?.toLowerCase()==='websocket','WebSocket gerekli.',426);
      else check(req.method===(im?'GET':'POST'),'Yöntem desteklenmiyor.',405);
      const create=ws && url.searchParams.get('new')==='1';
      const code=create ? newCode() : (ws ? url.searchParams.get('room') : im?.[1] || req.headers.get('x-room'));
      check(codeRE.test(code||''),'Oda kodu geçersiz.');
      const stub=env.ROOMS.get(env.ROOMS.idFromName(code));
      const forwarded=new Request(req);
      forwarded.headers.set('x-room',code);
      return await stub.fetch(forwarded);
    } catch(e) { return error(e); }
  }
};

export class GameTable extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env);
    this.pack=emptyPack();
    this.loaded=false;
    this.room=null;
  }
  get db(){ return this.slots ??= new Slots(this.ctx.storage); }
  make(S) {
    for(const p of Object.values(S.players)) p.online=false;
    applyPack(basePack);
    const room=new CloudRoom(S,state=>{
      if(this.room===room) this.db.save('auto',state);
    },()=>{
      for(const socket of this.ctx.getWebSockets()){
        send(socket,{err:'Oyun kaydedilemedi. Son başarılı kayda dönülüyor.'});
        socket.close(4010,'Storage unavailable');
      }
      this.room=null;
      this.pack=emptyPack();
      this.loaded=false;
    });
    // Avoid spending the party's turns when no one is connected.
    const run=room.E.runAI.bind(room.E);
    room.E.runAI=(...args)=>room.conns.size && !room.retired ? run(...args) : undefined;
    return room;
  }
  current() {
    if(this.loaded) return this.room;
    const S=this.db.load('auto');
    if(S) {
      const r=this.room=this.make(S);
      for(const socket of this.ctx.getWebSockets()) {
        const meta=socket.deserializeAttachment();
        if(!meta?.pid) continue;
        const p=S.players[meta.pid];
        if(!p || p.kicked || socket.readyState!==1) continue;
        p.online=true;
        r.conns.set(socket,meta.pid);
        r.sent.set(socket,{});
        send(socket,{reset:1});
        r.sync(socket);
      }
      r.resume();
    }
    this.loaded=true;
    return this.room;
  }
  fetch(req) {
    return catalogs.run(this.pack,async()=>{
      try {
        const url=new URL(req.url), path=url.pathname, code=req.headers.get('x-room');
        if(path==='/ws') {
          const [client,server]=Object.values(new WebSocketPair());
          this.ctx.acceptWebSocket(server);
          server.serializeAttachment({code,create:url.searchParams.get('new')==='1',dev:dev(url),at:Date.now(),budget:60});
          return new Response(null,{status:101,webSocket:client});
        }
        // Reading the list must never wake the game engine or advance a turn.
        if(path==='/api/campaign') {
          const saved=this.db.record('auto');
          check(saved?.state.code===code,'Oda bulunamadı.',404);
          const item=campaignSummary(saved.state,req.headers.get('x-token'),saved.savedAt);
          check(item,'Oturum doğrulanamadı.',403);
          if(item.role==='dm') item.manual=this.db.has('manual');
          return json(item);
        }
        const im=imageRE.exec(path);
        const r=this.current();
        check(r && r.S.code===code,'Oda bulunamadı.',404);
        const cookie=req.headers.get('cookie')?.split(/;\s*/).find(s=>s.startsWith('zk'+code+'='))?.split('=')[1];
        const token=req.headers.get('x-token');
        const pid=Object.keys(r.S.players).find(id=>{
          const p=r.S.players[id];
          return !p.kicked && (im ? cookie && p.mediaKey===cookie : token && p.token===token);
        });
        check(pid,'Oturum doğrulanamadı.',403);
        let bytes=null;
        if(path==='/upload' || path==='/api/import') {
          if(path==='/api/import') check(r.isDM(pid),'Yalnızca DM kullanabilir.',403);
          bytes=await bodyBytes(req,path==='/upload'?IMAGE_BYTES:STATE_BYTES);
          check(this.room===r && !r.S.players[pid]?.kicked && r.S.players[pid]?.token===token,
            'Oturum değişti, tekrar dene.',409);
        }
        if(im) {
          const data=this.db.read('img:'+path);
          check(data,'Görsel bulunamadı.',404);
          return new Response(data,{headers:{...privateHeaders,'Content-Type':'image/'+(im[3]==='jpg'?'jpeg':im[3])}});
        }
        if(path==='/api/session') {
          const p=r.S.players[pid];
          if(!p.mediaKey){p.mediaKey=randomBytes(24).toString('hex');r.dirty();}
          return json({ok:true},200,{'Set-Cookie':'zk'+code+'='+p.mediaKey+'; HttpOnly; Path=/up/; SameSite=Strict'+(dev(url)?'':'; Secure')});
        }
        if(path==='/upload'){
          const name='/up/'+code+'-'+randomBytes(16).toString('hex')+'.'+format(bytes);
          this.db.image(name,bytes);
          return json({url:name});
        }
        check(r.isDM(pid),'Yalnızca DM kullanabilir.',403);
        check(!r.busy && !r.asks.size,'Devam eden hamlenin bitmesini bekle.',409);
        if(path==='/api/save') {
          const state=r.snapshot();
          this.ctx.storage.transactionSync(()=>{
            this.db.save('auto',state);
            this.db.save('manual',portable(state).state);
          });
          return json({ok:true});
        }
        if(path==='/api/export') return json(portable(r.S));
        if(path==='/api/restore' || path==='/api/import' || path==='/api/previous'){
          const source=bytes ? parse(new TextDecoder().decode(bytes)) :
            {format:'zar-ve-kul',version:1,state:this.db.load(path==='/api/previous'?'previous':'manual')};
          if(!bytes) check(source?.state,'İstenen kayıt bulunamadı.',404);
          const S=restore(source,r.S,pid);
          const refs=new Set(JSON.stringify(S).match(/\/up\/[\w.-]+\.(?:png|jpg|webp)\b/g)||[]);
          for(const ref of refs) check(imageRE.exec(ref)?.[1]===code &&
              this.db.sql.exec('SELECT 1 FROM chunks WHERE slot=? LIMIT 1','img:'+ref).toArray().length,
              'Eksik görsel var. Yedeğin görsellerini ekle.');
          const nextPack=emptyPack();
          const next=catalogs.run(nextPack,()=>this.make(S));
          catalogs.run(nextPack,()=>{next.view(true); next.view(false);});
          this.ctx.storage.transactionSync(()=>{
            this.db.save('previous',portable(r.S).state);
            this.db.save('auto',S);
          });
          r.suspend();
          this.pack=nextPack;
          this.room=next;
          for(const s of this.ctx.getWebSockets()) {
            send(s,{reload:1});
            s.close(4001,'Restored');
          }
          return json({ok:true});
        }
        return json({error:'Bulunamadı.'},404);
      } catch(e) {return error(e);}
    });
  }
  webSocketMessage(ws,raw) {
    return catalogs.run(this.pack,async()=>{
      try {
        const meta=ws.deserializeAttachment();
        check(meta && typeof raw==='string' && raw.length<=4e6,'Geçersiz ileti.');
        const now=Date.now();
        meta.budget=Math.min(60,meta.budget+(now-meta.at)*0.015)-1;
        meta.at=now;
        ws.serializeAttachment(meta);
        if(meta.budget<0) return send(ws,{toast:'Çok hızlı işlem. Biraz bekle.'});
        const m=parse(raw);
        check(m && typeof m.c==='string','Komut geçersiz.');
        if(!meta.pid && !meta.create)
          check(m.c==='join' && m.code===meta.code,'Oda kodu uyuşmuyor.');
        if(!meta.pid && meta.create) {
          check(m.c==='create','Geçersiz oda isteği.');
          check(this.env.ROOM_KEY ? m.roomKey===this.env.ROOM_KEY : meta.dev,
            'Masa açma anahtarı eksik veya yanlış.',403);
        }
        let r=this.current();
        if(!meta.pid) {
          if(meta.create){
            check(!r,'Kod dolu, yeniden dene.',409);
            r=this.room=this.make(CloudRoom.fresh(meta.code,String(m.name||'Yeni Macera').slice(0,60)));
          } else {
            check(m.c==='join' && m.code===meta.code && r,'Bu kodla bir oda bulunamadı.',404);
            if(!m.token && !m.player) { send(ws,{need:1}); ws.close(1000); return; }
            if(m.token) check(Object.values(r.S.players).some(p=>p.token===m.token && !p.kicked),
              'Oturum geçersiz veya erişim kaldırıldı.',403);
          }
          const empty=!r.conns.size;
          const pid=r.join(ws,meta.create?null:m.token,m.player);
          if(!pid) return;
          ws.serializeAttachment({...meta,pid,create:false});
          if(meta.create && m.adv) await r.enqueue(async()=>{r.loadAdventure(String(m.adv));r.sync();});
          if(empty) r.resume();
          return;
        }
        check(r && r.conns.get(ws)===meta.pid && !r.S.players[meta.pid]?.kicked,'Oturum sona erdi.',403);
        r.handle(ws,m);
        if(m.c==='chat' && m.t?.trim?.().startsWith('/')) r.dirty();
        if(m.c!=='ans' && m.c!=='ping') await r.q;
      } catch(e) {
        send(ws,{err:e instanceof Problem?e.message:'İşlem tamamlanamadı. Son kaydı kontrol et.'});
        ws.close(e instanceof Problem?4003:4010,'Request rejected');
      }
    });
  }
  webSocketClose(ws,code) {
    if(ws.readyState===2) ws.close(1000);
    return catalogs.run(this.pack,async()=>{
      if(!ws.deserializeAttachment()?.pid) return;
      const r=this.current();
      if(!r?.conns.has(ws)) return;
      if(r.conns.size===1) {
        const pid=r.conns.get(ws);
        r.conns.delete(ws);
        r.sent.delete(ws);
        r.S.players[pid].online=false;
        clearTimeout(r.tt); clearTimeout(r.ct);
        r.E.gen++;
        for(const q of r.asks.values()) q.done(false);
        await r.q;
        if(this.room===r && !r.conns.size) {
          r.dirty(); r.suspend(); this.loaded=false; this.room=null; this.pack=emptyPack();
        }
      } else r.leave(ws);
    });
  }
  webSocketError(ws){return this.webSocketClose(ws,1011);}
}
