"use client";

import { MatchupCard } from "@/components/MatchupCard";
import { Button } from "@/components/ui";
import type { Player, Round } from "@/lib/game/types";
import { cn } from "@/lib/utils";

const OUTCOME_LABEL: Record<Round["outcome"], { text: string; cls: string }> = {
  dogru: { text: "Bilindi", cls: "text-evet" },
  yanlis: { text: "Bilinemedi", cls: "text-hayir" },
  pas: { text: "Pas geçildi", cls: "text-belirsiz" },
  "sure-doldu": { text: "Süre doldu", cls: "text-muted" },
};

export function Scoreboard({
  players,
  history,
  onAdjust,
  onNextRound,
  onEndGame,
}: {
  players: Player[];
  history: Round[];
  onAdjust: (playerIndex: number, delta: number) => void;
  onNextRound: () => void;
  onEndGame: () => void;
}) {
  const best = Math.max(0, ...players.map((p) => p.score));

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 p-4 pb-28">
      <h2 className="text-center font-[family-name:var(--font-display)] text-3xl uppercase tracking-wide">
        Skor
      </h2>

      <ul className="space-y-2">
        {players.map((p, i) => (
          <li
            key={p.id}
            className={cn(
              "flex items-center gap-3 rounded-xl border px-4 py-3",
              p.score === best && best > 0
                ? "border-pitch/50 bg-pitch/8"
                : "border-border bg-surface",
            )}
          >
            <span className="min-w-0 flex-1 truncate font-semibold text-fg">
              {p.name}
            </span>
            <span className="font-[family-name:var(--font-display)] text-3xl tabular-nums text-pitch">
              {p.score}
            </span>
            {/* İnsan hakem her şeyin üstünde: AI yanılırsa skor elle düzeltilir. */}
            <span className="flex gap-1">
              <Button
                size="sm"
                variant="subtle"
                onClick={() => onAdjust(i, -1)}
                aria-label={`${p.name} puanını azalt`}
              >
                −
              </Button>
              <Button
                size="sm"
                variant="subtle"
                onClick={() => onAdjust(i, 1)}
                aria-label={`${p.name} puanını artır`}
              >
                +
              </Button>
            </span>
          </li>
        ))}
      </ul>

      <div className="flex gap-2">
        <Button variant="primary" size="lg" className="flex-1" onClick={onNextRound}>
          Sonraki tur →
        </Button>
        <Button variant="ghost" size="lg" onClick={onEndGame}>
          Bitir
        </Button>
      </div>

      {history.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Geçmiş turlar
          </h3>
          {history.slice(0, 12).map((round) => {
            const outcome = OUTCOME_LABEL[round.outcome];
            const winner = players.find((p) => p.id === round.awardedTo);
            return (
              <div
                key={round.id}
                className="rounded-lg border border-border bg-surface p-3"
              >
                <MatchupCard matchup={round.matchup} compact />
                <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm">
                  <span className={outcome.cls}>{outcome.text}</span>
                  {round.resolvedPlayer && (
                    <span className="text-fg">· {round.resolvedPlayer}</span>
                  )}
                  {winner && <span className="text-muted">· {winner.name} +1</span>}
                </p>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
