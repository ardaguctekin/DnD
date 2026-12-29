# Zar ve Kül

Arkadaşlarınla tarayıcıdan oynanan, 3B haritalı ve savaşı kendi yürüten D&D 5e masası.

## Başlatma

1. **BASLAT.bat** dosyasına çift tıkla. İlk açılışta iki araç indirir (Node.js, nodejs.org ve cloudflared, Cloudflare'in GitHub sayfası; toplam 135 MB kadar) ve bunları `%LOCALAPPDATA%\ZarVeKul` klasörüne koyar. Sonraki açılışlar hemen başlar.
2. Tarayıcı açılır. Adını yaz, "Masayı kur, DM ol" de.
3. Oyunda **Davet et** düğmesine bas, çıkan bağlantıyı arkadaşlarına gönder. Onların bir şey kurması gerekmez.

Siyah pencere açık kaldığı sürece yerel oyun çalışır. Geçici internet adresi her açılışta değişebilir. Oda kodu ve kayıt aynı kalır. Aynı site adresini aynı tarayıcı profiliyle açtığında **Devam Et** listesinden kampanyanı seçebilirsin.

Windows Güvenlik Duvarı sorarsa: "İzin ver" yalnızca aynı ağdan katılacaklar için gerekir, internet bağlantısı iki durumda da çalışır.

## İnternet bağlantısı çıkmazsa

- Cloudflare açılmazsa sunucu kendiliğinden localhost.run üzerinden (Windows'taki ssh ile) dener.
- O da olmazsa Radmin VPN ya da Hamachi ile aynı sanal ağa girin; arkadaşların pencerede "Ayni agdakiler" satırındaki adresi açsın.
- Sürekli açık bir adres istersen klasörü bir Node.js barındırma hizmetine koy, komut: `npm start`. Kayıtların silinmemesi için kalıcı disk gerekir (`SAVE_DIR`).

Bağlantıyı bilen herkes odaya katılabilir, bu yüzden yalnızca arkadaşlarınla paylaş.

## Kayıtlar

Yerel sürüm oyunları `saves` klasörüne otomatik yazar. DM hazırlıkta **Kayıtlar**, oyunda **Esc → Kampanya kayıtları** menüsünden **Şimdi kaydet** veya **Kaydet ve ana ekrana dön** seçebilir. Yerel sürüm güncel oda dosyasını hemen yazar. Yedek için bu klasörü kopyala ve özel tut. Bulut sürümünün ayrı elle kaydı ve dışa aktarma adımları için [bulut rehberine](CLOUDFLARE.md) bak.

## Oyunu hazırlamak (DM)

Masa kurulunca oyun başlamaz, **macera tahtası** açılır. Arkadaşların bu sırada karakterlerini yaratır.

1. Soldaki haritalardan istediğini tıkla ya da tahtaya sürükle. Kartları sürükleyip dizersin.
2. Karttaki yuvarlak düğmeyi başka bir karta sürükle: iki harita arasında yol açılır, oyunda gerçek bir geçit olur. Yolun üstüne tıklayıp tek yön yapabilir ya da silebilirsin.
3. Kartı seç, sağda içini doldur: başlangıç haritası, varınca okunacak metin, hedef ve ödülü, düşman grupları, kişiler, sandıklar, saat ve hava. "Hedef bitmeden buradan ilerlenmesin" dersen çıkış kapalı kalır.
4. "Bak ve düzenle" haritanın içine girer; oyuncular görmez.
5. Hiçbir harita seçili değilken sağda macera ayarları durur: açılış anlatısı, başlangıç seviyesi ve altını, seviye atlama hızı.
6. **Maceraya başla** de.

Elle uğraşmak istemezsen **Hikâye ör** bütün macerayı kurar (aşağıda), "Hazır macera" yazılmış hikâyeleri getirir. İkisi de sonradan değiştirilebilir. Oyun sırasında tahtaya taç panelindeki **Sahneler > Macera tahtası** ile dönersin.

## Hikâye Örücü

Tahtadaki **Hikâye ör** düğmesi hikâyeyi yedi karttan kurar: tema, kötü, sebep, nesne, çağrı, büküm, bedel. Her kartın üstünde üç düğme var: kilitle, elle seç ya da kendin yaz, yalnız bunu değiştir. **Baştan karıştır** kilitlilere dokunmaz. Durakların yeri ve türü de tek tek değişir.

- **İskelet:** düz yol, çatallı yol, merkez ve kollar, soruşturma (üç şüpheli, tek suçlu), iniş, kuşatma, halka.
- **Tohum:** aynı tohum ve ayarlar aynı hikâyeyi verir. Kopyala düğmesi her şeyi panoya alır; arkadaşın tohum kutusuna yapıştırır.
- **Kendi kartlarım:** yazdığın kötüler, nesneler ve olaylar desteye karışır, dosya olarak saklanır.
- **Hatırlananlar:** partinin seçimleri kaydedilir. Yapılan ittifak son savaşta yanınızda dövüşür, öğrenilen sebep son konuşmada yeni bir cevap açar, sonuç metni buna göre değişir.
- **Tehlike saati:** her uzun dinlenmede ilerler. Dolarsa son zorlaşır.

Oyun sırasında taç panelinde **Anlatı** sekmesi: olay kartı çek, "Şimdi ne olsun?" ile üç sahneden birini haritaya bağla, yeni bölüm ör, kâhine evet/hayır sor. **Sonsuz macera** açıkken gidilecek yer bitince hikâye kendini sürdürür. Açılmamış bir durağı tahtada seçip **Yeniden yaz** diyebilirsin.

Konuşma yazarken bir cevaba "Hikâye bunu hatırlar" etkisini, başka bir cevaba da o adı koşul olarak verebilirsin. Koşulu tutmayan cevap görünmez.

## Tecrübe ve seviye

- Tecrübe çubuğu ekranın altında, aksiyonların üstündedir. Üstüne tıklayınca sınıfının 20 seviyelik gelişim tablosu açılır.
- Kaynaklar: savaş, görev ve hedefler, yeni bir yere varmak, konuşmada kazanılan zarlar, açılan kilitler, fark edilen tuzaklar. DM istediği zaman elle de verir.
- Hızı DM seçer: Yavaş, Klasik D&D, Hızlı, Çok hızlı. İstersen tecrübeyi kapat, seviyeyi sen ver.
- Seviye atlayınca adım adım seçersin: can (zar ya da ortalama), yol, dövüş stili, yetenek artışı ya da hüner, yeni büyüler.
- Büyücü büyülerini kitabına yazar ve her gün bir kısmını hazırlar. Bulduğu parşömenleri Çanta'dan kitaba geçirebilir.

## Derin mekanikler

Hepsinin açıklaması oyunun içinde: üstteki **kitap** simgesi Ansiklopedi'yi açar, arama kutusu bütün bölümlerde arar.

- **Çoklu sınıf:** seviye atlarken "Sınıf" sekmesinden başka bir sınıf seç. Büyü yuvaları birleşir. DM Ayarlar'dan kapatabilir.
- **Silah aksiyonları:** ustası olduğun her silah türü kendi hamlelerini verir (Biçme, Kanatma, Hücum, Çelme…), kısa dinlenmede birer kez.
- **Yüzeyler:** su + yıldırım = elektrikli su, su + soğuk = buz, yağ + ateş = alev, zehirli gaz + ateş = patlama. Haritadaki sığ su da buna uyar.
- **Islak** yaratık yıldırım ve soğuktan iki kat, ateşten yarım hasar alır.
- **Birikimler** (Yankı, Kırağı, Işıltı Küresi, Büyü Keskinliği, Yıldırım Yükü…): bunları besleyen takı ve silahlarla kurulum yapılır.
- **Özütler** (aynı anda bir tane), **kaplamalar**, **özel oklar**, **bombalar** ve silahı ateşe **batırma**.
- **Zorluk:** Gezgin, Dengeli, Taktik, Onur. Taktik ve Onur'da patronlar sırası gelmeden efsanevi hamle yapar. Bir yaratığı DM menüsünden "Patron" yapabilirsin.
- **Yeniden doğuş:** karakter kartından, 100 altına karakterini baştan kur. Seviye ve eşya kalır.
- **Kadim İzler:** DM oyuncuya İz Taşı verir (Ödül ver), oyuncu karakter kartından bir güç açar.
- **Öldürmeden** ve **Zar dengesi** seçenekleri.

Bu bölümün mekanikleri hazırlanırken bg3.wiki'deki kural bilgisi örnek alındı. Adlar, açıklamalar ve sayıların bir kısmı bu oyun için yazıldı; hiçbir metin ya da görsel kopyalanmadı.

## Kişiler ve konuşma

Bir kişiye rol ver (görev veren, hancı, tüccar, nöbetçi, rahip, tutsak, gizemli yabancı, düşman adayı), konuşması hazır gelir. "Konuşmayı yaz" ile her sözü, cevabı, istenen zarı ve sonucu kendin yazarsın. Oyuncular kişiye tıklayıp konuşur; herkes aynı konuşmayı görür. Yankesicilik de aynı menüdedir.

Dinlenmeyi oyuncular ister, parti oylar.

## Hemen oyna ve DM'siz masa

Açılışta **Hemen oyna** düğmesi en kısa yoldur: 12 hazır kahramandan birini seçersin, oyun yoldaşlarını ve hikâyeyi kurar, perde açılır. Masada kimse DM olmak istemiyorsa **Oyun yönetsin** seçili kalsın; düşmanları, tuzakları ve sürprizleri sen de görmezsin. Taç simgesiyle istediğin an DM koltuğuna geçer, Esc menüsünden geri dönersin.

- **Yoldaşlar**: savaşta kendileri dövüşür, seviyelerini kendileri atlar. Karakter > Kimlik sayfasından yönetimi sen alabilirsin. Sonradan gelen arkadaşın bir yoldaşı devralabilir. Çevrimdışı kalan oyuncunun kahramanını, DM koltuğu boşsa oyun oynar.
- **Birlikte yürü**: kahramanların ve yoldaşların seçtiğin karakteri izler. Parti listesinin altından kapanır.
- **Bir şey dene (X)**: kuralda yeri olmayan her şey. Ne yapmak istediğini yaz; DM varsa zorluğu o seçer, yoksa oyun belirler ve sonucunu uygular.
- **İncele**: kitaplık, masa, heykel, fıçı gibi eşyalara tıkla. İpucu, altın ya da eşya çıkabilir.
- **Teslim ol!** ve morali kırılan düşmanlar: teslim olanı sorgulayabilir, salabilir, yanına çekebilirsin. Zor durumda **Geri çekil** düğmesi var.
- **Parti düşerse** üç yol çıkar: dövüşten öncesine dön, başka yerde uyan, hikâyeyi bitir. Ölenleri parti listesindeki **geri dönsün** düğmesi ya da tapınaktaki rahip altın karşılığı geri verir.
- **Kamp**: uzun dinlenmede herkes bir iş seçer (nöbet, yemek, hikâye, talim, toplama). Gece baskın, hırsız, rüya ya da yolcu gelebilir.
- **Defter**: Görevler, kendiliğinden yazılan Günce, Kahramanlar tablosu ve Belgeler. "Bildiğiniz yerler" ile gezilen haritalara doğrudan dönülür.
- **DM için**: Taç > Anlatı > **Mektup ver** ile herkese ya da tek kişiye belge ver. Oyuncuların serbest eylem istekleri solda kart olarak gelir. Tahtadaki Macera sayfasında tur süresi, gece olayları, moral ve yolculuk oylaması ayarları var.

## Yaşayan dünya

Yaptıklarınız unutulmaz. Birini bağışlamak, çalmak, söz tutmak, bir tezgâhı yakmak: hepsi **Defter > Dünya** sayfasına yazılır ve sonra karşınıza çıkar.

- **İtibar**: Halk, Kanun, Gölge, Yaban ve İman sizi ayrı ayrı tartar. Pazar fiyatı, konuşma zorluğu ve insanların ilk sözü buna göre değişir.
- **Aranma**: suç işlerken görülürseniz saatin altında işaretler dolar. Kasabada muhafızlar yol keser; öde, taş kır, yalan söyle ya da dövüş.
- **Sonradan gelenler**: bağışladığınız biri dönebilir, kaçan düşman kin tutabilir, kurtardığınız kişinin ulağı yetişebilir. Birkaç yer sonra.
- **Merak noktaları**: haritada süzülen altın işaretler. Her birinde kısa bir olay ve iki üç seçenek var. Yolda da olaylar çıkar.
- **Yoldaş bağı**: yoldaşlar yaptıklarınızı onaylar ya da onaylamaz. Sırdaş olan sırrını anlatır, çok kırılan gider.
- **Hayvanlar**: tıkla, sev, yanına al. Tavukları kovalamak size kalmış.
- **İzler**: kan, yanık ve buz izleri haritada kalır. Karda, kumda ve çamurda ayak izi çıkar. Ateş çalıyı, samanı, tezgâhı yakar.
- **Son sayfa**: hikâye bitince seçimlerinizin dünyada bıraktığı iz, masanın unutulmazları ve gecenin kahramanı oylaması gelir.

## Birlikte oynamak

- **Dostuna sağ tıkla**: avuç çak, takas, dostça düello, yarışma. Savaşta ise **ikili hamle**: sırt sırta, çapraz hedef, fırlat, yer değiştir, silahını tutuştur, önüne geç. Tur başına bir kez.
- **Coşku** (Turu bitir düğmesinin yanındaki alev): kritik, doğal 20, son vuruş ve ikili hamleyle dolar. Dolunca parti destansı bir an seçer.
- **Yerdeyken** de oyundasın: tur başına bir kez dostunun kulağına fısılda ya da düşmanın ensesine üfle.
- **Konuşmada araya gir**: destekle, sezmeye çalış, oyala ve cebine bak ya da sözü devral.
- **Birlikte (H)**: partiye sor, hazır mısınız, yarışma, haritaya anlamlı işaret ve parti görevleri (Önder, İzci, Hazinedar, Aşçı, Kâtip).
- **Gizli amaç**: her oyuncuya yalnız kendisinin gördüğü bir amaç verilir. Tamamlayınca herkes öğrenir.
- **Ganimet zarı**: iki ve daha çok oyuncu varken nadir eşyaya zar atılır. DM > Anlatı'dan kapanır.
- **DM için**: masada DM varsa olaylar kendiliğinden çıkmaz; DM > Anlatı > Yaşayan dünya bölümünden aç, tek tek başlat ya da itibarı elle ayarla.

## Ekran ve kısayollar

Sol üstte parti, üst ortada savaş sırası, onun altında üstüne geldiğin hedefin levhası, sağ üstte menü ve görevler, sağ altta günlük durur. Karakter, çanta, defter ve DM masası yalnızca sen açınca gelir.

- **1 … 0** ve **Shift + 1 … 0**: çubuktaki yetenekler. Bir yeteneğe **sağ tıklarsan** çubuğun başına sabitlenir.
- **Boşluk**: turu bitir. Aksiyonun duruyorsa ikinci kez basmanı ister (Ayarlar'dan kapanır).
- **C** karakter, **I** çanta, **J** defter, **M** harita, **B** ansiklopedi, **R** dinlenme, **L** günlüğü büyüt, **G** DM masası, **O** macera tahtası, **X** bir şey dene, **H** birlikte.
- **Enter**: sohbet. **Alt**: bütün adları göster. **F**: karakterine git. **Esc**: vazgeç, kapat ya da menüyü aç.
- **Ayarlar > Arayüz**: ekran öğelerinin boyutu, karakter adları, günlüğün uzunluğu, uçan sayılar.

## DM için kısa yol

- **Taç** simgesi (G) DM masasıdır: Savaş, Yaratıklar, Sahneler, Anlatı, Üret, Atölye, Ayarlar.
- **Sahneler > Yeni harita**: 39 haritalık galeri. Her seçişte yerleşimin bir kısmı yeniden kurulur; "Haritayı düzenle" ile zemin, nesne ve yüksekliği, "Doku teması" ile havasını değiştir.
- **Üret**: partiye göre karşılaşma, pusu, ganimet, kişi, söylenti, hazır konuşmalar.
- **Dünya haritası** (üstteki küre simgesi ya da M): yer ekle, sahneye bağla, partiyi yola çıkar. Takvim yolculuk ve dinlenmeyle ilerler.
- Hazır maceralar: Külgeçit'in Çanı (1-3), Ak Geyik'in Yemini (2-4), Batık Fener (4-6).
- Yeni harita hazırlarken oyuncular eski sahnede kalır. Hazır olunca "Geç" de.
- Jetona sağ tık: hasar, etki, gizle, elle yönet, ışınla. Ctrl+Z ya da "Geri al": son hamleyi geri alır.
- Ayrı bir DM istemiyorsanız masayı kuran da karakter yaratabilir. Düşmanları yapay zekâ oynar.

## Görünüm

Karakterler çizgi roman havasında: gerçek vücut oranları, yüz hatları, kumaş kıvrımları, mürekkep çizgileri ve sert gölgeler. Karakter yaratırken beden, saç, sakal ve göz renginin yanında yüz izi ya da boyası, kumaş deseni, pelerin ve kalkan arması, taşınan eşyalar seçilir. Yaralanan kahramanın üstü başı kana bulanır, dinlenince temizlenir.

Açık havadaki haritalar ufka kadar sürer: tarlalar, köyler, ormanlar, dağlar, gökyüzü. Evlerin çatısı vardır; içeri girince, imleçle üstüne gelince ya da kameranın önünü kapatınca açılır (Ayarlar > Görüntü'den kapanır). Kapalı yerler açık bir kitabın sayfasından yükselir. Henüz görmediğiniz yerler boş parşömen, gördüğünüz ama şu an uzağında olduğunuz yerler mürekkep çizim olarak kalır. Oyun, bilgisayarın hızına göre çözünürlüğü kendi ayarlar; yine de yavaşsa Ayarlar'dan görüntü kalitesini "Düşük" yap ve sayfayı yenile.

## Kendi içeriğini eklemek

**Kod yazmadan:** DM > Atölye. Yaratık, eşya ve büyü yarat; kaydettiğin an oyunda. "Paket olarak kaydet" hepsini ve açık haritayı tek dosyaya koyar.

**Her odada olsun:** `icerik` klasörüne bir `.json` koy ve oyunu yeniden başlat. `icerik/ORNEK.json` dosyasını kopyalayıp adını değiştirerek başla (ORNEK ile başlayanlar yüklenmez). Klasörden yalnızca yaratık, eşya ve büyü okunur; haritaları "Paket yükle" ile al.

**Kodla:**
| Ne | Nerede |
|---|---|
| Harita üreteci | `shared/maps.js` içinde `GEN` ve `GENI`; küçük resim `public/assets/maps/ad.webp` |
| Yeni nesne | `shared/rules.js` içinde `O2` kaydı, model `public/js/props.js` |
| Tıklanabilir nesne | `shared/rules.js` içinde `USE`, davranış `server/room.js` içinde `useThing` |
| Doku teması | `public/js/land.js` içinde `THEME` |
| Büyü, hüner, yol, eşya, tarif, yaratık | `shared/extra.js` |
| Macera | `shared/maps.js` içinde `ADV` |
| Hikâye Örücü kartları, sahne türleri, olaylar, iskeletler | `shared/story.js`, davranış `server/story.js`, ekranı `public/js/weave.js` |
| Silaha göre duruş ve hamle | `public/js/models.js` içinde `STY`; oynatıcı `public/js/hareket.js` |
| Rol hareketleri (Rol sekmesi) | `shared/emote.js` |
| İtibar, sonuçlar, merak noktaları, yol olayları, nişanlar, gizli amaçlar, ikili hamleler | `shared/dunya.js`, davranış `server/dunya.js`, ekranı `public/js/dunya.js` |
| Yüz boyası, desen, arma, taşınan eşya | `shared/sus.js`, çizimi `public/js/susle.js` |
| Çevre arazi, çatı, duvar ve zemin süsü | `public/js/diyar.js`; hayvanlar `public/js/hayat.js` |
| Konuşma rolleri | `shared/talk.js` içinde `ROLES` |
| Alt ırk, huy, dil, takı yeri | `shared/extra.js` |
| Silah aksiyonu, yüzey, birikim, özüt, ok, yeni yol, zorluk, ansiklopedi metni | `shared/deep.js`, davranış `server/deep.js` |
| Hazırlık, görev, tecrübe akışı | `server/plan.js`, ekranı `public/js/board.js` |

## Kurallar ve bilinçli farklar

- Düşman seni görünce savaş kendiliğinden başlar; gizlenen kahraman burnunun dibine girene kadar fark edilmez. DM kapatabilir.
- 1-20. seviye, 12 sınıf, sınıf başına dört yol, 38 hüner, 0-9. seviye 200'ü aşkın büyü. D&D'deki büyülerin tümü yok.
- Hazırlık, tutma, araştırma ve çağırma büyüleri var. Hazırlık yalnızca silah saldırısı içindir.
- İksir içmek, itmek ve zıplamak bonus aksiyon. Yardım, düşen dostu 1 canla kaldırır (Ayarlar'dan kapanır).
- Kısa dinlenme canın yarısını verir. Yüksekten yapılan menzilli saldırı +2, alçaktan -2 (kapanır).
- Yolunu (alt sınıfını) savaş dışında karakter sayfasından değiştirebilirsin.
- Çiçek, mantar, cevher ve kristale tıklayıp malzeme topla, Çanta > Zanaat ile eşya yap. Savaştan sonra yenilen yaratıklara tıklayıp üstlerini ara. Toplar ve balistalar savaşta ateşlenir, patlayıcı fıçılar ateşle patlar.

## Lisans ve kaynaklar

This work includes material from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC, available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License, https://creativecommons.org/licenses/by/4.0/legalcode.

- Karakterlerin vücut anatomisi: MakeHuman, CC0 (makehumancommunity.org). Yüzler, kıyafetler, zırhlar, silahlar, canavarlar, harita ve ağaçlar bu oyun için kodla üretildi.
- Hareketler: Mesh2Motion, CC0 (mesh2motion.org) ve CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, NSF EIA-0196217 desteğiyle; BVH dönüşümü Bruce Hahne)
- Sandık gibi birkaç eşya modeli: KayKit, Kay Lousberg, CC0
- Simgeler: game-icons.net katkıcıları, CC BY 3.0
- three.js ve ws: MIT. Almendra ve Alegreya yazı tipleri: SIL OFL 1.1
