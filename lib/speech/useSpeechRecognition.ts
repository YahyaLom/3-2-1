"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Tarayıcının yerleşik konuşma tanıması (Web Speech API).
 *
 * Bedava ve anlık — ama Chromium dışında güvenilir değil, iPhone Safari'de
 * nesne var ama çoğu zaman çalışmıyor. Kurulamıyorsa `unusable: true` döner
 * ve arayüz Gemini ses yoluna düşer.
 *
 * KRİTİK: `maxAlternatives = 5` ve beş alternatifin HEPSİ yukarı taşınır.
 * Türkçe konuşmadan yabancı futbolcu ismi çıkarırken doğru sonuç çoğu zaman
 * 1. sırada değil, 3. sırada oluyor ("Zlatan Ibrahimović" → "Salatan
 * İbrahimoviç"). Alternatifleri Gemini'ye verip kimin kastedildiğini ona
 * çözdürüyoruz.
 *
 * TURLAR ARASI DAYANIKLILIK: bu kancanın en sık kırıldığı yer ikinci tur.
 * Tarayıcının dikte servisi tek oturumluk bir kaynak gibi davranıyor; önceki
 * turun oturumu tam kapanmadan yenisi açılırsa `start()` istisna atıyor. Bu
 * yüzden burada üç kural var:
 *
 *  1. Oturum bırakılırken geri çağrıları SÖKÜLÜR. Sökülmezse eski oturumun
 *     `onend`'i yeni oturum başladıktan sonra ateşlenip onu kapatıyor.
 *  2. Kapatma `abort()` ile yapılır (sürekli modda), çünkü `stop()` mikrofonu
 *     son sonuç gelene kadar bırakmıyor ve sonraki tur ona çarpıyor.
 *  3. `start()` istisna atarsa durum SIFIRLANIR ve yeniden denenir. Eskiden
 *     istisna sessizce yutuluyordu; `recognitionRef` hiç başlamamış bir
 *     nesneye takılı kalıyor, `onend` hiç gelmiyor ve "zaten dinliyoruz"
 *     koruması her `start()` çağrısını geri çeviriyordu — mikrofon da,
 *     "Mikrofonu aç" düğmesi de o turdan sonra ölüyordu.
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
  onstart: (() => void) | null;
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
  /**
   * API var ama bu cihazda kurulamıyor (iPhone Safari, oturum sürekli ölüyor).
   * Arayüz bunu görünce Gemini ses kaydı yoluna düşer.
   */
  unusable: boolean;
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

/**
 * Dikte motorunun bu cihazda hiç kurulamadığı hatalar — ses kaydına düşülür.
 * `not-allowed` ve `audio-capture` buraya girmiyor: ikisi de mikrofonun kendisiyle
 * ilgili, ses kaydı da aynı duvara toslar.
 */
const FALLBACK_ERRORS = new Set(["service-not-allowed"]);

/** Bu kadar kısa yaşayan oturum hiç açılmamış sayılır. */
const STILLBORN_MS = 500;
/** Üst üste bu kadar ölü oturumdan sonra dikteden vazgeçilir. */
const MAX_STILLBORN = 6;
/**
 * `start()` istisna atmadı ama `onstart` da gelmedi — oturum sessizce asılı
 * kaldı. Mobilde ve turlar arasında görülen durum bu: arayüz "Dinliyorum"
 * diyor, mikrofon hiç açılmamış. Bu süre sonunda oturum atılıp yenisi kurulur.
 */
const START_TIMEOUT_MS = 4000;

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
  const [unusable, setUnusable] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  /** Dinlemeye DEVAM etmeli miyiz? `onend` yeniden başlatma kararını buna bakarak verir. */
  const wantsToListenRef = useRef(false);
  /** Oturum gerçekten açık mı? (`onstart` ile `onend` arası.) */
  const runningRef = useRef(false);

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
  const stillbornRef = useRef(0);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const clearRestart = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const scheduleRestart = useCallback(
    (delay: number) => {
      clearRestart();
      restartTimerRef.current = setTimeout(() => {
        restartTimerRef.current = null;
        if (wantsToListenRef.current) launchRef.current();
      }, delay);
    },
    [clearRestart],
  );

  /**
   * Oturumu bırak.
   *
   * `onend`/`onerror` HER ZAMAN sökülür: sökülmezse bırakılan oturumun `onend`'i
   * yenisi başladıktan sonra ateşlenip "yeniden başlatmalıyım" diye yeni oturumu
   * kapatıyor ve ikisi sırayla birbirini boğuyor.
   *
   * `hard` → `abort()`: mikrofonu anında bırakır, bekleyen sonuç düşer. Turlar
   * arasında ve sürekli modda bu doğru olan. `hard` değilse → `stop()`: basılı
   * tut modunda parmağı kaldırdıktan sonra gelen SON sonucu almak istiyoruz,
   * o yüzden `onresult` bağlı bırakılır.
   */
  const release = useCallback((rec: SpeechRecognitionLike | null, hard: boolean) => {
    if (!rec) return;
    rec.onend = null;
    rec.onerror = null;
    rec.onstart = null;
    try {
      if (hard) {
        rec.onresult = null;
        rec.abort();
      } else {
        rec.stop();
      }
    } catch {
      // Hiç başlamamış oturumda ikisi de istisna atabiliyor; önemsiz.
    }
  }, []);

  const launch = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) {
      wantsToListenRef.current = false;
      setUnusable(true);
      setError("Bu tarayıcı dikte desteklemiyor.");
      return;
    }

    // Bekleyen bir yeniden başlatma varsa iptal et, yoksa iki oturum üst üste
    // binip birbirini kapatıyor.
    clearRestart();
    clearWatchdog();

    // Önceki oturumu sert kapat. Turlar arasında `stop()` yetmiyordu: mikrofon
    // son sonuç beklerken elde kalıyor ve yeni turun `start()`'ı ona çarpıyordu.
    release(recognitionRef.current, true);
    recognitionRef.current = null;
    runningRef.current = false;

    // Sekme arkadayken (mobilde ekran kilidi, uygulama değiştirme) `start()`
    // anında "aborted" ile ölüyor ve geri çekilmeyi boşa yakıyor. Görünür
    // olduğunda `visibilitychange` yeniden deneyecek.
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      setListening(false);
      return;
    }

    const recognition = new Ctor();
    recognition.lang = "tr-TR";
    recognition.continuous = continuousRef.current;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;

    recognition.onstart = () => {
      clearWatchdog();
      // Parmak `onstart`'tan önce kalktıysa oturumu hemen bırak; `stop()` henüz
      // başlamamış oturumda sessizce yutuluyor ve mikrofon açık kalıyordu.
      if (!wantsToListenRef.current) {
        release(recognition, true);
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        setListening(false);
        return;
      }
      runningRef.current = true;
      startedAtRef.current = Date.now();
      setListening(true);
    };

    recognition.onresult = (event) => {
      let live = "";

      // `resultIndex`'ten itibaren geziliyor: sürekli modda tek olayda birden
      // fazla kesin sonuç gelebiliyor, sadece sonuncuya bakmak isim düşürüyordu.
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;

        if (!result.isFinal) {
          live = result[0]?.transcript ?? "";
          continue;
        }

        const alternatives: string[] = [];
        for (let j = 0; j < result.length; j++) {
          const text = result[j]?.transcript?.trim();
          if (text && !alternatives.includes(text)) alternatives.push(text);
        }

        if (alternatives.length > 0) {
          // Sonuç aldıysak oturum sağlıklı demektir; geri çekilmeyi sıfırla.
          backoffRef.current = 0;
          stillbornRef.current = 0;
          captureRef.current({
            transcript: alternatives[0],
            alternatives: alternatives.slice(1),
          });
        }
      }

      setInterim(live);
    };

    recognition.onerror = (event) => {
      setInterim("");
      // "no-speech" sürekli modda normaldir; kullanıcıyı uyarmaya gerek yok.
      if (continuousRef.current && event.error === "no-speech") return;
      if (event.error === "aborted") return;

      if (FATAL_ERRORS.has(event.error)) {
        wantsToListenRef.current = false;
        clearRestart();
        if (FALLBACK_ERRORS.has(event.error)) setUnusable(true);
      }
      const message = errorMessage(event.error);
      if (message) setError(message);
    };

    recognition.onend = () => {
      clearWatchdog();
      setInterim("");
      runningRef.current = false;
      if (recognitionRef.current === recognition) recognitionRef.current = null;

      // Tarayıcı sessizlik yüzünden kapattıysa ve hâlâ dinlemek istiyorsak
      // yeniden aç. Bu olmadan "sürekli" mod birkaç saniyede sessizce ölüyor.
      if (wantsToListenRef.current && continuousRef.current) {
        const lived = Date.now() - startedAtRef.current;

        if (lived < STILLBORN_MS) {
          stillbornRef.current += 1;
          backoffRef.current = Math.min(Math.max(backoffRef.current * 2, 300), 2500);
        } else {
          stillbornRef.current = 0;
          backoffRef.current = 0;
        }

        // Oturum bir türlü ayakta kalmıyorsa (izin sessizce reddedilmiş, motor
        // yok) sonsuza kadar denemek pili yakar; ses kaydı yoluna bırakıyoruz.
        if (stillbornRef.current >= MAX_STILLBORN) {
          wantsToListenRef.current = false;
          setListening(false);
          setUnusable(true);
          setError("Dikte açık kalmıyor. Ses kaydıyla deneyin ya da adı yazın.");
          return;
        }

        scheduleRestart(backoffRef.current);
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

      // `onstart` hiç gelmezse oturum asılı kalmış demektir: at, yenisini kur.
      // Bu bekçi olmadan arayüz "Dinliyorum" gösterip hiçbir şey duymuyordu.
      watchdogRef.current = setTimeout(() => {
        watchdogRef.current = null;
        if (runningRef.current || !wantsToListenRef.current) return;
        release(recognition, true);
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        setListening(false);
        scheduleRestart(300);
      }, START_TIMEOUT_MS);
    } catch {
      // "InvalidStateError: already started" ya da servis henüz önceki oturumu
      // bırakmamış. Durumu SIFIRLA ve kısa süre sonra tekrar dene — burada
      // sessizce çıkmak kancayı ölü bir nesneye kilitliyordu.
      release(recognition, true);
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      runningRef.current = false;
      setListening(false);

      if (wantsToListenRef.current) {
        stillbornRef.current += 1;
        if (stillbornRef.current >= MAX_STILLBORN) {
          wantsToListenRef.current = false;
          setUnusable(true);
          setError("Dikte başlatılamadı. Ses kaydıyla deneyin ya da adı yazın.");
          return;
        }
        scheduleRestart(Math.min(Math.max(backoffRef.current * 2, 300), 2500));
      }
    }
  }, [clearRestart, clearWatchdog, release, scheduleRestart]);

  useEffect(() => {
    launchRef.current = launch;
  }, [launch]);

  const start = useCallback(() => {
    // Gerçekten çalışan bir oturum varsa dokunma. React geliştirme modunda
    // efektler iki kez bağlanıyor; bu koruma olmadan mikrofon açılıp hemen
    // kapanıyor. Ama koruma ARTIK sadece canlı oturuma bakıyor: eskiden
    // "başlatılmayı bekleyen" ölü bir nesne de sayıldığı için `start()` bir
    // kere takıldı mı bir daha hiç açılmıyordu.
    if (wantsToListenRef.current && runningRef.current) return;

    wantsToListenRef.current = true;
    backoffRef.current = 0;
    stillbornRef.current = 0;
    setError(null);
    setUnusable(false);
    setInterim("");
    launch();
  }, [launch]);

  const stop = useCallback(() => {
    wantsToListenRef.current = false;
    clearRestart();
    clearWatchdog();

    // Sürekli modda tur bitti, bekleyen sonucun değeri yok: mikrofonu HEMEN
    // bırak ki sonraki tur temiz bir oturum açabilsin. Basılı tut modunda ise
    // parmak kalktıktan sonra gelen son sonucu almak istiyoruz.
    release(recognitionRef.current, continuousRef.current || !runningRef.current);
    recognitionRef.current = null;
    runningRef.current = false;
    setInterim("");
    setListening(false);
  }, [clearRestart, clearWatchdog, release]);

  /**
   * Mobilde ekran kilitlenince / uygulama arkaya alınınca tarayıcı oturumu
   * kapatıyor. Geri dönüldüğünde kendiliğinden açılmazsa tur sessizce sağır
   * kalıyor.
   */
  useEffect(() => {
    if (typeof document === "undefined") return;

    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (!wantsToListenRef.current || !continuousRef.current) return;
      if (runningRef.current) return;
      backoffRef.current = 0;
      stillbornRef.current = 0;
      scheduleRestart(300);
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [scheduleRestart]);

  useEffect(
    () => () => {
      wantsToListenRef.current = false;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      if (watchdogRef.current) clearTimeout(watchdogRef.current);
      // Sökülüp sert kapatılıyor: geri çağrılar sökülmezse sökülen oturumun
      // `onend`'i bir sonraki turun oturumunu kapatıyor.
      const rec = recognitionRef.current;
      if (rec) {
        rec.onend = null;
        rec.onerror = null;
        rec.onstart = null;
        rec.onresult = null;
        try {
          rec.abort();
        } catch {
          // Hiç başlamamışsa istisna atar; önemsiz.
        }
      }
      recognitionRef.current = null;
      runningRef.current = false;
    },
    [],
  );

  return { isSupported, unusable, listening, interim, error, start, stop };
}

function errorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
      return "Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verip tekrar deneyin.";
    case "service-not-allowed":
      return "Dikte başlatılamadı. Mikrofon düğmesine dokunarak tekrar deneyin.";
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
