'use client';

import { useEffect, useState, useCallback } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { format } from 'date-fns';

// Agent options
const AGENT_OPTIONS = [
  { id: 'all', label: 'All Agents' },
  { id: 'lara', label: 'Lara' },
  { id: 'neo', label: 'Neo' },
  { id: 'vera', label: 'Vera' },
  { id: 'max', label: 'Max' },
  { id: 'mia', label: 'Mia' },
  { id: 'atlas', label: 'Atlas' },
  { id: '__unassigned__', label: 'Unassigned' },
];

const COMPLETE_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'true', label: 'Completed' },
  { id: 'false', label: 'Pending' },
];

// Derived task state based on fields
type DerivedState = 'pending' | 'in_progress' | 'done' | 'failed';

interface Task {
  id: string;
  title: string;
  description?: string | null;
  isComplete: boolean;
  completedAt?: string | null;
  agentId?: string | null;
  startedAt?: string | null;
  failedAt?: string | null;
  lastError?: string | null;
  state?: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

function deriveState(task: Task): DerivedState {
  if (task.failedAt) return 'failed';
  if (task.isComplete) return 'done';
  if (task.agentId) return 'in_progress';
  return 'pending';
}

function StateBadge({ state }: { state: DerivedState }) {
  const config: Record<DerivedState, { variant: 'default' | 'secondary' | 'outline' | 'destructive'; label: string }> = {
    pending: { variant: 'outline', label: 'Pending' },
    in_progress: { variant: 'default', label: 'In Progress' },
    done: { variant: 'secondary', label: 'Done' },
    failed: { variant: 'destructive', label: 'Failed' },
  };
  const { variant, label } = config[state];
  return <Badge variant={variant}>{label}</Badge>;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return format(new Date(iso), 'MMM d, HH:mm');
  } catch {
    return '—';
  }
}

export function TasksTable() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [agentFilter, setAgentFilter] = useState('all');
  const [completeFilter, setCompleteFilter] = useState('all');

  const load = useCallback(async () => {
    try {
      setError(null);
      const params = new URLSearchParams();

      // Agent filter
      if (agentFilter === '__unassigned__') {
        // Special case: show tasks where agentId is null
        // The API doesn't support this directly, so we'll filter client-side
      } else if (agentFilter && agentFilter !== 'all') {
        params.set('agentId', agentFilter);
      }

      // Complete filter
      if (completeFilter && completeFilter !== 'all') {
        params.set('isComplete', completeFilter);
      }

      const url = `/api/tasks${params.toString() ? '?' + params.toString() : ''}`;
      const res = await fetch(url, { cache: 'no-store' });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      const data = (await res.json()) as { tasks: Task[] };
      let filteredTasks = data.tasks;

      // Client-side filter for unassigned
      if (agentFilter === '__unassigned__') {
        filteredTasks = filteredTasks.filter((t) => !t.agentId);
      }

      // Sort by updatedAt desc
      filteredTasks.sort((a, b) => {
        const aDate = a.updatedAt || a.createdAt || '';
        const bDate = b.updatedAt || b.createdAt || '';
        return bDate.localeCompare(aDate);
      });

      setTasks(filteredTasks);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [agentFilter, completeFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRefresh = () => {
    setLoading(true);
    load();
  };

  return (
    <div className="rounded-lg border bg-card">
      {/* Filters */}
      <div className="p-4 border-b flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Agent:</span>
          <Select value={agentFilter} onValueChange={setAgentFilter}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="All Agents" />
            </SelectTrigger>
            <SelectContent>
              {AGENT_OPTIONS.map((opt) => (
                <SelectItem key={opt.id} value={opt.id}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Status:</span>
          <Select value={completeFilter} onValueChange={setCompleteFilter}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              {COMPLETE_OPTIONS.map((opt) => (
                <SelectItem key={opt.id} value={opt.id}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {loading ? 'Loading…' : `${tasks.length} tasks`}
          </span>
          <Button size="sm" variant="outline" onClick={handleRefresh}>
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 border-b text-sm text-destructive">
          Error: {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-muted-foreground">
            <tr className="border-b">
              <th className="text-left font-medium p-3">Title</th>
              <th className="text-left font-medium p-3">Agent</th>
              <th className="text-left font-medium p-3">State</th>
              <th className="text-left font-medium p-3">Created</th>
              <th className="text-left font-medium p-3">Updated</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => {
              const state = deriveState(task);
              return (
                <tr key={task.id} className="border-b last:border-b-0 hover:bg-muted/50">
                  <td className="p-3">
                    <div className="font-medium truncate max-w-[300px]" title={task.title}>
                      {task.title}
                    </div>
                    {task.description && (
                      <div className="text-xs text-muted-foreground truncate max-w-[300px]">
                        {task.description}
                      </div>
                    )}
                  </td>
                  <td className="p-3">
                    {task.agentId ? (
                      <Badge variant="outline">{task.agentId}</Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <StateBadge state={state} />
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {formatDate(task.createdAt)}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {formatDate(task.updatedAt)}
                  </td>
                </tr>
              );
            })}
            {tasks.length === 0 && !loading && (
              <tr>
                <td className="p-6 text-center text-muted-foreground" colSpan={5}>
                  No tasks found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
