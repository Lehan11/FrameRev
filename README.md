# FrameRev & WatchRoom

Mete tarafından YBS215 web tasarımı projesi için geliştirilen film keşfetme, inceleme ve birlikte fragman izleme sitesi.

## Projenin amacı

FrameRev, ziyaretçilerin filmlerin konularını, türlerini, gösterim tarihlerini, yönetmenlerini ve oyuncularını öğrenmesini sağlar. Örnek incelemeler, izleyicilere büyük olayları açıklamadan film hakkında fikir verir. WatchRoom, YouTube videolarını bir oda içinde birlikte izleme ve sohbet etme bölümüdür.

## Sayfalar

| Dosya | İçerik |
|---|---|
| `index.html` | Seçili filmler ve ana sayfa |
| `movies.html` | Film koleksiyonu |
| `interstellar.html` | Interstellar bilgileri ve örnek inceleme |
| `inception.html` | Inception bilgileri ve örnek inceleme |
| `truman-show.html` | The Truman Show bilgileri ve örnek inceleme |
| `about.html` | Proje ve geliştirici hakkında bilgi |
| `watchroom/watchroom.html` | Fragman önizlemesi, ortak izleme odası, kullanıcı listesi ve sohbet |

Ana sayfadaki, koleksiyondaki ve detay sayfalarındaki **Watch trailer** bağlantıları ilgili fragmanı WatchRoom'da açar. Fragman tek başına izlenebilir veya önceden seçili video ile oda oluşturulabilir.

## Kullanılan teknolojiler

- HTML5: sayfa içeriği, bağlantılar ve formlar.
- CSS: midnight blue renk paleti, kartlar ve farklı ekran boyutlarına uyumlu düzen.
- JavaScript: YouTube oynatıcı kontrolü, form işlemleri ve canlı oda görünümü.
- Node.js: statik dosyaları ve oda API'sini sunan sunucu.
- YouTube IFrame Player API: videoların doğrudan YouTube'dan oynatılması; bu kullanımda YouTube API anahtarı gerekmez.
- Server-Sent Events (SSE): oda durumunun ve mesajların sunucudan tarayıcılara aktarılması.
- ngrok (isteğe bağlı): yerel sunucuyu geçici olarak internetten erişilebilir yapma.

## Yerelde çalıştırma

Node.js **20 veya üzerini** kurup komut satırından erişilebilir olduğundan emin ol. Projenin harici npm bağımlılığı yoktur.

```sh
npm start
```

Tarayıcıda `http://localhost:3000` adresini aç. Alternatif olarak Windows'ta `start-watchroom.cmd` çalıştırılabilir. HTML dosyasına çift tıklamak oda sunucusunu başlatmaz.

## Oda kullanımı

1. WatchRoom'a gir; adını ve bir YouTube video bağlantısını yaz.
2. **Oda oluştur** düğmesine bas.
3. Oda bağlantısını arkadaşlarınla paylaş. Aynı bilgisayarda test için farklı tarayıcı veya gizli pencere kullan.
4. Her katılımcı **İzlemeye katıl** düğmesine basarak oynatıcıyı etkinleştirir.
5. Oda sahibi videoyu YouTube oynatıcısından veya ortak kontrol panelinden yönetir. Diğer katılımcılar bu oynatma durumunu takip eder.
6. Kullanıcı listesinde oda sahibi ve bağlantı durumu görünür. Sohbet kutusunda Enter mesaj gönderir; Shift+Enter yeni satır ekler.

## Birlikte izleme nasıl çalışır?

Her katılımcı videoyu doğrudan YouTube'dan alır; video dosyası FrameRev sunucusundan aktarılmaz. Sunucu odanın video kimliğini, oynatma durumunu, konumunu ve durumun güncellendiği zamanı tutar.

Oda sahibinin komutları HTTP POST ile sunucuya gönderilir. Sunucu kimlik doğrulaması yapar ve oynatma komutlarını yalnızca oda sahibinden kabul eder. SSE bağlantısıyla tüm katılımcılara güncel durum gönderilir; ayrıca iki saniyede bir güncelleme yapılır. Tarayıcılar oynatma konumlarını kontrol ederek sapmaları düzeltir. Ağ gecikmesi, reklamlar, video yüklenmesi ve arka plana alınmış sekmeler geçici farklara yol açabilir; kare hassasiyetinde eşitleme garantisi yoktur.

Sunucu odaları ve sohbet geçmişini **bellekte** tutar. Veritabanı yoktur. Yeniden başlatma bütün odaları ve mesajları siler. Bir saat bağlantısız kalan odalar temizlenir.

## Kullanıcı listesi ve sohbet

Kullanıcı adı, oda sahibi/izleyici rolü ve bağlantı durumu gösterilir. Sohbet mesajlarının gönderen adı sunucudaki üyelikten alınır; istemcinin farklı bir ad göndermesi kimliği değiştirmez. Mesajlar HTML olarak çalıştırılmadan metin olarak gösterilir.

- Mesaj başına en fazla 500 karakter.
- Oda başına son 100 mesaj saklanır.
- Çok hızlı mesaj gönderimi sınırlandırılır.
- Oda bağlantısını bilen kişiler katılabilir; ayrı hesap veya parola sistemi yoktur.

## Tek panelden geçici internet yayını

1. Resmî ngrok Windows aracını indirip `tools/ngrok.exe` konumuna yerleştir. `tools` klasörü Git'e dahil değildir.
2. `ONLINE-BASLAT.cmd` dosyasını çalıştır.
3. İlk kullanımda kendi ngrok authtoken değerini gizli alana gir. Başlatıcı anahtarı proje dışında, Windows hesabına bağlı şifreli dosyada saklar: `%USERPROFILE%\Documents\Codex\FrameRev-Local\ngrok-token.txt`.
4. Başlatıcı yerel sunucuyu ve tüneli açar veya mevcut uygun süreçleri kullanır. Dış erişimi kontrol ettikten sonra siteyi tarayıcıda açar.
5. Genel HTTPS adresinden oda oluşturup oda bağlantısını paylaş. `localhost` adresi arkadaşının bilgisayarında senin sunucunu göstermez.

Panel ve bilgisayar açık kalmalıdır. Ctrl+C, başlatıcının kendisinin açtığı süreçleri durdurur. Önceden ayrı açılmış süreçler kendi pencerelerinden kapatılır. `share-watchroom.cmd` aynı başlatıcıya yönlenir. Ngrok anahtarı, şifreli anahtar dosyası ve ngrok uygulaması repoda bulunmaz.

## GitHub ve yayınlama

Bu repo kaynak kodu saklar. GitHub'a yüklemek Node.js sunucusunu kendiliğinden çalıştırmaz. GitHub Pages, FrameRev'in statik sayfalarını ve fragman önizlemelerini sunabilir; ortak izleme ve sohbet için ayrıca çalışan Node.js sunucusu gerekir. Mevcut oda istemcisi ve API aynı adreste çalışacak şekilde hazırlanmıştır. Pages ile ayrı sunucu kullanımı için ek yapılandırma gerekir.

## Testler

```sh
npm test
```

Testler YouTube bağlantılarının doğrulanmasını, oda sahibinin oynatmasını eski durumun durdurmamasını, oynatıcı eşitlemesini, oda yetkilerini, HTTP/SSE iletişimini, sohbet doğrulamasını ve mesaj geçmişini kontrol eder. Gerçek YouTube görüntü/ses oynatımı ayrıca tarayıcıda test edilmelidir.

## Sınırlar ve kaynaklar

Bu bir öğrenci projesidir. En fazla 100 oda ve oda başına 20 üye sınırı vardır. Canlı yayınlar, kalıcı hesaplar, otomatik oda sahibi değişimi ve kalıcı sohbet geçmişi bu sürüme dahil değildir. YouTube'da yerleştirmeye kapalı veya erişimi kısıtlı videolar oynatılamayabilir.

Film bilgileri, afişler ve fragman bağlantıları için `SOURCES.txt` dosyasına bak. Film incelemeleri örnek metindir; kullanıcıların gönderdiği incelemeler veya gerçek izleyici puanları değildir.
