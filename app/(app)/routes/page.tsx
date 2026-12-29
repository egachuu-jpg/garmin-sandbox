import { preconnect } from 'react-dom';
import { RouteBuilder } from '@/components/routes/RouteBuilder';
import { chicagoToday } from '@/lib/training';

export const dynamic = 'force-dynamic';

// ?date=YYYY-MM-DD preselects that day's workout (linked from Training).
export default async function RoutesPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams;
  const today = chicagoToday();
  preconnect('https://tile.openstreetmap.org');

  return (
    <main className="h-[var(--app-h)] pb-[var(--nav-h)]">
      <h1 className="sr-only">Routes</h1>
      <RouteBuilder today={today} workoutDate={date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today ? date : null} />
    </main>
  );
}
