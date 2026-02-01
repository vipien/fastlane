'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Pause, Play, Trash2 } from 'lucide-react';

interface AgentLog {
  at: string;
  role: 'user' | 'assistant';
  message: string;
  level: 'info' | 'debug' | 'error';
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function AgentLogs({
  agentId,
  pollMs = 3000,
}: {
  agentId: string;
  pollMs?: number;
}) {
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (paused) return;
    try {
      setError(null);
      const res = await fetch(`/api/agents/${agentId}/logs?limit=200`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as AgentLog[];
      // API returns newest first; reverse for display (oldest at top)
      setLogs([...data].reverse());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [agentId, paused]);

  useEffect(() => {
    load();
    const t = setInterval(load, pollMs);
    return () => clearInterval(t);
  }, [load, pollMs]);

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  // Detect manual scroll to disable auto-scroll
  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
    setAutoScroll(atBottom);
  }, []);

  const handleClear = () => setLogs([]);
  const togglePause = () => setPaused((p) => !p);

  return (
    <div className="rounded-lg border bg-card flex flex-col h-[calc(100vh-200px)]">
      <div className="p-3 border-b flex items-center justify-between shrink-0">
        <div className="text-sm font-medium">Logs</div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {loading ? 'Loading…' : `${logs.length} entries`}
          </span>
          <Button
            size="sm"
            variant={paused ? 'default' : 'outline'}
            onClick={togglePause}
          >
            {paused ? (
              <>
                <Play className="h-3 w-3 mr-1" /> Resume
              </>
            ) : (
              <>
                <Pause className="h-3 w-3 mr-1" /> Pause
              </>
            )}
          </Button>
          <Button size="sm" variant="ghost" onClick={handleClear}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 border-b text-sm text-destructive shrink-0">
          Error: {error}
        </div>
      )}

      <ScrollArea className="flex-1">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="p-3 space-y-2 font-mono text-xs"
        >
          {logs.map((log, i) => (
            <div
              key={`${log.at}-${i}`}
              className="flex gap-2 items-start py-1 border-b border-border/50 last:border-b-0"
            >
              <span className="text-muted-foreground shrink-0 w-20">
                {formatTime(log.at)}
              </span>
              <Badge
                variant={log.role === 'assistant' ? 'default' : 'secondary'}
                className="shrink-0 text-[10px] px-1.5"
              >
                {log.role === 'assistant' ? 'AI' : 'USR'}
              </Badge>
              <span
                className={`whitespace-pre-wrap break-words ${
                  log.level === 'error' ? 'text-destructive' : ''
                }`}
              >
                {log.message}
              </span>
            </div>
          ))}

          {logs.length === 0 && !loading && (
            <div className="text-center text-muted-foreground py-8">
              No logs available.
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {!autoScroll && (
        <div className="p-2 border-t text-center shrink-0">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setAutoScroll(true);
              bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            ↓ Scroll to bottom
          </Button>
        </div>
      )}
    </div>
  );
}
