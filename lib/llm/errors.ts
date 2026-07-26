import "server-only";
import {
  APICallError,
  JSONParseError,
  NoObjectGeneratedError,
  RetryError,
  TypeValidationError,
} from "ai";
import {
  GEMINI,
  type LLMErrorAction,
  type LLMErrorInfo,
  type LLMErrorKind,
} from "./types";

export interface LLMCallContext {
  modelId: string;
}

/**
 * AI SDK dışı (ham fetch) hataları da aynı sınıflandırıcıdan geçirebilmek için.
 * `list-models` route'u bunu kullanır.
 */
export class ProviderHttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly body: string,
    message: string,
  ) {
    super(message);
    this.name = "ProviderHttpError";
  }
}

interface Extracted {
  rawMessage: string;
  statusCode?: number;
  code?: string;
  retryAfterSec?: number;
  quotaScope?: LLMErrorInfo["quotaScope"];
  quotaLimit?: string;
}

/** RetryError / cause zincirini en fazla 5 kat açar. */
function unwrap(err: unknown): unknown {
  let current = err;
  for (let i = 0; i < 5; i++) {
    if (RetryError.isInstance(current) && current.lastError) {
      current = current.lastError;
      continue;
    }
    const cause = (current as { cause?: unknown } | null)?.cause;
    if (cause && cause !== current) {
      current = cause;
      continue;
    }
    break;
  }
  return current;
}

function parseSeconds(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return undefined;
  const match = value.match(/^([\d.]+)\s*(ms|s|m)?$/);
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return undefined;
  if (match[2] === "ms") return amount / 1000;
  if (match[2] === "m") return amount * 60;
  return amount;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function extract(err: unknown): Extracted {
  const out: Extracted = {
    rawMessage: err instanceof Error ? err.message : String(err ?? ""),
  };

  let body: unknown;

  if (APICallError.isInstance(err)) {
    out.statusCode = err.statusCode;
    body = err.responseBody ? safeJson(err.responseBody) : undefined;
    const retryAfter = err.responseHeaders?.["retry-after"];
    out.retryAfterSec = parseSeconds(retryAfter);
  } else if (err instanceof ProviderHttpError) {
    out.statusCode = err.statusCode;
    body = safeJson(err.body);
  }

  const errObj = (body as { error?: Record<string, unknown> } | undefined)?.error;
  if (errObj && typeof errObj === "object") {
    if (typeof errObj.message === "string" && errObj.message) {
      out.rawMessage = errObj.message;
    }
    if (typeof errObj.status === "string") out.code = errObj.status;
    if (typeof errObj.code === "number" && !out.statusCode) {
      out.statusCode = errObj.code;
    }

    // Google, kota ayrıntılarını error.details[] içinde taşır. Günlük kota ile
    // dakikalık hız limitini ayıran tek sinyal budur — ücretsiz katmanda
    // "beklemek işe yarar mı" sorusunun cevabı buradan çıkıyor.
    const details = errObj.details;
    if (Array.isArray(details)) {
      for (const item of details) {
        if (!item || typeof item !== "object") continue;
        const detail = item as Record<string, unknown>;
        const type = String(detail["@type"] ?? "");

        if (type.endsWith("QuotaFailure")) {
          const violations = detail.violations;
          if (Array.isArray(violations) && violations.length > 0) {
            const v = violations[0] as Record<string, unknown>;
            const quotaId = String(v.quotaId ?? "");
            if (/PerDay/i.test(quotaId)) out.quotaScope = "daily";
            else if (/PerMinute/i.test(quotaId)) out.quotaScope = "minute";
            if (/Token/i.test(quotaId) && !out.quotaScope) out.quotaScope = "tokens";
            if (v.quotaValue != null) out.quotaLimit = String(v.quotaValue);
          }
        }

        if (type.endsWith("RetryInfo")) {
          out.retryAfterSec =
            parseSeconds(detail.retryDelay) ?? out.retryAfterSec;
        }
      }
    }
  }

  return out;
}

function classify(e: Extracted): LLMErrorKind {
  const msg = e.rawMessage.toLowerCase();
  const code = (e.code ?? "").toLowerCase();
  const status = e.statusCode;

  if (
    status == null &&
    (msg.includes("timeouterror") ||
      msg.includes("aborterror") ||
      msg.includes("signal timed out") ||
      msg.includes("operation was aborted") ||
      msg.includes("the operation timed out"))
  ) {
    return "timeout";
  }

  if (
    msg.includes("insufficient_quota") ||
    msg.includes("billing") ||
    msg.includes("exceeded your current quota")
  ) {
    return "quota";
  }

  if (status === 429 || code === "resource_exhausted") {
    // Günlük kota tükendiyse beklemek anlamsız — kullanıcıya model değiştir demeliyiz.
    if (e.quotaScope === "daily") return "quota";
    if (e.quotaScope === "minute" || e.quotaScope === "tokens") return "rateLimit";
    if (msg.includes("per day") || msg.includes("daily")) return "quota";
    return "rateLimit";
  }

  if (status === 400 && (msg.includes("api key") || msg.includes("api_key"))) {
    return "auth";
  }
  if (status === 401 || msg.includes("api key not valid")) return "auth";
  if (status === 403 || code.includes("permission")) return "auth";
  if (status === 404 || code.includes("not_found") || msg.includes("is not found")) {
    return "modelNotFound";
  }
  if (status === 503 || status === 529 || code.includes("unavailable")) {
    return "overloaded";
  }
  if (
    msg.includes("context length") ||
    msg.includes("too many tokens") ||
    msg.includes("maximum context")
  ) {
    return "contextLength";
  }
  if (msg.includes("safety") || msg.includes("blocked")) return "safety";
  if (
    msg.includes("fetch failed") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("network")
  ) {
    return "network";
  }
  return "unknown";
}

function describe(
  kind: LLMErrorKind,
  e: Extracted,
  ctx: LLMCallContext,
): { title: string; message: string } {
  const model = ctx.modelId;
  const limit = e.quotaLimit ? ` (limit: ${e.quotaLimit})` : "";
  const wait = e.retryAfterSec
    ? ` Sağlayıcı ${Math.ceil(e.retryAfterSec)} saniye sonra tekrar denemenizi öneriyor.`
    : "";

  switch (kind) {
    case "quota": {
      const scope = e.quotaScope === "tokens" ? "token" : "günlük";
      return {
        title: `${model} için ${scope} kota doldu`,
        message: `${model} modelinin ${scope} kotası bu anahtar için tükendi${limit}. Beklemek bugünlük çözmeyebilir — başka bir modele geçin ya da kotanızı yükseltin. ${GEMINI.quotaHint}`,
      };
    }
    case "rateLimit":
      return {
        title: `${model} hız limitine takıldı`,
        message: `Kısa sürede çok fazla istek gönderildi (dakikalık limit).${wait} Beklemek istemiyorsanız daha yüksek limitli başka bir modele geçebilirsiniz.`,
      };
    case "auth":
      return {
        title: "API anahtarı kabul edilmedi",
        message:
          "Gemini anahtarınız geçersiz, süresi dolmuş ya da bu model için yetkisiz. Ayarlar'dan anahtarı kontrol edip yeniden yapıştırın.",
      };
    case "modelNotFound":
      return {
        title: `${model} bu anahtarla kullanılamıyor`,
        message:
          "Model kaldırılmış ya da anahtarınızın bu modele erişimi yok. Ayarlar'dan modelleri yenileyip anahtarınızın gerçekten erişebildiği bir model seçin.",
      };
    case "schema":
      return {
        title: `${model} beklenen biçimde yanıt veremedi`,
        message:
          "Model, uygulamanın beklediği yapılandırılmış cevabı üretemedi. Bu genellikle küçük/hızlı modellerde olur. Tekrar deneyin ya da başka bir modele geçin.",
      };
    case "timeout":
      return {
        title: `${model} süresinde yanıt vermedi`,
        message:
          "Model verilen sürede cevap döndüremedi. Daha hızlı bir modele (Flash-Lite) geçebilir ya da tekrar deneyebilirsiniz. Bu turu kendi aranızda karara bağlayabilirsiniz.",
      };
    case "overloaded":
      return {
        title: "Google şu anda aşırı yüklü",
        message:
          "Sağlayıcı geçici olarak yanıt veremiyor. Birkaç saniye sonra tekrar deneyin.",
      };
    case "contextLength":
      return {
        title: "İstek modele sığmadı",
        message: "Gönderilen içerik model için fazla uzun. Tekrar deneyin.",
      };
    case "safety":
      return {
        title: "İçerik güvenlik filtresine takıldı",
        message:
          "Google bu isteği güvenlik nedeniyle yanıtlamadı. Farklı bir isimle tekrar deneyin.",
      };
    case "network":
      return {
        title: "Bağlantı kurulamadı",
        message:
          "Google'a ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.",
      };
    default:
      return {
        title: "İstek tamamlanamadı",
        message:
          e.rawMessage ||
          "Beklenmeyen bir hata oluştu. Tekrar deneyin ya da Ayarlar'dan anahtarınızı kontrol edin.",
      };
  }
}

function actionsFor(kind: LLMErrorKind): LLMErrorAction[] {
  switch (kind) {
    case "quota":
      return ["switchModel", "upgradePlan", "openSettings"];
    case "rateLimit":
      return ["waitRetry", "switchModel", "upgradePlan"];
    case "auth":
      return ["openSettings"];
    case "modelNotFound":
      return ["switchModel", "openSettings"];
    case "overloaded":
      return ["retry", "switchModel"];
    case "contextLength":
      return ["retry", "switchModel"];
    case "schema":
    case "timeout":
      return ["retry", "switchModel"];
    case "safety":
      return ["retry"];
    case "network":
      return ["retry"];
    default:
      return ["retry", "switchModel", "openSettings"];
  }
}

export function toLLMErrorInfo(err: unknown, ctx: LLMCallContext): LLMErrorInfo {
  const root = unwrap(err);
  const extracted = extract(root);

  const schemaFailure =
    NoObjectGeneratedError.isInstance(err) ||
    NoObjectGeneratedError.isInstance(root) ||
    TypeValidationError.isInstance(root) ||
    JSONParseError.isInstance(root);

  const kind =
    schemaFailure && extracted.statusCode == null ? "schema" : classify(extracted);
  const { title, message } = describe(kind, extracted, ctx);

  return {
    kind,
    title,
    message,
    providerMessage: extracted.rawMessage || undefined,
    modelId: ctx.modelId,
    statusCode: extracted.statusCode,
    retryAfterSec: extracted.retryAfterSec,
    quotaScope: extracted.quotaScope,
    quotaLimit: extracted.quotaLimit,
    actions: actionsFor(kind),
  };
}

/**
 * Route'ların standart hata gövdesi.
 *
 * HTTP durumu her zaman 200 kalır (çağıran taraf `NextResponse.json(payload)` der);
 * hata gövdede taşınır. Böylece istemci ağ hatasıyla sağlayıcı hatasını karıştırmaz
 * ve tek bir hata arayüzü her durumda çalışır.
 */
export function errorPayload(
  err: unknown,
  ctx: LLMCallContext | null,
  fallback: string,
) {
  if (!ctx) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : fallback,
    };
  }
  const info = toLLMErrorInfo(err, ctx);
  return { ok: false as const, error: info.message, errorInfo: info };
}
