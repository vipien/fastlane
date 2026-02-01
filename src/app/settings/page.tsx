'use client';

import { useState, useEffect, Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { SourceList } from '@/components/settings/SourceList';
import { AddSourceDialog } from '@/components/settings/AddSourceDialog';
import { SourceConfig } from '@/types';
import { ArrowLeft, Plus, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

function SettingsContent() {
  const [sources, setSources] = useState<SourceConfig[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [oauthMessage, setOauthMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const searchParams = useSearchParams();
  const oauthStatus = searchParams.get('oauth');
  const oauthErrorMessage = searchParams.get('message');

  const fetchSources = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/sources');
      if (!response.ok) {
        throw new Error('Failed to fetch sources');
      }
      const data = await response.json();
      setSources(data.sources || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSources();
  }, []);

  useEffect(() => {
    if (!oauthStatus) return;

    if (oauthStatus === 'success') {
      setOauthMessage({
        type: 'success',
        text: 'Source connected successfully.',
      });
      fetchSources();
      return;
    }

    if (oauthStatus === 'error') {
      const message = oauthErrorMessage || 'OAuth connection failed.';
      setOauthMessage({ type: 'error', text: message });
    }
  }, [oauthErrorMessage, oauthStatus]);

  const handleSourceAdded = () => {
    fetchSources();
    setIsAddDialogOpen(false);
  };

  const handleSourceDeleted = (sourceId: string) => {
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
  };

  const handleSourceUpdated = (updatedSource: SourceConfig) => {
    setSources((prev) =>
      prev.map((s) => (s.id === updatedSource.id ? updatedSource : s))
    );
  };

  const handleSourcesReordered = async (orderedIds: string[]) => {
    // Optimistically update the UI
    const reorderedSources = orderedIds
      .map((id) => sources.find((s) => s.id === id))
      .filter((s): s is SourceConfig => s !== undefined);
    setSources(reorderedSources);

    // Persist to backend
    try {
      const response = await fetch('/api/sources/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds }),
      });

      if (!response.ok) {
        throw new Error('Failed to reorder sources');
      }
    } catch (err) {
      console.error('Error reordering sources:', err);
      // Revert on error by re-fetching
      fetchSources();
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="sm" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Back to Calendar
            </Button>
          </Link>
          <div className="flex-1">
            <h1 className="text-xl font-semibold">Settings</h1>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="container mx-auto px-4 py-8 max-w-3xl">
        <div className="space-y-6">
          {/* Sources Section */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold">Connected Sources</h2>
                <p className="text-sm text-muted-foreground">
                  Manage your calendar integrations and data sources
                </p>
              </div>
              <Button onClick={() => setIsAddDialogOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" />
                Add Source
              </Button>
            </div>

            {error && (
              <div className="p-4 bg-destructive/10 text-destructive rounded-lg mb-4">
                {error}
              </div>
            )}

            {oauthMessage && (
              <div
                className={`p-4 rounded-lg mb-4 ${
                  oauthMessage.type === 'success'
                    ? 'bg-green-500/10 text-green-700'
                    : 'bg-destructive/10 text-destructive'
                }`}
              >
                {oauthMessage.text}
              </div>
            )}

            <SourceList
              sources={sources}
              isLoading={isLoading}
              onSourceDeleted={handleSourceDeleted}
              onSourceUpdated={handleSourceUpdated}
              onSourcesReordered={handleSourcesReordered}
            />
          </section>
        </div>
      </main>

      <AddSourceDialog
        open={isAddDialogOpen}
        onOpenChange={setIsAddDialogOpen}
        onSourceAdded={handleSourceAdded}
      />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
