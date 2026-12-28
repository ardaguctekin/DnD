import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { portable, parse, restore, Slots, STATE_BYTES } from './storage.mjs';
import { cleanSave, refs, packArchive, unpackArchive } from '../public/js/save-file.js';
import { catalogs,emptyPack } from './catalog.mjs';
import { ITEMS } from '../shared/data.js';
import { applyPack } from '../shared/extra.js';
import { setTimeout as delay } from 'node:timers/promises';

function setup(){
  const S=Room.fresh('AB123','Deneme');
  const r=new Room(S,()=>{});
  const s=r.addNode('empty');
  S.scene=s.id;S.phase='play';
  r.join({send(){}},null,'GM');
  const pid=Object.keys(S.players)[0];
  const a=r.makePC(pid,{name:'Can',race:'human',class:'fighter'});
  S.actors[a.id]=a;
  S.players[pid].mediaKey='secret';
  S.scenes[s.id].bg={url:'/up/old.png'};
  return {S,pid,a};
}
test('A legacy saves/CODE.json becomes portable before sending any bytes',()=>{
  const {S}=setup();
  const portableFile=cleanSave(JSON.parse(JSON.stringify(S)));
  assert.deepEqual(portableFile,portable(S));
  assert(!JSON.stringify(portableFile).includes('secret'));
  for(const p of Object.values(S.players)) assert(!JSON.stringify(portableFile).includes(p.token));
  assert.deepEqual(refs(portableFile),['/up/old.png']);
});
test('Backup archive includes its artwork and rejects truncation',async()=>{
  const {S}=setup();
  const art=new Blob([new Uint8Array(780123).fill(7)]);
  const archive=await packArchive(S,async()=>art);
  const {data,images}=await unpackArchive(archive);
  assert.deepEqual(data,portable(S));
  assert.deepEqual(await images.get('/up/old.png').arrayBuffer(),await art.arrayBuffer());
  await assert.rejects(unpackArchive(archive.slice(0,-1)));
});
test('An import cannot replace the receiving table, logins, roles or kick list',()=>{
  const {S,pid}=setup();
  const other=setup();
  const x=portable(other.S);
  x.state.players[pid]={role:'player',token:'bad'};
  const dest=restore(x,S,pid);
  assert.equal(dest.code,S.code);
  assert.deepEqual(dest.players,S.players);
  assert.equal(dest.actors[other.a.id].owner,pid);
});
test('Invalid versions, damaged maps and invalid initiative do not replace a save',()=>{
  const {S,pid}=setup(), before=structuredClone(S);
  for(const change of [
    x=>x.version=200, x=>x.state.v=200,
    x=>x.state.combat={order:['unknown'],i:0},
    x=>x.state.scenes[S.scene].fl=[],
    x=>x.state.cloudUndo=[{players:{},actors:{},scenes:{}}]
  ]) {
    const x=portable(S);change(x);assert.throws(()=>restore(x,S,pid));
  }
  assert.throws(()=>parse('{"__proto__":{}}'));
  assert.deepEqual(S,before);
});
test('A too-large checkpoint fails before entering the SQLite transaction',()=>{
  const slots=new Slots({sql:{exec(){return {toArray:()=>[]}}},transactionSync(){assert.fail();}});
  assert.throws(()=>slots.save('auto',{text:'x'.repeat(STATE_BYTES)}),{status:413});
});
test('Homebrew entries cannot leak between concurrent room contexts',async()=>{
  await Promise.all(['A','B'].map((n,i)=>catalogs.run(emptyPack(),async()=>{
    applyPack({items:{x_ring:{n,hb:true}}});
    await delay(i?3:10);
    assert.equal(ITEMS.x_ring.n,n);
    assert(Object.keys(ITEMS).includes('x_ring'));
  })));
  assert.equal(ITEMS.x_ring,undefined);
});
