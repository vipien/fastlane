'use client';

import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { User, Bot, Clock } from 'lucide-react';

type EventType = 'created' | 'assigned' | 'unassigned' | 'completed' | 'failed' | 'comment';

interface TaskLog {
  id: string;
  taskId: string;
  type: EventType;
  agent: { id: string; name: string } | null;
  at: string;
  message: string | null;
  payload: unknown;
}

const EVENT_COLORS: Record<EventType, { bg: string; text: string }> = {
  created: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400' },
  assigned: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-400' },
  unassigned: { bg: 'bg-gray-100 dark:bg-gray-800', text: 'text-gray-600 dark:text-gray-400' },
  completed: { bg: 'bg-emerald-100 dark:bg-emerald-900/30', text: 'text-emerald-700 dark:text-emerald-400' },
  failed: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-700 dark:text-red-400' },
  comment: { bg: 'bg-purple-100 dark:bg-purple-900/30', text: 'text-purple-700 dark:text-purple-400' },
};

const EVENT_LABELS: Record<EventType, string> = {
  created: 'Creado',
  assigned: 'Asignado',
  unassigned: 'Desasignado',
  completed: 'Completado',
  failed: 'Falló',
  comment: 'Comentario',
};

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 60) return 'ahora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin}m`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `hace ${diffHrs}h`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `hace ${diffDays}d`;

  return date.toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

function AgentAvatar({ agent }: { agent: TaskLog['agent'] }) {
  if (!agent) {
    return (
      <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center shrink-0">
        <Bot className="h-4 w-4 text-muted-foreground" />
      </div>
    );
  }

  // Use first letter of agent name as avatar
  const initial = agent.name.charAt(0).toUpperCase();

  return (
    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
      <span className="text-sm font-medium text-primary">{initial}</span>
    </div>
  );
}

function EventBadge({ type }: { type: EventType }) {
  const colors = EVENT_COLORS[type] || EVENT_COLORS.comment;
  const label = EVENT_LABELS[type] || type;

  return (
    <Badge
      variant="secondary"
      className={`${colors.bg} ${colors.text} border-0 text-xs`}
    >
      {label}
    </Badge>
  );
}

interface TaskTimelineProps {
  taskId: string;
}

export function TaskTimeline({ taskId }: TaskTimelineProps) {
  const [logs, setLogs] = useState<TaskLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchLogs() {
      try {
        setError(null);
        const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/logs`);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        const data = await res.json();
        setLogs(data.logs || []);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    }

    fetchLogs();
  }, [taskId]);

  if (loading) {
    return (
      <div className="py-4 text-center text-sm text-muted-foreground">
        Cargando historial...
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-4 text-center text-sm text-destructive">
        Error: {error}
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        No hay historial aún
      </div>
    );
  }

  return (
    <ScrollArea className="max-h-[300px] pr-4">
      <div className="space-y-4">
        {logs.map((log, idx) => (
          <div key={log.id || idx} className="flex gap-3">
            {/* Timeline connector */}
            <div className="flex flex-col items-center">
              <AgentAvatar agent={log.agent} />
              {idx < logs.length - 1 && (
                <div className="w-px flex-1 bg-border mt-2" />
              )}
            </div>

            {/* Content */}
            <div className="flex-1 pb-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-sm">
                  {log.agent?.name || 'Sistema'}
                </span>
                <EventBadge type={log.type} />
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatRelativeTime(log.at)}
                </span>
              </div>

              {log.message && (
                <p className="text-sm text-muted-foreground mt-1">
                  {log.message}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}
