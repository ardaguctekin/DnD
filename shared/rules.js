// Ortak kural hesapları: hem sunucu hem istemci kullanır. Mesafeler ft (1 kare = 5 ft = 1,5 m).
import { AB, SKILLS, RACES, CLASSES, ITEMS, ACTS, ZONES, BACKGROUNDS, slotsFor } from './data.js';
import { MONSTERS } from './monsters.js';
import { MAXLV, asiLv, SUBS, SUBACT, ALW, FEATS, subOf, subIs, hasFeat, SLOTS, raceOf, cl, clsOf } from './extra.js'; import { SUBM, SUBCAST, WTYPE, WACT, wtOf } from './deep.js'; export { cl, clsOf, asiN } from './extra.js'; export { SUBM, SUBCAST, WTYPE, WACT, wtOf, GUIDE, DIFS } from './deep.js'; import { MARKS, RESN2 } from './deep.js'; export { MARKS }; export { MAXLV, asiLv, SUBS, FEATS, subOf, subIs, hasFeat, featsOf, SLOTS, raceOf, bookMax, subLv } from './extra.js';
export const tier = lv => lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : 1;
/** Hünerlerden ve takılardan gelen sürekli bonus */
export const passive = (a, k) => isPC(a) ? gear(a).reduce((t, x) => t + (x.m?.[k] || 0), 0) + (a.feats || []).reduce((t, f) => t + (FEATS[f]?.m?.[k] || 0), 0) + subMods(a).reduce((t, m) => t + (typeof m[k] === 'number' ? m[k] : 0), 0) : 0;
/** Alt sınıfın sürekli etkileri: SUBM[sınıf][yol] = [[seviye, {…}]] */
export const subMods = a => isPC(a) ? clsOf(a).flatMap(c => (SUBM[c]?.[subOf(a, c)] || []).filter(x => cl(a, c) >= x[0]).map(x => x[1])) : [];
/** Tetikleyiciler: eşya, hüner, alt sınıf ve etkilerden gelen {on, …} listesi */
export const trigs = a => [...(isPC(a) ? [...gear(a), ...(a.feats || []).map(f => FEATS[f])].flatMap(x => x?.tr || []) : a.sb?.tr || []), ...subMods(a).flatMap(m => m.tr || []), ...(a.effects || []).flatMap(e => e.m?.tr || [])];
const AO = ['none', 'light', 'medium', 'heavy'], WO = ['none', 'simple', 'finesse', 'martial'];
export const armOf = a => AO[Math.max(RACES[a.race]?.arm ? 2 : 0, passive(a, 'arm'), subIs(a, 'bard', 1, 3) || subIs(a, 'warlock', 1) ? 2 : 0, ...clsOf(a).map(c => Math.min(c === a.class ? 3 : 2, AO.indexOf(CLASSES[c].arm))))] || 'heavy'; export const wpnOf = a => WO[Math.max(passive(a, 'mart') ? 3 : 0, subIs(a, 'bard', 1, 3) || subIs(a, 'warlock', 1) ? 3 : 0, ...clsOf(a).map(c => WO.indexOf(CLASSES[c].wpn)))];
export const alwaysOf = a => [...new Set(clsOf(a).flatMap(c => [...(CLASSES[c].always || []), ...((c !== 'paladin' || cl(a, c) >= 3) && ALW[c]?.[subOf(a, c)] || [])]))];
export const mod = s => Math.floor((s - 10) / 2);
export const sgn = n => (n >= 0 ? '+' : '') + n;
export const m = ft => (Math.round(ft * 3) / 10).toString().replace('.', ',') + ' m';
export const profOf = lv => 2 + Math.floor((lv - 1) / 4);
export const isPC = a => a.kind === 'pc';

// ---- etkiler ----
export const conds = a => { const s = new Set(); for (const e of a.effects || []) for (const c of e.c || []) s.add(c); if (a.hp <= 0) { s.add('unconscious'); } return s; };
export const has = (a, c) => conds(a).has(c);
export const incap = a => { const c = conds(a); return a.dead || a.hp <= 0 || ['incapacitated', 'paralyzed', 'stunned', 'unconscious'].some(x => c.has(x)); };
export const immobile = a => { const c = conds(a); return incap(a) && !onlyIncap(a) || ['restrained', 'grappled', 'frightened'].some(x => c.has(x)) || (a.effects || []).some(e => e.still); };
const onlyIncap = a => { const c = conds(a); return !a.dead && a.hp > 0 && c.has('incapacitated') && !['paralyzed', 'stunned', 'unconscious'].some(x => c.has(x)); };
export const sum = (a, k) => (a.effects || []).reduce((t, e) => t + (e.m?.[k] || 0) + (e.ms?.[k] || 0) * e.d, 0);
export const any = (a, k) => (a.effects || []).some(e => e.m?.[k]);
export const list = (a, k) => (a.effects || []).filter(e => e.m?.[k]).map(e => e.m[k]);
export const last = (a, k) => list(a, k).at(-1);

// ---- türetilmiş istatistikler ----
export function sbOf(a) { return a.form ? MONSTERS[a.form.mon] : a.sb; }
export function abil(a, k) {
  if (!isPC(a) || (a.form && ['str', 'dex', 'con'].includes(k))) { const b = sbOf(a).ab[Object.keys(AB).indexOf(k)]; const st = last(a, k + 'Set'); return st ? Math.max(b, st) : b; }
  let v = (a.abil[k] || 10) + (RACES[a.race]?.ab[k] || 0) + (a.asi?.[k] || 0) + (a.feats || []).reduce((t, f) => t + (FEATS[f]?.ab?.[k] || 0), 0); v = Math.min(20, v); if (cl(a, 'barbarian') >= 20 && (k === 'str' || k === 'con')) v = Math.min(24, v + 4);
  for (const t of trinkets(a)) if (t.m?.[k + 'Set']) v = Math.max(v, t.m[k + 'Set']);
  const s = last(a, k + 'Set'); return s ? Math.max(v, s) : v;
}
const trinkets = a => Object.keys(SLOTS).map(s => ITEMS[a.eq?.[s]]).filter(Boolean); const gear = a => ['main', 'off', 'armor', ...Object.keys(SLOTS)].map(s => ITEMS[a.eq?.[s]]).filter(Boolean);
export function profs(a) { return new Set([...(a.skills || []), ...(RACES[a.race]?.skills || []), ...(BACKGROUNDS[a.bg]?.[1] || []), ...(a.xsk || []), ...subMods(a).flatMap(m => m.prof || [])]); }
export function skillMod(a, sk) {
  const ab = SKILLS[sk] ? SKILLS[sk][1] : sk; const b = mod(abil(a, ab));
  if (!isPC(a)) return a.sb.sk?.[sk] ?? b;
  const p = profOf(a.level); const pr = profs(a);
  return b + (pr.has(sk) ? ((a.expert || []).includes(sk) ? p * 2 : p) : cl(a, 'bard') >= 2 ? Math.floor(p / 2) : 0) + (sk === 'stealth' ? sum(a, 'stealth') + passive(a, 'stealth') : 0) + passive(a, 'chk') + sum(a, 'chk') + passive(a, 'sk_' + sk) + (RACES[a.race]?.sk2?.[sk] || 0) + (hasFeat(a, 'observant') && ['perception', 'investigation'].includes(sk) ? 5 : 0) + (hasFeat(a, 'actor') && ['deception', 'performance'].includes(sk) ? 5 : 0) + (subIs(a, 'rogue', 1, 9) && ['deception', 'stealth'].includes(sk) ? 5 : 0);
}
export function saveMod(a, ab) {
  const b = mod(abil(a, ab)); if (!isPC(a)) return (a.sb.sv?.[ab] ?? b) + sum(a, 'sv') + sum(a, 'sv_' + ab);
  return b + (CLASSES[a.class].sv.includes(ab) || (ab === 'con' && hasFeat(a, 'resilient')) || (cl(a, 'monk') >= 14) || (cl(a, 'rogue') >= 15 && ab === 'wis') ? profOf(a.level) : 0) + (a.tb || 0) + passive(a, 'save') + sum(a, 'sv') + sum(a, 'sv_' + ab) + (ab === 'dex' && hasFeat(a, 'shieldmaster') && shielded(a) ? 2 : 0);
}
export function wearing(a) { return ITEMS[a.eq?.armor]; }
export function shielded(a) { return ITEMS[a.eq?.off]?.t === 'shield' && !(ITEMS[a.eq?.main]?.p?.includes('two')); }
export function acOf(a) {
  let ac; const d = Math.min(any(a, 'noDex') ? 0 : 99, mod(abil(a, 'dex')));
  if (!isPC(a)) ac = a.sb.ac; else if (a.form) ac = sbOf(a).ac;
  else {
    const ar = wearing(a);
    if (ar) ac = ar.ac + (ar.k === 'light' ? d : ar.k === 'medium' ? Math.min(hasFeat(a, 'medium') ? 3 : 2, d) : 0) + (a.style === 'defense' ? 1 : 0);
    else { ac = 10 + d; if (cl(a, 'barbarian')) ac += mod(abil(a, 'con')); if (cl(a, 'monk') && !shielded(a)) ac += mod(abil(a, 'wis')); if (subIs(a, 'sorcerer', 0)) ac = 13 + d; const ma = last(a, 'acBase'); if (ma) ac = Math.max(ac, ma + d); }
    if (!ar) { const ub = Math.max(0, ...subMods(a).map(m => m.acb || 0)); if (ub) ac = Math.max(ac, ub + d); } if (shielded(a)) ac += ITEMS[a.eq.off].ac; ac += passive(a, 'ac') + (hasFeat(a, 'dualwield') && ITEMS[a.eq.off]?.t === 'weapon' ? 1 : 0);
  }
  ac += sum(a, 'ac'); const mn = last(a, 'acMin'); return mn ? Math.max(ac, mn) : ac;
}
export function maxHp(a) {
  if (!isPC(a)) return a.maxhp + sum(a, 'mhp'); const c = CLASSES[a.class], con = mod(abil(a, 'con'));
  let hp = c.hd + con; const rolls = a.hpRolls || []; for (let i = 1; i < a.level; i++) hp += Math.max(1, (rolls[i - 1] ?? CLASSES[a.lvs?.[i] || a.class].hd / 2 + 1) + con);
  if (raceOf(a) === 'dwarf') hp += a.level; if (subIs(a, 'sorcerer', 0)) hp += cl(a, 'sorcerer'); if (hasFeat(a, 'tough')) hp += a.level * 2; return Math.floor(Math.max(1, hp) * (a.hx || 1)) + sum(a, 'mhp');
}
export function speedOf(a) {
  let s = a.form ? sbOf(a).spd : isPC(a) ? RACES[a.race].spd : a.sb.spd;
  if (isPC(a) && !a.form) { if (cl(a, 'barbarian') >= 5 && wearing(a)?.k !== 'heavy') s += 10; if (cl(a, 'monk') >= 2 && !wearing(a)) s += cl(a, 'monk') >= 18 ? 30 : cl(a, 'monk') >= 14 ? 25 : cl(a, 'monk') >= 10 ? 20 : cl(a, 'monk') >= 6 ? 15 : 10; s += passive(a, 'spd') + (subIs(a, 'paladin', 1, 7) ? 10 : 0); }
  const st = last(a, 'spdSet'); if (st) s = Math.max(s, st); s += sum(a, 'spd'); for (const x of list(a, 'spdMul')) s *= x;
  return immobile(a) ? 0 : Math.max(0, Math.floor(s / 5) * 5);
}
export const canFly = a => any(a, 'fly') || !!passive(a, 'fly') || (subIs(a, 'barbarian', 1, 14) && any(a, 'rage')) || !!sbOf(a)?.fly;
export const darkvision = a => Math.max(isPC(a) ? RACES[a.race].dv || 0 : a.sb.dv || 0, sum(a, 'dv'), passive(a, 'dv'), a.form ? sbOf(a).dv || 0 : 0, ...trinkets(a).map(t => t.m?.dv || 0), 0);
export const sizeOf = a => (a.form ? sbOf(a).sz : isPC(a) ? 1 : a.sb.sz) || 1;
export const typeOf = a => a.form ? 'beast' : isPC(a) ? 'humanoid' : a.sb.type;
export function resOf(a) { const r = new Set(list(a, 'res').flat()); (a.form ? sbOf(a).res || [] : isPC(a) ? RACES[a.race].res || [] : a.sb.res || []).forEach(x => r.add(x)); [...trinkets(a).map(t => t.m), ...subMods(a)].forEach(m => (m?.res || []).forEach(x => r.add(x))); if (any(a, 'wet')) r.add('fire'); return r; }
/** Bir sınıfın büyücülüğü: alt sınıftan gelen (Mızraklı Büyücü, Gizem Hırsızı) dahil */
export const castOf = (a, c) => { const C = CLASSES[c], x = SUBCAST[c]; if (C.cast) return { k: C.cast, ca: C.ca, list: c, cant: C.cant, known: C.known, prep: C.prep }; if (x && subOf(a, c) === x.s && cl(a, c) >= 3) return x; return null; };
export const castCls = a => isPC(a) ? clsOf(a).filter(c => castOf(a, c)) : []; const slK = (k, l) => k === 'third' ? slotsFor('full', Math.max(1, Math.ceil(l / 3))) : slotsFor(k, l);
/** Bu büyüyü hangi sınıfı öğrenebilir */
export const learnCls = (a, id) => castCls(a).find(c => ACTS[id]?.cl?.includes(castOf(a, c).list) && ACTS[id].lv <= slK(castOf(a, c).k, cl(a, c)).length && !(castOf(a, c).k === 'half' && cl(a, c) < 2 && ACTS[id].lv));
export function castInfo(a, id) {
  if (!isPC(a)) { const c = a.sb.cast; return c ? { ab: c.ab, dc: c.dc + (a.tb || 0), atk: c.atk + (a.tb || 0) + sum(a, 'sp'), mod: mod(abil(a, c.ab)), lv: c.lv } : { ab: 'cha', dc: 8 + profOf(Math.max(1, a.sb.cr)) + 3, atk: 5, mod: 2, lv: 1 }; }
  const CC = castCls(a), L = (id && CC.filter(c => ACTS[id]?.cl?.includes(castOf(a, c).list))) || []; const ca = (L.length ? L : CC).map(c => castOf(a, c).ca).sort((p, q) => abil(a, q) - abil(a, p))[0] || (cl(a, 'monk') ? 'wis' : cl(a, 'fighter') ? 'str' : 'con'); const md = mod(abil(a, ca)); const pl = passive(a, 'sp') + (ITEMS[a.eq?.main]?.sp || 0) + sum(a, 'sp');
  return { ab: ca, mod: md, dc: 8 + profOf(a.level) + md + pl, atk: profOf(a.level) + md + pl + (a.tb || 0), lv: a.level };
}
export const slotsMax = a => {
  if (!isPC(a)) return a.sb.cast?.slots || []; const C = castCls(a), P = C.filter(c => castOf(a, c).k !== 'pact'), w = cl(a, 'warlock'); let r = [];
  if (P.length === 1) r = [...slK(castOf(a, P[0]).k, cl(a, P[0]))]; else if (P.length) { const e = P.reduce((t, c) => t + Math.floor(cl(a, c) / { full: 1, half: 2, third: 3 }[castOf(a, c).k]), 0); r = e ? [...slotsFor('full', Math.min(20, e))] : []; }
  if (w) { slotsFor('pact', w).forEach((n, i) => { r[i] = (r[i] || 0) + n; }); for (const [lv, k] of [[11, 5], [13, 6], [15, 7], [17, 8]]) if (w >= lv) r[k] = Math.max(1, r[k] || 0); }
  for (const e of a.effects || []) if (e.m?.slot && r.length >= e.m.slot) r[e.m.slot - 1]++; return Array.from(r, x => x || 0);
};
export function resMax(a) {
  if (!isPC(a)) return a.sb.legres ? { legres: a.sb.legres } : {}; const r = {}; for (const c of clsOf(a)) clRes(a, c, cl(a, c), r); for (const m of subMods(a)) if (m.rs) for (const k in m.rs) r[k] = Math.max(r[k] || 0, typeof m.rs[k] === 'string' ? (m.rs[k] === 'prof' ? profOf(a.level) : Math.max(1, mod(abil(a, m.rs[k])))) : m.rs[k]);
  for (const w of weaponActs(a)) r[w] = 1; for (const k of a.marks || []) if (MARKS[k]?.res) r[k] = MARKS[k].res; if (hasFeat(a, 'lucky')) r.lucky = 3; if (hasFeat(a, 'magicinit')) r.mi = 1; if (hasFeat(a, 'inspiring')) r.lead = 1; if (hasFeat(a, 'martialadept')) r.sup = (r.sup || 0) + 1;
  if (raceOf(a) === 'dragonborn') r.breath = 1; if (raceOf(a) === 'tiefling') r.rebuke = 1; if (raceOf(a) === 'halforc') r.relent = 1; return r;
}
function clRes(a, c, l, r) {
  if (c === 'barbarian') r.rage = l < 3 ? 2 : l < 6 ? 3 : l < 12 ? 4 : l < 17 ? 5 : l < 20 ? 6 : 99; if (c === 'bard') r.inspire = Math.max(1, mod(abil(a, 'cha')));
  if (c === 'cleric' && l > 1) r.channel = l >= 18 ? 3 : l >= 6 ? 2 : 1; if (c === 'paladin') { r.lay = 5 * l; if (l >= 3) r.channel = 1; if (l >= 14) r.cleanse = Math.max(1, mod(abil(a, 'cha'))); } if (c === 'druid' && l > 1) r.wild = l >= 20 ? 99 : 2;
  if (c === 'fighter') { r.wind = 1; if (l > 1) r.surge = l >= 17 ? 2 : 1; if (l >= 9) r.indom = l >= 17 ? 3 : l >= 13 ? 2 : 1; if (subOf(a, c) === 1 && l >= 3) r.sup = l >= 15 ? 6 : l >= 7 ? 5 : 4; } if (c === 'monk' && l > 1) { r.ki = l; if (l >= 6 && !subOf(a, c)) r.whole = 1; } if (c === 'sorcerer' && l > 1) r.sorc = l; if (c === 'warlock' && l >= 6 && !subOf(a, c)) r.luck = 1; if (c === 'sorcerer' && subOf(a, c) === 1) r.tides = 1; if (c === 'ranger' && subOf(a, c) === 1 && l >= 3) r.comp = 1; if (c === 'rogue' && l >= 20) r.stroke = 1;
}
/** Eldeki silahların verdiği silah aksiyonları (ustalık gerekir) */
export const weaponActs = a => { if (!isPC(a) || a.form) return []; const r = new Set(); for (const s of ['main', 'ranged']) { const w = ITEMS[a.eq?.[s]]; if (w?.t === 'weapon' && wpnProf(a, w)) for (const k of WTYPE[wtOf(a.eq[s])] || []) r.add(k); } return [...r]; };
export const RESN = { ...RESN2, rage: 'Öfke', inspire: 'İlham', channel: 'İlahi Kudret', lay: 'Şifa Havuzu', wild: 'Yaban Biçimi', wind: 'İkinci Soluk', surge: 'Aksiyon Dalgası', indom: 'Yılmaz', ki: 'Ki', whole: 'Beden Bütünlüğü', sorc: 'Sihir Puanı', luck: 'Karanlığın Şansı', breath: 'Nefes', rebuke: 'Cehennem Azarı', relent: 'Amansız', legres: 'Efsanevi Direnç', sup: 'Üstünlük Zarı', cleanse: 'Arındırma', tides: 'Gelgit', comp: 'Yoldaş', lucky: 'Şans', mi: 'Yatkınlık', lead: 'Önderlik', stroke: 'Şans Vuruşu' };
export const SHORT = [...Object.keys(WACT), 'shot', 'sip', 'dirty', 'fey', 'mist', 'entropy', 'sup', 'stroke', 'channel', 'wild', 'wind', 'surge', 'ki', 'breath', 'luck'];
export const cantripsMax = a => castCls(a).reduce((t, c) => { const l = cl(a, c); return t + ((castOf(a, c).cant || [0])[l < 4 ? 0 : l < 10 ? 1 : 2] || 0); }, 0);
export function spellsMax(a, skip) { return castCls(a).filter(c => c !== skip).reduce((t, k) => { const c = castOf(a, k), l = cl(a, k); if (c.k === 'half' && l < 2) return t; return t + (c.known ? c.known[l - 1] : Math.max(1, Math.floor(l * c.prep) + mod(abil(a, c.ca)))); }, 0); }
export const maxSpellLv = a => slotsMax(a).length;
export const sneakDice = a => cl(a, 'rogue') ? Math.ceil(cl(a, 'rogue') / 2) : 0;
export const critMin = (a, at) => 20 - (isPC(a) && subIs(a, 'fighter', 0, 3) ? (cl(a, 'fighter') >= 15 ? 2 : 1) : 0) - sum(a, 'crit') - passive(a, 'crit') - (at?.spell ? passive(a, 'spcrit') : 0);
export const atkCount = a => a.form ? sbOf(a).multi : !isPC(a) ? a.sb.multi : any(a, 'one') ? 1 : cl(a, 'fighter') >= 20 ? 4 : cl(a, 'fighter') >= 11 ? 3 : subIs(a, 'bard', 1, 6) || subIs(a, 'warlock', 1, 5) || passive(a, 'xatk') ? 2 : ['fighter', 'barbarian', 'paladin', 'ranger', 'monk'].some(c => cl(a, c) >= 5) ? 2 : 1;
const wpnProf = (a, w) => { const k = wpnOf(a); return k === 'martial' || !w.p.includes('martial') || (k === 'finesse' && w.p.includes('finesse')); };
export const armorOk = (a, it) => { const o = ['none', 'light', 'medium', 'heavy']; return it.any || it.t !== 'armor' || o.indexOf(armOf(a)) >= o.indexOf(it.k); };
function wpnAttack(a, id, slot) {
  const w = ITEMS[id]; if (!w || w.t !== 'weapon') return null; const ranged = w.p.includes('ranged'), st = mod(abil(a, 'str')), dx = mod(abil(a, 'dex'));
  let ab = ranged && !w.p.includes('thrown') ? 'dex' : w.p.includes('finesse') || (cl(a, 'monk') && !w.p.includes('heavy') && !w.p.includes('martial')) || id === 'shortsword' && cl(a, 'monk') ? (dx > st ? 'dex' : 'str') : ranged ? 'dex' : 'str'; let dice = w.dmg, md = ab === 'dex' ? dx : st;
  if (any(a, 'shil') && ['club', 'quarterstaff', 'staff1'].includes(id)) { ab = 'wis'; md = mod(abil(a, 'wis')); dice = '1d8'; }
  if (subIs(a, 'warlock', 1) && !ranged && mod(abil(a, 'cha')) > md) { ab = 'cha'; md = mod(abil(a, 'cha')); }
  const off = ITEMS[a.eq.off]; if (w.v && slot === 'main' && !off) dice = w.v;
  let hit = md + (wpnProf(a, w) ? profOf(a.level) : 0) + (w.plus || 0) + sum(a, 'atk') + (a.tb || 0) + (hasFeat(a, 'tavern') && w.p.includes('thrown') ? Math.max(0, st) : 0), dm = md + (w.plus || 0);
  if (ranged && a.style === 'archery') hit += 2; if ((ranged && a.tg?.power_shot && hasFeat(a, 'sharpshooter')) || (!ranged && w.p.includes('heavy') && a.tg?.power_atk && hasFeat(a, 'gwm'))) { hit -= 5; dm += 10; } if (subIs(a, 'warlock', 1, 12) && !ranged) dm += Math.max(1, mod(abil(a, 'cha'))); if (slot === 'off' && a.style !== 'twoweapon') dm = Math.min(0, md) + (w.plus || 0); if (a.style === 'dueling' && slot === 'main' && !w.p.includes('two') && off?.t !== 'weapon') dm += 2;
  const D = [[dice + (dm ? sgn(dm) : ''), w.type]]; if (w.xd) D.push(w.xd);
  return { id: slot, n: w.n, ic: w.ic, hit, dmg: D, dice, rng: ranged ? w.rng : (w.p.includes('reach') ? 10 : 5) + sum(a, 'reach'), melee: !ranged, ab, wpn: 1, item: id, mm: w.m, heavy: w.p.includes('heavy') || dice === w.v, two: w.p.includes('two'), finesse: w.p.includes('finesse') || ranged, thrown: w.p.includes('thrown') ? w.rng : null };
}
export function unarmed(a) { const mk = cl(a, 'monk'); const md = Math.max(mk ? mod(abil(a, 'dex')) : -9, mod(abil(a, 'str'))); const die = mk ? (mk < 5 ? '1d4' : mk < 11 ? '1d6' : mk < 17 ? '1d8' : '1d10') : hasFeat(a, 'tavern') ? '1d4' : null, tv = hasFeat(a, 'tavern') ? Math.max(0, mod(abil(a, 'str'))) : 0; return { id: 'unarmed', n: 'Yumruk', ic: 'fist', hit: md + tv + profOf(a.level || 1) + sum(a, 'atk'), dmg: [[die ? die + sgn(md + tv) : String(Math.max(1, 1 + md)), 'bludgeoning']], dice: die || '1d1', rng: 5, melee: true, ab: 'str', unarmed: 1 }; }
export function attacks(a) {
  const sb = sbOf(a);
  if (sb) return sb.a.map((x, i) => ({ id: 'm' + i, n: x[0], ic: Array.isArray(x[3]) ? 'high-shot' : x[2][0]?.[1] === 'slashing' ? 'claw-slashes' : x[2][0]?.[1] === 'bludgeoning' ? 'punch-blast' : 'fangs', hit: x[1] + (a.tb || 0) + sum(a, 'atk'), dmg: x[2], dice: x[2][0]?.[0].split(/[+-]/)[0], rng: x[3], melee: !Array.isArray(x[3]), rider: x[4], mon: 1 }));
  const r = []; const mn = wpnAttack(a, a.eq.main, 'main'); r.push(mn || unarmed(a));
  if (mn?.thrown && mn.melee) r.push({ ...mn, id: 'throw', n: mn.n + ' Fırlat', rng: mn.thrown, melee: false, throwIt: 1 });
  const rg = wpnAttack(a, a.eq.ranged, 'ranged'); if (rg) { if (rg.thrown) { rg.rng = rg.thrown; rg.melee = false; } r.push(rg); }
  const of = wpnAttack(a, a.eq.off, 'off'); if (of && mn && ITEMS[a.eq.off].p.includes('light')) r.push({ ...of, c: 'B' });
  return r;
}
export function getAct(a, id) {
  if (id === 'mbreath') { const b = a.sb?.breath; return b && { ...b, ic: 'dragon-breath', c: 'A', tg: 'point', half: 1, d: 'Nefes silahı (5-6 ile yenilenir).', big: 1 }; }
  if (id === 'breath' && RACES[a.race]?.el) { const e = RACES[a.race].el; return { ...ACTS.breath, dmg: [['2d6', e]], vfx: e, d: '4,5 m koni.' }; }
  return ACTS[id];
}
export function actList(a) {
  const base = ['dash', 'disengage', 'dodge', 'ready', 'help', 'hide', 'search', 'shove', 'trip', 'grapple', 'jump', 'parley'], cls = [], sp = []; if (['grappled', 'restrained'].some(c => has(a, c))) base.unshift('escape');
  if (isPC(a)) {
    if (!a.form) { for (const c of clsOf(a)) { for (const [l, x] of CLASSES[c].acts) if (cl(a, c) >= l && x !== 'revert') cls.push(x); for (const [l, x] of SUBACT[c]?.[subOf(a, c)] || []) if (cl(a, c) >= l) cls.push(x); } base.push(...weaponActs(a), 'dip', 'nonlethal'); for (const k of a.marks || []) if (MARKS[k]?.act) cls.push(k); if (hasFeat(a, 'martialadept')) cls.push('man_trip', 'man_fear', 'man_push'); for (const f of a.feats || []) { if (FEATS[f]?.act) cls.push(...[].concat(FEATS[f].act)); if (FEATS[f]?.cant) sp.push(...FEATS[f].cant); } if (raceOf(a) === 'dragonborn') cls.push('breath'); sp.push(...(RACES[a.race].cant || []), ...(a.spells || []), ...alwaysOf(a).filter(s => ACTS[s].lv <= maxSpellLv(a))); } else { cls.push('revert'); if (a.level >= 18) sp.push(...(a.spells || [])); }
  } else { if (a.sb.breath) cls.push('mbreath'); sp.push(...(a.sb.cast?.sp || [])); }
  for (const e of a.effects || []) if (e.grant) cls.push(e.grant);
  return { base, cls: [...new Set(cls)], sp: [...new Set(sp)] };
}
export const rngFt = (at, far) => Array.isArray(at.rng) ? at.rng[far ? 1 : 0] : at.rng;

// ---- ızgara ----
export const OBJ = {
  wall: { n: 'Duvar', mv: 1, sg: 1 }, door: { n: 'Kapı', mv: 1, sg: 1, dr: 1 }, pillar: { n: 'Sütun', mv: 1, cv: 5 }, column: { n: 'İnce Sütun', mv: 1, cv: 5 }, barrel: { n: 'Fıçı', mv: 1, cv: 2 }, barrels: { n: 'Küçük Fıçılar', mv: 1, cv: 2 }, keg: { n: 'Bira Fıçısı', mv: 1, cv: 2 }, crate: { n: 'Sandık Yığını', mv: 1, cv: 2 }, box: { n: 'Kutu', mv: 1, cv: 2 },
  chest: { n: 'Hazine Sandığı', mv: 1, cv: 2, loot: 1 }, chestg: { n: 'Altın Sandık', mv: 1, cv: 2, loot: 1 }, table: { n: 'Masa', mv: 1, cv: 2 }, tablel: { n: 'Uzun Masa', mv: 1, cv: 2 }, chair: { n: 'Sandalye' }, stool: { n: 'Tabure' }, bench: { n: 'Bank', cv: 2, mv: 1 }, bed: { n: 'Yatak', mv: 1, cv: 2 }, shelf: { n: 'Kitaplık', mv: 1, cv: 5 }, trunk: { n: 'Kütük Sandık', mv: 1, cv: 2, loot: 1 },
  torch: { n: 'Meşale', lt: 30, col: '#ffb67a' }, candles: { n: 'Mumlar', lt: 15, col: '#ffd6a2' }, lantern: { n: 'Fener', lt: 30, col: '#ffdca4' }, campfire: { n: 'Kamp Ateşi', lt: 35, col: '#ffa868', mv: 1 }, crystal: { n: 'Büyü Kristali', mv: 1, cv: 2, lt: 25, col: '#7fd6ff' }, shrine: { n: 'Mumlu Sunak', mv: 1, cv: 5, lt: 20, col: '#ffd6a2' }, pumpkin: { n: 'Balkabağı Fener', lt: 15, col: '#ff8a2a' },
  tree: { n: 'Ağaç', mv: 1, cv: 5 }, treebig: { n: 'Ulu Ağaç', mv: 1, sg: 1 }, dead: { n: 'Kuru Ağaç', mv: 1, cv: 5 }, bush: { n: 'Çalı', df: 1, cv: 2 }, rock: { n: 'Kaya', mv: 1, cv: 5 }, rubble: { n: 'Moloz', df: 1 }, fence: { n: 'Çit', mv: 1, cv: 2 }, grave: { n: 'Mezar Taşı', mv: 1, cv: 2 }, coffin: { n: 'Tabut', mv: 1, cv: 2, loot: 1 }, crypt: { n: 'Kripta', mv: 1, sg: 1 }, bones: { n: 'Kemikler' }, ribs: { n: 'Kaburgalar', df: 1 }, skull: { n: 'Kafatası Mumu', lt: 10, col: '#a8ffcf' }, banner: { n: 'Sancak' }, bannerb: { n: 'Mavi Sancak' }, statue: { n: 'Silahlı Anıt', mv: 1, cv: 5 }, coins: { n: 'Altın Yığını', loot: 1 }, tent: { n: 'Çadır', mv: 1, sg: 1 }, portal: { n: 'Geçit (sahne değiştirir)', lt: 20, col: '#b48cff' }, trap: { n: 'Gizli Tuzak', trap: 1 }, inv: { n: 'Görünmez Duvar', mv: 1, sg: 1 }, stairs: { n: 'Basamak' },
};
// Yeni eşyalar. lh: ışık yüksekliği, em: parıltı türü, ori: duvara yaslanır, rr: rastgele döner, cat: düzenleyici kümesi
const O2 = (cat, L) => { for (const [k, n, o] of L) OBJ[k] = { n, cat, ...o }; };
const B = { mv: 1, cv: 2 }, H = { mv: 1, cv: 5 };
O2('Ev', [['throne', 'Taht', B], ['fireplace', 'Şömine', { ...H, lt: 35, col: '#ffa868', lh: .5, em: 'big', ori: 1 }], ['desk', 'Çalışma Masası', { ...B, lt: 10, col: '#ffd6a2', lh: 1.35, em: 'tiny' }], ['shelf2', 'Raf Sırası', H], ['wardrobe', 'Gardırop', { ...H, ori: 1 }], ['mirror', 'Boy Aynası', { mv: 1, ori: 1 }], ['instrument', 'Laterna', { ...B, ori: 1 }], ['pot', 'Saksı', {}], ['bedroll', 'Uyku Tulumu', {}], ['cauldron', 'Kazan', { ...B, lt: 15, col: '#8affa0', lh: .9, em: 'soul' }], ['alchemy', 'Simya Tezgâhı', { ...B, lt: 10, col: '#a0ffd0', lh: 1.4, em: 'soul' }], ['globe', 'Yer Küresi', B], ['orb', 'Kehanet Küresi', { ...B, lt: 20, col: '#b48cff', lh: 1.35, em: 'crystal' }], ['telescope', 'Teleskop', B], ['lectern', 'Kürsü', B], ['ladder', 'Merdiven', { ori: 1 }], ['glass', 'Vitray', { ...H, lt: 15, col: '#c0a8ff', lh: 1.6, em: 'crystal', ori: 1 }]]);
O2('Şehir', [['well', 'Kuyu', B], ['fountain', 'Çeşme', B], ['stall', 'Tezgâh (kırmızı)', B], ['stallb', 'Tezgâh (mavi)', B], ['cart', 'At Arabası', H], ['sacks', 'Çuvallar', B], ['hay', 'Saman Balyası', B], ['signpost', 'Yol Tabelası', {}], ['weaprack', 'Silahlık', { ...B, ori: 1 }], ['armorst', 'Zırh Standı', B], ['anvil', 'Örs', B], ['forge', 'Demirci Ocağı', { ...H, lt: 30, col: '#ff8a3a', lh: 1, em: 'big' }], ['target', 'Nişan Tahtası', B], ['dummy', 'Talim Kuklası', B], ['woodpile', 'Odun Yığını', B], ['trough', 'Yemlik', B], ['mill', 'Yel Değirmeni', { mv: 1, sg: 1 }], ['scarecrow', 'Korkuluk', { mv: 1 }], ['corn', 'Mısır', { df: 1, cv: 2 }], ['cabbage', 'Lahana', {}]]);
O2('Zindan', [['gate', 'Demir Kapı', { mv: 1, dr: 1, cv: 2 }], ['bars', 'Demir Parmaklık', { mv: 1, cv: 2 }], ['cage', 'Kafes', B], ['chains', 'Zincirler', { ori: 1 }], ['stocks', 'Boyunduruk', B], ['brazier', 'Mangal', { ...B, lt: 35, col: '#ffa050', lh: 1.25, em: 'fire' }], ['altar', 'Kan Sunağı', B], ['sarc', 'Lahit', { ...B, loot: 1 }], ['idol', 'Altın Put', B], ['gargoyle', 'Gargoyl', H], ['angel', 'Melek Heykeli', H], ['obelisk', 'Dikilitaş', H], ['sphinx', 'Sfenks', H], ['brokencol', 'Kırık Sütun', B], ['runecircle', 'Rün Çemberi', { lt: 25, col: '#8fb0ff', lh: .3, em: 'portal' }], ['arch', 'Peri Kapısı', { lt: 25, col: '#9affea', lh: 1.4, em: 'crystal' }], ['web', 'Örümcek Ağı', { df: 1 }], ['eggs', 'Örümcek Yumurtaları', B], ['pipe', 'Lağım Borusu', { ...B, ori: 1 }], ['spikes', 'Kazıklar', { mv: 1 }], ['beam', 'Maden Desteği', {}], ['track', 'Ray', {}], ['minecart', 'Maden Arabası', { ...B, loot: 1 }], ['orevein', 'Cevher Damarı', { ...H, loot: 1 }], ['tnt', 'Patlayıcı Fıçı', { ...B, boom: '6d6' }], ['frozen', 'Donmuş Beden', H]]);
O2('Doğa', [['menhir', 'Dikili Taş', H], ['runestone', 'Rün Taşı', { ...H, lt: 15, col: '#7fe0ff', lh: 1.4, em: 'crystal' }], ['mushbig', 'Dev Mantar', { ...B, lt: 12, col: '#7af0d0', lh: 1, em: 'spore' }], ['mushtree', 'Mantar Ağacı', { ...H, lt: 20, col: '#a08aff', lh: 2.2, em: 'spore' }], ['treef', 'Peri Ağacı', { ...H }], ['treew', 'Salkım Söğüt', { mv: 1, sg: 1 }], ['pine', 'Çam', H], ['pinesn', 'Karlı Çam', H], ['rocksn', 'Karlı Kaya', H], ['snowman', 'Kardan Adam', B], ['icicle', 'Buz Dikiti', H], ['icecr', 'Buz Kristali', { ...B, lt: 15, col: '#9adfff', lh: 1, em: 'crystal' }], ['palm', 'Palmiye', B], ['cactus', 'Kaktüs', B], ['fern', 'Eğrelti', {}], ['flowers', 'Çiçek Öbeği', {}], ['reed', 'Saz', { cv: 2 }], ['log', 'Devrik Kütük', B], ['stump', 'Kütük', B], ['stepst', 'Atlama Taşı', {}], ['driftw', 'Dalga Odunu', { df: 1 }], ['shell', 'Deniz Kabuğu', {}], ['totem', 'Totem', H]]);
O2('Savaş ve Deniz', [['barricade', 'Barikat', B], ['tower', 'Gözcü Kulesi', { mv: 1, sg: 1 }], ['ballista', 'Balista', B], ['catapult', 'Mancınık', H], ['wreck', 'Enkaz', B], ['flagpole', 'Savaş Bayrağı', {}], ['spearsg', 'Saplı Mızraklar', { df: 1 }], ['shieldg', 'Düşmüş Kalkan', {}], ['postrope', 'Köprü Direği', { mv: 1 }], ['boat', 'Sandal', B], ['mast', 'Gemi Direği', H], ['wheel', 'Dümen', B], ['cannon', 'Top', B], ['rail', 'Küpeşte', B], ['hatch', 'Ambar Kapağı', {}], ['anchor', 'Çapa', B], ['coil', 'Halat', {}], ['crane', 'Liman Vinci', H], ['net', 'Balık Ağı', {}]]);
/** Tıklanınca iş yapan nesneler ve imleçte görünen yazı */
export const USE = { shrine: 'Dua et', angel: 'Dua et', altar: 'Dokun', idol: 'Dokun', fountain: 'İç', well: 'İç', instrument: 'Çal', tnt: 'Fitili yak', cannon: 'Ateşle', ballista: 'Ateşle', catapult: 'Ateşle', signpost: 'Oku', fern: 'Topla', flowers: 'Topla', mushbig: 'Topla', mushtree: 'Topla', crystal: 'Öz çıkar', icecr: 'Öz çıkar', runestone: 'Öz çıkar', cabbage: 'Topla', corn: 'Topla', orevein: 'Kaz' };
export const FLOOR = { ' ': ['Boşluk', 1], s: ['Taş'], S: ['Eski Taş'], w: ['Ahşap'], W: ['Koyu Ahşap'], d: ['Toprak'], g: ['Çimen'], G: ['Uzun Çimen'], a: ['Kum'], n: ['Kar'], p: ['Yol'], r: ['Halı'], u: ['Sığ Su', 0, 1], o: ['Derin Su', 1], l: ['Lav', 0, 0], m: ['Bataklık', 0, 1], k: ['Arnavut Kaldırımı'], b: ['Mermer'], c: ['Mavi Halı'], v: ['Peri Çimi'], e: ['Kül'], i: ['Buz', 0, 1] };
export const ix = (s, x, y) => y * s.w + x;
export const inside = (s, x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h;
export const objAt = (s, x, y) => s.ob[ix(s, x, y)];
export const hAt = (s, x, y) => inside(s, x, y) ? +s.ht[ix(s, x, y)] : 0;
export const blockMove = (s, x, y, fly) => { if (!inside(s, x, y)) return true; const o = objAt(s, x, y); if (o && OBJ[o.t]?.mv && !(OBJ[o.t].dr && o.open)) return !(fly && !OBJ[o.t].sg); return !fly && !!FLOOR[s.fl[ix(s, x, y)]]?.[1]; };
export const zonesAt = (s, i) => (s.zones || []).filter(z => z.cells.includes(i));
export const blockSight = (s, x, y) => { if (!inside(s, x, y)) return true; const o = objAt(s, x, y); return !!(o && OBJ[o.t]?.sg && !(OBJ[o.t].dr && o.open)); };
const smoky = (s, x, y) => (s.zones || []).some(z => ZONES[z.k][1].block && z.cells.includes(ix(s, x, y)));
export const difficult = (s, x, y) => { const i = ix(s, x, y); return !!(FLOOR[s.fl[i]]?.[2] || OBJ[s.ob[i]?.t]?.df || zonesAt(s, i).some(z => ZONES[z.k][1].diff)); };
export function cellsOf(a, x = a.x, y = a.y) { const n = sizeOf(a), r = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) r.push([x + i, y + j]); return r; }
export function gap(a, b, ax = a.x, ay = a.y) { const n = sizeOf(a), k = sizeOf(b); const dx = Math.max(0, b.x - (ax + n - 1), ax - (b.x + k - 1)), dy = Math.max(0, b.y - (ay + n - 1), ay - (b.y + k - 1)); return Math.max(dx, dy) * 5; }
export const distPt = (a, x, y) => { const n = sizeOf(a); return Math.max(0, x - (a.x + n - 1), a.x - x, y - (a.y + n - 1), a.y - y) * 5; };
export function* ray(x0, y0, x1, y1) { const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 3)); let lx, ly; for (let i = 0; i <= n; i++) { const x = Math.round(x0 + dx * i / n), y = Math.round(y0 + dy * i / n); if (x !== lx || y !== ly) { yield [x, y]; lx = x; ly = y; } } }
export function los(s, x0, y0, x1, y1, smoke = true) {
  for (const [ox, oy] of [[0, 0], [.3, .3], [-.3, .3], [.3, -.3], [-.3, -.3]]) { let ok = true; for (const [x, y] of ray(x0 + ox * .9, y0 + oy * .9, x1 + ox, y1 + oy)) { if ((x === x0 && y === y0) || (x === x1 && y === y1)) continue; if (blockSight(s, x, y) || (smoke && smoky(s, x, y))) { ok = false; break; } } if (ok) return smoke ? !(smoky(s, x1, y1) || smoky(s, x0, y0)) || Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) <= 1 : true; } return false;
}
export function canSeeCell(s, a, b) { for (const [x, y] of cellsOf(a)) for (const [u, v] of cellsOf(b)) if (los(s, x, y, u, v)) return true; return false; }
export function coverOf(s, a, b) { // en az siper
  let best = 9; for (const [x, y] of cellsOf(a)) for (const [u, v] of cellsOf(b)) { let c = 0; for (const [i, j] of ray(x, y, u, v)) { if ((i === x && j === y) || (i === u && j === v)) continue; if (Math.max(Math.abs(i - x), Math.abs(j - y)) <= 1 && Math.max(Math.abs(u - x), Math.abs(v - y)) > 1 && hAt(s, x, y) >= hAt(s, u, v) && OBJ[objAt(s, i, j)?.t]?.cv === 2) continue; const o = objAt(s, i, j); if (o) c = Math.max(c, OBJ[o.t]?.cv || 0); if (hAt(s, i, j) > Math.max(hAt(s, x, y), hAt(s, u, v))) c = Math.max(c, 2); } best = Math.min(best, c); } return best === 9 ? 0 : best;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Dijkstra: {cost:Map(idx->ft), prev:Map} */
export function reach(s, a, actors, max, o = {}) {
  const fly = canFly(a), n = sizeOf(a), foes = new Set(), mates = new Set();
  for (const b of actors) if (b !== a && b.id !== a.id && b.scene === s.id && !b.dead && !any(b, 'gone') && !(o.seen && !o.seen(b))) for (const [x, y] of cellsOf(b)) (b.hp > 0 && b.team !== a.team && !o.ghost ? foes : mates).add(ix(s, x, y));
  const wall = (x, y) => blockMove(s, x, y, fly) && !(o.doors && inside(s, x, y) && objAt(s, x, y)?.t === 'door' && !objAt(s, x, y).lock);
  // büyük yaratıklar dar yerlerden sıkışarak geçer (çift maliyet)
  const fits = (x, y) => { if (wall(x, y)) return false; let sq = 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (foes.has(ix(s, x + i, y + j)) && inside(s, x + i, y + j)) return false; if (wall(x + i, y + j)) sq = 2; } return sq; };
  const free = (x, y) => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (mates.has(ix(s, x + i, y + j))) return false; return true; };
  const cost = new Map([[ix(s, a.x, a.y), 0]]), prev = new Map(), done = new Set(), q = [[0, a.x, a.y]]; const strider = isPC(a) && !a.form && (cl(a, 'ranger') >= 8 || cl(a, 'druid') >= 6 || any(a, 'free'));
  while (q.length) {
    let bi = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[bi][0]) bi = i; const [c, x, y] = q[bi]; q[bi] = q.at(-1); q.pop(); const id = ix(s, x, y); if (done.has(id)) continue; done.add(id);
    for (const [dx, dy] of DIRS) {
      const u = x + dx, v = y + dy; const sq = fits(u, v); if (!sq) continue; if (dx && dy && (blockMove(s, x + dx, y, fly) && blockMove(s, x, y + dy, fly))) continue; if (dx && dy && (blockSight(s, x + dx, y) || blockSight(s, x, y + dy)) && !(n > 1 && !blockSight(s, u, v) && !(blockSight(s, x + dx, y) && blockSight(s, x, y + dy)))) continue;
      const dh = hAt(s, u, v) - hAt(s, x, y); if (!fly && Math.abs(dh) > 1 && !sbOf(a)?.climb) continue;
      let k = 5; if (!fly) { if (!strider && difficult(s, u, v)) k += 5; if (dh > 0 && objAt(s, u, v)?.t !== 'stairs' && objAt(s, x, y)?.t !== 'stairs') k += 5; if (o.avoid && (s.fl[ix(s, u, v)] === 'l' || zonesAt(s, ix(s, u, v)).some(z => z.dmg || z.k === 'fire' || z.k === 'spikes'))) k += 40; }
      const t = c + k * sq, j = ix(s, u, v); if (t <= max && t < (cost.get(j) ?? 1e9)) { cost.set(j, t); prev.set(j, id); q.push([t, u, v]); }
    }
  }
  const end = new Map(); for (const [i, c] of cost) if (c > 0 && free(i % s.w, Math.floor(i / s.w))) end.set(i, c);
  return { cost, prev, end };
}
export function pathTo(s, r, i) { const p = []; let c = i; while (c !== undefined) { p.push([c % s.w, Math.floor(c / s.w)]); c = r.prev.get(c); } return p.reverse(); }
/** Alan hücreleri. a=[şekil, ft]; kaynak aktör, hedef nokta */
export function areaCells(s, act, src, tx, ty) {
  const [sh, ft] = act.a, r = ft / 5, out = []; const n = sizeOf(src), cx = src.x + (n - 1) / 2, cy = src.y + (n - 1) / 2;
  if (sh === 'sphere') { for (let y = Math.floor(ty - r); y <= ty + r; y++) for (let x = Math.floor(tx - r); x <= tx + r; x++) if (inside(s, x, y) && Math.hypot(x - tx, y - ty) <= r - (r > 1 ? .4 : -.0) + (r === 1 ? .5 : 0) && los(s, tx, ty, x, y, false)) out.push([x, y]); }
  else if (sh === 'burst') { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (distPt(src, x, y) <= ft && los(s, Math.round(cx), Math.round(cy), x, y, false)) out.push([x, y]); }
  else if (sh === 'cone') { const an = Math.atan2(ty - cy, tx - cx); for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const d = Math.hypot(x - cx, y - cy); if (d < .5 || d > r + (n - 1) / 2 + .3 || distPt(src, x, y) === 0) continue; let q = Math.abs(Math.atan2(y - cy, x - cx) - an); if (q > Math.PI) q = 2 * Math.PI - q; if (q <= .5 && los(s, Math.round(cx), Math.round(cy), x, y, false)) out.push([x, y]); } }
  else if (sh === 'line') { const an = Math.atan2(ty - cy, tx - cx), seen = new Set(); for (const [x, y] of ray(cx, cy, cx + Math.cos(an) * r, cy + Math.sin(an) * r)) { if (!inside(s, x, y) || blockSight(s, x, y)) break; const k = ix(s, x, y); if (distPt(src, x, y) > 0 && !seen.has(k)) { seen.add(k); out.push([x, y]); } } }
  else if (sh === 'wall') { const an = Math.atan2(ty - cy, tx - cx) + Math.PI / 2, seen = new Set(); for (const [x, y] of ray(tx - Math.cos(an) * r / 2, ty - Math.sin(an) * r / 2, tx + Math.cos(an) * r / 2, ty + Math.sin(an) * r / 2)) { const k = ix(s, x, y); if (inside(s, x, y) && !blockSight(s, x, y) && !seen.has(k) && los(s, tx, ty, x, y, false)) { seen.add(k); out.push([x, y]); } } }
  return out;
}
/** Işık haritası: her hücreye [r,g,b] 0..1 */
export const AMB = { day: [1, .97, .9], dusk: [.78, .66, .62], night: [.2, .26, .44], dark: [.07, .075, .11] };
export function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
export function lightMap(s, actors) {
  const A = AMB[s.amb] || AMB.day, L = new Float32Array(s.w * s.h * 3); for (let i = 0; i < s.w * s.h; i++) { L[i * 3] = A[0]; L[i * 3 + 1] = A[1]; L[i * 3 + 2] = A[2]; }
  if (s.amb === 'day') return L; const src = [];
  for (const k in s.ob) { const o = OBJ[s.ob[k].t]; if (o?.lt) src.push([k % s.w, Math.floor(k / s.w), o.lt / 5, hexRgb(o.col)]); }
  for (const z of s.zones || []) if (['fire', 'moon', 'light', 'guard'].includes(z.k)) for (const c of z.cells) if (c % 2 === 0) src.push([c % s.w, Math.floor(c / s.w), 4, hexRgb(z.k === 'fire' ? '#ff8a3a' : z.k === 'moon' ? '#bcd4ff' : '#fff0c0')]);
  if (s.fl.includes('l')) for (let i = 0; i < s.fl.length; i++) if (s.fl[i] === 'l' && i % 3 === 0) src.push([i % s.w, Math.floor(i / s.w), 3, [1, .35, .1]]);
  for (const a of actors) if (a.scene === s.id && !a.dead) { const l = Math.max(sum(a, 'light'), a.sb?.glowL || 0, isPC(a) && a.inv?.some(i => i.id === 'torch') ? 30 : 0); if (l) src.push([a.x, a.y, l / 5, sum(a, 'light') ? [1, .95, .8] : [1, .78, .54]]); }
  for (const [x, y, r, c] of src) for (let v = Math.max(0, Math.floor(y - r)); v <= Math.min(s.h - 1, y + r); v++) for (let u = Math.max(0, Math.floor(x - r)); u <= Math.min(s.w - 1, x + r); u++) { const d = Math.hypot(u - x, v - y); if (d > r || !los(s, x, y, u, v, false)) continue; const f = Math.pow(1 - d / (r + .5), 1.1) * 1.15, i = ix(s, u, v) * 3; for (let k = 0; k < 3; k++) L[i + k] = Math.min(1.25, L[i + k] + c[k] * f); }
  return L;
}
/** Bir ekibin gördüğü hücreler */
export function vision(s, viewers, L) {
  const V = new Uint8Array(s.w * s.h);
  for (const a of viewers) { const dv = darkvision(a) / 5, bl = has(a, 'blinded'); for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const i = ix(s, x, y); if (V[i]) continue; const d = distPt(a, x, y) / 5; const lit = L[i * 3] + L[i * 3 + 1] + L[i * 3 + 2] > .55; if (bl ? d > 1 : !(lit || d <= Math.max(2, dv))) continue; if (los(s, a.x, a.y, x, y)) V[i] = 1; } }
  return V;
}
export const isLit = (L, i) => L[i * 3] + L[i * 3 + 1] + L[i * 3 + 2] > .55;

/** Saldırı bağlamı: avantaj, siper, yükseklik ve isabet şansı */
// Exact preview for one attack roll. Resolve the d20 first, then add the
// independent damage-free modifiers (Bless, Bane, etc.) to the chosen die.
function attackChance(a, at, ac, hi, ad) {
  const crit = critMin(a, at), fate = last(a, 'fate');
  const first = a.marks?.includes('mk_first') && !a.turn?.mf ? profOf(a.level) : 0;
  const need = ac - at.hit - hi - first;
  function chance(bonus) {
    const target = Math.max(2, Math.min(crit, Math.ceil(need - bonus)));
    if (fate) return Number(fate >= target);
    let p = (21 - target) / 20;
    if (a.race === 'halfling') p += p / 20;
    return ad > 0 ? 1 - (1 - p) ** 2 : ad < 0 ? p * p : p;
  }
  const dice = list(a, 'atkDie');
  if (!dice.length) return chance(0);
  // Sliding sums keep each die linear in the number of possible totals.
  let offset = 0, weights = [1];
  for (const expr of dice) for (const part of parseDice(expr) || []) {
    if (part.k !== undefined) { offset += part.s * part.k; continue; }
    for (let i = 0; i < part.n; i++) {
      offset += part.s > 0 ? 1 : -part.f;
      const next = new Array(weights.length + part.f - 1);
      let sum = 0;
      for (let j = 0; j < next.length; j++) {
        sum += (weights[j] || 0) - (weights[j - part.f] || 0);
        next[j] = sum / part.f;
      }
      weights = next;
    }
  }
  return weights.reduce((p, w, i) => p + w * chance(i + offset), 0);
}

export function atkContext(s, a, b, at, actors, set = {}) {
  const adv = [], dis = [], ca = conds(a), cb = conds(b), d = gap(a, b);
  if (any(b, 'vow') && b.effects.some(e => e.m?.vow && e.src === a.id)) adv.push('Yeminli düşman'); if (any(a, 'foresee')) adv.push('Öngörü'); if (subIs(a, 'rogue', 1, 3) && b.turn && b.turn.fresh) adv.push('Suikast'); if (at.melee && actors.some(o => o.id !== a.id && o.team === a.team && o.scene === a.scene && subIs(o, 'barbarian', 1, 6) && any(o, 'rage') && !incap(o) && gap(o, b) <= 5)) adv.push('Kurt totemi');
  if (ca.has('invisible') && !any(b, 'reveal')) adv.push('Görünmezsin'); if (ca.has('hidden')) adv.push('Gizlisin'); if (at.ab === 'str' && at.melee && a.tg?.reckless && cl(a, 'barbarian') >= 2) adv.push('Pervasız'); if (sbOf(a)?.reck) adv.push('Pervasız');
  if (any(b, 'defAdv') || (at.melee && any(b, 'defAdvM'))) adv.push('Hedef savunmasız'); if (any(a, 'atkAdv')) adv.push('Yardım aldın');
  for (const [c, n] of [['blinded', 'Hedef kör'], ['paralyzed', 'Hedef felç'], ['restrained', 'Hedef bağlı'], ['stunned', 'Hedef sersem'], ['unconscious', 'Hedef bilinçsiz']]) if (cb.has(c)) adv.push(n);
  if (b.tg?.reckless && b.recklessOn) adv.push('Hedef pervasız'); if (sbOf(b)?.reck) adv.push('Hedef pervasız');
  if (cb.has('prone')) (d <= 5 ? adv : dis).push('Hedef yerde');
  if (sbOf(a)?.pack && actors.some(o => o !== a && o.id !== a.id && o.team === a.team && o.scene === a.scene && !incap(o) && gap(o, b) <= 5)) adv.push('Sürü taktiği');
  for (const [c, n] of [['blinded', 'Körsün'], ['poisoned', 'Zehirlisin'], ['prone', 'Yerdesin'], ['restrained', 'Bağlısın'], ['frightened', 'Korkuyorsun']]) if (ca.has(c)) dis.push(n);
  if (any(a, 'atkDis') || (at.melee && any(a, 'atkDisM'))) dis.push('Eli zayıf'); if (any(b, 'defDis')) dis.push('Hedef savunmada'); if (passive(b, 'disp') && !b.hurt) dis.push('Yansıma'); if (cb.has('invisible') && !any(b, 'reveal')) dis.push('Hedef görünmez');
  if (!at.melee && !at.touch && !(at.wpn && hasFeat(a, 'crossbow')) && !passive(a, 'close') && actors.some(o => o.team !== a.team && o.team !== 'neutral' && o.scene === a.scene && !incap(o) && o.hp > 0 && gap(a, o) <= 5)) dis.push('Dibinde düşman var');
  if (Array.isArray(at.rng) && d > at.rng[0] && !hasFeat(a, 'sharpshooter')) dis.push('Uzun menzil'); if (isPC(b) && cl(b, 'rogue') >= 18 && !incap(b)) adv.length = 0;
  const cv = at.melee || d <= 5 || (at.wpn && hasFeat(a, 'sharpshooter')) ? 0 : coverOf(s, a, b); let hi = 0; if (set.high !== false) { const dh = hAt(s, a.x, a.y) - hAt(s, b.x, b.y); if (!at.melee) hi = dh >= 1 ? 2 : dh <= -1 ? -2 : 0; }
  const ad = adv.length && !dis.length ? 1 : dis.length && !adv.length ? -1 : 0; const ac = acOf(b) + cv;
  const p = attackChance(a, at, ac, hi, ad);
  return { adv, dis, ad, cv, hi, ac, pct: Math.round(p * 100 + 1e-9), d };
}
export const parseDice = t => { const r = []; for (const x of String(t).replace(/\s/g, '').match(/[+-]?[^+-]+/g) || []) { const s = x[0] === '-' ? -1 : 1, b = x.replace(/^[+-]/, ''), k = b.match(/^(\d*)d(\d+)$/i); if (k) r.push({ s, n: Math.min(100, +(k[1] || 1)), f: Math.min(1000, +k[2]) }); else if (/^\d+$/.test(b)) r.push({ s, k: +b }); else return null; } return r; };
export const avgDice = t => (parseDice(t) || []).reduce((a, x) => a + x.s * (x.k ?? x.n * (x.f + 1) / 2), 0);
/** Kaynak/yuva olarak yapılabilir mi? */
export function usable(a, id, act, combat) {
  if (!act) return 'Yok'; if (act.tgl) return ''; if (act.need === 'rage' && !any(a, 'rage')) return 'Önce Öfkelen'; if (act.need === 'form' && !a.form) return 'Biçimde değilsin'; if (act.need === 'sorc2' && (a.res?.sorc || 0) + 2 > (resMax(a).sorc || 0)) return 'Sihir puanı yetersiz';
  if (act.res && (a.res?.[act.res] || 0) + (act.cost || 1) > (resMax(a)[act.res] || 0)) return RESN[act.res] + ' kalmadı'; if (id === 'mbreath' && a.breathUsed) return 'Nefes yenileniyor';
  if (act.sp && act.lv > 0) { const mx = slotsMax(a); let ok = false; for (let l = act.lv; l <= mx.length; l++) if ((a.slots?.[l - 1] || 0) < mx[l - 1]) ok = true; if (!ok) return 'Büyü yuvası kalmadı'; }
  if (act.sp && any(a, 'rage')) return 'Öfkeliyken büyü yapılamaz'; if (act.sp && has(a, 'silenced')) return 'Susturuldun';
  if (act.sp && isPC(a) && wearing(a) && !armorOk(a, wearing(a))) return 'Bu zırhla büyü yapamazsın';
  if (act.ooc && combat) return 'Yalnızca savaş dışında'; if (act.need === 'sorc3' && (a.res?.sorc || 0) + 3 > (resMax(a).sorc || 0)) return 'Sihir puanı yetersiz'; if (id === 'escape' && !['grappled', 'restrained'].some(c => has(a, c))) return 'Tutulmuyorsun'; if (id === 'ready' && !combat) return 'Yalnızca savaşta'; if (id === 'battle_magic' && combat && !a.turn?.cast) return 'Önce bir büyü yap'; if (combat) { const t = a.turn || {}; if (incap(a)) return 'Hareketsizsin'; if (act.c === 'A' && t.A <= 0 && !(act.sp && a.tg?.mm_quick && t.B > 0)) return 'Aksiyon kalmadı'; if (act.c === 'B' && t.B <= 0) return 'Bonus aksiyon kalmadı'; if (act.c === 'R') return 'Reaksiyon: kendiliğinden sorulur'; if (act.after && !t.did) return 'Önce Saldırı aksiyonu'; if (any(a, 'noA') && act.c === 'A') return 'Miden bulanıyor'; } else if (act.c === 'R') return 'Yalnızca savaşta';
  return '';
}
