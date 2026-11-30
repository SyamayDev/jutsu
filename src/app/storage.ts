/**
 * Safe localStorage access. Every read is parsed inside try/catch and falls back
 * to a default, so corrupt or blocked storage can never crash the app.
 */
export const STORAGE_PREFIX = 'ninjutsu:v1:';

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readString(key: string): string | null {
  try {
    return store()?.getItem(STORAGE_PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

export function writeString(key: string, value: string): void {
  try {
    store()?.setItem(STORAGE_PREFIX + key, value);
  } catch {
    // Quota exceeded or storage disabled: the app keeps working without persistence.
  }
}

export function readJSON<T>(key: string, sanitize: (raw: unknown) => T): T {
  const text = readString(key);
  let raw: unknown = null;
  if (text !== null) {
    try {
      raw = JSON.parse(text);
    } catch {
      raw = null;
    }
  }
  return sanitize(raw);
}

export function writeJSON(key: string, value: unknown): void {
  try {
    writeString(key, JSON.stringify(value));
  } catch {
    // Non-serialisable values are ignored on purpose.
  }
}

export function removeKey(key: string): void {
  try {
    store()?.removeItem(STORAGE_PREFIX + key);
  } catch {
    // ignore
  }
}

/** Removes every `ninjutsu:v1:*` key. */
export function clearAll(): void {
  const s = store();
  if (!s) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(STORAGE_PREFIX)) keys.push(k);
    }
    for (const k of keys) s.removeItem(k);
  } catch {
    // ignore
  }
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
