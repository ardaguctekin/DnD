import { setImmediate } from "node:timers";
// Savaş ve kural motoru. Sunucu tek yetkilidir; istemciler yalnızca istek gönderir.
import crypto from 'node:crypto';
import * as R from '../shared/rules.js';
import { ACTS, ITEMS, CLASSES, RACES, SKILLS, AB, ABS, DMG, COND, ZONES, XP, CRXP, slotsFor } from '../shared/data.js';
import { MONSTERS } from '../shared/monsters.js'; import { subIs, hasFeat, MAXLV } from '../shared/extra.js';
import { CD } from '../shared/deep.js'; import { install } from './deep.js';
import { aiTurn } from './ai.js';
export const uid = () => 'x' + crypto.randomBytes(4).toString('hex');
export const rnd = n => crypto.randomInt(1, n + 1);
const mulDice = (t, k) => t.replace(/(\d+)d(\d+)/g, (_, n, f) => n * k + 'd' + f);
const cap = s => s[0].toUpperCase() + s.slice(1);
export class Fail extends Error {}
const no = t => { throw new Fail(t); };

export class Engine {
  constructor(S, io) { this.S = S; this.io = io; this.pace = 1; this.gen = 0; }
  // ---- yardımcılar ----
  get actors() { return Object.values(this.S.actors); }
  get sc() { return this.S.scenes[this.S.combat?.scene || this.S.scene]; }
  scOf(a) { return this.S.scenes[a.scene]; }
  here(a) { return this.actors.filter(b => b.scene === a.scene && !b.dead && !R.any(b, 'gone')); }
  hostile(a, b) { return a !== b && a.team !== b.team && a.team !== 'neutral' && b.team !== 'neutral'; }
  fx(o) { this.io.fx(o); }
  sync() { this.io.sync(); }
  log(txt, ty = 'combat', o = {}) { const l = { t: Date.now(), ty, txt, ...o }; this.S.log.push(l); if (this.S.log.length > 400) this.S.log.splice(0, 100); this.io.log(l); }
  async pause(ms) { if (this.pace) await new Promise(r => setTimeout(r, ms * this.pace)); }
  // ---- zarlar ----
  dice(expr, o = {}) {
    const p = R.parseDice(expr) || []; let total = 0; const rolls = [];
    for (const x of p) { if (x.k !== undefined) { total += x.s * x.k; continue; } const n = o.crit ? x.n * 2 : x.n; for (let i = 0; i < n; i++) { let r = rnd(x.f); if (o.gwf && r <= 2) r = rnd(x.f); total += x.s * r; rolls.push([x.f, r]); } }
    return { total, rolls };
  }
  d20(a, o = {}) {
    const one = () => { let r = rnd(20); if (r === 1 && a?.race === 'halfling') r = rnd(20); return r; };
    const ft = a?.effects?.find(e => e.m?.fate); const ad = ft ? 0 : Math.sign(o.adv || 0); let d = ft ? [ft.m.fate] : ad ? [one(), one()] : [one()]; if (ft) { a.effects = a.effects.filter(e => e !== ft); this.log(`Kehanet gerçekleşti: ${this.nm(a)} **${ft.m.fate}** attı.`); } else if (this.S.set.karma && a) { if ((a.kf || 0) >= 2 && Math.max(...d) < 8) d = d.map(v => Math.max(v, one())); a.kf = Math.max(...d) < 8 ? (a.kf || 0) + 1 : 0; } const k = ad > 0 ? Math.max(...d) : ad < 0 ? Math.min(...d) : d[0];
    let bonus = o.mod || 0; const ex = []; for (const e of o.dice || []) { const r = this.dice(e).total; bonus += r; ex.push(r); }
    return { d, k, ad, mod: o.mod || 0, ex, total: k + bonus };
  }
  showRoll(a, label, r, o = {}) { this.fx({ f: 'roll', id: a?.id, label, d: r.d, k: r.k, ad: r.ad, mod: r.mod, ex: r.ex, total: r.total, ...o }); }
  /** İlham / Yılmaz gibi "sonradan" eklenen zarlar */
  boost(a, r, target) {
    if (r.total >= target) return r; const e = (a.effects || []).find(x => x.m?.insp);
    if (e) { const v = this.dice(e.m.insp).total; r.total += v; r.ex.push(v); a.effects = a.effects.filter(x => x !== e); this.log(`${this.nm(a)} ozan ilhamını kullandı: **+${v}**`); }
    if (r.total < target && r.k !== 20 && hasFeat(a, 'lucky') && (a.res?.lucky || 0) < 3) { this.spend(a, 'lucky'); const v = rnd(20); this.log(`${this.nm(a)} **şansını** kullandı: ${r.k} yerine ${v}`); if (v > r.k) { r.total += v - r.k; r.k = v; } }
    if (r.total < target && R.cl(a, 'rogue') >= 20 && !a.res?.stroke && a.kind === 'pc') { this.spend(a, 'stroke'); this.log(`${this.nm(a)} **Şans Vuruşu** ile ıskayı isabete çevirdi!`); r.total = target; }
    if (r.total < target && subIs(a, 'warlock', 0, 6) && !a.res?.luck) { const v = rnd(10); this.spend(a, 'luck'); r.total += v; r.ex.push(v); this.log(`${this.nm(a)} Karanlığın Şansı'na başvurdu: **+${v}**`); } return r;
  }
  save(b, ab, dc, o = {}) {
    let adv = 0, dis = 0; const c = R.conds(b); if (['str', 'dex'].includes(ab) && ['paralyzed', 'stunned', 'unconscious'].some(x => c.has(x))) { this.fx({ f: 'txt', id: b.id, s: 'Kurtaramaz', c: 'bad' }); return { ok: false, total: 0 }; }
    if (R.list(b, 'svAdv').some(x => x.includes(ab))) adv++; if (o.spell && subIs(b, 'wizard', 1, 10)) adv++; if (o.concSave && hasFeat(b, 'warcaster')) adv++; if (ab === 'dex' && R.cl(b, 'barbarian') >= 2) adv++; if (ab === 'dex' && c.has('restrained')) dis++;
    if (R.raceOf(b) === 'gnome' && ['int', 'wis', 'cha'].includes(ab) && o.spell) adv++; if (R.raceOf(b) === 'dwarf' && o.type === 'poison') adv++; if (o.conds) { if (R.raceOf(b) === 'halfling' && o.conds.includes('frightened')) adv++; if (['elf', 'halfelf'].includes(R.raceOf(b)) && o.conds.includes('charmed')) adv++; } if (o.dis) dis++; if (R.list(b, 'svDis').some(x => x.includes(ab))) dis++; if (o.spell) { const e = b.effects?.find(e => e.m?.spDis); if (e) { dis++; this.dropEffect(b, e, true); } if (o.src && hasFeat(b, 'mageslayer') && R.gap(b, o.src) <= 5) adv++; } if (o.trap && hasFeat(b, 'delver')) adv++; if (o.concSave && (R.any(b, 'concAdv') || R.passive(b, 'concAdv'))) adv++; if (o.concSave && o.src && hasFeat(o.src, 'mageslayer')) dis++;
    let md = R.saveMod(b, ab); if (ab === 'dex' && o.cover) md += o.cover;
    const pal = this.here(b).find(p => R.cl(p, 'paladin') >= 6 && p.team === b.team && !R.incap(p) && R.gap(p, b) <= (R.cl(p, 'paladin') >= 18 ? 30 : 10)); if (pal) md += Math.max(1, R.mod(R.abil(pal, 'cha')));
    let r = this.d20(b, { adv: Math.sign(adv) - Math.sign(dis), mod: md, dice: R.list(b, 'svDie') }); this.boost(b, r, dc); let ok = r.total >= dc;
    if (!ok && R.cl(b, 'fighter') >= 9 && (b.res?.indom || 0) < (R.resMax(b).indom || 0)) { this.spend(b, 'indom'); r = this.d20(b, { mod: md }); ok = r.total >= dc; this.log(`${this.nm(b)} Yılmaz: zarı yeniden attı.`); }
    if (!ok && b.sb?.legres && (b.res?.legres || 0) < b.sb.legres) { this.spend(b, 'legres'); ok = true; this.log(`${this.nm(b)} **Efsanevi Direnç** kullandı!`); }
    this.fx({ f: 'txt', id: b.id, s: `${ABS[ab]} ${r.total} ${ok ? '✓' : '✗'}`, c: ok ? 'good' : 'bad' });
    this.log(`${this.nm(b)} ${AB[ab]} kurtarması: ${this.rtxt(r)} / ZD ${dc}: ${ok ? '**başarılı**' : 'başarısız'}`); return { ok, total: r.total };
  }
  rtxt(r) { return `[${r.d.join(', ')}]${r.mod ? R.sgn(r.mod) : ''}${r.ex.map(R.sgn).join('')} = **${r.total}**`; }
  nm(a) { return `@${a.name}@`; }
  spend(a, k, n = 1) { a.res ??= {}; a.res[k] = (a.res[k] || 0) + n; }
  // ---- etkiler ----
  addEffect(b, t, o = {}) {
    if (!t || b.dead || (b.hp <= 0 && !t.good)) return null; const imm = new Set([...(b.sb?.ci || []), ...R.list(b, 'imm').flat()]);
    let c = (t.c || []).filter(x => !imm.has(x)); if ((t.c || []).length && !c.length && !Object.keys(t.m || {}).length) { this.fx({ f: 'txt', id: b.id, s: 'Bağışık', c: 'mute' }); return null; }
    if (c.includes('unconscious') && ['elf', 'halfelf'].includes(R.raceOf(b))) return null;
    b.effects ??= []; if (t.stk) b._st0 = b.effects.find(e => e.n === t.n); b.effects = b.effects.filter(e => !(e.n === t.n)); if (t.m?.burn && R.any(b, 'wet')) return null; if ((t.m?.wet && R.any(b, 'chill')) || (t.m?.chill && R.any(b, 'wet'))) { b.effects = b.effects.filter(x => !x.m?.wet && !x.m?.chill); t = CD.frozen; } if (t.m?.wet) for (const x of [...b.effects]) if (x.m?.burn) this.dropEffect(b, x, true);
    if (t.elx) b.effects = b.effects.filter(x => !x.elx); if (t.coat) b.effects = b.effects.filter(x => !x.coat); const old = t.stk && b._st0?.n === t.n ? b._st0 : null; delete b._st0; if (b.effects.some(x => x.m?.free) && t.m?.spdMul === 0) return null;
    const e = { id: uid(), n: t.n, ic: t.ic, ms: t.ms, cap: t.cap, stk: t.stk, hit2: t.hit2, rev: t.rev, frost: t.frost, elx: t.elx, coat: t.coat, d: t.stk ? Math.min(t.cap, t.d + (old?.d || 0)) : t.end === 'src' ? 2 : t.d, m: t.m, c, good: t.good, end: t.end, rs: t.rs, dc: o.dc, src: o.src, brk: t.brk, endAct: t.endAct, use: t.use, still: t.still, grant: o.grant, up: o.up, tx: t.tx };
    b.effects.push(e); this.fx({ f: 'txt', id: b.id, s: t.n, c: t.good ? 'good' : 'bad' }); if (c.some(x => ['incapacitated', 'paralyzed', 'stunned', 'unconscious'].includes(x))) this.breakConc(b); if (e.rev && e.d >= 5) { b.effects = b.effects.filter(x => x !== e); (this.due ??= []).push(async () => { if (b.dead || b.hp <= 0) return; this.fx({ f: 'cast', id: b.id, vfx: 'thunder', n: 'Yankı' }); await this.damage(b, [[this.dice('1d4').total, 'thunder']], { src: this.S.actors[e.src], noReact: 1 }); if (b.hp > 0 && !this.save(b, 'con', 12).ok) this.addEffect(b, CD.prone); }); } if (e.frost && e.d >= 5) { b.effects = b.effects.filter(x => x !== e); this.addEffect(b, CD.frozen, { src: e.src }); }
    if (t.m?.dom && o.src && b.team === 'foe') { b.team0 = 'foe'; b.team = this.S.actors[o.src]?.team || 'pc'; this.log(`${this.nm(b)} artık başkasının sözünü dinliyor!`, 'big'); } return e;
  }
  dropEffect(b, e, quiet) {
    if (!b.effects?.includes(e)) return; b.effects = b.effects.filter(x => x !== e); if (!quiet) this.fx({ f: 'txt', id: b.id, s: e.n + ' bitti', c: 'mute' });
    if (e.m?.dom && b.team0) { b.team = b.team0; delete b.team0; } if (e.m?.xAct && !e.lethargyDone && e.n === 'Hızlanmış') this.addEffect(b, { n: 'Bitkin', ic: 'snail', d: 1, m: { spdMul: 0, noR: 1 }, c: ['incapacitated'] }); if (e.m?.mhp) b.hp = Math.min(b.hp, R.maxHp(b));
  }
  breakConc(a, why) {
    const c = a.conc; if (!c) return; a.conc = null; for (const b of this.actors) for (const e of [...(b.effects || [])]) if (e.cid === c.id) this.dropEffect(b, e, true);
    for (const x of [...this.actors]) if (x.sum?.cid === c.id) this.unsummon(x); for (const s of Object.values(this.S.scenes)) if (s.zones) s.zones = s.zones.filter(z => z.cid !== c.id); this.fx({ f: 'txt', id: a.id, s: 'Odak bozuldu', c: 'mute' }); this.log(`${this.nm(a)} **${c.n}** odağını ${why || 'bıraktı'}.`);
  }
  reveal(a, act) { for (const e of [...(a.effects || [])]) if (e.c?.includes('hidden') || (act && e.endAct)) this.dropEffect(a, e, true); }
  // ---- hasar / can ----
  async damage(b, parts, o = {}) {
    if (b.dead || R.any(b, 'gone')) return 0; const src = o.src; if (R.any(b, 'bub')) { this.fx({ f: 'txt', id: b.id, s: 'Dokunulmaz', c: 'good' }); return 0; } const res = R.resOf(b), sb = b.sb || {}; let tot = 0; const out = []; const wet = R.any(b, 'wet'), fz = R.any(b, 'frozen'); const PH = ['slashing', 'piercing', 'bludgeoning']; const red = (b.effects || []).reduce((t, e) => t + (e.ms?.ward ? e.d : 0), 0) + (hasFeat(b, 'heavymaster') && !o.magic && R.wearing(b)?.k === 'heavy' ? 3 : 0) + (R.any(b, 'song') && R.cl(b, 'wizard') >= 10 ? 5 : 0); let red0 = red; const heat = src && parts.some(p => p[1] === 'fire') ? (src.effects || []).reduce((t, e) => t + (e.ms?.heat ? e.d : 0), 0) : 0, rad = src && parts.some(p => p[1] === 'radiant') ? (src.effects || []).reduce((t, e) => t + (e.ms?.rad ? e.d : 0), 0) : 0; if (heat) parts = parts.map((p, i) => p[1] === 'fire' && i === parts.findIndex(q => q[1] === 'fire') ? [p[0] + heat, 'fire'] : p); if (rad) parts = parts.map((p, i) => i === parts.findIndex(q => q[1] === 'radiant') ? [p[0] + rad, 'radiant'] : p);
    for (let [v, t] of parts) { v = Math.max(0, Math.floor(v)); if (sb.imm?.includes(t)) v = 0; else { if (res.has(t) && !(o.src && o.spell && hasFeat(o.src, 'elemental')) && !(o.magic && ['slashing', 'piercing', 'bludgeoning'].includes(t) && !R.isPC(b))) v = Math.floor(v / 2); if (sb.vul?.includes(t) || (wet && (t === 'lightning' || t === 'cold')) || (fz && ['bludgeoning', 'thunder', 'force'].includes(t))) v *= 2; if (red0 && PH.includes(t)) { const u = Math.min(red0, v); v -= u; red0 -= u; } if (t === 'thunder' && R.zonesAt(this.scOf(b), R.ix(this.scOf(b), b.x, b.y)).some(z => z.k === 'hush')) v = 0; } tot += v; if (parts.length < 6) out.push(`${v} ${DMG[t][0].toLocaleLowerCase('tr')}`); if (sb.regenStop?.includes(t)) b.noRegen = 1; }
    if (fz && tot && parts.some(p => ['bludgeoning', 'thunder', 'force'].includes(p[1]))) b.effects = b.effects.filter(e => !e.m?.frozen); if (o.half) tot = Math.floor(tot / 2); if (o.spell && tot && this.here(b).some(p => p.team === b.team && subIs(p, 'paladin', 2, 7) && !R.incap(p) && R.gap(p, b) <= 10)) tot = Math.floor(tot / 2);
    this.fx({ f: 'dmg', id: b.id, v: tot, t: parts[0]?.[1] || 'force', crit: !!o.crit }); this.log(`${this.nm(b)} ${tot ? `**${tot}** hasar aldı (${out.join(', ')}${o.half ? ', yarı' : ''})` : 'hasar almadı'}.`); if (!tot) { this.sync(); return 0; } if (this.S.combat) this.S.combat.hit = this.S.combat.round; if (src && src !== b && this.hostile(src, b)) { this.io.stat?.(src, 'dmg', tot); this.io.stat?.(src, 'big', tot); if (o.crit) this.io.stat?.(src, 'crit'); } this.io.stat?.(b, 'took', tot);
    b.hurt = 1; for (const e of [...(b.effects || [])]) { if (e.brk) this.dropEffect(b, e); if (e.hit2 && (e.d -= 2) <= 0) this.dropEffect(b, e, true); if (e.m?.bond && !o.bond) { const g = this.S.actors[e.src]; if (g && g !== b && g.hp > 0) await this.damage(g, [[tot, parts[0][1]]], { bond: 1, noReact: 1 }); } }
    let left = tot; if (b.thp) { const u = Math.min(b.thp, left); b.thp -= u; left -= u; }
    if (b.form && left) { if (left >= b.form.hp) { left -= b.form.hp; this.endForm(b); } else { b.form.hp -= left; left = 0; } }
    const wasDown = b.hp <= 0; b.hp -= left;
    if (wasDown && R.isPC(b)) {
      b.hp = 0;
      // A hit absorbed by temporary HP must not run the initial knockdown again.
      if (left >= R.maxHp(b)) this.die(b, src);
      else if (left) {
        if (!b.ds || b.ds.stable) b.ds = { s: 0, f: 0 };
        b.ds.f += o.crit ? 2 : 1;
        if (b.ds.f >= 3) this.die(b, src);
      }
    }
    else if (b.hp <= 0) {
      const over = -b.hp; b.hp = 0; const wd = b.effects?.find(e => e.m?.ward);
      if (wd) { b.hp = 1; this.dropEffect(b, wd); this.log(`${this.nm(b)} Ölüm Muskası sayesinde ayakta!`); }
      else if (o.melee && src?.tg?.nonlethal && !R.isPC(b)) { b.hp = 1; b.team = 'neutral'; b.ko = 1; this.addEffect(b, { n: 'Baygın', ic: 'knocked-out-stars', d: 1000, m: {}, c: ['unconscious', 'prone'] }); this.log(`${this.nm(b)} **bayıldı**.`, 'big'); if (this.S.combat) this.S.combat.xp += CRXP[b.sb.cr] ?? b.sb.cr * 700; }
      else if (subIs(b, 'sorcerer', 3) && !b.res?.grave && over < R.maxHp(b)) { this.spend(b, 'grave'); b.hp = 1; this.log(`${this.nm(b)} **mezara sırtını döndü!**`); }
      else if (R.raceOf(b) === 'halforc' && !b.res?.relent && over < R.maxHp(b)) { this.spend(b, 'relent'); b.hp = 1; this.fx({ f: 'txt', id: b.id, s: 'AMANSIZ!', c: 'good' }); this.log(`${this.nm(b)} **amansızca** ayakta kaldı!`); }
      else if (R.cl(b, 'barbarian') >= 11 && R.any(b, 'rage') && this.save(b, 'con', 10).ok) { b.hp = 1; this.log(`${this.nm(b)} öfkesiyle ayakta kaldı!`); }
      else if (sb.fort && !o.crit && !parts.some(p => p[1] === 'radiant') && this.save(b, 'con', 5 + tot).ok) { b.hp = 1; this.log(`${this.nm(b)} dağılmayı reddediyor!`); }
      else if (R.isPC(b)) { this.breakConc(b, 'kaybetti'); b.effects = (b.effects || []).filter(e => !['Öfkeli'].includes(e.n)); b.ds = { s: 0, f: 0 }; if (over >= R.maxHp(b)) this.die(b); else { this.fx({ f: 'down', id: b.id }); this.log(`${this.nm(b)} **yere yığıldı!**`, 'big'); this.io.stat?.(b, 'down'); this.io.fell?.(b); } }
      else this.die(b, src);
      if (src && src.hp > 0 && subIs(src, 'warlock', 0) && this.hostile(src, b) && b.hp <= 0) { const v = Math.max(1, R.mod(R.abil(src, 'cha')) + R.cl(src, 'warlock')); src.thp = Math.max(src.thp || 0, v); this.fx({ f: 'txt', id: src.id, s: `+${v} geçici can`, c: 'good' }); }
    }
    if (b.conc && b.hp > 0) { const dc = Math.max(10, Math.floor(tot / 2)); const s = this.save(b, 'con', dc, { concSave: 1, src }); if (!s.ok) this.breakConc(b, 'yitirdi'); }
    if (src && b.hp > 0 && src.marks?.includes('mk_cull') && !R.isPC(b) && b.hp <= src.level) { this.log(`${this.nm(src)} **sonunu getirdi.**`); this.die(b, src); } if (src && b.hp <= 0 && !R.isPC(b)) await this.fire(src, 'kill', { b }); if (!src || o.noReact) await this.fire(b, 'hurt', {}); this.sync();
    if (src && b.hp > 0 && src.hp > 0 && this.S.combat && !o.noReact && this.hostile(src, b) && this.canReact(b) && R.gap(b, src) <= 60) {
      const kn = b.spells?.includes('hellish_rebuke') && this.slotFor(b, 1), rc = R.raceOf(b) === 'tiefling' && !b.res?.rebuke;
      if ((kn || rc) && await this.askReact(b, 'rebuke', 'Cehennem Azarı', `${src.name} sana ${tot} hasar verdi. Alevlerle karşılık ver?`, 'burning-eye')) { b.turn.R = 0; let l = 1; if (rc) this.spend(b, 'rebuke'); else { l = kn; this.useSlot(b, l); } const ci = R.castInfo(b); this.fx({ f: 'cast', id: b.id, vfx: 'fire', n: 'Cehennem Azarı' }); this.fx({ f: 'proj', id: b.id, to: src.id, vfx: 'fire', hit: 1 }); const s = this.save(src, 'dex', ci.dc, { spell: 1 }); await this.damage(src, [[this.dice(1 + l + 'd10').total / (s.ok ? 2 : 1), 'fire']], { src: b, noReact: 1 }); }
    }
    return tot;
  }
  die(b, src) { if (!b.dead) this.io.died?.(b, src); b.dead = true; b.hp = 0; this.breakConc(b, 'kaybetti'); b.effects = []; this.fx({ f: 'die', id: b.id }); this.log(`${this.nm(b)} **${R.isPC(b) ? 'öldü' : 'yenildi'}.**`, 'big'); if (src && !R.isPC(b)) this.io.stat?.(src, 'kill'); if (R.isPC(b)) this.io.chron?.(`**${b.name}** öldü.`, 'olum'); else if (b.boss || b.sb.cr >= 8) this.io.chron?.(`**${b.name}** yenildi${src && R.isPC(src) ? `. Son vuruş ${src.name}` : ''}.`, 'zafer'); if (!R.isPC(b) && this.S.combat && b.team === 'foe') this.S.combat.xp = (this.S.combat.xp || 0) + (CRXP[b.sb.cr] ?? b.sb.cr * 700); for (const x of [...this.actors]) for (const e of [...(x.effects || [])]) if (e.hold === b.id) this.dropEffect(x, e, true); if (!R.isPC(b)) { const k = b.sb.look?.key && b.base ? b.base : b.base; if (typeof k === 'string') { this.S.codex ??= {}; this.S.codex[k] = (this.S.codex[k] || 0) + 1; } } if (b.sum) this.unsummon(b, 1); }
  unsummon(b, dead) { if (!dead) { this.fx({ f: 'txt', id: b.id, s: 'Ayrıldı', c: 'mute' }); if (this.leaveCombat(b.id)) { delete this.S.actors[b.id]; this.gen++; this.io.enqueue(() => this.next()); } else delete this.S.actors[b.id]; } }
  heal(b, n, src) {
    if (b.dead) return 0; if (R.any(b, 'noHeal')) { this.fx({ f: 'txt', id: b.id, s: 'İyileşemiyor', c: 'bad' }); return 0; } if (R.any(b, 'bleed') && n > 0) b.effects = b.effects.filter(e => !e.m?.bleed); const mx = R.maxHp(b), was = b.hp; b.hp = Math.min(mx, b.hp + Math.max(0, Math.floor(n))); const g = b.hp - was;
    if (was <= 0 && b.hp > 0) { b.ds = null; this.fx({ f: 'up', id: b.id }); this.addEffect(b, { n: 'Yere Düşmüş', ic: 'falling', d: 100, m: {}, c: ['prone'] }); if (this.S.combat && this.S.combat.order[this.S.combat.i] !== b.id) b.turn = { ...b.turn, R: 1 }; }
    this.fx({ f: 'heal', id: b.id, v: g }); this.log(`${this.nm(b)} **${g}** can kazandı.`); if (src) this.io.stat?.(src, 'heal', g); return g;
  }
  endForm(b) { b.form = null; this.fx({ f: 'form', id: b.id }); this.log(`${this.nm(b)} kendi biçimine döndü.`); }
  // ---- reaksiyonlar ----
  canReact(b) { return this.S.combat && this.S.combat.order.includes(b.id) && (b.turn?.R ?? 1) > 0 && !R.incap(b) && !R.any(b, 'noR'); }
  async askReact(b, k, title, txt, ic) {
    if (!R.isPC(b) || b.bot || this.io.away?.(b)) return b.rx?.[k] !== 'off'; const md = b.rx?.[k] || 'ask'; if (md === 'off') return false; if (md === 'auto') return true; this.sync();
    return await this.io.ask(b, { k: 'react', title, txt, ic, aid: b.id }) === true;
  }
  slotFor(a, lv) { const mx = R.slotsMax(a); for (let l = lv; l <= mx.length; l++) if ((a.slots?.[l - 1] || 0) < mx[l - 1]) return l; return 0; }
  useSlot(a, l) { a.slots ??= []; while (a.slots.length < l) a.slots.push(0); a.slots[l - 1]++; }
  // ---- saldırı ----
  async attack(a, b, at, o = {}) {
    const s = this.scOf(a); if (b.dead || a.hp <= 0) return false; if (R.any(b, 'sanct') && !o.oa) { const e = b.effects.find(x => x.m?.sanct); if (!this.save(a, 'wis', e.dc || 13).ok) { this.log(`${this.nm(a)} Sığınak yüzünden vuramadı.`); return false; } }
    const cx = R.atkContext(s, a, b, at, this.here(a), this.S.set); let ad = cx.ad; if (o.oa && hasFeat(a, 'sentinel')) ad = Math.min(1, ad + 1); { const w = R.last(b, 'warded'); if (w?.includes(R.typeOf(a))) ad = Math.max(-1, ad - 1); } if (subIs(b, 'warlock', 3, 6) && (b.res?.entropy || 0) < 1 && this.S.combat && ad > -1) { this.spend(b, 'entropy'); ad = Math.max(-1, ad - 1); b._ent = 1; this.fx({ f: 'txt', id: b.id, s: 'Entropi', c: 'good' }); } a.turn ??= {}; const mf = a.marks?.includes('mk_first') && !a.turn.mf ? (a.turn.mf = 1, R.profOf(a.level)) : 0;
    const wpnKind = at.melee ? 'melee' : at.spell ? 'cast' : 'ranged';
    const r = this.d20(a, { adv: ad, mod: at.hit + cx.hi + mf, dice: R.list(a, 'atkDie') }); if (subIs(a, 'ranger', 2, 11) && !a.turn.stalk && r.total < cx.ac && r.k < 20) { a.turn.stalk = 1; const q = rnd(20); if (q > r.k) { r.total += q - r.k; r.k = q; r.d.push(q); } } const crit = (r.k >= R.critMin(a, at) && r.k > 1) || (subIs(a, 'rogue', 1, 3) && r.k !== 1 && b.effects?.some(e => e.n === 'Şaşırmış') && r.total >= cx.ac + 0) || (at.melee && cx.d <= 5 && r.k !== 1 && ['paralyzed', 'unconscious'].some(c => R.has(b, c)) && r.total >= cx.ac), fum = r.k === 1;
    let ac = R.acOf(b) + cx.cv; if (!crit && !fum) this.boost(a, r, ac); if (!crit && r.total < ac && a.marks?.includes('mk_luck') && (a.res?.mk_luck || 0) < 3 && this.inCombat(a)) { this.spend(a, 'mk_luck'); r.total = ac; this.log(`${this.nm(a)} **Kader Düğümü** çözdü: ıska isabet oldu!`); } let hit = crit || (!fum && r.total >= ac); this.reveal(a, true);
    for (const e of [...(a.effects || [])]) if (e.use === 'atk' || e.m?.atkAdv) this.dropEffect(a, e, true); for (const e of [...(b.effects || [])]) if (e.use === 'def') this.dropEffect(b, e, true);
    const img = b.effects?.find(e => e.m?.images > 0); let imgHit = false;
    if (hit && img) { const need = [0, 11, 8, 6][img.m.images]; if (rnd(20) >= need) { imgHit = true; hit = false; img.m = { images: img.m.images - 1 }; if (!img.m.images) this.dropEffect(b, img, true); } }
    this.showRoll(a, `${at.n} → ${b.name}`, r, { ac, ok: hit, crit, fum, kind: 'atk' });
    const why = [...cx.adv.map(x => '+' + x), ...cx.dis.map(x => '−' + x), ...(cx.cv ? [`siper +${cx.cv}`] : []), ...(cx.hi ? [`yükseklik ${R.sgn(cx.hi)}`] : [])];
    this.log(`${this.nm(a)} → ${this.nm(b)} **${at.n}**${o.oa ? ' (fırsat saldırısı)' : ''}: ${this.rtxt(r)} / ZS ${ac}: ${crit ? '**KRİTİK!**' : hit ? '**isabet**' : imgHit ? 'yansımayı vurdu' : fum ? 'feci ıska' : 'ıska'}${why.length ? ` _(${why.join(', ')})_` : ''}`);
    if (hit && !crit && this.canReact(b) && b.id !== a.id) {
      const kn = R.actList(b).sp.includes('shield') && this.slotFor(b, 1); if (kn && r.total < ac + 5 && await this.askReact(b, 'shield', 'Büyü Kalkanı', `${a.name} ${r.total} ile isabet ettirmek üzere (ZS ${ac}). +5 ZS ile savuştur?`, 'magic-shield')) { b.turn.R = 0; this.useSlot(b, kn); this.addEffect(b, ACTS.shield.ef, { src: b.id }); ac += 5; hit = r.total >= ac; this.log(`${this.nm(b)} **Büyü Kalkanı** kaldırdı!`); }
    }
    if (hit && !crit && at.melee && hasFeat(b, 'defduel') && ITEMS[b.eq?.main]?.p?.includes('finesse') && this.canReact(b) && r.total < ac + R.profOf(b.level) && await this.askReact(b, 'defduel', 'Savunma Düellocusu', `${a.name} ${r.total} ile isabet ettirmek üzere (ZS ${ac}). +${R.profOf(b.level)} ZS ile karşıla?`, 'stiletto')) { b.turn.R = 0; ac += R.profOf(b.level); hit = r.total >= ac; }
    if (hit && !crit) for (const c of this.here(a)) if (hit && subIs(c, 'bard', 0, 3) && this.hostile(c, a) && this.canReact(c) && R.gap(c, a) <= 60 && (c.res?.inspire || 0) < R.resMax(c).inspire && r.total - 4 < ac && await this.askReact(c, 'cutting', 'Keskin Sözler', `${a.name}, ${b.name} hedefine ${r.total} attı (ZS ${ac}). Zarını düşür?`, 'tongue')) { c.turn.R = 0; this.spend(c, 'inspire'); const v = rnd(R.cl(c, 'bard') >= 5 ? 8 : 6); hit = r.total - v >= ac; this.log(`${this.nm(c)} keskin sözleriyle zarı **${v}** düşürdü${hit ? '' : ': ıska!'}`); }
    this.fx({ f: 'atk', id: a.id, to: b.id, kind: wpnKind, w: at.mm || (at.mon ? 'mon' : at.unarmed ? 'fist' : ''), hit, crit, img: imgHit, vfx: at.vfx || (at.dmg[0]?.[1] && !['slashing', 'piercing', 'bludgeoning'].includes(at.dmg[0][1]) ? at.dmg[0][1] : ''), heavy: at.two || at.heavy });
    if (!hit) { this.fx({ f: 'txt', id: b.id, s: imgHit ? 'Yansıma!' : 'Iska', c: 'mute' }); if (b._ent) { delete b._ent; this.addEffect(b, { n: 'Entropi', ic: 'evil-eyes', d: 2, m: { atkAdv: 1 }, good: 1 }); } await this.missAfter(a, b, at); await this.settle(); this.sync(); return false; } delete b._ent;
    // hasar
    const parts = []; const roll = (e, t) => { const q = this.dice(e, { crit, gwf: at.wpn && at.heavy && a.style === 'great' && at.melee }); parts.push([q.total, t]); }; for (const [e, t] of at.dmg) roll(e, t); const t0 = at.dmg[0]?.[1] || 'force';
    if (at.xmod) parts[0][0] += at.xmod; if (hasFeat(a, 'savage') && at.wpn && at.melee && !(a.turn?.sav)) { a.turn = { ...a.turn, sav: 1 }; const q = this.dice(at.dmg[0][0], { crit }).total; if (q > parts[0][0]) parts[0][0] = q; } if (crit && at.wpn && at.melee) { let x = (R.raceOf(a) === 'halforc' ? 1 : 0) + (R.cl(a, 'barbarian') >= 17 ? 3 : R.cl(a, 'barbarian') >= 13 ? 2 : R.cl(a, 'barbarian') >= 9 ? 1 : 0); while (x--) parts[0][0] += this.dice(at.dice).total; }
    const wm = at.wpn || at.unarmed || at.mon; a.turn ??= {};
    if (wm) {
      if (R.any(a, 'rage') && at.melee && at.ab === 'str') parts[0][0] += R.cl(a, 'barbarian') >= 16 ? 4 : R.cl(a, 'barbarian') >= 9 ? 3 : 2;
      if (R.sneakDice(a) && at.finesse && !a.turn.sneak && ad >= 0 && (ad > 0 || this.here(a).some(x => x !== a && x.team === a.team && !R.incap(x) && R.gap(x, b) <= 5) || (R.passive(a, 'solo') && R.gap(a, b) <= 5 && !this.here(a).some(x => x !== a && x !== b && x.hp > 0 && R.gap(a, x) <= 5)))) { a.turn.sneak = 1; roll(R.sneakDice(a) + 'd6', t0); this.log(`${this.nm(a)} **Sinsi Saldırı** yaptı!`); }
      if (crit && subIs(a, 'rogue', 1, 3)) roll('2d6', 'poison'); if (R.cl(a, 'ranger') >= 20 && !a.turn.slay) { a.turn.slay = 1; parts[0][0] += Math.max(1, R.mod(R.abil(a, 'wis'))); }
      for (const [k, ab, ef] of [['man_trip', 'str', 'prone'], ['man_fear', 'wis', 'frightened'], ['man_push', 'str', 'push']]) if (a.tg?.[k] && a.kind === 'pc' && (a.res?.sup || 0) < (R.resMax(a).sup || 0) && !a.turn.man) { a.turn.man = [ab, ef]; this.spend(a, 'sup'); roll(R.cl(a, 'fighter') >= 10 ? '1d10' : '1d8', t0); this.log(`${this.nm(a)} **${ACTS[k].n}**!`); }
      if (subIs(a, 'ranger', 0, 3) && !a.turn.colossus && b.hp < R.maxHp(b)) { a.turn.colossus = 1; roll('1d8', t0); } if (R.cl(a, 'cleric') >= 8 && !a.turn.strike) { a.turn.strike = 1; roll(R.cl(a, 'cleric') >= 14 ? '2d8' : '1d8', 'radiant'); } if (R.cl(a, 'paladin') >= 11 && at.melee) roll('1d8', 'radiant');
      for (const w of R.list(a, 'wpnDie')) roll(w[0], w[1]); await this.hitDice(a, b, at, parts, roll, t0, ad); const sm = a.sb; if (sm?.martial && !a.turn.mart && this.here(a).some(x => x !== a && x.team === a.team && !R.incap(x) && R.gap(x, b) <= 5)) { a.turn.mart = 1; roll(sm.martial, t0); }
      const lv = +a.tg?.smite; if (R.cl(a, 'paladin') && at.melee && lv) { const l = this.slotFor(a, lv) === lv ? lv : 0; if (l) { this.useSlot(a, l); roll(Math.min(5, 1 + l) + (['undead', 'fiend'].includes(R.typeOf(b)) ? 1 : 0) + 'd8', 'radiant'); this.fx({ f: 'cast', id: b.id, vfx: 'radiant', n: 'İlahi Darbe', on: 1 }); this.log(`${this.nm(a)} **İlahi Darbe** indirdi! (${l}. seviye yuva)`); if (!crit || this.slotFor(a, lv) !== lv) a.tg.smite = 0; } else a.tg.smite = 0; }
      if (R.any(a, 'weak')) for (const p of parts) p[0] /= 2; if (at.mul) for (const p of parts) p[0] *= at.mul;
    }
    for (const e of b.effects || []) if (e.m?.mark && e.src === a.id && (wm || e.m.mark === '1d8')) roll(e.m.mark, e.m.mark === '1d8' ? 'necrotic' : t0);
    if (parts[0] && !at.melee && wm && R.cl(b, 'monk') >= 3 && this.canReact(b)) { const v = rnd(10) + R.mod(R.abil(b, 'dex')) + R.cl(b, 'monk'); b.turn.R = 0; parts[0][0] = Math.max(0, parts[0][0] - v); this.log(`${this.nm(b)} oku saptırdı (−${v}).`); }
    let half = false; if (R.cl(b, 'rogue') >= 5 && this.canReact(b) && await this.askReact(b, 'uncanny', 'Tekinsiz Kaçış', `${a.name} sana ${parts.reduce((x, p) => x + Math.floor(p[0]), 0)} hasar verecek. Yarıya indir?`, 'dodging')) { b.turn.R = 0; half = true; }
    const done = parts.length ? await this.damage(b, parts, { src: a, crit, half, melee: at.melee, spell: at.spell, magic: at.spell || ITEMS[at.item]?.plus || (R.cl(a, 'monk') >= 6) }) : 0;
    if (at.leech && done) this.heal(a, at.leech === 2 ? done : done / 2);
    if ((crit || b.hp <= 0) && hasFeat(a, 'gwm') && at.wpn && at.melee && this.inCombat(a) && !a.turn.gw) { a.turn.gw = 1; a.turn.atk = (a.turn.atk || 0) + 1; this.fx({ f: 'txt', id: a.id, s: 'Bir vuruş daha!', c: 'good' }); }
    if (hasFeat(a, 'mobile') && at.melee && a.turn) { a.turn.safe = [...(a.turn.safe || []), b.id]; }
    if (Array.isArray(a.turn.man) && b.hp > 0) { const [ab, ef] = a.turn.man; a.turn.man = 1; if (!this.save(b, ab, 8 + R.profOf(a.level) + Math.max(R.mod(R.abil(a, 'str')), R.mod(R.abil(a, 'dex')))).ok) { if (ef === 'push') this.push(b, a, 15); else this.addEffect(b, ef === 'prone' ? { n: 'Yere Düşmüş', ic: 'falling', d: 100, m: {}, c: ['prone'] } : { n: 'Korkmuş', ic: 'terror', d: 1, m: {}, c: ['frightened'], end: 'src' }, { src: a.id }); } }
    if (b.hp > 0) {
      const rd = at.rider; if (rd?.leech && done) this.heal(a, Math.floor(done / 2)); if (rd?.push) this.push(b, a, rd.push); if (rd?.ef && (!rd.sv || !this.save(b, rd.sv, rd.dc, { conds: [rd.ef[0]] }).ok)) this.addEffect(b, { n: rd.ef[1], ic: COND[rd.ef[0]][1], d: rd.ef[2], m: {}, c: [rd.ef[0]], rs: rd.ef[3] }, { src: a.id, dc: rd.dc || 12 });
      if (at.melee && wm && R.cl(a, 'monk') && a.tg?.stun_strike && a.level >= 5 && (a.res?.ki || 0) < R.resMax(a).ki) { this.spend(a, 'ki'); if (!this.save(b, 'con', R.castInfo(a).dc).ok) this.addEffect(b, { n: 'Sersem', ic: 'stoned-skull', d: 1, m: {}, c: ['stunned'], end: 'src' }, { src: a.id }); }
      if (at.flurry && subIs(a, 'monk', 0) && !this.save(b, 'dex', R.castInfo(a).dc).ok) this.addEffect(b, { n: 'Yere Düşmüş', ic: 'falling', d: 100, m: {}, c: ['prone'] });
    }
    await this.hitAfter(a, b, at, crit, done); if (o.oa && hasFeat(a, 'sentinel') && b.hp > 0) { if (b.turn) b.turn.mv = 0; b.snared = 1; } await this.settle(); this.sync(); return true;
  }
  push(b, a, ft) {
    const s = this.scOf(b); const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y); let moved = 0; const x0 = b.x, y0 = b.y, h0 = R.hAt(s, b.x, b.y), path = [[b.x, b.y]];
    for (let i = 0; i < ft / 5; i++) { const nx = b.x + dx, ny = b.y + dy; if ((!dx && !dy) || R.cellsOf(b, nx, ny).some(([u, v]) => R.blockMove(s, u, v, 1) || R.hAt(s, u, v) > R.hAt(s, b.x, b.y) || this.here(b).some(o => o !== b && R.cellsOf(o).some(([p, q]) => p === u && q === v)))) break; b.x = nx; b.y = ny; path.push([nx, ny]); moved++; }
    if (moved) { this.fx({ f: 'move', id: b.id, path, push: 1 }); const drop = h0 - R.hAt(s, b.x, b.y); return { moved, drop: R.canFly(b) ? 0 : drop, x0, y0 }; } return { moved: 0, drop: 0 };
  }
  // ---- hareket ----
  async move(a, x, y, o = {}) {
    const s = this.scOf(a), cb = this.S.combat && this.S.combat.order.includes(a.id); if (R.immobile(a) || a.hp <= 0) no('Hareket edemiyorsun.'); if (R.has(a, 'prone') && !R.canFly(a) && cb) { const c = hasFeat(a, 'athlete') ? 0 : Math.floor(R.speedOf(a) / 2); if (a.turn.mv < c) no('Kalkmak için hareketin yetmiyor.'); a.turn.mv -= c; }
    for (const x of this.here(a)) for (const e of [...(x.effects || [])]) if (e.hold === a.id) this.dropEffect(x, e);
    a.effects = (a.effects || []).filter(e => { if (e.c?.includes('prone') && e.c.length === 1) { this.fx({ f: 'up', id: a.id }); return false; } return true; });
    const r = R.reach(s, a, this.here(a), cb ? a.turn.mv : 2000, { avoid: o.avoid, ghost: !cb }); const i = R.ix(s, x, y); if (!r.end.has(i)) no(cb ? 'Oraya yetişemezsin.' : 'Oraya giden yol yok.');
    delete a.snared; { const bm = a.effects?.find(e => e.m?.boomer); if (bm) { this.dropEffect(a, bm, true); this.fx({ f: 'cast', id: a.id, vfx: 'thunder', n: 'Gürleme' }); await this.damage(a, [[this.dice(bm.m.boomer).total, 'thunder']], { src: this.S.actors[bm.src], noReact: 1 }); if (a.hp <= 0) return; } } const p = R.pathTo(s, r, i); let seg = [p[0]]; const flush = () => { if (seg.length > 1) { this.fx({ f: 'move', id: a.id, path: seg }); this.sync(); } seg = [[a.x, a.y]]; }; const noOA = R.any(a, 'noOA') || o.noOA; let c0 = 0;
    for (let k = 1; k < p.length; k++) {
      const [nx, ny] = p[k];
      if (cb && !noOA && !R.any(a, 'gone')) for (const f of this.here(a)) if (this.hostile(f, a) && this.canReact(f) && !a.turn?.safe?.includes(f.id) && !R.has(a, 'invisible') && !R.has(a, 'hidden')) { const at = R.attacks(f).filter(t => t.melee && t.dmg.length).sort((q, w) => R.avgDice(w.dmg[0][0]) - R.avgDice(q.dmg[0][0]))[0]; if (!at) continue; if (R.gap(f, a) <= at.rng && R.gap(f, a, f.x, f.y) <= at.rng && gapAt(f, a, nx, ny) > at.rng) { flush(); if (await this.askReact(f, 'oa', 'Fırsat Saldırısı', `${a.name} yanından uzaklaşıyor. ${at.n} ile vur?`, 'crossed-swords')) { f.turn.R = 0; await this.attack(f, a, at, { oa: 1 }); if (a.snared || a.hp <= 0 || R.immobile(a) || a.dead) { this.sync(); return; } } } }
      const cst = r.cost.get(R.ix(s, nx, ny)); if (cb) a.turn.mv -= cst - c0; c0 = cst; a.x = nx; a.y = ny; seg.push([nx, ny]);
      const st = await this.stepOn(a, s, flush); if (st) { flush(); this.sync(); return; }
      if (!cb && R.isPC(a) && !this.S.combat) { if (this.io.passive(a)) { flush(); this.sync(); return; } if (this.io.seen(a)) { flush(); this.sync(); return; } }
      if (cb) for (const f of this.here(a)) if (hasFeat(f, 'polearm') && this.hostile(f, a) && this.canReact(f) && f.hp > 0) { const at = R.attacks(f).find(t => t.melee && ['glaive', 'halberd', 'pike', 'quarterstaff', 'spear'].includes(R.wtOf(t.item))); const [px, py] = p[k - 1]; if (!at || gapAt(f, a, px, py) <= at.rng || R.gap(f, a) > at.rng) continue; flush(); if (await this.askReact(f, 'oa', 'Sırıklı Karşılama', `${a.name} menziline girdi. ${at.n} ile vur?`, 'halberd')) { f.turn.R = 0; await this.attack(f, a, at, { oa: 1 }); if (a.snared || a.hp <= 0 || a.dead || R.immobile(a)) { this.sync(); return; } } }
      // hazırlıkta bekleyenler
      if (cb) for (const f of this.here(a)) if (R.any(f, 'ready') && this.hostile(f, a) && this.canReact(f) && f.hp > 0) { const at = R.attacks(f).filter(t => t.dmg.length && t.c !== 'B' && R.gap(f, a) <= (Array.isArray(t.rng) ? t.rng[0] : t.rng))[0]; if (!at || !R.canSeeCell(s, f, a)) continue; flush(); if (await this.askReact(f, 'ready', 'Hazırlık', `${a.name} menziline girdi. ${at.n} ile saldır?`, 'targeting')) { f.turn.R = 0; this.dropEffect(f, f.effects.find(e => e.m?.ready), true); await this.attack(f, a, at, { oa: 1 }); if (a.hp <= 0 || a.dead || R.immobile(a)) { this.sync(); return; } } }
    }
    flush(); if (R.has(a, 'hidden')) this.checkHidden(a); if (!cb && R.isPC(a)) { const ob = R.objAt(s, a.x, a.y); if (ob?.t === 'portal' && ob.to && this.S.scenes[ob.to]) await this.io.portal(ob.to, a); }
    this.sync();
  }
  async stepOn(a, s, flush) {
    const fly = R.canFly(a); for (const [x, y] of R.cellsOf(a)) {
      if (!R.inside(s, x, y)) continue; const i = R.ix(s, x, y), ob = s.ob[i];
      if (ob?.t === 'trap' && !fly && !ob.off && !(ob.found && a.team === 'pc')) { ob.off = 1; ob.found = 1; flush(); this.log(`${this.nm(a)} bir **tuzağa** bastı!`, 'big'); this.fx({ f: 'area', cells: [[x, y]], vfx: ob.dt || 'poison', x, y, id: a.id }); const sv = this.save(a, 'dex', ob.dc || 13, { trap: 1 }); await this.damage(a, [[this.dice(ob.dmg || '2d6').total / (sv.ok ? 2 : 1) / (hasFeat(a, 'delver') ? 2 : 1), ob.dt || 'piercing']]); if (a.hp <= 0) return true; }
      if (s.fl[i] === 'l' && !fly && !a.turn?.lava) { flush(); a.turn = { ...a.turn, lava: 1 }; await this.damage(a, [[this.dice('4d10').total, 'fire']]); if (a.hp <= 0) return true; }
      if (s.fl[i] === 'u' && !fly && !R.any(a, 'wet')) this.addEffect(a, CD.wet); for (const z of R.zonesAt(s, i)) { if (fly && ['water', 'shock', 'acidp', 'oil', 'fire', 'cinder'].includes(z.k) && !z.dmg) continue; if (fly && ['grease', 'ice', 'spikes', 'vines'].includes(z.k)) continue; if (await this.zoneHit(a, z, false, flush)) return true; }
    }
    for (const g of this.here(a)) { const au = R.last(g, 'aura'); if (au && this.hostile(g, a) && R.gap(g, a) <= au.r && this.S.combat && !a.turn?.['au' + g.id]) { flush(); if (await this.auraHit(g, a, au)) return true; } } return false;
  }
  async auraHit(g, a, au) { a.turn = { ...a.turn, ['au' + g.id]: 1 }; const s = this.save(a, au.sv, R.castInfo(g).dc, { spell: 1 }); this.fx({ f: 'area', cells: [[a.x, a.y]], vfx: au.type, x: a.x, y: a.y, id: g.id }); const up = g.effects.find(e => e.m?.aura)?.up || 0; await this.damage(a, [[this.dice(3 + up + 'd8').total / (s.ok ? 2 : 1), au.type]], { src: g, noReact: 1 }); return a.hp <= 0; }
  async zoneHit(a, z, start, flush = () => {}) {
    const def = ZONES[z.k][1]; a.turn ??= {}; if (z.foes && !this.hostile(this.S.actors[z.src] || a, a)) return false; if (def.wet && !R.any(a, 'wet')) this.addEffect(a, CD.wet); if (def.ef && !(def.ef === 'burn' && z.dmg) && !a.effects?.some(e => e.n === CD[def.ef].n)) this.addEffect(a, CD[def.ef], { src: z.src }); if (def.step && !start) { flush(); await this.damage(a, [[this.dice(def.step[0]).total, def.step[1]]]); return a.hp <= 0; } const key = 'z' + z.id; if (a.turn[key]) return false; const src = this.S.actors[z.src];
    if (z.dmg) { a.turn[key] = 1; flush(); const s = z.sv ? this.save(a, z.sv, z.dc, { spell: 1 }) : { ok: false }; await this.damage(a, z.dmg.map(([e, t]) => [this.dice(e).total / (s.ok ? 2 : 1), t]), { src, noReact: 1 }); return a.hp <= 0; }
    if (def.dmg) { a.turn[key] = 1; flush(); await this.damage(a, [[this.dice(def.dmg[0]).total, def.dmg[1]]], { src, noReact: 1 }); return a.hp <= 0; }
    if (def.c && !R.has(a, def.c)) { a.turn[key] = 1; flush(); const s = this.save(a, def.sv, z.dc || 12, { spell: 1 }); if (!s.ok) { const e = this.addEffect(a, { n: def.c === 'prone' ? 'Yere Düşmüş' : 'Ağa Takılmış', ic: COND[def.c][1], d: def.c === 'prone' ? 100 : 10, m: {}, c: [def.c], rs: def.c === 'prone' ? undefined : 'str' }, { dc: z.dc, src: z.src }); if (e) e.cid = def.c === 'prone' ? undefined : z.cid; return !!e; } }
    if (z.k === 'stink' && start) { a.turn[key] = 1; if (!this.save(a, 'con', z.dc, { type: 'poison' }).ok) this.addEffect(a, ACTS.stinking_cloud.ef, { src: z.src }); } return false;
  }
  checkHidden(a) { const s = this.scOf(a); for (const f of this.here(a)) if (this.hostile(f, a) && f.hp > 0 && !R.incap(f) && R.canSeeCell(s, f, a) && R.coverOf(s, f, a) < 2) { this.reveal(a); this.log(`${f.name}, ${this.nm(a)} gizlenirken fark etti.`); return; } }
  // ---- aksiyon bütçesi ----
  inCombat(a) { return !!this.S.combat && this.S.combat.order.includes(a.id); }
  myTurn(a) { return !this.S.combat || !this.inCombat(a) || this.S.combat.order[this.S.combat.i] === a.id; }
  payAttack(a) { if (!this.inCombat(a)) return; const t = a.turn; if (t.atk > 0) { t.atk--; return; } if (t.A <= 0 || R.any(a, 'noA')) no('Aksiyonun kalmadı.'); t.A--; t.atk = R.atkCount(a) - 1; t.did = 1; }
  async doAttack(a, atId, bid) {
    const b = this.S.actors[bid]; if (!b || b.dead || b.scene !== a.scene) no('Geçersiz hedef.'); const at = R.attacks(a).find(x => x.id === atId); if (!at) no('Bu saldırı yok.'); const s = this.scOf(a); if (R.incap(a)) no('Hareketsizsin.'); if (R.has(a, 'charmed') && a.effects.some(e => e.c?.includes('charmed') && e.src === b.id)) no('Büyüleyene saldıramazsın.');
    const d = R.gap(a, b); if (d > R.rngFt(at, true)) no('Menzil dışı.'); if (!R.canSeeCell(s, a, b)) no('Hedefi göremiyorsun.');
    if (this.inCombat(a)) { if (at.c === 'B') { if (a.turn.B <= 0) no('Bonus aksiyonun kalmadı.'); if (!a.turn.did) no('Önce ana elinle saldır.'); a.turn.B--; } else this.payAttack(a); }
    a.recklessOn = !!a.tg?.reckless && at.melee; await this.attack(a, b, at); if (at.throwIt && !this.inCombat(a)) { /* silah geri alınır */ } this.sync();
  }
  // ---- yetenek ve büyü ----
  async act(a, id, o = {}) {
    let act = R.getAct(a, id); if (!act) no('Bilinmeyen yetenek.'); const s = this.scOf(a), cb = this.inCombat(a); let item = null;
    if (o.item) { item = a.inv?.find(i => i.id === o.item); if (!item || ITEMS[o.item].act !== id) no('Bu eşya sende yok.'); act = { ...act, res: null }; if (a.form) no('Bu biçimde eşya kullanamazsın.'); } else if (act.item) no('Eşya gerekli.'); else { const l = R.actList(a); if (![...l.base, ...l.cls, ...l.sp].includes(id)) no('Bunu yapamazsın.'); }
    const scroll = item && ITEMS[o.item].scroll; const why = R.usable(a, id, scroll ? { ...act, sp: 0 } : act, cb); if (why) no(why); if (act.c === 'R') no('Reaksiyonlar kendiliğinden sorulur.');
    const ci0 = R.castInfo(a, id), ci = scroll ? { ...ci0, dc: Math.max(13, ci0.dc), atk: Math.max(5, ci0.atk) } : ci0; if (act.sp && R.zonesAt(s, R.ix(s, a.x, a.y)).some(z => z.k === 'hush')) no('Sessizliğin içinde büyü yapılamaz.'); if (act.halo) act = { ...act, dmg: [[R.cl(a, 'druid') >= 10 ? '1d8' : R.cl(a, 'druid') >= 6 ? '1d6' : '1d4', 'necrotic']] }; if (act.chroma && this.S.actors[o.targets?.[0]]) { const b = this.S.actors[o.targets[0]], rs = R.resOf(b), W = R.any(b, 'wet'), k = ['fire', 'cold', 'lightning', 'acid', 'thunder', 'poison'].map(t => [t, b.sb?.imm?.includes(t) ? 0 : (rs.has(t) ? 1 : 2) * (b.sb?.vul?.includes(t) || (W && ['cold', 'lightning'].includes(t)) ? 2 : 1)]).sort((p, q) => q[1] - p[1])[0][0]; act = { ...act, dmg: [['3d8', k]], vfx: k }; } const lv = act.sp ? act.lv : 0; let slot = lv; if (lv && !scroll) { slot = Math.max(lv, +o.slot || lv); if (this.slotFor(a, slot) !== slot) slot = this.slotFor(a, lv); if (!slot) no('Büyü yuvası kalmadı.'); }
    // hedefler
    const tier = R.tier(ci.lv); let n = act.cnt || 1; if (act.nUp) n += (slot - lv) * act.nUp; if (act.beams) n = tier; const twin = act.sp && a.tg?.mm_twin && !act.a && n === 1 && act.tg !== 'self' && !scroll; const pts = R.resMax(a).sorc - (a.res?.sorc || 0); if (twin && pts >= Math.max(1, lv)) n = 2;
    let T = [], cells = null, tx = o.x, ty = o.y;
    if (act.a) {
      if (act.tg === 'self') { tx = a.x; ty = a.y; } if (!Number.isFinite(tx) || !R.inside(s, tx, ty)) no('Bir nokta seç.'); if (act.rng && R.distPt(a, tx, ty) > act.rng) no('Menzil dışı.'); if (act.rng && !R.cellsOf(a).some(([x, y]) => R.los(s, x, y, tx, ty))) no('O noktayı göremiyorsun.'); cells = R.areaCells(s, act, a, tx, ty);
      const set = new Set(cells.map(c => c.join())); T = this.here(a).filter(b => (b.hp > 0 || R.isPC(b)) && R.cellsOf(b).some(c => set.has(c.join()))); if (act.allies) T = T.filter(b => b.team === a.team); if (act.foes) T = T.filter(b => this.hostile(a, b)); if (act.a[0] === 'burst' && !act.allies) T = T.filter(b => b !== a);
      if (subIs(a, 'wizard', 0) && a.level >= 2 && act.dmg && act.sp && !act.z) T = T.filter(b => b.team !== a.team); T = T.filter(b => b.hp > 0);
    } else if (act.tg === 'self') T = [a]; else if (act.tg === 'point') { if (!Number.isFinite(tx) || !R.inside(s, tx, ty)) no('Bir nokta seç.'); }
    else {
      T = (o.targets || []).slice(0, n).map(i => this.S.actors[i]).filter(Boolean); if (!act.same && !act.beams) T = [...new Set(T)]; if (!T.length) no('Hedef seç.');
      for (const b of T) { if (b.scene !== a.scene || R.any(b, 'gone')) no('Geçersiz hedef.'); if (act.tg === 'dead' ? !b.dead : b.dead) no(act.tg === 'dead' ? 'Hedef ölü olmalı.' : 'Hedef ölü.'); if (act.rng && R.gap(a, b) > act.rng) no('Menzil dışı.'); if (b !== a && !R.canSeeCell(s, a, b)) no('Hedefi göremiyorsun.'); if (act.tg === 'foe' && b === a && !act.self) no('Kendini hedefleyemezsin.'); if (act.tg === 'ally' && b === a && !act.self) no('Bir dost seç.'); if (act.only && R.typeOf(b) !== act.only) no(act.only === 'humanoid' ? 'Yalnızca insansılara işler.' : 'Bu hedefe işlemez.'); }
      if ((act.same || act.beams) && T.length < n) while (T.length < n) T.push(T.at(-1));
    }
    if (act.wpnAtk || act.unarmed) { const at = act.unarmed ? R.unarmed(a) : R.attacks(a)[0]; if (R.gap(a, T[0]) > at.rng || !at.melee) no('Yakında olmalı.'); }
    // özel ön koşullar
    if (act.fn === 'teleport' || act.fn === 'jump') { if (act.rng && R.distPt(a, tx, ty) > act.rng) no('Menzil dışı.'); if (R.cellsOf(a, tx, ty).some(([x, y]) => R.blockMove(s, x, y, 0) || this.here(a).some(b => b !== a && R.cellsOf(b).some(([u, v]) => u === x && v === y)))) no('Oraya inemezsin.'); if (!act.nolos && !R.los(s, a.x, a.y, tx, ty)) no('O noktayı göremiyorsun.'); if (act.fn === 'jump') { if (R.immobile(a)) no('Hareket edemiyorsun.'); if (cb && a.turn.mv < 10) no('Zıplamak için 3 m hareket gerek.'); if (R.hAt(s, tx, ty) - R.hAt(s, a.x, a.y) > 2) no('Çok yüksek.'); } }
    if (act.fn === 'hide') { for (const f of this.here(a)) if (this.hostile(f, a) && f.hp > 0 && !R.incap(f) && R.canSeeCell(s, f, a) && R.coverOf(s, f, a) < 2) no(`${f.name} seni görüyor. Önce siperin arkasına geç.`); }
    const pl = act.wa || act.arrow ? this.wpre(a, act, T) : null; if (act.cs && (a.res?.sorc || 0) + act.cs > (R.resMax(a).sorc || 0)) no('Sihir puanı yetersiz.');
    // ödeme
    if (cb) { if (act.c === 'A') { if (act.sp && a.tg?.mm_quick && pts >= 2 && a.turn.B > 0) { a.turn.B--; this.spend(a, 'sorc', 2); a.tg.mm_quick = 0; } else a.turn.A--; } else if (act.c === 'B') a.turn.B--; if (act.fn === 'jump') a.turn.mv -= 10; }
    if (act.res && act.res !== 'lay') this.spend(a, act.res, act.cost || 1); if (id === 'mbreath') a.breathUsed = 1; if (lv && !scroll && !(R.cl(a, 'wizard') >= 18 && slot === 1 && id === 'magic_missile')) this.useSlot(a, slot); if (act.sp && a.turn) a.turn.cast = 1; if (item) { item.q--; if (item.q <= 0) a.inv = a.inv.filter(i => i !== item); } if (twin && n === 2) { this.spend(a, 'sorc', Math.max(1, lv)); a.tg.mm_twin = 0; }
    let heighten = false; if (act.sp && act.sv && a.tg?.mm_heighten && pts >= 3) { heighten = true; this.spend(a, 'sorc', 3); a.tg.mm_heighten = 0; } if (act.cs) this.spend(a, 'sorc', act.cs); if (act.sp && subIs(a, 'rogue', 2, 9) && (R.has(a, 'hidden') || R.has(a, 'invisible'))) heighten = true;
    const hostileAct = ['foe'].includes(act.tg) || (act.dmg && act.a) || act.foes; if (hostileAct || act.sp) this.reveal(a, hostileAct || act.sp);
    this.log(`${this.nm(a)} **${act.n}** ${act.sp ? 'büyüsünü yaptı' : 'kullandı'}${slot > lv ? ` (${slot}. seviye)` : ''}.`); this.fx({ f: 'cast', id: a.id, vfx: act.vfx || '', n: act.n, sp: act.sp, lv: act.sp ? slot || act.lv : 0, tg: act.tg, x: tx, y: ty, item: act.item });
    if (act.sp && cb) for (const c of this.here(a)) if (this.hostile(c, a) && hasFeat(c, 'mageslayer') && this.canReact(c) && R.gap(c, a) <= 5) { const q = R.attacks(c).find(t => t.melee && t.dmg.length); if (q && await this.askReact(c, 'mageslayer', 'Büyücü Avcısı', `${a.name} dibinde büyü yapıyor. ${q.n} ile vur?`, 'cancel')) { c.turn.R = 0; await this.attack(c, a, q, { oa: 1 }); if (a.hp <= 0) return; } }
    // karşı büyü
    if (act.sp && lv && cb) for (const c of this.here(a)) if (this.hostile(c, a) && this.canReact(c) && R.gap(c, a) <= 60 && R.actList(c).sp.includes('counterspell') && R.canSeeCell(s, c, a)) { const l = this.slotFor(c, 3); if (l && await this.askReact(c, 'counter', 'Karşı Büyü', `${a.name} **${act.n}** (${slot}. seviye) yapıyor. Bozulsun mu?`, 'cancel')) { c.turn.R = 0; this.useSlot(c, l); this.fx({ f: 'cast', id: c.id, vfx: 'force', n: 'Karşı Büyü' }); let ok = l >= slot; if (!ok) { const q = this.d20(c, { mod: R.castInfo(c).mod }); ok = q.total >= 10 + slot; } this.log(`${this.nm(c)} **Karşı Büyü** yaptı: ${ok ? 'büyü dağıldı!' : 'yetmedi.'}`); if (ok) { this.sync(); return; } } }
    if (act.sp && lv && !scroll && subIs(a, 'wizard', 1, 2)) { const v = slot * 2 + Math.max(0, R.mod(R.abil(a, 'int'))); const L = [a]; if (R.cl(a, 'wizard') >= 6) { const m = this.here(a).filter(b => b !== a && b.team === a.team && b.hp > 0 && R.gap(a, b) <= 30).sort((p, q) => p.hp / R.maxHp(p) - q.hp / R.maxHp(q))[0]; if (m) L.push(m); } for (const x of L) if ((x.thp || 0) < v) { x.thp = v; this.fx({ f: 'txt', id: x.id, s: `Siper ${v}`, c: 'good' }); } }
    if (act.sp && lv && !scroll && subIs(a, 'sorcerer', 1) && rnd(20) <= 3) await this.wildSurge(a);
    let cid = null; if (act.conc) { if (a.conc) this.breakConc(a, 'değiştirdi'); cid = uid(); a.conc = { id: cid, n: act.n, a: id }; }
    // zarlar
    const ups = slot - lv; const up = act.up && ups > 0 ? '+' + mulDice(act.up, Math.floor(ups / (act.upEvery || 1)) || 0) : ''; const smod = act.sm ? ci.mod : 0;
    let D = (act.dmg || []).map(([e, t], i) => [(act.sp && lv === 0 && !act.beams ? mulDice(e, tier) : e) + (i === 0 && up && !up.startsWith('+0d') ? up : ''), t]);
    if (act.breathUp) D = [[(a.level >= 11 ? 4 : a.level >= 6 ? 3 : 2) + 'd6', act.dmg[0][1]]]; const g = a.effects?.find(e => e.grant === id); if (g?.up && act.granted) D[0][0] = mulDice(D[0][0], 1) + `+${g.up}d${id === 'spirit_strike' ? 8 : 10}`;
    const maxd = a.tg?.wrathmax && act.sp && ['lightning', 'thunder'].includes(D[0]?.[1]) && subIs(a, 'cleric', 2, 2) && (a.res?.channel || 0) < R.resMax(a).channel; if (maxd) { this.spend(a, 'channel'); a.tg.wrathmax = 0; this.log(`${this.nm(a)} **Yok Edici Gazap** ile vuruyor!`); D = D.map(([e, t]) => [String(R.parseDice(e).reduce((v, x) => v + x.s * (x.k ?? x.n * x.f), 0)), t]); }
    let flat = smod; if (id === 'eldritch_blast' && a.level >= 2) flat += ci.mod; else if (act.sp && act.dmg && ((subIs(a, 'sorcerer', 0, 6) && D[0]?.[1] === 'fire') || subIs(a, 'wizard', 0, 10) || (subIs(a, 'cleric', 1, 6) && ['fire', 'radiant'].includes(D[0]?.[1])))) flat += ci.mod; if (act.lvDmg) flat += R.cl(a, 'cleric') || a.level;
    if (cells) this.fx({ f: 'area', id: a.id, cells, vfx: act.vfx || 'force', x: tx, y: ty, big: act.big, sh: act.a[0], drop: act.drop, soft: !act.dmg }); if (cells && act.dmg) this.io.scorch?.(s, cells, act.dmg[0]?.[1] || act.vfx);
    if (cells && (act.dmg || []).some(d => d[1] === 'fire')) for (const [x, y] of cells) { const k = R.ix(s, x, y); if (s.ob[k] && R.OBJ[s.ob[k].t]?.boom) await this.explode(s, k); }
    if (cells && act.wetT) { for (const b of T) this.addEffect(b, CD.wet, { src: a.id }); await this.elem(s, cells.map(([x, y]) => R.ix(s, x, y)), 'water', a); } if (cells && act.clearZ) s.zones = (s.zones || []).filter(z => !act.clearZ.includes(z.k)); if (cells && act.hole) for (const b of T) if (R.sizeOf(b) < 3) { const p = { x: b.x, y: b.y }; for (let i = 0; i < 2; i++) { const nx = b.x + Math.sign(tx - b.x), ny = b.y + Math.sign(ty - b.y); if ((nx === b.x && ny === b.y) || R.blockMove(s, nx, ny, 1) || this.here(b).some(q => q !== b && q.x === nx && q.y === ny)) break; b.x = nx; b.y = ny; } if (p.x !== b.x || p.y !== b.y) this.fx({ f: 'move', id: b.id, path: [[p.x, p.y], [b.x, b.y]], push: 1 }); }
    // bölge
    if (act.z && cells) { s.zones ??= []; s.zones.push({ id: uid(), k: act.z.k, cells: cells.map(([x, y]) => R.ix(s, x, y)), src: a.id, d: act.z.d, cid, dc: act.dc || ci.dc, sv: act.sv, dmg: act.z.dmg ? D : null, foes: act.z.foes }); this.sync(); if (['cloud', 'bugs', 'moon'].includes(act.z.k) || act.z.k === 'fire') for (const b of T) { b.turn ??= {}; b.turn['z' + s.zones.at(-1).id] = 1; } }
    const efOpt = { src: a.id, dc: ci.dc, grant: undefined, up: ups }; const give = (b, t = act.ef) => { const e = this.addEffect(b, t, efOpt); if (e) e.cid = cid; return e; };
    if (act.wa) await this.wact(a, id, act, T, pl); else if (act.arrow) await this.arrow(a, act, T, pl); else if (act.fn) await this.special(act.fn, a, T, { act, ci, slot, ups, tx, ty, cid, give, up, item: !!item });
    else if (act.wpnAtk) { const h = await this.attack(a, T[0], R.attacks(a)[0]); if (act.boom && h && T[0].hp > 0) this.addEffect(T[0], { n: 'Gürleyen Zincir', ic: 'sonic-boom', d: 1, m: { boomer: R.tier(a.level) + 'd8' }, end: 'src' }, { src: a.id }); }
    else if (act.unarmed) { for (let i = 0; i < act.unarmed; i++) if (T[0].hp > 0) await this.attack(a, T[0], { ...R.unarmed(a), flurry: act.unarmed > 1 }); }
    else if (act.heal) {
      const bonus = (act.hm ? ci.mod : 0) + (subIs(a, 'cleric', 0) && act.sp && lv ? 2 + slot : 0); let other = false;
      for (const b of T) { if (R.typeOf(b) === 'undead' && !R.isPC(b)) continue; this.fx({ f: 'cast', id: b.id, vfx: 'heal', on: 1 }); this.heal(b, this.dice(act.heal + up).total + bonus + (act.upN || 0) * ups + (act.sp && R.last(a, 'star') === 'cup' ? this.dice('1d8').total + ci.mod : 0) + (R.any(b, 'hope') ? 3 : 0), a); await this.fire(a, 'heal', { b }); if (b !== a) other = true; } if (other && subIs(a, 'cleric', 0, 6) && act.sp) this.heal(a, 2 + slot);
    } else if (act.atk) {
      for (const b of T) { if (b.hp <= 0 && !R.isPC(b)) continue; const at = { id, n: act.n, hit: ci.atk, dmg: D.map(x => [...x]), rng: act.rng, melee: !!act.melee, spell: 1, touch: act.melee, vfx: act.vfx, xmod: flat, leech: act.leech }; if (!act.melee) this.fx({ f: 'aim', id: a.id, to: b.id }); const hit = await this.attack(a, b, at); if (hit && act.ef && b.hp > 0) give(b); if (hit) await this.elem(s, R.cellsOf(b).map(([x, y]) => R.ix(s, x, y)), D[0]?.[1], a); if (hit && act.pull && b.hp > 0 && R.sizeOf(b) < 3) this.pull(b, a, act.pull); }
      if (act.grant) { const e = this.addEffect(a, { n: act.n, ic: act.ic, d: 10, m: {}, good: 1 }, { ...efOpt, grant: act.grant, up: Math.floor(ups / 2) }); if (e) e.cid = cid; } if (act.splash) { const q = this.here(a).find(q => q !== T[0] && this.hostile(a, q) && q.hp > 0 && R.gap(q, T[0]) <= 5); if (q) await this.damage(q, [[this.dice(D[0][0]).total, D[0][1]]], { src: a, spell: 1, noReact: 1 }); }
    } else if (act.sv || act.auto || act.a) {
      const base = act.a ? D.map(([e, t]) => [this.dice(e).total, t]) : null; let hd = heighten;
      for (const b of T) {
        if (act.only && !(R.typeOf(b) === act.only || (id === 'i_holy' && R.typeOf(b) === 'fiend'))) continue; const dm = (base || D.map(([e, t]) => [this.dice(e).total, t])).map(x => [...x]); if (dm.length) dm[0][0] += flat; if (!act.a && act.vfx) this.fx({ f: 'proj', id: a.id, to: b.id, vfx: act.vfx, hit: 1, drop: act.drop });
        let ok = false; if (act.sv) { ok = this.save(b, act.sv, act.dc || ci.dc, { spell: act.sp, type: D[0]?.[1], conds: act.ef?.c, dis: hd, src: a, cover: act.a && act.a[0] === 'sphere' ? 0 : act.drop ? 0 : 0 }).ok; hd = false; }
        if (dm.length) { const ev = act.sv === 'dex' && (R.cl(b, 'rogue') >= 7 || R.cl(b, 'monk') >= 7 || R.passive(b, 'evade')); const pot = !act.half && subIs(a, 'wizard', 0, 6) && lv === 0; let f = ok ? (act.half ? (ev ? 0 : .5) : pot ? .5 : 0) : ev ? .5 : 1; if (f) { const dn = await this.damage(b, dm.map(([v, t]) => [v * f, t]), { src: a, magic: 1, spell: act.sp }); if (act.leechC && a.conc) this.heal(a, dn / 2); if (dn && b.hp > 0 && (act.sp || act.item || act.res)) await this.fire(a, 'spelldmg', { b, type: dm[0][1] }); } else this.fx({ f: 'txt', id: b.id, s: 'Kurtuldu', c: 'mute' }); }
        if (!ok && act.push && b.hp > 0) this.push(b, a, act.push); if (!ok && act.pullT && b.hp > 0) this.pull(b, a, act.pullT); if (act.wetT && !cells && b.hp > 0) this.addEffect(b, CD.wet, { src: a.id }); if (!ok && act.ef && b.hp > 0) { if (id === 'turn_undead' && R.cl(a, 'cleric') >= 5 && b.sb?.cr <= (R.cl(a, 'cleric') >= 8 ? 1 : .5)) { this.log(`${this.nm(b)} ışıkta küle döndü!`); this.die(b); } else give(b); }
      }
      if (act.grant) { const e = this.addEffect(a, { n: act.n, ic: act.ic, d: 100, m: {}, good: 1 }, { ...efOpt, grant: act.grant }); if (e) e.cid = cid; }
    } else if (act.ef) { for (const b of T) { this.fx({ f: 'cast', id: b.id, vfx: act.vfx || 'holy', on: 1 }); const e = give(b); if (e && act.fn2 === 'aid') { const v = 5 * (1 + ups); e.m = { mhp: v }; b.hp += v; } if (id === 'heroism' && e) { e.m = { thpTick: ci.mod, imm: ['frightened'] }; b.thp = Math.max(b.thp || 0, ci.mod); } if (e?.m?.xAct && b.turn && this.S.combat?.order[this.S.combat.i] === b.id) b.turn.A++; if (id === 'rage' && e && subIs(b, 'barbarian', 3, 3)) e.m = { ...e.m, reach: 5 }; if (id === 'rage' && e && subIs(b, 'barbarian', 1, 3)) e.m = { ...e.m, res: Object.keys(DMG).filter(t => t !== 'psychic') }; if (id === 'rage' || e?.m?.spdMul || e?.m?.spd) this.remv(b); } }
    if (cells && act.dmg && D[0]) await this.elem(s, cells.map(([x, y]) => R.ix(s, x, y)), D.map(d => d[1]).find(t => ['fire', 'cold', 'lightning'].includes(t)), a); else if (!cells && act.sv && T[0] && D[0]) await this.elem(s, R.cellsOf(T[0]).map(([x, y]) => R.ix(s, x, y)), D[0][1], a);
    if (act.grantS) { const e = a.effects?.find(e => e.cid === cid); if (e) e.grant = act.grantS; } if (act.splash && T[0] && !act.atk) { const q = this.here(a).find(q => q !== T[0] && this.hostile(a, q) && q.hp > 0 && R.gap(q, T[0]) <= 5); if (q && !this.save(q, act.sv, ci.dc, { spell: 1 }).ok) await this.damage(q, [[this.dice(D[0][0]).total, D[0][1]]], { src: a, spell: 1, noReact: 1 }); }
    if (act.fn3 === 'antidote' || act.fn3 === 'calm') for (const b of T) for (const e of [...(b.effects || [])]) if (e.c?.some(c => (act.fn3 === 'calm' ? ['frightened', 'charmed'] : ['poisoned']).includes(c))) this.dropEffect(b, e); if (act.fn3 === 'feast') for (const b of T) b.hp += 12;
    if (act.sp && lv && !scroll) await this.fire(a, 'cast', {}); if (act.sp && lv && subIs(a, 'sorcerer', 2, 6) && ['lightning', 'thunder'].includes(D[0]?.[1])) for (const b of this.here(a)) if (this.hostile(a, b) && b.hp > 0 && R.gap(a, b) <= 10) await this.damage(b, [[Math.ceil(R.cl(a, 'sorcerer') / 2), 'lightning']], { src: a, noReact: 1 }); if (id === 'rage' && subIs(a, 'barbarian', 2, 3)) await this.wildSurge(a); await this.settle();
    if (cid && !this.actors.some(b => b.effects?.some(e => e.cid === cid)) && !(s.zones || []).some(z => z.cid === cid)) a.conc = null; this.sync(); await this.checkEnd();
  }
  remv(b) { if (b.turn && this.S.combat?.order[this.S.combat.i] === b.id) { const sp = R.speedOf(b); b.turn.mv += Math.max(0, sp - (b.turn.sp || sp)); b.turn.sp = sp; } }
  async special(fn, a, T, o) {
    const b = T[0], s = this.scOf(a), cb = this.inCombat(a); if (await this.special2(fn, a, T, o)) return;
    switch (fn) {
      case 'summon': await this.summon(a, o.act, o); break;
      case 'lead': for (const x of T) { const v = a.level + Math.max(1, R.mod(R.abil(a, 'cha'))); x.thp = Math.max(x.thp || 0, v); this.fx({ f: 'txt', id: x.id, s: `+${v} geçici can`, c: 'good' }); } break;
      case 'massheal': for (const x of this.here(a)) if (x.team === a.team && !x.dead && R.gap(a, x) <= 60) this.heal(x, 120); break;
      case 'polym': { const f = MONSTERS.cavebear; b.form = { mon: 'cavebear', hp: f.hp, mhp: f.hp }; this.addEffect(b, { n: 'Biçim Değiştirdi', ic: 'bear-head', d: 100, m: { poly: 1 }, good: 1 }, { src: a.id }).cid = o.cid; this.fx({ f: 'form', id: b.id }); break; }
      case 'pwstun': if (b.hp <= 150) this.addEffect(b, { n: 'Sersem', ic: 'stoned-skull', d: 10, m: {}, c: ['stunned'], rs: 'con' }, { src: a.id, dc: o.ci.dc }); else this.fx({ f: 'txt', id: b.id, s: 'Çok güçlü', c: 'mute' }); break;
      case 'pwkill': if (b.hp <= 100) { b.sb && (b.hp = 0); if (R.isPC(b)) { b.hp = 0; } this.die(b, a); } else this.fx({ f: 'txt', id: b.id, s: 'Çok güçlü', c: 'mute' }); break;
      case 'grapple': { if (R.sizeOf(b) > R.sizeOf(a) + 1) { this.log('Hedef tutulamayacak kadar büyük.'); break; } const r = this.d20(a, { mod: R.skillMod(a, 'athletics'), adv: R.any(a, 'rage') ? 1 : 0 }), q = this.d20(b, { mod: Math.max(R.skillMod(b, 'athletics'), R.skillMod(b, 'acrobatics')) }), ok = r.total >= q.total || R.incap(b); this.showRoll(a, 'Tutma', r, { ac: q.total, ok }); this.fx({ f: 'atk', id: a.id, to: b.id, kind: 'melee', w: 'fist', hit: ok }); this.log(`${this.nm(a)} → ${this.nm(b)} tutma: ${this.rtxt(r)} / **${q.total}**: ${ok ? '**tuttu**' : 'kaçtı'}`); if (ok) { const e = this.addEffect(b, { n: 'Tutulmuş', ic: 'grab', d: 100, m: {}, c: ['grappled'] }, { src: a.id, dc: 10 + R.skillMod(a, 'athletics') }); if (e) e.hold = a.id; } break; }
      case 'escape': { const L = (a.effects || []).filter(e => e.c?.some(c => ['grappled', 'restrained'].includes(c))), dc = Math.max(8, ...L.map(e => e.dc || 12)), r = this.d20(a, { mod: Math.max(R.skillMod(a, 'athletics'), R.skillMod(a, 'acrobatics')) }), ok = r.total >= dc; this.showRoll(a, 'Kurtulma', r, { ac: dc, ok }); this.log(`${this.nm(a)} kurtulmayı denedi: ${this.rtxt(r)} / ${dc}: ${ok ? '**kurtuldu**' : 'başaramadı'}`); if (ok) for (const e of L) this.dropEffect(a, e); this.remv(a); break; }
      case 'search': { const r = this.d20(a, { mod: R.skillMod(a, 'perception') }); this.showRoll(a, 'Araştırma', r); let n = 0; for (const k in s.ob) { const ob = s.ob[k], x = k % s.w, y = Math.floor(k / s.w); if (R.distPt(a, x, y) > 30) continue; if ((ob.t === 'trap' && !ob.found) || (ob.sec && !ob.found)) if (r.total >= (ob.dc || 13)) { ob.found = 1; n++; if (ob.sec) { ob.t = 'door'; ob.sec = 0; } } } for (const f of this.here(a)) if (this.hostile(f, a) && R.has(f, 'hidden') && R.gap(a, f) <= 60 && r.total >= 10 + R.skillMod(f, 'stealth')) { this.reveal(f); n++; } this.log(`${this.nm(a)} çevreyi araştırdı: ${this.rtxt(r)}. ${n ? `**${n} şey buldu!**` : 'Dikkat çeken bir şey yok.'}`); break; }
      case 'parley': { b.parl = (b.parl || 0) + 1; if (!R.isPC(b) && !['humanoid', 'giant', 'fey', 'fiend', 'dragon'].includes(R.typeOf(b))) { this.fx({ f: 'txt', id: b.id, s: 'Anlamıyor', c: 'mute' }); this.log(`${this.nm(b)} sözden anlamıyor.`); break; } const sk = R.skillMod(a, 'intimidation') > R.skillMod(a, 'persuasion') ? 'intimidation' : 'persuasion', L = this.here(a), up = n => L.filter(x => x.team === n && x.hp > 0 && !x.dead).length, dc = Math.round(9 + R.mod(R.abil(b, 'wis')) + 12 * b.hp / R.maxHp(b) + Math.max(-4, Math.min(5, (up(b.team) - up(a.team)) * 2)) + (b.boss ? 8 : 0) + (b.parl - 1) * 4), r = this.d20(a, { mod: R.skillMod(a, sk) }), ok = r.k === 20 || (r.k > 1 && r.total >= dc); this.showRoll(a, 'Teslim ol!', r, { ac: dc, ok }); this.log(`${this.nm(a)} → ${this.nm(b)} **teslim ol** çağrısı: ${this.rtxt(r)} / ${dc}: ${ok ? '**kabul etti**' : 'güldü geçti'}`); if (ok) await this.io.surrender?.(b, a); else this.fx({ f: 'say', id: b.id, s: ['Asla!', 'Önce sen!', 'Bizi yenemezsiniz!'][rnd(3) - 1] }); break; }
      case 'dash': if (a.turn) a.turn.mv += R.speedOf(a); await this.fire(a, 'dash'); if (o.act.ef) o.give(a); break;
      case 'help': this.fx({ f: 'act', id: a.id, k: b.hp <= 0 ? 'yardim' : 'yardim2', x: b.x, y: b.y, s: 1.5 }); if (b.hp <= 0 && hasFeat(a, 'healer')) { this.heal(b, rnd(6) + 4 + a.level); break; } if (b.hp <= 0) { if (this.S.set.help !== false) this.heal(b, 1); else if (R.isPC(b)) b.ds = { s: 0, f: 0, stable: 1 }; } else { const e = b.effects?.find(e => ['Uyuyor', 'Ağa Takılmış', 'Sarmaşık', 'Hipnotize'].includes(e.n)); if (e) this.dropEffect(b, e); else this.addEffect(b, { n: 'Yardım Aldı', ic: 'open-palm', d: 1, m: { atkAdv: 1 }, good: 1, end: 'turn' }, { src: a.id }); } break;
      case 'hide': { const r = this.d20(a, { mod: R.skillMod(a, 'stealth'), adv: R.has(a, 'invisible') ? 1 : 0 }); const pp = Math.max(0, ...this.here(a).filter(f => this.hostile(f, a) && f.hp > 0).map(f => 10 + R.skillMod(f, 'perception'))); this.showRoll(a, 'Gizlilik', r, { ac: pp, ok: r.total >= pp }); if (r.total >= pp) this.addEffect(a, { n: 'Gizlenmiş', ic: 'hood', d: 100, m: {}, c: ['hidden'], good: 1 }); this.log(`${this.nm(a)} gizlenmeyi denedi: ${this.rtxt(r)} / ${pp}: ${r.total >= pp ? '**gölgeye karıştı**' : 'fark edildi'}`); break; }
      case 'shove': case 'trip': { if (R.sizeOf(b) > R.sizeOf(a) + 1) { this.log('Hedef çok büyük.'); break; } const r = this.d20(a, { mod: R.skillMod(a, 'athletics'), adv: R.any(a, 'rage') ? 1 : 0 }), q = this.d20(b, { mod: Math.max(R.skillMod(b, 'athletics'), R.skillMod(b, 'acrobatics')) }); const ok = r.total >= q.total || R.incap(b); this.showRoll(a, fn === 'trip' ? 'Devirme' : 'İtme', r, { ac: q.total, ok }); this.fx({ f: 'atk', id: a.id, to: b.id, kind: 'melee', w: 'fist', hit: ok }); this.log(`${this.nm(a)} → ${this.nm(b)} ${fn === 'trip' ? 'devirme' : 'itme'}: ${this.rtxt(r)} / **${q.total}**: ${ok ? '**başarılı**' : 'direndi'}`);
        if (ok && fn === 'trip') this.addEffect(b, { n: 'Yere Düşmüş', ic: 'falling', d: 100, m: {}, c: ['prone'] }); if (ok && fn === 'shove') { const p = this.push(b, a, 10); if (p.drop >= 2) { this.log(`${this.nm(b)} yüksekten düştü!`); await this.damage(b, [[this.dice(p.drop + 'd6').total, 'bludgeoning']], { src: a }); if (b.hp > 0) this.addEffect(b, { n: 'Yere Düşmüş', ic: 'falling', d: 100, m: {}, c: ['prone'] }); } if (p.moved && b.hp > 0) await this.stepOn(b, s, () => {}); } if (!ok) this.fx({ f: 'txt', id: b.id, s: 'Direndi', c: 'mute' }); break; }
      case 'jump': this.fx({ f: 'jump', id: a.id, x: o.tx, y: o.ty }); a.x = o.tx; a.y = o.ty; this.sync(); await this.stepOn(a, s, () => {}); break;
      case 'teleport': this.fx({ f: 'tele', id: a.id, x: o.tx, y: o.ty }); a.x = o.tx; a.y = o.ty; if (o.act.self2 === 'adv') this.addEffect(a, { n: 'Gölgeden', ic: 'hood', d: 1, m: { atkAdv: 1 }, good: 1, end: 'turn' }); this.sync(); await this.stepOn(a, s, () => {}); break;
      case 'inspire': if (b === a) { this.spend(a, 'inspire', -1); if (cb) a.turn.B++; no('Kendine ilham veremezsin.'); } this.addEffect(b, { n: 'Ozan İlhamı', ic: 'musical-notes', d: 100, m: { insp: R.cl(a, 'bard') >= 15 ? '1d12' : R.cl(a, 'bard') >= 10 ? '1d10' : R.cl(a, 'bard') >= 5 ? '1d8' : '1d6' }, good: 1 }, { src: a.id }); break;
      case 'preserve': { let p = R.cl(a, 'cleric') * 5; for (const x of T.filter(x => !x.dead).sort((q, w) => q.hp / R.maxHp(q) - w.hp / R.maxHp(w))) { const v = Math.min(p, Math.max(0, Math.floor(R.maxHp(x) / 2) - x.hp)); if (v > 0) { this.heal(x, v); p -= v; } } for (const x of this.here(a)) if (x.team === a.team && x.hp <= 0 && !x.dead && p > 0 && R.gap(a, x) <= 30) { const v = Math.min(p, Math.floor(R.maxHp(x) / 2)); this.heal(x, v); p -= v; } break; }
      case 'form': { const f = MONSTERS[o.act.form]; a.form = { mon: o.act.form, hp: f.hp, mhp: f.hp }; this.fx({ f: 'form', id: a.id }); this.log(`${this.nm(a)} **${f.n}** biçimine büründü!`); this.remv(a); break; }
      case 'revert': this.endForm(a); break;
      case 'second_wind': this.heal(a, rnd(10) + R.cl(a, 'fighter')); break;
      case 'surge': if (a.turn) a.turn.A++; break;
      case 'whole': this.heal(a, R.cl(a, 'monk') * 3); break;
      case 'lay': { const mx = R.resMax(a).lay, left = mx - (a.res?.lay || 0), v = Math.min(R.maxHp(b) - b.hp, Math.max(1, Math.min(left, Math.max(5, Math.ceil(mx / 2))))); if (v <= 0) { if (cb) a.turn.A++; no('Hedef zaten tam canlı.'); } this.spend(a, 'lay', v); this.heal(b, v, a); const p = b.effects?.find(e => e.c?.includes('poisoned')); if (p) this.dropEffect(b, p); break; }
      case 'sacred': this.addEffect(a, { n: 'Kutsal Silah', ic: 'shining-sword', d: 10, m: { atk: Math.max(1, R.mod(R.abil(a, 'cha'))), light: 20 }, good: 1 }); break;
      case 'font': this.spend(a, 'sorc', 2); if (a.slots?.[0] > 0) a.slots[0]--; else { this.spend(a, 'sorc', -2); if (cb) a.turn.B++; no('1. seviye yuvaların dolu.'); } break;
      case 'stabilize': if (b.hp <= 0 && R.isPC(b)) b.ds = { s: 0, f: 0, stable: 1 }; break;
      case 'cure': for (const e of [...(b.effects || [])]) if (e.c?.some(c => o.act.cure.includes(c))) this.dropEffect(b, e); break;
      case 'thp': { const v = this.dice(o.act.thp).total + o.ups * 5; a.thp = Math.max(a.thp || 0, v); this.fx({ f: 'txt', id: a.id, s: `+${v} geçici can`, c: 'good' }); if (o.act.ef2) this.addEffect(a, { n: 'Kahraman', ic: 'potion-of-madness', d: 10, m: { atkDie: '1d4', imm: ['frightened'] }, good: 1 }); break; }
      case 'sleep': { let p = this.dice('5d8' + o.up).total; this.log(`Uyku havuzu: **${p}** can`); for (const x of T.filter(x => x.hp > 0 && R.typeOf(x) !== 'undead' && !R.incap(x)).sort((q, w) => q.hp - w.hp)) { if (x.hp > p) break; p -= x.hp; this.addEffect(x, { n: 'Uyuyor', ic: 'night-sleep', d: 10, m: {}, c: ['unconscious', 'prone'], brk: 1 }, { src: a.id }); } break; }
      case 'dispel': { const L = (b.effects || []).filter(e => e.cid || e.n === 'Büyücü Zırhı' || e.n === 'Yansımalar'); if (!L.length) this.fx({ f: 'txt', id: b.id, s: 'Etki yok', c: 'mute' }); for (const e of L) { const c = this.actors.find(x => x.conc?.id === e.cid); if (c) this.breakConc(c, 'yitirdi'); else this.dropEffect(b, e); } break; }
      case 'revive': b.dead = false; b.hp = o.act.full ? R.maxHp(b) : 1; b.ds = null; b.effects = []; this.fx({ f: 'up', id: b.id }); this.log(`${this.nm(b)} hayata döndü!`, 'big'); break;
    }
  }
  // ---- genişletme yetenekleri ----
  pull(b, a, ft) { const s = this.scOf(b), path = [[b.x, b.y]]; for (let i = 0; i < ft / 5 && R.gap(a, b) > 5; i++) { const nx = b.x + Math.sign(a.x - b.x), ny = b.y + Math.sign(a.y - b.y); if (R.cellsOf(b, nx, ny).some(([u, v]) => R.blockMove(s, u, v, 1) || this.here(b).some(o => o !== b && R.cellsOf(o).some(([p, q]) => p === u && q === v)))) break; b.x = nx; b.y = ny; path.push([nx, ny]); } if (path.length > 1) this.fx({ f: 'move', id: b.id, path, push: 1 }); }
  async wildSurge(a) {
    const k = rnd(8), L = this.here(a), foes = L.filter(b => this.hostile(a, b) && b.hp > 0); this.log(`${this.nm(a)}: **Yaban Dalgası!**`, 'big'); this.fx({ f: 'txt', id: a.id, s: 'Yaban Dalgası!', c: 'good' });
    if (k === 1) { this.heal(a, this.dice('2d10').total); this.log('Yaşam enerjisi geri akıyor.'); } else if (k === 2) { this.addEffect(a, { n: 'Yaban Zırhı', ic: 'magic-shield', d: 10, m: { ac: 2 }, good: 1 }); } else if (k === 3) { for (const b of L.filter(b => b !== a && R.gap(a, b) <= 10 && b.hp > 0)) { const s = this.save(b, 'dex', R.castInfo(a).dc, { spell: 1 }); await this.damage(b, [[this.dice('3d8').total / (s.ok ? 2 : 1), 'fire']], { src: a, noReact: 1 }); } } else if (k === 4) { this.addEffect(a, { n: 'Hızlanmış', ic: 'sprint', d: 2, m: { ac: 2, spdMul: 2, svAdv: ['dex'] }, good: 1 }); this.remv(a); } else if (k === 5) { a.thp = Math.max(a.thp || 0, a.level + 5); this.log('Işıktan bir kabuk oluştu.'); } else if (k === 6 && foes.length) { const b = foes[rnd(foes.length) - 1]; this.fx({ f: 'proj', id: a.id, to: b.id, vfx: 'lightning', hit: 1 }); await this.damage(b, [[this.dice('4d10').total, 'lightning']], { src: a, noReact: 1 }); } else if (k === 7) { this.addEffect(a, { n: 'Uçuyor', ic: 'feathered-wing', d: 10, m: { fly: 1 }, good: 1 }); } else { for (const b of L.filter(b => R.gap(a, b) <= 30 && b.hp > 0)) this.fx({ f: 'cast', id: b.id, vfx: 'psychic', on: 1 }); this.log('Herkesin saçı bir anlığına mavi oldu. Başka bir şey olmadı.'); }
  }
  async summon(a, act, o) {
    const s = this.scOf(a), n = (act.nsum || 1) + (o.ups || 0) * (act.nUpS || 0); for (const x of [...this.actors]) if (x.sum && x.sum.by === a.id && x.sum.act === act.n) this.unsummon(x);
    for (let i = 0; i < n; i++) { const sb = JSON.parse(JSON.stringify(MONSTERS[act.sum[0]])); if (act.comp) { sb.hp = 11 + a.level * 6; sb.ac = 13 + Math.floor(a.level / 4); const pl = R.profOf(a.level) + Math.max(0, R.mod(R.abil(a, 'wis'))); sb.a = sb.a.map(x => [x[0], pl + 1, [[(a.level >= 11 ? '2d6' : '2d4') + '+' + (a.level >= 7 ? pl : 2), x[2][0]?.[1] || 'piercing']], x[3], x[4]]); sb.multi = a.level >= 11 ? 2 : 1; }
      const b = { id: uid(), kind: 'mon', base: act.sum[0], name: act.comp ? 'Yoldaş' : sb.n + (n > 1 ? ' ' + (i + 1) : ''), sb, hp: sb.hp, maxhp: sb.hp, thp: 0, team: a.team, owner: a.owner, manual: R.isPC(a) ? 1 : 0, follow: 1, effects: [], slots: [], res: {}, scene: a.scene, x: a.x, y: a.y, face: 0, sum: { by: a.id, cid: o.cid, act: act.n } }; const [x, y] = this.io.free(s, a.x, a.y, b); b.x = x; b.y = y; this.S.actors[b.id] = b; this.fx({ f: 'cast', id: b.id, vfx: act.vfx, on: 1 }); this.log(`${this.nm(b)} çağrıya geldi.`);
      const c = this.S.combat; if (c && this.inCombat(a)) { c.ini[b.id] = c.ini[a.id] - .001 * (i + 1); c.order.splice(c.order.indexOf(a.id) + 1 + i, 0, b.id); b.turn = { A: 0, B: 0, R: 1, mv: 0, atk: 0 }; } }
  }
  // ---- savaş akışı ----
  async startCombat(ids, surprised = []) {
    if (this.S.combat) no('Savaş zaten sürüyor.'); const L = ids.map(i => this.S.actors[i]).filter(a => a && !a.dead); if (L.length < 2) no('En az iki savaşçı gerekli.'); this.S.dialog = null; if (this.S.check?.tree) this.S.check = null; this.io.fight?.(); this.fx({ f: 'fight' }); this.log('**Savaş başladı!** İnisiyatif zarları atılıyor.', 'big');
    for (const a of L) this.tune(a); const ini = {}; for (const a of L) { a.hidden = false; a.legR = 0; if (a.marks?.includes('mk_ward')) this.addEffect(a, { n: 'Kuvvet Zarı', ic: 'shield-reflect', d: 3, m: {}, ms: { ward: 1 }, cap: 7, stk: 1, good: 1 }); const r = this.d20(a, { mod: R.mod(R.abil(a, 'dex')) + R.passive(a, 'ini') + R.sum(a, 'ini') + (R.passive(a, 'inicha') ? Math.max(0, R.mod(R.abil(a, 'cha'))) : 0), adv: R.cl(a, 'barbarian') >= 7 ? 1 : 0 }); ini[a.id] = r.total + R.abil(a, 'dex') / 100; a.turn = { A: 0, B: 0, R: 1, mv: 0, atk: 0, fresh: 1 }; if (R.cl(a, 'bard') >= 20 && a.res?.inspire >= R.resMax(a).inspire) a.res.inspire--; if (R.cl(a, 'warlock') >= 20 && !a.res?.master && a.slots?.some(Boolean)) { { const P = slotsFor('pact', 20); a.slots = a.slots.map((v, i) => Math.max(0, v - (P[i] || 0))); } this.spend(a, 'master'); } a.breathUsed = 0; a.noRegen = 0; a.recklessOn = false; this.log(`${this.nm(a)} inisiyatif: ${this.rtxt(r)}`); if (R.isPC(a)) this.showRoll(a, 'İnisiyatif', r); }
    this.S.combat = { scene: L[0].scene, round: 1, i: -1, order: L.map(a => a.id).sort((p, q) => ini[q] - ini[p]), ini, xp: 0 }; for (const i of surprised) { const a = this.S.actors[i]; if (a && !hasFeat(a, 'alert') && !R.any(a, 'vigil')) this.addEffect(a, { n: 'Şaşırmış', ic: 'surprised-skull', d: 1, m: { noR: 1 }, c: ['incapacitated'] }); }
    this.sync(); await this.pause(1500); await this.next();
  }
  joinCombat(a) { const c = this.S.combat; if (!c || c.order.includes(a.id)) return; const r = this.d20(a, { mod: R.mod(R.abil(a, 'dex')) }); c.ini[a.id] = r.total + R.abil(a, 'dex') / 100; const cur = c.order[c.i]; c.order.push(a.id); c.order.sort((p, q) => c.ini[q] - c.ini[p]); c.i = c.order.indexOf(cur); a.turn = { A: 0, B: 0, R: 1, mv: 0, atk: 0 }; a.hidden = false; this.log(`${this.nm(a)} savaşa katıldı (inisiyatif ${r.total}).`); }
  leaveCombat(id) { const c = this.S.combat; if (!c) return false; const k = c.order.indexOf(id); if (k < 0) return false; const was = k === c.i; c.order.splice(k, 1); if (k <= c.i) c.i--; return was; }
  async endTurn() {
    const c = this.S.combat; if (!c) return; const a = this.S.actors[c.order[c.i]]; if (a) {
      if (a.hp > 0) for (const e of [...(a.effects || [])]) if (e.rs && a.effects.includes(e)) { if (this.save(a, e.rs, e.dc || 12, { conds: e.c }).ok) this.dropEffect(a, e); }
      for (const e of [...(a.effects || [])]) { if (e.end === 'turn') { if (!e.fresh) this.dropEffect(a, e, true); } else if (!e.end && e.d < 600) { if (--e.d <= 0) this.dropEffect(a, e); } }
      for (const b of this.actors) for (const e of [...(b.effects || [])]) if (e.end === 'src' && e.src === a.id && --e.d <= 0) this.dropEffect(b, e, true);
      const s = this.scOf(a); if (s?.zones) s.zones = s.zones.filter(z => { if (z.src !== a.id) return true; return --z.d > 0; }); if (a.turn) { a.turn.A = 0; a.turn.B = 0; a.turn.mv = 0; a.turn.atk = 0; } a.recklessOn = !!a.recklessOn; this.blinkOut(a);
    } this.sync(); if (a) await this.legend(a); if (this.S.combat !== c) return; await this.next();
  }
  async next() {
    for (let guard = 0; guard < 200; guard++) {
      const c = this.S.combat; if (!c) return; if (await this.checkEnd()) return; c.i++; if (c.i >= c.order.length) { c.i = 0; c.round++; this.log(`— **${c.round}. tur** —`, 'round'); if (c.round - (c.hit || 0) > 7 && await this.io.stale?.(c)) return; } const a = this.S.actors[c.order[c.i]]; if (!a || a.dead || !c.order.length) { if (!a) { c.order.splice(c.i, 1); c.i--; } if (!c.order.length) return; continue; }
      const go = await this.startTurn(a); if (this.S.combat !== c) return; if (!go) { await this.pause(500); await this.finish(a); continue; } return;
    }
  }
  blinkOut(a) { const e = a.effects?.find(e => e.m?.blink); if (e && a.hp > 0 && rnd(20) >= 11) { this.addEffect(a, { n: 'Başka Âlemde', ic: 'teleport', d: 1, m: { gone: 1 }, good: 1, end: 'start' }); this.log(`${this.nm(a)} göz kırpıp kayboldu.`); } }
  async finish(a) { // sırası pas geçen aktörün tur sonu işlemleri
    if (a.hp > 0 && !a.dead) for (const e of [...(a.effects || [])]) if (e.rs) { if (this.save(a, e.rs, e.dc || 12, { conds: e.c }).ok) this.dropEffect(a, e); }
    for (const e of [...(a.effects || [])]) if (e.end === 'turn') this.dropEffect(a, e, true); else if (!e.end && e.d < 600 && --e.d <= 0) this.dropEffect(a, e);
    for (const b of this.actors) for (const e of [...(b.effects || [])]) if (e.end === 'src' && e.src === a.id && --e.d <= 0) this.dropEffect(b, e, true); const s = this.scOf(a); if (s?.zones) s.zones = s.zones.filter(z => z.src !== a.id || --z.d > 0); this.sync();
  }
  /** Patlayıcı fıçı ve benzeri nesneler */
  async explode(s, i) { const o = s.ob[i], d = o && R.OBJ[o.t]; if (!d?.boom) return; delete s.ob[i]; const x = i % s.w, y = Math.floor(i / s.w), cells = []; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) if (R.inside(s, x + a, y + b) && Math.hypot(a, b) < 2.7) cells.push([x + a, y + b]); this.log('**Fıçı patladı!**', 'big'); this.fx({ f: 'area', cells, vfx: 'fire', x, y, big: 1, sh: 'sphere' }); this.io.scorch?.(s, cells, 'fire'); for (const b of this.actors.filter(b => b.scene === s.id && !b.dead && R.cellsOf(b).some(c => cells.some(q => q[0] === c[0] && q[1] === c[1])))) { const sv = this.save(b, 'dex', 12), v = this.dice(d.boom).total; await this.damage(b, [[sv.ok ? Math.floor(v / 2) : v, 'fire']], { noReact: 1 }); } for (const c of cells) { const k = R.ix(s, ...c); if (s.ob[k] && R.OBJ[s.ob[k].t]?.boom) await this.explode(s, k); } this.sync(); }
  async fuses(s) { for (const i of Object.keys(s.ob)) if (s.ob[i]?.fuse && --s.ob[i].fuse <= 0) await this.explode(s, i); for (const x of this.actors) for (const e of [...(x.effects || [])]) if (e.hold) { const h = this.S.actors[e.hold]; if (!h || h.dead || R.incap(h) || R.gap(h, x) > 5) this.dropEffect(x, e); } }
  async startTurn(a) {
    await this.fuses(this.scOf(a)); if (a.dead) return false;
    for (const e of [...(a.effects || [])]) if (e.end === 'start') this.dropEffect(a, e, true); a.recklessOn = false; const sp = R.speedOf(a); a.turn = { A: R.any(a, 'xAct') ? 2 : 1, B: 1, R: 1, mv: sp, sp, atk: 0, did: 0 }; a.redir = 0; if (subIs(a, 'ranger', 2, 3) && this.S.combat?.round === 1) a.turn.mv += 10; this.fx({ f: 'turn', id: a.id }); await this.fire(a, 'turn'); this.sync();
    if (a.breathUsed && rnd(6) >= 5) { a.breathUsed = 0; this.log(`${this.nm(a)} nefesini topladı!`); }
    if (a.hp <= 0 && R.isPC(a)) { await this.deathSave(a); if (a.hp <= 0) return false; a.turn.mv = a.turn.sp = R.speedOf(a); }
    const rg = a.sb?.regen || R.passive(a, 'regen'); if (rg && !a.noRegen && a.hp < R.maxHp(a)) this.heal(a, rg); a.noRegen = 0;
    for (const e of [...(a.effects || [])]) { if (e.m?.mend) this.heal(a, e.m.mend); if (e.m?.thpTick) a.thp = Math.max(a.thp || 0, e.m.thpTick); if (e.m?.tick) { await this.damage(a, [[this.dice(e.m.tick[0]).total, e.m.tick[1]]], { src: this.S.actors[e.src], noReact: 1 }); if (a.hp <= 0) return R.isPC(a) ? false : false; } }
    const s = this.scOf(a); for (const g of this.here(a)) { const au = R.last(g, 'aura'); if (au && this.hostile(g, a) && R.gap(g, a) <= au.r) { a.turn.mv = Math.floor(a.turn.mv / 10) * 5; if (await this.auraHit(g, a, au)) return false; } }
    for (const [x, y] of R.cellsOf(a)) if (R.inside(s, x, y)) { if (s.fl[R.ix(s, x, y)] === 'l' && !R.canFly(a) && !a.turn.lava) { a.turn.lava = 1; await this.damage(a, [[this.dice('4d10').total, 'fire']]); } for (const z of R.zonesAt(s, R.ix(s, x, y))) if (await this.zoneHit(a, z, true)) return false; } if (a.hp <= 0) return false;
    if (R.has(a, 'confused')) { const r = rnd(10); if (r <= 6) { this.log(`${this.nm(a)} şaşkın: turunu boşa harcıyor.`); this.fx({ f: 'txt', id: a.id, s: '???', c: 'bad' }); return false; } }
    if (R.incap(a) || R.any(a, 'gone')) { this.log(`${this.nm(a)} hareketsiz, sırası geçti.`); return false; }
    a.turn.mv = Math.min(a.turn.mv, R.any(a, 'aura') ? a.turn.mv : a.turn.mv); this.io.turnStart?.(a); this.sync(); const g = ++this.gen; if (this.isAI(a)) setImmediate(() => this.io.enqueue(() => this.runAI(a, g))); return true;
  }
  isAI(a) { return !R.isPC(a) ? (this.S.set.ai !== false && !a.manual) : !!a.bot || !!this.io.away?.(a); }
  async runAI(a, g) { const c = this.S.combat; if (!c || g !== this.gen || c.order[c.i] !== a.id) return; try { await this.pause(500); await aiTurn(this, a); } catch (e) { if (!(e instanceof Fail)) console.error('AI', e); } if (this.S.combat === c && c.order[c.i] === a.id) { await this.pause(350); if (!await this.checkEnd()) await this.endTurn(); } }
  async deathSave(a) {
    a.ds ??= { s: 0, f: 0 }; if (a.ds.stable) return; const r = this.d20(a, {}); if (r.k === 20) { this.showRoll(a, 'Ölüm Kurtarması', r, { ac: 10, ok: true, crit: true, kind: 'death' }); this.log(`${this.nm(a)} ölüm kurtarması **20**: gözlerini açtı!`, 'big'); this.heal(a, 1); this.sync(); return; }
    const ok = r.total >= 10; if (ok) a.ds.s++; else a.ds.f += r.k === 1 ? 2 : 1; this.showRoll(a, 'Ölüm Kurtarması', r, { ac: 10, ok, fum: r.k === 1, kind: 'death' }); this.log(`${this.nm(a)} ölüm kurtarması: ${this.rtxt(r)}: ${ok ? 'başarılı' : 'başarısız'} (${a.ds.s}✓ ${a.ds.f}✗)`); if (a.ds.s >= 3) { a.ds = { s: 0, f: 0, stable: 1 }; this.log(`${this.nm(a)} sabitlendi.`); } if (a.ds.f >= 3) this.die(a); this.sync(); await this.pause(900);
  }
  async checkEnd() {
    const c = this.S.combat; if (!c) return true; const L = c.order.map(i => this.S.actors[i]).filter(a => a && !a.dead); const pcs = L.filter(a => a.team === 'pc' && a.hp > 0), foes = L.filter(a => a.team === 'foe' && a.hp > 0);
    if (foes.length && (pcs.length || L.some(a => a.team === 'pc' && a.ds && !a.ds.stable))) return false; await this.endCombat(foes.length ? 'loss' : 'win'); return true;
  }
  async endCombat(res) {
    const c = this.S.combat; if (!c) return; this.S.combat = null; this.gen++; const pcs = this.actors.filter(a => R.isPC(a) && c.order.includes(a.id) && !a.dead);
    for (const a of this.actors) { if (a.team0) { a.team = res === 'win' ? 'neutral' : a.team0; delete a.team0; } a.turn = null; a.recklessOn = false; a.legR = 0; for (const e of [...(a.effects || [])]) if (e.d <= 10 && (!e.good || e.d < 100)) a.effects = a.effects.filter(x => x !== e); if (a.conc && !this.actors.some(b => b.effects?.some(e => e.cid === a.conc.id)) && !Object.values(this.S.scenes).some(s => s.zones?.some(z => z.cid === a.conc.id))) a.conc = null; if (res === 'win' && R.isPC(a) && a.hp <= 0 && !a.dead && this.S.set.help !== false) { a.hp = 1; a.ds = null; this.fx({ f: 'up', id: a.id }); } }
    for (const s of Object.values(this.S.scenes)) if (s.zones) s.zones = s.zones.filter(z => z.d > 10); let each = 0; if (res === 'win' && c.xp && pcs.length && !this.S.set.milestone) { each = Math.floor(c.xp / pcs.length * this.io.mul()); for (const a of pcs) this.giveXp(a, each); }
    this.fx({ f: 'endfight', res, xp: each, up: pcs.filter(a => a.lvUp).map(a => a.id) }); if (res === 'loss') this.io.lost?.(c); if (res === 'win') this.io.won(c.scene); this.log(res === 'win' ? `**Zafer!**${each ? ` Kişi başı ${each} TP.` : ''}` : res === 'loss' ? '**Parti düştü…**' : '**Savaş bitti.**', 'big'); this.sync();
  }
  giveXp(a, n) { a.xp = Math.max(0, (a.xp || 0) + n); this.lvCheck(a); }
  lvCheck(a) { let l = 1; while (l < MAXLV && a.xp >= XP[l]) l++; const was = a.lvUp || 0; a.lvUp = Math.max(a.lvUpDM || 0, l - a.level, 0); if (a.lvUp > was) this.log(`${this.nm(a)} seviye atlayabilir!`, 'big'); }
  // ---- dinlenme ----
  rest(kind, list) {
    for (const a of list) { if (a.dead) continue; if (kind === 'long') { if (a.form) a.form = null; this.breakConc(a); for (const x of [...this.actors]) if (x.sum?.by === a.id && x.sum.act !== 'Hayvan Yoldaş') this.unsummon(x); else if (x.sum?.by === a.id) { x.hp = R.maxHp(x); x.dead = false; } a.effects = (a.effects || []).filter(e => e.keep); a.hp = R.maxHp(a); a.thp = 0; a.res = {}; a.slots = []; a.ds = null; a.shorts = 0; }
      else { for (const e of [...(a.effects || [])]) if (!e.good && !e.keep) this.dropEffect(a, e, true); if (R.cl(a, 'wizard') >= 6 && subIs(a, 'wizard', 2) && a.res) delete a.res.portent; const h = (hasFeat(a, 'durable') ? R.maxHp(a) : Math.floor(R.maxHp(a) / 2)) + (list.some(b => R.cl(b, 'bard') >= 2) ? 4 : 0); a.hp = Math.min(R.maxHp(a), Math.max(0, a.hp) + h); a.ds = null; a.shorts = (a.shorts || 0) + 1; for (const k of R.SHORT) if (a.res) delete a.res[k]; if (R.cl(a, 'bard') >= 5 && a.res) delete a.res.inspire; if (R.cl(a, 'warlock')) { const P = slotsFor('pact', R.cl(a, 'warlock')); a.slots = (a.slots || []).map((v, i) => Math.max(0, v - (P[i] || 0))); } if (R.cl(a, 'sorcerer') >= 20 && a.res?.sorc) a.res.sorc = Math.max(0, a.res.sorc - 4); if ((R.cl(a, 'wizard') || subIs(a, 'druid', 0)) && !a.recov && a.slots) { let p = Math.ceil((R.cl(a, 'wizard') + (subIs(a, 'druid', 0) ? R.cl(a, 'druid') : 0)) / 2); for (let i = Math.min(4, a.slots.length - 1); i >= 0; i--) while (a.slots[i] > 0 && p >= i + 1) { a.slots[i]--; p -= i + 1; a.recov = 1; } } } if (kind === 'long') a.recov = 0; a.breathUsed = 0; }
    if (kind === 'long') for (const s of Object.values(this.S.scenes)) for (const k in s.ob) if (s.ob[k].used) delete s.ob[k].used;
    if (this.S.time) { this.S.time.h += kind === 'long' ? 8 : 1; while (this.S.time.h >= 24) { this.S.time.h -= 24; this.S.time.d++; } }
    if (kind === 'long') this.io.rested?.();
    this.fx({ f: 'rest', kind }); this.log(kind === 'long' ? 'Parti kamp kurdu. **Uzun dinlenme**: can, büyü ve yetenekler yenilendi.' : 'Parti soluklandı. **Kısa dinlenme**: yarım can ve kısa dinlenme yetenekleri yenilendi.', 'big');
  }
}
install(Engine, { Fail, rnd, uid });
export const gapAt = (f, a, x, y) => { const o = { ...a, x, y }; return R.gap(f, o); };
