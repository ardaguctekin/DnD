// Çizgi roman çizgili insansı figürler. Gövdeler MakeHuman (CC0) anatomisi üstüne kurulup kumaşı, zırhı ve mürekkep çizgileri önceden pişirilmiştir.
import * as T from '/vendor/three.js'; import { U } from './land.js'; import { SUS, uni } from './susle.js';
const KK = ['hips', 'spine', 'chest', 'head', 'upperarml', 'lowerarml', 'wristl', 'handl', 'upperarmr', 'lowerarmr', 'wristr', 'handr', 'upperlegl', 'lowerlegl', 'footl', 'toesl', 'upperlegr', 'lowerlegr', 'footr', 'toesr'];
const F = {}, TL = new T.TextureLoader(); export const have = n => F[n];
export async function loadFig(n) {
  if (F[n]) return F[n]; const r = await fetch(`/assets/fig/${n}.fig`); if (!r.ok) throw Error(n); const ab = await r.arrayBuffer(), hd = new Uint32Array(ab, 0, 3), al = v => v + (4 - v % 4) % 4, o1 = 16 + al(hd[0]), o2 = o1 + al(hd[1]); const tx = async (o, l) => { const u = URL.createObjectURL(new Blob([new Uint8Array(ab, o, l)], { type: 'image/webp' })); try { return await TL.loadAsync(u); } finally { URL.revokeObjectURL(u); } }; const b = ab.slice(16, 16 + hd[0]), [t, nm] = await Promise.all([tx(o1, hd[1]), tx(o2, hd[2])]); if (F[n]) return F[n];
  for (const x of [t, nm]) { x.anisotropy = 4; x.wrapS = x.wrapT = T.ClampToEdgeWrapping; } const L = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), o = 4 + L, A = H.a, N = H.nv;
  const pi = new Int16Array(b, o + A.p, N * 3), P = new Float32Array(N * 3); for (let i = 0; i < P.length; i++) P[i] = pi[i] / 32767 * H.sc; const g = new T.BufferGeometry(), at = (k, a, s, nz) => g.setAttribute(k, new T.BufferAttribute(a, s, nz));
  const no = new Float32Array(N * 3), n8 = new Int8Array(b, o + A.n, N * 3); for (let i = 0; i < no.length; i++) no[i] = n8[i] / 127;
  at('position', P, 3); at('normal', no, 3); at('uv', new Float32Array(new Uint16Array(b, o + A.u, N * 2)).map(v => v / 65535), 2); at('mid', new Float32Array(new Uint8Array(b, o + A.m, N)), 1); at('skinIndex', new Uint8Array(b, o + A.si, N * 4), 4); at('skinWeight', new Uint8Array(b, o + A.sw, N * 4), 4, true);
  // kontur için aynı noktadaki normallerin ortalaması
  const mp = new Map(), sn = new Float32Array(N * 3), key = i => pi[i * 3] * 4294967296 + pi[i * 3 + 1] * 65536 + pi[i * 3 + 2]; for (let i = 0; i < N; i++) { const k = key(i); let v = mp.get(k); if (!v) mp.set(k, v = [0, 0, 0]); for (let j = 0; j < 3; j++) v[j] += no[i * 3 + j]; } for (let i = 0; i < N; i++) { const v = mp.get(key(i)), l = Math.hypot(...v) || 1; for (let j = 0; j < 3; j++) sn[i * 3 + j] = v[j] / l; } at('sn', sn, 3);
  const X = H.x32 ? new Uint32Array(b, o + A.x, H.nx) : new Uint16Array(b, o + A.x, H.nx), geo = {}; for (const k in H.grp) { const [s, c] = H.grp[k], q = new T.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(new T.BufferAttribute(X.slice(s, s + c), 1)); geo[k] = q; }
  return F[n] = { n, geo, t, nm, rig: H.rig };
}
const GL = `
uniform vec3 pal[14];uniform vec3 uRim;uniform float uGlow;varying float vMid;varying vec3 vBP;`;
/** Çizgi roman malzemesi: sert gölge basamakları, kalem taraması, mürekkep, kenar ışığı. */
const WIND = `#include <begin_vertex>
{float cw=clamp((2.02-position.y)/1.6,0.,1.);cw*=cw;float ct=uWind.z,ph=position.x*3.+position.y*2.4;transformed.z-=cw*(uWind.y*(1.+.25*sin(ct*9.+ph))+.035*sin(ct*1.7+ph));transformed.x-=cw*(uWind.x*.9+.03*sin(ct*1.3+ph*.7)+uWind.w*.05*sin(ct*8.+ph));transformed.y+=cw*(abs(uWind.y)*.45+abs(uWind.x)*.2);}`;
export function celMat(f, pal, o = {}) {
  const m = new T.MeshStandardMaterial({ map: f.t, normalMap: f.nm, roughness: 1, metalness: 0, side: T.DoubleSide }); m.normalScale.set(1.25, 1.25); const SU = o.sus && uni(o.sus.sp, o.sus); const PU = { value: pal }, RU = { value: new T.Color(o.rim || '#8fd8ff') }, GU = { value: o.glow ? 1 : 0 }; m.userData.pal = PU; m.userData.rim = RU;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { pal: PU, uRim: RU, uGlow: GU }, SU ? { ...SU, uKan: o.sus.kan } : {}); if (o.wind) { s.uniforms.uWind = o.wind; s.vertexShader = 'uniform vec4 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', WIND); } s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mid;varying float vMid;varying vec3 vWP;varying vec3 vBP;').replace('#include <project_vertex>', 'vMid=mid;vBP=position;vWP=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
    let fs = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform sampler2D uVis,uN;uniform vec2 uSz;' + GL + (SU ? SUS : '')).replace('#include <map_fragment>', 'float tn=texture2D(map,vMapUv).r;int mi=int(vMid+.5);vec3 alb=pal[mi];' + (SU ? 'alb=susle(alb,mi,vBP);' : '') + 'diffuseColor.rgb=vec3(1.);');
    fs = fs.replace('#include <opaque_fragment>', `
 vec3 vd=normalize(vViewPosition);float nv=clamp(dot(normal,vd),0.,1.);bool met=mi==5||mi==6||mi==10;
 float dl=dot(reflectedLight.directDiffuse,vec3(.333));vec3 dc=reflectedLight.directDiffuse/max(dl,1e-4);float q=dl*${(o.key || 1.35).toFixed(2)}+(tn-.62)*.38;
 float hs=fract((vBP.y*1.0+vBP.x*.55+vBP.z*.35)*34.),pen=smoothstep(.25,.6,abs(hs-.5)*2.);
 float w=max(fwidth(q)*1.2,.02),b1=smoothstep(.17-w,.17+w,q),b2=smoothstep(.52-w,.52+w,q),b0=smoothstep(.02,.17,q);
 vec3 shd=vec3(.24,.27,.40),mid=vec3(.62,.60,.64);vec3 L=mix(shd*mix(.62,1.,b0*pen),mid,b1);L=mix(L,vec3(1.08,1.03,.95),b2);L*=mix(vec3(1.),dc,.55*b1);
 vec3 amb=reflectedLight.indirectDiffuse;float al=dot(amb,vec3(.333));L*=mix(vec3(1.),amb/max(al,1e-4),.35);
 float tt=tn/.7;vec3 a2=pow(alb,vec3(mix(1.22,1.,smoothstep(.25,.8,tt))));vec3 col=a2*L*tt*1.25;
 if(met){vec3 rf=reflect(-vd,normal);float sk=rf.y*.5+.5+(tn-.6)*.5;float e=smoothstep(.60,.66,sk)*.55+smoothstep(.86,.9,sk)*.9-smoothstep(.42,.36,sk)*.45;col*=1.+e;}
 col=mix(col,vec3(.028,.026,.04),smoothstep(.27,.10,tn));
 float rm=smoothstep(.62,.74,1.-nv)*smoothstep(-.1,.55,normal.x*-.75+normal.y*.55)*smoothstep(.2,.45,tn);col+=uRim*rm*(alb*.8+.22)*.75;
 if(mi==13)col=mix(alb*.62,alb*1.35+vec3(.2,.2,.07),smoothstep(.2,1.,tn+(1.-nv)*-.25+.1));else if(mi==8${SU && o.sus.head && !o.glow ? '&&uGlow<.5' : '&&false'})col=${SU ? 'gozu(alb,vBP)' : 'alb'}*mix(.55,1.,b1)*(.75+tn*.5);else if(mi==8)col=alb*(mi==13?.35+tn*1.1:mix(tn*1.15,.5+tn,uGlow))*mix(1.,1.9,uGlow);
 outgoingLight=col;
#include <opaque_fragment>`);
    fs = fs.replace('#include <tonemapping_fragment>', o.plain ? '' : `{vec2 qq=vWP.xz/uSz;vec4 vL=texture2D(uVis,qq);vec3 l3=vL.rgb*1.3;gl_FragColor.rgb*=l3*(mi==13||(mi==8&&uGlow>.5)?0.:1.)+(mi==13||(mi==8&&uGlow>.5)?1.:0.);}`); s.fragmentShader = fs;
  }; m.customProgramCacheKey = () => 'cel' + JSON.stringify([o.plain, o.key, !!o.wind, SU ? (o.sus.head && !o.glow ? 2 : 1) : 0]); return m;
}
const inkMs = {}; export const inkMat = (w = .013, wind) => (wind ? mkInk(w, wind) : inkMs[w] ??= mkInk(w)); const mkInk = (w, wind) => { const m = new T.MeshBasicMaterial({ color: '#07060a', side: T.BackSide }); m.onBeforeCompile = s => { if (wind) { s.uniforms.uWind = wind; s.vertexShader = 'uniform vec4 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', WIND); } s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 sn;attribute float mid;').replace('#include <project_vertex>', `#include <project_vertex>\n{vec3 nn=sn;\n#ifdef USE_SKINNING\nmat4 sm=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix;nn=(sm*vec4(nn,0.)).xyz;\n#endif\nvec3 vn=normalize(normalMatrix*nn);float dz=clamp(-mvPosition.z,2.,60.);if(mid>7.5&&mid<8.5)vn*=-.4;mvPosition.xyz+=vn*(${w}+dz*.0002);gl_Position=projectionMatrix*mvPosition;}`); }; m.customProgramCacheKey = () => 'ink' + w + (wind ? 'r' : ''); return m; };
/** iskeleti kur */
export function rigOf(f) { const B = {}; let root; const inv = []; for (const [n, p, t, im, q] of f.rig.b) { const b = new T.Bone(); b.name = n; b.position.set(...t); b.quaternion.set(...q); B[n] = b; b.userData.im = im; b.userData.q0 = b.quaternion.clone(); if (p) B[p].add(b); else root = b; } const L = (f.rig.n || KK).map(k => B[k]); L.forEach(b => inv.push(new T.Matrix4().fromArray(b.userData.im))); const hm = new T.Matrix4(); if (B.head) hm.fromArray(B.head.userData.im).invert(); hm.makeTranslation(hm.elements[12], hm.elements[13], hm.elements[14]); return { root, B, hm, k: f.rig.hip / f.rig.khip, sk: new T.Skeleton(L, inv) }; }
const LOW = localStorage.q === 'low'; export function attach(g, geo, mat, rig, ink, bm = new T.Matrix4(), sh = true) { const m = new T.SkinnedMesh(geo, mat); m.bind(rig.sk, bm); m.castShadow = sh; m.receiveShadow = true; m.frustumCulled = false; g.add(m); if (ink && !(LOW && !sh)) { const k = new T.SkinnedMesh(geo, ink); k.bind(rig.sk, bm); k.frustumCulled = false; k.userData.ink = 1; g.add(k); } return m; }

// ---- görünüm tarifi → parçalar ----
const D = (b, h, o = {}) => ({ b, h, ...o }); // gövde, baş
/** Canavar anahtarına göre figür tarifi. b: gövde, h: baş, hr: saç, bd: sakal, hat/cape: kalsın mı */
export const MONF = {
  goblin: D('zombi_m', 'goblin', { hd: 1.35, belt: 1 }), goblinboss: D('barbarian_m', 'goblin', { hd: 1.3, hat: 1 }), kobold: D('rogue_m', 'kobold', { hd: 1.25 }), orc: D('barbarian_m', 'orc_x', { hr: 'yeleli', cape: 1 }), hobgoblin: D('knight_m', 'orc_m', { hr: 'topuz', mt: '#6d6460', cape: 1 }), bugbear: D('brute_m', 'canavar', { hd: 1.25, furskin: 1 }),
  bandit: D('hooded_*', 'hum_*', { hat: 1, cape: 1 }), banditcap: D('rogue_*', 'hum_*', { hat: 1, cape: 1, hr: 'uzun' }), cultist: D('mage_*', 'hum_*', { hat: 1, cape: 1 }), cultfan: D('mage_*', 'hum_*', { hr: 'kel', cape: 1 }), guard: D('knight_*', 'hum_*', { hat: 1 }), knight: D('knight_m', 0, { hat: 1, cape: 1, mt: '#565c68' }), acolyte: D('mage_*', 'hum_*', { hr: 'kisa' }), mage: D('mage_*', 'hum_*', { hr: 'uzun', bd: 'uzun', cape: 1 }),
  skeleton: D('skel_m', 'kafatasi', { mt: '#6b625a' }), skarcher: D('skel_m', 'kafatasi', { mt: '#6b625a', cape: 1 }), skknight: D('knight_m', 'kafatasi', { mt: '#5d5a58', cape: 1, gd: '#7d6a3e' }), skmage: D('mage_m', 'kafatasi', { hat: 1, cape: 1, sk: '#d8cdb0' }), zombie: D('zombi_m', 'gulyabani'), ghoul: D('zombi_m', 'gulyabani', { hd: 1.1 }), wight: D('knight_m', 'gulyabani', { hr: 'uzun', mt: '#4c5a5e', cape: 1 }), mummy: D('mumya_m', 'mumya'), vampspawn: D('rogue_*', 'elf_*', { hr: 'topuz', cape: 1 }), lich: D('mage_m', 'lich', { cape: 1, sk: '#cfc4a4' }),
  ogre: D('brute_m', 'dev', { hr: 'yeleli', hd: 1.05 }), troll: D('fiend_m', 'trol', { hr: 'daginik', hd: 1.15 }), hillgiant: D('brute_m', 'dev', { hr: 'daginik', bd: 'uzun' }), minotaur: D('barbarian_m', 'boga', { hd: 1.25, furskin: 1 }), harpy: D('barbarian_f', 'hum_f', { hr: 'daginik' }), gargoyle: D('fiend_m', 'iblis'), armor: D('knight_m', 0, { hat: 1 }), imp: D('fiend_m', 'iblis', { hd: 1.35 }), demon: D('fiend_m', 'iblis', { hd: 1.12 }),
  specter: D('mage_m', 'kafatasi', { hat: 1, cape: 1, op: .58, sk: '#dff5ee' }), wraith: D('hooded_m', 'kafatasi', { hat: 1, cape: 1, op: .7, sk: '#cfc6e6' }), earthele: D('c_kaya', 0), fireele: D('c_alev', 0), waterele: D('c_alev', 0), treant: D('c_agac', 0),
  commoner: D('koylu_*', 'hum_*', { hr: '*' }), innkeep: D('koylu_m', 'dev0', { hr: 'kel', bd: 'uzun' }), merchant: D('koylu_*', 'hum_*', { hr: '*', cape: 1, bd: 'kisa' })
};
export const HAIRS = { kisa: 'Kısa', uzun: 'Uzun', topuz: 'Bağlı', yeleli: 'Yeleli', daginik: 'Dağınık', kel: 'Kel' };
const RH = { human: 'hum', halfling: 'hum', gnome: 'hum', dwarf: 'hum', elf: 'elf', halfelf: 'elf', halforc: 'orc', tiefling: 'tief', dragonborn: 'ejder' };
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export function spec(sp) {
  const k = sp.key && MONF[sp.key], r = hash(sp.v ?? sp.key ?? 1); let g = sp.g || (k ? ('mf'[r % 2]) : 'm'), o;
  if (k) o = { ...k, b: k.b.replace('*', g), h: k.h && String(k.h).replace('*', g) }; else { const race = sp.race || (sp.snout ? 'dragonborn' : sp.tusk ? 'halforc' : sp.horns ? 'tiefling' : sp.ears ? 'elf' : 'human'), h = RH[race]; o = { b: `${['knight', 'barbarian', 'mage', 'rogue', 'hooded', 'koylu'].includes(sp.m) ? sp.m : 'koylu'}_${g}`, h: h === 'ejder' ? h : `${h}_${g}`, hat: sp.hat ? 0 : h !== 'ejder', cape: sp.cape !== 0, hr: h === 'ejder' ? 'kel' : sp.hs || 'kisa', bd: g === 'm' && h !== 'ejder' ? (sp.bd ?? (race === 'dwarf' ? 'uzun' : '')).replace('yok', '') : '', hd: { dwarf: 1.12, halfling: 1.2, gnome: 1.28 }[race] || 1, wide: { dwarf: 1.22, halfling: 1.04, halforc: 1.06 }[race] || 1 }; }
  if (o.b.endsWith('_f')) o.bd = ''; if (o.h === 'dev0') o.h = 'hum_m'; if (o.hr === '*') o.hr = ['kisa', 'uzun', 'topuz', 'kisa'][(r >> 2) % 4]; const hg = o.h && /_f$/.test(o.h) ? 'f' : 'm';
  const helm = o.hat && /knight/.test(o.b), hood = o.hat && /mage|hooded/.test(o.b), brim = o.hat && /rogue|barbarian/.test(o.b); o.parts = []; if (o.h && !helm) o.parts.push('h_' + o.h); if (o.h && o.hr && o.hr !== 'kel' && !helm && !hood) o.parts.push(`sac_${brim && /yeleli|daginik/.test(o.hr) ? 'kisa' : o.hr}_${hg}`); if (o.bd && !helm && o.h) o.parts.push('sakal_' + o.bd); return o;
}
const col = c => new T.Color(c);
export function palette(sp, o) {
  if (sp.col) sp = { cloth: sp.key === 'treant' ? '#4c6432' : sp.col, skin: sp.col, hair: sp.col, glow: sp.key === 'earthele' ? '#ffb04a' : sp.key === 'treant' ? '#ffd24a' : sp.col, ...sp }; const skin = col(o.sk || sp.skin || '#d9a27e'), hair = col(sp.hair || '#3a2a20'), cl = col(sp.cloth || '#7a2430'), c2 = cl.clone().lerp(col('#332f3a'), .72), h = {}; cl.getHSL(h); if (h.s < .75) cl.setHSL(h.h, h.s, h.l * .8); const me = col(o.mt || '#8a93a2');
  const mute = (c, k) => { c.getHSL(h); return c.setHSL(h.h, h.s * k, h.l); }; mute(cl, .8); mute(c2, .8); mute(skin, .84); mute(hair, .85);
  return [skin, hair, cl, sp.key === 'earthele' ? col('#55683a') : c2, col(sp.key === 'treant' ? sp.col : '#5b3c27'), me, col(o.gd || '#c0913d'), col('#d6cbb0'), col(sp.glow || '#e9e4da'), col('#1d1a20'), me.clone().multiplyScalar(.85), o.furskin ? skin.clone().multiplyScalar(.85) : hair.clone().lerp(col('#5b4a3c'), .75), skin, col(sp.glow || (sp.key && /sk|lich|wight|mummy/.test(sp.key) ? '#7fffe0' : '#8fe6ff'))];
}

/** Koddan üretilen yaratıklar için aynı çizgi roman ışığı (doku yerine gürültüden fırça ve kalem izi). */
export function toon(m, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vBP;varying vec3 vBN;').replace('#include <project_vertex>', 'vBP=position;vBN=normal;vWP=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vBP;varying vec3 vBN;uniform sampler2D uVis,uN;uniform vec2 uSz;uniform float uT;\nvec4 tri(float k){vec3 w=abs(vBN);w/=w.x+w.y+w.z;return texture2D(uN,vBP.zy*k)*w.x+texture2D(uN,vBP.xz*k)*w.y+texture2D(uN,vBP.xy*k)*w.z;}');
    f = f.replace('#include <opaque_fragment>', `
 vec3 vd=normalize(vViewPosition);float nv=clamp(dot(normal,vd),0.,1.);vec3 alb=diffuseColor.rgb;vec3 wd=reflectedLight.directDiffuse/max(alb,vec3(.02));float dl=dot(wd,vec3(.333));vec3 dc=wd/max(dl,1e-4);
 vec4 n1=tri(.45),n2=tri(1.7);float st=abs(n2.r-.5)*2.;float tn=.66+(n1.r-.5)*.45+(n2.g-.5)*.3;tn*=1.-.6*smoothstep(.10,.03,st)*smoothstep(.45,.62,n1.b);
 float q=dl*1.35+(tn-.62)*.5;float pen=smoothstep(.25,.6,abs(fract((vBP.y+vBP.x*.55+vBP.z*.35)*16.)-.5)*2.);float w=max(fwidth(q)*1.2,.02),b1=smoothstep(.17-w,.17+w,q),b2=smoothstep(.52-w,.52+w,q),b0=smoothstep(.02,.17,q);
 vec3 L=mix(vec3(.24,.27,.40)*mix(.6,1.,b0*pen),vec3(.62,.6,.64),b1);L=mix(L,vec3(1.08,1.03,.95),b2);L*=mix(vec3(1.),dc,.55*b1);vec3 amb=reflectedLight.indirectDiffuse/max(alb,vec3(.02));L*=mix(vec3(1.),amb/max(dot(amb,vec3(.333)),1e-4),.35);
 vec3 col=alb*L*(tn/.7)*1.25;col=mix(col,vec3(.028,.026,.04),smoothstep(.3,.14,tn));float rm=smoothstep(.62,.74,1.-nv)*smoothstep(-.1,.55,normal.x*-.75+normal.y*.55);col+=vec3(.27,.68,1.)*rm*(alb*.8+.2)*.7;
 outgoingLight=col+totalEmissiveRadiance;
#include <opaque_fragment>`);
    f = f.replace('#include <tonemapping_fragment>', o.plain ? '' : '{vec3 l3=texture2D(uVis,vWP.xz/uSz).rgb*1.3;gl_FragColor.rgb*=l3;gl_FragColor.rgb+=totalEmissiveRadiance*.5;}'); s.fragmentShader = f;
  }; m.customProgramCacheKey = () => 'toon' + (o.plain ? 1 : 0); return m;
}
