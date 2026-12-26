// Run with node --test server/game.test.js. No live rooms, ports or save files.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from './room.js';
import * as R from '../shared/rules.js';
import {ACTS} from '../shared/data.js';

function setup() {
  const S = Room.fresh('TEST1', 'Kervansaray');
  const room = new Room(S, () => {});
  const E = room.E;
  E.pause = async () => {};
  E.isAI = () => false;
  const map = room.addNode('empty');
  const sid = S.scene = map.id;
  const hero = room.makePC('p', { name: 'Borgan', race: 'human', class: 'fighter',
    abil: {str:16, con:14} }, true);
  S.actors[hero.id] = hero;
  S.phase = 'play';
  const n = S.plan.nodes[sid];
  return {room, E, S, map, sid, n, hero};
}

function tavern() {
  const ctx = setup();
  const {room, S, n, sid} = ctx;
  n.gate = 1;
  n.goal = {k:'talk', t:'Belgar ile konuş', xp:40, gold:5, flag:'iz'};
  n.npcs = [{n:'Karan', mon:'commoner', role:'inn'}, {n:'Belgar', mon:'commoner', role:'quest'}];
  room.populate(sid);
  n.seen = 1;
  S.journal.push({sid, k:'quest', t:n.goal.t, xp:40, gold:5, done:0});
  const [inn, npc] = ['Karan','Belgar'].map(name => Object.values(S.actors).find(a=>a.name===name));
  return {...ctx, inn, npc};
}

test('Hancıya ödeme ve başka birinin açık kapı etkisi Belgar görevini bitirmez', async () => {
  const {room, S, n, hero, inn, npc} = tavern();
  assert.equal(n.goal.speaker, npc.id);
  room.talkTo(hero, inn, inn.talk.start);
  await room.talkPick(hero, 0);
  assert.equal(hero.gold, 20);
  await room.talkFx(hero, inn, {open:1, gate:1});
  assert.equal(n.gate, 1);
  assert.ok(!n.goal.done);
  assert.equal(S.journal[0].done, 0);
  assert.equal(hero.xp, 0);
  npc.name = 'Yeni isim';
  await room.talkFx(hero, npc, {quest:1});
  await room.talkFx(hero, npc, {quest:1});
  assert.equal(n.goal.done, 1);
  assert.equal(S.journal[0].done, 1);
  assert.equal(hero.xp, 40 * S.set.xpMul);
  assert.equal(S.stash.gold, 5);
});
test('Yan karakterin ölümü görevi etkilemez, hedef ölürse yol açılır ve ödül verilmez', () => {
  const {room, n, E, S, sid, hero, inn, npc} = tavern();
  E.die(inn);
  assert.ok(!n.goal.done);
  const dest = room.addNode('empty').id;
  assert.ok(room.shut(sid, dest, {a:sid}));
  E.die(npc);
  assert.equal(room.shut(sid, dest, {a:sid}), '');
  assert.equal(n.goal.failed, 1);
  assert.equal(S.journal[0].failed, 1);
  assert.equal(S.journal[0].xp, 0);
  assert.equal(room.view(false).plan.seen.find(x=>x.id===sid).g, '');
  assert.ok(!S.plan.flags?.iz);
  room.goalDone(sid);
  assert.equal(hero.xp, 0);
  assert.equal(S.stash.gold, 0);
});
test('Eski kayıtta ölü kişi ile konuşma hedefi yalnız bir kez kapanır', () => {
  const {S, n, npc} = tavern();
  delete n.goal.speaker;
  npc.dead = true;
  const reload = data => new Room(JSON.parse(JSON.stringify(data)),()=>{}).S;
  const saved = reload(S);
  assert.equal(saved.journal[0].failed, 1);
  assert.deepEqual(reload(saved).journal, saved.journal);
});
test('DM tarafından verilen genel konuşma hedefi isme bağlı değildir', () => {
  const {room, n, sid, inn, npc} = tavern();
  n.goal = {k:'talk', t:'Biriyle konuş'};
  room.bindSpeaker(sid);
  assert.ok(room.isSpeaker(sid,inn) && room.isSpeaker(sid,npc));
});
test('Üçüncü başarı sayaçları temizler, yeni hasar sıfırdan sayılır',async()=>{
  const {E, hero} = setup();
  hero.hp=0; hero.ds={s:2,f:2};
  hero.effects.push({d:1,m:{fate:10}});
  await E.deathSave(hero);
  assert.deepEqual(hero.ds, {s:0,f:0,stable:1});
  await E.damage(hero, [[1,'force']]);
  assert.deepEqual(hero.ds, {s:0,f:1});
  assert.ok(!hero.dead);
  await E.damage(hero, [[1,'force']], {crit:true});
  assert.ok(hero.dead);
});
test('Sıfır canda azami can kadar hasar ölümcüldür',async()=>{
  for (const amount of [11,12,13]) {
    const {E,hero} = setup();
    assert.equal(hero.hp,12);
    hero.hp=0;
    await E.damage(hero, [[amount,'force']]);
    assert.equal(!!hero.dead, amount>=12);
  }
});
test('Geçici can tüm hasarı emerse eski sayaç kaybolmaz',async()=>{
  const {E,hero} = setup();
  hero.hp=0; hero.ds={s:1,f:2}; hero.thp=5;
  await E.damage(hero, [[3,'force']]);
  assert.deepEqual(hero.ds,{s:1,f:2});
  assert.equal(hero.thp,2);
});
test('Ölüm kurtarmasında doğal 1 iki başarısızlık, 20 bir can ve oynanabilir tur verir',async()=>{
  const {E,hero,S} = setup();
  S.combat={order:[hero.id],i:0,round:1};
  hero.hp=0;
  hero.effects.push({d:1,m:{fate:1}});
  assert.equal(await E.startTurn(hero),false);
  assert.equal(hero.ds.f,2);
  hero.effects.push({d:1,m:{fate:20}});
  assert.equal(await E.startTurn(hero),true);
  assert.equal(hero.hp,1);
  assert.equal(hero.ds,null);
});
test('Kutsama ve avantajla 1600 olasılıktan 1570 isabet',()=>{
  const {E,hero,map,room,S} = setup();
  const b = room.spawn('commoner',hero.x+1,hero.y,'Hedef');
  b.x=hero.x+1; b.y=hero.y;
  b.sb.ac=11;
  const at=R.attacks(hero)[0];
  assert.equal(at.hit,5);
  E.addEffect(hero,ACTS.bless.ef);
  b.effects=[{d:1,c:['prone'], m:{}}];
  const ctx=R.atkContext(map,hero,b,at,[hero,b],S.set);
  assert.equal(ctx.ac,11);
  assert.equal(ctx.ad,1);
  assert.equal(ctx.pct,98);
});
test('Avantaj, dezavantaj ve işaretli ek zarlar tüm sonuçlarla uyuşur',()=>{
  const {hero,map,room,S} = setup();
  const b=room.spawn('commoner',hero.x+1,hero.y,'Hedef');
  const at=R.attacks(hero)[0];
  for (const adv of [-1,0,1]) for(const sign of [-1,1]) for(const ac of [9,15,20,24]) {
    b.sb.ac=ac;
    hero.effects=[{d:1,m:{atkDie:sign>0?'1d4':'-1d4',atkAdv:adv>0,atkDis:adv<0}}];
    const ctx=R.atkContext(map,hero,b,at,[hero,b],S.set);
    assert.equal(ctx.ad,adv);
    let hits=0;
    for(let x=1;x<=20;x++)for(let y=1;y<=20;y++)for(let z=1;z<=4;z++){
      const d=adv>0?Math.max(x,y):adv<0?Math.min(x,y):x;
      if(d===20 || d!==1 && d+at.hit+sign*z>=ac)hits++;
    }
    assert.equal(ctx.pct,Math.round(hits/16));
  }
});
