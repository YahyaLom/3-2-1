"use client";

import { DEFAULT_GAME_SETTINGS, type GameSettings } from "@/lib/game/types";
import {
  DEFAULT_MODEL,
  type LLMConfig,
  type ModelInfo,
  type WebSearchMode,
} from "@/lib/llm/types";

const STORAGE_KEY = "takimbilme:settings";

export interface AppSettings {
  /** BYOK — anahtar yalnızca bu tarayıcıda durur, sunucuda saklanmaz. */
  apiKey: string;
  model: string;
  /** Bu anahtarla çekilen canlı model listesi. */
  models: ModelInfo[];
  /** Listenin hangi anahtara ait olduğunun parmak izi. */
  modelsKeyRef: string;
  /** Kullanıcı modeli bilerek seçtiyse otomatik değiştirme. */
  modelPinned: boolean;
  setupDone: boolean;
  /** İnternet araması tercihi — grounding'in kendi kotası olduğu için ayrı. */
  webSearch: WebSearchMode;
  game: GameSettings;
  /** Oyuncu isimleri — aynı grup tekrar oynarken kurulum atlanır. */
  playerNames: string[];
}

export function defaultSettings(): AppSettings {
  return {
    apiKey: "",
    model: DEFAULT_MODEL,
    models: [],
    modelsKeyRef: "",
    modelPinned: false,
    setupDone: false,
    // Standart olarak KAPALI. Grounding'in modelden ayrı ve dar bir kotası var
    // (ücretsiz katmanda günde 500); açık gelmesi, oyunun ilk oturumunda kotayı
    // sessizce yakıyordu. Açan kullanıcı Ayarlar'dan bir dokunuşla açıyor,
    // kapalıyken de her karara `WARN_SEARCH_OFF` uyarısı iliştiriliyor.
    webSearch: "off",
    game: { ...DEFAULT_GAME_SETTINGS },
    playerNames: ["Takım 1", "Takım 2"],
  };
}

/**
 * Anahtarın parmak izi — "bu model listesi hâlâ bu anahtara mı ait?" sorusunu
 * anahtarı ikinci kez saklamadan cevaplar.
 */
export function keyRef(apiKey: string): string {
  const k = apiKey.trim();
  if (!k) return "";
  return `${k.length}:${k.slice(-4)}`;
}

export function loadSettings(): AppSettings {
  const base = defaultSettings();
  if (typeof window === "undefined") return base;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;

    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : base.apiKey,
      model: typeof parsed.model === "string" && parsed.model ? parsed.model : base.model,
      models: Array.isArray(parsed.models) ? parsed.models : [],
      modelsKeyRef: typeof parsed.modelsKeyRef === "string" ? parsed.modelsKeyRef : "",
      modelPinned: parsed.modelPinned === true,
      setupDone: parsed.setupDone === true,
      // Saklanmış tercih korunur; hiç seçim yoksa varsayılan olan "off"a düşer.
      webSearch: parsed.webSearch === "auto" ? "auto" : "off",
      game: { ...base.game, ...(parsed.game ?? {}) },
      playerNames:
        Array.isArray(parsed.playerNames) && parsed.playerNames.length >= 2
          ? parsed.playerNames.filter((n): n is string => typeof n === "string")
          : base.playerNames,
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Depolama dolu ya da kapalı — oyun yine de oynanabilir, sessizce geç.
  }
}

/** Her API çağrısında gövdeye eklenen yapılandırma. */
export function activeConfig(s: AppSettings): LLMConfig {
  return { modelId: s.model, apiKey: s.apiKey };
}

export function isConfigured(s: AppSettings): boolean {
  return s.apiKey.trim().length > 0;
}

/** Saklanan model listesi hâlâ geçerli anahtara mı ait? */
export function modelsFresh(s: AppSettings): boolean {
  return s.models.length > 0 && s.modelsKeyRef === keyRef(s.apiKey);
}

/**
 * Çekilen model listesini uygular. Kullanıcı modeli sabitlemediyse ve mevcut
 * seçim listede yoksa, önerilen modele geçer.
 */
export function applyModels(s: AppSettings, models: ModelInfo[]): AppSettings {
  const stillValid = models.some((m) => m.id === s.model);
  const recommended = models.find((m) => m.recommended)?.id ?? models[0]?.id ?? s.model;

  return {
    ...s,
    models,
    modelsKeyRef: keyRef(s.apiKey),
    model: s.modelPinned && stillValid ? s.model : recommended,
    setupDone: true,
  };
}

/** Kullanıcı elle model seçti — bundan sonra otomatik değiştirme. */
export function setModel(s: AppSettings, modelId: string): AppSettings {
  return { ...s, model: modelId, modelPinned: true };
}

/**
 * Anahtar değişti: saklanan model listesi artık başka bir anahtara ait olabilir,
 * aynı setState içinde geçersiz kılınır.
 */
export function setApiKey(s: AppSettings, apiKey: string): AppSettings {
  const sameKey = keyRef(apiKey) === s.modelsKeyRef;
  return {
    ...s,
    apiKey,
    models: sameKey ? s.models : [],
    modelsKeyRef: sameKey ? s.modelsKeyRef : "",
  };
}
