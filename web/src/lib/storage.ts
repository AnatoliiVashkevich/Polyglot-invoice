// The web version (web/, owner 2026-11-29): the browser's own storage instead of the iPhone's secure storage
// (expo-secure-store has no web version). Same calls as SecureStore, so the screens stay the same.
// No "@/" imports: tested with plain Node.

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const store = (): Store | null => {
  try {
    return (globalThis as { localStorage?: Store }).localStorage ?? null;
  } catch {
    return null; // private window or blocked storage: nothing is remembered, the app still works
  }
};

export async function getItemAsync(key: string): Promise<string | null> {
  try {
    return store()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  try {
    store()?.setItem(key, value);
  } catch {
    // full or blocked: skip
  }
}

export async function deleteItemAsync(key: string): Promise<void> {
  try {
    store()?.removeItem(key);
  } catch {
    // blocked: skip
  }
}
