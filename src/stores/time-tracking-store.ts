import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { UnifiedCalendarItem } from '@/types';

export interface ActiveTask {
  id: string; // Session ID from database
  itemId: string;
  title: string;
  color: string;
  startedAt: number; // timestamp in milliseconds
  isPaused: boolean;
  totalPausedSeconds: number;
}

interface TimeTrackingState {
  activeTasks: ActiveTask[];
  isLoading: boolean;

  // Pomodoro config (persisted)
  pomodoroEnabled: boolean;
  workDurationMinutes: number;
  breakDurationMinutes: number;

  // Pomodoro state (persisted)
  pomodoroRunning: boolean;
  pomodoroStartedAt: number | null;
  isOnBreak: boolean;
  breakStartedAt: number | null;

  // Actions
  fetchActiveTasks: () => Promise<void>;
  startTracking: (item: UnifiedCalendarItem, startPaused?: boolean) => Promise<void>;
  stopTracking: (sessionId: string) => Promise<void>;
  pauseTracking: (sessionId: string) => Promise<void>;
  resumeTracking: (sessionId: string) => Promise<void>;
  pauseAllTasks: () => Promise<void>;
  resumeAllTasks: () => Promise<void>;
  isTracking: (itemId: string) => boolean;
  getActiveSession: (itemId: string) => ActiveTask | undefined;

  // Pomodoro actions
  setPomodoroConfig: (workMinutes: number, breakMinutes: number) => void;
  togglePomodoro: (enabled: boolean) => void;
  startPomodoro: () => void;
  stopPomodoro: () => void;
  confirmBreak: () => Promise<void>;
  confirmWork: () => Promise<void>;
}

export const useTimeTrackingStore = create<TimeTrackingState>()(
  persist(
    (set, get) => ({
      activeTasks: [],
      isLoading: false,

      // Pomodoro config defaults
      pomodoroEnabled: true,
      workDurationMinutes: 25,
      breakDurationMinutes: 5,

      // Pomodoro state
      pomodoroRunning: false,
      pomodoroStartedAt: null,
      isOnBreak: false,
      breakStartedAt: null,

      fetchActiveTasks: async () => {
        set({ isLoading: true });
        try {
          const response = await fetch('/api/time-tracking');
          if (!response.ok) {
            throw new Error('Failed to fetch active tasks');
          }
          const data = await response.json();
          const activeTasks: ActiveTask[] = data.sessions.map(
            (session: {
              id: string;
              itemId: string;
              title: string;
              color: string;
              startedAt: string;
              isPaused: boolean;
              totalPausedSeconds: number;
            }) => ({
              id: session.id,
              itemId: session.itemId,
              title: session.title,
              color: session.color,
              startedAt: new Date(session.startedAt).getTime(),
              isPaused: session.isPaused || false,
              totalPausedSeconds: session.totalPausedSeconds || 0,
            })
          );
          set({ activeTasks, isLoading: false });
        } catch (error) {
          console.error('Error fetching active tasks:', error);
          set({ isLoading: false });
        }
      },

      startTracking: async (item: UnifiedCalendarItem, startPaused = false) => {
        try {
          const response = await fetch('/api/time-tracking', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              itemId: item.id,
              title: item.title,
              color: item.color,
              startPaused,
            }),
          });

          if (!response.ok) {
            throw new Error('Failed to start tracking');
          }

          const data = await response.json();
          const newTask: ActiveTask = {
            id: data.session.id,
            itemId: data.session.itemId,
            title: data.session.title,
            color: data.session.color,
            startedAt: new Date(data.session.startedAt).getTime(),
            isPaused: data.session.isPaused || false,
            totalPausedSeconds: data.session.totalPausedSeconds || 0,
          };

          set((state) => ({
            activeTasks: [...state.activeTasks, newTask],
          }));
        } catch (error) {
          console.error('Error starting tracking:', error);
        }
      },

      stopTracking: async (sessionId: string) => {
        try {
          const response = await fetch('/api/time-tracking', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, action: 'stop' }),
          });

          if (!response.ok) {
            throw new Error('Failed to stop tracking');
          }

          set((state) => ({
            activeTasks: state.activeTasks.filter((task) => task.id !== sessionId),
          }));
        } catch (error) {
          console.error('Error stopping tracking:', error);
        }
      },

      pauseTracking: async (sessionId: string) => {
        try {
          const response = await fetch('/api/time-tracking', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, action: 'pause' }),
          });

          if (!response.ok) {
            throw new Error('Failed to pause tracking');
          }

          const data = await response.json();

          set((state) => ({
            activeTasks: state.activeTasks.map((task) =>
              task.id === sessionId
                ? {
                    ...task,
                    isPaused: true,
                    totalPausedSeconds: data.session.totalPausedSeconds || task.totalPausedSeconds,
                  }
                : task
            ),
          }));
        } catch (error) {
          console.error('Error pausing tracking:', error);
        }
      },

      resumeTracking: async (sessionId: string) => {
        try {
          const response = await fetch('/api/time-tracking', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, action: 'resume' }),
          });

          if (!response.ok) {
            throw new Error('Failed to resume tracking');
          }

          const data = await response.json();

          set((state) => ({
            activeTasks: state.activeTasks.map((task) =>
              task.id === sessionId
                ? {
                    ...task,
                    isPaused: false,
                    totalPausedSeconds: data.session.totalPausedSeconds || task.totalPausedSeconds,
                  }
                : task
            ),
          }));
        } catch (error) {
          console.error('Error resuming tracking:', error);
        }
      },

      pauseAllTasks: async () => {
        const { activeTasks, pauseTracking } = get();
        const runningTasks = activeTasks.filter((task) => !task.isPaused);

        await Promise.all(runningTasks.map((task) => pauseTracking(task.id)));
      },

      resumeAllTasks: async () => {
        const { activeTasks, resumeTracking } = get();
        const pausedTasks = activeTasks.filter((task) => task.isPaused);

        await Promise.all(pausedTasks.map((task) => resumeTracking(task.id)));
      },

      isTracking: (itemId: string) => {
        return get().activeTasks.some((task) => task.itemId === itemId);
      },

      getActiveSession: (itemId: string) => {
        return get().activeTasks.find((task) => task.itemId === itemId);
      },

      // Pomodoro actions
      setPomodoroConfig: (workMinutes: number, breakMinutes: number) => {
        set({
          workDurationMinutes: workMinutes,
          breakDurationMinutes: breakMinutes,
        });
      },

      togglePomodoro: (enabled: boolean) => {
        set({
          pomodoroEnabled: enabled,
          // Reset pomodoro state when disabling
          ...(enabled ? {} : {
            pomodoroRunning: false,
            pomodoroStartedAt: null,
            isOnBreak: false,
            breakStartedAt: null,
          }),
        });
      },

      startPomodoro: () => {
        set({
          pomodoroRunning: true,
          pomodoroStartedAt: Date.now(),
          isOnBreak: false,
          breakStartedAt: null,
        });
      },

      stopPomodoro: () => {
        set({
          pomodoroRunning: false,
          pomodoroStartedAt: null,
          isOnBreak: false,
          breakStartedAt: null,
        });
      },

      confirmBreak: async () => {
        const { pauseAllTasks } = get();

        // Pause all running tasks
        await pauseAllTasks();

        // Start break
        set({
          isOnBreak: true,
          breakStartedAt: Date.now(),
        });
      },

      confirmWork: async () => {
        const { resumeAllTasks } = get();

        // Resume all paused tasks
        await resumeAllTasks();

        // Start new pomodoro cycle
        set({
          isOnBreak: false,
          breakStartedAt: null,
          pomodoroStartedAt: Date.now(),
        });
      },
    }),
    {
      name: 'time-tracking-storage',
      partialize: (state) => ({
        pomodoroEnabled: state.pomodoroEnabled,
        pomodoroRunning: state.pomodoroRunning,
        pomodoroStartedAt: state.pomodoroStartedAt,
        isOnBreak: state.isOnBreak,
        breakStartedAt: state.breakStartedAt,
        workDurationMinutes: state.workDurationMinutes,
        breakDurationMinutes: state.breakDurationMinutes,
      }),
    }
  )
);
