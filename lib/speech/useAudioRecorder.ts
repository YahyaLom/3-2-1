"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Ses kaydı — Web Speech API'nin olmadığı ya da başarısız olduğu durumlar için
 * yedek yol (iPhone Safari, izin sorunları, gürültülü ortam).
 *
 * Kayıt Gemini'ye gönderilir; Gemini Türkçe sesi doğrudan anlıyor.
 */

/** Parti oyunu — kimse 15 saniyeden uzun isim söylemez. */
const MAX_MS = 15_000;

/** Tarayıcının desteklediği ilk türü seç; Safari webm üretemez. */
function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t));
}

export interface AudioCapture {
  /** Ham base64 (veri URI öneki olmadan). */
  base64: string;
  mimeType: string;
}

export interface UseAudioRecorder {
  isSupported: boolean;
  recording: boolean;
  /** Kayıt bittikten sonra base64'e çevrilirken true. */
  processing: boolean;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

/** Yetenek tespiti: sunucuda false, hidrasyondan sonra gerçek değer. */
const NEVER_CHANGES = () => () => {};
const clientHasRecorder = () =>
  typeof navigator !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia &&
  typeof MediaRecorder !== "undefined";
const serverHasRecorder = () => false;

export function useAudioRecorder(
  onCapture: (capture: AudioCapture) => void,
): UseAudioRecorder {
  const isSupported = useSyncExternalStore(
    NEVER_CHANGES,
    clientHasRecorder,
    serverHasRecorder,
  );
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * Hâlâ kayıtta mıyız? `getUserMedia` bir söz döndürüyor ve mobilde yüz
   * milisaniyeler sürebiliyor; kısa bir dokunuşta parmak, izin çözülmeden
   * kalkıyor. Bu bayrak olmadan `stop()` henüz var olmayan bir kaydediciye
   * bakıp hiçbir şey yapmıyor, kayıt da 15 saniyelik üst sınıra kadar
   * sürüyordu.
   */
  const wantsRecordRef = useRef(false);
  /** Bileşen söküldü — biten kayıt gönderilmeden atılır. */
  const discardRef = useRef(false);

  // "En güncel callback" kalıbı — ref'e render sırasında değil, efektte yazılır.
  const captureRef = useRef(onCapture);
  useEffect(() => {
    captureRef.current = onCapture;
  }, [onCapture]);

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    recorderRef.current = null;
  }, []);

  const stop = useCallback(() => {
    wantsRecordRef.current = false;
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Bu tarayıcı ses kaydını desteklemiyor.");
      return;
    }

    wantsRecordRef.current = true;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        // Gemini sesi 16 kbps mono'ya indiriyor; yüksek bit hızı boşa gider.
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });

      // İzin gelene kadar parmak kalkmışsa hiç başlatma — yoksa mikrofon
      // göstergesi düğme bırakıldıktan sonra da yanık kalıyor.
      if (!wantsRecordRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        return;
      }

      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        // Tur bitip bileşen söküldüyse kaydı gönderme: geçmiş bir turun sesi
        // yeni turun denemesi olarak listeye düşerdi.
        if (discardRef.current) {
          cleanup();
          return;
        }
        setProcessing(true);
        try {
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          if (blob.size > 0) {
            captureRef.current({
              base64: await blobToBase64(blob),
              mimeType: recorder.mimeType || "audio/webm",
            });
          } else {
            setError("Ses kaydedilemedi. Tekrar deneyin.");
          }
        } catch {
          setError("Ses işlenemedi. Yazarak da girebilirsiniz.");
        } finally {
          setProcessing(false);
          cleanup();
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);

      // Kullanıcı parmağını kaldırmayı unutursa kayıt sonsuza kadar sürmesin.
      timerRef.current = setTimeout(() => stop(), MAX_MS);

      // `recorder.start()` ile buranın arasında da bırakılmış olabilir.
      if (!wantsRecordRef.current) stop();
    } catch (e) {
      wantsRecordRef.current = false;
      cleanup();
      setRecording(false);
      const name = (e as DOMException)?.name;
      setError(
        name === "NotAllowedError"
          ? "Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verebilirsiniz."
          : name === "NotFoundError"
            ? "Mikrofon bulunamadı."
            : "Mikrofon açılamadı. Yazarak da girebilirsiniz.",
      );
    }
  }, [cleanup, stop]);

  useEffect(() => {
    // Kurulumda sıfırlanıyor: React geliştirme modunda efektler sök–kur
    // yaptığında ref'ler AYNI kalıyor, bayrak takılı kalsa kayıt dev'de hiç
    // gönderilmezdi.
    discardRef.current = false;

    return () => {
      wantsRecordRef.current = false;
      discardRef.current = true;
      // Süren kaydı da durdur: yalnızca izleri kapatmak MediaRecorder'ı açık
      // bırakıyor ve mikrofon turlar arasında elde kalıyordu.
      if (recorderRef.current?.state === "recording") {
        try {
          recorderRef.current.stop();
        } catch {
          // Zaten kapanmışsa istisna atar; önemsiz.
        }
      }
      cleanup();
    };
  }, [cleanup]);

  return { isSupported, recording, processing, error, start, stop };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Ses okunamadı."));
        return;
      }
      // "data:audio/webm;base64,XXXX" → "XXXX"
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Ses okunamadı."));
    reader.readAsDataURL(blob);
  });
}
