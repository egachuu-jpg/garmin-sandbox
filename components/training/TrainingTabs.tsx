'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Segmented } from '@/components/ui/controls';
import { ScheduledWorkouts } from '@/components/workouts/ScheduledWorkouts';

// Schedule is what people come for; the other two load when opened.
const PlanOverview = dynamic(() => import('./PlanOverview').then(m => m.PlanOverview));
const GearList = dynamic(() => import('@/components/workouts/GearList').then(m => m.GearList));

const TABS = [
  ['schedule', 'Schedule'],
  ['plan', 'Plan'],
  ['gear', 'Gear'],
] as const;

type TrainingTab = (typeof TABS)[number][0];

export function TrainingTabs({ initialTab, today }: { initialTab: TrainingTab; today: string }) {
  const [tab, setTab] = useState<TrainingTab>(initialTab);

  return (
    <>
      <div className="mb-5">
        <Segmented label="Training view" options={TABS} value={tab} onChange={setTab} />
      </div>
      {tab === 'schedule' ? <ScheduledWorkouts today={today} /> : tab === 'plan' ? <PlanOverview /> : <GearList />}
    </>
  );
}
