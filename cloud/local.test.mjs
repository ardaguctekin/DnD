import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {createServer} from 'node:net';
import {test} from 'node:test';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import WebSocket from '../server/vendor/ws/index.js';

test('Local Node still serves the lobby and reloads an on-disk room', {timeout:20000}, async t=>{
  const dir=mkdtempSync(join(tmpdir(),'zk-local-'));
  const probe=createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port=probe.address().port,host='http://127.0.0.1:'+port;
  await new Promise(done=>probe.close(done));
  let server,socket;
  t.after(()=>{socket?.terminate();server?.kill();rmSync(dir,{force:true,recursive:true});});
  function api({code,token},route='/api/campaign') {
    return fetch(host+route,{method:'POST',headers:{'x-room':code,'x-token':token}});
  }
  async function start(first,beforeJoin){
    server=spawn(process.execPath,['server/server.js'],{
      env:{...process.env,SAVE_DIR:dir,PORT:String(port),CLOUDFLARED:'',OPEN_BROWSER:''},
      stdio:['ignore','pipe','inherit']});
    await once(server.stdout,'data',{signal:AbortSignal.timeout(6000)});
    const page=await (await fetch(host)).text();
    assert(page.includes('Zar ve Kül')&&!page.includes('zk-cloud'));
    assert(Array.isArray((await (await fetch(host+'/link')).json()).lan));
    if(beforeJoin) await beforeJoin();
    socket=new WebSocket(host.replace('http','ws')+'/ws');
    await once(socket,'open');
    const got=once(socket,'message');
    socket.send(JSON.stringify(first));
    const [message]=await got;
    const {hi}=JSON.parse(message);
    assert(hi?.token);
    return hi;
  }
  async function stop(){
    const closed=once(socket,'close'); socket.close();await closed;
    const exited=once(server,'exit');server.kill('SIGTERM');await exited;
  }
  const gm=await start({c:'create',name:'test',player:'local'});
  assert.equal((await api({...gm,token:'wrong'},'/api/save')).status,403);
  assert.deepEqual(await (await api(gm,'/api/save')).json(),{ok:true});
  await wait(2200);
  await stop();
  const again=await start({c:'join',code:gm.code,token:gm.token},async()=>{
    assert.equal((await api({...gm,token:'wrong'})).status,403);
    assert.equal((await api({...gm,code:'../AA'})).status,400);
    const summary=await (await api(gm)).json();
    assert.equal(summary.name,'test');
    assert.equal(summary.role,'dm');
    assert(summary.savedAt>0);
    assert(!JSON.stringify(summary).includes(gm.token));
  });
  assert.deepEqual(again,gm);
  await stop();
});
