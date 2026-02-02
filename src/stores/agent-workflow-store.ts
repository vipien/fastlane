import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface WorkflowTask {
  id: string;
  title: string;
  description: string | null;
  state: string;
  taskType: 'task' | 'event';
  agentId: string | null;
  isComplete: boolean;
  orderIndex: number | null;
  scheduledDate: string | null;
  scheduledTime: string | null;
  source: string;
  startedAt: Date | null;
  failedAt: Date | null;
  lastError: string | null;
  inProgress: boolean;
  createdAt: Date | null;
}

export interface AgentInfo {
  id: string;
  name: string;
  status: 'idle' | 'busy' | 'offline';
  taskCount: number;
  model?: string;
  totalTokens?: number;
  lastSeen?: string;
}

export interface LogEntry {
  id: string;
  type: 'task' | 'session' | 'system';
  timestamp: string;
  message: string;
  taskId?: string;
  taskTitle?: string;
  agentId?: string;
}

export interface BacklogItem {
  id: string;
  title: string;
  source: 'trello' | 'slack' | 'gcal' | 'native';
  sourceId?: string;
  color?: string;
  url?: string;
}

interface AgentWorkflowState {
  // UI state
  darkMode: boolean;
  toggleDarkMode: () => void;
  selectedAgentId: string | null;
  setSelectedAgentId: (id: string | null) => void;
  backlogOpen: boolean;
  setBacklogOpen: (open: boolean) => void;
  filter: 'today' | 'week' | 'all';
  setFilter: (filter: 'today' | 'week' | 'all') => void;

  // Data
  agents: AgentInfo[];
  tasks: WorkflowTask[];
  tasksByAgent: Record<string, WorkflowTask[]>;
  logs: LogEntry[];
  backlogItems: BacklogItem[];
  isLoading: boolean;
  error: string | null;

  // Actions
  fetchAgents: () => Promise<void>;
  fetchTasks: () => Promise<void>;
  fetchLogs: (agentId?: string) => Promise<void>;
  fetchBacklog: () => Promise<void>;
  assignTask: (taskId: string, agentId: string | null) => Promise<void>;
  moveTaskToAgent: (taskId: string, fromAgentId: string | null, toAgentId: string | null) => void;
  reorderAgentTasks: (agentId: string, sourceIndex: number, destIndex: number) => Promise<void>;
}

export const useAgentWorkflowStore = create<AgentWorkflowState>()(
  persist(
    (set, get) => ({
      // UI state
      darkMode: true,
      toggleDarkMode: () => set((s) => ({ darkMode: !s.darkMode })),
      selectedAgentId: null,
      setSelectedAgentId: (id) => set({ selectedAgentId: id }),
      backlogOpen: false,
      setBacklogOpen: (open) => set({ backlogOpen: open }),
      filter: 'today',
      setFilter: (filter) => set({ filter }),

      // Data
      agents: [],
      tasks: [],
      tasksByAgent: {},
      logs: [],
      backlogItems: [],
      isLoading: false,
      error: null,

      // Actions
      fetchAgents: async () => {
        try {
          set({ isLoading: true, error: null });
          // Use /api/agents for full agent info (model, tokens, lastSeen)
          const res = await fetch('/api/agents', { cache: 'no-store' });
          if (!res.ok) throw new Error('Failed to fetch agents');
          const data = await res.json();
          // API returns array directly, not { agents: [] }
          const agents: AgentInfo[] = (Array.isArray(data) ? data : []).map((a: {
            id: string;
            name: string;
            status: 'idle' | 'busy' | 'offline';
            model?: string;
            totalTokens?: number;
            lastSeen?: string;
          }) => ({
            id: a.id,
            name: a.name,
            status: a.status,
            taskCount: 0, // Will be updated from tasks
            model: a.model,
            totalTokens: a.totalTokens,
            lastSeen: a.lastSeen,
          }));
          set({ agents, isLoading: false });
        } catch (err) {
          set({ error: (err as Error).message, isLoading: false });
        }
      },

      fetchTasks: async () => {
        try {
          set({ isLoading: true, error: null });
          const res = await fetch('/api/agent-workflow/tasks?includeUnassigned=true', { cache: 'no-store' });
          if (!res.ok) throw new Error('Failed to fetch tasks');
          const data = await res.json();
          const allTasks: WorkflowTask[] = data.tasks || [];
          const byAgent: Record<string, WorkflowTask[]> = data.byAgent || {};

          const sortedByAgent: Record<string, WorkflowTask[]> = {};
          for (const [key, list] of Object.entries(byAgent)) {
            sortedByAgent[key] = [...list].sort((a, b) => {
              const aOrder = a.orderIndex ?? 0;
              const bOrder = b.orderIndex ?? 0;
              if (aOrder !== bOrder) return aOrder - bOrder;
              const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
              const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
              return aTime - bTime;
            });
          }

          set({ 
            tasks: allTasks, 
            tasksByAgent: sortedByAgent,
            isLoading: false 
          });
        } catch (err) {
          set({ error: (err as Error).message, isLoading: false });
        }
      },

      fetchLogs: async (agentId?: string) => {
        if (!agentId) {
          set({ logs: [] });
          return;
        }
        try {
          // Use same endpoint as AgentLogs component (which works)
          const res = await fetch(`/api/agents/${agentId}/logs?limit=50`, { cache: 'no-store' });
          if (!res.ok) throw new Error('Failed to fetch logs');
          const data = await res.json();
          // API returns AgentLog[], convert to LogEntry[]
          const logs = (data || []).map((log: { at: string; role: string; message: string }, i: number) => ({
            id: `log-${i}`,
            type: 'session' as const,
            timestamp: log.at,
            message: log.message,
            agentId,
          }));
          set({ logs });
        } catch (err) {
          console.error('Error fetching logs:', err);
          set({ logs: [] });
        }
      },

      fetchBacklog: async () => {
        try {
          // Fetch unassigned tasks as backlog items
          const res = await fetch('/api/tasks?isComplete=false', { cache: 'no-store' });
          if (!res.ok) return;
          const data = await res.json();
          
          const items: BacklogItem[] = (data.tasks || [])
            .filter((t: WorkflowTask) => !t.agentId)
            .map((t: WorkflowTask) => ({
              id: t.id,
              title: t.title,
              source: (t.source as BacklogItem['source']) || 'native',
            }));
          
          set({ backlogItems: items });
        } catch (err) {
          console.error('Error fetching backlog:', err);
        }
      },

      assignTask: async (taskId: string, agentId: string | null) => {
        try {
          const res = await fetch('/api/agent-workflow/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ taskId, agentId }),
          });
          if (!res.ok) throw new Error('Failed to assign task');
          
          // Refresh data
          await Promise.all([get().fetchTasks(), get().fetchAgents()]);
        } catch (err) {
          set({ error: (err as Error).message });
        }
      },

      // Optimistic update for drag & drop
      moveTaskToAgent: (taskId: string, fromAgentId: string | null, toAgentId: string | null) => {
        set((state) => {
          const newTasksByAgent = { ...state.tasksByAgent };
          const fromKey = fromAgentId || '__unassigned__';
          const toKey = toAgentId || '__unassigned__';

          // Find and remove task from source
          const fromTasks = [...(newTasksByAgent[fromKey] || [])];
          const taskIndex = fromTasks.findIndex(t => t.id === taskId);
          if (taskIndex === -1) return state;

          const [task] = fromTasks.splice(taskIndex, 1);
          newTasksByAgent[fromKey] = fromTasks;

          // Add to target
          const toTasks = [...(newTasksByAgent[toKey] || [])];
          toTasks.push({ ...task, agentId: toAgentId });
          newTasksByAgent[toKey] = toTasks;

          // Update tasks array
          const newTasks = state.tasks.map(t => 
            t.id === taskId ? { ...t, agentId: toAgentId } : t
          );

          return { tasks: newTasks, tasksByAgent: newTasksByAgent };
        });

        // Persist to server
        get().assignTask(taskId, toAgentId);
      },

      reorderAgentTasks: async (agentId, sourceIndex, destIndex) => {
        const state = get();
        const current = [...(state.tasksByAgent[agentId] || [])];
        if (!current.length) return;

        const [moved] = current.splice(sourceIndex, 1);
        current.splice(destIndex, 0, moved);

        const reordered = current.map((t, idx) => ({ ...t, orderIndex: idx }));

        set((s) => {
          const newTasksByAgent = { ...s.tasksByAgent, [agentId]: reordered };
          const newTasks = s.tasks.map((t) => {
            if (t.agentId !== agentId) return t;
            const updated = reordered.find((r) => r.id === t.id);
            return updated || t;
          });
          return { tasksByAgent: newTasksByAgent, tasks: newTasks };
        });

        try {
          await fetch('/api/agent-workflow/tasks', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ agentId, orderedTaskIds: reordered.map((t) => t.id) }),
          });
        } catch (err) {
          console.error('Error reordering tasks:', err);
        }
      },
    }),
    { 
      name: 'agent-workflow-store',
      partialize: (state) => ({
        darkMode: state.darkMode,
        filter: state.filter,
      }),
    }
  )
);
