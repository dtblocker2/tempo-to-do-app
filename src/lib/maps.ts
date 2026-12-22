import { isNative } from './android';

export interface MapPoint {
  lat: number;
  lng: number;
}

const TILE = 256;

export const clampLat = (lat: number): number => Math.max(-85.0511, Math.min(85.0511, lat));

/** Convert a latitude and longitude to pixel coordinates on a zoomed world map. */
export function lngLatToWorld(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const size = TILE * 2 ** zoom;
  const sin = Math.sin((clampLat(lat) * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/** Convert pixel coordinates on a zoomed world map back to latitude and longitude. */
export function worldToLngLat(x: number, y: number, zoom: number): MapPoint {
  const size = TILE * 2 ** zoom;
  const lng = ((x / size) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * y) / size;
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(n));
  return { lat: clampLat(lat), lng: Math.max(-180, Math.min(180, lng)) };
}

/** Tile image URL for the map picker. */
export function tileUrl(x: number, y: number, zoom: number): string {
  const count = 2 ** zoom;
  const wrappedX = ((x % count) + count) % count;
  return `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png`;
}

/** Google Maps directions link that shows the route to a task location. */
export function routeUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}&travelmode=driving`;
}

/** Open a web link in the system browser (Android) or in a new tab (browser). */
export function openExternalUrl(url: string): void {
  if (isNative()) {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_system';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Open the maps route to a task location. */
export function openRoute(point: MapPoint): void {
  openExternalUrl(routeUrl(point.lat, point.lng));
}
