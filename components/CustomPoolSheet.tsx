"use client";

import { useMemo, useState } from "react";
import { Flag } from "@/components/Flag";
import { Button, Input } from "@/components/ui";
import { COUNTRIES } from "@/lib/data/countries";
import { LEAGUE_GROUPS, teamsUpTo } from "@/lib/data/teams";
import { countriesUpTo } from "@/lib/data/countries";
import type { GameSettings } from "@/lib/game/types";
import { normalizeName } from "@/lib/speech/normalize";
import { cn } from "@/lib/utils";

/**
 * Özel havuz seçici — hangi ligler, hangi takımlar, hangi ülkeler.
 *
 * 329 takımı düz bir listede seçtirmek kullanılabilir değil; bu yüzden
 * ülke → lig gruplaması var. Bir ligi tek tıkla tamamen alabilir, sonra
 * içinden tek tek çıkarabilirsiniz. Arama kutusu büyük havuzda gezinmeyi
 * mümkün kılıyor.
 */
export function CustomPoolSheet({
  settings,
  onChange,
  onClose,
}: {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"teams" | "countries">("teams");
  const [query, setQuery] = useState("");
  const [openLeague, setOpenLeague] = useState<string | null>(null);

  const teamIds = useMemo(() => new Set(settings.customTeamIds), [settings.customTeamIds]);
  const countryIds = useMemo(
    () => new Set(settings.customCountryIds),
    [settings.customCountryIds],
  );

  const needle = normalizeName(query);

  const groups = useMemo(() => {
    if (!needle) return LEAGUE_GROUPS;
    return LEAGUE_GROUPS.map((g) => ({
      ...g,
      teams: g.teams.filter(
        (t) =>
          normalizeName(t.name).includes(needle) ||
          t.aliases.some((a) => normalizeName(a).includes(needle)) ||
          normalizeName(g.league).includes(needle) ||
          normalizeName(g.country).includes(needle),
      ),
    })).filter((g) => g.teams.length > 0);
  }, [needle]);

  const filteredCountries = useMemo(() => {
    if (!needle) return COUNTRIES;
    return COUNTRIES.filter((c) => normalizeName(c.name).includes(needle));
  }, [needle]);

  const setTeams = (next: Set<string>) =>
    onChange({ customTeamIds: [...next] });
  const setCountries = (next: Set<string>) =>
    onChange({ customCountryIds: [...next] });

  const toggleTeam = (id: string) => {
    const next = new Set(teamIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTeams(next);
  };

  const toggleLeague = (ids: string[], allSelected: boolean) => {
    const next = new Set(teamIds);
    for (const id of ids) {
      if (allSelected) next.delete(id);
      else next.add(id);
    }
    setTeams(next);
  };

  const toggleCountry = (id: string) => {
    const next = new Set(countryIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setCountries(next);
  };

  /** Hızlı başlangıç: hazır kademeyi olduğu gibi al, sonra üstünde oyna. */
  const loadTier = (tier: 1 | 2 | 3) => {
    onChange({
      customTeamIds: teamsUpTo(tier).map((t) => t.id),
      customCountryIds: countriesUpTo(tier).map((c) => c.id),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
      <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col rounded-t-2xl border border-border bg-bg-elev sm:rounded-2xl">
        <header className="flex items-center justify-between border-b border-border p-4">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl uppercase tracking-wide">
              Özel Havuz
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {teamIds.size} takım · {countryIds.size} ülke seçili
            </p>
          </div>
          <Button variant="subtle" size="sm" onClick={onClose}>
            Bitti ✓
          </Button>
        </header>

        <div className="space-y-3 border-b border-border p-4">
          <div className="grid grid-cols-2 gap-2">
            <TabButton active={tab === "teams"} onClick={() => setTab("teams")}>
              Takımlar ({teamIds.size})
            </TabButton>
            <TabButton
              active={tab === "countries"}
              onClick={() => setTab("countries")}
            >
              Ülkeler ({countryIds.size})
            </TabButton>
          </div>

          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === "teams" ? "Takım veya lig ara…" : "Ülke ara…"}
            aria-label="Ara"
          />

          <div className="flex flex-wrap gap-2">
            <span className="self-center text-xs text-muted">Hazır seç:</span>
            {([1, 2, 3] as const).map((tier) => (
              <Button key={tier} size="sm" variant="ghost" onClick={() => loadTier(tier)}>
                {{ 1: "Kolay", 2: "Orta", 3: "Zor" }[tier]}
              </Button>
            ))}
            <Button
              size="sm"
              variant="subtle"
              onClick={() => onChange({ customTeamIds: [], customCountryIds: [] })}
            >
              Temizle
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === "teams" ? (
            <div className="space-y-2">
              {groups.length === 0 && (
                <p className="py-8 text-center text-muted">Sonuç yok.</p>
              )}
              {groups.map((group) => {
                const ids = group.teams.map((t) => t.id);
                const selected = ids.filter((id) => teamIds.has(id)).length;
                const all = selected === ids.length && ids.length > 0;
                const open = openLeague === group.key || needle.length > 0;

                return (
                  <div
                    key={group.key}
                    className="overflow-hidden rounded-lg border border-border bg-surface"
                  >
                    <div className="flex items-center gap-2 p-2">
                      <button
                        type="button"
                        onClick={() => toggleLeague(ids, all)}
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded border text-xs font-bold transition-colors",
                          all
                            ? "border-pitch bg-pitch text-[#04140b]"
                            : selected > 0
                              ? "border-pitch text-pitch"
                              : "border-border text-transparent",
                        )}
                        aria-label={`${group.league} ligini ${all ? "kaldır" : "ekle"}`}
                      >
                        {all ? "✓" : selected > 0 ? "–" : "✓"}
                      </button>

                      <button
                        type="button"
                        onClick={() => setOpenLeague(open ? null : group.key)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <Flag code={group.countryCode} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-fg">
                            {group.league}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {group.country} · {selected}/{ids.length}
                          </span>
                        </span>
                        <span className="text-muted">{open ? "▾" : "▸"}</span>
                      </button>
                    </div>

                    {open && (
                      <ul className="border-t border-border">
                        {group.teams.map((team) => (
                          <li key={team.id}>
                            <button
                              type="button"
                              onClick={() => toggleTeam(team.id)}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-hi"
                            >
                              <span
                                className={cn(
                                  "flex size-5 shrink-0 items-center justify-center rounded border text-[10px] font-bold",
                                  teamIds.has(team.id)
                                    ? "border-pitch bg-pitch text-[#04140b]"
                                    : "border-border text-transparent",
                                )}
                              >
                                ✓
                              </span>
                              <span className="truncate text-sm text-fg">{team.name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {filteredCountries.map((country) => (
                <button
                  key={country.id}
                  type="button"
                  onClick={() => toggleCountry(country.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors",
                    countryIds.has(country.id)
                      ? "border-pitch bg-pitch/12"
                      : "border-border bg-surface hover:bg-surface-hi",
                  )}
                >
                  <Flag code={country.code} size="sm" />
                  <span className="min-w-0 truncate text-sm text-fg">{country.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg border px-3 py-2 text-sm font-semibold transition-colors",
        active
          ? "border-pitch bg-pitch/12 text-fg"
          : "border-border bg-surface text-muted hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}
