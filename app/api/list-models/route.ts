import { NextResponse } from "next/server";
import { ProviderHttpError, toLLMErrorInfo } from "@/lib/llm/errors";
import { filterUsableModels, rank } from "@/lib/llm/rank";
import type { ModelInfo } from "@/lib/llm/types";

export const runtime = "nodejs";

/**
 * Kullanıcının anahtarıyla kullanılabilir Gemini modellerini listeler.
 * Bu aynı zamanda ücretsiz bir anahtar doğrulamasıdır — üretim kotası harcamaz.
 *
 * Yanıt HER ZAMAN HTTP 200; hata gövdede taşınır.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";

    if (!apiKey) {
      return NextResponse.json({ ok: false, error: "API anahtarı gerekli." });
    }

    const models = rank(filterUsableModels(await listGoogleModels(apiKey)));

    if (models.length === 0) {
      return NextResponse.json({
        ok: false,
        error:
          "Bu anahtar için kullanılabilir bir Gemini modeli bulunamadı. Anahtarın Google AI Studio'dan alındığından emin olun.",
      });
    }
    return NextResponse.json({ ok: true, models });
  } catch (err) {
    const info = toLLMErrorInfo(err, { modelId: "model listesi" });
    return NextResponse.json({ ok: false, error: info.message, errorInfo: info });
  }
}

async function listGoogleModels(apiKey: string): Promise<ModelInfo[]> {
  // Anahtar başlıkta gider, sorgu dizesinde değil — URL'ler loglara ve
  // referrer başlıklarına sızabiliyor.
  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
    { headers: { "x-goog-api-key": apiKey } },
  );

  if (!res.ok) {
    throw new ProviderHttpError(
      res.status,
      await safeText(res),
      `Google model listesi alınamadı (${res.status}).`,
    );
  }

  const data = (await res.json()) as {
    models?: {
      name: string;
      displayName?: string;
      description?: string;
      supportedGenerationMethods?: string[];
    }[];
  };

  return (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => {
      const id = m.name.replace(/^models\//, "");
      return {
        id,
        label: m.displayName || id,
        description: m.description?.slice(0, 160),
      };
    })
    .filter((m) => m.id.startsWith("gemini"));
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 4000);
  } catch {
    return "";
  }
}
