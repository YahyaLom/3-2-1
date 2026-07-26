import "server-only";
import type { GoogleProviderMetadata } from "@ai-sdk/google";
import type { ProviderMetadata } from "ai";
import type { SourceLink } from "./types";

export type { SourceLink };

export interface GroundingInfo {
  /** Model gerçekten Google'da arama yaptı mı? */
  active: boolean;
  /** Modelin attığı arama sorguları — hata ayıklamada çok işe yarıyor. */
  queries: string[];
  sources: SourceLink[];
  /**
   * Google'ın grounding şartları bu HTML parçasının (arama önerisi çipleri)
   * gösterilmesini ZORUNLU kılıyor. Opsiyonel değil.
   * @see https://ai.google.dev/gemini-api/docs/google-search
   */
  searchSuggestionsHtml?: string;
}

export const EMPTY_GROUNDING: GroundingInfo = {
  active: false,
  queries: [],
  sources: [],
};

/** AI SDK'nın normalize ettiği `sources` dizisi için gevşek tip. */
type LooseSource = { url?: unknown; title?: unknown; sourceType?: unknown };

/**
 * Grounding sonuçlarını tek bir yerde toplar.
 *
 * `sources` üst seviye sonuçtan, `groundingMetadata` ise `finalStep`'ten gelir
 * (AI SDK v7'de `result.providerMetadata` kullanımdan kalktı).
 */
export function readGrounding(
  providerMetadata: ProviderMetadata | undefined,
  sources: readonly unknown[] | undefined,
): GroundingInfo {
  const meta = providerMetadata?.google as GoogleProviderMetadata | undefined;
  const gm = meta?.groundingMetadata;

  const links = new Map<string, SourceLink>();

  // Önce AI SDK'nın normalize ettiği kaynaklar.
  for (const raw of sources ?? []) {
    const s = raw as LooseSource;
    if (typeof s?.url === "string" && s.url) {
      links.set(s.url, {
        url: s.url,
        title: typeof s.title === "string" && s.title ? s.title : hostOf(s.url),
      });
    }
  }

  // Sonra ham grounding chunk'ları (bazen SDK'nın kaçırdıkları burada olur).
  for (const chunk of gm?.groundingChunks ?? []) {
    const uri = chunk?.web?.uri;
    if (typeof uri === "string" && uri && !links.has(uri)) {
      links.set(uri, { url: uri, title: chunk.web?.title || hostOf(uri) });
    }
  }

  const queries = (gm?.webSearchQueries ?? []).filter(
    (q): q is string => typeof q === "string" && q.length > 0,
  );

  return {
    active: queries.length > 0 || links.size > 0,
    queries,
    sources: [...links.values()].slice(0, 8),
    searchSuggestionsHtml: gm?.searchEntryPoint?.renderedContent || undefined,
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
