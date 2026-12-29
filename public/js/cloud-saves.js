// Both servers can save on demand. Only the cloud server keeps a separate checkpoint.
import { A,S,cloud,modal,win,toast,confirmBox,isHost,closeModal,checkSaveReady } from './state.js';
import { packArchive, unpackArchive, refs, cleanSave } from './save-file.js';

async function post(route,body) {
  const res=await fetch(route,{method:'POST',redirect:'error',headers:{
    'x-room':S.code,'x-token':localStorage['tok:'+S.code]||''
  },body});
  const d=await res.json().catch(()=>null);
  if(!res.ok || !d) throw Error(d?.error || 'Kayıt hizmeti yanıt vermiyor.');
  return d;
}
let busy=false;
async function run(fn) {
  if(!isHost() || busy) return;
  busy=true;
  try { await fn(); }
  catch(e) { toast(e.message); }
  finally {busy=false;}
}
A.cloudSaves=()=>{
  if(!isHost()) return;
  const info = cloud
    ? 'Devam Et son otomatik kaydı açar. Her masada bir de elle kayıt bulunabilir. Yeniden kaydedersen önceki elle kaydın üzerine yazılır.'
    : 'Oyun otomatik kaydolur. Şimdi kaydedersen güncel durum hemen diske yazılır.';
  modal(win('Kampanya kayıtları','<div class="stk">'+
    '<p>'+info+'</p>'+
    '<button class="btn pri" data-do="saveNow">Şimdi kaydet</button>'+
    '<button class="btn" data-do="saveExit">Kaydet ve ana ekrana dön</button>'+
    (cloud ?
    '<button class="btn" data-do="loadNow">Elle kaydedilen noktaya dön</button>'+
    '<button class="btn" data-do="recoverNow">Son geri yüklemeyi geri al</button>'+
    '<button class="btn" data-do="exportNow">Görsellerle birlikte yedek indir</button>'+
    '<button class="btn" data-do="importNow">Kayıt dosyasını içe aktar</button>'+
    '<p class="mut">Yedek DM notlarını da içerir. Oyuncu anahtarları dahil edilmez. Başka masadan gelen kahramanları DM yeniden dağıtabilir.</p>' : '')+'</div>'));
};
const save=exit=>run(async()=>{
  checkSaveReady();
  const result=await post('/api/save');
  if(result.ok!==true) throw Error('Kayıt doğrulanamadı. Tekrar dene.');
  if(exit) return A.leave();
  closeModal(); toast('Kampanya kaydedildi.');
});
A.saveNow=()=>save(false);
A.saveExit=()=>save(true);
const load=(route)=>confirmBox('Tüm masa geri yüklensin mi? Herkes yeniden bağlanacak.','Geri yükle',
  ()=>run(async()=>{await post(route);location.reload();}));
A.loadNow=()=>load('/api/restore');
A.recoverNow=()=>load('/api/previous');
A.exportNow=()=>run(async()=>{
  const data=await post('/api/export');
  const file=await packArchive(data,async path=>{
    const res=await fetch(path);
    if(!res.ok) throw Error('Görsel okunamadı. Yedek indirilmedi.');
    return res.blob();
  });
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);
  a.download=S.code+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.zk-backup';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
});
A.importNow=()=>{
  const input=document.createElement('input');
  input.type='file';input.multiple=true;
  input.accept='.zk-backup,.json,.png,.jpg,.webp';
  input.onchange=()=>run(async()=>{
    const files=Array.from(input.files);
    const saves=files.filter(f=>/\.(zk-backup|json)$/i.test(f.name));
    if(saves.length!==1) throw Error('Tek bir kayıt seç.');
    const file=saves[0];
    const {data,images}=file.name.endsWith('.zk-backup') ? await unpackArchive(file) :
      {data:cleanSave(JSON.parse(await file.text())),images:new Map(files.map(f=>['/up/'+f.name,f]))};
    const names=refs(data);
    if(names.some(name=>!images.has(name))) throw Error('JSON ile birlikte saves/up içindeki görselleri de seç.');
    confirmBox('Yalnızca kendi yedeğini yükle. Mevcut oyuna dönebilmek için bir kopya saklanacak.','İçe aktar',
      ()=>run(async()=>{
        let raw=JSON.stringify(data);
        for(const name of names) {
          // Reuse assets on same-table restore. Rebind copies to a different table.
          if(name.startsWith('/up/'+S.code+'-')) {
            const existing=await fetch(name);
            if(existing.ok){ await existing.body?.cancel(); continue; }
          }
          const {url}=await post('/upload',images.get(name));
          raw=raw.replaceAll(name,url);
        }
        await post('/api/import',raw);
        location.reload();
      }));
  });
  input.click();
};
