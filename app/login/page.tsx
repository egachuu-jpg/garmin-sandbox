'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase }),
      });
      if (res.ok) {
        router.replace('/');
        router.refresh();
        return;
      }
      setError('That passphrase didn’t match.');
    } catch {
      setError('Couldn’t reach the server. Try again.');
    }
    setLoading(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 className="font-display text-[44px] leading-none">Garmin Coach</h1>
      <p className="mt-2 text-muted">Enter your passphrase to get to your training.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-3">
        <input
          type="password"
          placeholder="Passphrase"
          aria-label="Passphrase"
          value={passphrase}
          onChange={e => setPassphrase(e.target.value)}
          className="field py-3.5"
          autoFocus
          autoComplete="current-password"
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={loading || !passphrase} className="btn-primary min-h-[52px] w-full">
          {loading ? 'Signing in…' : 'Continue'}
        </button>
      </form>
    </main>
  );
}
