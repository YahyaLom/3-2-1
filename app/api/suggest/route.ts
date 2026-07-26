import { NextResponse } from "next/server";
import { buildSuggestPrompt, SUGGEST_INSTRUCTIONS, SUGGEST_JSON_FORMAT } from "@/lib/ai/prompts";
import { parseMatchup, parseSettings, parseWebSearch } from "@/lib/ai/request";
import { runGrounded } from "@/lib/ai/run";
import { suggestSchema, type SuggestResponse } from "@/lib/ai/schemas";
import { errorPayload, type LLMCallContext } from "@/lib/llm/errors";
import { validateConfig } from "@/lib/llm/router";

export const runtime = "nodejs";
export const maxDuration = 60;

/** "Pes ediyoruz" — bu eşleşmenin ortak oyuncularını listele. */
export async function POST(req: Request) {
  let ctx: LLMCallContext | null = null;
  try {
    const body = await req.json();
    const config = validateConfig(body);
    ctx = { modelId: config.modelId };

    const matchup = parseMatchup(body.matchup);
    const settings = parseSettings(body.settings);

    const { result, grounding, warning } = await runGrounded({
      config,
      instructions: SUGGEST_INSTRUCTIONS,
      prompt: buildSuggestPrompt(matchup, settings),
      jsonFormat: SUGGEST_JSON_FORMAT,
      schema: suggestSchema,
      schemaKeys: ["players", "note"],
      webSearch: parseWebSearch(body.webSearch),
      // Liste üretmek tekil doğrulamadan uzun sürüyor; burada acele yok
      // çünkü tur zaten bitmiş durumda.
      timeoutMs: 40_000,
    });

    const payload: SuggestResponse = {
      ok: true,
      result: { ...result, players: result.players.slice(0, 8) },
      sources: grounding.sources,
      grounding: {
        active: grounding.active,
        queries: grounding.queries,
        searchSuggestionsHtml: grounding.searchSuggestionsHtml,
      },
      warning,
    };
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      errorPayload(err, ctx, "Cevaplar getirilirken hata oluştu."),
    );
  }
}
