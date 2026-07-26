import type { Team, Tier } from "@/lib/game/types";

/**
 * Takım havuzu — dış API yok, bilerek statik.
 *
 * Kulüp listeleri yıllarca değişmez; doğruluk zaten Gemini + Google Search
 * katmanında sağlanıyor. Bir API'ye bağlanmak oyunun çevrimdışı da açılabilen
 * yapısını gereksiz yere kırardı.
 *
 * Kademeler KÜMÜLATİF: "Orta" seçilirse Tier 1 + Tier 2 birlikte havuzda olur.
 *
 * Not: Havuza güncel lig kadrosundan çok TARİHSEL olarak önemli kulüpler
 * alındı. Oyun "bu kulüpte kim oynadı" oyunu olduğu için Bursaspor ya da
 * Deportivo La Coruña, bu sezon hangi ligde olduklarından bağımsız olarak
 * bir alt sıra takımından çok daha iyi soru üretiyor.
 */

/** [isim, halk arasındaki adlar, kademe, lig (varsayılanı ezmek için)] */
type Entry = [name: string, aliases: string[], tier: Tier, league?: string];

const TR_MAP: Record<string, string> = {
  ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u",
  Ç: "c", Ğ: "g", İ: "i", Ö: "o", Ş: "s", Ü: "u",
};

function slug(name: string): string {
  return name
    .replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => TR_MAP[c] ?? c)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // birleşik aksan işaretleri
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function block(
  country: string,
  countryCode: string,
  defaultLeague: string,
  entries: Entry[],
): Team[] {
  return entries.map(([name, aliases, tier, league]) => ({
    id: slug(name),
    name,
    aliases,
    country,
    countryCode,
    league: league ?? defaultLeague,
    tier,
  }));
}

export const TEAMS: Team[] = [
  ...block("Türkiye", "TR", "Süper Lig", [
    ["Galatasaray", ["GS", "Cimbom", "Aslan"], 1],
    ["Fenerbahçe", ["FB", "Kanarya", "Fener"], 1],
    ["Beşiktaş", ["BJK", "Kartal"], 1],
    ["Trabzonspor", ["TS", "Bordo Mavi", "Fırtına"], 1],
    ["Başakşehir", ["İstanbul Başakşehir", "Turuncu Lacivert"], 2],
    ["Bursaspor", ["Timsah", "Yeşil Beyaz"], 2],
    ["Sivasspor", ["Yiğido"], 2],
    ["Konyaspor", ["Anadolu Kartalı"], 2],
    ["Antalyaspor", ["Akrepler"], 2],
    ["Kayserispor", ["Erciyes"], 2],
    ["Alanyaspor", [], 2],
    ["Çaykur Rizespor", ["Rizespor"], 2],
    ["Samsunspor", ["Kızıl Şimşekler"], 2],
    ["Kasımpaşa", [], 2],
    ["Göztepe", ["Göz Göz"], 2],
    ["Gaziantep FK", ["Gaziantepspor"], 2],
    ["MKE Ankaragücü", ["Ankaragücü"], 2],
    ["Gençlerbirliği", [], 2],
    ["Eskişehirspor", ["Es Es"], 2],
    ["Denizlispor", ["Horoz"], 2],
    ["Adana Demirspor", ["Şimşekler"], 3],
    ["Malatyaspor", ["Yeni Malatyaspor"], 3],
    ["Giresunspor", [], 3, "TFF 1. Lig"],
    ["Kocaelispor", ["Körfez Fırtınası"], 3, "TFF 1. Lig"],
    ["Boluspor", [], 3, "TFF 1. Lig"],
    ["Sakaryaspor", [], 3, "TFF 1. Lig"],
    ["Altay", [], 3, "TFF 1. Lig"],
    ["Bandırmaspor", [], 3, "TFF 1. Lig"],
    ["Manisa FK", ["Manisaspor"], 3, "TFF 1. Lig"],
    ["Erzurumspor", ["BB Erzurumspor"], 3, "TFF 1. Lig"],
    ["Karagümrük", ["Fatih Karagümrük"], 3],
    ["Ümraniyespor", [], 3, "TFF 1. Lig"],
  ]),

  ...block("İngiltere", "GB-ENG", "Premier Lig", [
    ["Manchester United", ["Man United", "Man Utd", "Kırmızı Şeytanlar"], 1],
    ["Manchester City", ["Man City", "City"], 1],
    ["Liverpool", ["Kırmızılar"], 1],
    ["Chelsea", ["Mavi Aslanlar"], 1],
    ["Arsenal", ["Topçular", "Gunners"], 1],
    ["Tottenham Hotspur", ["Tottenham", "Spurs"], 1],
    ["Everton", ["Toffees"], 2],
    ["Newcastle United", ["Newcastle", "Saksağanlar"], 2],
    ["Aston Villa", ["Villa"], 2],
    ["West Ham United", ["West Ham", "Çekiçler"], 2],
    ["Leicester City", ["Leicester", "Tilkiler"], 2],
    ["Leeds United", ["Leeds"], 2],
    ["Southampton", ["Azizler"], 2],
    ["Crystal Palace", ["Palace"], 2],
    ["Wolverhampton", ["Wolves", "Kurtlar"], 2],
    ["Fulham", [], 2],
    ["Nottingham Forest", ["Forest"], 2],
    ["Brighton", ["Martılar"], 2],
    ["Blackburn Rovers", ["Blackburn"], 3],
    ["Bolton Wanderers", ["Bolton"], 3, "Championship"],
    ["Sheffield United", ["Sheffield Utd"], 3, "Championship"],
    ["Sunderland", ["Kara Kediler"], 3, "Championship"],
    ["Middlesbrough", ["Boro"], 3, "Championship"],
    ["Derby County", ["Derby"], 3, "Championship"],
    ["Stoke City", ["Stoke"], 3, "Championship"],
    ["Norwich City", ["Norwich"], 3, "Championship"],
    ["Watford", ["Eşek Arıları"], 3, "Championship"],
    ["Birmingham City", ["Birmingham"], 3, "Championship"],
    ["Portsmouth", ["Pompey"], 3, "Championship"],
    ["Charlton Athletic", ["Charlton"], 3, "Championship"],
  ]),

  ...block("İspanya", "ES", "La Liga", [
    ["Real Madrid", ["Madrid", "Los Blancos", "Kraliyet"], 1],
    ["Barcelona", ["Barça", "Barsa", "Blaugrana"], 1],
    ["Atletico Madrid", ["Atletico", "Atleti", "Colchoneros"], 1],
    ["Sevilla", [], 1],
    ["Valencia", ["Yarasalar"], 1],
    ["Athletic Bilbao", ["Athletic Club", "Bilbao"], 2],
    ["Real Sociedad", ["Sociedad", "La Real"], 2],
    ["Villarreal", ["Sarı Denizaltı"], 2],
    ["Real Betis", ["Betis"], 2],
    ["Celta Vigo", ["Celta"], 2],
    ["Espanyol", [], 2],
    ["Deportivo La Coruna", ["Deportivo", "Depor"], 2],
    ["Getafe", [], 2],
    ["Malaga", [], 2],
    ["Real Zaragoza", ["Zaragoza"], 2],
    ["Osasuna", [], 3],
    ["Rayo Vallecano", ["Rayo"], 3],
    ["Levante", [], 3],
    ["Real Valladolid", ["Valladolid"], 3],
    ["Sporting Gijon", ["Gijon"], 3],
    ["Racing Santander", ["Santander"], 3],
    ["Mallorca", ["Real Mallorca"], 3],
    ["Granada", [], 3],
    ["Cadiz", [], 3],
    ["Almeria", [], 3],
    ["Elche", [], 3],
  ]),

  ...block("İtalya", "IT", "Serie A", [
    ["Juventus", ["Juve", "Yaşlı Kadın"], 1],
    ["AC Milan", ["Milan", "Rossoneri"], 1],
    ["Inter", ["Internazionale", "Nerazzurri"], 1],
    ["Napoli", [], 1],
    ["Roma", ["AS Roma", "Kurtlar"], 1],
    ["Lazio", ["SS Lazio"], 1],
    ["Fiorentina", ["Viola"], 2],
    ["Atalanta", ["La Dea"], 2],
    ["Torino", ["Toro"], 2],
    ["Sampdoria", ["Samp"], 2],
    ["Udinese", [], 2],
    ["Bologna", [], 2],
    ["Parma", [], 2],
    ["Genoa", [], 2],
    ["Sassuolo", [], 2],
    ["Cagliari", [], 2],
    ["Hellas Verona", ["Verona"], 3],
    ["Empoli", [], 3],
    ["Lecce", [], 3],
    ["Palermo", [], 3, "Serie B"],
    ["Brescia", [], 3, "Serie B"],
    ["Chievo Verona", ["Chievo"], 3],
  ]),

  ...block("Almanya", "DE", "Bundesliga", [
    ["Bayern Münih", ["Bayern", "Bayern Munich", "FCB"], 1],
    ["Borussia Dortmund", ["Dortmund", "BVB"], 1],
    ["Bayer Leverkusen", ["Leverkusen"], 1],
    ["Schalke 04", ["Schalke"], 1],
    ["RB Leipzig", ["Leipzig"], 2],
    ["Borussia Mönchengladbach", ["Mönchengladbach", "Gladbach"], 2],
    ["Eintracht Frankfurt", ["Frankfurt"], 2],
    ["VfB Stuttgart", ["Stuttgart"], 2],
    ["Werder Bremen", ["Bremen"], 2],
    ["VfL Wolfsburg", ["Wolfsburg"], 2],
    ["Hamburger SV", ["Hamburg", "HSV"], 2],
    ["Hertha Berlin", ["Hertha"], 2],
    ["1. FC Köln", ["Köln", "Koln"], 2],
    ["TSG Hoffenheim", ["Hoffenheim"], 2],
    ["SC Freiburg", ["Freiburg"], 3],
    ["Mainz 05", ["Mainz"], 3],
    ["FC Augsburg", ["Augsburg"], 3],
    ["VfL Bochum", ["Bochum"], 3],
    ["Union Berlin", [], 3],
    ["St. Pauli", ["Sankt Pauli"], 3],
    ["Fortuna Düsseldorf", ["Düsseldorf"], 3, "2. Bundesliga"],
    ["1. FC Nürnberg", ["Nürnberg"], 3, "2. Bundesliga"],
    ["Kaiserslautern", ["1. FC Kaiserslautern"], 3, "2. Bundesliga"],
    ["MSV Duisburg", ["Duisburg"], 3, "2. Bundesliga"],
    ["Arminia Bielefeld", ["Bielefeld"], 3, "2. Bundesliga"],
  ]),

  ...block("Fransa", "FR", "Ligue 1", [
    ["Paris Saint-Germain", ["PSG", "Paris"], 1],
    ["Marsilya", ["Marseille", "Olympique Marsilya", "OM"], 1],
    ["Lyon", ["Olympique Lyon", "OL"], 1],
    ["Monaco", ["AS Monaco"], 1],
    ["Lille", ["LOSC"], 2],
    ["Nice", ["OGC Nice"], 2],
    ["Rennes", ["Stade Rennais"], 2],
    ["Bordeaux", ["Girondins Bordeaux"], 2],
    ["Saint-Etienne", ["Saint Etienne", "ASSE"], 2],
    ["Nantes", ["FC Nantes"], 2],
    ["Lens", ["RC Lens"], 2],
    ["Montpellier", [], 2],
    ["Toulouse", [], 3],
    ["Strasbourg", [], 3],
    ["Reims", ["Stade Reims"], 3],
    ["Auxerre", ["AJ Auxerre"], 3],
    ["Lorient", [], 3],
    ["Angers", [], 3],
    ["Brest", [], 3],
    ["Sochaux", [], 3, "Ligue 2"],
    ["Caen", [], 3, "Ligue 2"],
  ]),

  ...block("Hollanda", "NL", "Eredivisie", [
    ["Ajax", ["Amsterdam"], 1],
    ["PSV Eindhoven", ["PSV", "Eindhoven"], 1],
    ["Feyenoord", ["Rotterdam"], 1],
    ["AZ Alkmaar", ["AZ", "Alkmaar"], 2],
    ["Twente", ["FC Twente"], 2],
    ["Utrecht", ["FC Utrecht"], 2],
    ["Vitesse", [], 2],
    ["Heerenveen", [], 3],
    ["Groningen", ["FC Groningen"], 3],
    ["NEC Nijmegen", ["NEC"], 3],
    ["Willem II", [], 3],
    ["Sparta Rotterdam", [], 3],
  ]),

  ...block("Portekiz", "PT", "Primeira Liga", [
    ["Porto", ["FC Porto", "Ejderhalar"], 1],
    ["Benfica", ["SL Benfica", "Kartallar"], 1],
    ["Sporting Lizbon", ["Sporting CP", "Sporting"], 1],
    ["Braga", ["SC Braga"], 2],
    ["Vitoria Guimaraes", ["Guimaraes"], 2],
    ["Boavista", [], 2],
    ["Rio Ave", [], 3],
    ["Maritimo", [], 3],
    ["Estoril", [], 3],
    ["Belenenses", [], 3],
  ]),

  ...block("İskoçya", "GB-SCT", "İskoçya Premiership", [
    ["Celtic", ["Glasgow Celtic"], 1],
    ["Rangers", ["Glasgow Rangers"], 1],
    ["Aberdeen", [], 2],
    ["Hearts", ["Heart of Midlothian"], 3],
    ["Hibernian", ["Hibs"], 3],
  ]),

  ...block("Rusya", "RU", "Rusya Premier Ligi", [
    ["Zenit", ["Zenit St. Petersburg"], 1],
    ["CSKA Moskova", ["CSKA Moscow"], 1],
    ["Spartak Moskova", ["Spartak Moscow"], 2],
    ["Lokomotiv Moskova", ["Lokomotiv Moscow"], 2],
    ["Dinamo Moskova", ["Dynamo Moscow"], 2],
    ["Rubin Kazan", [], 2],
    ["Krasnodar", ["FK Krasnodar"], 3],
    ["Rostov", ["FK Rostov"], 3],
    ["Anzhi Mahaçkala", ["Anzhi"], 3],
  ]),

  ...block("Ukrayna", "UA", "Ukrayna Premier Ligi", [
    ["Shakhtar Donetsk", ["Shakhtar"], 1],
    ["Dinamo Kiev", ["Dynamo Kyiv"], 1],
    ["Dnipro", ["Dnipropetrovsk"], 2],
    ["Metalist Kharkiv", ["Metalist"], 3],
    ["Zorya Luhansk", ["Zorya"], 3],
  ]),

  ...block("Yunanistan", "GR", "Süper Lig Yunanistan", [
    ["Olympiakos", ["Olympiacos"], 1],
    ["Panathinaikos", [], 2],
    ["AEK Atina", ["AEK Athens", "AEK"], 2],
    ["PAOK", ["PAOK Selanik"], 2],
    ["Aris Selanik", ["Aris"], 3],
    ["Atromitos", [], 3],
    ["OFI Girit", ["OFI"], 3],
  ]),

  ...block("Belçika", "BE", "Belçika Pro Ligi", [
    ["Anderlecht", ["RSC Anderlecht"], 1],
    ["Club Brugge", ["Brugge", "Bruges"], 1],
    ["Standard Liege", ["Standard"], 2],
    ["Gent", ["KAA Gent"], 2],
    ["Genk", ["KRC Genk"], 3],
    ["Antwerp", ["Royal Antwerp"], 3],
    ["Charleroi", [], 3],
  ]),

  ...block("Avusturya", "AT", "Avusturya Bundesliga", [
    ["Red Bull Salzburg", ["Salzburg"], 2],
    ["Rapid Viyana", ["Rapid Wien"], 2],
    ["Austria Viyana", ["Austria Wien"], 3],
    ["Sturm Graz", [], 3],
    ["LASK", ["LASK Linz"], 3],
  ]),

  ...block("İsviçre", "CH", "İsviçre Süper Ligi", [
    ["Basel", ["FC Basel"], 2],
    ["Young Boys", ["BSC Young Boys"], 2],
    ["Zürih", ["FC Zürich"], 3],
    ["Grasshopper", ["Grasshoppers Zürich"], 3],
    ["Servette", [], 3],
    ["St. Gallen", [], 3],
    ["Lugano", [], 3],
  ]),

  ...block("Danimarka", "DK", "Danimarka Superliga", [
    ["Kopenhag", ["FC Copenhagen", "FC København"], 2],
    ["Brøndby", ["Brondby"], 2],
    ["Midtjylland", ["FC Midtjylland"], 3],
    ["AGF Aarhus", ["AGF"], 3],
  ]),

  ...block("Norveç", "NO", "Eliteserien", [
    ["Rosenborg", [], 2],
    ["Molde", [], 3],
    ["Brann", [], 3],
  ]),

  ...block("İsveç", "SE", "Allsvenskan", [
    ["Malmö FF", ["Malmö", "Malmo"], 2],
    ["AIK", ["AIK Stockholm"], 2],
    ["IFK Göteborg", ["Göteborg"], 3],
    ["Hammarby", [], 3],
  ]),

  ...block("Çekya", "CZ", "Çekya 1. Ligi", [
    ["Slavia Prag", ["Slavia Praha"], 2],
    ["Sparta Prag", ["Sparta Praha"], 2],
    ["Viktoria Plzen", ["Plzen"], 3],
    ["Banik Ostrava", ["Ostrava"], 3],
  ]),

  ...block("Polonya", "PL", "Ekstraklasa", [
    ["Legia Varşova", ["Legia Warsaw"], 2],
    ["Lech Poznan", ["Poznan"], 2],
    ["Wisla Krakow", ["Wisla"], 3],
    ["Slask Wroclaw", ["Wroclaw"], 3],
  ]),

  ...block("Hırvatistan", "HR", "Hırvatistan 1. Ligi", [
    ["Dinamo Zagreb", ["Zagreb"], 2],
    ["Hajduk Split", ["Hajduk"], 2],
    ["Rijeka", ["HNK Rijeka"], 3],
    ["Osijek", [], 3],
  ]),

  ...block("Sırbistan", "RS", "Sırbistan Süper Ligi", [
    ["Kızılyıldız", ["Crvena Zvezda", "Red Star Belgrade"], 2],
    ["Partizan", ["Partizan Belgrad"], 2],
    ["Vojvodina", [], 3],
  ]),

  ...block("Romanya", "RO", "Liga I", [
    ["Steaua Bükreş", ["Steaua", "FCSB"], 2],
    ["Dinamo Bükreş", ["Dinamo Bucuresti"], 3],
    ["CFR Cluj", ["Cluj"], 3],
  ]),

  ...block("Brezilya", "BR", "Brasileirão", [
    ["Flamengo", ["CR Flamengo"], 3],
    ["Palmeiras", [], 3],
    ["Corinthians", [], 3],
    ["São Paulo", ["Sao Paulo FC"], 3],
    ["Santos", ["Santos FC"], 3],
    ["Grêmio", ["Gremio"], 3],
    ["Internacional", ["Inter Porto Alegre"], 3],
    ["Fluminense", [], 3],
    ["Botafogo", [], 3],
    ["Cruzeiro", [], 3],
    ["Atlético Mineiro", ["Atletico Mineiro"], 3],
    ["Vasco da Gama", ["Vasco"], 3],
  ]),

  ...block("Arjantin", "AR", "Arjantin Primera División", [
    ["Boca Juniors", ["Boca"], 3],
    ["River Plate", ["River"], 3],
    ["Independiente", [], 3],
    ["Racing Club", ["Racing"], 3],
    ["San Lorenzo", [], 3],
    ["Estudiantes", [], 3],
    ["Vélez Sarsfield", ["Velez"], 3],
    ["Newell's Old Boys", ["Newells"], 3],
  ]),

  ...block("Uruguay", "UY", "Uruguay Primera División", [
    ["Peñarol", ["Penarol"], 3],
    ["Nacional", ["Club Nacional"], 3],
  ]),

  ...block("Şili", "CL", "Şili Primera División", [
    ["Colo-Colo", ["Colo Colo"], 3],
    ["Universidad de Chile", [], 3],
  ]),

  ...block("Kolombiya", "CO", "Categoría Primera A", [
    ["Atlético Nacional", ["Atletico Nacional"], 3],
    ["Millonarios", [], 3],
  ]),

  ...block("Meksika", "MX", "Liga MX", [
    ["Club América", ["America"], 3],
    ["Chivas Guadalajara", ["Chivas", "Guadalajara"], 3],
    ["Cruz Azul", [], 3],
    ["Tigres UANL", ["Tigres"], 3],
    ["Monterrey", ["Rayados"], 3],
    ["Pumas UNAM", ["Pumas"], 3],
  ]),

  ...block("ABD", "US", "MLS", [
    ["LA Galaxy", ["Los Angeles Galaxy"], 3],
    ["Inter Miami", [], 3],
    ["New York Red Bulls", ["NY Red Bulls"], 3],
    ["Seattle Sounders", ["Sounders"], 3],
    ["LAFC", ["Los Angeles FC"], 3],
    ["DC United", [], 3],
  ]),

  ...block("Suudi Arabistan", "SA", "Suudi Pro Ligi", [
    ["Al-Hilal", ["Al Hilal"], 3],
    ["Al-Nassr", ["Al Nassr"], 3],
    ["Al-Ittihad", ["Al Ittihad"], 3],
    ["Al-Ahli", ["Al Ahli Cidde"], 3],
  ]),

  ...block("Katar", "QA", "Katar Yıldızlar Ligi", [
    ["Al-Sadd", ["Al Sadd"], 3],
    ["Al-Duhail", ["Al Duhail"], 3],
  ]),

  ...block("Birleşik Arap Emirlikleri", "AE", "BAE Pro Ligi", [
    ["Al-Ain", ["Al Ain"], 3],
  ]),

  ...block("Japonya", "JP", "J1 Ligi", [
    ["Kashima Antlers", ["Kashima"], 3],
    ["Urawa Red Diamonds", ["Urawa Reds"], 3],
    ["Gamba Osaka", ["Gamba"], 3],
    ["Yokohama F. Marinos", ["Yokohama"], 3],
  ]),

  ...block("Güney Kore", "KR", "K Ligi 1", [
    ["Jeonbuk Hyundai Motors", ["Jeonbuk"], 3],
    ["FC Seoul", ["Seoul"], 3],
  ]),

  ...block("Çin", "CN", "Çin Süper Ligi", [
    ["Guangzhou FC", ["Guangzhou Evergrande"], 3],
    ["Shanghai Port", ["Shanghai SIPG"], 3],
  ]),

  ...block("Mısır", "EG", "Mısır Premier Ligi", [
    ["Al Ahly", ["Ahly"], 3],
    ["Zamalek", [], 3],
  ]),

  ...block("Fas", "MA", "Botola Pro", [
    ["Wydad Casablanca", ["Wydad"], 3],
    ["Raja Casablanca", ["Raja"], 3],
  ]),

  ...block("Güney Afrika", "ZA", "Güney Afrika Premier Ligi", [
    ["Kaizer Chiefs", [], 3],
    ["Orlando Pirates", [], 3],
  ]),

  ...block("Tunus", "TN", "Tunus Ligue 1", [
    ["Espérance", ["Esperance Tunis"], 3],
  ]),

  ...block("İsrail", "IL", "İsrail Premier Ligi", [
    ["Maccabi Tel Aviv", ["Maccabi"], 3],
    ["Maccabi Haifa", [], 3],
  ]),

  ...block("İran", "IR", "İran Pro Ligi", [
    ["Persepolis", [], 3],
    ["Esteghlal", [], 3],
  ]),

  ...block("Avustralya", "AU", "A-League", [
    ["Sydney FC", ["Sydney"], 3],
    ["Melbourne Victory", ["Melbourne"], 3],
  ]),

  ...block("Bulgaristan", "BG", "Birinci Profesyonel Lig", [
    ["Levski Sofya", ["Levski Sofia"], 3],
    ["CSKA Sofya", ["CSKA Sofia"], 3],
  ]),

  ...block("Macaristan", "HU", "Nemzeti Bajnokság I", [
    ["Ferencváros", ["Ferencvaros"], 3],
  ]),

  ...block("Kıbrıs", "CY", "Kıbrıs 1. Ligi", [["APOEL", ["APOEL Nicosia"], 3]]),
  ...block("Azerbaycan", "AZ", "Azerbaycan Premyer Liqası", [
    ["Karabağ", ["Qarabag"], 3],
  ]),
  ...block("Kazakistan", "KZ", "Kazakistan Premier Ligi", [
    ["Astana", ["FC Astana"], 3],
  ]),
  ...block("Slovakya", "SK", "Slovakya Süper Ligi", [
    ["Slovan Bratislava", ["Slovan"], 3],
  ]),
  ...block("Slovenya", "SI", "Slovenya PrvaLiga", [
    ["Maribor", ["NK Maribor"], 3],
  ]),
  ...block("Belarus", "BY", "Belarus Premier Ligi", [
    ["BATE Borisov", ["BATE"], 3],
  ]),
  ...block("Moldova", "MD", "Moldova Süper Ligi", [
    ["Sheriff Tiraspol", ["Sheriff"], 3],
  ]),
  ...block("Finlandiya", "FI", "Veikkausliiga", [
    ["HJK Helsinki", ["HJK"], 3],
  ]),
];

/** Seçilen zorluğa kadar olan tüm takımlar (kümülatif). */
export function teamsUpTo(tier: Tier): Team[] {
  return TEAMS.filter((t) => t.tier <= tier);
}

const BY_ID = new Map(TEAMS.map((t) => [t.id, t]));

export function teamById(id: string): Team | undefined {
  return BY_ID.get(id);
}

export interface LeagueGroup {
  country: string;
  countryCode: string;
  league: string;
  /** Ülke + lig birleşimi için kararlı anahtar. */
  key: string;
  teams: Team[];
}

/**
 * Takımları ülke → lig altında gruplar. Özel havuz seçicisi bunun üstüne
 * kuruluyor: 329 takımı düz liste hâlinde seçtirmek kullanılabilir değil,
 * ama "Süper Lig'i işaretle" tek tıkla oluyor.
 */
export const LEAGUE_GROUPS: LeagueGroup[] = (() => {
  const groups = new Map<string, LeagueGroup>();

  for (const team of TEAMS) {
    const key = `${team.country}::${team.league}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        country: team.country,
        countryCode: team.countryCode,
        league: team.league,
        key,
        teams: [],
      };
      groups.set(key, group);
    }
    group.teams.push(team);
  }

  // Büyük ligler üstte: seçiciyi açan kişi çoğunlukla onları arıyor.
  return [...groups.values()].sort((a, b) => {
    const diff = minTier(a) - minTier(b);
    if (diff !== 0) return diff;
    const size = b.teams.length - a.teams.length;
    if (size !== 0) return size;
    return a.country.localeCompare(b.country, "tr");
  });
})();

function minTier(group: LeagueGroup): number {
  return Math.min(...group.teams.map((t) => t.tier));
}
