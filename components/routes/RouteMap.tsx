'use client';

import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MapPoint } from './types';

export type MapLine = { id: string; coordinates: number[][]; color: string; dim?: boolean };
export type MapTheme = 'dark' | 'light';

type Props = {
  lines: MapLine[];
  /** Editable control points, rendered as numbered draggable markers. */
  waypoints: MapPoint[];
  /** Start-place pin (not editable). */
  startPin: MapPoint | null;
  /** Pending pin while placing a new saved place / custom start. */
  pendingPin: MapPoint | null;
  center: MapPoint;
  theme: MapTheme;
  /** Change this value to fit the viewport to the current lines/waypoints. */
  fitKey: string;
  /** Height (px) of the area the bottom sheet covers. */
  bottomInset: number;
  onMapClick: (p: MapPoint) => void;
  onWaypointMove: (index: number, p: MapPoint) => void;
  onWaypointTap: (index: number) => void;
};

// The free OSM tiles are light only. Swapping the raster brightness bounds
// inverts them and the hue rotation brings greens and blues back to roughly
// where they were — so the base map goes dark without a second tile provider.
const TILE_PAINT: Record<MapTheme, maplibregl.RasterLayerSpecification['paint']> = {
  dark: {
    'raster-brightness-min': 0.92,
    'raster-brightness-max': 0.07,
    'raster-hue-rotate': 180,
    'raster-saturation': -0.35,
    'raster-contrast': 0,
  },
  light: {
    'raster-brightness-min': 0,
    'raster-brightness-max': 1,
    'raster-hue-rotate': 0,
    'raster-saturation': 0,
    'raster-contrast': 0,
  },
};

const LINE_LAYOUT = {
  'line-cap': 'round',
  'line-join': 'round',
  'line-sort-key': ['get', 'order'],
} satisfies maplibregl.LineLayerSpecification['layout'];

const mapStyle = (theme: MapTheme): maplibregl.StyleSpecification => ({
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© OpenStreetMap contributors',
    },
    routes: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
  },
  layers: [
    { id: 'osm', type: 'raster', source: 'osm', paint: TILE_PAINT[theme] },
    {
      id: 'routes-casing',
      type: 'line',
      source: 'routes',
      layout: LINE_LAYOUT,
      paint: {
        'line-color': '#04100c',
        'line-width': ['case', ['get', 'dim'], 5, 8],
        'line-opacity': ['case', ['get', 'dim'], 0.4, 0.75],
      },
    },
    {
      id: 'routes',
      type: 'line',
      source: 'routes',
      layout: LINE_LAYOUT,
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['case', ['get', 'dim'], 3, 5],
        'line-opacity': ['case', ['get', 'dim'], 0.6, 1],
      },
    },
  ],
});

function pinElement(bg: string, label = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = `width:26px;height:26px;border-radius:9999px;background:${bg};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font:600 12px sans-serif;color:#04100c;cursor:pointer;`;
  el.textContent = label;
  return el;
}

/** Keep one marker in step with an optional point. */
function useMarker(map: maplibregl.Map | null, point: MapPoint | null, color: string) {
  const lat = point?.lat;
  const lng = point?.lng;
  useEffect(() => {
    if (!map || lat === undefined || lng === undefined) return;
    const marker = new maplibregl.Marker({ element: pinElement(color) }).setLngLat([lng, lat]).addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, lat, lng, color]);
}

export default function RouteMap({
  lines,
  waypoints,
  startPin,
  pendingPin,
  center,
  theme,
  fitKey,
  bottomInset,
  onMapClick,
  onWaypointMove,
  onWaypointTap,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Set once the style has loaded; everything below waits for it.
  const [map, setMap] = useState<maplibregl.Map | null>(null);

  // Latest props for handlers and fits, without re-binding or re-fitting.
  const live = useRef({ onMapClick, onWaypointMove, onWaypointTap, bottomInset, theme, center });
  live.current = { onMapClick, onWaypointMove, onWaypointTap, bottomInset, theme, center };

  useEffect(() => {
    const instance = new maplibregl.Map({
      container: containerRef.current!,
      style: mapStyle(live.current.theme),
      center: live.current.center,
      zoom: 12,
      attributionControl: false,
      // North-up only: two-finger rotation is almost always accidental here.
      dragRotate: false,
      pitchWithRotate: false,
    });
    instance.touchZoomRotate.disableRotation();
    // Top left, because the sheet covers the bottom and the credit must show.
    instance.addControl(new maplibregl.AttributionControl({ compact: false }), 'top-left');
    instance.on('load', () => setMap(instance));
    instance.on('click', e => live.current.onMapClick({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    return () => {
      setMap(null);
      instance.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    for (const [prop, value] of Object.entries(TILE_PAINT[theme] ?? {})) {
      map.setPaintProperty('osm', prop, value);
    }
  }, [map, theme]);

  useEffect(() => {
    if (!map) return;
    map.getSource<maplibregl.GeoJSONSource>('routes')?.setData({
      type: 'FeatureCollection',
      features: lines.map(l => ({
        type: 'Feature',
        properties: { color: l.color, dim: !!l.dim, order: l.dim ? 0 : 1 },
        geometry: { type: 'LineString', coordinates: l.coordinates },
      })),
    });
  }, [map, lines]);

  // Waypoint markers (numbered, draggable, tap to remove)
  useEffect(() => {
    if (!map) return;
    const markers = waypoints.map((w, i) => {
      const el = pinElement('#e9b949', String(i + 1));
      el.addEventListener('click', e => {
        e.stopPropagation();
        live.current.onWaypointTap(i);
      });
      const marker = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(w).addTo(map);
      marker.on('dragend', () => {
        const p = marker.getLngLat();
        live.current.onWaypointMove(i, { lat: p.lat, lng: p.lng });
      });
      return marker;
    });
    return () => markers.forEach(m => m.remove());
  }, [map, waypoints]);

  useMarker(map, startPin, '#ffffff');
  useMarker(map, pendingPin, '#e9b949');

  // Fit the viewport when the caller signals a meaningful content change.
  useEffect(() => {
    if (!map) return;
    const points: [number, number][] = [
      ...lines.flatMap(l => l.coordinates.map((c): [number, number] => [c[0], c[1]])),
      ...waypoints.map((w): [number, number] => [w.lng, w.lat]),
    ];
    // Next frame: the sheet may be changing height in this same update, and its
    // new size has to be in before the padding is worked out.
    const frame = requestAnimationFrame(() => {
      // Leave at least a 120px band to draw in: MapLibre refuses a fit whose
      // padding is larger than the map.
      const height = map.getContainer().clientHeight;
      const top = Math.min(80, height * 0.15);
      const bottom = Math.max(0, Math.min(live.current.bottomInset + 32, height - top - 120));

      if (points.length === 0) {
        map.easeTo({ center: live.current.center, zoom: 12.5, offset: [0, (top - bottom) / 2] });
        return;
      }
      const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
      map.fitBounds(bounds, { padding: { top, left: 40, right: 40, bottom }, maxZoom: 15, duration: 500 });
    });
    return () => cancelAnimationFrame(frame);
    // Only refit when fitKey changes, not on every waypoint tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, map]);

  // Explicit h-full, not absolute inset-0: MapLibre forces position:relative on
  // its container, which would collapse an absolutely positioned div to 0px.
  return <div ref={containerRef} className="route-map h-full w-full" />;
}
