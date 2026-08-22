export interface RoutePoint {
  id: string;
  position: number;
  lat: number;
  lng: number;
  name?: string | null;
}

export interface UnitRef {
  code: string;
  label?: string | null;
}

export interface Duty {
  id: string;
  routeId: string;
  unitId: string;
  startAt: string;
  endAt: string;
  route?: { name?: string | null };
  unit?: UnitRef;
}

export interface RouteListItem {
  id: string;
  name?: string | null;
  points: RoutePoint[];
  _count?: { duties: number };
}

export interface RouteDetail {
  id: string;
  name?: string | null;
  points: RoutePoint[];
  duties: Duty[];
  _count?: { duties: number };
}

export interface Unit {
  id: string;
  code: string;
  label?: string | null;
  _count?: { duties: number };
}

export interface ConflictPair {
  unitId: string;
  a: Duty;
  b: Duty;
}
