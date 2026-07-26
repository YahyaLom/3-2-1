<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# TakımBilme

Sesli futbolcu tahmin oyunu. Ekran hakem + zar görevi görür: rastgele takım/ülke eşleşmesi üretir,
3-2-1 geri sayımı yapar, mikrofona söylenen futbolcu ismini Gemini + Google Search ile doğrular.

## Mimarinin can damarı: Gemini grounding kısıtı

Bu üç kısıt tüm AI tasarımını belirliyor — değiştirmeden önce iyi düşün:

1. **Ücretsiz katmanda Google Search grounding sadece `gemini-2.5-flash` ve `gemini-2.5-flash-lite`'ta
   var.** Gemini 3.x hattında ücretsiz katmanda kapalı. Grounding olmadan Gemini futbolcu
   kariyerlerini uydurur — bu oyunun tek işi doğru hakemlik yapmak, dolayısıyla model 2.5 hattına kilitli.
2. **Grounding + JSON şeması aynı çağrıda birleşmiyor** (bu kombinasyon Gemini 3 Preview'a özel).
   Bu yüzden `api/verify` iki aşamalı: Aşama A grounded `generateText` + prompt'ta tarif edilmiş JSON
   (`makeRepair` ile ayıklanır, hızlı yol), parse başarısız olursa Aşama B şemalı `generateObject`.
3. **Grounding'in modelden AYRI bir kotası var** (ücretsiz katmanda günde 500) ve bazı
   projelerde hiç açık değil. Bu yüzden `runGrounded` aramayı hiç denemeden atlayabilir
   (model desteklemiyorsa ya da kullanıcı kapattıysa) ve arama 400/429 ile reddedilirse
   isteği düşürmek yerine **aramasız cevaba düşer**. Arama uğruna oyunu durdurmak yanlış:
   doğrulanmamış ama işaretlenmiş bir cevap, hiç cevap vermemekten iyidir.

`lib/llm/rank.ts` bu yüzden emsalAi'daki halinden farklı: sıralamayı model gücü değil
**grounding yeteneği** belirler.

## Kurallar

- **BYOK** — API anahtarı asla env'de tutulmaz. `localStorage`'dan gelir, her istekte gövdede taşınır.
- **API route'lar her zaman HTTP 200 döner**; hata gövdede `{ ok: false, errorInfo }` olarak taşınır.
  Böylece istemci ağ hatasıyla sağlayıcı hatasını karıştırmaz.
- **`maxOutputTokens` Gemini'ye asla verilmez** — 2.5'in thinking token'ları aynı bütçeden düşüyor,
  limit koyulursa model düşünürken bütçeyi bitirip boş cevap döner. `outputTokenLimit()` Google için
  `undefined` döndürür.
- **Türkçe küçük harf `toLocaleLowerCase("tr")` ile yapılır** — düz `toLowerCase()` `İ`/`I`'yı bozar.
- **AI hakem, hakim değil.** AI turu kendi başına puanlamaz; sonucu ve kanıtını gösterir,
  son söz kullanıcıda ("Kabul et / Reddet"). Sonuç üçlüdür: `evet` / `hayir` / `belirsiz`.
- **Google şema kısıtı:** `z.union` ve `z.record` reddediliyor (OpenAPI 3.0 alt kümesi).
  Şemaları düz tut: max 2 derinlik, dizi-içinde-dizi yok, her alanda `.describe()`.
- Arayüz ve tüm kullanıcıya görünen metinler **Türkçe**.
- **Eşleşme çekimi reducer'ın DIŞINDA.** `Math.random()` reducer'ı saf olmaktan
  çıkarır ve React'in geliştirme modundaki çift çağrısında iki farklı eşleşme üretir.
- **Eşleştirme kuralları kademeli gevşetilir** (`lib/game/pairing.ts`). Özel havuzda
  kullanıcı tek bir lig seçebiliyor; "aynı lig yasak" kuralına katı davranmak oyunu
  kilitler. Rastgele denemeler tutmazsa geçerli eşleşmeler sayılıp içinden seçilir;
  hiç yoksa `null` döner ve kurulum ekranı bunu oyun başlamadan söyler.
- **Doğrulamalar SIRAYLA yapılır** (`app/page.tsx`, tek kuyruk — yazı ve ses birlikte).
  Aynı anda birden fazla sorgu atmak hem ücretsiz katman kotasını yakar hem sırayı
  karıştırır. Aynı isim bir turda iki kez sorulmaz.
- **YANLIŞ CEVAP TURU KAPATMAZ.** Turu yalnızca doğru cevap, süre dolması ya da
  kullanıcının elle verdiği karar (pes et / turu bitir / atla / oyunu bitir) kapatır.
  Bu yüzden `Phase` içinde bloklayan bir "checking" fazı YOK: doğrulama arka planda
  döner, tur açık kalır ve ikinci, üçüncü tahmin denenebilir.
