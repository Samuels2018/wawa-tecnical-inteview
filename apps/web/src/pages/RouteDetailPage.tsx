import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConflictsBanner } from '../components/ConflictsBanner';
import { DutiesPanel } from '../components/DutiesPanel';
import { DutyForm } from '../components/DutyForm';
import { RouteFormModal } from '../components/RouteFormModal';
import { RouteMap } from '../components/RouteMap';
import { ApiError } from '../lib/api';
import { useConflictPairs, useRoute, useUpdateRoute } from '../queries/hooks';

export function RouteDetailPage() {
  const params = useParams<{ id: string }>();
  const routeId = params.id ?? '';
  const route = useRoute(routeId);
  const conflicts = useConflictPairs();
  const updateRoute = useUpdateRoute();
  const [editing, setEditing] = useState(false);

  if (route.isLoading) return <p className="page empty">Loading route…</p>;
  if (route.isError || !route.data)
    return (
      <div className="page">
        <p className="error-banner">
          Failed to load the route. {(route.error as Error | null)?.message}
        </p>
        <Link to="/">← Back to routes</Link>
      </div>
    );

  const data = route.data;
  // Conflicts involving duties of THIS route (pairs are per-unit, any route).
  const routeConflicts = conflicts.filter(
    (p) => p.a.routeId === data.id && p.b.routeId === data.id,
  );

  const handleEdit = async (values: {
    name: string | null;
    points: Array<{ lat: number; lng: number; name?: string }>;
  }) => {
    try {
      await updateRoute.mutateAsync({ id: data.id, body: values });
      setEditing(false);
    } catch {
      // error shown inside the modal
    }
  };

  return (
    <div className="page">
      <nav className="breadcrumb">
        <Link to="/">Routes</Link> <span className="muted">/</span>{' '}
        <span>{data.name || 'Untitled route'}</span>
      </nav>

      <header className="page-header">
        <h1>{data.name || <em>Untitled route</em>}</h1>
        <button type="button" onClick={() => setEditing(true)}>
          Edit route
        </button>
      </header>

      <ConflictsBanner />

      <div className="detail-grid">
        <RouteMap points={data.points} />

        <aside className="detail-side">
          <section className="card">
            <h3>
              Points <span className="badge">{data.points.length}</span>
            </h3>
            <ol className="points-list">
              {data.points.map((point, index) => (
                <li key={point.id}>
                  <strong>{index + 1}.</strong>{' '}
                  {point.name ?? <span className="muted">waypoint</span>}{' '}
                  <span className="muted mono">
                    ({point.lat.toFixed(5)}, {point.lng.toFixed(5)})
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <DutiesPanel duties={data.duties} conflicts={routeConflicts} />

          <DutyForm routeId={data.id} />
        </aside>
      </div>

      {editing && (
        <RouteFormModal
          title="Edit route"
          submitLabel="Save changes"
          pending={updateRoute.isPending}
          error={updateRoute.error instanceof ApiError ? updateRoute.error.message : null}
          initial={{ name: data.name, points: data.points }}
          onSubmit={handleEdit}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
