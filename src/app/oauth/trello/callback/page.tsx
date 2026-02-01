'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';

function TrelloOAuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const stateParam = searchParams.get('state');
  const tokenParam = searchParams.get('token');

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = hashParams.get('token') || tokenParam;
    const state = stateParam;

    if (!token || !state) {
      setError('Missing Trello token or state.');
      return;
    }

    const complete = async () => {
      try {
        const response = await fetch('/api/oauth/trello/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, state }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Failed to complete Trello OAuth.');
        }

        const returnTo = data.returnTo || '/settings';
        const redirectUrl = new URL(returnTo, window.location.origin);
        redirectUrl.searchParams.set('oauth', 'success');
        redirectUrl.searchParams.set('provider', 'trello');
        router.replace(redirectUrl.toString());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to complete Trello OAuth.');
      }
    };

    complete();
  }, [router, stateParam, tokenParam]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-4 text-center">
          <h1 className="text-lg font-semibold">Trello connection failed</h1>
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button onClick={() => router.replace('/settings')}>Back to Settings</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-md text-center space-y-3">
        <h1 className="text-lg font-semibold">Connecting Trello…</h1>
        <p className="text-sm text-muted-foreground">
          Finishing OAuth authorization. You'll be redirected back to Settings.
        </p>
      </div>
    </div>
  );
}

export default function TrelloOAuthCallback() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
          <div className="max-w-md text-center space-y-3">
            <h1 className="text-lg font-semibold">Loading…</h1>
          </div>
        </div>
      }
    >
      <TrelloOAuthCallbackContent />
    </Suspense>
  );
}
