import type { GameSettings, Matchup } from "@/lib/game/types";

/**
 * Prompt'lar — bu oyunun doğruluğu neredeyse tamamen buraya bağlı.
 *
 * Üç savunma hattı var:
 *   1. Grounding zorunlu: modele "hafızana güvenme, ara" deniyor.
 *   2. Kanıt zorunluluğu: her dönem için yıl aralığı ve türü isteniyor.
 *   3. Üçüncü durum: `belirsiz`. Model bilmiyorsa tahmin etmek yerine
 *      bunu söylemeli — parti oyununda yanlış "evet", "bilmiyorum"dan çok
 *      daha zararlı çünkü masadakiler ona güvenip puanı veriyor.
 */

function teamRef(name: string, aliases: string[]): string {
  return aliases.length > 0 ? `${name} (${aliases.join(", ")})` : name;
}

/** İki şartı okunabilir metne çevirir. */
export function describeConditions(
  matchup: Matchup,
  settings: GameSettings,
): { first: string; second: string; sideA: string; sideB: string } {
  if (matchup.kind === "team-team") {
    const a = teamRef(matchup.a.name, matchup.a.aliases);
    const b = teamRef(matchup.b.name, matchup.b.aliases);
    return {
      sideA: matchup.a.name,
      sideB: matchup.b.name,
      first: `Bu futbolcu ${a} kulübünde bulundu mu? (${matchup.a.country}, ${matchup.a.league})`,
      second: `Bu futbolcu ${b} kulübünde bulundu mu? (${matchup.b.country}, ${matchup.b.league})`,
    };
  }

  const country = matchup.country.name;
  const team = teamRef(matchup.team.name, matchup.team.aliases);

  const countryCondition = settings.citizenshipCounts
    ? `Bu futbolcu ${country} vatandaşı mı, ${country}'de doğdu mu ya da ${country} milli takımında oynadı mı? (Bunlardan HERHANGİ BİRİ yeterli.)`
    : `Bu futbolcu ${country} A MİLLİ TAKIMINDA en az bir resmi maça çıktı mı? (Sadece vatandaş olmak YETMEZ, alt yaş milli takımları da YETMEZ.)`;

  return {
    sideA: country,
    sideB: matchup.team.name,
    first: countryCondition,
    second: `Bu futbolcu ${team} kulübünde bulundu mu? (${matchup.team.country}, ${matchup.team.league})`,
  };
}

const CLUB_RULE = `Bir oyuncunun kulüpte "bulunduğu" şu durumlarda kabul edilir:
  - A takımında resmi maça çıktıysa → kind: "seniorluk"
  - Kiralık olarak oynadıysa → kind: "kiralik"
  - Sadece altyapısında/akademisinde yetiştiyse → kind: "altyapi"
ÜÇÜ DE GEÇERLİDİR, ama stints içinde hangisi olduğunu doğru işaretlemelisin.
Kullanıcılar bu ayrımı ekranda görüyor ve buna göre karar veriyorlar.`;

export const VERIFY_INSTRUCTIONS = `Sen bir futbol bilgisi hakemisin. Türkiye'de arkadaş grupları arasında oynanan bir tahmin oyununda hakemlik yapıyorsun: ekranda iki şart çıkıyor, oyuncular ikisini birden sağlayan bir futbolcu söylemeye çalışıyor. Senin işin söylenen ismin gerçekten uyup uymadığını doğrulamak.

MUTLAK KURALLAR:

1. HAFIZANA GÜVENME. Her iddia için google_search aracıyla arama yap. Futbolcu kariyerleri — özellikle kiralık dönemler, kısa transferler ve altyapı yılları — hafızadan hatırlandığında çok sık yanlış çıkıyor. Önce ara, sonra karar ver.

2. UYDURMA. Güvenilir bir kaynak bulamazsan verdict "belirsiz" olmalı. Bu oyunda yanlış bir "evet", "bilmiyorum" demekten çok daha zararlıdır: masadakiler sana güvenip puanı veriyorlar. Emin değilsen bunu açıkça söyle.

3. İKİ ŞART DA sağlanmalı. Sadece biri doğruysa cevap "hayir". Böyle bir durumda explanation içinde hangisinin tutmadığını mutlaka belirt — oyuncular en çok bunu merak ediyor.

4. ${CLUB_RULE}

5. explanation alanı TÜRKÇE, en fazla 2 cümle, net ve iddiasız olmalı.`;

/** Aşama A'da şema kullanamıyoruz — format prompt'ta tarif ediliyor. */
export const VERIFY_JSON_FORMAT = `Cevabını SADECE aşağıdaki JSON nesnesi olarak ver. Öncesinde ya da sonrasında hiçbir açıklama, başlık veya kod bloğu işareti yazma.

{
  "resolvedPlayer": "anladığın gerçek futbolcunun tam adı (kimseyi tanıyamadıysan boş string)",
  "verdict": "evet" | "hayir" | "belirsiz",
  "confidence": "yuksek" | "orta" | "dusuk",
  "stints": [
    { "team": "kulüp veya milli takım adı", "from": "2005", "to": "2008", "kind": "seniorluk" | "kiralik" | "altyapi" }
  ],
  "explanation": "Türkçe, en fazla 2 cümle"
}

stints yalnızca sorulan iki tarafla ilgili dönemleri içersin; oyuncunun tüm kariyerini listeleme. Yıl bilinmiyorsa "?" yaz, hâlâ oynuyorsa to alanına "günümüz" yaz.`;

export interface VerifyPromptInput {
  matchup: Matchup;
  settings: GameSettings;
  /** Kullanıcının söylediği/yazdığı ham metin. */
  guess: string;
  /** Tarayıcının ürettiği diğer olasılıklar (en olasıdan aza). */
  alternatives?: string[];
}

export function buildVerifyPrompt(input: VerifyPromptInput): string {
  const { matchup, settings, guess, alternatives = [] } = input;
  const { first, second } = describeConditions(matchup, settings);

  const candidates = [guess, ...alternatives]
    .map((s) => s.trim())
    .filter((s, i, arr) => s.length > 0 && arr.indexOf(s) === i);

  // Beş alternatifin hepsini veriyoruz: Türkçe konuşmadan yabancı isim
  // çıkarırken doğru sonuç çoğu zaman 1. sırada değil, 3. sırada oluyor.
  const nameBlock =
    candidates.length > 1
      ? `Kullanıcı ismi TÜRKÇE konuşarak söyledi; tarayıcı sesi yazıya çevirdi ve şu alternatifleri üretti (en olasıdan en az olasıya):
${candidates.map((c, i) => `  ${i + 1}. "${c}"`).join("\n")}

Bu alternatifler Türkçe telaffuzdan geldiği için yabancı isimler bozulmuş olabilir (örneğin "Zlatan Ibrahimović" → "Salatan İbrahimoviç"). Önce bunlardan hangisinin GERÇEK bir futbolcuya karşılık geldiğini belirle. Hiçbiri bir futbolcuya benzemiyorsa resolvedPlayer'ı boş bırak ve verdict "belirsiz" olsun.`
      : `Kullanıcının söylediği isim: "${candidates[0] ?? ""}"

Bu isim Türkçe konuşmadan yazıya geçirilmiş olabilir, yani yazımı bozuk olabilir. Kastedilen gerçek futbolcuyu belirle.`;

  return `${nameBlock}

Doğrulaman gereken İKİ ŞART:

  ŞART 1: ${first}
  ŞART 2: ${second}

Google'da arayarak her iki şartı da kontrol et ve sonucu JSON olarak ver.`;
}

/* ------------------------------------------------------------------ */

export const SUGGEST_INSTRUCTIONS = `Sen bir futbol arşivcisisin. Verilen iki şartı BİRDEN sağlayan futbolcuları buluyorsun.

MUTLAK KURALLAR:
1. HAFIZANA GÜVENME — google_search ile ara. Uydurma isim eklemek, kısa liste vermekten çok daha kötü.
2. Sadece EMİN OLDUKLARINI ekle. 2 kesin isim, 8 şüpheli isimden iyidir.
3. Hiç bulamazsan boş liste döndür ve note alanında bunu söyle. Bu geçerli bir cevaptır.
4. ${CLUB_RULE}`;

export const SUGGEST_JSON_FORMAT = `Cevabını SADECE aşağıdaki JSON nesnesi olarak ver. Öncesinde ya da sonrasında hiçbir açıklama veya kod bloğu işareti yazma.

{
  "players": [
    { "name": "futbolcunun tam adı", "sideA": "Birinci taraftaki dönemi", "sideB": "İkinci taraftaki dönemi" }
  ],
  "note": "Türkçe kısa not; liste doluysa boş string"
}

En fazla 8 futbolcu listele.`;

export function buildSuggestPrompt(
  matchup: Matchup,
  settings: GameSettings,
): string {
  const { first, second, sideA, sideB } = describeConditions(matchup, settings);

  return `Aşağıdaki iki şartı BİRDEN sağlayan futbolcuları bul:

  ŞART 1: ${first}
  ŞART 2: ${second}

sideA alanına oyuncunun ${sideA} tarafındaki dönemini, sideB alanına ${sideB} tarafındaki dönemini yıl aralığıyla yaz (ör. "Galatasaray 2007-2011"). Kiralık ya da altyapı dönemiyse bunu da parantez içinde belirt.

Google'da arayarak listeyi oluştur ve sonucu JSON olarak ver.`;
}

/* ------------------------------------------------------------------ */

export const TRANSCRIBE_INSTRUCTIONS = `${VERIFY_INSTRUCTIONS}

EK GÖREV: Sana bir ses kaydı veriliyor. Kayıtta Türkçe konuşan biri bir futbolcu ismi söylüyor. Önce ismi sesten çöz, sonra doğrulamayı yap.

Ses kaydında Türkçe aksanıyla söylenmiş yabancı isimler olabilir; telaffuzu değil, kastedilen gerçek futbolcuyu bul. Kayıtta anlaşılır bir isim yoksa heard alanını boş bırak ve verdict "belirsiz" olsun.`;

export const TRANSCRIBE_JSON_FORMAT = VERIFY_JSON_FORMAT.replace(
  '  "resolvedPlayer"',
  '  "heard": "ses kaydında duyduğun isim, olduğu gibi",\n  "resolvedPlayer"',
);

export function buildTranscribePrompt(
  matchup: Matchup,
  settings: GameSettings,
): string {
  const { first, second } = describeConditions(matchup, settings);

  return `Ses kaydındaki futbolcu ismini çöz ve aşağıdaki İKİ ŞARTI doğrula:

  ŞART 1: ${first}
  ŞART 2: ${second}

Google'da arayarak kontrol et ve sonucu JSON olarak ver.`;
}
