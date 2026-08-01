/** Oyunun çekirdek tipleri. İzomorfik — hem istemci hem sunucu kullanır. */

/** 1 = Kolay, 2 = Orta, 3 = Zor. Havuzlar kümülatiftir. */
export type Tier = 1 | 2 | 3;

export interface Team {
  id: string;
  name: string;
  /** "GS", "Cimbom" gibi halk arasındaki adlar — AI prompt'una verilir. */
  aliases: string[];
  country: string;
  /** ISO 3166-1 alpha-2; bayrak emojisi buradan üretilir. */
  countryCode: string;
  league: string;
  tier: Tier;
}

export interface Country {
  id: string;
  name: string;
  code: string;
  tier: Tier;
}

export type GameMode = "team-team" | "country-team" | "mixed";

/** Hazır kademeler ya da elle seçilmiş havuz. */
export type Difficulty = Tier | "custom";

export type Matchup =
  | { kind: "team-team"; a: Team; b: Team }
  | { kind: "country-team"; country: Country; team: Team };

export interface GameSettings {
  difficulty: Difficulty;
  /** difficulty === "custom" iken geçerli havuz. */
  customTeamIds: string[];
  customCountryIds: string[];
  mode: GameMode;
  /** null = süresiz */
  roundSeconds: number | null;
  /**
   * Ülke-takım modunda oyuncunun o ülkeyle bağı nasıl sayılsın?
   * false (varsayılan) → A milli takımında oynamış olmalı.
   * true → vatandaşlık/doğum yeri de yeterli.
   */
  citizenshipCounts: boolean;
  /**
   * Hızlı oyun: takım isimleri, skor ve süre yok. Eşleşme çıkar, tahminler
   * yapılır, sonuç görülür, sonraki eşleşmeye geçilir.
   */
  quickPlay: boolean;
  /**
   * Tur başlar başlamaz mikrofon açılsın ve tur boyunca AÇIK KALSIN.
   * Duyulan isimler sırayla doğrulanır, dinleme kesilmez.
   */
  autoListen: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  difficulty: 1,
  customTeamIds: [],
  customCountryIds: [],
  mode: "mixed",
  roundSeconds: 60,
  citizenshipCounts: false,
  // Oyun ilk açıldığında hızlı mod: takım kurmadan, skor tutmadan doğrudan
  // eşleşmeye başlanır. Klasik oyun ayarlardan bir dokunuşla açılıyor.
  quickPlay: true,
  autoListen: false,
};

export interface Player {
  id: string;
  name: string;
  score: number;
}

export type Verdict = "evet" | "hayir" | "belirsiz";

export type RoundOutcome = "dogru" | "yanlis" | "pas" | "sure-doldu";

export interface Round {
  id: string;
  matchup: Matchup;
  guess: string | null;
  resolvedPlayer: string | null;
  verdict: Verdict | null;
  /** Puanı alan oyuncunun id'si; kimse almadıysa null. */
  awardedTo: string | null;
  outcome: RoundOutcome;
}

/** Eşleşmenin tekrar kontrolü için kararlı anahtar (sıra bağımsız). */
export function matchupKey(m: Matchup): string {
  return m.kind === "team-team"
    ? ["tt", m.a.id, m.b.id].sort().join("|")
    : `ct|${m.country.id}|${m.team.id}`;
}

/** Eşleşmenin iki tarafını görüntüleme sırasına göre verir. */
export function matchupSides(m: Matchup): [
  { name: string; code: string; sub: string },
  { name: string; code: string; sub: string },
] {
  if (m.kind === "team-team") {
    return [
      { name: m.a.name, code: m.a.countryCode, sub: m.a.league },
      { name: m.b.name, code: m.b.countryCode, sub: m.b.league },
    ];
  }
  return [
    { name: m.country.name, code: m.country.code, sub: "Milli Takım" },
    { name: m.team.name, code: m.team.countryCode, sub: m.team.league },
  ];
}

/**
 * Birleşik Krallık alt birimlerinin kendi bayrak emojileri var ve bunlar
 * iki harfli kodla üretilemiyor (etiketli emoji dizisi gerekiyor).
 */
const SUBDIVISION_FLAGS: Record<string, string> = {
  "GB-ENG": "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  "GB-SCT": "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
  "GB-WLS": "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
};

/** ISO ülke kodundan bayrak emojisi ("TR" → 🇹🇷). */
export function flagEmoji(code: string): string {
  const subdivision = SUBDIVISION_FLAGS[code.toUpperCase()];
  if (subdivision) return subdivision;
  if (!/^[A-Za-z]{2}$/.test(code)) return "🏳️";
  return String.fromCodePoint(
    ...code
      .toUpperCase()
      .split("")
      .map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  );
}
