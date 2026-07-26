/**
 * Veri havuzu ve eşleştirme kurallarının doğrulaması.
 *
 *   npm run verify
 *
 * Elle gözle kontrol etmek yerine kuralları makineye sorduruyoruz: aynı ligden
 * çift üretiliyor mu, ülke kendi takımıyla eşleşiyor mu, tekrar çıkıyor mu,
 * ve dar özel havuzlarda oyun kilitleniyor mu.
 */
import { COUNTRIES, countriesUpTo } from "@/lib/data/countries";
import { LEAGUE_GROUPS, TEAMS, teamsUpTo } from "@/lib/data/teams";
import { drawMatchup, pushRecent } from "@/lib/game/pairing";
import { checkPool, resolvePool, type Pool } from "@/lib/game/pool";
import {
  DEFAULT_GAME_SETTINGS,
  flagEmoji,
  matchupKey,
  type GameMode,
  type Matchup,
  type Tier,
} from "@/lib/game/types";

let failures = 0;

function check(label: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  ✓ ${label}`);
  } else {
    failures++;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

function tierPool(tier: Tier): Pool {
  return { teams: teamsUpTo(tier), countries: countriesUpTo(tier) };
}

function describe(m: Matchup): string {
  return m.kind === "team-team"
    ? `${flagEmoji(m.a.countryCode)} ${m.a.name}  vs  ${flagEmoji(m.b.countryCode)} ${m.b.name}`
    : `${flagEmoji(m.country.code)} ${m.country.name} (milli)  vs  ${flagEmoji(m.team.countryCode)} ${m.team.name}`;
}

console.log("\n=== Veri bütünlüğü ===");

const teamIds = TEAMS.map((t) => t.id);
const dupTeamIds = teamIds.filter((id, i) => teamIds.indexOf(id) !== i);
check("Takım id'leri benzersiz", dupTeamIds.length === 0, [...new Set(dupTeamIds)].join(", "));

const countryIds = COUNTRIES.map((c) => c.id);
const dupCountryIds = countryIds.filter((id, i) => countryIds.indexOf(id) !== i);
check("Ülke id'leri benzersiz", dupCountryIds.length === 0, [...new Set(dupCountryIds)].join(", "));

check("Boş id yok", TEAMS.every((t) => t.id.length > 0));

const badFlags = [...TEAMS, ...COUNTRIES].filter(
  (x) => flagEmoji("countryCode" in x ? x.countryCode : x.code) === "🏳️",
);
check("Tüm bayrak kodları çözülüyor", badFlags.length === 0, badFlags.map((x) => x.name).join(", "));

check(
  "Her takım bir lig grubuna ait",
  LEAGUE_GROUPS.reduce((n, g) => n + g.teams.length, 0) === TEAMS.length,
);
console.log(`  · ${LEAGUE_GROUPS.length} lig grubu`);

console.log("\n=== Havuz büyüklükleri (kümülatif) ===");
for (const tier of [1, 2, 3] as Tier[]) {
  const pool = tierPool(tier);
  const label = { 1: "Kolay", 2: "Orta ", 3: "Zor  " }[tier];
  console.log(
    `  ${label} → ${String(pool.teams.length).padStart(3)} takım, ${String(pool.countries.length).padStart(3)} ülke`,
  );
  check(`Tier ${tier} havuzu oyun için yeterli`, pool.teams.length >= 20 && pool.countries.length >= 10);
}

console.log("\n=== Eşleştirme kuralları (her zorlukta 3000 çekiliş) ===");

for (const tier of [1, 2, 3] as Tier[]) {
  let sameLeague = 0;
  let selfCountry = 0;
  let sameTeam = 0;
  let repeats = 0;
  let nulls = 0;
  let recent: string[] = [];
  const kinds = { "team-team": 0, "country-team": 0 };
  const pool = tierPool(tier);

  for (let i = 0; i < 3000; i++) {
    const m = drawMatchup({ pool, mode: "mixed", recent });
    if (!m) {
      nulls++;
      continue;
    }
    kinds[m.kind]++;

    if (m.kind === "team-team") {
      if (m.a.id === m.b.id) sameTeam++;
      if (m.a.league === m.b.league) sameLeague++;
    } else if (m.team.country === m.country.name) {
      selfCountry++;
    }

    const key = matchupKey(m);
    if (recent.includes(key)) repeats++;
    recent = pushRecent(recent, key);
  }

  console.log(
    `\n  Zorluk ${tier}: ${kinds["team-team"]} takım-takım, ${kinds["country-team"]} ülke-takım`,
  );
  check("  Eşleşme her seferinde üretildi", nulls === 0, `${nulls} boş`);
  check("  Aynı takım kendisiyle eşleşmedi", sameTeam === 0, `${sameTeam} kez`);
  check("  Aynı ligden çift üretilmedi", sameLeague === 0, `${sameLeague} kez`);
  check("  Ülke kendi takımıyla eşleşmedi", selfCountry === 0, `${selfCountry} kez`);
  check("  Son 20 turda tekrar yok", repeats === 0, `${repeats} tekrar`);
}

console.log("\n=== Her mod ayrı ayrı çalışıyor ===");
for (const mode of ["team-team", "country-team", "mixed"] as GameMode[]) {
  const pool = tierPool(2);
  let ok = 0;
  for (let i = 0; i < 300; i++) {
    const m = drawMatchup({ pool, mode });
    if (!m) continue;
    if (mode === "mixed" || m.kind === mode) ok++;
  }
  check(`  ${mode}`, ok === 300, `${300 - ok} hatalı/boş`);
}

console.log("\n=== Özel havuz sınır durumları ===");

// Tek lig seçildiğinde "aynı lig yasak" kuralı hiçbir eşleşmeye izin vermez.
// Kademeli gevşetme devreye girip oyunu kilitlememeli.
const superLig = LEAGUE_GROUPS.find((g) => g.league === "Süper Lig");
if (!superLig) {
  failures++;
  console.log("  ✗ Süper Lig grubu bulunamadı");
} else {
  const single = resolvePool({
    ...DEFAULT_GAME_SETTINGS,
    difficulty: "custom",
    customTeamIds: superLig.teams.map((t) => t.id),
    customCountryIds: [],
  });
  const drawn = Array.from({ length: 200 }, () =>
    drawMatchup({ pool: single, mode: "team-team" }),
  );
  check(
    "  Tek lig seçildiğinde yine eşleşme üretiliyor (kural gevşetiliyor)",
    drawn.every((m) => m !== null),
    `${drawn.filter((m) => m === null).length} boş`,
  );
  console.log(`    örnek: ${describe(drawn[0]!)}`);
}

// İki takım, sıfır ülke → takım-takım oynanır, ülke-takım oynanmaz.
const twoTeams = resolvePool({
  ...DEFAULT_GAME_SETTINGS,
  difficulty: "custom",
  customTeamIds: [TEAMS[0].id, TEAMS[5].id],
  customCountryIds: [],
});
check(
  "  2 takım + 0 ülke: takım-takım geçerli",
  checkPool(twoTeams, "team-team")?.blocking !== true,
);
check(
  "  2 takım + 0 ülke: ülke-takım engelleniyor",
  checkPool(twoTeams, "country-team")?.blocking === true,
);
check(
  "  2 takım + 0 ülke: karışık modda ülke-takım üretilmiyor",
  Array.from({ length: 50 }, () => drawMatchup({ pool: twoTeams, mode: "mixed" })).every(
    (m) => m?.kind === "team-team",
  ),
);

// Boş havuz → null, ve kurulum ekranı bunu engellemeli.
const empty = resolvePool({
  ...DEFAULT_GAME_SETTINGS,
  difficulty: "custom",
  customTeamIds: [],
  customCountryIds: [],
});
check("  Boş havuz engelleniyor", checkPool(empty, "mixed")?.blocking === true);
check("  Boş havuzda çekiliş null döner", drawMatchup({ pool: empty, mode: "mixed" }) === null);

// Tek takım + tek ülke (aynı ülkeden) → eşleşme imkânsız, null dönmeli.
const turkishTeam = TEAMS.find((t) => t.country === "Türkiye")!;
const turkey = COUNTRIES.find((c) => c.name === "Türkiye")!;
const impossible = resolvePool({
  ...DEFAULT_GAME_SETTINGS,
  difficulty: "custom",
  customTeamIds: [turkishTeam.id],
  customCountryIds: [turkey.id],
});
check(
  "  Ülke ile kendi takımı tek başına kaldığında null dönüyor",
  drawMatchup({ pool: impossible, mode: "country-team" }) === null,
);

console.log("\n=== Örnek eşleşmeler (Zorluk 2) ===");
let sample: string[] = [];
for (let i = 0; i < 6; i++) {
  const m = drawMatchup({ pool: tierPool(2), mode: "mixed", recent: sample });
  if (!m) continue;
  sample = pushRecent(sample, matchupKey(m));
  console.log(`  ${describe(m)}`);
}

console.log(
  failures === 0 ? "\n✅ Tüm kontroller geçti.\n" : `\n❌ ${failures} kontrol başarısız.\n`,
);
process.exit(failures === 0 ? 0 : 1);
