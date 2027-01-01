type CacheEntry<T> = { value: T; fetchedAt: number };

// Wraps a fetch-backed function so a failure serves the last successful
// result instead of throwing or falling back to an empty/placeholder value -
// the page ends up looking exactly like it did on its last successful load,
// not a blank or error state. Module-scope, so it only helps within a warm
// serverless instance (the common case: back-to-back requests on the same
// instance), not across a cold start that's never once succeeded - there's
// genuinely nothing to fall back to the very first time. Keyed by the
// function's own arguments so one function called with different params
// (e.g. getLeagueDetails's two revalidate windows) keeps independent
// fallbacks per call shape.
export function withStaleFallback<Args extends unknown[], T>(
  label: string,
  fn: (...args: Args) => Promise<T>,
): (...args: Args) => Promise<T> {
  const cache = new Map<string, CacheEntry<T>>();

  return async (...args: Args): Promise<T> => {
    const key = JSON.stringify(args);
    try {
      const value = await fn(...args);
      cache.set(key, { value, fetchedAt: Date.now() });
      return value;
    } catch (err) {
      const stale = cache.get(key);
      if (stale) {
        const ageSeconds = Math.round((Date.now() - stale.fetchedAt) / 1000);
        console.error(
          `${label} failed, serving ${ageSeconds}s-old cached data instead:`,
          err,
        );
        return stale.value;
      }
      throw err;
    }
  };
}
