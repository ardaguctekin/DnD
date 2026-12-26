// Konuşma ağaçları: canlılara verilen hazır roller ve düğüm yapısı.
// Ağaç: { start:'a', nodes:{ a:{ t:'metin', ch:[{ t:'seçenek', sk:'persuasion', dc:13, to:'b', bad:'c', fx:{ xp, gold, item, quest:{t,x,xp,gold}, flag:'ad', clock:1, qdone:1, fight:1, shop:1, heal:1, rest:1, gate:1 } }] } } }
// Seçeneğe if:'bayrak' yazılırsa yalnız o bayrak açıkken görünür (a|b: biri, !a: değilse). fx.flag bayrağı açar.
// to boşsa konuşma biter. bad: zar başarısız olursa gidilecek düğüm. Yeni rol eklemek için ROLES'e satır ekle.
import { RUMORS, NAMES } from './extra.js';
const pick = a => a[Math.floor(Math.random() * a.length)];
const T = (nodes, start = 'a') => ({ start, nodes }); const c = (t, to, o = {}) => ({ t, to: to || null, ...o }), z = (t, sk, dc, to, bad, fx) => ({ t, sk, dc, to: to || null, bad: bad || null, ...(fx ? { fx } : {}) });
export const ROLES = {
  none: ['Sıradan', 'Konuşmaz; adı ve görünüşü yeter', () => null],
  quest: ['Görev veren', 'Derdini anlatır, görev ve ödül önerir', x => T({
    a: { t: `Sonunda silah tutmayı bilen birileri. Ben ${x.n}. Uzatmayacağım: ${x.goal || `${x.next || 'şu yolun sonu'} güvenli değil artık. Gidenler dönmüyor.`}`, ch: [c('Anlat, dinliyoruz.', 'b'), z('Bizden bir şey saklıyorsun.', 'insight', 12, 'sir', 'kizgin'), c('Şimdi olmaz.', null)] },
    b: { t: `Oraya gidin ve bu işi bitirin. ${x.gold} altın ayırdım. Benim için çok para, sizin için az belki.`, ch: [c('Kabul.', 'son', { fx: { quest: { t: x.qt || `${x.n} için: ${x.next || 'yolu temizle'}`, x: x.goal || `${x.n}, ${x.next || 'yolun'} güvenli hale gelmesini istiyor.`, xp: x.xp, gold: x.gold } } }), z('Bu tehlikeye bu para az.', 'persuasion', 13, 'zam', 'az'), z('Ya fazlasını verirsin ya da kendin gidersin.', 'intimidation', 15, 'zam', 'kizgin'), c('Düşüneceğiz.', null)] },
    zam: { t: `Peki, peki. ${Math.round(x.gold * 1.5)} altın. Kiler boşalacak ama köy ayakta kalsın.`, ch: [c('Anlaştık.', 'son', { fx: { quest: { t: x.qt || `${x.n} için: ${x.next || 'yolu temizle'}`, x: x.goal || `${x.n} iyi bir ödül vadetti.`, xp: x.xp, gold: Math.round(x.gold * 1.5) } } })] },
    az: { t: 'Elimde olan bu. İster alın ister bırakın.', ch: [c('Alıyoruz.', 'son', { fx: { quest: { t: x.qt || `${x.n} için: ${x.next || 'yolu temizle'}`, x: x.goal || '', xp: x.xp, gold: x.gold } } }), c('Bırakıyoruz.', null)] },
    sir: { t: `…Doğru. İlk gönderdiğim kişi kardeşimdi. Bunu söylersem kimse gitmez diye korktum. Şunu alın, onundu.`, ch: [c('Onu da ararız.', 'b', { fx: { item: 'potion', xp: 25 } })] },
    kizgin: { t: 'Dilinize dikkat edin. Yardım istedim, sorgu değil.', ch: [c('Haklısın, devam et.', 'b'), c('Uzaklaş.', null)] },
    son: { t: 'Tanrılar yanınızda olsun. Dönüşte beni burada bulursunuz.', ch: [c('Görüşürüz.', null)] },
  })],
  inn: ['Hancı', 'Oda, söylenti ve sıcak yemek', x => T({
    a: { t: `Hoş geldiniz! ${pick(NAMES.han)} Hanı'nda kimse aç yatmaz. Oda mı, haber mi?`, ch: [c('Geceyi burada geçirelim (parti uzun dinlenir).', null, { fx: { gold: -5, rest: 1 } }), c('Neler konuşuluyor?', 'b'), c('Zar oyununa var mısın?', 'zar'), z('Bir tur bizden, sen de anlat.', 'persuasion', 11, 'c', 'b'), c('Sadece bakınıyoruz.', null)] },
    zar: { t: 'İki zar sen, iki zar ben. Büyük atan alır. Ne kadar koyuyorsun?', ch: [c('10 altın.', 'zar', { fx: { bet: 10 } }), c('50 altın.', 'zar', { fx: { bet: 50 } }), c('25 altın, ama zar koldan (hile yap).', 'zar', { fx: { bet: 25, cheat: 1 } }), c('Bu kadar yeter.', 'a')] },
    b: { t: pick(RUMORS), ch: [c('Başka?', 'd'), c('Sağ ol.', null)] }, d: { t: pick(RUMORS), ch: [c('İlginç.', null)] },
    c: { t: `Sizi sevdim. O zaman şunu da bilin: ${x.next ? `${x.next} yönüne gidecekseniz geceye kalmayın.` : 'arka yoldan giden izler son üç gündür hep tek yönlü.'} ${pick(RUMORS)}`, ch: [c('Bunu unutmayız.', null, { fx: { xp: 25 } })] },
  })],
  merchant: ['Tüccar', 'Pazarı açar, pazarlık edilir', x => T({
    a: { t: 'Uzak diyarlardan, yakın fiyatlara! Dokunmak bedava, düşürmek değil.', ch: [c('Mallarını göster.', null, { fx: { shop: 1 } }), z('Düzenli müşterine indirim yaparsın.', 'persuasion', 14, 'ind', 'yok'), z('Bu kılıç çalıntı, değil mi?', 'investigation', 13, 'suc', 'yok'), c('Hoşça kal.', null)] },
    ind: { t: 'Ah, o gülüş… Peki, bugünlük onda iki aşağı. Kimseye söylemeyin.', ch: [c('Bakalım.', null, { fx: { shop: .8 } })] }, yok: { t: 'Fiyat etikette yazar, dostum. Etiketi de ben yazarım.', ch: [c('Yine de bakalım.', null, { fx: { shop: 1 } }), c('Vazgeçtik.', null)] },
    suc: { t: 'Şşş! Sesini alçalt. Tamam, tamam: yarı fiyatına alın ve beni hiç görmediniz.', ch: [c('Anlaştık.', null, { fx: { shop: .6, xp: 25 } })] },
  })],
  guard: ['Muhafız', 'Geçişi sorgular, ikna ya da kavga', x => T({
    a: { t: 'Dur bakalım. Buradan herkes geçemez. İşiniz ne?', ch: [z(`${x.next || 'İleriye'} gidiyoruz, görevliyiz.`, 'persuasion', 13, 'ok', 'no'), z('Kaptanın emriyle geldik.', 'deception', 15, 'ok', 'no'), z('Yoldan çekil.', 'intimidation', 14, 'ok', 'kav'), c('Bir kese altın her kapıyı açar (20 altın).', 'ok', { fx: { gold: -20 } }), c('Geri dönelim.', null)] },
    ok: { t: 'Hm. Geçin. Ama gözüm üstünüzde.', ch: [c('Teşekkürler.', null, { fx: { xp: 50, gate: 1 } })] }, no: { t: 'Bu hikâyeyi bu sabah da dinledim. Son kez söylüyorum, dönün.', ch: [c('Rüşvet ver (30 altın).', 'ok', { fx: { gold: -30 } }), c('Silahını çek!', null, { fx: { fight: 1 } }), c('Dönelim.', null)] },
    kav: { t: 'Tehdit ha? Silah başına!', ch: [c('Savaş!', null, { fx: { fight: 1 } }), z('Dur, yanlış anladın!', 'persuasion', 16, 'no', null, null)] },
  })],
  priest: ['Rahip', 'Yaraları sarar, kutsar', x => T({
    a: { t: 'Işık üstünüze olsun, yolcular. Yorgun görünüyorsunuz.', ch: [c('Yaralarımızı sarar mısın?', 'b', { fx: { heal: 1 } }), c('Ölen dostumuzu geri getirebilir misin?', 'dir', { if: 'oluvar', fx: { gold: -120, raise: 1 } }), z('Bu tapınağın hikâyesini biliyorum.', 'religion', 13, 'c', 'd'), c('Yolumuz uzun.', null)] },
    dir: { t: 'Kapı henüz kapanmamıştı. Bir dahakine bu kadar aralık bulmayabilirim.', ch: [c('Bunu unutmayacağız.', null)] },
    b: { t: 'Acı geçer, izi kalır. İz iyidir; hatırlatır.', ch: [c('Minnettarız.', null)] }, c: { t: 'Hatırlayan pek kalmadı. Bunu taşımaya layıksınız.', ch: [c('Onurla.', null, { fx: { item: 'holywater', xp: 50 } })] }, d: { t: 'O başka bir tapınaktı sanırım. Olsun, niyet güzel.', ch: [c('Kusura bakma.', null)] },
  })],
  sur: ['Teslim olmuş', 'Silah bırakmış; sorgulanır, salınır ya da saf değiştirir', x => T({
    a: { t: pick(['Bakın, elimde bir şey yok. Söyleyin, ne istiyorsunuz?', 'Emir verdiler, geldim. Ölmek için para almıyorum.', 'Tamam. Konuşalım. Yalnız şu silahı indirin.']), ch: [c('Bildiğin her şeyi anlat.', 'b', { fx: { hint: 1, xp: 25 } }), c('Keseni bırak ve git.', 'k', { fx: { gold: 8 + Math.floor(Math.random() * 20) } }), z('Bize katıl. Onların sana ne vadettiğini iki katıyla öderiz.', 'persuasion', 16, 'j', 'n'), z('Yalan söylersen anlarım.', 'insight', 12, 'c', 'b'), c('Defol, gözüm görmesin.', null, { fx: { flee: 1 } }), c('Merhamet yok.', null, { fx: { fight: 1 } })] },
    b: { t: 'Bildiğim bu. Yemin ederim bu kadar.', ch: [c('Git. Bir daha karşıma çıkma.', null, { fx: { flee: 1 } }), c('Kal burada, kıpırdama.', null)] }, k: { t: 'Alın, hepsi bu. Zaten çalıntıydı.', ch: [c('Uzaklaş.', null, { fx: { flee: 1 } })] },
    c: { t: 'Tamam, tamam! Söylemediğim bir şey daha var.', ch: [c('Devam et.', 'b', { fx: { hint: 1, xp: 40 } })] }, n: { t: 'Deli misiniz? Beni bulurlarsa derimi yüzerler.', ch: [c('O zaman anlat ve git.', 'b', { fx: { hint: 1 } })] }, j: { t: '…İki katı mı? Peki. Ama bana arkanızı dönün, ben size dönmem.', ch: [c('Hoş geldin.', null, { fx: { join: 1, xp: 50 } })] },
  })],
  prisoner: ['Tutsak', 'Kurtarılmayı bekler, yol gösterir', x => T({
    a: { t: 'Lütfen… gardiyanlar dönmeden. Beni çıkarın, bildiğim her şeyi anlatırım.', ch: [c('Seni çıkaracağız.', 'b', { fx: { xp: 50 } }), z('Neden buradasın?', 'insight', 12, 'e', 'b'), c('Üzgünüm.', null)] },
    b: { t: `Sağ olun! Dinleyin: ${x.next ? `${x.next} yolunda sağdaki duvara yaslanmayın.` : 'başlarındaki yaralı; sol tarafından vurun.'} Şunu da alın, saklamıştım.`, ch: [c('Kaç, arkana bakma.', null, { fx: { item: 'key' } })] }, e: { t: '…Onlardandım. Bir köyü yakmamı istediler, yapmadım.', ch: [c('Yeter. Git.', 'b', { fx: { xp: 25 } }), c('Adaletini mahkeme versin.', null)] },
  })],
  mystery: ['Gizemli yabancı', 'Bilmece sorar, bilene ödül verir', x => T({
    a: { t: 'Üç kapım var, hiçbiri açılmaz. Üç oğlum var, hiçbiri konuşmaz. Söyle yolcu: dünü bilen, yarını bekleyen, bugün hep geç kalan kimdir?', ch: [c('Ay.', 'no'), c('Mezarcı.', 'no'), c('Saat.', 'ok', { fx: { xp: 75, item: 'essence' } }), z('Gözlerine dikkatle bak.', 'arcana', 14, 'gor', 'no')] },
    ok: { t: 'Bin yıldır doğru cevabı bekliyordum. Ne kadar da çabuk geldiniz.', ch: [c('Sen kimsin?', 'gor'), c('Gidelim.', null)] }, no: { t: 'Hayır. Ama sormaya değer olan, cevap değildir.', ch: [c('Tuhaf biri.', null)] }, gor: { t: 'Bakma. Bir göz kırpışı daha ve seni de hatırlamak zorunda kalırım.', ch: [c('Uzaklaş.', null, { fx: { xp: 25 } })] },
  })],
  foe: ['Düşman elebaşı', 'Pazarlık eder ya da saldırır', x => T({
    a: { t: 'Demek buraya kadar geldiniz. Cesur ya da aptalsınız. İkisi de kanar.', ch: [c('Saldır!', null, { fx: { fight: 1 } }), z('Adamların seni satacak, şimdiden kaçıyorlar.', 'deception', 16, 'sus', 'kav'), z('Teslim ol, yaşa.', 'intimidation', 17, 'tes', 'kav'), z('Aslında ne istiyorsun?', 'insight', 13, 'ist', 'kav')] },
    kav: { t: 'Yeter! Bitirin şunları!', ch: [c('Silah başına!', null, { fx: { fight: 1 } })] }, sus: { t: '…Ne? Kim? Geri çekilin! Bu iş burada bitmedi!', ch: [c('Kaçmasına izin ver.', null, { fx: { xp: 150, flee: 1 } }), c('Şimdi, saldır!', null, { fx: { fight: 1 } })] }, tes: { t: 'Silahımı… al. Bana inanan son kişi de bendim zaten.', ch: [c('Götürün.', null, { fx: { xp: 200, flee: 1 } })] }, ist: { t: 'Bir söz verdim. Sizden çok önce, sizden çok büyük birine. Şimdi önümden çekilin.', ch: [z('O sözden kurtulabilirsin.', 'persuasion', 17, 'tes', 'kav'), c('Çekilmeyiz.', null, { fx: { fight: 1 } })] },
  })],
};
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u0008]/g, '').slice(0, n), num = (v, a, b) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : 0; };
export function cleanTree(d, items, skills) {
  if (!d?.nodes) return null; const N = Object.entries(d.nodes).slice(0, 40), ids = new Set(N.map(n => n[0])), go = v => ids.has(v) ? v : null; if (!N.length) return null; const nodes = {};
  for (const [id, n] of N) nodes[str(id, 20)] = { t: str(n.t, 1500), ch: (n.ch || []).slice(0, 8).map(c => { const f = c.fx || {}, fx = {}; for (const k of ['xp', 'gold', 'shop', 'bet']) if (f[k]) fx[k] = num(f[k], k === 'gold' ? -1e5 : 0, 1e5); if (items[f.item]) fx.item = f.item; for (const k of ['qdone', 'fight', 'heal', 'rest', 'gate', 'flee', 'calm', 'open', 'weak', 'hint', 'raise', 'join', 'cheat']) if (f[k]) fx[k] = 1; if (f.flag) fx.flag = str(f.flag, 24).replace(/[^\wçğıöşü]/gi, ''); if (f.clock) fx.clock = num(f.clock, -2, 2); if (f.quest?.t) fx.quest = { t: str(f.quest.t, 120), x: str(f.quest.x, 1500), xp: num(f.quest.xp, 0, 1e5), gold: num(f.quest.gold, 0, 1e5) }; const o = { t: str(c.t, 200), to: go(c.to) }; if (c.if) o.if = str(c.if, 80).replace(/[^\wçğıöşü|!]/gi, ''); if (skills[c.sk]) { o.sk = c.sk; o.dc = num(c.dc, 1, 40) || 12; o.bad = go(c.bad); } if (Object.keys(fx).length) o.fx = fx; return o; }).filter(c => c.t) };
  return { start: ids.has(d.start) ? d.start : N[0][0], nodes };
}
