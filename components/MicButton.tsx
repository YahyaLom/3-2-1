"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Button, Input, Spinner } from "@/components/ui";
import { useAudioRecorder, type AudioCapture } from "@/lib/speech/useAudioRecorder";
import { useSpeechRecognition, type SpeechCapture } from "@/lib/speech/useSpeechRecognition";
import { cn } from "@/lib/utils";

/**
 * Tahmin girişi — üç katman, hiçbiri kilitlenmiyor.
 *
 *  1. Web Speech API (varsayılan): bedava, anlık, 5 alternatif üretir.
 *  2. Gemini ses girişi: YALNIZCA tarayıcı dikte edemiyorsa (iPhone Safari gibi)
 *     otomatik devreye girer. Web Speech çalışırken elle tetiklenmez.
 *  3. Elle yazma: her zaman görünür. Mikrofon izni yoksa, ortam gürültülüyse
 *     ya da isim bir türlü anlaşılmıyorsa çıkış yolu.
 *
 * İki çalışma biçimi var:
 *  - "push"       → basılı tut, bırakınca gönder. Sıralı ve kontrollü.
 *  - "continuous" → tur boyunca mikrofon açık. Söylenen her isim yakalanır,
 *                   doğrulama arka planda dönerken dinleme kesilmez.
 */
export function MicButton({
  continuous = false,
  autoStart = false,
  /** Değişince sürekli dinleme yeniden başlar (yeni tur). */
  restartKey,
  busy = false,
  disabled,
  onText,
  onAudio,
}: {
  continuous?: boolean;
  autoStart?: boolean;
  restartKey?: string;
  /** Arka planda doğrulama sürüyor mu? Sürekli modda mikrofonu KAPATMAZ. */
  busy?: boolean;
  disabled?: boolean;
  onText: (raw: string, alternatives: string[]) => void;
  onAudio: (capture: AudioCapture) => void;
}) {
  const [typed, setTyped] = useState("");

  const speech = useSpeechRecognition(
    (c: SpeechCapture) => onText(c.transcript, c.alternatives),
    { continuous },
  );
  const recorder = useAudioRecorder(onAudio);

  // Tarayıcı dikte edemiyorsa — ya da nesne var ama kurulamıyorsa (iPhone
  // Safari'de `webkitSpeechRecognition` var, çoğu zaman açılmıyor) — doğrudan
  // ses kaydına düşüyoruz. `unusable` olmadan o cihazlarda çıkış yolu yoktu.
  const speechUsable = speech.isSupported && !speech.unusable;
  const useRecorder = !speechUsable;
  const active = useRecorder ? recorder.recording : speech.listening;
  const processing = recorder.processing;
  const micError = speech.error || recorder.error;
  // Dikte kurulamıyor VE ses kaydı da yoksa mikrofon düğmesini hiç gösterme;
  // `speech.isSupported`'a bakmak iPhone'da çalışmayan bir düğme bırakıyordu.
  const micAvailable = speechUsable || recorder.isSupported;

  // Sürekli modda tur başlar başlamaz mikrofonu aç. "Oyunu başlat"a basılmış
  // olduğu için sayfada kullanıcı etkileşimi zaten var; tarayıcı engellemiyor.
  const startRef = useRef(speech.start);
  const stopRef = useRef(speech.stop);
  useEffect(() => {
    startRef.current = speech.start;
    stopRef.current = speech.stop;
  }, [speech.start, speech.stop]);

  useEffect(() => {
    if (!continuous || !autoStart || !speechUsable || disabled) return;

    // Kısa gecikme iki işe yarıyor: React geliştirme modunda efektler iki kez
    // bağlandığı için ilk zamanlayıcı hiç ateşlenmeden iptal oluyor (yoksa
    // milisaniyeler içinde başlat–kapat–başlat olup tarayıcının mikrofon
    // göstergesi yanıp sönüyordu), ve eşleşme ekrana oturduktan sonra
    // açılması daha doğal duruyor.
    const timer = setTimeout(() => startRef.current(), 250);
    return () => {
      clearTimeout(timer);
      stopRef.current();
    };
  }, [continuous, autoStart, speechUsable, disabled, restartKey]);

  const press = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (disabled || processing) return;
    // Parmak düğmeden birkaç piksel kayınca olaylar yine buraya gelsin.
    // Yakalama olmadan mobilde en ufak kayma `pointerleave` üretip kaydı
    // yarıda kesiyordu.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Yakalama desteklenmiyorsa da akış bozulmasın.
    }
    if (useRecorder) void recorder.start();
    else speech.start();
  };

  const release = () => {
    if (useRecorder) recorder.stop();
    else speech.stop();
  };

  const submitTyped = () => {
    const value = typed.trim();
    if (!value) return;
    setTyped("");
    onText(value, []);
  };

  // `onPointerLeave` bilerek YOK: işi `setPointerCapture` yapıyor. Yakalama
  // kaybedilirse (sistem araya girdi, ekran döndü) `lostpointercapture` bırakma
  // ile aynı anlama geliyor.
  const pushHandlers = {
    onPointerDown: press,
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };

  return (
    <div className="w-full space-y-3">
      {micAvailable && (
        <div className="flex flex-col items-center gap-2">
          {continuous && speechUsable ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => (active ? speech.stop() : speech.start())}
              className={cn(
                "no-select flex w-full items-center justify-center gap-3 rounded-xl px-6 py-5 text-lg font-semibold transition-colors",
                "disabled:pointer-events-none disabled:opacity-40",
                active
                  ? "animate-pulse-ring bg-pitch/15 text-pitch ring-1 ring-pitch/50"
                  : "bg-surface-hi text-muted hover:bg-[#243530]",
              )}
            >
              {active ? (
                <>🎙️ Dinliyorum — söylemeye devam edin</>
              ) : (
                <>🎤 Mikrofonu aç</>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={disabled || processing}
              {...pushHandlers}
              onContextMenu={(e) => e.preventDefault()}
              className={cn(
                "no-select flex w-full items-center justify-center gap-3 rounded-xl px-6 py-5 text-lg font-semibold transition-colors touch-none",
                "disabled:pointer-events-none disabled:opacity-40",
                active
                  ? "animate-pulse-ring bg-pitch text-[#04140b]"
                  : "bg-surface-hi text-fg hover:bg-[#243530]",
              )}
            >
              {processing ? (
                <>
                  <Spinner /> Ses gönderiliyor…
                </>
              ) : active ? (
                <>🎙️ Dinliyorum… bırakınca gönderilir</>
              ) : (
                <>🎤 Basılı tut ve futbolcuyu söyle</>
              )}
            </button>
          )}

          {/* Konuşurken canlı metin: masadakiler ne anlaşıldığını görsün. */}
          <p className="h-5 text-sm text-muted" aria-live="polite">
            {speech.interim || (busy && continuous ? "Kenarda doğrulanıyor…" : "")}
          </p>
        </div>
      )}

      {micError && <p className="text-center text-sm text-belirsiz">{micError}</p>}

      <div className="flex gap-2">
        <Input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submitTyped()}
          placeholder={micAvailable ? "…ya da futbolcuyu yaz" : "Futbolcu adını yaz"}
          disabled={disabled}
          aria-label="Futbolcu adı"
        />
        <Button variant="primary" onClick={submitTyped} disabled={disabled || !typed.trim()}>
          Gönder
        </Button>
      </div>
    </div>
  );
}
