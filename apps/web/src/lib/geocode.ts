/**
 * Address search against Nominatim (OpenStreetMap's geocoder).
 * No API key, same OSM ecosystem as the Leaflet tiles.
 *
 * Usage-policy notes: requests are user-triggered (search button / Enter,
 * never per keystroke) and the browser sends Origin/Referer automatically,
 * which is how Nominatim expects browser clients to identify themselves.
 */

export interface GeoPlace {
  label: string;
  lat: number;
  lng: number;
}

/** Raw Nominatim `format=jsonv2` result item (only fields we consume). */
export interface NominatimItem {
  display_name?: unknown;
  lat?: unknown;
  lon?: unknown;
}

/**
 * Maps a raw Nominatim payload to GeoPlaces. Tolerates junk entries
 * (missing/null or non-numeric coordinates are skipped) and keeps result
 * order. Null is rejected before Number() coercion on purpose: Number(null)
 * is 0, which would silently place points at lat/lng (0,0).
 */
export function parseNominatim(items: unknown): GeoPlace[] {
  if (!Array.isArray(items)) return [];
  const places: GeoPlace[] = [];
  for (const item of items) {
    const rec = (item ?? {}) as NominatimItem;
    if (rec.lat == null || rec.lon == null) continue;
    const lat = Number(rec.lat);
    const lng = Number(rec.lon);
    const label = typeof rec.display_name === 'string' ? rec.display_name : '';
    if (!label || Number.isNaN(lat) || Number.isNaN(lng)) continue;
    places.push({ label, lat, lng });
  }
  return places;
}

export async function searchPlaces(query: string, timeoutMs = 8000): Promise<GeoPlace[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url =
    'https://nominatim.openstreetmap.org/search?' +
    new URLSearchParams({ q: trimmed, format: 'jsonv2', limit: '5' });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Nominatim responded with status ${res.status}`);
    return parseNominatim(await res.json());
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Address search timed out');
    }
    throw err instanceof Error ? err : new Error('Address search failed');
  } finally {
    clearTimeout(timer);
  }
}
