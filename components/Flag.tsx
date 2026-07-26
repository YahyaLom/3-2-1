"use client";

import { useSyncExternalStore } from "react";
import { flagEmoji } from "@/lib/game/types";
import { cn } from "@/lib/utils";

/**
 * Bayrak gösterimi — platforma göre emoji ya da ülke kodu rozeti.
 *
 * Windows ülke bayrağı emojilerini RENDER ETMİYOR: 🇪🇸 yerine "ES" harflerini,
 * İngiltere/İskoçya gibi alt birim bayraklarında ise hiçbir şey göstermiyor.
 * Oyunun ekranı bir dizüstünde de durabileceği için buna güvenemeyiz.
 *
 * Bu yüzden desteği bir kez ölçüp, desteklenmiyorsa okunaklı bir kod rozetine
 * düşüyoruz. Telefonlarda (Android/iOS) gerçek bayraklar görünmeye devam eder.
 */

/** Alt birimlerin iki harfli karşılığı yok; kısaltmalarını elle veriyoruz. */
const SHORT_CODES: Record<string, string> = {
  "GB-ENG": "ENG",
  "GB-SCT": "SCO",
  "GB-WLS": "WAL",
};

function shortCode(code: string): string {
  return SHORT_CODES[code.toUpperCase()] ?? code.toUpperCase().slice(0, 3);
}

/**
 * Bayrak emojisi destekleniyor mu?
 *
 * İki bölgesel gösterge harfi destekleniyorsa TEK bir bayrak glifine birleşir
 * ve genişliği, harflerin ayrı ayrı genişliğinin toplamından belirgin şekilde
 * küçük olur. Desteklenmiyorsa iki ayrı harf olarak çizilir.
 */
let cachedSupport: boolean | null = null;

function detectFlagSupport(): boolean {
  if (cachedSupport !== null) return cachedSupport;

  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return (cachedSupport = false);

    ctx.font = "32px sans-serif";
    const pair = ctx.measureText("\u{1F1F9}\u{1F1F7}").width; // 🇹🇷
    const single = ctx.measureText("\u{1F1F9}").width; // 🇹 tek başına
    cachedSupport = pair > 0 && pair < single * 1.6;
  } catch {
    cachedSupport = false;
  }
  return cachedSupport;
}

const NEVER_CHANGES = () => () => {};
const serverSupport = () => false;

/**
 * Emoji ve rozet farklı ölçeklerde okunur: emoji tek bir glif olduğu için
 * büyük punto ister, rozet ise metin olduğu için çok daha küçükte okunur.
 * Bu yüzden boyutu `className` ile dışarıdan almak yerine burada eşliyoruz.
 */
const EMOJI_SIZE = { sm: "text-xl", md: "text-3xl sm:text-5xl" } as const;
const BADGE_SIZE = {
  sm: "text-[10px] px-1.5 py-px",
  md: "text-sm sm:text-base px-2.5 py-0.5",
} as const;

export function Flag({
  code,
  size = "md",
}: {
  code: string;
  size?: "sm" | "md";
}) {
  // Sunucuda her zaman rozet; hidrasyondan sonra platform desteğine göre emoji.
  const supported = useSyncExternalStore(
    NEVER_CHANGES,
    detectFlagSupport,
    serverSupport,
  );

  if (supported) {
    return (
      <span className={EMOJI_SIZE[size]} aria-hidden>
        {flagEmoji(code)}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border border-border bg-bg-elev font-semibold uppercase leading-snug tracking-widest text-muted",
        BADGE_SIZE[size],
      )}
      aria-hidden
    >
      {shortCode(code)}
    </span>
  );
}
