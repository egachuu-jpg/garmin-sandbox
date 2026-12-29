// Shared geo math for the route builder: distances, bearings, and wind-exposure
// scoring over a route geometry. Coordinates follow GeoJSON order: [lng, lat]
// (optionally with elevation as a third element).

const R_EARTH = 6_371_000; // meters
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => ((r * 180) / Math.PI + 360) % 360;

export type LngLat = [number, number, ...number[]];

function haversineMeters(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}

/** Initial bearing from a to b, degrees clockwise from north (0..360). */
function bearingDeg(a: LngLat, b: LngLat): number {
  const dLng = rad(b[0] - a[0]);
  const y = Math.sin(dLng) * Math.cos(rad(b[1]));
  const x =
    Math.cos(rad(a[1])) * Math.sin(rad(b[1])) -
    Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(dLng);
  return deg(Math.atan2(y, x));
}

/** Point reached by traveling `distMeters` from `start` on `bearing` degrees. */
export function destinationPoint(start: LngLat, bearing: number, distMeters: number): LngLat {
  const δ = distMeters / R_EARTH;
  const θ = rad(bearing);
  const φ1 = rad(start[1]);
  const λ1 = rad(start[0]);
  const φ2 = Math.asin(
    Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ)
  );
  const λ2 =
    λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return [deg(λ2) > 180 ? deg(λ2) - 360 : deg(λ2), (φ2 * 180) / Math.PI];
}

export function pathDistanceMeters(coords: LngLat[]): number {
  let d = 0;
  for (let i = 1; i < coords.length; i++) d += haversineMeters(coords[i - 1], coords[i]);
  return d;
}

/**
 * Fraction (0..1) of the route's second half spent in significant headwind —
 * a late headwind is the one that hurts. `windFromDeg` is the meteorological
 * direction the wind blows FROM; a segment whose travel bearing equals it is a
 * dead headwind (component +1), the reverse is a tailwind (−1).
 */
export function lateHeadwindFraction(coords: LngLat[], windFromDeg: number): number {
  const half = pathDistanceMeters(coords) / 2;
  let traveled = 0;
  let late = 0;
  let lateHeadwind = 0;
  for (let i = 1; i < coords.length; i++) {
    const len = haversineMeters(coords[i - 1], coords[i]);
    if (len === 0) continue;
    if (traveled + len / 2 > half) {
      late += len;
      if (Math.cos(rad(bearingDeg(coords[i - 1], coords[i]) - windFromDeg)) > 0.5) lateHeadwind += len;
    }
    traveled += len;
  }
  return late > 0 ? lateHeadwind / late : 0;
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function compassLabel(fromDeg: number): string {
  return COMPASS[Math.round((((fromDeg % 360) + 360) % 360) / 22.5) % 16];
}
