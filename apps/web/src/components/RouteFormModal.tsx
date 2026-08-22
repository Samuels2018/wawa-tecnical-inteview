import { useMemo, useState } from 'react';
import { type GeoPlace, searchPlaces } from '../lib/geocode';
import type { RoutePoint } from '../lib/types';

export interface RouteFormValues {
  name?: string | null;
  points: Array<{ lat: string; lng: string; name: string }>;
}

interface Props {
  title: string;
  initial?: { name?: string | null; points?: RoutePoint[] };
  submitLabel: string;
  pending: boolean;
  error: string | null;
  onSubmit: (values: {
    name: string | null;
    points: Array<{ lat: number; lng: number; name?: string }>;
  }) => void;
  onClose: () => void;
}

export function RouteFormModal({
  title,
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
  onClose,
}: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [rows, setRows] = useState<RouteFormValues['points']>(() =>
    initial?.points?.length
      ? initial.points.map((p) => ({
          lat: String(p.lat),
          lng: String(p.lng),
          name: p.name ?? '',
        }))
      : [
          { lat: '', lng: '', name: '' },
          { lat: '', lng: '', name: '' },
        ],
  );

  const clientError = useMemo(() => validate(rows), [rows]);

  // Address search (Nominatim). Explicitly triggered — never per keystroke.
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<GeoPlace[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const runSearch = async () => {
    if (!query.trim() || searching) return;
    setSearching(true);
    setSearchError(null);
    try {
      const places = await searchPlaces(query);
      setResults(places);
      if (places.length === 0) setSearchError('No addresses matched that search');
    } catch (err) {
      setResults(null);
      setSearchError(err instanceof Error ? err.message : 'Address search failed');
    } finally {
      setSearching(false);
    }
  };

  /** Appends the picked place as a new point row; existing rows stay untouched. */
  const addPlace = (place: GeoPlace) => {
    setRows((prev) => [...prev, { lat: String(place.lat), lng: String(place.lng), name: '' }]);
    setResults(null);
    setQuery('');
    setSearchError(null);
  };

  const updateRow = (index: number, patch: Partial<RouteFormValues['points'][number]>) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    setRows((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (clientError || pending) return;
    onSubmit({
      name: name.trim() ? name.trim() : null,
      points: rows.map((row) => ({
        lat: Number(row.lat.trim()),
        lng: Number(row.lng.trim()),
        ...(row.name.trim() ? { name: row.name.trim() } : {}),
      })),
    });
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal aria-label={title}>
      <form className="modal" onSubmit={handleSubmit}>
        <h2>{title}</h2>

        <label className="field">
          <span>Route name (optional)</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            placeholder="Corridor A — North branch"
          />
        </label>

        <fieldset className="points-editor">
          <legend>
            Points (ordered — the polyline follows this list){' '}
            <span className={`hint ${clientError ? 'hint-error' : ''}`}>
              {clientError ?? `${rows.length} points`}
            </span>
          </legend>

          <div className="geosearch">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void runSearch();
                }
              }}
              placeholder="Find an address (OpenStreetMap)…"
              aria-label="Find an address"
            />
            <button
              type="button"
              onClick={() => void runSearch()}
              disabled={searching || !query.trim()}
            >
              {searching ? 'Searching…' : 'Search'}
            </button>
            {searchError && (
              <p className="geo-error" role="alert">
                {searchError}
              </p>
            )}
            {results && results.length > 0 && (
              <ul className="geo-results">
                {results.map((place) => (
                  <li key={`${place.lat},${place.lng}`}>
                    <button type="button" onClick={() => addPlace(place)}>
                      {place.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {rows.map((row, i) => (
            // Rows have no stable identity (they are plain lat/lng/name tuples
            // fully controlled by index), so the index is the correct key here.
            // biome-ignore lint/suspicious/noArrayIndexKey: controlled rows without stable identity
            <div className="point-row" key={i}>
              <span className="point-index">{i + 1}</span>
              <input
                inputMode="decimal"
                placeholder="lat"
                value={row.lat}
                onChange={(e) => updateRow(i, { lat: e.target.value })}
                aria-label={`Latitude of point ${i + 1}`}
              />
              <input
                inputMode="decimal"
                placeholder="lng"
                value={row.lng}
                onChange={(e) => updateRow(i, { lng: e.target.value })}
                aria-label={`Longitude of point ${i + 1}`}
              />
              <input
                className="point-name"
                placeholder="name (optional)"
                value={row.name}
                maxLength={120}
                onChange={(e) => updateRow(i, { name: e.target.value })}
                aria-label={`Name of point ${i + 1}`}
              />
              <button
                type="button"
                onClick={() => moveRow(i, -1)}
                disabled={i === 0}
                aria-label="Move up"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => moveRow(i, 1)}
                disabled={i === rows.length - 1}
                aria-label="Move down"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))}
                disabled={rows.length <= 2}
                aria-label="Remove point"
              >
                ✕
              </button>
            </div>
          ))}

          <button
            type="button"
            className="ghost"
            onClick={() => setRows((prev) => [...prev, { lat: '', lng: '', name: '' }])}
          >
            + Add point
          </button>
        </fieldset>

        {error && <p className="error-banner">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={pending || Boolean(clientError)}>
            {pending ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

function validate(rows: RouteFormValues['points']): string | null {
  if (rows.length < 2) return 'A route needs at least 2 points';
  for (const [index, row] of rows.entries()) {
    const lat = Number(row.lat.trim());
    const lng = Number(row.lng.trim());
    if (!row.lat.trim() || !row.lng.trim()) return `Point ${index + 1}: lat/lng are required`;
    if (Number.isNaN(lat) || lat < -90 || lat > 90)
      return `Point ${index + 1}: latitude must be in [-90, 90]`;
    if (Number.isNaN(lng) || lng < -180 || lng > 180)
      return `Point ${index + 1}: longitude must be in [-180, 180]`;
  }
  return null;
}
