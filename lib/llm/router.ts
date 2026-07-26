import "server-only";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { LanguageModel, ToolSet } from "ai";
import type { LLMConfig } from "./types";

/**
 * BYOK: modül seviyesinde istemci YOK. Fabrika her istekte kullanıcının
 * anahtarıyla yeniden çağrılır; anahtar hiçbir yerde saklanmaz.
 */
export function resolveModel(config: LLMConfig): LanguageModel {
  return createGoogleGenerativeAI({ apiKey: config.apiKey })(config.modelId);
}

/**
 * Google Search grounding'li model. Bu oyunun can damarı: grounding olmadan
 * Gemini futbolcu kariyerlerini uyduruyor.
 *
 * DİKKAT: Bu çağrıya JSON şeması EKLENEMEZ — grounding + yapılandırılmış çıktı
 * kombinasyonu yalnızca Gemini 3 serisinde var, ücretsiz katmanda erişemediğimiz
 * bir hat. JSON formatı prompt'ta tarif edilip çıktı elle ayrıştırılır.
 */
export function resolveGroundedModel(config: LLMConfig): {
  model: LanguageModel;
  tools: ToolSet;
} {
  const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
  return {
    model: google(config.modelId),
    tools: { google_search: google.tools.googleSearch({}) },
  };
}

/** Her route'un ilk çağırdığı tek doğrulama noktası. */
export function validateConfig(body: unknown): LLMConfig {
  if (!body || typeof body !== "object") {
    throw new Error("Geçersiz istek gövdesi.");
  }
  const { modelId, apiKey } = body as Record<string, unknown>;

  if (typeof apiKey !== "string" || !apiKey.trim()) {
    throw new Error(
      "API anahtarı bulunamadı. Lütfen Ayarlar'dan Gemini anahtarınızı girin.",
    );
  }
  if (typeof modelId !== "string" || !modelId.trim()) {
    throw new Error("Model seçilmemiş. Ayarlar'dan bir model seçin.");
  }
  return { modelId, apiKey };
}
