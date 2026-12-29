'use client';

import { useEffect } from 'react';

// iOS lays the keyboard over the page without shrinking it, which hides the
// chat composer. While a keyboard is up, publish the height that's really
// visible as --app-h and hide the bottom nav (see globals.css).
export function KeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;

    const sync = () => {
      const field = document.activeElement?.matches('input, textarea, select');
      // Scale check: pinch-zoom also shrinks the visual viewport.
      const open = !!field && Math.abs(vv.scale - 1) < 0.01 && window.innerHeight - vv.height > 120;
      if (open) {
        root.dataset.keyboard = '';
        root.style.setProperty('--app-h', `${vv.height}px`);
        window.scrollTo(0, 0); // undo Safari's scroll-into-view of the field
      } else if ('keyboard' in root.dataset) {
        delete root.dataset.keyboard;
        root.style.removeProperty('--app-h');
      }
    };

    vv.addEventListener('resize', sync);
    return () => vv.removeEventListener('resize', sync);
  }, []);

  return null;
}
