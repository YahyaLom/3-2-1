"use client";

import { readErrorInfo, type LLMErrorInfo, type ModelInfo } from "./types";

export type FetchModelsResult =
  | { ok: true; models: ModelInfo[] }
  | { ok: false; error: string; errorInfo?: LLMErrorInfo };

export async function fetchModels(apiKey: string): Promise<FetchModelsResult> {
  try {
    const res = await fetch("/api/list-models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey }),
    });
    const data = await res.json();

    if (data?.ok && Array.isArray(data.models) && data.models.length > 0) {
      return { ok: true, models: data.models as ModelInfo[] };
    }
    return {
      ok: false,
      error: data?.error || "Modeller getirilemedi.",
      errorInfo: readErrorInfo(data) ?? undefined,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Ağ hatası.",
    };
  }
}
