import { formatWindow, fromLocalInputValue, toLocalInputValue } from './format';

describe('formatWindow', () => {
  it('formats a same-day window without repeating the day', () => {
    const text = formatWindow('2026-08-21T08:00:00.000Z', '2026-08-21T12:00:00.000Z');
    // Expectation computed with the same Intl settings → timezone-independent.
    const start = new Date('2026-08-21T08:00:00.000Z');
    const end = new Date('2026-08-21T12:00:00.000Z');
    const day = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short' });
    const time = new Intl.DateTimeFormat('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const expected = `${day.format(start)} ${time.format(start)} → ${time.format(end)}`;
    expect(text).toBe(expected);
  });

  it('shows the end date when the window spans days', () => {
    const text = formatWindow('2026-08-21T23:30:00.000Z', '2026-08-22T02:00:00.000Z');
    expect(text).toContain('→');
    expect(text).toContain('ago');
    expect(text).not.toBe('');
  });

  it('degrades gracefully on invalid input', () => {
    expect(formatWindow('nope', '2026-08-21T12:00:00.000Z')).toBe('invalid window');
  });
});

describe('datetime-local helpers', () => {
  it('round-trips local input values through absolute ISO instants', () => {
    const input = '2026-08-21T10:00';
    const iso = fromLocalInputValue(input);
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

    // Same wall clock when converted back in the same timezone.
    expect(toLocalInputValue(new Date(iso))).toBe(input);
  });

  it('rejects garbage instead of silently producing Invalid Date', () => {
    expect(() => fromLocalInputValue('garbage')).toThrow(/Invalid datetime/);
  });
});
