import { ApiError } from '../lib/api';
import { formatWindow } from '../lib/format';
import type { ConflictPair, Duty } from '../lib/types';
import { useDeleteDuty } from '../queries/hooks';

interface Props {
  duties: Duty[];
  conflicts: ConflictPair[];
}

export function DutiesPanel({ duties, conflicts }: Props) {
  const removeDuty = useDeleteDuty();

  const conflictedIds = new Set<string>();
  for (const pair of conflicts) {
    conflictedIds.add(pair.a.id);
    conflictedIds.add(pair.b.id);
  }

  const handleDelete = async (id: string) => {
    try {
      await removeDuty.mutateAsync(id);
    } catch {
      // surfaced via mutation error banner below
    }
  };

  return (
    <section className="card">
      <h3>
        Duties <span className="badge">{duties.length}</span>
        {conflicts.length > 0 && (
          <span className="badge conflict">⚠ {conflicts.length} conflict(s)</span>
        )}
      </h3>

      {removeDuty.error && (
        <p className="error-banner">
          {removeDuty.error instanceof ApiError
            ? removeDuty.error.message
            : 'Could not delete the duty'}
        </p>
      )}

      {duties.length === 0 ? (
        <p className="empty">No duties assigned to this route yet.</p>
      ) : (
        <ul className="duty-list">
          {duties.map((duty) => {
            const isConflicted = conflictedIds.has(duty.id);
            return (
              <li key={duty.id} className={isConflicted ? 'duty-row conflicted' : 'duty-row'}>
                <div>
                  <strong>{duty.unit?.code ?? duty.unitId}</strong>
                  <span className="muted">{duty.unit?.label ? ` · ${duty.unit.label}` : ''}</span>
                  {isConflicted && <span className="badge conflict">overlap</span>}
                </div>
                <time>{formatWindow(duty.startAt, duty.endAt)}</time>
                <button
                  type="button"
                  className="danger ghost"
                  onClick={() => handleDelete(duty.id)}
                  disabled={removeDuty.isPending}
                  aria-label={`Delete duty of ${duty.unit?.code ?? duty.unitId}`}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
