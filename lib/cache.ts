interface Entry<T> {
  at: number;
  value: T;
}

const globalForCache = globalThis as typeof globalThis & {
  __sfCache?: Map<string, Entry<unknown>>;
};

const cache = (globalForCache.__sfCache ??= new Map<string, Entry<unknown>>());

/** In-memory TTL cache (per process). Keeps YouTube API quota usage low. */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key) as Entry<T> | undefined;
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}
