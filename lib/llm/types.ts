/**
 * Gemini sağlayıcı tanımı ve istemci↔sunucu ortak hata taksonomisi.
 *
 * Bu dosya bilinçli olarak izomorfiktir: içinde sır yok, `server-only` yok.
 * Hem istemci bileşenleri hem API route'lar aynı tipleri kullanır.
 */

export interface ModelInfo {
  id: string;
  label: string;
  description?: string;
  /** Listede ilk sıradaki; ilk kurulumda otomatik seçilir. */
  recommended?: boolean;
}

/** Kullanıcıya "anahtarı nereden alırım" adımlarını göstermek için. */
export interface SetupStep {
  text: string;
  url?: string;
  linkLabel?: string;
}

export const GEMINI = {
  label: "Google — Gemini",
  keyHint: "AIza...",
  consoleUrl: "https://aistudio.google.com/app/apikey",
  billingUrl: "https://aistudio.google.com/app/plan_information",
  limitsUrl: "https://ai.google.dev/gemini-api/docs/rate-limits",
  quotaHint:
    "Gemini'de her modelin günlük ve dakikalık limiti AYRIDIR. Ücretsiz katmanda bir model tükendiğinde başka bir modele (örneğin Flash yerine Flash-Lite) geçmek çoğu zaman sorunu anında çözer.",
  setupSteps: [
    {
      text: "Google hesabınızla Google AI Studio'ya girin. Ücretsiz, kredi kartı istemez.",
      url: "https://aistudio.google.com/app/apikey",
      linkLabel: "AI Studio'yu aç",
    },
    { text: '"Create API key" düğmesine basın ve bir proje seçin.' },
    { text: 'Oluşan "AIza..." ile başlayan anahtarı kopyalayıp aşağıya yapıştırın.' },
  ] satisfies SetupStep[],
  /** Anahtar listesi çekilemediğinde kullanılacak yedek katalog. */
  fallbackModels: [
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", recommended: true },
    { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite" },
  ] satisfies ModelInfo[],
} as const;

export const DEFAULT_MODEL = "gemini-2.5-flash";

/**
 * ÜCRETSİZ katmanda Google Search grounding'i olan modeller.
 *
 * Bu oyunun tek işi doğru hakemlik yapmak. Grounding olmadan Gemini futbolcu
 * kariyerlerini — özellikle kiralık ve altyapı dönemlerini — düpedüz uyduruyor.
 * Gemini 3.x hattında grounding ücretsiz katmanda kapalı olduğu için model
 * seçimi 2.5 flash hattına kilitli.
 *
 * @see https://ai.google.dev/gemini-api/docs/pricing
 */
const GROUNDING_RE = /^gemini-2\.5-flash(-lite)?(-|$)/;

export function supportsFreeGrounding(modelId: string): boolean {
  return GROUNDING_RE.test(modelId);
}

/**
 * İnternet araması tercihi.
 *
 * "auto" → model destekliyorsa ara, desteklemiyorsa ya da arama reddedilirse
 *          sessizce aramasız cevaba düş (sonuç "doğrulanmadı" işaretlenir).
 * "off"  → hiç arama deneme. Arama kotası ayrı tükenmişse ya da kullanıcı
 *          hız istiyorsa işe yarar.
 */
export type WebSearchMode = "auto" | "off";

/** Her istekte istemciden sunucuya taşınan çalışma zamanı yapılandırması. */
export interface LLMConfig {
  modelId: string;
  apiKey: string;
}

/** Grounding'den dönen kaynak bağlantısı. İstemci de gösterdiği için burada. */
export interface SourceLink {
  title: string;
  url: string;
}

/* ------------------------------------------------------------------ */
/* Hata taksonomisi — istemci ve sunucu arasında paylaşılır            */
/* ------------------------------------------------------------------ */

export type LLMErrorKind =
  | "quota" // günlük/aylık tükendi — beklemek çözmez
  | "rateLimit" // dakikalık — birazdan tekrar denenebilir
  | "auth" // geçersiz / yetkisiz anahtar
  | "modelNotFound"
  | "overloaded"
  | "contextLength"
  | "safety"
  | "schema" // model beklenen JSON'u üretemedi
  | "timeout"
  | "network"
  | "unknown";

export type LLMErrorAction =
  | "switchModel"
  | "upgradePlan"
  | "openSettings"
  | "retry"
  | "waitRetry";

export interface LLMErrorInfo {
  kind: LLMErrorKind;
  /** Kısa başlık, örn. "Günlük kota doldu" */
  title: string;
  /** Türkçe; kullanıcıya NE YAPACAĞINI söyler */
  message: string;
  /** Sağlayıcının ham metni — <details> içinde gösterilir */
  providerMessage?: string;
  modelId: string;
  statusCode?: number;
  retryAfterSec?: number;
  quotaScope?: "daily" | "minute" | "tokens" | "credit";
  quotaLimit?: string;
  actions: LLMErrorAction[];
}

/** Herhangi bir API yanıtından errorInfo'yu güvenle okur (istemci tarafı). */
export function readErrorInfo(data: unknown): LLMErrorInfo | null {
  if (!data || typeof data !== "object") return null;
  const info = (data as { errorInfo?: unknown }).errorInfo;
  if (!info || typeof info !== "object") return null;
  const candidate = info as Partial<LLMErrorInfo>;
  if (typeof candidate.kind !== "string" || typeof candidate.title !== "string") {
    return null;
  }
  return candidate as LLMErrorInfo;
}
