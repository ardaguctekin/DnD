# Zar ve Kül • Bulut sürümü

Canlı oyun için [Zar ve Kül](https://zar-ve-kul.ceyhunyenerr.workers.dev/) adresini açın. Geliştirme dallarındaki değişiklikler ana dala birleştirilip yayın tamamlanınca bu adreste görünür.

## Oynama ve yedekleme

- Windows sürümünde mevcut `BASLAT.bat` ve Node sunucusu çalışır. Yerel kayıtlar `saves` klasöründe kalır.
- Yayımlanan sürümde GM yeni masayı açarken özel masa açma anahtarını girer. Anahtar oyunculara dağıtılmaz. Oyuncular **Davet et** bağlantısıyla gelir. Oda kodunu bilenler yeni oyuncu olarak katılabilir.
- Aynı cihaz ve tarayıcı profilini kullanın. Kimlik anahtarları siteye ait tarayıcı depolamasında tutulur. Gizli sekme kapanırsa veya site verileri silinirse aynı kimlikle dönülemez. Başka bir DM, oyuncuya tekrar yetki ve karakter verebilir. Tek DM iseniz dışa aktardığınız yedeği saklayın.
- DM olarak hazırlıkta **Kayıtlar**, oyunda **Esc → Kampanya kayıtları** menüsünü açın. **Şimdi kaydet** ile oynarken kayıt alabilirsiniz. **Kaydet ve ana ekrana dön** seçeneği sunucu kaydı onayladıktan sonra masadan ayrılır. Diğer oyuncular oyuna devam edebilir.
- Daha sonra ana sayfada **Devam Et** seçeneğine basın. Aynı tarayıcı ve site adresinde daha önce girdiğiniz kampanyalar görünür. Ad, oda kodu, rol ve son kayıt zamanına göre masanızı seçin. Eski kayıtlarda tarih ilk yeni kayıttan sonra görünür.
- **Devam Et** sizi masanın en güncel durumuna bağlar. Son tamamlanan hamle otomatik kaydedilir. Her masa için tek bir elle kayıt ayrı tutulur. DM **Elle kaydedilen noktaya dön** seçeneğini onaylarsa tüm masa o noktaya döner. Önceki durum bir geri dönüş yuvasında saklanır.
- **Görsellerle birlikte yedek indir** seçeneği bir `.zk-backup` dosyası oluşturur. DM notları ve özel oyun içeriği bulunur. Giriş anahtarları ve görsel çerezleri dışarı verilmez. Yedeği özel tutun. Yalnız güvendiğiniz kendi dosyanızı açın.
- **Kayıt dosyasını içe aktar** için yeni bir masa açmak en güvenli seçimdir. Eski Windows kaydı için `saves/ODA.json` ve bu kayıtta kullanılan `saves/up` görsellerini aynı seçimde ekleyin. Gerekirse görselleri önce JSON dosyasının yanına kopyalayın. Tarayıcı eski giriş anahtarlarını yüklemeden önce ayıklar. Eski dosyaları silmeyin.
- Aktarım hedef masanın kimlik ve yetkilerini korur. Eşleşmeyen karakterler içe aktaran DM’ye atanır. Oyuncular katılınca karakterleri yeniden dağıtın. Geri yüklemede tüm istemciler yenilenir.
- Bir tur ortasında herkes ayrılırsa masa boşken yapay zekâ ilerlemez. Açık bir tepki sorusu ve yarım kalan animasyon gibi geçici işlemler yeniden yayın sonrasında birebir sürmez. Kalıcı sınır son tamamlanan komuttur. Zamanlı tur yeniden başladığında süre baştan sayılabilir.

## Teknik yapı

`cloud/worker.mjs`, beş haneli oda kodundan bir SQLite Durable Object seçer. Yeni masa ilk bağlantıda ayrılır. Oda başına tek komut sırası ve odanın mevcut rol filtreleri kullanılır. Oyuncu kimliği WebSocket eki ile uykudan sonra geri gelir. Sunucu WebSocket'i kapatırsa istemci elindeki anahtarla geri bağlanır. Oyun motoru, savaş HUD'ı ve görseller paylaşılır. Yeni menü yalnız bulut derlemesinde etkinleşir. Özel eşya ve büyü tanımları oda bağlamına göre ayrılır.

`cloud/storage.mjs` sürümlü durum verisini 512 KiB satırlar halinde tek işlemde kaydeder. Otomatik kayıt, manuel kayıt, son geri dönüş ve görseller ayrı alanlardadır. Bir veri yazımı tamamlanamazsa önceki işlem korunur. Yeni sürümlerde aynı Cloudflare hesabını, Worker adını, GameTable sınıfını, ROOMS bağlantısını ve ilk migration etiketini koruyun. Sınıf silmek, farklı ad alanına geçmek veya veritabanını temizlemek kayıplara neden olabilir. Veri biçimi değişirse eski sürümü okuyan göç kodunu ve uyumluluk testini aynı değişikliğe ekleyin.

### Kapasite ve sınırlar

- Uygulama bir durum dosyasını 8 MiB, tek yüklemeyi 9.000.000 bayt, toplam yüklenmiş görselleri oda başına 128 MiB ile sınırlar. Kullanılmayan yüklemeler de alana dahildir. Kalıcı geri alma geçmişi en fazla 25 adım ve yaklaşık 512 bin metin karakteridir. Büyük kayıtlarda daha az olabilir.
- Workers Free için günlük 100.000 dinamik istek, 10 ms Worker CPU ve 128 MB bellek sınırı vardır. Statik dosya istekleri ücretsizdir. Bir sürümde 20.000 dosya ve dosya başına 25 MiB sınırı derlemede kontrol edilir.
- SQLite Durable Objects Free günlük 100.000 istek birimi ve 13.000 GB-s çalışma süresi, 5 milyon satır okuma, 100.000 satır yazma sunar. Hesap başına 5 GB, tek nesne başına 1 GB saklama sınırı dikkate alınır. Gelen WebSocket mesajları istek hesabında 20’ye 1 sayılır. Bir hamle birden fazla satır yazabilir. Aynı hesaptaki başka projeler de kotayı tüketebilir.
- Bu sınırlar kesintisiz hizmet garantisi vermez. Kota tükenirse işlemler başarısız olabilir. Günlük kotalar UTC 00.00'da yenilenir. Depolama doluluğu kendiliğinden sıfırlanmaz. Ücretli plana geçmeyin. Bu kod abonelik satın almaz. Hesabın zaten ücretli olması veya sonradan ücretli yapılması halinde sıfır maliyet koşulu geçerli olmaz.
- Resmî belgeler [Workers](https://developers.cloudflare.com/workers/platform/limits/), [statik dosyalar](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Durable Objects ücretlendirme](https://developers.cloudflare.com/durable-objects/platform/pricing/), [depolama sınırları](https://developers.cloudflare.com/durable-objects/platform/limits/) ve [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

## Yerelde doğrulama

Bulut araçları için Node.js 24 kullanın. Windows oyununun kendi sunucusu Node.js 18 veya üzeriyle çalışmaya devam eder. Proje dizininde çalıştırın.

```sh
npm ci --no-fund --no-audit
npm run cloud:verify
```

Bu komut otomatik testleri, statik dosya derlemesini, Wrangler kuru çalıştırmasını ve workerd üzerinde gerçek WebSocket testini çalıştırır. Her test geçici konum kullanır. Cloudflare hesabı gerekmez. Tarayıcıda yerel bulut sürümünü denemek için `npm run cloud:dev` çalıştırın, terminalin verdiği adresi açın. Tarayıcıda ayrı kullanıcıları ayrı profillerle deneyin. Bu yerel adres başka bilgisayarlardan kalıcı erişim sağlamaz.

## Yayın öncesi kontrol

1. Repo yöneticisi yalnız bu proje için dal yazma ve iş akışı dosyası ekleme izinlerini kontrol eder. Yedek ve geliştirme dalı paylaşılır. Kaynak dal `cloudflare-hosting`, hedef `main` olarak incelenir. Birleştirme ve ilk yayın için proje sahibinin onayını bekleyin.
2. Ücretli plana bağlı olmayan, Workers **Free** hesabı ve ücretsiz workers.dev alt alanı kullanın. `zar-ve-kul` adında ilgisiz bir Worker varsa üzerine yazmayın. Bu hesabın önceki sahipliğini, ücretsiz planını ve kullanımını doğrulayın.
3. Onay sonrası GitHub Actions gizli değerleri olarak `CLOUDFLARE_ACCOUNT_ID`, sadece ilgili hesapta Workers Scripts düzenleme yetkili `CLOUDFLARE_API_TOKEN` ve en az 16 karakterli rastgele `ZK_ROOM_KEY` tanımlanır. Anahtarları sohbetle veya git ile paylaşmayın. Depo yazma yetkisini yalnız güvenilen geliştiricilere verin. GitHub'da ana dalı ve iş akışı değişikliklerini koruyun.
4. İlk yayına izin verildiğinde GitHub Actions depo değişkeni `ZK_FREE_DEPLOY` değerini `enabled` yapın. Bu anahtar planı Cloudflare API üzerinden sorgulamaz. Ücretsiz hesabın proje sahibi tarafından kontrol edildiğini ifade eder. Canlı yayın onayı yoksa boş bırakın. Ayrıca Workers Builds bağlantısı kurmayın.
5. Yalnız asıl herkese açık depodaki `main` gönderimi iş akışını tetikler. Standart Ubuntu çalıştırıcısında testler geçerse dağıtım yapılır. Test dalı yayın yapmaz. Yeni sürümde mevcut kullanıcılar gerekirse sayfayı yeniler. İş akışı kapatılırsa son yayınlanmış sürüm çalışmaya devam eder.
6. Gerçek yayından sonra workers.dev adresini dağıtım çıktısından alın. İki ağdan HTTPS, dört oyuncu ve bir GM, davet, savaş turu, elle kayıt, indirme, geri yükleme ve sonraki onaylı dağıtımda aynı masaya dönüşü kontrol edin. Cloudflare kullanımını gözden geçirin. Ardından adresi paylaşın.
