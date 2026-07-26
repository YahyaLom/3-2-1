"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { GEMINI, type LLMErrorInfo } from "@/lib/llm/types";
import { cn } from "@/lib/utils";

/**
 * Sağlayıcı hatalarını eyleme dönüştüren kart.
 *
 * Gemini'nin ücretsiz katmanında "kota doldu" en sık karşılaşılacak hata ve
 * kullanıcının yapması gereken şey hataya göre değişiyor: günlük kota
 * dolduysa beklemek işe yaramaz (model değiştir), dakikalık limitse
 * beklemek yeterli. Bu ayrımı kullanıcıya biz yapmalıyız.
 */

const TONE: Record<string, string> = {
  quota: "border-belirsiz/40 bg-belirsiz/10 text-belirsiz",
  rateLimit: "border-belirsiz/40 bg-belirsiz/10 text-belirsiz",
  auth: "border-hayir/40 bg-hayir/10 text-hayir",
  modelNotFound: "border-hayir/40 bg-hayir/10 text-hayir",
};

export function LimitNotice({
  info,
  message,
  onRetry,
  onOpenSettings,
  className,
}: {
  info: LLMErrorInfo | null;
  message: string;
  onRetry?: () => void;
  onOpenSettings?: () => void;
  className?: string;
}) {
  // Başlangıç değeri props'tan okunur; yeni bir hata geldiğinde bileşen
  // çağrı yerindeki `key` sayesinde yeniden kurulur, böylece geri sayımı
  // efekt içinden senkronlamaya gerek kalmaz.
  const [wait, setWait] = useState(() => info?.retryAfterSec ?? 0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const tone = (info && TONE[info.kind]) ?? "border-border bg-surface text-muted";
  const actions = info?.actions ?? [];
  const retryBlocked = wait > 0;

  return (
    <div className={cn("rounded-xl border p-4", tone, className)}>
      <p className="font-semibold text-fg">{info?.title ?? "Bir sorun oluştu"}</p>
      <p className="mt-1 text-sm text-muted">{info?.message ?? message}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {onRetry && (actions.includes("retry") || actions.includes("waitRetry")) && (
          <Button size="sm" variant="ghost" onClick={onRetry} disabled={retryBlocked}>
            {retryBlocked ? `Tekrar dene (${wait} sn)` : "Tekrar dene"}
          </Button>
        )}
        {onOpenSettings &&
          (actions.includes("openSettings") || actions.includes("switchModel")) && (
            <Button size="sm" variant="ghost" onClick={onOpenSettings}>
              {actions.includes("switchModel") ? "Model değiştir" : "Ayarları aç"}
            </Button>
          )}
        {actions.includes("upgradePlan") && (
          <a
            href={GEMINI.billingUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center rounded-md border border-border px-3 py-1.5 text-sm text-muted hover:text-fg"
          >
            Kotayı yükselt ↗
          </a>
        )}
      </div>

      {info?.providerMessage && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-muted hover:text-fg">
            Teknik ayrıntı
          </summary>
          <p className="mt-2 break-words rounded-md bg-bg-elev p-2 font-mono text-[11px] text-muted">
            {info.providerMessage}
          </p>
        </details>
      )}
    </div>
  );
}
