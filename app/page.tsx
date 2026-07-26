"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Countdown } from "@/components/Countdown";
import { CustomPoolSheet } from "@/components/CustomPoolSheet";
import { PlayingScreen } from "@/components/PlayingScreen";
import { ResultScreen } from "@/components/ResultScreen";
import { Scoreboard } from "@/components/Scoreboard";
import { SettingsSheet } from "@/components/SettingsSheet";
import { SetupScreen } from "@/components/SetupScreen";
import {
  fetchSuggestions,
  isFailure,
  transcribeAndVerify,
  verifyGuess,
} from "@/lib/api";
import { drawMatchup } from "@/lib/game/pairing";
import { resolvePool } from "@/lib/game/pool";
import {
  buildPlayers,
  gameReducer,
  INITIAL_STATE,
  remainingSeconds,
  type GameState,
} from "@/lib/game/store";
import type { GameSettings, Matchup } from "@/lib/game/types";
import { normalizeName } from "@/lib/speech/normalize";
import type { AudioCapture } from "@/lib/speech/useAudioRecorder";
import { useSpeechSupported } from "@/lib/speech/useSpeechRecognition";
import { activeConfig, isConfigured, type AppSettings } from "@/lib/settings";
import { updateAppSettings, useAppSettings } from "@/lib/settings-store";

/**
 * Faz makinesi.
 *
 * setup → countdown → playing → checking → result → scoreboard → countdown …
 * (hızlı oyunda skor tablosu atlanır: result → countdown)
 *
 * Eşleşme çekimi bilerek reducer'ın DIŞINDA: `Math.random()` kullandığı için
 * reducer'a koymak onu saf olmaktan çıkarır ve React'in geliştirme modundaki
 * çift çağrısında iki farklı eşleşme üretirdi.
 */
type QueueItem =
  | { id: string; kind: "text"; name: string; alternatives: string[] }
  | { id: string; kind: "audio"; base64: string; mimeType: string };

export default function Page() {
  const app = useAppSettings();
  const [state, dispatch] = useReducer(gameReducer, INITIAL_STATE);
  const [showSettings, setShowSettings] = useState(false);
  const [showCustomPool, setShowCustomPool] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [now, setNow] = useState(0);
  const speechSupported = useSpeechSupported();

  const players = buildPlayers(app.playerNames, state.scores);
  const continuous = app.game.autoListen;

  // Son tahmini saklıyoruz ki AI hatasından sonra "tekrar dene" çalışsın.
  const lastGuess = useRef<{ raw: string; alternatives: string[] } | null>(null);

  /**
   * Doğrulama kuyruğu — hem yazılan/söylenen isimler hem ses kayıtları.
   *
   * İki tasarım kararı burada:
   *  1. İstekler SIRAYLA gider. Arka arkaya isim duyulduğunda hepsini aynı
   *     anda göndermek ücretsiz katman kotasını yakar ve sırayı karıştırır;
   *     ilk duyulan önce işlenir.
   *  2. YANLIŞ CEVAP TURU KAPATMAZ. Sadece doğru cevap (ya da süre, pes etme,
   *     elle bitirme) turu bitirir. Böylece ikinci, üçüncü tahmin denenebilir
   *     ve doğrulama sürerken oyun akmaya devam eder.
   */
  const queueRef = useRef<QueueItem[]>([]);
  const drainingRef = useRef(false);
  const heardRef = useRef<Set<string>>(new Set());
  const attemptSeq = useRef(0);

  /** Kuyruk içinden okunacak güncel bağlam (efekt bağımlılığına takılmadan). */
  const ctxRef = useRef<{ app: AppSettings; matchup: Matchup | null }>({
    app,
    matchup: null,
  });
  useEffect(() => {
    ctxRef.current = { app, matchup: state.matchup };
  }, [app, state.matchup]);

  /* ---------------- Tur sayacı ---------------- */

  const timerState = useRef<GameState>(state);
  useEffect(() => {
    timerState.current = state;
  }, [state]);

  useEffect(() => {
    if (state.phase !== "playing" || !state.roundStartedAt) return;

    const id = setInterval(() => {
      const left = remainingSeconds(timerState.current, Date.now());
      // Süre bitişi de burada yakalanıyor; ayrı bir efekt kurup içinden
      // senkron setState etmeye gerek kalmıyor.
      if (left !== null && left <= 0) dispatch({ type: "timeUp" });
      else setNow(Date.now());
    }, 250);

    return () => clearInterval(id);
  }, [state.phase, state.roundStartedAt]);

  // `now` tur başlarken damgalanıp sayaç tarafından güncelleniyor; render
  // sırasında Date.now() çağırmak render'ı saf olmaktan çıkarırdı.
  const remaining = remainingSeconds(state, now);

  /* ---------------- Ayarlar ---------------- */

  const updateGameSettings = useCallback((patch: Partial<GameSettings>) => {
    updateAppSettings((prev) => ({ ...prev, game: { ...prev.game, ...patch } }));
  }, []);

  const updatePlayers = useCallback((names: string[]) => {
    updateAppSettings((prev) => ({ ...prev, playerNames: names }));
  }, []);

  /* ---------------- Tur akışı ---------------- */

  const beginRound = useCallback(() => {
    setLoadingSuggestions(false);
    lastGuess.current = null;
    queueRef.current = [];
    heardRef.current = new Set();

    const matchup = drawMatchup({
      pool: resolvePool(app.game),
      mode: app.game.mode,
      recent: state.recent,
    });
    if (!matchup) {
      // Kurulum ekranı bunu zaten engelliyor; yine de sessizce takılmayalım.
      dispatch({
        type: "aiError",
        error: {
          message:
            "Bu havuzdan eşleşme üretilemedi. Ayarlardan daha fazla takım ya da ülke seçin.",
          info: null,
        },
      });
      return;
    }

    const stamp = Date.now();
    setNow(stamp);
    dispatch({
      type: "beginRound",
      matchup,
      now: stamp,
      roundSeconds: app.game.quickPlay ? null : app.game.roundSeconds,
    });
  }, [app.game, state.recent]);

  /** Kuyruğu tek tek boşaltır; SADECE doğru cevap turu kapatır. */
  const drainQueue = useCallback(async () => {
    if (drainingRef.current) return;
    drainingRef.current = true;

    try {
      while (queueRef.current.length > 0) {
        const item = queueRef.current.shift();
        if (!item) break;

        const { app: current, matchup } = ctxRef.current;
        if (!matchup) break;

        const shared = {
          config: activeConfig(current),
          matchup,
          settings: current.game,
          webSearch: current.webSearch,
        };

        const res =
          item.kind === "text"
            ? await verifyGuess({
                ...shared,
                guess: item.name,
                alternatives: item.alternatives,
              })
            : await transcribeAndVerify({
                ...shared,
                audioBase64: item.base64,
                mimeType: item.mimeType,
              });

        if (isFailure(res)) {
          // Hata da turu kapatmaz; listede görünür, oyun devam eder.
          dispatch({
            type: "attemptFailed",
            id: item.id,
            error: { message: res.error, info: res.errorInfo },
          });
          continue;
        }

        dispatch({ type: "attemptResolved", id: item.id, response: res });

        const heard =
          item.kind === "text" ? item.name : ((res as { heard?: string }).heard ?? "");

        if (res.result.verdict === "evet") {
          // Doğru cevap: tur biter, bekleyen tahminler düşer.
          queueRef.current = [];
          lastGuess.current = { raw: heard, alternatives: [] };
          dispatch({ type: "verdict", response: res, guess: heard });
          break;
        }

        // Yanlış/belirsiz: tur AÇIK KALIR, ikinci üçüncü tahmin denenebilir.
      }
    } finally {
      drainingRef.current = false;
    }
  }, []);

  /** Yazılan ya da söylenen her isim buraya düşer. */
  const submitGuess = useCallback(
    (raw: string, alternatives: string[]) => {
      const name = raw.trim();
      if (!name) return;

      // Anahtar yoksa yapay zekâ yok: kararı masa verir, tur biter.
      if (!isConfigured(ctxRef.current.app)) {
        dispatch({ type: "setGuess", raw: name, alternatives });
        dispatch({ type: "manualJudge" });
        return;
      }

      // Aynı isim bir turda defalarca duyulabiliyor; kotayı boşa harcamayalım.
      const key = normalizeName(name);
      if (!key || heardRef.current.has(key)) return;
      heardRef.current.add(key);

      const id = `a${attemptSeq.current++}`;
      dispatch({ type: "addAttempt", id, name, alternatives });
      queueRef.current.push({ id, kind: "text", name, alternatives });
      void drainQueue();
    },
    [drainQueue],
  );

  const submitAudio = useCallback(
    (capture: AudioCapture) => {
      const id = `a${attemptSeq.current++}`;

      if (!isConfigured(ctxRef.current.app)) {
        // Turu kapatmıyoruz; sadece neden çalışmadığını listede söylüyoruz.
        dispatch({ type: "addAttempt", id, name: "Ses kaydı", alternatives: [] });
        dispatch({
          type: "attemptFailed",
          id,
          error: {
            message:
              "Sesle tahmin için Gemini anahtarı gerekiyor. Ayarlar'dan ekleyebilir ya da adı yazabilirsiniz.",
            info: null,
          },
        });
        return;
      }

      dispatch({ type: "addAttempt", id, name: "Ses kaydı…", alternatives: [] });
      queueRef.current.push({
        id,
        kind: "audio",
        base64: capture.base64,
        mimeType: capture.mimeType,
      });
      void drainQueue();
    },
    [drainQueue],
  );

  const revealAnswers = useCallback(async () => {
    if (!state.matchup) return;
    queueRef.current = [];
    dispatch({ type: "manualJudge" });

    if (!isConfigured(app)) {
      dispatch({
        type: "aiError",
        error: {
          message:
            "Cevapları göstermek için Gemini anahtarı gerekiyor. Ayarlar'dan ekleyebilirsiniz.",
          info: null,
        },
      });
      return;
    }

    setLoadingSuggestions(true);
    const res = await fetchSuggestions({
      config: activeConfig(app),
      matchup: state.matchup,
      settings: app.game,
      webSearch: app.webSearch,
    });
    setLoadingSuggestions(false);

    if (isFailure(res)) {
      dispatch({
        type: "aiError",
        error: { message: res.error, info: res.errorInfo },
      });
    } else {
      dispatch({ type: "suggestionsLoaded", response: res });
    }
  }, [app, state.matchup]);

  const retryVerify = useCallback(() => {
    const guess = lastGuess.current;
    if (!guess) return;
    // Tekrar denemek için aynı ismi kuyruğa geri koyuyoruz; "bir kez sorduk"
    // kaydını da temizliyoruz, yoksa yinelenen olarak elenirdi.
    heardRef.current.delete(normalizeName(guess.raw));
    submitGuess(guess.raw, guess.alternatives);
  }, [submitGuess]);

  /* ---------------- Render ---------------- */

  return (
    <main className="min-h-dvh">
      {state.phase === "setup" && (
        <SetupScreen
          playerNames={app.playerNames}
          settings={app.game}
          hasApiKey={isConfigured(app)}
          speechSupported={speechSupported}
          onPlayersChange={updatePlayers}
          onSettingsChange={updateGameSettings}
          onStart={() => dispatch({ type: "startGame" })}
          onOpenSettings={() => setShowSettings(true)}
          onOpenCustomPool={() => setShowCustomPool(true)}
        />
      )}

      {state.phase === "countdown" && <Countdown onDone={beginRound} />}

      {state.phase === "playing" && state.matchup && (
        <PlayingScreen
          matchup={state.matchup}
          remaining={remaining}
          continuous={continuous}
          attempts={state.attempts}
          onText={submitGuess}
          onAudio={submitAudio}
          onPass={() => void revealAnswers()}
          onSkip={beginRound}
          onEndRound={() => dispatch({ type: "manualJudge" })}
          onQuit={() => dispatch({ type: "backToSetup" })}
        />
      )}

      {state.phase === "result" && state.matchup && (
        <ResultScreen
          matchup={state.matchup}
          guess={state.guess?.raw ?? null}
          verdict={state.verdict}
          error={state.error}
          players={players}
          attempts={state.attempts}
          suggestions={state.suggestions}
          loadingSuggestions={loadingSuggestions}
          timedOut={state.timedOut}
          quickPlay={app.game.quickPlay}
          onAward={(playerIndex) =>
            dispatch({ type: "resolveRound", outcome: "dogru", playerIndex })
          }
          onReject={() =>
            dispatch({
              type: "resolveRound",
              outcome: state.timedOut ? "sure-doldu" : "yanlis",
              playerIndex: null,
            })
          }
          onNext={() => dispatch({ type: "startGame" })}
          onPass={() => void revealAnswers()}
          onRetry={retryVerify}
          onOpenSettings={() => setShowSettings(true)}
          onQuit={() => dispatch({ type: "backToSetup" })}
        />
      )}

      {state.phase === "scoreboard" && (
        <Scoreboard
          players={players}
          history={state.history}
          onAdjust={(playerIndex, delta) =>
            dispatch({ type: "adjustScore", playerIndex, delta })
          }
          onNextRound={() => dispatch({ type: "startGame" })}
          onEndGame={() => dispatch({ type: "backToSetup" })}
        />
      )}

      {showSettings && <SettingsSheet onClose={() => setShowSettings(false)} />}

      {showCustomPool && (
        <CustomPoolSheet
          settings={app.game}
          onChange={updateGameSettings}
          onClose={() => setShowCustomPool(false)}
        />
      )}
    </main>
  );
}
