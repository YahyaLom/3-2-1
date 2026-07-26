"use client";

import type { SuggestResponse, VerifyResponse } from "@/lib/ai/schemas";
import { matchupKey, type GameSettings, type Matchup } from "@/lib/game/types";
import { normalizeName } from "@/lib/speech/normalize";
import {
  readErrorInfo,
  type LLMConfig,
  type LLMErrorInfo,
  type WebSearchMode,
} from "@/lib/llm/types";

export interface ApiFailure {
  ok: false;
  error: string;
  errorInfo: LLMErrorInfo | null;
}

export type ApiResult<T> = T | ApiFailure;

export function isFailure<T extends { ok: true }>(
  r: ApiResult<T>,
): r is ApiFailure {
  return r.ok === false;
}

async function post<T extends { ok: true }>(
  path: string,
  body: unknown,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();

    if (data?.ok) return data as T;
    return {
      ok: false,
      error: data?.error || "İstek başarısız oldu.",
      errorInfo: readErrorInfo(data),
    };
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error && e.message
          ? `Bağlantı hatası: ${e.message}`
          : "Sunucuya ulaşılamadı.",
      errorInfo: null,
    };
  }
}

/* ------------------------------------------------------------------ */
/* Oturum önbelleği                                                    */
/*                                                                     */
/* Aynı isim aynı eşleşme için sık sık tekrar sorulur — masadakiler    */
/* sonuca itiraz edip "bir daha sor" der. Bu hem ücretsiz katmanın     */
/* günlük 500 grounding kotasını hem de oyuncuların sabrını yer.       */
/* ------------------------------------------------------------------ */

const CACHE_PREFIX = "takimbilme:verify:";

/**
 * Arama tercihi anahtara dahil: aramasız alınmış "doğrulanmadı" bir sonuç,
 * kullanıcı aramayı açtıktan sonra tekrar sunulmamalı.
 */
function cacheKey(matchup: Matchup, guess: string, webSearch: WebSearchMode): string {
  return `${CACHE_PREFIX}${webSearch}::${matchupKey(matchup)}::${normalizeName(guess)}`;
}

function readCache(key: string): VerifyResponse | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as VerifyResponse) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, value: VerifyResponse): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Kota dolduysa önbellek atlanır; oyun etkilenmez.
  }
}

/* ------------------------------------------------------------------ */

export interface VerifyArgs {
  config: LLMConfig;
  matchup: Matchup;
  settings: GameSettings;
  webSearch: WebSearchMode;
  guess: string;
  alternatives?: string[];
}

export async function verifyGuess(
  args: VerifyArgs,
): Promise<ApiResult<VerifyResponse>> {
  const key = cacheKey(args.matchup, args.guess, args.webSearch);
  const cached = readCache(key);
  if (cached) return cached;

  const result = await post<VerifyResponse>("/api/verify", {
    ...args.config,
    matchup: args.matchup,
    settings: args.settings,
    webSearch: args.webSearch,
    guess: args.guess,
    alternatives: args.alternatives ?? [],
  });

  if (result.ok) writeCache(key, result);
  return result;
}

export interface TranscribeArgs {
  config: LLMConfig;
  matchup: Matchup;
  settings: GameSettings;
  webSearch: WebSearchMode;
  audioBase64: string;
  mimeType: string;
}

export async function transcribeAndVerify(
  args: TranscribeArgs,
): Promise<ApiResult<VerifyResponse & { heard: string }>> {
  // Ses girişi önbelleğe alınmaz: aynı kayıt iki kez gelmez.
  return post<VerifyResponse & { heard: string }>("/api/transcribe", {
    ...args.config,
    matchup: args.matchup,
    settings: args.settings,
    webSearch: args.webSearch,
    audioBase64: args.audioBase64,
    mimeType: args.mimeType,
  });
}

export async function fetchSuggestions(args: {
  config: LLMConfig;
  matchup: Matchup;
  settings: GameSettings;
  webSearch: WebSearchMode;
}): Promise<ApiResult<SuggestResponse>> {
  return post<SuggestResponse>("/api/suggest", {
    ...args.config,
    matchup: args.matchup,
    settings: args.settings,
    webSearch: args.webSearch,
  });
}

export interface ConnectionTest {
  ok: true;
  /** Aramasız temel çağrının cevabı — anahtar + model çalışıyor demektir. */
  sample: string;
  search: {
    attempted: boolean;
    active: boolean;
    queries: string[];
    sourceCount: number;
    /** Arama denendi ve başarısız olduysa Türkçe gerekçe. */
    error?: string;
  };
  modelSupportsSearch: boolean;
  searchSetting: WebSearchMode;
}

export async function testConnection(
  config: LLMConfig,
  webSearch: WebSearchMode,
): Promise<ApiResult<ConnectionTest>> {
  return post<ConnectionTest>("/api/validate-key", { ...config, webSearch });
}
