import { NextResponse } from "next/server";
import { generateText } from "ai";
import { parseWebSearch } from "@/lib/ai/request";
import { outputTokenLimit, timeoutSignal } from "@/lib/llm/budget";
import { errorPayload, toLLMErrorInfo, type LLMCallContext } from "@/lib/llm/errors";
import { readGrounding } from "@/lib/llm/grounding";
import { resolveGroundedModel, resolveModel, validateConfig } from "@/lib/llm/router";
import { supportsFreeGrounding } from "@/lib/llm/types";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * "Bağlantıyı test et" — İKİ AYRI SORUYU ayrı ayrı cevaplar:
 *
 *   1. Anahtar ve model çalışıyor mu?      (aramasız, küçük bir istek)
 *   2. Google araması çalışıyor mu?        (ayrı, başarısız olabilir)
 *
 * Bu ayrım kasıtlı. Grounding'in modelden BAĞIMSIZ bir kotası var ve bazı
 * projelerde hiç açık değil; ikisini tek teste bağlamak "anahtarım başka
 * yerde çalışıyor ama burada kota doldu diyor" gibi yanıltıcı bir sonuç
 * veriyordu. Artık hangisinin çalışmadığı net görünüyor.
 */
export async function POST(req: Request) {
  let ctx: LLMCallContext | null = null;
  try {
    const body = await req.json();
    const config = validateConfig(body);
    ctx = { modelId: config.modelId };
    const webSearch = parseWebSearch(body.webSearch);

    // ---- 1. Anahtar + model ----
    const basic = await generateText({
      model: resolveModel(config),
      prompt: "Yalnızca 'OK' yaz.",
      maxOutputTokens: outputTokenLimit(),
      abortSignal: timeoutSignal(30_000),
    });

    // ---- 2. Arama (opsiyonel, hata tüm testi düşürmez) ----
    const modelSupportsSearch = supportsFreeGrounding(config.modelId);
    const shouldTry = webSearch !== "off" && modelSupportsSearch;

    let search: {
      attempted: boolean;
      active: boolean;
      queries: string[];
      sourceCount: number;
      error?: string;
    } = { attempted: false, active: false, queries: [], sourceCount: 0 };

    if (shouldTry) {
      try {
        const { model, tools } = resolveGroundedModel(config);
        const grounded = await generateText({
          model,
          tools,
          prompt:
            "Galatasaray futbol kulübünün kuruluş yılını Google'da ara ve SADECE yılı yaz.",
          maxOutputTokens: outputTokenLimit(),
          abortSignal: timeoutSignal(30_000),
        });
        const info = readGrounding(
          grounded.finalStep.providerMetadata,
          grounded.sources,
        );
        search = {
          attempted: true,
          active: info.active,
          queries: info.queries,
          sourceCount: info.sources.length,
        };
      } catch (err) {
        search = {
          attempted: true,
          active: false,
          queries: [],
          sourceCount: 0,
          error: toLLMErrorInfo(err, ctx).message,
        };
      }
    }

    return NextResponse.json({
      ok: true,
      sample: basic.text.trim().slice(0, 120),
      search,
      modelSupportsSearch,
      searchSetting: webSearch,
    });
  } catch (err) {
    return NextResponse.json(errorPayload(err, ctx, "Bağlantı testi başarısız."));
  }
}
