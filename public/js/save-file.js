// Portable, self-contained backup. No login tokens, no executable files.
// uint32LE JSON length | UTF-8 manifest | image blobs in manifest order.
const LIMIT=8*1024**2;
export function cleanSave(obj) {
  const state=obj?.format==='zar-ve-kul' && obj.version===1 ? obj.state : obj;
  if(state?.v!==1 || !state.players || !state.scenes || !state.actors) throw Error('Oyun kaydı tanınmadı.');
  const clean=JSON.parse(JSON.stringify(state,(k,v)=>k==='token'||k==='mediaKey'?undefined:v));
  for(const p of Object.values(clean.players)) p.online=false;
  return {format:'zar-ve-kul',version:1,state:clean};
}
export function refs(data) {
  return [...new Set(JSON.stringify(data).match(/\/up\/[\w.-]+\.(?:png|jpg|webp)\b/g)||[])];
}
export async function packArchive(input,getImage) {
  const data=cleanSave(input),images=[],blobs=[];
  for(const name of refs(data)){
    const blob=await getImage(name);
    images.push([name,blob.size]);blobs.push(blob);
  }
  const manifest=new TextEncoder().encode(JSON.stringify({data,images}));
  const prefix=new ArrayBuffer(4);
  new DataView(prefix).setUint32(0,manifest.length,true);
  return new Blob([prefix,manifest,...blobs],{type:'application/octet-stream'});
}
export async function unpackArchive(file) {
  const invalid=()=>{throw Error('Yedek eksik veya geçersiz.');};
  if(file.size<4) invalid();
  const length=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0,true);
  let offset=4+length;
  if(length>LIMIT+1024**2 || offset>file.size) invalid();
  const manifest=JSON.parse(await file.slice(4,offset).text());
  const data=cleanSave(manifest.data),images=new Map();
  const allowed=new Set(refs(data));
  for(const [name,size] of manifest.images) {
    if(!allowed.delete(name) || !Number.isInteger(size) || size<1 || size>9_000_000) invalid();
    images.set(name,file.slice(offset,offset+size));offset+=size;
  }
  if(offset!==file.size || allowed.size) invalid();
  return {data,images};
}
