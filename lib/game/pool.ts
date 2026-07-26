import { COUNTRIES, countriesUpTo } from "@/lib/data/countries";
import { TEAMS, teamsUpTo } from "@/lib/data/teams";
import type { Country, GameMode, GameSettings, Team } from "@/lib/game/types";

/** Bir turda eşleşme çekilebilecek takım ve ülke kümesi. */
export interface Pool {
  teams: Team[];
  countries: Country[];
}

/**
 * Ayarlardan geçerli havuzu çıkarır.
 *
 * Hazır kademeler kümülatif ("Orta" = Tier 1 + 2). "Özel" seçildiğinde
 * kullanıcının işaretlediği takım/ülke id'leri kullanılır.
 */
export function resolvePool(settings: GameSettings): Pool {
  if (settings.difficulty !== "custom") {
    return {
      teams: teamsUpTo(settings.difficulty),
      countries: countriesUpTo(settings.difficulty),
    };
  }

  const teamIds = new Set(settings.customTeamIds);
  const countryIds = new Set(settings.customCountryIds);

  return {
    teams: TEAMS.filter((t) => teamIds.has(t.id)),
    countries: COUNTRIES.filter((c) => countryIds.has(c.id)),
  };
}

export interface PoolIssue {
  /** Oyun bu havuzla hiç başlayamaz mı? */
  blocking: boolean;
  message: string;
}

/**
 * Havuz seçilen modda oynanabilir mi?
 *
 * Özel havuzda kullanıcı kolayca oynanamaz bir seçim yapabiliyor (tek takım,
 * hiç ülke yok). Bunu oyun başlamadan söylemek, tur açıldıktan sonra boş
 * ekranla karşılaşmaktan iyi.
 */
export function checkPool(pool: Pool, mode: GameMode): PoolIssue | null {
  const canTeamTeam = pool.teams.length >= 2;
  const canCountryTeam = pool.teams.length >= 1 && pool.countries.length >= 1;

  if (mode === "team-team" && !canTeamTeam) {
    return {
      blocking: true,
      message: "Takım–Takım için en az 2 takım seçmelisiniz.",
    };
  }
  if (mode === "country-team" && !canCountryTeam) {
    return {
      blocking: true,
      message: "Ülke–Takım için en az 1 takım ve 1 ülke seçmelisiniz.",
    };
  }
  if (mode === "mixed" && !canTeamTeam && !canCountryTeam) {
    return {
      blocking: true,
      message: "Havuz çok küçük. En az 2 takım, ya da 1 takım ve 1 ülke seçin.",
    };
  }

  // Engelleyici değil ama oyunu tekdüze yapacak durumlar.
  if (pool.teams.length < 8) {
    return {
      blocking: false,
      message: `Havuzda yalnızca ${pool.teams.length} takım var; aynı eşleşmeler sık tekrar edecek.`,
    };
  }
  return null;
}
