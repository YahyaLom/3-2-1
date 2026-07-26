"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Oyunun açılışı: 3 → 2 → 1 → ⚽
 *
 * Sokakta oynanan halinde bu sayımı biri yüksek sesle yapıyor. Ekran onun
 * yerini alıyor, bu yüzden hem çok büyük hem sesli.
 *
 * SES–GÖRÜNTÜ SENKRONU: bipler `setTimeout` ile tek tek çalınmıyor. Her bip
 * için ayrı bir `AudioContext` açmak pahalı ve gecikmesi değişken; bu yüzden
 * sesler görüntüden kayıyordu. Artık TEK bir bağlam açılıyor ve dört bip
 * `ctx.currentTime` üzerinden örnek hassasiyetinde önceden zamanlanıyor.
 * Görsel adımlar da aynı taban zamana göre kuruluyor.
 */

const STEP_MS = 800;
/** Ses motorunun hazırlanması için küçük emniyet payı; görsele de uygulanır. */
const LEAD_MS = 60;
const HOLD_MS = 500;

export function Countdown({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<number | null>(null);

  // Zamanlayıcılar bir kez kurulur; geri çağrının en güncel hâli ref üzerinden
  // okunur ve ref'e render sırasında değil, efektte yazılır.
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const stopAudio = scheduleBeeps();
    const timers: ReturnType<typeof setTimeout>[] = [];

    // 3, 2, 1, ⚽ — biplerle aynı ofsetlerde.
    for (let i = 0; i <= 3; i++) {
      timers.push(
        setTimeout(() => setStep(3 - i), LEAD_MS + STEP_MS * i),
      );
    }
    timers.push(
      setTimeout(() => doneRef.current(), LEAD_MS + STEP_MS * 3 + HOLD_MS),
    );

    return () => {
      timers.forEach(clearTimeout);
      stopAudio();
    };
  }, []);

  return (
    <div className="no-select flex min-h-dvh flex-col items-center justify-center">
      <p className="mb-4 text-sm font-semibold uppercase tracking-[0.3em] text-muted">
        Hazır ol
      </p>
      <div
        key={step ?? "bos"}
        className="animate-count-in font-[family-name:var(--font-display)] leading-none text-pitch"
        style={{ fontSize: "clamp(8rem, 40vw, 22rem)" }}
      >
        {step === null ? " " : step === 0 ? "⚽" : step}
      </div>
    </div>
  );
}

/**
 * Dört bipi tek bir AudioContext üzerinde önceden zamanlar.
 * Geri dönen fonksiyon bağlamı kapatır (tur atlanırsa ses de kesilir).
 */
function scheduleBeeps(): () => void {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return () => {};

    const ctx = new Ctor();
    void ctx.resume();

    const base = ctx.currentTime + LEAD_MS / 1000;

    for (let i = 0; i <= 3; i++) {
      const last = i === 3;
      const at = base + (STEP_MS / 1000) * i;
      const duration = last ? 0.24 : 0.1;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = last ? 880 : 440;

      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.3, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + duration + 0.02);
    }

    return () => void ctx.close().catch(() => {});
  } catch {
    // Sessiz mod, izin yok ya da desteklenmiyor — oyun sessizce akmaya devam eder.
    return () => {};
  }
}
