"use client";

import { Button, Input, Label, SegmentedControl } from "@/components/ui";
import { checkPool, resolvePool } from "@/lib/game/pool";
import type { Difficulty, GameMode, GameSettings } from "@/lib/game/types";
import { cn } from "@/lib/utils";

const MAX_PLAYERS = 6;

export function SetupScreen({
  playerNames,
  settings,
  hasApiKey,
  speechSupported,
  onPlayersChange,
  onSettingsChange,
  onStart,
  onOpenSettings,
  onOpenCustomPool,
}: {
  playerNames: string[];
  settings: GameSettings;
  hasApiKey: boolean;
  speechSupported: boolean;
  onPlayersChange: (names: string[]) => void;
  onSettingsChange: (patch: Partial<GameSettings>) => void;
  onStart: () => void;
  onOpenSettings: () => void;
  onOpenCustomPool: () => void;
}) {
  const pool = resolvePool(settings);
  const issue = checkPool(pool, settings.mode);

  const setName = (index: number, value: string) => {
    const next = [...playerNames];
    next[index] = value;
    onPlayersChange(next);
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-7 p-4 pb-10">
      <header className="pt-6 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-5xl uppercase leading-none tracking-wide sm:text-6xl">
          Takım<span className="text-pitch">Bilme</span>
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          3-2-1! İki takım çıkar, ikisinde de oynamış futbolcuyu bul.
          <br />
          Mikrofona söyle, yapay zekâ Google&apos;da arayıp doğrulasın.
        </p>
      </header>

      <section>
        <Label>Oyun tipi</Label>
        <SegmentedControl<string>
          value={settings.quickPlay ? "hizli" : "klasik"}
          onChange={(v) => onSettingsChange({ quickPlay: v === "hizli" })}
          options={[
            { value: "klasik", label: "Klasik", hint: "Skorlu, süreli" },
            { value: "hizli", label: "Hızlı", hint: "Skorsuz, süresiz" },
          ]}
        />
        {settings.quickPlay && (
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Takım ismi, puan ve süre yok. Eşleşme çıkar, tahminler yapılır,
            cevaplar görülür, hemen yenisine geçilir.
          </p>
        )}
      </section>

      {!settings.quickPlay && (
        <section>
          <Label>Takımlar</Label>
          <div className="space-y-2">
            {playerNames.map((name, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  value={name}
                  onChange={(e) => setName(i, e.target.value)}
                  placeholder={`Takım ${i + 1}`}
                  aria-label={`${i + 1}. takımın adı`}
                />
                {playerNames.length > 2 && (
                  <Button
                    variant="subtle"
                    onClick={() => onPlayersChange(playerNames.filter((_, j) => j !== i))}
                    aria-label={`${i + 1}. takımı sil`}
                  >
                    ✕
                  </Button>
                )}
              </div>
            ))}
          </div>
          {playerNames.length < MAX_PLAYERS && (
            <Button
              variant="subtle"
              size="sm"
              className="mt-2"
              onClick={() =>
                onPlayersChange([...playerNames, `Takım ${playerNames.length + 1}`])
              }
            >
              + Takım ekle
            </Button>
          )}
        </section>
      )}

      <section>
        <Label>Zorluk</Label>
        <SegmentedControl<Difficulty>
          value={settings.difficulty}
          onChange={(difficulty) => onSettingsChange({ difficulty })}
          options={[
            { value: 1, label: "Kolay", hint: "Devler" },
            { value: 2, label: "Orta", hint: "Büyük ligler" },
            { value: 3, label: "Zor", hint: "Her yer" },
            { value: "custom", label: "Özel", hint: "Sen seç" },
          ]}
        />

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-xs text-muted">
            {pool.teams.length} takım · {pool.countries.length} ülke havuzda
          </p>
          {settings.difficulty === "custom" && (
            <Button variant="ghost" size="sm" onClick={onOpenCustomPool}>
              Havuzu düzenle
            </Button>
          )}
        </div>

        {issue && (
          <p
            className={cn(
              "mt-2 rounded-lg border px-3 py-2 text-xs leading-relaxed",
              issue.blocking
                ? "border-hayir/40 bg-hayir/10 text-hayir"
                : "border-belirsiz/40 bg-belirsiz/10 text-belirsiz",
            )}
          >
            {issue.message}
          </p>
        )}
      </section>

      <section>
        <Label>Eşleşme türü</Label>
        <SegmentedControl<GameMode>
          value={settings.mode}
          onChange={(mode) => onSettingsChange({ mode })}
          options={[
            { value: "mixed", label: "Karışık" },
            { value: "team-team", label: "Takım–Takım" },
            { value: "country-team", label: "Ülke–Takım" },
          ]}
        />
      </section>

      {!settings.quickPlay && (
        <section>
          <Label>Tur süresi</Label>
          <SegmentedControl<number>
            value={settings.roundSeconds ?? 0}
            onChange={(v) => onSettingsChange({ roundSeconds: v === 0 ? null : v })}
            options={[
              { value: 30, label: "30 sn" },
              { value: 60, label: "60 sn" },
              { value: 90, label: "90 sn" },
              { value: 0, label: "Süresiz" },
            ]}
          />
        </section>
      )}

      <section>
        <Label>Mikrofon</Label>
        <SegmentedControl<string>
          value={settings.autoListen ? "surekli" : "basili"}
          onChange={(v) => onSettingsChange({ autoListen: v === "surekli" })}
          options={[
            { value: "basili", label: "Basılı tut", hint: "Tek tek gönder" },
            { value: "surekli", label: "Sürekli açık", hint: "Tur boyu dinler" },
          ]}
        />
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {settings.autoListen
            ? "Tur başlar başlamaz mikrofon açılır ve açık kalır. Söylenen isimler sırayla doğrulanır; bir isim kontrol edilirken dinleme kesilmez. Doğru cevap bulununca tur kapanır."
            : "Mikrofon butonuna basılı tutup bırakınca tahmin gönderilir."}
        </p>
        {!speechSupported && (
          <p className="mt-2 rounded-lg border border-belirsiz/40 bg-belirsiz/10 px-3 py-2 text-xs text-belirsiz">
            Bu tarayıcı dikte desteklemiyor. Ses kaydı yapay zekâya gönderilir ya
            da isimleri yazarak girebilirsiniz.
          </p>
        )}
      </section>

      {settings.mode !== "team-team" && (
        <section>
          <Label>Ülke kuralı</Label>
          <SegmentedControl<string>
            value={settings.citizenshipCounts ? "vatandaslik" : "milli"}
            onChange={(v) => onSettingsChange({ citizenshipCounts: v === "vatandaslik" })}
            options={[
              { value: "milli", label: "Milli takım", hint: "Resmi maç şart" },
              { value: "vatandaslik", label: "Vatandaşlık", hint: "Doğum yeri sayar" },
            ]}
          />
        </section>
      )}

      <div className="space-y-3">
        {!hasApiKey && (
          <p className="rounded-lg border border-belirsiz/40 bg-belirsiz/10 px-3 py-2.5 text-sm text-belirsiz">
            Yapay zekâ doğrulaması için ücretsiz bir Gemini anahtarı gerekiyor.
            Anahtarsız da oynayabilirsiniz — doğru/yanlış kararını kendiniz
            verirsiniz.
          </p>
        )}

        <Button
          variant="primary"
          size="lg"
          className="w-full"
          onClick={onStart}
          disabled={issue?.blocking}
        >
          Oyunu başlat
        </Button>

        <Button variant="subtle" size="sm" className="w-full" onClick={onOpenSettings}>
          ⚙️ {hasApiKey ? "Ayarlar" : "Gemini anahtarını gir"}
        </Button>
      </div>
    </div>
  );
}
