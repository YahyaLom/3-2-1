"use client";

import { MatchupCard } from "@/components/MatchupCard";
import { MicButton } from "@/components/MicButton";
import { Button, Spinner } from "@/components/ui";
import type { Attempt } from "@/lib/game/store";
import { matchupKey, type Matchup, type Verdict } from "@/lib/game/types";
import type { AudioCapture } from "@/lib/speech/useAudioRecorder";
import { cn } from "@/lib/utils";

export function PlayingScreen({
  matchup,
  remaining,
  continuous,
  attempts,
  onText,
  onAudio,
  onPass,
  onSkip,
  onEndRound,
  onQuit,
}: {
  matchup: Matchup;
  remaining: number | null;
  continuous: boolean;
  attempts: Attempt[];
  onText: (raw: string, alternatives: string[]) => void;
  onAudio: (capture: AudioCapture) => void;
  onPass: () => void;
  onSkip: () => void;
  /** Turu elle kapat (klasik modda "kimse bilemedi" akışına geçer). */
  onEndRound: () => void;
  /** Oyundan tamamen çık. */
  onQuit: () => void;
}) {
  const urgent = remaining !== null && remaining <= 10;
  const pending = attempts.some((a) => a.status === "pending");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 p-4">
      <div className="flex flex-1 flex-col justify-center">
        <MatchupCard matchup={matchup} />
      </div>

      {remaining !== null && (
        <div className="text-center">
          <span
            className={cn(
              "font-[family-name:var(--font-display)] text-4xl tabular-nums transition-colors",
              urgent ? "text-hayir" : "text-muted",
            )}
          >
            {formatClock(remaining)}
          </span>
        </div>
      )}

      {/* Denemeler burada birikir. Yanlış cevap turu kapatmadığı için
          masadakiler ikinci, üçüncü ismi denerken neyin neden tutmadığını
          görebiliyor. */}
      {attempts.length > 0 && <AttemptList attempts={attempts} />}

      <div className="space-y-3 pb-4">
        <MicButton
          continuous={continuous}
          autoStart={continuous}
          restartKey={matchupKey(matchup)}
          busy={pending}
          onText={onText}
          onAudio={onAudio}
        />

        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
          <Button variant="subtle" size="sm" onClick={onPass}>
            Pes ettik, cevapları göster
          </Button>
          <Button variant="subtle" size="sm" onClick={onEndRound}>
            Turu bitir
          </Button>
          <Button variant="subtle" size="sm" onClick={onSkip}>
            Bu eşleşmeyi atla
          </Button>
          <Button variant="subtle" size="sm" onClick={onQuit}>
            Oyunu bitir
          </Button>
        </div>
      </div>
    </div>
  );
}

const VERDICT_BADGE: Record<Verdict, { icon: string; cls: string }> = {
  evet: { icon: "✅", cls: "border-evet/50 bg-evet/10 text-evet" },
  hayir: { icon: "❌", cls: "border-hayir/50 bg-hayir/10 text-hayir" },
  belirsiz: { icon: "🤔", cls: "border-belirsiz/50 bg-belirsiz/10 text-belirsiz" },
};

function AttemptList({ attempts }: { attempts: Attempt[] }) {
  return (
    <ul className="space-y-1.5">
      {attempts.slice(0, 6).map((attempt) => {
        const verdict = attempt.response?.result.verdict as Verdict | undefined;
        const badge = verdict ? VERDICT_BADGE[verdict] : null;

        return (
          <li
            key={attempt.id}
            className={cn(
              "animate-rise flex items-center gap-2.5 rounded-lg border px-3 py-2",
              badge?.cls ?? "border-border bg-surface",
            )}
          >
            <span className="w-5 shrink-0 text-center" aria-hidden>
              {attempt.status === "pending" ? (
                <Spinner className="size-3.5 text-muted" />
              ) : attempt.status === "error" ? (
                "⚠️"
              ) : (
                (badge?.icon ?? "•")
              )}
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-fg">
                {attempt.response?.result.resolvedPlayer || attempt.name}
              </span>
              {attempt.status === "done" && attempt.response?.result.explanation && (
                <span className="block truncate text-xs text-muted">
                  {attempt.response.result.explanation}
                </span>
              )}
              {attempt.status === "error" && (
                <span className="block truncate text-xs text-belirsiz">
                  {attempt.error?.message ?? "Doğrulanamadı"}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
