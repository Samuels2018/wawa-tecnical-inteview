const DAY = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short' });
const TIME = new Intl.DateTimeFormat('es-AR', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "21 ago 08:00 → 21 ago 12:00" (second date only shown when it differs). */
export function formatWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 'invalid window';

  const sameDay = start.toDateString() === end.toDateString();
  const left = `${DAY.format(start)} ${TIME.format(start)}`;
  const right = sameDay ? TIME.format(end) : `${DAY.format(end)} ${TIME.format(end)}`;
  return `${left} → ${right}`;
}

/** Date → value usable by <input type="datetime-local"> in the local timezone. */
export function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/**
 * datetime-local input value ("2026-08-21T10:00", local wall time) → absolute
 * ISO instant. Sending instants avoids server-timezone ambiguity entirely.
 */
export function fromLocalInputValue(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Invalid datetime: ${value}`);
  return parsed.toISOString();
}
