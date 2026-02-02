import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';
import { UnifiedCalendarItem, SourceConfig, SourceType, TrelloMetadata, JiraMetadata, AppMetadata } from '@/types';
import { startOfMonth, endOfMonth, addMonths, subMonths } from 'date-fns';
import { useMemo } from 'react';
import { toast } from 'sonner';

interface CalendarState {
  // Data
  items: UnifiedCalendarItem[];
  unscheduledItems: UnifiedCalendarItem[];
  nextItems: UnifiedCalendarItem[];
  sourceConfigs: SourceConfig[];
  isLoading: boolean;
  error: string | null;

  // Filters - Set of enabled source instance IDs
  enabledSourceIds: Set<string>;

  // View state
  currentView: 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay';
  currentDate: Date;

  // Actions
  fetchItems: () => Promise<void>;
  toggleSourceById: (sourceId: string) => void;
  enableAllSources: () => void;
  disableAllSources: () => void;
  setView: (view: 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay') => void;
  setCurrentDate: (date: Date) => void;
  goToToday: () => void;
  goToPrev: () => void;
  goToNext: () => void;
  scheduleItem: (itemId: string, date: string, time?: string, agentId?: string | null) => Promise<void>;
  unscheduleItem: (itemId: string, moveToNext?: boolean) => Promise<void>;
  moveToNext: (itemId: string) => Promise<void>;
  removeFromNext: (itemId: string) => Promise<void>;
  toggleItemComplete: (itemId: string, isComplete: boolean) => Promise<void>;
  completeSlackItem: (itemId: string) => Promise<void>;
  transitionJiraItem: (itemId: string, transitionId: string, transitionName: string, toStatus: string, toCategory: string) => Promise<void>;
  moveTrelloCard: (itemId: string, listId: string, listName: string) => Promise<void>;
  refreshSources: () => Promise<void>;
}

// Helper to serialize/deserialize Sets for persistence
const setToArray = (set: Set<string>): string[] => Array.from(set);
const arrayToSet = (arr: string[]): Set<string> => new Set(arr);

export const useCalendarStore = create<CalendarState>()(
  persist(
    (set, get) => ({
      items: [],
      unscheduledItems: [],
      nextItems: [],
      sourceConfigs: [],
      isLoading: false,
      error: null,
      enabledSourceIds: new Set<string>(),
      currentView: 'dayGridMonth',
      currentDate: new Date(),

      fetchItems: async () => {
        set({ isLoading: true, error: null });
        try {
          const { currentDate, enabledSourceIds } = get();
          const start = startOfMonth(subMonths(currentDate, 1));
          const end = endOfMonth(addMonths(currentDate, 1));

          const response = await fetch(
            `/api/calendar?start=${start.toISOString()}&end=${end.toISOString()}`,
            { cache: 'no-store' }
          );

          if (!response.ok) {
            throw new Error('Failed to fetch calendar data');
          }

          const data = await response.json();
          const sources: SourceConfig[] = data.sources || [];

          // If enabledSourceIds is empty (first load), enable all sources
          let newEnabledSourceIds = enabledSourceIds;
          let idsChanged = false;

          if (enabledSourceIds.size === 0 && sources.length > 0) {
            newEnabledSourceIds = new Set(sources.map((s: SourceConfig) => s.id));
            idsChanged = true;
          } else {
            // Add any new sources that aren't in the set yet
            const currentIds = new Set(enabledSourceIds);
            const validIds = new Set(sources.map((s: SourceConfig) => s.id));

            for (const source of sources) {
              if (!currentIds.has(source.id)) {
                currentIds.add(source.id);
                idsChanged = true;
              }
            }
            // Remove IDs that no longer exist
            for (const id of currentIds) {
              if (!validIds.has(id)) {
                currentIds.delete(id);
                idsChanged = true;
              }
            }
            if (idsChanged) {
              newEnabledSourceIds = currentIds;
            }
          }

          set({
            items: data.items,
            unscheduledItems: data.unscheduledItems || [],
            nextItems: data.nextItems || [],
            sourceConfigs: sources,
            isLoading: false,
            // Only update enabledSourceIds if it actually changed to prevent re-renders
            ...(idsChanged ? { enabledSourceIds: newEnabledSourceIds } : {}),
          });
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Unknown error',
            isLoading: false,
          });
        }
      },

      toggleSourceById: (sourceId) => {
        set((state) => {
          const newSet = new Set(state.enabledSourceIds);
          if (newSet.has(sourceId)) {
            newSet.delete(sourceId);
          } else {
            newSet.add(sourceId);
          }
          return { enabledSourceIds: newSet };
        });
      },

      enableAllSources: () => {
        set((state) => ({
          enabledSourceIds: new Set(state.sourceConfigs.map((s) => s.id)),
        }));
      },

      disableAllSources: () => {
        set({ enabledSourceIds: new Set() });
      },

      setView: (view) => set({ currentView: view }),

      setCurrentDate: (date) => {
        set({ currentDate: date });
        get().fetchItems();
      },

      goToToday: () => {
        set({ currentDate: new Date() });
        get().fetchItems();
      },

      goToPrev: () => {
        const { currentDate, currentView } = get();
        let newDate: Date;
        if (currentView === 'dayGridMonth') {
          newDate = subMonths(currentDate, 1);
        } else if (currentView === 'timeGridWeek') {
          newDate = new Date(currentDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        } else {
          newDate = new Date(currentDate.getTime() - 24 * 60 * 60 * 1000);
        }
        set({ currentDate: newDate });
        get().fetchItems();
      },

      goToNext: () => {
        const { currentDate, currentView } = get();
        let newDate: Date;
        if (currentView === 'dayGridMonth') {
          newDate = addMonths(currentDate, 1);
        } else if (currentView === 'timeGridWeek') {
          newDate = new Date(currentDate.getTime() + 7 * 24 * 60 * 60 * 1000);
        } else {
          newDate = new Date(currentDate.getTime() + 24 * 60 * 60 * 1000);
        }
        set({ currentDate: newDate });
        get().fetchItems();
      },

      scheduleItem: async (itemId, date, time, agentId) => {
        const state = get();
        // Find item in unscheduledItems or nextItems
        let item = state.unscheduledItems.find((i) => i.id === itemId);
        let fromNext = false;
        if (!item) {
          item = state.nextItems.find((i) => i.id === itemId);
          fromNext = true;
        }
        if (!item) return;

        // Combine date and time if time is provided
        const startDateTime = time ? `${date}T${time}` : date;
        const updatedItem = {
          ...item,
          start: startDateTime,
          isAllDay: !time,
        };

        // Update local state immediately for responsiveness
        set((s) => ({
          unscheduledItems: fromNext ? s.unscheduledItems : s.unscheduledItems.filter((i) => i.id !== itemId),
          nextItems: fromNext ? s.nextItems.filter((i) => i.id !== itemId) : s.nextItems,
          items: [...s.items, updatedItem].sort(
            (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
          ),
        }));

        // Persist to database with full item metadata
        try {
          // For native tasks, update the task state directly
          if (item.sourceType === 'app') {
            const response = await fetch(`/api/tasks/${itemId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                taskType: (item.metadata as AppMetadata).taskType || 'event',
                state: 'scheduled',
                scheduledDate: date,
                scheduledTime: time || null,
                agentId: agentId ?? (item.metadata as AppMetadata).agentId ?? null,
              }),
            });
            if (!response.ok) throw new Error('Failed to update native task');
          } else {
            const response = await fetch('/api/scheduled-items', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                itemId,
                scheduledDate: date,
                scheduledTime: time || null,
                // Include full item metadata for preservation
                sourceInstanceId: item.sourceInstanceId,
                sourceType: item.sourceType,
                title: item.title,
                description: item.description,
                color: item.color,
                sourceUrl: item.sourceUrl,
                metadata: item.metadata,
              }),
            });
            if (!response.ok) throw new Error('Failed to save');
          }
          toast.success('Tarea agendada');
        } catch (error) {
          console.error('Failed to persist schedule:', error);
          toast.error('Error al guardar', {
            description: 'La tarea se muestra en el calendario pero podría no persistir',
          });
        }
      },

      unscheduleItem: async (itemId, moveToNext = false) => {
        const state = get();
        const item = state.items.find((i) => i.id === itemId);
        if (!item) return;

        // Only allow unscheduling Trello and Slack items (not Google Calendar)
        if (item.sourceType === 'google_calendar') {
          return;
        }

        // Update local state immediately for responsiveness
        set((s) => ({
          items: s.items.filter((i) => i.id !== itemId),
          nextItems: moveToNext ? [...s.nextItems, item] : s.nextItems,
          unscheduledItems: moveToNext ? s.unscheduledItems : [...s.unscheduledItems, item],
        }));

        // Remove from database and optionally add to next
        try {
          // For native tasks, update the task state directly
          if (item.sourceType === 'app') {
            const newState = moveToNext ? 'backlog' : 'backlog';
            const appMeta = item.metadata as AppMetadata;
            const response = await fetch(`/api/tasks/${itemId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                state: newState,
                taskType: appMeta.taskType || 'event',
                agentId: appMeta.taskType === 'event' ? null : appMeta.agentId || null,
              }),
            });
            if (!response.ok) throw new Error('Failed to update native task');
            toast.success(moveToNext ? 'Movido a Next' : 'Tarea desagendada');
          } else {
            const response = await fetch(`/api/scheduled-items?itemId=${encodeURIComponent(itemId)}`, {
              method: 'DELETE',
            });
            if (!response.ok) throw new Error('Failed to delete');

            if (moveToNext) {
              const nextResponse = await fetch('/api/next-items', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  itemId,
                  // Include full item metadata for preservation
                  sourceInstanceId: item.sourceInstanceId,
                  sourceType: item.sourceType,
                  title: item.title,
                  description: item.description,
                  color: item.color,
                  sourceUrl: item.sourceUrl,
                  metadata: item.metadata,
                }),
              });
              if (!nextResponse.ok) throw new Error('Failed to add to Next');
              toast.success('Movido a Next');
            } else {
              toast.success('Tarea desagendada');
            }
          }
        } catch (error) {
          console.error('Failed to persist unschedule:', error);
          toast.error('Error al desagendar');
        }
      },

      moveToNext: async (itemId) => {
        const state = get();
        // Find item in unscheduledItems or items (calendar)
        let item = state.unscheduledItems.find((i) => i.id === itemId);
        let fromUnscheduled = true;
        if (!item) {
          item = state.items.find((i) => i.id === itemId);
          fromUnscheduled = false;
        }
        if (!item) return;

        // Only allow for Trello and Slack items
        if (item.sourceType === 'google_calendar') {
          return;
        }

        // Update local state immediately
        set((s) => ({
          unscheduledItems: fromUnscheduled ? s.unscheduledItems.filter((i) => i.id !== itemId) : s.unscheduledItems,
          items: fromUnscheduled ? s.items : s.items.filter((i) => i.id !== itemId),
          nextItems: [...s.nextItems, item],
        }));

        // Persist to database with full item metadata
        try {
          // For native tasks, update the task state directly
          if (item.sourceType === 'app') {
            const response = await fetch(`/api/tasks/${itemId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ state: 'backlog' }),
            });
            if (!response.ok) throw new Error('Failed to update native task');
          } else {
            const response = await fetch('/api/next-items', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                itemId,
                // Include full item metadata for preservation
                sourceInstanceId: item.sourceInstanceId,
                sourceType: item.sourceType,
                title: item.title,
                description: item.description,
                color: item.color,
                sourceUrl: item.sourceUrl,
                metadata: item.metadata,
              }),
            });
            if (!response.ok) throw new Error('Failed to save');
          }
          toast.success('Movido a Next');
        } catch (error) {
          console.error('Failed to move to Next:', error);
          toast.error('Error al mover a Next');
        }
      },

      removeFromNext: async (itemId) => {
        const state = get();
        const item = state.nextItems.find((i) => i.id === itemId);
        if (!item) return;

        // Update local state immediately
        set((s) => ({
          nextItems: s.nextItems.filter((i) => i.id !== itemId),
          unscheduledItems: [...s.unscheduledItems, item],
        }));

        // Remove from database
        try {
          // For native tasks, update the task state directly
          if (item.sourceType === 'app') {
            const response = await fetch(`/api/tasks/${itemId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ state: 'backlog' }),
            });
            if (!response.ok) throw new Error('Failed to update native task');
          } else {
            const response = await fetch(`/api/next-items?itemId=${encodeURIComponent(itemId)}`, {
              method: 'DELETE',
            });
            if (!response.ok) throw new Error('Failed to delete');
          }
          toast.success('Movido a Por agendar');
        } catch (error) {
          console.error('Failed to remove from Next:', error);
          toast.error('Error al mover');
        }
      },

      toggleItemComplete: async (itemId, isComplete) => {
        const state = get();

        // Find the item in items, unscheduledItems, or nextItems
        let item = state.items.find((i) => i.id === itemId);
        let location: 'scheduled' | 'backlog' | 'backlog' = 'scheduled';
        if (!item) {
          item = state.unscheduledItems.find((i) => i.id === itemId);
          location = 'backlog';
        }
        if (!item) {
          item = state.nextItems.find((i) => i.id === itemId);
          location = 'backlog';
        }

        // Only handle Trello, JIRA, and App items
        if (!item || (item.metadata.type !== 'trello' && item.metadata.type !== 'jira' && item.metadata.type !== 'app')) return;

        const sourceType = item.metadata.type;

        // Helper to update item's completion status
        const updateItemCompletion = (
          items: UnifiedCalendarItem[],
          complete: boolean
        ): UnifiedCalendarItem[] =>
          items.map((i) => {
            if (i.id !== itemId) return i;
            if (i.metadata.type === 'trello') {
              return {
                ...i,
                metadata: { ...i.metadata, isComplete: complete } as TrelloMetadata,
              };
            } else if (i.metadata.type === 'jira') {
              return {
                ...i,
                metadata: {
                  ...i.metadata,
                  isComplete: complete,
                  statusCategory: complete ? 'done' : 'todo',
                } as JiraMetadata,
              };
            } else if (i.metadata.type === 'app') {
              return {
                ...i,
                isComplete: complete,
                metadata: { ...i.metadata, isComplete: complete } as AppMetadata,
              };
            }
            return i;
          });

        // Optimistically update local state
        if (location === 'scheduled') {
          set((s) => ({ items: updateItemCompletion(s.items, isComplete) }));
        } else if (location === 'backlog') {
          set((s) => ({ unscheduledItems: updateItemCompletion(s.unscheduledItems, isComplete) }));
        } else {
          set((s) => ({ nextItems: updateItemCompletion(s.nextItems, isComplete) }));
        }

        // Call appropriate API based on source type
        try {
          let response: Response;

          if (sourceType === 'app') {
            // Native app tasks use the tasks API
            response = await fetch(`/api/tasks/${itemId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ isComplete }),
            });
          } else {
            const apiEndpoint = sourceType === 'jira' ? '/api/jira/transition' : '/api/trello/complete';
            response = await fetch(apiEndpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ itemId, isComplete }),
            });
          }

          if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || 'Failed to update');
          }

          toast.success(isComplete ? 'Tarea completada' : 'Tarea marcada como pendiente');
        } catch (error) {
          const sourceName = sourceType === 'jira' ? 'Jira' : sourceType === 'trello' ? 'Trello' : 'Mis Tareas';
          console.error('Failed to update completion status:', error);
          toast.error(`Error al actualizar en ${sourceName}`, {
            description: error instanceof Error ? error.message : 'Por favor intenta de nuevo',
          });
          // Revert on error
          if (location === 'scheduled') {
            set((s) => ({ items: updateItemCompletion(s.items, !isComplete) }));
          } else if (location === 'backlog') {
            set((s) => ({ unscheduledItems: updateItemCompletion(s.unscheduledItems, !isComplete) }));
          } else {
            set((s) => ({ nextItems: updateItemCompletion(s.nextItems, !isComplete) }));
          }
        }
      },

      completeSlackItem: async (itemId) => {
        const state = get();

        // Find the item in items, unscheduledItems, or nextItems
        let item = state.items.find((i) => i.id === itemId);
        let location: 'scheduled' | 'backlog' | 'backlog' = 'scheduled';
        if (!item) {
          item = state.unscheduledItems.find((i) => i.id === itemId);
          location = 'backlog';
        }
        if (!item) {
          item = state.nextItems.find((i) => i.id === itemId);
          location = 'backlog';
        }

        if (!item || item.metadata.type !== 'slack') return;

        // Optimistically remove the item (since completing removes the emoji)
        if (location === 'scheduled') {
          set((s) => ({ items: s.items.filter((i) => i.id !== itemId) }));
        } else if (location === 'backlog') {
          set((s) => ({ unscheduledItems: s.unscheduledItems.filter((i) => i.id !== itemId) }));
        } else {
          set((s) => ({ nextItems: s.nextItems.filter((i) => i.id !== itemId) }));
        }

        // Call API to remove emoji
        try {
          const response = await fetch('/api/slack/complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ itemId }),
          });

          if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || 'Failed to complete');
          }

          toast.success('Item de Slack completado');
        } catch (error) {
          console.error('Failed to complete Slack item:', error);
          toast.error('Error al completar en Slack', {
            description: error instanceof Error ? error.message : 'Por favor intenta de nuevo',
          });
          // Revert on error - add item back
          if (location === 'scheduled') {
            set((s) => ({ items: [...s.items, item] }));
          } else if (location === 'backlog') {
            set((s) => ({ unscheduledItems: [...s.unscheduledItems, item] }));
          } else {
            set((s) => ({ nextItems: [...s.nextItems, item] }));
          }
        }
      },

      transitionJiraItem: async (itemId, transitionId, transitionName, toStatus, toCategory) => {
        const state = get();

        // Find the item in items, unscheduledItems, or nextItems
        let item = state.items.find((i) => i.id === itemId);
        let location: 'scheduled' | 'backlog' | 'backlog' = 'scheduled';
        if (!item) {
          item = state.unscheduledItems.find((i) => i.id === itemId);
          location = 'backlog';
        }
        if (!item) {
          item = state.nextItems.find((i) => i.id === itemId);
          location = 'backlog';
        }

        if (!item || item.metadata.type !== 'jira') return;

        // Store original metadata for rollback
        const originalMetadata = { ...item.metadata } as JiraMetadata;

        // Map JIRA category to our statusCategory
        const mapCategory = (cat: string): 'todo' | 'in_progress' | 'done' => {
          switch (cat) {
            case 'done': return 'done';
            case 'indeterminate': return 'in_progress';
            default: return 'todo';
          }
        };

        // Helper to update item's status
        const updateItemStatus = (
          items: UnifiedCalendarItem[],
          newStatus: string,
          newCategory: 'todo' | 'in_progress' | 'done'
        ): UnifiedCalendarItem[] =>
          items.map((i) => {
            if (i.id !== itemId || i.metadata.type !== 'jira') return i;
            return {
              ...i,
              metadata: {
                ...i.metadata,
                status: newStatus,
                statusCategory: newCategory,
                isComplete: newCategory === 'done',
              } as JiraMetadata,
            };
          });

        const newStatusCategory = mapCategory(toCategory);

        // Optimistically update local state
        if (location === 'scheduled') {
          set((s) => ({ items: updateItemStatus(s.items, toStatus, newStatusCategory) }));
        } else if (location === 'backlog') {
          set((s) => ({ unscheduledItems: updateItemStatus(s.unscheduledItems, toStatus, newStatusCategory) }));
        } else {
          set((s) => ({ nextItems: updateItemStatus(s.nextItems, toStatus, newStatusCategory) }));
        }

        // Call API to execute transition
        try {
          const response = await fetch('/api/jira/transition', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              itemId,
              transitionId,
              transitionName,
            }),
          });

          if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || 'Failed to transition');
          }

          const data = await response.json();

          // Update with actual status from response (in case it differs)
          if (data.newStatus) {
            const actualCategory = mapCategory(data.newStatusCategory || toCategory);
            if (location === 'scheduled') {
              set((s) => ({ items: updateItemStatus(s.items, data.newStatus, actualCategory) }));
            } else if (location === 'backlog') {
              set((s) => ({ unscheduledItems: updateItemStatus(s.unscheduledItems, data.newStatus, actualCategory) }));
            } else {
              set((s) => ({ nextItems: updateItemStatus(s.nextItems, data.newStatus, actualCategory) }));
            }
          }

          toast.success(`Estado cambiado a "${toStatus}"`);
        } catch (error) {
          console.error('Failed to transition Jira item:', error);
          toast.error('Error al cambiar estado en Jira', {
            description: error instanceof Error ? error.message : 'Por favor intenta de nuevo',
          });

          // Revert on error
          const revertStatus = (items: UnifiedCalendarItem[]): UnifiedCalendarItem[] =>
            items.map((i) => {
              if (i.id !== itemId) return i;
              return { ...i, metadata: originalMetadata };
            });

          if (location === 'scheduled') {
            set((s) => ({ items: revertStatus(s.items) }));
          } else if (location === 'backlog') {
            set((s) => ({ unscheduledItems: revertStatus(s.unscheduledItems) }));
          } else {
            set((s) => ({ nextItems: revertStatus(s.nextItems) }));
          }
        }
      },

      moveTrelloCard: async (itemId, listId, listName) => {
        const state = get();

        // Find the item in items, unscheduledItems, or nextItems
        let item = state.items.find((i) => i.id === itemId);
        let location: 'scheduled' | 'backlog' | 'backlog' = 'scheduled';
        if (!item) {
          item = state.unscheduledItems.find((i) => i.id === itemId);
          location = 'backlog';
        }
        if (!item) {
          item = state.nextItems.find((i) => i.id === itemId);
          location = 'backlog';
        }

        if (!item || item.metadata.type !== 'trello') return;

        // Store original metadata for rollback
        const originalListName = item.metadata.listName;

        // Helper to update item's list
        const updateItemList = (
          items: UnifiedCalendarItem[],
          newListName: string
        ): UnifiedCalendarItem[] =>
          items.map((i) => {
            if (i.id !== itemId || i.metadata.type !== 'trello') return i;
            return {
              ...i,
              metadata: {
                ...i.metadata,
                listName: newListName,
              } as TrelloMetadata,
            };
          });

        // Optimistically update local state
        if (location === 'scheduled') {
          set((s) => ({ items: updateItemList(s.items, listName) }));
        } else if (location === 'backlog') {
          set((s) => ({ unscheduledItems: updateItemList(s.unscheduledItems, listName) }));
        } else {
          set((s) => ({ nextItems: updateItemList(s.nextItems, listName) }));
        }

        // Call API to move the card
        try {
          const response = await fetch('/api/trello/move', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              itemId,
              targetListId: listId,
              targetListName: listName,
            }),
          });

          if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || 'Failed to move card');
          }

          toast.success(`Movido a "${listName}"`);
        } catch (error) {
          console.error('Failed to move Trello card:', error);
          toast.error('Error al mover tarjeta en Trello', {
            description: error instanceof Error ? error.message : 'Por favor intenta de nuevo',
          });

          // Revert on error
          if (location === 'scheduled') {
            set((s) => ({ items: updateItemList(s.items, originalListName) }));
          } else if (location === 'backlog') {
            set((s) => ({ unscheduledItems: updateItemList(s.unscheduledItems, originalListName) }));
          } else {
            set((s) => ({ nextItems: updateItemList(s.nextItems, originalListName) }));
          }
        }
      },

      refreshSources: async () => {
        // Refetch to get updated sources
        await get().fetchItems();
      },
    }),
    {
      name: 'calendar-store',
      version: 2, // Bump version to clear old incompatible storage
      partialize: (state) => ({
        enabledSourceIds: setToArray(state.enabledSourceIds),
        currentView: state.currentView,
      }),
      merge: (persisted, current) => {
        const persistedState = persisted as { enabledSourceIds?: string[]; currentView?: string };

        // If enabledSourceIds looks like old format (source types), ignore it
        const oldSourceTypes = ['google_calendar', 'trello', 'slack'];
        const isOldFormat = persistedState?.enabledSourceIds?.some(
          (id) => oldSourceTypes.includes(id)
        );

        return {
          ...current,
          enabledSourceIds: (persistedState?.enabledSourceIds && !isOldFormat)
            ? arrayToSet(persistedState.enabledSourceIds)
            : current.enabledSourceIds,
          currentView: (persistedState?.currentView as CalendarState['currentView']) || current.currentView,
        };
      },
      migrate: (persistedState, version) => {
        // Clear old data from version 0/1
        if (version < 2) {
          return {
            enabledSourceIds: [],
            currentView: 'dayGridMonth',
          };
        }
        return persistedState;
      },
    }
  )
);

// Custom hooks for derived data with proper memoization
export function useFilteredItems(): UnifiedCalendarItem[] {
  const { items, enabledSourceIds } = useCalendarStore(
    useShallow((state) => ({
      items: state.items,
      enabledSourceIds: state.enabledSourceIds,
    }))
  );

  return useMemo(
    () => items.filter((item) => enabledSourceIds.has(item.sourceInstanceId)),
    [items, enabledSourceIds]
  );
}

export function useFilteredUnscheduledItems(): UnifiedCalendarItem[] {
  const { unscheduledItems, enabledSourceIds } = useCalendarStore(
    useShallow((state) => ({
      unscheduledItems: state.unscheduledItems,
      enabledSourceIds: state.enabledSourceIds,
    }))
  );

  return useMemo(
    () =>
      unscheduledItems.filter((item) => {
        // Filter by enabled sources
        if (!enabledSourceIds.has(item.sourceInstanceId)) return false;

        // Filter out completed Trello items from "Por agendar"
        if (item.metadata.type === 'trello' && item.metadata.isComplete) return false;

        return true;
      }),
    [unscheduledItems, enabledSourceIds]
  );
}

export function useFilteredNextItems(): UnifiedCalendarItem[] {
  const { nextItems, enabledSourceIds } = useCalendarStore(
    useShallow((state) => ({
      nextItems: state.nextItems,
      enabledSourceIds: state.enabledSourceIds,
    }))
  );

  return useMemo(
    () =>
      nextItems.filter((item) => {
        // Filter by enabled sources only
        if (!enabledSourceIds.has(item.sourceInstanceId)) return false;

        // DO NOT filter out completed items - they should show with strikethrough styling
        // This preserves items that were moved to Next but later marked as done externally
        return true;
      }),
    [nextItems, enabledSourceIds]
  );
}

export function useItemCountBySource(): Map<string, number> {
  const { items, unscheduledItems, nextItems } = useCalendarStore(
    useShallow((state) => ({
      items: state.items,
      unscheduledItems: state.unscheduledItems,
      nextItems: state.nextItems,
    }))
  );

  return useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of [...items, ...unscheduledItems, ...nextItems]) {
      const current = counts.get(item.sourceInstanceId) || 0;
      counts.set(item.sourceInstanceId, current + 1);
    }
    return counts;
  }, [items, unscheduledItems, nextItems]);
}

export function useSortedUnscheduledItems(): UnifiedCalendarItem[] {
  const { unscheduledItems, enabledSourceIds } = useCalendarStore(
    useShallow((state) => ({
      unscheduledItems: state.unscheduledItems,
      enabledSourceIds: state.enabledSourceIds,
    }))
  );

  return useMemo(() => {
    return unscheduledItems.filter((item) => {
      if (!enabledSourceIds.has(item.sourceInstanceId)) return false;
      if (item.metadata.type === 'trello' && item.metadata.isComplete) return false;
      return true;
    });
  }, [unscheduledItems, enabledSourceIds]);
}

export function useSortedNextItems(): UnifiedCalendarItem[] {
  const { nextItems, enabledSourceIds } = useCalendarStore(
    useShallow((state) => ({
      nextItems: state.nextItems,
      enabledSourceIds: state.enabledSourceIds,
    }))
  );

  return useMemo(() => {
    return nextItems.filter((item) => {
      if (!enabledSourceIds.has(item.sourceInstanceId)) return false;
      return true;
    });
  }, [nextItems, enabledSourceIds]);
}
