"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Tarayıcının yerleşik konuşma tanıması (Web Speech API).
 *
 * Bedava ve anlık — ama Chromium dışında güvenilir değil, iPhone Safari'de
 * hiç yok. Desteklenmiyorsa `isSupported: false` döner ve arayüz Gemini ses
 * yoluna düşer.
 *
 * KRİTİK: `maxAlternatives = 5` ve beş alternatifin HEPSİ yukarı taşınır.
 * Türkçe konuşmadan yabancı futbolcu ismi çıkarırken doğru sonuç çoğu zaman
 * 1. sırada değil, 3. sırada oluyor ("Zlatan Ibrahimović" → "Salatan
 * İbrahimoviç"). Alternatifleri Gemini'ye verip kimin kastedildiğini ona
 * çözdürüyoruz.
 */

// Web Speech API lib.dom'da hâlâ satıcı önekli; asgari tipleri kendimiz veriyoruz.
interface SpeechAlternative {
  transcript: string;
  confidence: number;
}
interface SpeechResult {
  readonly length: number;
  isFinal: boolean;
  [index: number]: SpeechAlternative;
}
interface SpeechResultList {
  readonly length: number;
  [index: number]: SpeechResult;
}
interface SpeechEvent extends Event {
  resultIndex: number;
  results: SpeechResultList;
}
interface SpeechErrorEvent extends Event {
  error: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface SpeechCapture {
  /** En olası metin. */
  transcript: string;
  /** Tümü (en olasıdan aza), Gemini'ye gönderilir. */
  alternatives: string[];
}

export interface UseSpeechRecognition {
  isSupported: boolean;
  listening: boolean;
  /** Konuşurken oluşan canlı metin — ekranda gösterilir. */
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
}

/**
 * Yetenek tespiti `useSyncExternalStore` ile yapılıyor: sunucuda `false`,
 * hidrasyondan sonra gerçek değer. Efekt içinde `setState` etmeye gerek
 * kalmıyor ve hidrasyon uyuşmazlığı da oluşmuyor.
 */
const NEVER_CHANGES = () => () => {};
const clientHasSpeech = () => getCtor() !== null;
const serverHasSpeech = () => false;

/** Tarayıcı dikte destekliyor mu? (Kurulum ekranı da bunu soruyor.) */
export function useSpeechSupported(): boolean {
  return useSyncExternalStore(NEVER_CHANGES, clientHasSpeech, serverHasSpeech);
}

/** Yeniden başlatmayı bırakmamız gereken, kalıcı hatalar. */
const FATAL_ERRORS = new Set(["not-allowed", "service-not-allowed", "audio-capture"]);

export interface SpeechOptions {
  /**
   * Sürekli dinleme: tur boyunca mikrofon açık kalır, duyulan her isim ayrı
   * bir yakalama olarak yukarı taşınır. Tarayıcı sessizlikte oturumu
   * kendiliğinden kapattığı için otomatik yeniden başlatılır.
   */
  continuous?: boolean;
}

export function useSpeechRecognition(
  onCapture: (capture: SpeechCapture) => void,
  options: SpeechOptions = {},
): UseSpeechRecognition {
  const isSupported = useSyncExternalStore(
    NEVER_CHANGES,
    clientHasSpeech,
    serverHasSpeech,
  );
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  /** Dinlemeye DEVAM etmeli miyiz? `onend` yeniden başlatma kararını buna bakarak verir. */
  const wantsToListenRef = useRef(false);

  /**
   * Yeniden başlatma geri çekilmesi.
   *
   * Sabit kısa gecikmeyle yeniden başlatmak, oturum hemen kapandığında
   * (mikrofon henüz hazır değil, ses gelmiyor) saniyede birkaç kez
   * başlat–kapat döngüsüne giriyordu; tarayıcının "mikrofon kullanılıyor"
   * göstergesi bu yüzden hızlıca yanıp sönüyordu. Oturum kısa sürdüyse
   * bekleme süresini artırıyor, sağlıklı bir oturumdan sonra sıfırlıyoruz.
   */
  const startedAtRef = useRef(0);
  const backoffRef = useRef(0);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // "En güncel callback/ayar" kalıbı — ref'e render sırasında değil, efektte yazılır.
  const captureRef = useRef(onCapture);
  useEffect(() => {
    captureRef.current = onCapture;
  }, [onCapture]);

  const continuousRef = useRef(options.continuous ?? false);
  useEffect(() => {
    continuousRef.current = options.continuous ?? false;
  }, [options.continuous]);

  /**
   * `onend` kendini yeniden başlatabilmek için `launch`'a ihtiyaç duyuyor;
   * doğrudan çağırmak "declared before use" oluyor, bu yüzden ref üzerinden.
   */
  const launchRef = useRef<() => void>(() => {});

  const launch = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) {
      setError("Bu tarayıcı dikte desteklemiyor.");
      return;
    }

    // Bekleyen bir yeniden başlatma varsa iptal et, yoksa iki oturum üst üste
    // binip birbirini kapatıyor.
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    // Önceki oturum hâlâ açıksa temizle — üst üste basmalarda takılmasın.
    recognitionRef.current?.abort();

    const recognition = new Ctor();
    recognition.lang = "tr-TR";
    recognition.continuous = continuousRef.current;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;

    recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      if (!result) return;

      if (!result.isFinal) {
        setInterim(result[0]?.transcript ?? "");
        return;
      }

      const alternatives: string[] = [];
      for (let i = 0; i < result.length; i++) {
        const text = result[i]?.transcript?.trim();
        if (text && !alternatives.includes(text)) alternatives.push(text);
      }

      setInterim("");
      if (alternatives.length > 0) {
        // Sonuç aldıysak oturum sağlıklı demektir; geri çekilmeyi sıfırla.
        backoffRef.current = 0;
        captureRef.current({
          transcript: alternatives[0],
          alternatives: alternatives.slice(1),
        });
      }
    };

    recognition.onerror = (event) => {
      setInterim("");
      // "no-speech" sürekli modda normaldir; kullanıcıyı uyarmaya gerek yok.
      if (continuousRef.current && event.error === "no-speech") return;
      if (FATAL_ERRORS.has(event.error)) wantsToListenRef.current = false;
      const message = errorMessage(event.error);
      if (message) setError(message);
    };

    recognition.onend = () => {
      setInterim("");

      // Tarayıcı sessizlik yüzünden kapattıysa ve hâlâ dinlemek istiyorsak
      // yeniden aç. Bu olmadan "sürekli" mod birkaç saniyede sessizce ölüyor.
      if (wantsToListenRef.current && continuousRef.current) {
        const lived = Date.now() - startedAtRef.current;
        backoffRef.current =
          lived > 2000 ? 0 : Math.min(Math.max(backoffRef.current * 2, 300), 2500);

        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          restartTimerRef.current = null;
          if (wantsToListenRef.current) launchRef.current();
        }, backoffRef.current);
        return;
      }

      wantsToListenRef.current = false;
      setListening(false);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
      startedAtRef.current = Date.now();
      setListening(true);
    } catch {
      // Zaten çalışıyorsa start() istisna atar; sessizce yut.
    }
  }, []);

  useEffect(() => {
    launchRef.current = launch;
  }, [launch]);

  const start = useCallback(() => {
    // Zaten dinliyorsak yeniden kurmayalım. React geliştirme modunda efektler
    // iki kez bağlanıyor; bu koruma olmadan mikrofon açılıp hemen kapanıyor.
    if (wantsToListenRef.current && recognitionRef.current) return;

    wantsToListenRef.current = true;
    backoffRef.current = 0;
    setError(null);
    setInterim("");
    launch();
  }, [launch]);

  const stop = useCallback(() => {
    wantsToListenRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  }, []);

  useEffect(
    () => () => {
      wantsToListenRef.current = false;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    },
    [],
  );

  return { isSupported, listening, interim, error, start, stop };
}

function errorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verip tekrar deneyin.";
    case "no-speech":
      return "Ses algılanmadı. Biraz daha yüksek sesle tekrar deneyin.";
    case "audio-capture":
      return "Mikrofon bulunamadı.";
    case "network":
      return "Dikte servisine ulaşılamadı. İnternet bağlantınızı kontrol edin.";
    case "aborted":
      return "";
    default:
      return "Dikte başarısız oldu. Yazarak da girebilirsiniz.";
  }
}
