const CACHE_TTL = { tle: 2 * 60 * 60 * 1000, weather: 10 * 60 * 1000, stars: 30 * 24 * 60 * 60 * 1000 };

export async function cachedFetch(key, url, ttlKey, parser = (response) => response.text()) {
  const cached = localStorage.getItem(key);
  if (cached) {
    try {
      const { timestamp, data } = JSON.parse(cached);
      if (Date.now() - timestamp < CACHE_TTL[ttlKey]) return data;
    } catch { localStorage.removeItem(key); }
  }
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await parser(response);
    localStorage.setItem(key, JSON.stringify({ timestamp: Date.now(), data }));
    return data;
  } catch (error) {
    console.warn(`Fetch failed for ${key}, falling back to cache if present:`, error);
    if (cached) return JSON.parse(cached).data;
    throw error;
  }
}
