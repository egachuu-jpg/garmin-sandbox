'use client';

import { LoadError } from '@/components/ui/controls';

// Keeps the nav on screen when a page fails to load (e.g. the database is
// restarting), with a way to try again.
export default function AppError() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 pb-[var(--nav-h)]">
      <LoadError message="This page didn’t load." onRetry={() => window.location.reload()} />
    </main>
  );
}
