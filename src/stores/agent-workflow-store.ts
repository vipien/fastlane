import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AgentWorkflowState {
  darkMode: boolean;
  toggleDarkMode: () => void;
  selectedAgentId: string | null;
  setSelectedAgentId: (id: string | null) => void;
  backlogOpen: boolean;
  setBacklogOpen: (open: boolean) => void;
  filter: 'today' | 'week' | 'all';
  setFilter: (filter: 'today' | 'week' | 'all') => void;
}

export const useAgentWorkflowStore = create<AgentWorkflowState>()(
  persist(
    (set) => ({
      darkMode: true,
      toggleDarkMode: () => set((s) => ({ darkMode: !s.darkMode })),
      selectedAgentId: null,
      setSelectedAgentId: (id) => set({ selectedAgentId: id }),
      backlogOpen: false,
      setBacklogOpen: (open) => set({ backlogOpen: open }),
      filter: 'today',
      setFilter: (filter) => set({ filter }),
    }),
    { name: 'agent-workflow-store' }
  )
);
