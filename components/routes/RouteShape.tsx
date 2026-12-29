import { cn } from '@/lib/utils';

const SIZE = 48;
const PAD = 5;

/** A route's outline as a thumbnail, north up. Accepts any density of points. */
export function RouteShape({ coordinates, className }: { coordinates: number[][]; className?: string }) {
  if (coordinates.length < 2) return null;
  const step = Math.max(1, Math.floor(coordinates.length / 60));
  const pts = coordinates.filter((_, i) => i % step === 0 || i === coordinates.length - 1);

  // Shrink longitude by cos(latitude) so shapes keep their real proportions.
  const squash = Math.cos((pts[0][1] * Math.PI) / 180);
  const xs = pts.map(p => p[0] * squash);
  const ys = pts.map(p => -p[1]);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - minX, Math.max(...ys) - minY];
  const scale = (SIZE - PAD * 2) / Math.max(w, h, 1e-9);
  const at = (i: number) => [
    ((xs[i] - minX) * scale + (SIZE - w * scale) / 2).toFixed(1),
    ((ys[i] - minY) * scale + (SIZE - h * scale) / 2).toFixed(1),
  ];

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={cn('h-12 w-12 flex-shrink-0', className)} aria-hidden>
      <polyline
        points={pts.map((_, i) => at(i).join(',')).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={at(0)[0]} cy={at(0)[1]} r={2.5} fill="currentColor" />
    </svg>
  );
}
