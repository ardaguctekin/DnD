import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { cleanMon, cleanItem, cleanSpell } from '../shared/extra.js';
const root = 'dist/static';
rmSync(root, { recursive: true, force: true });
cpSync('public', root, {recursive:true});
cpSync('shared', root + '/shared', {recursive:true});
const pack = {monsters:{},items:{},spells:{}};
for (const f of readdirSync('icerik').sort()) {
  if (!f.endsWith('.json') || f.startsWith('ORNEK')) continue;
  const data = JSON.parse(readFileSync('icerik/'+f, 'utf8').replace(/^\uFEFF/, ''));
  for (const k in pack) for (const [id,value] of Object.entries(data[k] || {}))
    pack[k]['x_'+id.replace(/^x_/,'').replace(/\W/g,'')] =
      ({monsters:cleanMon,items:cleanItem,spells:cleanSpell})[k](value);
}
writeFileSync(root+'/icerik.json', JSON.stringify(pack));
const index = root+'/index.html';
writeFileSync(index,readFileSync(index,'utf8').replace('<head>', '<head><meta name="zk-cloud" content="1">'));
writeFileSync(root+'/_headers', '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  Cache-Control: no-cache\n');
let count = 0, bytes = 0, max = 0;
for (const f of readdirSync(root,{recursive:true})) {
  const st=statSync(root+'/'+f);
  if (!st.isFile() || f==='_headers') continue;
  if (st.size > 25*1024**2 || ++count > 20000) throw Error('Workers Free dosya sınırı: '+f);
  bytes+=st.size;
  max=Math.max(max,st.size);
}
console.log({count, bytes, largest:max});
