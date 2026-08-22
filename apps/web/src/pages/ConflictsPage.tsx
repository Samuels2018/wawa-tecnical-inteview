import { formatWindow } from '../lib/format';
import { useConflictPairs } from '../queries/hooks';

export function ConflictsPage() {
  const conflicts = useConflictPairs();

  return (
    <div className="page">
      <nav className="breadcrumb">
        <a href="/">Routes</a> <span className="muted">/</span> <span>Conflicts</span>
      </nav>

      <header className="page-header">
        <h1>Duty conflicts</h1>
        <p className="muted">
          Overlapping windows detected per unit. The database rejects new overlapping assignments;
          these are existing pairs worth reviewing.
        </p>
      </header>

      {conflicts.length === 0 ? (
        <p className="empty card">No conflicts. Every unit has a clean schedule.</p>
      ) : (
        <table className="routes-table">
          <thead>
            <tr>
              <th>Unit</th>
              <th>Duty A</th>
              <th>Duty B</th>
            </tr>
          </thead>
          <tbody>
            {conflicts.map((pair) => (
              <tr key={`${pair.a.id}-${pair.b.id}`}>
                <td>
                  <strong>{pair.a.unit?.code ?? pair.unitId}</strong>
                </td>
                <td>
                  <code>{pair.a.id.slice(0, 8)}</code>{' '}
                  <span className="muted">{formatWindow(pair.a.startAt, pair.a.endAt)}</span>{' '}
                  {pair.a.route?.name ? <em>· {pair.a.route.name}</em> : null}
                </td>
                <td>
                  <code>{pair.b.id.slice(0, 8)}</code>{' '}
                  <span className="muted">{formatWindow(pair.b.startAt, pair.b.endAt)}</span>{' '}
                  {pair.b.route?.name ? <em>· {pair.b.route.name}</em> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
