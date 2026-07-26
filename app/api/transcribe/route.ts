import { NextResponse } from "next/server";
import type { ModelMessage } from "ai";
import {
  buildTranscribePrompt,
  TRANSCRIBE_INSTRUCTIONS,
  TRANSCRIBE_JSON_FORMAT,
} from "@/lib/ai/prompts";
import { parseMatchup, parseSettings, parseWebSearch } from "@/lib/ai/request";
import { runGrounded } from "@/lib/ai/run";
import { transcribeSchema, type VerifyResponse } from "@/lib/ai/schemas";
import { errorPayload, type LLMCallContext } from "@/lib/llm/errors";
import { validateConfig } from "@/lib/llm/router";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Tarayıcı dikte edemediğinde (iPhone Safari, izin sorunu, gürültü) devreye
 * giren yedek yol: ses doğrudan Gemini'ye gider.
 *
 * Tek istekte iki iş yapılır — ismi çöz VE doğrula. Ayrı iki tur atmak hem
 * kotayı hem oyuncuların sabrını gereksiz yere harcardı.
 */
export async function POST(req: Request) {
  let ctx: LLMCallContext | null = null;
  try {
    const body = await req.json();
    const config = validateConfig(body);
    ctx = { modelId: config.modelId };

    const audio = typeof body.audioBase64 === "string" ? body.audioBase64 : "";
    if (!audio) {
      return NextResponse.json({ ok: false, error: "Ses kaydı boş geldi." });
    }
    // Satır içi ses için Google'ın sınırı 20 MB'lık istek gövdesi. Kayıt
    // istemcide 15 sn'de kesiliyor, bu yüzden buraya normalde hiç düşülmez.
    if (audio.length > 8_000_000) {
      return NextResponse.json({
        ok: false,
        error: "Ses kaydı çok uzun. Daha kısa konuşup tekrar deneyin.",
      });
    }

    const mediaType = normalizeAudioType(body.mimeType);
    const matchup = parseMatchup(body.matchup);
    const settings = parseSettings(body.settings);

    const messages: ModelMessage[] = [
      {
        role: "user",
        content: [
          { type: "text", text: buildTranscribePrompt(matchup, settings) },
          { type: "file", data: audio, mediaType },
        ],
      },
    ];

    const { result, grounding, fastPath, warning } = await runGrounded({
      config,
      instructions: TRANSCRIBE_INSTRUCTIONS,
      messages,
      jsonFormat: TRANSCRIBE_JSON_FORMAT,
      schema: transcribeSchema,
      schemaKeys: ["heard", "resolvedPlayer", "verdict", "stints", "explanation"],
      webSearch: parseWebSearch(body.webSearch),
      timeoutMs: 40_000,
    });

    // İstemci tarafında verify ile aynı arayüzü kullanabilmek için aynı zarf;
    // `heard` alanı tahmin metni olarak ayrıca dönüyor.
    const payload: VerifyResponse & { heard: string } = {
      ok: true,
      heard: result.heard,
      result,
      sources: grounding.sources,
      grounding: {
        active: grounding.active,
        queries: grounding.queries,
        searchSuggestionsHtml: grounding.searchSuggestionsHtml,
      },
      fastPath,
      warning,
    };
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(errorPayload(err, ctx, "Ses işlenirken hata oluştu."));
  }
}

const ALLOWED_AUDIO = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/aac",
  "audio/flac",
  "audio/opus",
]);

/**
 * MediaRecorder Chromium'da "audio/webm;codecs=opus" üretiyor; Gemini bu
 * soneki reddedip 400 döndürüyor. Sadece taban türü gönderiyoruz.
 */
function normalizeAudioType(raw: unknown): string {
  const base = (typeof raw === "string" ? raw : "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  return ALLOWED_AUDIO.has(base) ? base : "audio/webm";
}
