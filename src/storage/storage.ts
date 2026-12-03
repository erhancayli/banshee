/** Thin localStorage wrapper: never throws, corrupt JSON yields the default. */

export function getJSON<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === undefined) return defaultValue;
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed === undefined || parsed === null ? defaultValue : (parsed as T);
    } catch {
      return defaultValue;
    }
  } catch {
    return defaultValue;
  }
}

/** Returns true when the value was written, false on any failure. */
export function setJSON(key: string, value: unknown): boolean {
  try {
    const text = JSON.stringify(value);
    if (text === undefined) return false;
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

/** Returns true when the removal succeeded, false on any failure. */
export function remove(key: string): boolean {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
