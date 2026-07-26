/**
 * İsim normalizasyonu — SADECE arayüz tarafı içindir.
 *
 * "Bu isim bu turda zaten söylendi mi?" gibi sorulara cevap verir.
 * DOĞRULUK KARARI ASLA buraya bırakılmaz; o Gemini'nin işi. Burada yapılan
 * kaba benzerlik ölçümüdür, futbolcu kimliği tespiti değil.
 */

const TR_LOWER: Record<string, string> = { I: "ı", İ: "i" };

/**
 * Türkçe'ye duyarlı küçük harf.
 * Düz `toLowerCase()` "İSTANBUL" → "i̇stanbul" gibi bozuk çıktı üretir ve
 * "Işık" → "ışık" yerine "isik" olur. Bu fonksiyon her yerde tercih edilmeli.
 */
export function trLower(value: string): string {
  return value.replace(/[Iİ]/g, (c) => TR_LOWER[c]).toLocaleLowerCase("tr");
}

/** Aksanları ve noktalama işaretlerini atarak karşılaştırılabilir hale getirir. */
export function normalizeName(value: string): string {
  return trLower(value)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ıİ]/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ş/g, "s")
    .replace(/ç/g, "c")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);

  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = curr;
  }
  return prev[b.length];
}

/**
 * İki ismin "aynı kişiyi kastediyor olabilecek kadar" yakın olup olmadığı.
 * Eşik uzunluğa göre esner: kısa isimlerde tek harf farkı bile önemlidir.
 */
export function isSameName(a: string, b: string): boolean {
  const x = normalizeName(a);
  const y = normalizeName(b);
  if (!x || !y) return false;
  if (x === y) return true;

  const maxLen = Math.max(x.length, y.length);
  const tolerance = maxLen <= 6 ? 1 : maxLen <= 12 ? 2 : 3;
  return levenshtein(x, y) <= tolerance;
}

/** Bu tahmin, verilen listedekilerden biriyle aynı mı? */
export function alreadyGuessed(name: string, previous: readonly string[]): boolean {
  return previous.some((p) => isSameName(name, p));
}
