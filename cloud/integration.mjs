// Real loopback WebSockets + the SQLite backend of workerd, never a paid resource.
import { Room } from '../server/room.js';
import { GENI } from '../shared/maps.js';
import { cleanSave } from '../public/js/save-file.js';
import { loadCampaigns, resumeRequest } from '../public/js/campaigns.js';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import WebSocket from '../server/vendor/ws/index.js';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
const dir=mkdtempSync(join(tmpdir(),'zk-test-'));
const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'));
const key=randomUUID(), peers=[];
let mf,origin;
async function start(revision){
  // First boot runs the exact release bundle. A second, distinct version
  // adds a marker to /link, without modifying the persistence code.
  const original=readFileSync('dist/check/worker.js','utf8');
  const script=revision===1 ? original : original.replace('lan: [], cloud: true','lan: [], cloud: true, testRevision: 2');
  const opts=convertV4MiniflareOptions({name:config.name,modules:true,script,
    compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags,
    cf:false,bindings:{ROOM_KEY:key},durableObjects:{ROOMS:{className:'GameTable',useSQLite:true}},
    assets:{...config.assets,routerConfig:{has_user_worker:true}}});
  opts.resourcePersistencePath=dir;
  mf=new Miniflare(opts);
  origin=(await mf.ready).origin;
  const res=await fetch(origin+'/link');
  assert.equal(res.status,200);
  assert.equal((await res.json()).testRevision,revision===2?2:undefined);
}
async function until(fn,why) {
  for(let i=0;i<300;i++){ if(fn()) return; await delay(30); }
  throw Error('Zaman aşımı: '+why);
}
async function connect(first,expectError=false){
  const url=origin.replace('http:','ws:')+'/ws?'+(first.c==='create'?'new=1':'room='+first.code);
  const socket=new WebSocket(url,{origin});
  const client={socket,state:{},acks:0,msgs:[],errors:[]};
  peers.push(client);
  socket.on('message',data=>{
    const m=JSON.parse(data);
    if(m.err) client.errors.push(m.err);
    if(m.toast) client.msgs.push(m.toast);
    if(m.hi) client.hi=m.hi;
    if(m.reset) { client.state={}; client.woke=true; }
    if(m.p) Object.assign(client.state,m.p);
    for(const k of m.del||[]) delete client.state[k];
    if(m.ack) client.acks=m.ack;
  });
  client.cmd=async(c,obj={})=>{
    const n=client.acks+1;
    socket.send(JSON.stringify({c,...obj,_n:n}));
    await until(()=>client.acks===n || client.errors.length,c+' ACK');
    assert.deepEqual(client.errors,[]);
  };
  await once(socket,'open');
  socket.send(JSON.stringify(first));
  await until(()=>client.errors.length||client.state.players,'join');
  if(expectError) assert(client.errors.length);
  else assert.deepEqual(client.errors,[]);
  return client;
}
function api(w,route,body=null){
  return fetch(origin+route,{method:'POST',headers:{Origin:origin,'x-token':w.hi.token,'x-room':w.hi.code},body});
}
async function success(w,route,body){

  const res=await api(w,route,body);
  const d=await res.json();
  assert.equal(res.status,200,route+' '+d.error);
  return d;
}
async function closeAll(){
  const live=peers.splice(0).filter(p=>p.socket.readyState===1);
  await Promise.all(live.map(async p=>{const done=once(p.socket,'close');p.socket.close(); const timeout=setTimeout(()=>p.socket.terminate(),1500);await done;clearTimeout(timeout);}));
  await delay(200);
}
async function test(){
  await start(1);
  for(const p of ['/','/oda/ABCDE','/shared/rules.js','/assets/hareket.bin','/icerik.json','/js/state.js','/js/campaigns.js']) {
    const res=await fetch(origin+p);
    assert.equal(res.status,200,p);
    await res.arrayBuffer();
  }
  assert.equal((await fetch(origin+'/server/room.js')).status,404);
  await connect({c:'create',player:'Fail'},true);
  const dm=await connect({c:'create',player:'DM',name:'Test',roomKey:key});
  const code=dm.hi.code;
  const setup=await success(dm,'/api/campaign');
  assert.equal(setup.phase,'setup');
  assert.equal(setup.manual,false);
  await success(dm,'/api/save');
  assert.equal((await success(dm,'/api/campaign')).manual,true);
  const others=await Promise.all([1,2,3,4].map(i=>connect({c:'join',player:'Player '+i,code})));
  const party=[dm,...others];
  const tickets=party.map(p=>p.hi);
  await until(()=>party.every(p=>Object.values(p.state.players).filter(x=>x.online).length===5),'presence');
  console.log('PASS: static files, 4 independent players + DM, room key and presence');
  await connect({c:'join',code,token:'invalid'},true);
  await dm.cmd('dm:set',{d:{ai:false,aggro:false}});
  await dm.cmd('plan:add',{g:'empty'});
  for(const [i,p] of others.entries())
    await p.cmd('pc:new',{d:{name:'Hero '+i,class:'fighter',race:'human',abil:{str:16,con:14}}});
  await dm.cmd('plan:begin');
  const ids=others.map(p=>Object.values(dm.state).find(a=>a?.owner===p.hi.pid && a.kind==='pc')?.id);
  assert(ids.every(Boolean));
  await dm.cmd('dm:spawn',{mon:'goblin',team:'foe',x:10,y:10});
  const goblin=Object.values(dm.state).find(a=>a?.kind==='mon' && a.team==='foe');
  assert(goblin);
  await dm.cmd('dm:actor',{id:ids[0],d:{hp:5}});
  await others[1].cmd('dm:actor',{id:ids[0],d:{hp:2}});
  assert(others[1].msgs.some(t=>t.includes('DM')));
  await dm.cmd('dm:notes',{t:'private'});
  const session=await api(dm,'/api/session');
  const cookie=session.headers.get('set-cookie')?.split(';')[0];
  assert(cookie);
  const image=Buffer.alloc(700000,0);
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64').copy(image);
  const {url}=await success(dm,'/upload',image);
  assert.equal((await fetch(origin+url)).status,403);
  const otherDM=await connect({c:'create',player:'Other',name:'Other',roomKey:key});
  for(const token of ['', otherDM.hi.token]) {
    const forbidden=await api({hi:{code,token}},'/api/campaign');
    assert.equal(forbidden.status,403);
    assert(!JSON.stringify(await forbidden.json()).includes('Test'));
  }
  const otherSession=await api(otherDM,'/api/session');
  const otherCookie=otherSession.headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(origin+url,{headers:{cookie:otherCookie}})).status,403);
  assert.equal((await success(otherDM,'/api/export')).state.dmNotes,'');
  await dm.cmd('dm:img',{url,t:'map'});
  assert.deepEqual(Buffer.from(await (await fetch(origin+url,{headers:{cookie}})).arrayBuffer()),image);
  console.log('PASS: isolated tables, private image, multipart SQLite storage');
  await dm.cmd('dm:start',{ids:[...ids,goblin.id]});
  await dm.cmd('dm:turn',{id:ids[0]});
  await until(()=>party.every(p=>p.state.combat?.order[p.state.combat.i]===ids[0]),'turn 1');
  await others[0].cmd('end',{id:ids[0]});
  await until(()=>party.every(p=>p.state.combat.order[p.state.combat.i]!==ids[0]),'end turn');
  for(const p of party) {
    assert.deepEqual(p.state.combat,dm.state.combat);
    assert.equal(p.state['a:'+ids[0]].hp,5);
    assert(!JSON.stringify(p.state).includes(dm.hi.token));
    if(p!==dm) assert.notEqual(p.state.dmNotes,'private');
  }
  console.log('PASS: combat, HP, turn change and role-filtered patches on 5 sockets');
  for (const path of ['/api/save','/api/export','/api/restore','/api/import'])
    assert.equal((await api(others[0],path,'{}')).status,403);
  await success(dm,'/api/save');
  const snap=await success(dm,'/api/export');
  assert.equal(snap.state.players[dm.hi.pid].role,'dm');
  assert.equal(snap.state.actors[ids[0]].hp,5);
  assert(snap.state.actors[ids[0]].inv.length && snap.state.scenes[snap.state.scene]);
  assert(snap.state.plan.nodes[snap.state.scene].seen);
  assert.deepEqual(snap.state.combat,dm.state.combat);
  assert(!JSON.stringify(snap).includes('"token"'));
  assert(!JSON.stringify(snap).includes('"mediaKey"'));
  assert.equal(snap.state.dmNotes,'private');
  assert(snap.state.cloudRetry);
  assert(snap.state.cloudUndo.length);
  assert.equal(snap.state.img.url,url);
  assert.equal((await api(dm,'/api/import','{"format":"broken"}')).status,400);

  await mf.unsafeEvictDurableObject(config.name,'GameTable',{name:code,webSockets:'hibernate'});

  await dm.cmd('dm:notes',{t:'after hibernation'});
  await until(()=>party.every(p=>p.woke && p.state.players && Object.values(p.state.players).every(x=>x.online)),'wake');
  const last=await success(dm,'/api/export');
  assert.equal(last.state.dmNotes,'after hibernation');
  console.log('PASS: hibernation, wake, GM endpoints, sanitized backup');
  await closeAll();
  await mf.dispose();
  await start(2);
  // Bring back only the existing browser keys. No "last" shortcut or in-memory game.
  const keys=new Map([otherDM.hi,dm.hi].map(h=>['tok:'+h.code,h.token]));
  const browser={length:keys.size,key:i=>[...keys.keys()][i],getItem:k=>keys.get(k)??null};
  const list=await loadCampaigns(browser,(route,opts)=>
    fetch(origin+route,{...opts,headers:{...opts.headers,Origin:origin}}));
  assert.equal(list.length,2);
  assert.equal(list.find(x=>x.code===otherDM.hi.code).name,'Other');
  const selected=list.find(x=>x.code===code);
  assert.equal(selected.name,last.state.name);
  assert.equal(selected.role,'dm');
  assert.equal(selected.manual,true);
  assert.equal(selected.phase,'play');
  assert.equal(selected.scene,last.state.scenes[last.state.scene].n);
  assert.equal(selected.round,last.state.combat.round);
  assert(selected.savedAt>0);
  const playerRes=await api(others[0],'/api/campaign');
  assert.match(playerRes.headers.get('cache-control'),/no-store/);
  const player=await playerRes.json();
  assert.deepEqual(Object.keys(player).sort(),['code','day','name','phase','role','round','savedAt','scene']);
  assert.equal(player.role,'player');
  assert.equal(player.savedAt,selected.savedAt);
  console.log('PASS: Continue lists two saved campaigns after restart without joining or changing either');
  const resumed=[];
  for (const {token,pid} of tickets) {
    const p=await connect(pid===dm.hi.pid ? resumeRequest(browser,selected.code) : {c:'join',code,token});
    assert.equal(p.hi.pid,pid);
    resumed.push(p);
  }
  const host=resumed[0];
  const resumedSave=await success(host,'/api/export');
  assert.deepEqual(resumedSave,last);
  assert.deepEqual(Buffer.from(await (await fetch(origin+url,{headers:{cookie}})).arrayBuffer()),image);
  console.log('PASS: separate runtime, changed bundle, exact game state & 5 identities restored');
  await success(host,'/api/restore');
  await closeAll();
  const again=await connect({c:'join',code,token:tickets[0].token});
  assert.deepEqual(await success(again,'/api/export'),snap);
  await success(again,'/api/import',JSON.stringify(last));
  await closeAll();
  const back=await connect({c:'join',code,token:tickets[0].token});
  assert.deepEqual(await success(back,'/api/export'),last);
  await success(back,'/api/previous');
  await closeAll();
  const final=await connect({c:'join',code,token:tickets[0].token});
  assert.deepEqual(await success(final,'/api/export'),snap);
  const rejoin=await connect({c:'join',code,token:tickets[1].token});
  await final.cmd('dm:role',{pid:rejoin.hi.pid,role:'kick'});
  await until(()=>rejoin.socket.readyState!==1,'kick');
  assert.equal((await api(rejoin,'/api/session')).status,403);
  assert.equal((await api(rejoin,'/api/campaign')).status,403);
  await connect({c:'join',code,token:tickets[1].token},true);
  console.log('PASS: manual snapshot, restore, export, import, rollback and kick');
  const legacy=new Room(Room.fresh('TEST1','Old campaign'),()=>{});
  const owner=legacy.join({send(){}},null,'local');
  const maps=Object.keys(GENI);
  for(let i=0;i<40;i++) {
    const map=legacy.addNode(maps[i%maps.length]);
    map.notes='Eski mekan '.repeat(950);
  }
  const pc=legacy.makePC(owner,{name:'Kaan',race:'human',class:'fighter'});
  legacy.S.actors[pc.id]=pc;
  const raw=JSON.stringify(cleanSave(legacy.S));
  assert(Buffer.byteLength(raw)>512*1024);
  await success(final,'/api/import',raw);
  await closeAll();
  const moved=await connect({c:'join',code,token:tickets[0].token});
  const migrated=(await success(moved,'/api/export')).state;
  assert.deepEqual(migrated.scenes,JSON.parse(raw).state.scenes);
  assert.equal(migrated.actors[pc.id].owner,tickets[0].pid);
  console.log('PASS: migrate 40 local maps and character across multiple SQLite rows');
}
try{await test();} finally{await closeAll();await mf?.dispose();rmSync(dir,{recursive:true,force:true});}
