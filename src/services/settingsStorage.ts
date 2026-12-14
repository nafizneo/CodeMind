import type { AppSettings } from '../types/codemind';
import { DEFAULT_SETTINGS, normalizeSettings } from '../utils/repository';

const STORAGE_KEY = 'codemind.settings.v1';

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return structuredClone(DEFAULT_SETTINGS);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return normalizeSettings(parsed);
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings: AppSettings): AppSettings {
  const normalized = normalizeSettings(settings);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota issues safely
    }
  }
  return normalized;
}

export function resetSettings(): AppSettings {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }
  return structuredClone(DEFAULT_SETTINGS);
}
