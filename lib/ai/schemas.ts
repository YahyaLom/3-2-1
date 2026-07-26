import { z } from "zod";
import type { SourceLink } from "@/lib/llm/types";

/**
 * AI çıktı şemaları.
 *
 * Google'ın yapılandırılmış çıktısı OpenAPI 3.0'ın bir ALT KÜMESİNİ kabul
 * ediyor: `z.union` ve `z.record` reddediliyor, derin iç içe şemalar
 * tökezliyor. Ayrıca bu şemalar ücretsiz katmandaki küçük Flash modelleri
 * tarafından doldurulacak. Bu yüzden kurallar:
 *   - En fazla 2 derinlik, dizi-içinde-dizi yok
 *   - Enum'lar 3 değerle sınırlı
 *   - Her alanda `.describe()` — modeli asıl yönlendiren bu
 */

export const stintSchema = z.object({
  team: z.string().describe("Kulübün ya da milli takımın adı"),
  from: z.string().describe("Başlangıç yılı, ör. '2005'. Bilinmiyorsa '?'"),
  to: z.string().describe("Bitiş yılı, ör. '2008'. Hâlâ oynuyorsa 'günümüz'"),
  kind: z
    .enum(["seniorluk", "kiralik", "altyapi"])
    .describe(
      "Dönemin türü: 'seniorluk' = A takımında resmi maç, 'kiralik' = kiralık dönem, 'altyapi' = sadece altyapı/akademi",
    ),
});

export const verifySchema = z.object({
  resolvedPlayer: z
    .string()
    .describe(
      "Kullanıcının kastettiğini düşündüğün GERÇEK futbolcunun tam adı. Kimseyi tanıyamadıysan boş string.",
    ),
  verdict: z
    .enum(["evet", "hayir", "belirsiz"])
    .describe(
      "'evet' = her iki şart da doğrulandı, 'hayir' = en az biri kesinlikle yanlış, 'belirsiz' = güvenilir kaynak bulunamadı",
    ),
  confidence: z
    .enum(["yuksek", "orta", "dusuk"])
    .describe("Kaynakların netliğine göre kendi güvenin"),
  stints: z
    .array(stintSchema)
    .describe(
      "Sorulan iki tarafla ilgili dönemler. Boş dizi geçerli bir cevaptır (hiçbiri doğrulanamadıysa).",
    ),
  explanation: z
    .string()
    .describe(
      "Türkçe, en fazla 2 cümle gerekçe. Neden evet/hayır/belirsiz olduğunu söyle.",
    ),
});

export type VerifyResult = z.infer<typeof verifySchema>;
export type Stint = z.infer<typeof stintSchema>;

export const suggestSchema = z.object({
  players: z
    .array(
      z.object({
        name: z.string().describe("Futbolcunun tam adı"),
        sideA: z
          .string()
          .describe("Birinci taraftaki dönemi, ör. 'Galatasaray 2007-2011'"),
        sideB: z
          .string()
          .describe("İkinci taraftaki dönemi, ör. 'Inter 2011-2013'"),
      }),
    )
    .describe("En fazla 8 futbolcu. Emin olmadıklarını EKLEME. Boş dizi geçerli."),
  note: z
    .string()
    .describe(
      "Türkçe kısa not. Hiç bulunamadıysa nedenini yaz, bulunduysa boş string.",
    ),
});

export type SuggestResult = z.infer<typeof suggestSchema>;

/** Ses girişinde model ismi de kendisi çözer; ne duyduğunu da bildirir. */
export const transcribeSchema = verifySchema.extend({
  heard: z
    .string()
    .describe("Ses kaydında duyduğun futbolcu ismi, olduğu gibi"),
});

export type TranscribeResult = z.infer<typeof transcribeSchema>;

/* ------------------------------------------------------------------ */
/* API yanıt zarfları — istemci bu tipleri import eder                 */
/* ------------------------------------------------------------------ */

export interface GroundingSummary {
  active: boolean;
  queries: string[];
  /** Google şartları gereği gösterilmesi zorunlu arama önerisi HTML'i. */
  searchSuggestionsHtml?: string;
}

export interface VerifyResponse {
  ok: true;
  result: VerifyResult;
  sources: SourceLink[];
  grounding: GroundingSummary;
  /**
   * Sonuç tek çağrıda mı çözüldü (Aşama A)? `false` ise ikinci bir
   * yapılandırma çağrısı gerekti. Prompt kalitesini ölçmek için.
   */
  fastPath: boolean;
  /** Grounding'i olmayan bir model seçilmişse kullanıcıya gösterilecek uyarı. */
  warning?: string;
}

export interface SuggestResponse {
  ok: true;
  result: SuggestResult;
  sources: SourceLink[];
  grounding: GroundingSummary;
  warning?: string;
}
