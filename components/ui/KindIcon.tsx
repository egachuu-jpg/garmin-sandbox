import { Bike, Dumbbell, Flag, Footprints, Moon, Mountain, Zap, type LucideIcon } from 'lucide-react';
import type { WorkoutKind } from '@/lib/workouts';
import { cn } from '@/lib/utils';

const KINDS: Record<WorkoutKind, { icon: LucideIcon; label: string; text: string; bg: string }> = {
  easy: { icon: Footprints, label: 'Easy', text: 'text-kind-easy', bg: 'bg-kind-easy' },
  quality: { icon: Zap, label: 'Quality', text: 'text-kind-quality', bg: 'bg-kind-quality' },
  long: { icon: Mountain, label: 'Long run', text: 'text-kind-long', bg: 'bg-kind-long' },
  ride: { icon: Bike, label: 'Ride', text: 'text-kind-ride', bg: 'bg-kind-ride' },
  strength: { icon: Dumbbell, label: 'Strength', text: 'text-body', bg: 'bg-muted' },
  rest: { icon: Moon, label: 'Rest', text: 'text-faint', bg: 'bg-faint' },
  race: { icon: Flag, label: 'Race', text: 'text-primary', bg: 'bg-primary' },
};

export const kindMeta = (kind: WorkoutKind) => KINDS[kind];

export function KindIcon({ kind, size = 18, className }: { kind: WorkoutKind; size?: number; className?: string }) {
  const { icon: Icon, label, text } = KINDS[kind];
  return <Icon size={size} aria-label={label} className={cn('flex-shrink-0', text, className)} />;
}
