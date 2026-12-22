import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Crosshair, ExternalLink, Minus, Plus } from 'lucide-react';
import type { TaskLocation } from '../types';
import { lngLatToWorld, openRoute, tileUrl, worldToLngLat, type MapPoint } from '../lib/maps';
import { Modal } from './Modal';

const TILE = 256;
const MIN_ZOOM = 2;
const MAX_ZOOM = 19;

interface LocationMapModalProps {
  location: TaskLocation;
  onClose: () => void;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  moved: boolean;
}

/**
 * In-app map that shows a task place. It uses the same OpenStreetMap tiles as
 * the picker and needs no API key. The user can also open Google Maps.
 */
export function LocationMapModal({ location, onClose }: LocationMapModalProps) {
  const [center, setCenter] = useState<MapPoint>({ lat: location.lat, lng: location.lng });
  const [zoom, setZoom] = useState(15);
  const [me, setMe] = useState<MapPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  const centerWorld = useMemo(() => lngLatToWorld(center.lat, center.lng, zoom), [center.lat, center.lng, zoom]);

  const tiles = useMemo(() => {
    const halfW = 760;
    const halfH = 520;
    const left = centerWorld.x - halfW;
    const top = centerWorld.y - halfH;
    const right = centerWorld.x + halfW;
    const bottom = centerWorld.y + halfH;
    const count = 2 ** zoom;
    const x0 = Math.floor(left / TILE);
    const x1 = Math.floor(right / TILE);
    const y0 = Math.max(0, Math.floor(top / TILE));
    const y1 = Math.min(count - 1, Math.floor(bottom / TILE));
    const list: { key: string; url: string; left: number; top: number }[] = [];
    for (let tx = x0; tx <= x1; tx += 1) {
      for (let ty = y0; ty <= y1; ty += 1) {
        list.push({
          key: `${zoom}-${tx}-${ty}`,
          url: tileUrl(tx, ty, zoom),
          left: tx * TILE - centerWorld.x,
          top: ty * TILE - centerWorld.y,
        });
      }
    }
    return list;
  }, [centerWorld.x, centerWorld.y, zoom]);

  const targetWorld = lngLatToWorld(location.lat, location.lng, zoom);
  const meWorld = me ? lngLatToWorld(me.lat, me.lng, zoom) : null;

  const findMe = () => {
    if (!('geolocation' in navigator)) {
      setGeoError('This device cannot find your location.');
      return;
    }
    setLocating(true);
    setGeoError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMe(next);
      },
      () => {
        setLocating(false);
        setGeoError('Could not get your location. Check the location permission and try again.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60_000 },
    );
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const next: DragState = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, moved: false };
    dragRef.current = next;
    setDrag(next);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const cur = dragRef.current;
    if (!cur || cur.pointerId !== e.pointerId) return;
    const dx = e.clientX - cur.startX;
    const dy = e.clientY - cur.startY;
    const moved = cur.moved || Math.hypot(dx, dy) > 5;
    if (dx !== cur.dx || dy !== cur.dy || moved !== cur.moved) {
      const next = { ...cur, dx, dy, moved };
      dragRef.current = next;
      setDrag(next);
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const cur = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!cur || cur.pointerId !== e.pointerId) return;
    if (!cur.moved) return;
    setCenter(worldToLngLat(centerWorld.x - cur.dx, centerWorld.y - cur.dy, zoom));
  };

  const panByPixels = (dx: number, dy: number) => {
    setCenter(worldToLngLat(centerWorld.x + dx, centerWorld.y + dy, zoom));
  };

  const changeZoom = (delta: number) => {
    setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z + delta)));
  };

  const centerOnPlace = () => {
    setCenter({ lat: location.lat, lng: location.lng });
    setZoom(15);
  };

  const dragX = drag?.dx ?? 0;
  const dragY = drag?.dy ?? 0;

  return (
    <Modal
      title={location.label || 'Place'}
      subtitle="The place for this task, shown on the in-app map."
      onClose={onClose}
      size="lg"
    >
      <div className="map-picker">
        <div
          ref={mapRef}
          className={`map-picker-canvas ${drag?.moved ? 'is-dragging' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="application"
          aria-label={`Map showing ${location.label || 'the task place'}`}
        >
          <div className="map-picker-inner" style={{ transform: `translate(${dragX}px, ${dragY}px)` }}>
            {tiles.map((tile) => (
              <img
                key={tile.key}
                className="map-picker-tile"
                src={tile.url}
                alt=""
                draggable={false}
                style={{ left: tile.left, top: tile.top }}
              />
            ))}
            {meWorld && (
              <span
                className="map-picker-me"
                style={{ left: meWorld.x - centerWorld.x, top: meWorld.y - centerWorld.y }}
                title="Your location"
                aria-label="Your location"
              />
            )}
            <span
              className="map-picker-pin"
              style={{ left: targetWorld.x - centerWorld.x, top: targetWorld.y - centerWorld.y }}
              aria-hidden="true"
            >
              <span />
            </span>
          </div>
          <div className="map-picker-tools">
            <button type="button" className="map-picker-tool" onClick={() => changeZoom(1)} aria-label="Zoom in" title="Zoom in"><Plus size={16} /></button>
            <button type="button" className="map-picker-tool" onClick={() => changeZoom(-1)} aria-label="Zoom out" title="Zoom out"><Minus size={16} /></button>
            <button type="button" className="map-picker-tool" onClick={() => panByPixels(0, 180)} aria-label="Move map up" title="Move map up">↑</button>
            <button type="button" className="map-picker-tool" onClick={() => panByPixels(0, -180)} aria-label="Move map down" title="Move map down">↓</button>
            <button type="button" className="map-picker-tool" onClick={() => panByPixels(180, 0)} aria-label="Move map left" title="Move map left">←</button>
            <button type="button" className="map-picker-tool" onClick={() => panByPixels(-180, 0)} aria-label="Move map right" title="Move map right">→</button>
          </div>
          <span className="map-picker-attrib">© OpenStreetMap contributors</span>
        </div>

        <div className="map-picker-row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={findMe} disabled={locating}>
            <Crosshair size={14} /> {locating ? 'Finding…' : 'Show my location'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={centerOnPlace}>
            Center on place
          </button>
        </div>
        {geoError && <p className="map-picker-error">{geoError}</p>}
        <div className="map-picker-foot">
          <span className="map-picker-coords">
            <strong>{location.label}</strong> · {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
          </span>
          <div className="map-picker-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openRoute(location)}>
              <ExternalLink size={14} /> Open in Google Maps
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
