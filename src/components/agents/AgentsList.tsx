'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type AgentStatus = 'offline' | 'idle' | 'busy';

interface Agent {
  id: string;
  name: string;
  sessionKey: string;
  status: AgentStatus;
  lastSeen: string;
  model?: string;
  totalTokens?: number;
}

function formatRelative(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t) || t === 0) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 48) return `${diffH}h ago`;
  const diffD = Math.floor(diffH / 24);
  return `${diffD}d ago`;
}

function StatusBadge({ status }: { status: AgentStatus }) {
  const variant =
    status === 'busy' ? 'default' : status === 'idle' ? 'secondary' : 'outline';
  const label = status === 'busy' ? 'Busy' : status === 'idle' ? 'Idle' : 'Offline';
  return <Badge variant={variant}>{label}</Badge>;
}

export function AgentsList({ pollMs = 5000 }: { pollMs?: number }) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      setError(null);
      const res = await fetch('/api/agents', { cache: 'no-store' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as Agent[];
      setAgents(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, pollMs);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pollMs]);

  const rows = useMemo(() => agents, [agents]);

  return (
    <div className="rounded-lg border bg-card">
      <div className="p-4 border-b flex items-center justify-between">
        <div className="text-sm font-medium">Agents</div>
        <div className="text-xs text-muted-foreground">
          {loading ? 'Loading…' : `Updated ${new Date().toLocaleTimeString()}`}
        </div>
      </div>

      {error && (
        <div className="p-4 border-b text-sm text-destructive">
          Error: {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-muted-foreground">
            <tr className="border-b">
              <th className="text-left font-medium p-3">Name</th>
              <th className="text-left font-medium p-3">Status</th>
              <th className="text-left font-medium p-3">Last seen</th>
              <th className="text-left font-medium p-3">Model</th>
              <th className="text-right font-medium p-3">Tokens</th>
              <th className="text-right font-medium p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="border-b last:border-b-0">
                <td className="p-3 font-medium">{a.name}</td>
                <td className="p-3">
                  <StatusBadge status={a.status} />
                </td>
                <td className="p-3">{formatRelative(a.lastSeen)}</td>
                <td className="p-3 font-mono text-xs">{a.model || '—'}</td>
                <td className="p-3 text-right tabular-nums">
                  {typeof a.totalTokens === 'number' ? a.totalTokens.toLocaleString() : '—'}
                </td>
                <td className="p-3 text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/agents/${a.id}`}>View logs</Link>
                  </Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && !loading && (
              <tr>
                <td className="p-6 text-center text-muted-foreground" colSpan={6}>
                  No agents found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
