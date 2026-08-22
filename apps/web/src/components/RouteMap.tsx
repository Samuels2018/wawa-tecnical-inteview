import L from 'leaflet';
import { useEffect } from 'react';
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { RoutePoint } from '../lib/types';

function numberedIcon(position: number): L.DivIcon {
  return L.divIcon({
    className: 'route-marker',
    html: `<span>${position}</span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

/** Fits the viewport around the route once points load or change. */
function FitBounds({ points }: { points: RoutePoint[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) {
      map.setView([-34.6, -58.44], 12);
      return;
    }
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 14);
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [40, 40] });
  }, [map, points]);
  return null;
}

export function RouteMap({ points }: { points: RoutePoint[] }) {
  return (
    <div className="route-map">
      <MapContainer center={[-34.6, -58.44]} zoom={12} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        <Polyline
          positions={points.map((p) => [p.lat, p.lng] as [number, number])}
          pathOptions={{ weight: 3, opacity: 0.8 }}
        />
        {points.map((point, index) => (
          <Marker
            key={point.id ?? index}
            position={[point.lat, point.lng]}
            icon={numberedIcon(index + 1)}
          >
            <Tooltip direction="top" offset={[0, -10]}>
              {index + 1}. {point.name || `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`}
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
      {points.length === 0 && <p className="map-empty">This route has no points yet.</p>}
    </div>
  );
}
