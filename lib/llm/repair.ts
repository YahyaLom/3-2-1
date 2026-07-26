import "server-only";
import type { RepairTextFunction } from "ai";

/**
 * Modelin ürettiği "JSON'a benzeyen" metni kurtarma katmanı.
 *
 * Bu dosya bu projede iki işe birden yarıyor:
 *  1. `makeRepair()` → `generateObject`'in `experimental_repairText` kancası (Aşama B).
 *  2. `parseLooseJson()` → Aşama A'nın grounded metnini ayrıştırma (HIZLI YOL).
 *
 * Aşama A'da JSON şeması kullanamıyoruz (grounding ile birleşmiyor), bu yüzden
 * formatı prompt'ta tarif edip çıktıyı burada ayıklıyoruz. Bu fonksiyonun
 * başarı oranı doğrudan oyunun hızını belirliyor: başarılıysa tek çağrı,
 * değilse ikinci bir model çağrısı gerekiyor.
 */

/** Düşünme blokları, kod çitleri ve baştaki/sondaki gevezelik. */
function stripNoise(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<\/?think>/gi, "")
    .replace(/```(?:json|JSON)?\s*/g, "")
    .replace(/```/g, "")
    .trim();
}

/**
 * İlk DENGELİ JSON nesnesini çıkarır.
 *
 * Basit bir `text.match(/\{.*\}/s)` işe yaramaz: açıklama metnindeki süslü
 * parantezler ve JSON string'lerinin içindeki `{`/`}` karakterleri sayımı bozar.
 * Bu yüzden string ve kaçış durumunu takip eden elle tarama yapıyoruz.
 */
export function extractJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];

    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      if (inString) escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function tryParse(candidate: string): unknown {
  try {
    return JSON.parse(candidate);
  } catch {
    // Sondaki fazla virgüller — küçük modellerin en sık hatası.
    try {
      return JSON.parse(candidate.replace(/,(\s*[}\]])/g, "$1"));
    } catch {
      return undefined;
    }
  }
}

/** Serbest metinden JSON nesnesi çıkarmayı dener. Başarısızsa `undefined`. */
export function parseLooseJson(text: string): unknown {
  const clean = stripNoise(text);
  if (!clean) return undefined;
  const candidate = extractJsonObject(clean) ?? clean;
  return tryParse(candidate);
}

/** Beklenen anahtarların en az yarısı var mı? */
function looksRight(value: unknown, keys: string[]): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  if (keys.length === 0) return true;
  const present = keys.filter((k) => k in (value as Record<string, unknown>));
  return present.length >= Math.ceil(keys.length / 2);
}

const WRAPPER_KEYS = ["result", "response", "data", "output", "sonuc", "sonuç", "cevap"];

/**
 * Model gövdeyi bir sarmalayıcının içine koyduysa çıkarır.
 * Örn. `{ "sonuc": { ...asıl nesne... } }`
 */
function unwrapBody(
  value: unknown,
  keys: string[],
  depth = 0,
): Record<string, unknown> | null {
  if (depth > 3 || !value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const obj = value as Record<string, unknown>;

  // Önce bilinen sarmalayıcı adlarına bak, sonra tek tek tüm nesne değerlerine.
  const candidates = [
    ...WRAPPER_KEYS.filter((k) => k in obj).map((k) => obj[k]),
    ...Object.values(obj).filter((v) => v && typeof v === "object"),
  ];

  for (const candidate of candidates) {
    if (looksRight(candidate, keys)) return candidate;
    const nested = unwrapBody(candidate, keys, depth + 1);
    if (nested) return nested;
  }
  return null;
}

/**
 * `generateObject`'in `experimental_repairText` kancası.
 * @param keys Şemanın üst seviye anahtarları — gövde tespiti için kullanılır.
 */
export function makeRepair(keys: string[]): RepairTextFunction {
  return async ({ text }) => {
    const parsed = parseLooseJson(text);
    if (parsed === undefined) return null;
    if (looksRight(parsed, keys)) return JSON.stringify(parsed);
    const body = unwrapBody(parsed, keys);
    return body ? JSON.stringify(body) : null;
  };
}
