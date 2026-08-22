import { formatWindow } from '../lib/format';
import { useConflictPairs } from '../queries/hooks';

/** Global conflict report across every unit, not only the current route. */
export function ConflictsBanner() {
  const conflicts = useConflictPairs();

  if (conflicts.length === 0) return null;

  return (
    <div className="conflicts-banner" role="alert">
      <strong>
        ⚠ {conflicts.length} assignment conflict{conflicts.length > 1 ? 's' : ''} detected
      </strong>
      <ul>
        {conflicts.slice(0, 5).map((pair) => (
          <li key={`${pair.a.id}-${pair.b.id}`}>
            Unit <strong>{pair.a.unit?.code ?? pair.unitId}</strong>:{' '}
            <code>{pair.a.id.slice(0, 8)}</code> {formatWindow(pair.a.startAt, pair.a.endAt)}{' '}
            overlaps <code>{pair.b.id.slice(0, 8)}</code>{' '}
            {formatWindow(pair.b.startAt, pair.b.endAt)}
          </li>
        ))}
        {conflicts.length > 5 && <li>…and {conflicts.length - 5} more</li>}
      </ul>
    </div>
  );
}
