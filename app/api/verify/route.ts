import { NextResponse } from "next/server";
import { buildVerifyPrompt, VERIFY_INSTRUCTIONS, VERIFY_JSON_FORMAT } from "@/lib/ai/prompts";
import {
  parseAlternatives,
  parseMatchup,
  parseSettings,
  parseWebSearch,
} from "@/lib/ai/request";
import { runGrounded } from "@/lib/ai/run";
import { verifySchema, type VerifyResponse } from "@/lib/ai/schemas";
import { errorPayload, type LLMCallContext } from "@/lib/llm/errors";
import { validateConfig } from "@/lib/llm/router";

export const runtime = "nodejs";
export const maxDuration = 60;

const SCHEMA_KEYS = [
  "resolvedPlayer",
  "verdict",
  "confidence",
  "stints",
  "explanation",
];

/** "Bu oyuncu bu iki şartı da sağlıyor mu?" — oyunun ana sorgusu. */
export async function POST(req: Request) {
  let ctx: LLMCallContext | null = null;
  try {
    const body = await req.json();
    const config = validateConfig(body);
    ctx = { modelId: config.modelId };

    const guess = typeof body.guess === "string" ? body.guess.trim() : "";
    if (!guess) {
      return NextResponse.json({
        ok: false,
        error: "Bir futbolcu ismi söylenmedi.",
      });
    }

    const matchup = parseMatchup(body.matchup);
    const settings = parseSettings(body.settings);

    const { result, grounding, fastPath, warning } = await runGrounded({
      config,
      instructions: VERIFY_INSTRUCTIONS,
      prompt: buildVerifyPrompt({
        matchup,
        settings,
        guess,
        alternatives: parseAlternatives(body.alternatives),
      }),
      jsonFormat: VERIFY_JSON_FORMAT,
      schema: verifySchema,
      schemaKeys: SCHEMA_KEYS,
      webSearch: parseWebSearch(body.webSearch),
    });

    const payload: VerifyResponse = {
      ok: true,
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
    return NextResponse.json(
      errorPayload(err, ctx, "Doğrulama sırasında hata oluştu."),
    );
  }
}
