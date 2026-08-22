import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RouteFormModal } from '../components/RouteFormModal';
import { ApiError } from '../lib/api';
import { useConflicts, useCreateRoute, useDeleteRoute, useRoutes } from '../queries/hooks';

export function RoutesListPage() {
  const routes = useRoutes();
  const conflicts = useConflicts();
  const createRoute = useCreateRoute();
  const deleteRoute = useDeleteRoute();
  const [creating, setCreating] = useState(false);

  const handleCreate = async (values: {
    name: string | null;
    points: Array<{ lat: number; lng: number; name?: string }>;
  }) => {
    try {
      await createRoute.mutateAsync(values);
      setCreating(false);
    } catch {
      // error shown inside the modal
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Routes</h1>
          <p className="muted">
            Plan corridors as ordered geographic points and inspect their duties.
          </p>
        </div>
        <button type="button" onClick={() => setCreating(true)}>
          + New route
        </button>
      </header>

      {deleteRoute.error && (
        <p className="error-banner">
          {deleteRoute.error instanceof ApiError
            ? deleteRoute.error.message
            : 'Could not delete the route'}
        </p>
      )}

      {routes.isLoading ? (
        <p className="empty">Loading routes…</p>
      ) : routes.isError ? (
        <p className="error-banner">Failed to load routes: {String(routes.error)}</p>
      ) : (routes.data ?? []).length === 0 ? (
        <p className="empty card">No routes yet. Create the first one with “+ New route”.</p>
      ) : (
        <table className="routes-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Points</th>
              <th>Duties</th>
              <th>Preview</th>
              <th aria-label="actions" />
            </tr>
          </thead>
          <tbody>
            {(routes.data ?? []).map((route) => (
              <tr key={route.id}>
                <td>
                  <Link to={`/routes/${route.id}`}>{route.name || <em>Untitled route</em>}</Link>
                </td>
                <td>{route.points.length}</td>
                <td>{route._count?.duties ?? 0}</td>
                <td className="muted">{describeWindow(route.points)}</td>
                <td className="row-actions">
                  <Link to={`/routes/${route.id}`} role="button" className="ghost">
                    Open
                  </Link>
                  <button
                    type="button"
                    className="danger ghost"
                    disabled={deleteRoute.isPending}
                    onClick={() => {
                      if (
                        window.confirm('Delete this route? Its points and duties are removed too.')
                      )
                        void deleteRoute.mutateAsync(route.id).catch(() => undefined);
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {!conflicts.isLoading && (conflicts.data?.length ?? 0) > 0 && (
        <p className="hint-banner">
          Heads-up: {conflicts.data?.length} duty conflict(s) exist across units.
          <Link to="/conflicts"> Review them →</Link>
        </p>
      )}

      {creating && (
        <RouteFormModal
          title="New route"
          submitLabel="Create route"
          pending={createRoute.isPending}
          error={createRoute.error instanceof ApiError ? createRoute.error.message : null}
          onSubmit={handleCreate}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}

function describeWindow(points: Array<{ lat: number; lng: number; name?: string | null }>): string {
  if (points.length === 0) return '—';
  const first = points[0];
  const last = points[points.length - 1];
  return `${first.name ?? `${first.lat.toFixed(3)}, ${first.lng.toFixed(3)}`} → ${
    last.name ?? `${last.lat.toFixed(3)}, ${last.lng.toFixed(3)}`
  }`;
}
