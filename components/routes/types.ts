import type { RoutePrefs, Sport } from '@/lib/ors';
import type { WindForecast } from '@/lib/wind';

export type { RoutePrefs, Sport };

export type MapPoint = { lat: number; lng: number };
type LineString = { type: 'LineString'; coordinates: number[][] };

export type Place = MapPoint & { id: string; name: string; is_default: boolean };

export type Candidate = {
  name: string;
  geojson: LineString;
  waypoints: MapPoint[];
  distanceMeters: number;
  ascentMeters: number;
  explanation: string;
};

export type SuggestResponse = { wind: WindForecast | null; windy: boolean; candidates: Candidate[] };

export type SavedRoute = {
  id: string;
  name: string;
  sport: Sport;
  workout_date: string | null;
  distance_meters: number;
  ascent_meters: number | null;
  source: 'suggested' | 'manual';
  /** Coarse outline; the full line comes from /api/routes/[id]. */
  preview: number[][];
};

export type RouteGeometry = { geojson: LineString; waypoints: MapPoint[] | null };

/** A routed line for the points being edited. */
export type Snapped = { geojson: LineString; distanceMeters: number; ascentMeters: number };

export type SportPrefs = { sport: Sport; prefs: RoutePrefs };
