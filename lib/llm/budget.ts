import "server-only";

/**
 * Canlı oynanan bir parti oyunu — 25 saniyeden uzun bekleme oyunu öldürür.
 * Süre dolduğunda istemci "AI cevap vermedi, siz karar verin" ekranına düşer.
 */
export const ISTEK_ZAMAN_ASIMI_MS = 25_000;

export function timeoutSignal(ms: number = ISTEK_ZAMAN_ASIMI_MS): AbortSignal {
  return AbortSignal.timeout(ms);
}

/**
 * Gemini'ye ASLA `maxOutputTokens` verilmez.
 *
 * Gemini 2.5'in "thinking" token'ları aynı çıktı bütçesinden düşüyor; limit
 * konulursa model düşünürken bütçeyi bitirip bomboş bir cevap döndürüyor.
 * Bu fonksiyon bilerek `undefined` döner — çağrı yerlerinde niyetin görünür
 * olması için var.
 */
export function outputTokenLimit(): number | undefined {
  return undefined;
}
