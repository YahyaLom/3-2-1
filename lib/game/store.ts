import type { SuggestResponse, VerifyResponse } from "@/lib/ai/schemas";
import { pushRecent } from "@/lib/game/pairing";
import {
  matchupKey,
  type Matchup,
  type Player,
  type Round,
  type RoundOutcome,
  type Verdict,
} from "@/lib/game/types";
import type { LLMErrorInfo } from "@/lib/llm/types";

/**
 * Oyun durumu.
 *
 * Ayarlar ve oyuncu İSİMLERİ burada TUTULMAZ — onlar kalıcı olduğu için
 * `settings-store` içinde yaşar. Burada yalnızca bir oturuma ait, kalıcı
 * olmayan şeyler var. Skorlar oyuncu dizinine göre tutuluyor; isimler
 * ayarlardan geldiği için ikisi render sırasında birleştiriliyor.
 */

/**
 * Faz listesinde bilerek "checking" YOK.
 *
 * Bir tahmin doğrulanırken oyunu bloklamak yanlıştı: yanlış cevap turu
 * bitiriyor, masadakiler ikinci bir isim deneyemiyordu. Artık doğrulama
 * arka planda dönüyor, tur açık kalıyor ve YALNIZCA doğru cevap
 * (ya da süre / pes etme / elle bitirme) turu kapatıyor.
 */
export type Phase = "setup" | "countdown" | "playing" | "result" | "scoreboard";

export interface GameError {
  message: string;
  info: LLMErrorInfo | null;
}

/**
 * Sürekli dinleme modunda bir turda birden fazla isim söylenir. Her biri
 * ayrı bir "deneme" olarak listelenir: mikrofon kapanmadan sonuçlar tek tek
 * düşer, masadakiler hangi ismin neden tutmadığını görür.
 */
export interface Attempt {
  id: string;
  name: string;
  alternatives: string[];
  status: "pending" | "done" | "error";
  response: VerifyResponse | null;
  error: GameError | null;
}

export interface GameState {
  phase: Phase;
  matchup: Matchup | null;
  /** Söylenen/yazılan tahmin ve konuşma tanımanın diğer olasılıkları. */
  guess: { raw: string; alternatives: string[] } | null;
  verdict: VerifyResponse | null;
  suggestions: SuggestResponse | null;
  error: GameError | null;
  /** Sürekli dinleme modunda bu turda yapılan tüm denemeler (en yeni başta). */
  attempts: Attempt[];
  history: Round[];
  recent: string[];
  /** Oyuncu dizinine göre skorlar. */
  scores: number[];
  /** Tur sayacının başlangıcı (epoch ms); süresiz turda null. */
  roundStartedAt: number | null;
  roundSeconds: number | null;
  timedOut: boolean;
  /** Tur kimliği üretimi — reducer saf kalsın diye sayaç kullanılıyor. */
  roundCounter: number;
}

export type GameAction =
  | { type: "startGame" }
  /**
   * Eşleşme reducer DIŞINDA çekilir (Math.random reducer'ı saf olmaktan
   * çıkarırdı), tur süresi de o an geçerli ayardan gelir.
   */
  | { type: "beginRound"; matchup: Matchup; now: number; roundSeconds: number | null }
  | { type: "setGuess"; raw: string; alternatives?: string[] }
  | { type: "addAttempt"; id: string; name: string; alternatives: string[] }
  | { type: "attemptResolved"; id: string; response: VerifyResponse }
  | { type: "attemptFailed"; id: string; error: GameError }
  | { type: "verdict"; response: VerifyResponse; guess?: string }
  | { type: "aiError"; error: GameError }
  /** AI olmadan sonuç ekranına geç — anahtar yoksa ya da pes edildiğinde. */
  | { type: "manualJudge" }
  | { type: "timeUp" }
  | { type: "suggestionsLoaded"; response: SuggestResponse }
  | { type: "resolveRound"; outcome: RoundOutcome; playerIndex: number | null }
  | { type: "adjustScore"; playerIndex: number; delta: number }
  | { type: "backToSetup" }
  | { type: "resetScores" };

export const INITIAL_STATE: GameState = {
  phase: "setup",
  matchup: null,
  guess: null,
  verdict: null,
  suggestions: null,
  error: null,
  attempts: [],
  history: [],
  recent: [],
  scores: [],
  roundStartedAt: null,
  roundSeconds: null,
  timedOut: false,
  roundCounter: 0,
};

/** İsimler (kalıcı ayarlardan) ve skorlar (oturumdan) birleştirilir. */
export function buildPlayers(names: string[], scores: number[]): Player[] {
  return names.map((name, i) => ({
    id: `p${i}`,
    name: name.trim() || `Takım ${i + 1}`,
    score: scores[i] ?? 0,
  }));
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "startGame":
      return { ...state, phase: "countdown", error: null };

    case "beginRound":
      return {
        ...state,
        phase: "playing",
        matchup: action.matchup,
        guess: null,
        verdict: null,
        suggestions: null,
        error: null,
        attempts: [],
        timedOut: false,
        recent: pushRecent(state.recent, matchupKey(action.matchup)),
        roundSeconds: action.roundSeconds,
        roundStartedAt: action.roundSeconds ? action.now : null,
        roundCounter: state.roundCounter + 1,
      };

    case "setGuess":
      return {
        ...state,
        guess: { raw: action.raw, alternatives: action.alternatives ?? [] },
      };

    case "addAttempt":
      return {
        ...state,
        attempts: [
          {
            id: action.id,
            name: action.name,
            alternatives: action.alternatives,
            status: "pending",
            response: null,
            error: null,
          },
          ...state.attempts,
        ],
      };

    case "attemptResolved":
      return {
        ...state,
        attempts: state.attempts.map((a) =>
          a.id === action.id
            ? { ...a, status: "done", response: action.response }
            : a,
        ),
      };

    case "attemptFailed":
      return {
        ...state,
        attempts: state.attempts.map((a) =>
          a.id === action.id ? { ...a, status: "error", error: action.error } : a,
        ),
      };

    case "verdict":
      return {
        ...state,
        phase: "result",
        verdict: action.response,
        // Ses yolunda tahmin metni ancak AI cevabıyla birlikte belli oluyor.
        guess: action.guess
          ? { raw: action.guess, alternatives: state.guess?.alternatives ?? [] }
          : state.guess,
        // Sayaç durur: AI beklerken sürenin işlemesi haksızlık olurdu.
        roundStartedAt: null,
      };

    case "aiError":
      // Oyun kilitlenmez: sonuç ekranına düşüp kararı masaya bırakıyoruz.
      return {
        ...state,
        phase: "result",
        error: action.error,
        roundStartedAt: null,
      };

    case "manualJudge":
      return { ...state, phase: "result", error: null, roundStartedAt: null };

    case "timeUp":
      return { ...state, phase: "result", timedOut: true, roundStartedAt: null };

    case "suggestionsLoaded":
      return { ...state, suggestions: action.response, phase: "result" };

    case "resolveRound": {
      if (!state.matchup) return state;

      const round: Round = {
        id: `r${state.roundCounter}`,
        matchup: state.matchup,
        guess: state.guess?.raw ?? null,
        resolvedPlayer: state.verdict?.result.resolvedPlayer || null,
        verdict: (state.verdict?.result.verdict as Verdict | undefined) ?? null,
        awardedTo: action.playerIndex === null ? null : `p${action.playerIndex}`,
        outcome: action.outcome,
      };

      return {
        ...state,
        scores: addScore(state.scores, action.playerIndex, 1),
        history: [round, ...state.history],
        phase: "scoreboard",
      };
    }

    case "adjustScore":
      return {
        ...state,
        scores: addScore(state.scores, action.playerIndex, action.delta),
      };

    case "backToSetup":
      return { ...state, phase: "setup", matchup: null, verdict: null, error: null };

    case "resetScores":
      return { ...state, scores: [], history: [], recent: [] };

    default:
      return state;
  }
}

function addScore(
  scores: number[],
  index: number | null,
  delta: number,
): number[] {
  if (index === null) return scores;
  const next = [...scores];
  while (next.length <= index) next.push(0);
  next[index] = Math.max(0, (next[index] ?? 0) + delta);
  return next;
}

/** Kalan saniye; süresiz turda null. */
export function remainingSeconds(state: GameState, now: number): number | null {
  if (!state.roundStartedAt || !state.roundSeconds) return null;
  const elapsed = (now - state.roundStartedAt) / 1000;
  return Math.max(0, Math.ceil(state.roundSeconds - elapsed));
}
