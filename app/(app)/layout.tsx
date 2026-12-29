import { BottomNav } from '@/components/nav/BottomNav';
import { KeyboardInset } from '@/components/nav/KeyboardInset';

// Every signed-in screen shares the bottom nav via this layout, so the nav
// persists across navigation instead of re-mounting per page.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <BottomNav />
      <KeyboardInset />
    </>
  );
}
