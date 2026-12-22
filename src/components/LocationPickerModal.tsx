import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, Crosshair, Minus, Plus } from 'lucide-react';
import type { TaskLocation } from '../types';
import { lngLatToWorld, tileUrl, worldToLngLat, type MapPoint } from '../lib/maps';
import { Modal } from './Modal';

const TILE = 256;
const MIN_ZOOM = 2;
const MAX_ZOOM = 19;

interface LocationPickerModalProps {
  initial?: TaskLocation | null;
  label?: string;
  onPick: (location: TaskLocation) => void;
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
 * A small map picker that needs no API key. You pan the map, zoom, and click a
 * point to pin the task there. Tiles come from OpenStreetMap.
 */
export function LocationPickerModal({ initial, label = '', onPick, onClose }: LocationPickerModalProps) {
  const [center, setCenter] = useState<MapPoint>(initial ? { lat: initial.lat, lng: initial.lng } : { lat: 20, lng: 0 });
  const [zoom, setZoom] = useState(initial ? 15 : 2);
  const [picked, setPicked] = useState<MapPoint | null>(initial ? { lat: initial.lat, lng: initial.lng } : null);
  const [name, setName] = useState(initial?.label ?? label);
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

  const pinWorld = picked ? lngLatToWorld(picked.lat, picked.lng, zoom) : null;

  const useEffectGeo = () => {
    if (!('geolocation' in navigator)) {
      setGeoError('Your browser cannot find your location.');
      return;
    }
    setLocating(true);
    setGeoError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const next = { lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)) };
        setCenter(next);
        setZoom(15);
        setPicked(next);
        setName((cur) => cur.trim() || 'My location');
      },
      () => {
        setLocating(false);
        setGeoError('Could not get your location. Check the permission and try again.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30_000 },
    );
  };

  useEffect(() => {
    if (initial) return;
    // Center the map on the user when no location is set yet.
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setZoom(14);
      },
      () => {},
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 120_000 },
    );
  }, [initial]);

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
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (cur.moved) {
      // Pan the map.
      setCenter(worldToLngLat(centerWorld.x - cur.dx, centerWorld.y - cur.dy, zoom));
      return;
    }
    // A tap or click drops the pin at that point.
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const world = {
      x: centerWorld.x + (e.clientX - cx),
      y: centerWorld.y + (e.clientY - cy),
    };
    const point = worldToLngLat(world.x, world.y, zoom);
    setPicked({ lat: Number(point.lat.toFixed(5)), lng: Number(point.lng.toFixed(5)) });
    setName((current) => current.trim() || 'Pinned place');
  };

  const panByPixels = (dx: number, dy: number) => {
    setCenter(worldToLngLat(centerWorld.x + dx, centerWorld.y + dy, zoom));
  };

  const changeZoom = (delta: number) => {
    setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z + delta)));
  };

  const confirm = () => {
    if (!picked) return;
    onPick({
      label: name.trim() || 'Pinned place',
      lat: Number(picked.lat.toFixed(5)),
      lng: Number(picked.lng.toFixed(5)),
    });
  };

  const dragX = drag?.dx ?? 0;
  const dragY = drag?.dy ?? 0;

  return (
    <Modal
      title="Pick on map"
      subtitle="Pan the map, then click the place. Tempo saves it as a location reminder for this task. It works while Tempo is open."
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
          aria-label="Map. Click to set the task location."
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
            <span className="map-picker-cross" aria-hidden="true" />
            {pinWorld && (
              <span
                className="map-picker-pin"
                style={{ left: pinWorld.x - centerWorld.x, top: pinWorld.y - centerWorld.y }}
                aria-hidden="true"
              >
                <span />
              </span>
            )}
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
          <label className="map-picker-label">
            <span>Place name</span>
            <input
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Friday Market"
              aria-label="Place name"
              maxLength={80}
            />
          </label>
          <button type="button" className="btn btn-ghost btn-sm" onClick={useEffectGeo} disabled={locating}>
            <Crosshair size={14} /> {locating ? 'Finding…' : 'My location'}
          </button>
        </div>
        {geoError && <p className="map-picker-error">{geoError}</p>}
        <div className="map-picker-foot">
          <span className="map-picker-coords">
            {picked ? `${picked.lat.toFixed(4)}, ${picked.lng.toFixed(4)}` : 'Click a point on the map to drop a pin.'}
          </span>
          <div className="map-picker-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={confirm} disabled={!picked}>
              <Check size={14} /> Use this place
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
