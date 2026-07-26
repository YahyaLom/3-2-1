"use client";

import { LimitNotice } from "@/components/LimitNotice";
import { MatchupCard } from "@/components/MatchupCard";
import { VerdictPanel } from "@/components/VerdictPanel";
import { Button, Spinner } from "@/components/ui";
import type { SuggestResponse, VerifyResponse } from "@/lib/ai/schemas";
import type { Attempt, GameError } from "@/lib/game/store";
import type { Matchup, Player } from "@/lib/game/types";

/**
 * Turun kapanışı.
 *
 * AI ne derse desin puanı veren butonlar burada ve her zaman etkin —
 * "Kabul Et / Reddet" akışı kasıtlı: Gemini kiralık ve altyapı dönemlerinde
 * yanılabiliyor ve oyunun akışı bir AI hatası yüzünden durmamalı.
 */
export function ResultScreen({
  matchup,
  guess,
  verdict,
  error,
  players,
  attempts,
  suggestions,
  loadingSuggestions,
  timedOut,
  quickPlay,
  onAward,
  onReject,
  onNext,
  onPass,
  onRetry,
  onOpenSettings,
  onQuit,
}: {
  matchup: Matchup;
  guess: string | null;
  verdict: VerifyResponse | null;
  error: GameError | null;
  players: Player[];
  /** Bu turda denenen tüm isimler — doğru cevap çıkmadan bitirilen turlarda gösterilir. */
  attempts: Attempt[];
  suggestions: SuggestResponse | null;
  loadingSuggestions: boolean;
  timedOut: boolean;
  /** Hızlı oyunda skor yok: puan butonları yerine tek "sonraki" butonu. */
  quickPlay: boolean;
  onAward: (playerIndex: number) => void;
  onReject: () => void;
  onNext: () => void;
  onPass: () => void;
  onRetry: () => void;
  onOpenSettings: () => void;
  onQuit: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-4 pb-10">
      <MatchupCard matchup={matchup} compact />

      {guess && (
        <p className="text-center text-lg">
          <span className="text-muted">Söylenen: </span>
          <span className="font-semibold text-fg">{guess}</span>
        </p>
      )}

      {timedOut && (
        <p className="rounded-xl border border-border bg-surface px-4 py-3 text-center text-muted">
          ⏱ Süre doldu.
        </p>
      )}

      {verdict && <VerdictPanel response={verdict} />}

      {/* Doğru cevap çıkmadan biten turda denenenleri göstermek, "biz şunu
          da demiştik" tartışmasını baştan kesiyor. */}
      {!verdict && attempts.length > 0 && (
        <section className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Denenenler
          </p>
          {attempts.map((attempt) => (
            <div
              key={attempt.id}
              className="rounded-lg border border-border bg-surface px-3 py-2"
            >
              <p className="font-semibold text-fg">
                {attempt.response?.result.resolvedPlayer || attempt.name}
              </p>
              <p className="text-xs text-muted">
                {attempt.response?.result.explanation ??
                  attempt.error?.message ??
                  "Doğrulanmadı"}
              </p>
            </div>
          ))}
        </section>
      )}

      {error && (
        <LimitNotice
          // Yeni hata = yeni geri sayım; bileşen baştan kurulsun.
          key={`${error.info?.kind ?? "err"}:${error.info?.retryAfterSec ?? 0}`}
          info={error.info}
          message={error.message}
          onRetry={onRetry}
          onOpenSettings={onOpenSettings}
        />
      )}

      {/* AI cevap veremediyse oyun durmaz — kararı masaya bırakırız. */}
      {error && (
        <p className="text-center text-sm text-muted">
          Yapay zekâ cevap veremedi. Bu turu kendi aranızda karara bağlayabilirsiniz.
        </p>
      )}

      {quickPlay ? (
        <div className="flex gap-2">
          <Button variant="primary" size="lg" className="flex-1" onClick={onNext}>
            Sonraki eşleşme →
          </Button>
          <Button variant="ghost" size="lg" onClick={onQuit}>
            Bitir
          </Button>
        </div>
      ) : (
        <section className="space-y-2">
          <p className="text-center text-xs font-semibold uppercase tracking-wider text-muted">
            Puan kime gitsin?
          </p>
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}
          >
            {players.map((p, i) => (
              <Button key={p.id} variant="success" onClick={() => onAward(i)}>
                {p.name} +1
              </Button>
            ))}
          </div>
          <Button variant="danger" className="w-full" onClick={onReject}>
            Kimse bilemedi
          </Button>
        </section>
      )}

      <div className="space-y-3 border-t border-border pt-4">
        {!suggestions && !loadingSuggestions && (
          <Button variant="ghost" className="w-full" onClick={onPass}>
            🔎 Bu eşleşmenin cevaplarını göster
          </Button>
        )}

        {loadingSuggestions && (
          <div className="flex items-center justify-center gap-3 rounded-xl bg-surface px-4 py-5 text-muted">
            <Spinner /> Ortak oyuncular aranıyor…
          </div>
        )}

        {suggestions && <SuggestionList suggestions={suggestions} />}
      </div>
    </div>
  );
}

function SuggestionList({ suggestions }: { suggestions: SuggestResponse }) {
  const { players, note } = suggestions.result;

  return (
    <div className="animate-rise space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
        Ortak oyuncular
      </p>

      {players.length === 0 ? (
        <p className="rounded-lg bg-surface px-3 py-3 text-sm text-muted">
          {note || "Bu eşleşme için ortak oyuncu bulunamadı."}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {players.map((p, i) => (
            <li key={`${p.name}-${i}`} className="rounded-lg bg-surface px-3 py-2">
              <p className="font-semibold text-fg">{p.name}</p>
              <p className="mt-0.5 text-sm text-muted">
                {p.sideA} · {p.sideB}
              </p>
            </li>
          ))}
        </ul>
      )}

      {note && players.length > 0 && (
        <p className="text-xs text-muted">{note}</p>
      )}

      {suggestions.sources.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions.sources.map((s) => (
            <a
              key={s.url}
              href={s.url}
              target="_blank"
              rel="noreferrer noopener"
              className="rounded-full border border-border bg-bg-elev px-2.5 py-1 text-xs text-muted hover:text-fg"
            >
              🔗 {s.title.length > 34 ? `${s.title.slice(0, 34)}…` : s.title}
            </a>
          ))}
        </div>
      )}

      {suggestions.grounding.searchSuggestionsHtml && (
        <div
          className="google-suggestions"
          dangerouslySetInnerHTML={{
            __html: suggestions.grounding.searchSuggestionsHtml,
          }}
        />
      )}
    </div>
  );
}
