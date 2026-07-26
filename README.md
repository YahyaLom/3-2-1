# TakımBilme

Türkiye'de arkadaş grupları arasında oynanan oyunun dijital hakemi.

**3-2-1!** Ekranda iki şart çıkar — iki kulüp, ya da bir ülke ve bir kulüp.
Herkes ikisini birden sağlayan futbolcuyu bulmaya çalışır. Mikrofona söylersin,
yapay zekâ Google'da arayıp doğrular.

Ekran odanın ortasında durur: hem zarı atar (rastgele eşleşme), hem geri sayımı
yapar, hem de "bu oyuncu orada oynadı mı?" tartışmasını kaynak göstererek bitirir.

## Başlangıç

```bash
npm install
npm run dev
```

Sonra <http://localhost:3000>.

### Gemini anahtarı (ücretsiz)

Yapay zekâ doğrulaması için kendi Gemini anahtarını girmen gerekiyor
(**BYOK** — anahtar sunucuda değil, yalnızca senin tarayıcında saklanır).

1. [Google AI Studio](https://aistudio.google.com/app/apikey)'ya gir — ücretsiz, kredi kartı istemez.
2. "Create API key" ile `AIza...` ile başlayan anahtarı al.
3. Oyunda **⚙️ Ayarlar** → anahtarı yapıştır → **Bağlantıyı test et**.

Test **iki ayrı soruyu ayrı ayrı** cevaplar: (1) anahtar ve model çalışıyor mu,
(2) Google araması çalışıyor mu. Bu ayrım önemli — ikisi bağımsız olarak
başarısız olabiliyor.

> **Anahtarsız da oynanır.** Rastgele eşleşme, geri sayım, süre ve skor tablosu
> çalışır; doğru/yanlış kararını masadakiler verir.

## Neden Gemini 2.5 Flash?

Bu üç kısıt uygulamanın mimarisini belirliyor:

1. **Ücretsiz katmanda Google Search grounding yalnızca `gemini-2.5-flash` ve
   `gemini-2.5-flash-lite`'ta var.** Gemini 3.x hattında ücretsiz katmanda kapalı.
2. Grounding olmadan Gemini futbolcu kariyerlerini — özellikle kiralık ve altyapı
   dönemlerini — **uyduruyor**. Bu oyunun tek işi doğru hakemlik yapmak olduğu için
   grounding pazarlık konusu değil.
3. Grounding'in **modelden ayrı** bir kotası var (ücretsiz katmanda günde 500)
   ve bazı projelerde hiç açık değil.

Bu yüzden ayarlardaki model listesi güce göre değil **arama yeteneğine** göre
sıralanır ve grounding'i olmayan modeller uyarı rozetiyle işaretlenir.

### "Kota doldu" hatası alıyorsanız

Büyük ihtimalle tükenen **modelin kotası değil, aramanın kotası**. Uygulama
bunu artık kendi başına yönetiyor:

- Model ücretsiz katmanda arama yapamıyorsa **arama hiç denenmez** — model
  doğrudan cevaplar, sonuç "doğrulanmadı" diye işaretlenir.
- Arama denenip reddedilirse (kota / kapalı) istek düşürülmez — aramasız
  cevaba geçilir ve sebebi ekranda yazar.
- **Ayarlar → İnternet araması → Kapalı** ile aramayı tamamen kapatabilirsiniz.
  Oyun tam hızda çalışmaya devam eder; yalnızca cevaplar kaynakla doğrulanmaz.

Gerçekten modelin kotası dolduysa hata mesajı bunu söyler ve model değiştirmeyi
önerir (Gemini'de her modelin kotası ayrıdır).

## Oyun kuralları (ayarlanabilir)

| Ayar | Seçenekler |
|---|---|
| Oyun tipi | **Klasik** (skorlu, süreli) · **Hızlı** (skorsuz, süresiz) |
| Zorluk | Kolay (44 takım) · Orta (146) · Zor (329) · **Özel** |
| Eşleşme | Takım–Takım · Ülke–Takım · Karışık |
| Mikrofon | Basılı tut · **Sürekli açık** |
| Tur süresi | 30 / 60 / 90 sn · süresiz |
| Ülke kuralı | Milli takımda oynamış olmalı **veya** vatandaşlık da sayılır |

### Özel havuz

Zorluk yerine **Özel**'i seçip tam olarak hangi liglerin, hangi takımların ve
hangi ülkelerin havuzda olacağını belirleyebilirsiniz. 329 takım ülke → lig
altında gruplanmış: bir ligi tek tıkla tamamen alır, sonra içinden tek tek
çıkarırsınız. Arama kutusu ve "hazır seç" (Kolay/Orta/Zor'u yükleyip üstünde
oynama) kısayolları var.

Dar havuzlarda "aynı ligden iki takım çıkmasın" kuralı kademeli olarak
gevşetilir — sadece Süper Lig'i seçtiyseniz oyun kilitlenmez, Süper Lig
takımlarını birbiriyle eşleştirir. Havuz hiç eşleşme veremiyorsa kurulum
ekranı bunu oyun başlamadan söyler.

### Hızlı oyun

Takım ismi, puan ve süre yok. Eşleşme çıkar → tahminler yapılır → sonuç
görünür → **Sonraki eşleşme**. Skor tutmadan arka arkaya oynamak için.

### Turu ne bitirir?

**Yanlış cevap turu BİTİRMEZ.** Bu, oyunun akışının temeli: bir isim tutmazsa
ikinci, üçüncü isim denenir. Doğrulama arka planda dönerken oyun devam eder,
denenen isimler gerekçeleriyle ekranda birikir (✅ / ❌ / 🤔).

Turu yalnızca şunlar bitirir:

| Olay | Sonuç |
|---|---|
| **Doğru cevap** | Tur kapanır, bekleyen tahminler düşer |
| Süre dolması | Tur kapanır (klasik modda) |
| **Pes ettik, cevapları göster** | Ortak oyuncular listelenir |
| **Turu bitir** | Elle kapatma — klasik modda puanlama ekranına geçer |
| **Bu eşleşmeyi atla** | Puan yok, doğrudan yeni eşleşme |
| **Oyunu bitir** | Kurulum ekranına dönülür |

### Sürekli mikrofon

**Mikrofon → Sürekli açık** seçilirse tur başlar başlamaz mikrofon açılır ve
tur boyunca açık kalır. Söylenen her isim yakalanıp sıraya girer:

- İlk duyulan önce doğrulanır, **doğrulama sürerken dinleme kesilmez** —
  kimse konuşmayı bırakmak zorunda değil.
- İstekler **sırayla** gönderilir; aynı anda birden fazla sorgu atılmaz, böylece
  ücretsiz katman kotası boşa gitmez.
- Aynı isim bir turda tekrar duyulursa yeniden sorulmaz.

Basılı-tut modunda da aynı kurallar geçerli; tek fark, dinlemenin ne zaman
başlayıp biteceğine sizin karar vermeniz.

**"Oynamış" sayılma şartı:** A takımında resmi maç, kiralık dönem **ve altyapı**
— üçü de geçerli. Yapay zekâ her dönem için hangisi olduğunu rozetle gösterir,
böylece "sadece altyapıda oynamış" bir cevabı kabul ederken ne kabul ettiğinizi
bilirsiniz.

**Yapay zekâ hakemdir, hâkim değil.** Turu kendi başına puanlamaz: sonucu ve
kaynaklarını gösterir, puanı siz verirsiniz. Sonuç üç değerlidir —
✅ doğru / ❌ yanlış / 🤔 emin değilim. Üçüncüsü kasıtlı: model bilmiyorsa
uydurmak yerine bunu söyler.

## Mikrofon

Üç katman, hiçbiri kilitlenmez:

1. **Web Speech API** — bedava, anlık. Beş alternatifin hepsi yapay zekâya
   gönderilir; Türkçe konuşmadan çıkan yabancı isim çoğu zaman 1. sırada değil
   3. sıradadır ("Zlatan Ibrahimović" → "Salatan İbrahimoviç").
2. **Gemini ses girişi** — yalnızca tarayıcı dikte edemiyorsa (iPhone Safari)
   otomatik devreye girer.
3. **Elle yazma** — her zaman görünür.

## Komutlar

```bash
npm run dev      # geliştirme sunucusu
npm run build    # üretim derlemesi
npm run lint     # ESLint
npm run verify   # veri havuzu + eşleştirme kurallarını sınar
```

`npm run verify` takım/ülke id'lerinin benzersizliğini, bayrak kodlarının
çözülebilirliğini ve her zorlukta 3000 çekilişte eşleştirme kurallarının
(aynı lig yasağı, ülkenin kendi takımı yasağı, tekrar engeli) tuttuğunu
doğrular.

## Notlar

- **Bayraklar:** Windows ülke bayrağı emojilerini render etmiyor. Uygulama bunu
  çalışma zamanında ölçüp desteklenmeyen platformlarda ülke kodu rozetine
  (`TR`, `ENG`) düşer; telefonlarda gerçek bayraklar görünür.
- **Takım havuzu** statik (`lib/data/`) — dış API yok. Doğruluk zaten Gemini +
  Google Search katmanında sağlanıyor.
