/**
 * In-memory cache + in-flight de-dup, keyed by a caller-supplied string.
 * No TTL/eviction — this process is a hidden iframe that lives as long as the
 * Host App tab, so unbounded growth for a search-box exercise is not a real concern.
 */
const inFlight = new Map<string, Promise<unknown>>();
const completed = new Map<string, unknown>();

export async function withCache<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (completed.has(key)) {
    return completed.get(key) as T;
  }

  const existing = inFlight.get(key);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = load()
    .then((result) => {
      completed.set(key, result);
      return result;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}
