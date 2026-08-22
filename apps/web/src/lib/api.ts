const BASE = '/api';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });

  if (!res.ok) {
    let message = `Request failed with status ${res.status}`;
    try {
      const body: unknown = await res.json();
      const msg = (body as { message?: unknown }).message;
      if (typeof msg === 'string') message = msg;
      else if (Array.isArray(msg)) message = msg.join(' · ');
    } catch (parseError) {
      const reason = parseError instanceof Error ? parseError.message : 'unknown parse error';
      message = `${message} [response_unparseable: ${reason}]`;
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export interface DutyPayload {
  routeId: string;
  unitId: string;
  startAt: string;
  endAt: string;
}

export const api = {
  routes: {
    list: () => request<import('./types').RouteListItem[]>('/routes'),
    get: (id: string) => request<import('./types').RouteDetail>(`/routes/${id}`),
    create: (body: unknown) =>
      request<import('./types').RouteDetail>('/routes', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (id: string, body: unknown) =>
      request<import('./types').RouteDetail>(`/routes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    remove: (id: string) => request<void>(`/routes/${id}`, { method: 'DELETE' }),
  },
  units: {
    list: () => request<import('./types').Unit[]>('/units'),
    create: (body: unknown) =>
      request<import('./types').Unit>('/units', { method: 'POST', body: JSON.stringify(body) }),
    remove: (id: string) => request<void>(`/units/${id}`, { method: 'DELETE' }),
  },
  duties: {
    list: (params?: { routeId?: string; unitId?: string }) => {
      const search = new URLSearchParams();
      if (params?.routeId) search.set('routeId', params.routeId);
      if (params?.unitId) search.set('unitId', params.unitId);
      const qs = search.toString();
      return request<import('./types').Duty[]>(`/duties${qs ? `?${qs}` : ''}`);
    },
    create: (body: DutyPayload) =>
      request<import('./types').Duty>('/duties', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Partial<DutyPayload>) =>
      request<import('./types').Duty>(`/duties/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    remove: (id: string) => request<void>(`/duties/${id}`, { method: 'DELETE' }),
    conflicts: () => request<import('./types').ConflictPair[]>('/duties/conflicts'),
  },
};
