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
  async function start(first){
    server=spawn(process.execPath,['server/server.js'],{
      env:{...process.env,SAVE_DIR:dir,PORT:String(port),CLOUDFLARED:'',OPEN_BROWSER:''},
      stdio:['ignore','pipe','inherit']});
    await once(server.stdout,'data',{signal:AbortSignal.timeout(6000)});
    const page=await (await fetch(host)).text();
    assert(page.includes('Zar ve Kül')&&!page.includes('zk-cloud'));
    assert(Array.isArray((await (await fetch(host+'/link')).json()).lan));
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
  await wait(2200);
  await stop();
  const again=await start({c:'join',code:gm.code,token:gm.token});
  assert.deepEqual(again,gm);
  await stop();
});
