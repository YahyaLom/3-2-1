import { supportsFreeGrounding, type ModelInfo } from "./types";

/**
 * Model sıralaması — burası `emsalAi`'daki muadilinden BİLİNÇLİ olarak farklı.
 *
 * Genel amaçlı bir uygulamada en güçlü model (Pro, Gemini 3) en üste konur.
 * Burada bu yanlış olur: bu oyunun tek işi futbolcu kariyerlerini doğru
 * bilmek ve ücretsiz katmanda Google Search grounding'i SADECE 2.5 flash
 * hattında var. Grounding'i olmayan bir model, ne kadar güçlü olursa olsun,
 * transferleri uydurur. Dolayısıyla sıralamayı model gücü değil
 * DOĞRULAMA YETENEĞİ belirler.
 */

/** Metin üretmeyen modeller (gömme, görsel, ses, video). */
const NON_TEXT =
  /(embedding|aqa|imagen|veo|image-generation|tts|native-audio|live-|computer-use)/i;

function score(id: string): number {
  let s = 0;

  // En belirleyici etken: ücretsiz katmanda Google araması yapabiliyor mu?
  if (supportsFreeGrounding(id)) s += 1000;

  if (/^gemini-2\.5-flash-lite/.test(id)) s += 80;
  else if (/^gemini-2\.5-flash/.test(id)) s += 100; // dengeli varsayılan
  else if (/^gemini-3\./.test(id)) s += 40;
  else if (/^gemini-2\.5-pro/.test(id)) s += 30;
  else if (/^gemini-2\.0/.test(id)) s += 20;

  if (/preview/.test(id)) s -= 25;
  if (/-exp|experimental/.test(id)) s -= 60;
  if (/thinking/.test(id)) s -= 15; // parti oyunu için fazla yavaş

  return s;
}

export function filterUsableModels(models: ModelInfo[]): ModelInfo[] {
  return models.filter((m) => !NON_TEXT.test(m.id));
}

/** Puana göre sıralar ve ilk sıradakini `recommended` işaretler. */
export function rank(models: ModelInfo[]): ModelInfo[] {
  const sorted = [...models].sort((a, b) => {
    const diff = score(b.id) - score(a.id);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
  return sorted.map((m, i) => (i === 0 ? { ...m, recommended: true } : m));
}
