"use client";

import { useSyncExternalStore } from "react";
import { defaultSettings, loadSettings, saveSettings, type AppSettings } from "@/lib/settings";

/**
 * Ayarların tek kaynağı.
 *
 * `useEffect` içinde localStorage okuyup `setState` etmek yerine
 * `useSyncExternalStore` kullanıyoruz: React sunucu anlık görüntüsünü
 * (varsayılanlar) SSR'da, istemci anlık görüntüsünü hidrasyondan sonra
 * kullanıyor. Böylece hidrasyon uyuşmazlığı da, "yüklendi mi" bayrağı da,
 * efekt içinden zincirleme render tetikleyen setState de ortadan kalkıyor.
 */

/** Sunucu anlık görüntüsü SABİT referans olmalı, yoksa sonsuz döngü olur. */
const SERVER_SNAPSHOT = defaultSettings();

let snapshot: AppSettings | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function getSnapshot(): AppSettings {
  snapshot ??= loadSettings();
  return snapshot;
}

function getServerSnapshot(): AppSettings {
  return SERVER_SNAPSHOT;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAppSettings(): AppSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function updateAppSettings(
  updater: (previous: AppSettings) => AppSettings,
): void {
  snapshot = updater(getSnapshot());
  saveSettings(snapshot);
  notify();
}
