import { TrainingTabs } from '@/components/training/TrainingTabs';
import { chicagoToday } from '@/lib/training';

export const dynamic = 'force-dynamic';

// ?tab=plan|gear deep-links a segment (used by the /plan redirect).
export default async function TrainingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;

  return (
    <main className="page-top mx-auto min-h-dvh max-w-2xl px-4 pb-[calc(var(--nav-h)+1.5rem)]">
      <h1 className="font-display mb-3 text-[32px] leading-none">Training</h1>
      <TrainingTabs initialTab={tab === 'plan' || tab === 'gear' ? tab : 'schedule'} today={chicagoToday()} />
    </main>
  );
}
