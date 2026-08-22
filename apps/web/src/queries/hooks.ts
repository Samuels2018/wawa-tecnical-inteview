import {
  type UseMutationResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api, type DutyPayload } from '../lib/api';
import type { ConflictPair, Duty, RouteDetail, Unit } from '../lib/types';

export const keys = {
  routes: ['routes'] as const,
  route: (id: string) => ['route', id] as const,
  units: ['units'] as const,
  conflicts: ['conflicts'] as const,
};

export function useRoutes() {
  return useQuery({ queryKey: keys.routes, queryFn: api.routes.list });
}

export function useRoute(id: string | undefined) {
  return useQuery({
    queryKey: keys.route(id ?? ''),
    queryFn: () => api.routes.get(id as string),
    enabled: Boolean(id),
  });
}

export function useUnits() {
  return useQuery({ queryKey: keys.units, queryFn: api.units.list });
}

export function useConflicts() {
  return useQuery({ queryKey: keys.conflicts, queryFn: api.duties.conflicts });
}

function useInvalidator(): () => void {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.routes });
    void qc.invalidateQueries({ queryKey: keys.units });
    void qc.invalidateQueries({ queryKey: keys.conflicts });
    void qc.invalidateQueries({ queryKey: ['route'] });
  };
}

export function useCreateRoute(): UseMutationResult<RouteDetail, Error, unknown> {
  const invalidate = useInvalidator();
  return useMutation({ mutationFn: api.routes.create, onSuccess: invalidate });
}

export function useUpdateRoute(): UseMutationResult<
  RouteDetail,
  Error,
  { id: string; body: unknown }
> {
  const invalidate = useInvalidator();
  return useMutation({
    mutationFn: ({ id, body }) => api.routes.update(id, body),
    onSuccess: invalidate,
  });
}

export function useDeleteRoute(): UseMutationResult<void, Error, string> {
  const invalidate = useInvalidator();
  return useMutation({ mutationFn: api.routes.remove, onSuccess: invalidate });
}

export function useCreateUnit(): UseMutationResult<Unit, Error, unknown> {
  const invalidate = useInvalidator();
  return useMutation({ mutationFn: api.units.create, onSuccess: invalidate });
}

export function useDeleteUnit(): UseMutationResult<void, Error, string> {
  const invalidate = useInvalidator();
  return useMutation({ mutationFn: api.units.remove, onSuccess: invalidate });
}

export function useCreateDuty(): UseMutationResult<Duty, Error, DutyPayload> {
  const invalidate = useInvalidator();
  return useMutation({ mutationFn: api.duties.create, onSuccess: invalidate });
}

export function useDeleteDuty(): UseMutationResult<void, Error, string> {
  const invalidate = useInvalidator();
  return useMutation({ mutationFn: api.duties.remove, onSuccess: invalidate });
}

export function useConflictPairs(): ConflictPair[] {
  const { data } = useConflicts();
  return data ?? [];
}
