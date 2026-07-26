import type { Pool } from "@/lib/game/pool";
import {
  matchupKey,
  type Country,
  type GameMode,
  type Matchup,
  type Team,
} from "@/lib/game/types";

/**
 * Eşleşme üretimi — saf fonksiyonlar, `rng` enjekte edilebilir (test için).
 *
 * Kör rastgelelik kötü oyun üretir. Üç kural devrede:
 *   1. Takım-takım eşleşmesinde iki takım AYNI LİGDEN olamaz.
 *      (Galatasaray–Fenerbahçe hem çok kolay hem oyunun ruhuna aykırı; oyunun
 *      özü farklı ülkelerden takımları birleştiren oyuncuyu bulmak.)
 *   2. Ülke-takım eşleşmesinde takım o ülkeden olamaz.
 *      ("Türkiye + Galatasaray" anlamsız bir soru.)
 *   3. Son turlarda çıkan eşleşme tekrar çıkmaz.
 *
 * Kurallar KADEMELİ olarak gevşetilir. Özel havuzda kullanıcı tek bir lig
 * seçebiliyor; o durumda "aynı lig yasak" kuralı hiçbir eşleşmeye izin vermez
 * ve katı davranmak oyunu kilitler. Kullanıcı o ligi bilerek seçtiğine göre
 * kuralı gevşetip oynatmak doğru davranış.
 */

export const RECENT_LIMIT = 20;
const RANDOM_ATTEMPTS = 40;

type Rng = () => number;

interface Constraints {
  differentLeague: boolean;
  avoidRecent: boolean;
}

/** Katıdan gevşeğe: ilk sağlanan seviye kullanılır. */
const LEVELS: Constraints[] = [
  { differentLeague: true, avoidRecent: true },
  { differentLeague: true, avoidRecent: false },
  { differentLeague: false, avoidRecent: true },
  { differentLeague: false, avoidRecent: false },
];

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

function teamPairOk(a: Team, b: Team, c: Constraints): boolean {
  if (a.id === b.id) return false;
  return !c.differentLeague || a.league !== b.league;
}

/** Ülkenin kendi takımı hiçbir seviyede eşleşmez — soru anlamsız olurdu. */
function countryPairOk(country: Country, team: Team): boolean {
  return team.country !== country.name;
}

export interface DrawOptions {
  pool: Pool;
  mode: GameMode;
  /** Son eşleşmelerin `matchupKey` değerleri. */
  recent?: readonly string[];
  rng?: Rng;
}

/** Havuz seçilen modda hiç eşleşme veremiyorsa `null` döner. */
export function drawMatchup(opts: DrawOptions): Matchup | null {
  const { pool, mode, recent = [], rng = Math.random } = opts;
  const seen = new Set(recent);
  const { teams, countries } = pool;

  const kinds: Exclude<GameMode, "mixed">[] = [];
  if (mode !== "country-team" && teams.length >= 2) kinds.push("team-team");
  if (mode !== "team-team" && teams.length >= 1 && countries.length >= 1) {
    kinds.push("country-team");
  }
  if (kinds.length === 0) return null;

  for (const constraints of LEVELS) {
    // Önce rastgele deneme: büyük havuzlarda neredeyse her zaman ilk turda tutar.
    for (let i = 0; i < RANDOM_ATTEMPTS; i++) {
      const kind = kinds.length === 1 ? kinds[0] : pick(kinds, rng);
      const candidate =
        kind === "team-team"
          ? tryTeamPair(pick(teams, rng), pick(teams, rng), constraints)
          : tryCountryPair(pick(countries, rng), pick(teams, rng));

      if (candidate && !(constraints.avoidRecent && seen.has(matchupKey(candidate)))) {
        return candidate;
      }
    }

    // Rastgele tutmadıysa havuz küçük demektir; tüm geçerli eşleşmeleri
    // sayıp içinden seçiyoruz. Böylece "teorik olarak mümkün ama rastgele
    // bulunamayan" durumlarda oyun kilitlenmiyor.
    const all = enumerate(pool, kinds, constraints, seen);
    if (all.length > 0) return pick(all, rng);
  }

  return null;
}

function tryTeamPair(a: Team, b: Team, c: Constraints): Matchup | null {
  return teamPairOk(a, b, c) ? { kind: "team-team", a, b } : null;
}

function tryCountryPair(country: Country, team: Team): Matchup | null {
  return countryPairOk(country, team) ? { kind: "country-team", country, team } : null;
}

function enumerate(
  pool: Pool,
  kinds: readonly Exclude<GameMode, "mixed">[],
  constraints: Constraints,
  seen: ReadonlySet<string>,
): Matchup[] {
  const out: Matchup[] = [];
  const keep = (m: Matchup) => {
    if (constraints.avoidRecent && seen.has(matchupKey(m))) return;
    out.push(m);
  };

  if (kinds.includes("team-team")) {
    for (let i = 0; i < pool.teams.length; i++) {
      for (let j = i + 1; j < pool.teams.length; j++) {
        const a = pool.teams[i];
        const b = pool.teams[j];
        if (teamPairOk(a, b, constraints)) keep({ kind: "team-team", a, b });
      }
    }
  }

  if (kinds.includes("country-team")) {
    for (const country of pool.countries) {
      for (const team of pool.teams) {
        if (countryPairOk(country, team)) keep({ kind: "country-team", country, team });
      }
    }
  }

  return out;
}

/** Geçmişi sabit uzunlukta tutar. */
export function pushRecent(recent: readonly string[], key: string): string[] {
  return [key, ...recent.filter((k) => k !== key)].slice(0, RECENT_LIMIT);
}
