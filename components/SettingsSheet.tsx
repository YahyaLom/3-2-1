"use client";

import { useEffect, useRef, useState } from "react";
import { LimitNotice } from "@/components/LimitNotice";
import { Button, Input, Label, SegmentedControl, Spinner } from "@/components/ui";
import { isFailure, testConnection, type ConnectionTest } from "@/lib/api";
import { fetchModels } from "@/lib/llm/fetch-models";
import { GEMINI, supportsFreeGrounding, type LLMErrorInfo } from "@/lib/llm/types";
import { useAppSettings, updateAppSettings } from "@/lib/settings-store";
import {
  activeConfig,
  applyModels,
  keyRef,
  modelsFresh,
  setApiKey,
  setModel,
  type AppSettings,
} from "@/lib/settings";
import { cn } from "@/lib/utils";

const MIN_KEY_LENGTH = 20;

/**
 * BYOK ayarları.
 *
 * Anahtar yalnızca bu tarayıcıda durur. Model listesi anahtar yapıştırılınca
 * otomatik çekilir — kullanıcıya ekstra bir "getir" düğmesine bastırmak
 * gereksiz sürtünme.
 */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  // Ayarlar tek kaynaktan okunuyor; prop olarak taşımıyoruz. Böylece
  // "en güncel ayar" için render sırasında ref yazmaya da gerek kalmıyor.
  const settings = useAppSettings();
  const onChange = (next: AppSettings) => updateAppSettings(() => next);

  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [errorInfo, setErrorInfo] = useState<LLMErrorInfo | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTest | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  // Aynı anahtar için model listesini tekrar tekrar çekmemek adına.
  const attempted = useRef<string>(modelsFresh(settings) ? keyRef(settings.apiKey) : "");

  const key = settings.apiKey.trim();

  useEffect(() => {
    if (key.length < MIN_KEY_LENGTH) return;
    if (attempted.current === keyRef(key)) return;

    const timer = setTimeout(async () => {
      attempted.current = keyRef(key);
      setLoadingModels(true);
      setModelsError(null);
      setErrorInfo(null);

      const result = await fetchModels(key);
      setLoadingModels(false);

      if (result.ok) {
        updateAppSettings((prev) => applyModels(prev, result.models));
      } else {
        setModelsError(result.error);
        setErrorInfo(result.errorInfo ?? null);
      }
    }, 700);

    return () => clearTimeout(timer);
  }, [key]);

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    setTestError(null);
    setErrorInfo(null);

    const result = await testConnection(activeConfig(settings), settings.webSearch);
    setTesting(false);

    if (isFailure(result)) {
      setTestError(result.error);
      setErrorInfo(result.errorInfo);
    } else {
      setTestResult(result);
    }
  };

  const grounded = supportsFreeGrounding(settings.model);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-border bg-bg-elev p-5 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-2xl uppercase tracking-wide">
            Ayarlar
          </h2>
          <Button variant="subtle" size="sm" onClick={onClose}>
            Kapat ✕
          </Button>
        </div>

        <section className="space-y-3">
          <div>
            <Label htmlFor="apikey">Gemini API anahtarı</Label>
            <Input
              id="apikey"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={GEMINI.keyHint}
              value={settings.apiKey}
              onChange={(e) => {
                onChange(setApiKey(settings, e.target.value));
                setTestResult(null);
                setTestError(null);
              }}
            />
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Anahtarınız yalnızca <strong className="text-fg">bu tarayıcıda</strong>{" "}
              saklanır (localStorage). Sunucumuzda tutulmaz; her istekte doğrudan
              Google&apos;a iletilir.
            </p>
          </div>

          {!key && (
            <ol className="space-y-2 rounded-lg border border-border bg-surface p-3 text-sm text-muted">
              {GEMINI.setupSteps.map((step, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-pitch">{i + 1}.</span>
                  <span>
                    {step.text}{" "}
                    {step.url && (
                      <a
                        href={step.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-pitch underline underline-offset-2"
                      >
                        {step.linkLabel} ↗
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}

          {loadingModels && (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Spinner /> Modeller getiriliyor…
            </p>
          )}

          {settings.models.length > 0 && (
            <div>
              <Label htmlFor="model">Model</Label>
              <select
                id="model"
                value={settings.model}
                onChange={(e) => {
                  onChange(setModel(settings, e.target.value));
                  setTestResult(null);
                }}
                className="w-full rounded-lg border border-border bg-bg-elev px-3 py-2.5 text-fg focus:border-pitch focus:outline-none"
              >
                {settings.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                    {supportsFreeGrounding(m.id) ? " ✓ Google aramalı" : ""}
                    {m.recommended ? " — önerilen" : ""}
                  </option>
                ))}
              </select>

              <p
                className={cn(
                  "mt-2 rounded-lg border px-3 py-2 text-xs leading-relaxed",
                  grounded
                    ? "border-evet/40 bg-evet/10 text-evet"
                    : "border-belirsiz/40 bg-belirsiz/10 text-belirsiz",
                )}
              >
                {grounded
                  ? "Bu model ücretsiz katmanda Google araması yapabiliyor — futbolcu kariyerleri güvenilir şekilde doğrulanır."
                  : "Bu model ücretsiz katmanda Google araması YAPAMIYOR. Arama denenmez, model doğrudan cevap verir ve sonuç 'doğrulanmadı' olarak işaretlenir."}
              </p>
            </div>
          )}

          <div>
            <Label>İnternet araması</Label>
            <SegmentedControl<"auto" | "off">
              value={settings.webSearch}
              onChange={(webSearch) => {
                onChange({ ...settings, webSearch });
                setTestResult(null);
                setTestError(null);
              }}
              options={[
                { value: "auto", label: "Açık", hint: "Destekleyen modelde" },
                { value: "off", label: "Kapalı", hint: "Sadece model bilgisi" },
              ]}
            />
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Standart olarak <strong className="text-fg">kapalı</strong>: Google
              aramasının modelden ayrı ve dar bir günlük kotası var, bazı
              projelerde de hiç açık değil. Kapalıyken model kendi bilgisiyle
              cevaplıyor — son transferlerde yanılabiliyor, o yüzden her karara
              &quot;doğrulanmadı&quot; uyarısı iliştiriliyor. Kararların
              kaynaklarıyla gelmesini istiyorsanız açın; arama yapılamazsa oyun
              yine durmaz.
            </p>
          </div>

          {modelsError && (
            <LimitNotice
              key={`models:${errorInfo?.kind ?? "err"}:${errorInfo?.retryAfterSec ?? 0}`}
              info={errorInfo}
              message={modelsError}
              onRetry={() => {
                attempted.current = "";
                setModelsError(null);
              }}
            />
          )}

          {key.length >= MIN_KEY_LENGTH && settings.models.length > 0 && (
            <div className="space-y-2">
              <Button variant="ghost" onClick={runTest} disabled={testing} className="w-full">
                {testing ? (
                  <>
                    <Spinner /> Test ediliyor…
                  </>
                ) : (
                  "Bağlantıyı test et"
                )}
              </Button>

              {testResult && <TestReport result={testResult} />}

              {testError && (
                <LimitNotice
                  key={`test:${errorInfo?.kind ?? "err"}:${errorInfo?.retryAfterSec ?? 0}`}
                  info={errorInfo}
                  message={testError}
                  onRetry={runTest}
                />
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/**
 * İki bağımsız sonuç gösterir: anahtar/model ve arama.
 *
 * Bunları ayırmak önemli — arama kotası modelden bağımsız tükenebiliyor ve
 * ikisi tek satırda birleştirildiğinde "anahtarım başka yerde çalışıyor ama
 * burada kota doldu diyor" gibi yanıltıcı bir tablo çıkıyordu.
 */
function TestReport({ result }: { result: ConnectionTest }) {
  const { search } = result;

  const searchLine = !search.attempted
    ? result.searchSetting === "off"
      ? { tone: "muted" as const, text: "Arama kapalı (ayarlardan açabilirsiniz)." }
      : {
          tone: "warn" as const,
          text: "Bu model ücretsiz katmanda arama yapamıyor. Gemini 2.5 Flash'a geçerseniz sonuçlar kaynakla doğrulanır.",
        }
    : search.active
      ? {
          tone: "ok" as const,
          text: `Arama çalışıyor — ${search.sourceCount} kaynak bulundu${
            search.queries[0] ? ` · "${search.queries[0]}"` : ""
          }`,
        }
      : {
          tone: "warn" as const,
          text:
            search.error ??
            "Model cevap verdi ama arama yapmadı. Sonuçlar doğrulanmadan gösterilir.",
        };

  const TONE = {
    ok: "border-evet/40 bg-evet/10 text-evet",
    warn: "border-belirsiz/40 bg-belirsiz/10 text-belirsiz",
    muted: "border-border bg-surface text-muted",
  };

  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-evet/40 bg-evet/10 px-3 py-2 text-sm text-evet">
        <p className="font-semibold">✅ Anahtar ve model çalışıyor</p>
        <p className="text-muted">
          Modelin cevabı: <span className="text-fg">{result.sample || "—"}</span>
        </p>
      </div>

      <div className={cn("rounded-lg border px-3 py-2 text-sm", TONE[searchLine.tone])}>
        <p className="font-semibold">
          {searchLine.tone === "ok" ? "✅ İnternet araması" : "⚠️ İnternet araması"}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed">{searchLine.text}</p>
      </div>
    </div>
  );
}
