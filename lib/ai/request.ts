import {
  DEFAULT_GAME_SETTINGS,
  type Country,
  type GameSettings,
  type Matchup,
  type Team,
  type Tier,
} from "@/lib/game/types";
import type { WebSearchMode } from "@/lib/llm/types";

/**
 * İstek gövdesinden eşleşme ve oyun ayarlarını çıkarır.
 *
 * Eşleşme istemciden geliyor — takım verisi zaten tarayıcıda, sunucuda ikinci
 * kez aramaya gerek yok. Yine de doğrudan prompt'a girdiği için yapısını
 * doğruluyoruz: bozuk veri sessizce saçma bir soruya dönüşmesin.
 */
export function parseMatchup(value: unknown): Matchup {
  if (!value || typeof value !== "object") {
    throw new Error("Eşleşme bilgisi eksik.");
  }
  const m = value as Record<string, unknown>;

  if (m.kind === "team-team") {
    return { kind: "team-team", a: asTeam(m.a), b: asTeam(m.b) };
  }
  if (m.kind === "country-team") {
    return {
      kind: "country-team",
      country: asCountry(m.country),
      team: asTeam(m.team),
    };
  }
  throw new Error("Geçersiz eşleşme türü.");
}

function asTier(value: unknown): Tier {
  return value === 2 || value === 3 ? value : 1;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asTeam(value: unknown): Team {
  if (!value || typeof value !== "object") throw new Error("Takım bilgisi eksik.");
  const t = value as Record<string, unknown>;
  if (typeof t.name !== "string" || !t.name.trim()) {
    throw new Error("Takım adı eksik.");
  }
  return {
    id: str(t.id),
    name: t.name,
    aliases: Array.isArray(t.aliases)
      ? t.aliases.filter((a): a is string => typeof a === "string").slice(0, 6)
      : [],
    country: str(t.country),
    countryCode: str(t.countryCode),
    league: str(t.league),
    tier: asTier(t.tier),
  };
}

function asCountry(value: unknown): Country {
  if (!value || typeof value !== "object") throw new Error("Ülke bilgisi eksik.");
  const c = value as Record<string, unknown>;
  if (typeof c.name !== "string" || !c.name.trim()) {
    throw new Error("Ülke adı eksik.");
  }
  return {
    id: str(c.id),
    name: c.name,
    code: str(c.code),
    tier: asTier(c.tier),
  };
}

/**
 * Prompt'u etkileyen tek ayar `citizenshipCounts`; diğerleri (zorluk, süre)
 * sunucuyu ilgilendirmiyor.
 */
export function parseSettings(value: unknown): GameSettings {
  const s = (value ?? {}) as Record<string, unknown>;
  return {
    ...DEFAULT_GAME_SETTINGS,
    citizenshipCounts: s.citizenshipCounts === true,
  };
}

/** Varsayılan "auto"; yalnızca açıkça "off" gelirse arama kapatılır. */
export function parseWebSearch(value: unknown): WebSearchMode {
  return value === "off" ? "off" : "auto";
}

/** Konuşma tanımadan gelen alternatifleri temizler. */
export function parseAlternatives(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter((v) => v.length > 0 && v.length <= 80)
    .slice(0, 5);
}
