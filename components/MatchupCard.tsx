"use client";

import { Flag } from "@/components/Flag";
import { matchupSides, type Matchup } from "@/lib/game/types";
import { cn } from "@/lib/utils";

/**
 * Turun kalbi: iki şart yan yana.
 *
 * Tipografi bilerek devasa — ekran odanın ortasında duruyor ve 3 metre
 * uzaktan okunması gerekiyor.
 */
export function MatchupCard({
  matchup,
  compact = false,
}: {
  matchup: Matchup;
  compact?: boolean;
}) {
  const [left, right] = matchupSides(matchup);

  return (
    <div
      className={cn(
        "flex w-full items-stretch justify-center",
        compact ? "gap-3" : "flex-col gap-3 sm:flex-row sm:gap-4",
      )}
    >
      <Side side={left} align="left" compact={compact} />

      <div className="flex items-center justify-center">
        <span
          className={cn(
            "font-[family-name:var(--font-display)] text-muted",
            compact ? "text-sm" : "text-xl sm:text-3xl",
          )}
        >
          VS
        </span>
      </div>

      <Side side={right} align="right" compact={compact} />
    </div>
  );
}

function Side({
  side,
  align,
  compact,
}: {
  side: { name: string; code: string; sub: string };
  align: "left" | "right";
  compact: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center rounded-xl border border-border bg-surface text-center",
        compact ? "px-3 py-2" : "px-4 py-6 sm:py-10",
        align === "left" ? "animate-slide-left" : "animate-slide-right",
      )}
    >
      <Flag code={side.code} size={compact ? "sm" : "md"} />
      <span
        className="mt-1 font-[family-name:var(--font-display)] uppercase leading-[1.05] text-fg"
        style={{
          fontSize: compact
            ? "clamp(0.9rem, 3vw, 1.1rem)"
            : "clamp(1.75rem, 6vw, 4.5rem)",
        }}
      >
        {side.name}
      </span>
      {!compact && (
        <span className="mt-2 text-xs uppercase tracking-widest text-muted sm:text-sm">
          {side.sub}
        </span>
      )}
    </div>
  );
}
