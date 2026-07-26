import type { Country, Tier } from "@/lib/game/types";

/**
 * Ülke havuzu — "Ülke + Takım" modunda kullanılır.
 *
 * Kademe, ülkenin futbol tarihindeki bilinirliğine göre: Tier 1'de bir
 * çocuğun bile sayabileceği ülkeler var, Tier 3'te ise oyunu gerçekten
 * zorlaştıran (ama yine de futbolcu çıkarmış) ülkeler.
 */

type Entry = [name: string, code: string, tier: Tier];

const ENTRIES: Entry[] = [
  // ---- Tier 1: futbolun merkez ülkeleri ----
  ["Brezilya", "BR", 1],
  ["Arjantin", "AR", 1],
  ["Fransa", "FR", 1],
  ["Almanya", "DE", 1],
  ["İtalya", "IT", 1],
  ["İspanya", "ES", 1],
  ["İngiltere", "GB-ENG", 1],
  ["Hollanda", "NL", 1],
  ["Portekiz", "PT", 1],
  ["Türkiye", "TR", 1],
  ["Belçika", "BE", 1],
  ["Uruguay", "UY", 1],
  ["Hırvatistan", "HR", 1],
  ["Meksika", "MX", 1],
  ["ABD", "US", 1],
  ["Rusya", "RU", 1],
  ["Polonya", "PL", 1],
  ["Danimarka", "DK", 1],
  ["İsveç", "SE", 1],
  ["İsviçre", "CH", 1],
  ["Avusturya", "AT", 1],
  ["Çekya", "CZ", 1],
  ["Sırbistan", "RS", 1],
  ["Yunanistan", "GR", 1],
  ["İskoçya", "GB-SCT", 1],

  // ---- Tier 2: düzenli olarak Avrupa'ya futbolcu veren ülkeler ----
  ["Nijerya", "NG", 2],
  ["Gana", "GH", 2],
  ["Fildişi Sahili", "CI", 2],
  ["Senegal", "SN", 2],
  ["Kamerun", "CM", 2],
  ["Fas", "MA", 2],
  ["Cezayir", "DZ", 2],
  ["Mısır", "EG", 2],
  ["Japonya", "JP", 2],
  ["Güney Kore", "KR", 2],
  ["Avustralya", "AU", 2],
  ["İran", "IR", 2],
  ["Kolombiya", "CO", 2],
  ["Şili", "CL", 2],
  ["Peru", "PE", 2],
  ["Paraguay", "PY", 2],
  ["Ekvador", "EC", 2],
  ["Ukrayna", "UA", 2],
  ["Romanya", "RO", 2],
  ["Bulgaristan", "BG", 2],
  ["Macaristan", "HU", 2],
  ["Norveç", "NO", 2],
  ["Finlandiya", "FI", 2],
  ["İrlanda", "IE", 2],
  ["Galler", "GB-WLS", 2],
  ["Kuzey İrlanda", "GB", 2],
  ["İzlanda", "IS", 2],
  ["Bosna-Hersek", "BA", 2],
  ["İsrail", "IL", 2],
  ["Slovakya", "SK", 2],
  ["Slovenya", "SI", 2],

  // ---- Tier 3: uzman seviyesi ----
  ["Tunus", "TN", 3],
  ["Venezuela", "VE", 3],
  ["Bolivya", "BO", 3],
  ["Kosta Rika", "CR", 3],
  ["Honduras", "HN", 3],
  ["Jamaika", "JM", 3],
  ["Panama", "PA", 3],
  ["Kanada", "CA", 3],
  ["Karadağ", "ME", 3],
  ["Kuzey Makedonya", "MK", 3],
  ["Arnavutluk", "AL", 3],
  ["Kosova", "XK", 3],
  ["Gürcistan", "GE", 3],
  ["Ermenistan", "AM", 3],
  ["Azerbaycan", "AZ", 3],
  ["Kazakistan", "KZ", 3],
  ["Özbekistan", "UZ", 3],
  ["Belarus", "BY", 3],
  ["Litvanya", "LT", 3],
  ["Letonya", "LV", 3],
  ["Estonya", "EE", 3],
  ["Moldova", "MD", 3],
  ["Kıbrıs", "CY", 3],
  ["Lüksemburg", "LU", 3],
  ["Malta", "MT", 3],
  ["Suudi Arabistan", "SA", 3],
  ["Katar", "QA", 3],
  ["Irak", "IQ", 3],
  ["Çin", "CN", 3],
  ["Gabon", "GA", 3],
  ["Mali", "ML", 3],
  ["Burkina Faso", "BF", 3],
  ["Gine", "GN", 3],
  ["Kongo Demokratik Cumhuriyeti", "CD", 3],
  ["Zambiya", "ZM", 3],
  ["Güney Afrika", "ZA", 3],
  ["Angola", "AO", 3],
  ["Cape Verde", "CV", 3],
  ["Togo", "TG", 3],
  ["Yeni Zelanda", "NZ", 3],
];

export const COUNTRIES: Country[] = ENTRIES.map(([name, code, tier]) => ({
  id: code.toLowerCase(),
  name,
  code,
  tier,
}));

/** Seçilen zorluğa kadar olan tüm ülkeler (kümülatif). */
export function countriesUpTo(tier: Tier): Country[] {
  return COUNTRIES.filter((c) => c.tier <= tier);
}
