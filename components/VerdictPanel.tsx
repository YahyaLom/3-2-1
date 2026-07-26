"use client";

import type { Stint, VerifyResponse } from "@/lib/ai/schemas";
import type { Verdict } from "@/lib/game/types";
import { cn } from "@/lib/utils";

/**
 * AI'ın kararı ve KANITI.
 *
 * Tasarımın temel ilkesi: AI hakem, hakim değil. Burada gösterilen her şey
 * masadakilerin kendi kararını verebilmesi için — dönemler, türleri, yıllar
 * ve kaynak bağlantıları. Puanı veren buton bu panelin dışında, çünkü son
 * söz her zaman insanlarda.
 */

const VERDICT_STYLE: Record<Verdict, { label: string; icon: string; cls: string }> = {
  evet: { label: "DOĞRU", icon: "✅", cls: "border-evet/50 bg-evet/10 text-evet" },
  hayir: { label: "YANLIŞ", icon: "❌", cls: "border-hayir/50 bg-hayir/10 text-hayir" },
  belirsiz: {
    label: "EMİN DEĞİLİM",
    icon: "🤔",
    cls: "border-belirsiz/50 bg-belirsiz/10 text-belirsiz",
  },
};

const KIND_LABEL: Record<Stint["kind"], string> = {
  seniorluk: "A takımı",
  kiralik: "kiralık",
  altyapi: "altyapı",
};

const KIND_STYLE: Record<Stint["kind"], string> = {
  seniorluk: "border-pitch/40 text-pitch",
  kiralik: "border-belirsiz/40 text-belirsiz",
  altyapi: "border-muted/40 text-muted",
};

const CONFIDENCE_LABEL: Record<string, string> = {
  yuksek: "yüksek güven",
  orta: "orta güven",
  dusuk: "düşük güven",
};

export function VerdictPanel({ response }: { response: VerifyResponse }) {
  const { result, sources, grounding, warning } = response;
  const style = VERDICT_STYLE[result.verdict as Verdict] ?? VERDICT_STYLE.belirsiz;

  return (
    <div className="animate-rise space-y-3">
      <div className={cn("rounded-xl border px-4 py-3", style.cls)}>
        <div className="flex items-center gap-3">
          <span className="text-2xl" aria-hidden>
            {style.icon}
          </span>
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-2xl leading-none tracking-wide">
              {style.label}
            </p>
            {result.resolvedPlayer && (
              <p className="mt-1 truncate text-sm text-fg">
                {result.resolvedPlayer}
                <span className="ml-2 text-xs text-muted">
                  {CONFIDENCE_LABEL[result.confidence] ?? result.confidence}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>

      {result.stints.length > 0 && (
        <ul className="space-y-1.5">
          {result.stints.map((stint, i) => (
            <li
              key={`${stint.team}-${i}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-surface px-3 py-2"
            >
              <span className="font-semibold text-fg">{stint.team}</span>
              <span className="font-mono text-sm text-muted">
                {stint.from}–{stint.to}
              </span>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  KIND_STYLE[stint.kind],
                )}
              >
                {KIND_LABEL[stint.kind]}
              </span>
            </li>
          ))}
        </ul>
      )}

      {result.explanation && (
        <p className="text-sm leading-relaxed text-muted">{result.explanation}</p>
      )}

      {warning && (
        <p className="rounded-lg border border-belirsiz/40 bg-belirsiz/10 px-3 py-2 text-xs text-belirsiz">
          ⚠️ {warning}
        </p>
      )}

      {/* Grounding kapalıysa sessizce geçmiyoruz: sonucun neye dayandığı
          kullanıcının bilmesi gereken bir şey. */}
      {!grounding.active && !warning && (
        <p className="rounded-lg border border-belirsiz/40 bg-belirsiz/10 px-3 py-2 text-xs text-belirsiz">
          ⚠️ Bu sonuç için Google araması yapılmadı; modelin hafızasına dayanıyor
          ve hatalı olabilir.
        </p>
      )}

      {sources.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {sources.map((s) => (
            <a
              key={s.url}
              href={s.url}
              target="_blank"
              rel="noreferrer noopener"
              className="rounded-full border border-border bg-bg-elev px-2.5 py-1 text-xs text-muted transition-colors hover:border-pitch/50 hover:text-fg"
              title={s.title}
            >
              🔗 {s.title.length > 34 ? `${s.title.slice(0, 34)}…` : s.title}
            </a>
          ))}
        </div>
      )}

      {/* Google'ın grounding şartları bu bloğun gösterilmesini zorunlu kılıyor. */}
      {grounding.searchSuggestionsHtml && (
        <div
          className="google-suggestions"
          dangerouslySetInnerHTML={{ __html: grounding.searchSuggestionsHtml }}
        />
      )}
    </div>
  );
}
