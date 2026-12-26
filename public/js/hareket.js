// Hareket sistemi. Kaynak: Mesh2Motion (CC0) ve CMU mocap kayıtları; dünya uzayında dönüş farkı olarak saklanır,
// her iskelete yüklenirken uyarlanır. Geçişler atalet yöntemiyle: yeni hareket hemen başlar, aradaki fark yumuşakça söner.
import * as T from '/vendor/three.js';
let H = null, B0 = 0, buf = null; const Q = () => new T.Quaternion(), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export async function loadMotion() { if (H) return; const r = await fetch('/assets/hareket.bin'); if (!r.ok) throw Error('hareket'); buf = await r.arrayBuffer(); const n = new Uint32Array(buf, 0, 1)[0]; H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); B0 = 4 + n; }
export const has = n => !!H?.clips[n], info = n => H?.clips[n], length = n => { const c = H?.clips[n]; return c ? (c.n - 1) / H.fps : 0; }, names = () => Object.keys(H?.clips || {});
const cache = new WeakMap(), PAR = { spine: 'hips', chest: 'spine', head: 'chest' };
/** İskeletin duruş bilgisi: her kemiğin dünya uzayındaki bağlanma dönüşü ve hedef duruşa hizası */
function rigInfo(f, fam) {
  const F = H.fam[fam], R = { b: [], fam }, w = {}, P = {}; for (const [n, p, t, im, q] of f.rig.b) { const m = new T.Matrix4().fromArray(im).invert(), wq = Q().setFromRotationMatrix(m); w[n] = wq; P[n] = V().setFromMatrixPosition(m); R.b.push({ n, p, t: V(...t), q: Q().set(...q), w: wq, i: F.b.indexOf(n) }); }
  R.P = P; const ix = Object.fromEntries(R.b.map((b, i) => [b.n, i])); R.ix = ix; for (const b of R.b) b.pi = b.p ? ix[b.p] : -1;
  if (fam === 'h') {
    for (const b of R.b) { b.ref = b.w.clone(); const d = F.dir[b.n]; if (/arm|leg/.test(b.n) && d) b.ref.premultiply(Q().setFromUnitVectors(V(0, 1, 0).applyQuaternion(b.w), V(...d))); if (/^hand[lr]$/.test(b.n)) { const [y, n] = F.fr[b.n], Y = V(...y), Z = V(...n).negate(), X = V().crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y).normalize(); b.ref.setFromRotationMatrix(new T.Matrix4().makeBasis(X, Y, Z)); } }
    R.leg = P.upperlegl.distanceTo(P.lowerlegl) + P.lowerlegl.distanceTo(P.footl); R.k = R.leg / F.leg * F.hip; R.sole = [['footl', V(0, -P.footl.y, -.09)], ['toesl', V(0, -P.toesl.y, .12)], ['footr', V(0, -P.footr.y, -.09)], ['toesr', V(0, -P.toesr.y, .12)]];
  } else { for (const b of R.b) b.ref = b.w.clone(); R.k = P[R.b[0].n].y; R.sole = R.b.map(b => [b.n, /^[oa]3_/.test(b.n) ? V(0, -P[b.n].y, .1) : /^b\d2_/.test(b.n) ? V(Math.sign(P[b.n].x) * .42, -P[b.n].y, 0) : V(0, /kuyruk|boyun|bas|cene|kanat/.test(b.n) ? -.06 : -.22 * R.k, 0)]).filter(x => !/^b\d1_|kanat/.test(x[0])); }
  return R;
}
const RI = new Map(); const riOf = (f, fam) => { const k = f.n + fam; if (!RI.has(k)) RI.set(k, rigInfo(f, fam)); return RI.get(k); };
/** Hareketi bu iskelet için yerel dönüşlere çevirir. {n, q:Float32Array(n*b*4), p:Float32Array(n*3)} */
export function bake(f, name, fam = 'h') {
  if (name.includes(':')) [fam, name] = name.split(':');
  const id = (fam === 'h' ? '' : fam + ':') + name, c = H.clips[id]; if (!c) return null; let m = cache.get(f); if (!m) cache.set(f, m = {}); const ck = id; if (m[ck]) return m[ck];
  const R = riOf(f, fam), F = H.fam[fam], nb = F.b.length, S = new Int16Array(buf, B0 + c.o, c.n * nb * 4), hp = new Int16Array(buf, B0 + c.o + c.n * nb * 8, c.n * 3), gy = fam === 'h' ? new Int16Array(buf, B0 + c.o + c.n * nb * 8 + c.n * 6, c.n) : null, N = R.b.length, q = new Float32Array(c.n * N * 4), p = new Float32Array(c.n * 3), w = R.b.map(() => Q()), wp = R.b.map(() => V()), d = Q(), inv = Q(), tmp = V();
  for (let k = 0; k < c.n; k++) {
    for (let j = 0; j < N; j++) { const b = R.b[j]; if (b.i >= 0) { const o = (k * nb + b.i) * 4; d.set(S[o], S[o + 1], S[o + 2], S[o + 3]).normalize(); w[j].copy(d).multiply(b.ref); } else w[j].copy(b.pi >= 0 ? w[b.pi] : b.w).multiply(b.pi >= 0 ? b.q : Q()); }
    if (fam === 'h') for (const s of 'lr') { const a = R.ix['wrist' + s], fo = R.ix['lowerarm' + s], ha = R.ix['hand' + s]; const x = w[fo].clone().multiply(R.b[a].q), y = w[ha].clone().multiply(R.b[ha].q.clone().invert()); w[a].copy(x.slerp(y, .5)); w[R.ix['handslot' + s]].copy(w[ha]).multiply(R.b[R.ix['handslot' + s]].q); }
    const px = hp[k * 3] / 32767 * 4 * R.k, py = hp[k * 3 + 1] / 32767 * 4 * R.k, pz = hp[k * 3 + 2] / 32767 * 4 * R.k, b0 = R.b[0]; wp[0].set(b0.t.x + px, b0.t.y + py, b0.t.z + pz);
    for (let j = 1; j < N; j++) { const b = R.b[j]; wp[j].copy(b.t).applyQuaternion(w[b.pi]).add(wp[b.pi]); }
    if (gy) { let lo = 1e9; for (const [n, o] of R.sole) { const j = R.ix[n]; tmp.copy(o).applyQuaternion(d.copy(w[j]).multiply(inv.copy(R.b[j].w).invert())); lo = Math.min(lo, wp[j].y + tmp.y); } const g = gy[k] / 32767 * 4 * R.k, h = wp[0].y / b0.t.y, u = Math.min(1, Math.max(0, (h - .32) / .25)); wp[0].y += (g - lo) * u; }
    else { let lo = 1e9; for (const [n, o] of R.sole) { const j = R.ix[n]; tmp.copy(o).applyQuaternion(d.copy(w[j]).multiply(inv.copy(R.b[j].w).invert())); lo = Math.min(lo, wp[j].y + tmp.y); } if (lo < 0 || !/^(atil|uc|suzul|atla|kalkis|inis|kos)$/.test(name)) wp[0].y -= lo; }
    p[k * 3] = wp[0].x - b0.t.x; p[k * 3 + 1] = wp[0].y - b0.t.y; p[k * 3 + 2] = wp[0].z - b0.t.z;
    for (let j = 0; j < N; j++) { const b = R.b[j]; d.copy(w[j]); if (b.pi >= 0) d.premultiply(inv.copy(w[b.pi]).invert()); const o = (k * N + j) * 4; if (k) { const e = o - N * 4; if (q[e] * d.x + q[e + 1] * d.y + q[e + 2] * d.z + q[e + 3] * d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); } q[o] = d.x; q[o + 1] = d.y; q[o + 2] = d.z; q[o + 3] = d.w; }
  }
  // döngünün ucu başına yumuşakça bağlansın
  if (c.l) { const m2 = Math.min(5, c.n >> 2), a = Q(), b = Q(), e = Q(); for (let j = 0; j < N; j++) for (let i = 0; i < m2; i++) { const k = c.n - m2 + i, u = (i + 1) / m2 * .5, o = (k * N + j) * 4; const lead = (i - m2 + 1); a.fromArray(q, o); e.fromArray(q, j * 4); const pr = c.n - 1 + lead; void pr; b.copy(e); a.slerp(b, u * u * 2 * .5); a.toArray(q, o); } }
  return m[ck] = { n: c.n, q, p, l: !!c.l, v: (c.v || 0) * R.k, dur: (c.n - 1) / H.fps, c };
}
/** Bir iskeletin hareket oynatıcısı */
export class Player {
  constructor(f, rig, fam = 'h') { this.f = f; this.fam = fam; this.R = riOf(f, fam); this.B = this.R.b.map(b => rig.B[b.n]); this.n = this.B.length; this.cur = null; this.t = 0; this.sp = 1; this.pose = this.B.map(b => b.quaternion.clone()); this.out = this.pose.map(q => q.clone()); this.off = this.pose.map(() => Q()); this.pp = V(); this.po = V(); this.poff = V(); this.bt = 1; this.bd = .001; this.rate = 1; }
  has(n) { return !!H.clips[(n.includes(':') || this.fam === 'h' ? '' : this.fam + ':') + n]; }
  start(n, { fade = .22, sp = 1, at = 0, end = 1 } = {}) {
    const c = bake(this.f, n, this.fam); if (!c) return 0; if (this.cur) { this.eval(this.t); } const old = this.out.map(q => q.clone()), op = this.po.clone(), first = !this.cur; this.cur = c; this.name = n; this.t = at * c.dur; this.end = end * c.dur; this.sp = sp; this.done = false;
    this.bt = 1; this.sample(this.t); for (let i = 0; i < this.n; i++) { this.off[i].copy(old[i]).multiply(this.pose[i].clone().invert()); if (this.off[i].w < 0) this.off[i].set(-this.off[i].x, -this.off[i].y, -this.off[i].z, -this.off[i].w); } this.poff.copy(op).sub(this.pp); this.bt = first || !fade ? 1 : 0; this.bd = fade || .001; return (this.end - this.t) / sp;
  }
  sample(t) { const c = this.cur, N = this.n; let x = c.l ? (t % c.dur + c.dur) % c.dur : Math.min(this.end ?? c.dur, Math.max(0, t)); x *= 30; const a = Math.min(c.n - 1, Math.floor(x)), b = Math.min(c.n - 1, a + 1), u = x - a; for (let j = 0; j < N; j++) { const o = (a * N + j) * 4, e = (b * N + j) * 4, q = c.q; this.pose[j].set(q[o] + (q[e] - q[o]) * u, q[o + 1] + (q[e + 1] - q[o + 1]) * u, q[o + 2] + (q[e + 2] - q[o + 2]) * u, q[o + 3] + (q[e + 3] - q[o + 3]) * u).normalize(); } const p = c.p; this.pp.set(p[a * 3] + (p[b * 3] - p[a * 3]) * u, p[a * 3 + 1] + (p[b * 3 + 1] - p[a * 3 + 1]) * u, p[a * 3 + 2] + (p[b * 3 + 2] - p[a * 3 + 2]) * u); }
  eval(t) { this.sample(t); const k = this.bt >= 1 ? 0 : (1 - this.bt) ** 3 * (1 + 3 * this.bt); for (let i = 0; i < this.n; i++) { if (k) { ID.identity().slerp(this.off[i], k); this.out[i].copy(ID).multiply(this.pose[i]); } else this.out[i].copy(this.pose[i]); } this.po.copy(this.pp).addScaledVector(this.poff, k); }
  update(dt) { if (!this.cur) return; this.t += dt * this.sp * this.rate; this.bt = Math.min(1, this.bt + dt / this.bd); if (!this.cur.l && this.t >= this.end && !this.done) { this.t = this.end; this.done = true; } this.eval(this.t); for (let i = 0; i < this.n; i++) this.B[i].quaternion.copy(this.out[i]); const b0 = this.R.b[0]; this.B[0].position.copy(b0.t).add(this.po); }
}
const ID = Q();
/** Sönümlü yay: vuruş sarsıntısı, bakış ve eğilme için */
export class Spring { constructor(k = 120, d = 14) { this.k = k; this.d = d; this.x = 0; this.v = 0; this.to = 0; } step(dt) { for (let n = Math.ceil(dt / .02), h = dt / n; n--;) { this.v += ((this.to - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; } return this.x; } }
