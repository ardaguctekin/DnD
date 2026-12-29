import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Slots } from './storage.mjs';
import { campaignSummary } from '../server/campaign.js';
import { knownCampaigns, loadCampaigns, resumeRequest } from '../public/js/campaigns.js';

function storage(data) {
  return {length:Object.keys(data).length, key:i=>Object.keys(data)[i], getItem:k=>data[k]??null};
}

test('Reads old SQLite envelopes and week-old saves with no time limit', () => {
  const state={code:'ROOM1',v:1,name:'Kış',phase:'setup',players:{p:{token:'test',role:'dm'}}};
  const slots=Object.create(Slots.prototype);
  const weekAgo=Date.now()-7*86400000;
  for(const savedAt of [undefined,weekAgo]) {
    slots.read=()=>new TextEncoder().encode(JSON.stringify({schema:1,state,savedAt}));
    const saved=slots.record('auto');
    assert.deepEqual(slots.load('auto'),state);
    const item=campaignSummary(saved.state,'test',saved.savedAt);
    assert.equal(item.savedAt,savedAt??null);
    assert.equal(item.name,'Kış');
    assert.equal(item.role,'dm');
  }
});

test('Only current members can read public campaign details',()=>{
  const state={code:'ROOM1',name:'Yol',phase:'play',scene:'inn',dmScene:'vault',dmNotes:'private',
    players:{p:{token:'player-key',role:'player'},q:{token:'old-key',kicked:true}},
    time:{d:2},combat:{round:4},scenes:{inn:{n:'Han'},vault:{n:'DM only'}}};
  for (const key of [null,'','old-key','wrong']) assert.equal(campaignSummary(state,key,10),null);
  assert.deepEqual(campaignSummary(state,'player-key',10),{
    code:'ROOM1',name:'Yol',phase:'play',role:'player',scene:'Han',day:2,round:4,savedAt:10
  });
});

test('Continue discovers existing keys, sorts saves, tolerates failed rooms and never leaks tokens',async()=>{
  const data=storage({'tok:ROOM1':'a-token','tok:ROOM2':'b-token','tok:ROOM3':'c-token',
    'tok:ROOM4':'d-token','tok:ROOM5':'e-token','tok:ROOM6':'','tok:../XX':'bad',nm:'name',last:'ROOM1'});
  assert.deepEqual(knownCampaigns(data),['ROOM1','ROOM2','ROOM3','ROOM4','ROOM5']);
  assert.equal(resumeRequest(data,'../XX'),null);
  assert.equal(resumeRequest(data,'ROOM6'),null);
  assert.deepEqual(resumeRequest(data,'ROOM2'),{c:'join',code:'ROOM2',token:'b-token'});
  let active=0,peak=0;
  const list=await loadCampaigns(data,async(path,options)=>{
    const code=options.headers['x-room'];
    assert.equal(path,'/api/campaign');
    assert.equal(options.method,'POST');
    assert.equal(options.headers['x-token'],data.getItem('tok:'+code));
    peak=Math.max(peak,++active);
    await Promise.resolve();
    active--;
    if(code==='ROOM3') throw Error('offline');
    if(code==='ROOM4') return Response.json({}, {status:403});
    return Response.json({code,name:'Aynı ad',savedAt:({ROOM1:20,ROOM2:30})[code]??null});
  });
  assert.equal(peak,3);
  assert.deepEqual(list.slice(0,3).map(x=>x.code),['ROOM2','ROOM1','ROOM5']);
  assert(list.slice(3).every(x=>x.error));
  assert(!JSON.stringify(list).includes('-token'));
  assert.deepEqual(await loadCampaigns(storage({last:'ROOM2'})),[]);
});
