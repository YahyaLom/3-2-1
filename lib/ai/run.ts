import "server-only";
import { APICallError, generateObject, generateText, type ModelMessage } from "ai";
import type { z } from "zod";
import { outputTokenLimit, timeoutSignal } from "@/lib/llm/budget";
import { EMPTY_GROUNDING, readGrounding, type GroundingInfo } from "@/lib/llm/grounding";
import { makeRepair, parseLooseJson } from "@/lib/llm/repair";
import { resolveGroundedModel, resolveModel } from "@/lib/llm/router";
import { supportsFreeGrounding, type LLMConfig, type WebSearchMode } from "@/lib/llm/types";

/**
 * Grounded arama + yapılandırılmış sonuç.
 *
 * Ücretsiz katmanda grounding ile JSON şeması AYNI ÇAĞRIDA kullanılamıyor
 * (bu kombinasyon yalnızca Gemini 3 serisinde var). Bu yüzden iki aşama:
 *
 *   Aşama A — tools var, şema YOK. Format prompt'ta tarif edilir, çıktı
 *             `parseLooseJson` ile ayıklanır. Başarılıysa TEK ÇAĞRI. (hızlı yol)
 *   Aşama B — Aşama A'nın metni, tools OLMADAN şemaya dökülür. (yedek yol)
 *
 * Saf iki-çağrılı tasarım her turda iki kat gecikme demekti; canlı oynanan
 * bir parti oyununda bu oyunu öldürür. Hızlı yol vakaların çoğunu tek
 * çağrıda bitiriyor, yedek yol yalnızca model gevezelik ettiğinde devreye giriyor.
 *
 * ARAMA HER ZAMAN DENENMEZ. Google Search grounding'in modelden AYRI bir
 * kotası var (ücretsiz katmanda günde 500) ve bazı projelerde hiç açık değil.
 * Arama uğruna tüm isteği düşürmek oyunu durdurur; onun yerine aramasız
 * cevaba düşüp sonucu açıkça "doğrulanmadı" diye işaretliyoruz.
 */

/** Arama yapılamadığında kullanıcıya gösterilecek gerekçeler. */
const WARN_MODEL_CANNOT_SEARCH =
  "Seçili model ücretsiz katmanda Google araması yapamıyor. Bu cevap modelin kendi bilgisine dayanıyor ve özellikle kiralık/altyapı dönemlerinde hatalı olabilir. Ayarlar'dan Gemini 2.5 Flash'a geçebilirsiniz.";

const WARN_SEARCH_OFF =
  "İnternet araması kapalı. Bu cevap modelin kendi bilgisine dayanıyor ve transferlerde hatalı olabilir.";

const WARN_SEARCH_FAILED =
  "Google araması yapılamadı — arama kotası dolmuş ya da bu anahtar için açık olmayabilir. Model yine de cevapladı, ama bu sonuç aramayla doğrulanmadı.";

export interface GroundedRunInput<T> {
  config: LLMConfig;
  instructions: string;
  /** `prompt` ya da `messages`'tan biri verilir. */
  prompt?: string;
  messages?: ModelMessage[];
  /** Aşama A'da prompt'un sonuna eklenen JSON format tarifi. */
  jsonFormat: string;
  schema: z.ZodType<T>;
  /** Şemanın üst seviye anahtarları — `makeRepair` gövde tespiti için. */
  schemaKeys: string[];
  webSearch?: WebSearchMode;
  timeoutMs?: number;
}

export interface GroundedRunResult<T> {
  result: T;
  grounding: GroundingInfo;
  /** Tek çağrıda çözüldü mü? */
  fastPath: boolean;
  /** Arama yapılamadıysa kullanıcıya gösterilecek uyarı. */
  warning?: string;
}

/**
 * Arama denemesini iptal edip aramasız devam etmemiz gereken hata mı?
 *
 * 400 → model/anahtar googleSearch aracını kabul etmiyor.
 * 429 → kota; grounding'in kendi kotası olduğu için bu çoğu zaman ARAMA
 *       kotasıdır, modelin değil. Modelin kotasıysa aramasız deneme de
 *       429 döner ve gerçek hata kullanıcıya ulaşır.
 */
function isSearchRejection(err: unknown): boolean {
  if (!APICallError.isInstance(err)) return false;
  return err.statusCode === 400 || err.statusCode === 429;
}

export async function runGrounded<T>(
  input: GroundedRunInput<T>,
): Promise<GroundedRunResult<T>> {
  const {
    config,
    instructions,
    prompt,
    messages,
    jsonFormat,
    schema,
    schemaKeys,
    webSearch = "auto",
    timeoutMs,
  } = input;

  const promptWithFormat = prompt ? `${prompt}\n\n${jsonFormat}` : undefined;
  const messagesWithFormat = messages
    ? appendFormat(messages, jsonFormat)
    : undefined;

  const body = messagesWithFormat
    ? { messages: messagesWithFormat }
    : { prompt: promptWithFormat! };

  /** Aramasız düz çağrı. */
  const plain = () =>
    generateText({
      model: resolveModel(config),
      instructions,
      ...body,
      maxOutputTokens: outputTokenLimit(),
      abortSignal: timeoutSignal(timeoutMs),
    });

  // ---- Aşama A ----
  let text = "";
  let grounding: GroundingInfo = EMPTY_GROUNDING;
  let warning: string | undefined;

  const searchWanted =
    webSearch !== "off" && supportsFreeGrounding(config.modelId);

  if (!searchWanted) {
    // Aramayı hiç denemiyoruz: ya kullanıcı kapatmış ya da model ücretsiz
    // katmanda arama yapamıyor. Boşuna bir istek harcamanın anlamı yok.
    const res = await plain();
    text = res.text;
    warning = webSearch === "off" ? WARN_SEARCH_OFF : WARN_MODEL_CANNOT_SEARCH;
  } else {
    try {
      const { model, tools } = resolveGroundedModel(config);
      const res = await generateText({
        model,
        tools,
        instructions,
        ...body,
        maxOutputTokens: outputTokenLimit(),
        abortSignal: timeoutSignal(timeoutMs),
      });
      text = res.text;
      grounding = readGrounding(res.finalStep.providerMetadata, res.sources);
    } catch (err) {
      if (!isSearchRejection(err)) throw err;

      // Arama reddedildi. Oyunu durdurmak yerine aramasız cevaba düşüyoruz.
      // Bu deneme de aynı hatayı verirse sorun aramada değil modelde demektir
      // ve gerçek hata yukarı çıkar.
      const res = await plain();
      text = res.text;
      warning = WARN_SEARCH_FAILED;
    }
  }

  // ---- Hızlı yol: Aşama A'nın çıktısını doğrudan ayrıştır ----
  const parsed = schema.safeParse(parseLooseJson(text));
  if (parsed.success) {
    return { result: parsed.data, grounding, fastPath: true, warning };
  }

  // ---- Aşama B: tools yok, artık şema kullanabiliriz ----
  const { object } = await generateObject({
    model: resolveModel(config),
    schema,
    instructions:
      "Sana bir araştırma metni veriliyor. İçindeki bilgiyi istenen yapıya dönüştür. Metinde olmayan bilgi UYDURMA; metin bir sonuca varmıyorsa belirsizliği koru.",
    prompt: `Aşağıdaki araştırma metnini istenen yapıya dönüştür:\n\n"""\n${text}\n"""`,
    maxOutputTokens: outputTokenLimit(),
    abortSignal: timeoutSignal(timeoutMs),
    experimental_repairText: makeRepair(schemaKeys),
  });

  return { result: object, grounding, fastPath: false, warning };
}

/** JSON format tarifini son kullanıcı mesajına ekler (ses girişi için). */
function appendFormat(messages: ModelMessage[], jsonFormat: string): ModelMessage[] {
  const copy = [...messages];
  const last = copy[copy.length - 1];

  if (last?.role === "user" && Array.isArray(last.content)) {
    copy[copy.length - 1] = {
      ...last,
      content: [...last.content, { type: "text", text: jsonFormat }],
    };
    return copy;
  }
  return [...copy, { role: "user", content: jsonFormat }];
}
