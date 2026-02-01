'use client';

import { useEffect, useState, useCallback } from 'react';
import { Square, Clock, ChevronDown, ChevronUp, Coffee, Play, Timer, Pause } from 'lucide-react';
import { useTimeTrackingStore, ActiveTask } from '@/stores/time-tracking-store';
import { Button } from '@/components/ui/button';
import { PomodoroSettings } from './PomodoroSettings';
import { sendBreakNotification, sendWorkNotification } from '@/lib/notifications';

function formatDuration(startedAt: number, totalPausedSeconds: number, isPaused: boolean): string {
  const now = Date.now();
  const totalSeconds = Math.floor((now - startedAt) / 1000);
  const effectiveSeconds = Math.max(0, totalSeconds - totalPausedSeconds);

  const hours = Math.floor(effectiveSeconds / 3600);
  const minutes = Math.floor((effectiveSeconds % 3600) / 60);
  const secs = effectiveSeconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

interface ActiveTaskItemProps {
  task: ActiveTask;
  onStop: () => void;
  onPause: () => void;
  onResume: () => void;
}

function ActiveTaskItem({ task, onStop, onPause, onResume }: ActiveTaskItemProps) {
  const [duration, setDuration] = useState(
    formatDuration(task.startedAt, task.totalPausedSeconds, task.isPaused)
  );

  useEffect(() => {
    // Don't update if paused
    if (task.isPaused) return;

    const interval = setInterval(() => {
      setDuration(formatDuration(task.startedAt, task.totalPausedSeconds, task.isPaused));
    }, 1000);

    return () => clearInterval(interval);
  }, [task.startedAt, task.totalPausedSeconds, task.isPaused]);

  // Update duration immediately when pause state changes
  useEffect(() => {
    setDuration(formatDuration(task.startedAt, task.totalPausedSeconds, task.isPaused));
  }, [task.isPaused, task.totalPausedSeconds, task.startedAt]);

  return (
    <div
      className={`p-3 rounded-lg bg-background border shadow-md ${task.isPaused ? 'opacity-60' : ''}`}
      style={{ borderLeftColor: task.color, borderLeftWidth: 4 }}
    >
      {/* Title row */}
      <div className="flex items-start gap-2 mb-2">
        <div
          className={`w-2 h-2 rounded-full flex-shrink-0 mt-1.5 ${task.isPaused ? '' : 'animate-pulse'}`}
          style={{ backgroundColor: task.color }}
        />
        <span className="text-sm font-medium leading-tight line-clamp-2 flex-1">
          {task.title}
        </span>
        {task.isPaused && (
          <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
            Pausado
          </span>
        )}
      </div>

      {/* Timer and buttons row */}
      <div className="flex items-center justify-between pl-4">
        <span className="text-lg font-mono font-semibold tabular-nums text-foreground">
          {duration}
        </span>
        <div className="flex items-center gap-1">
          {task.isPaused ? (
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 gap-1 text-green-600 hover:bg-green-50 hover:text-green-700"
              onClick={onResume}
            >
              <Play className="h-3 w-3 fill-current" />
              <span className="text-xs">Resumir</span>
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 gap-1 text-amber-600 hover:bg-amber-50 hover:text-amber-700"
              onClick={onPause}
            >
              <Pause className="h-3 w-3 fill-current" />
              <span className="text-xs">Pausar</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2 gap-1 text-destructive hover:bg-destructive hover:text-destructive-foreground"
            onClick={onStop}
          >
            <Square className="h-3 w-3 fill-current" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function PomodoroCard({
  pomodoroRunning,
  pomodoroStartedAt,
  workDurationMinutes,
  onStart,
  onStop,
  onConfirmBreak,
}: {
  pomodoroRunning: boolean;
  pomodoroStartedAt: number | null;
  workDurationMinutes: number;
  onStart: () => void;
  onStop: () => void;
  onConfirmBreak: () => void;
}) {
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [notified, setNotified] = useState(false);

  useEffect(() => {
    if (!pomodoroRunning || !pomodoroStartedAt) {
      setSecondsElapsed(0);
      setNotified(false);
      return;
    }

    // Calculate initial elapsed time (for page refresh)
    const initialElapsed = Math.floor((Date.now() - pomodoroStartedAt) / 1000);
    setSecondsElapsed(initialElapsed);

    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - pomodoroStartedAt) / 1000);
      setSecondsElapsed(elapsed);

      const totalSeconds = workDurationMinutes * 60;
      if (elapsed >= totalSeconds && !notified) {
        setNotified(true);
        sendBreakNotification();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [pomodoroRunning, pomodoroStartedAt, workDurationMinutes, notified]);

  // Reset notification flag when pomodoro restarts
  useEffect(() => {
    if (pomodoroStartedAt) {
      setNotified(false);
    }
  }, [pomodoroStartedAt]);

  const totalSeconds = workDurationMinutes * 60;
  const secondsRemaining = Math.max(0, totalSeconds - secondsElapsed);
  const progress = pomodoroRunning ? Math.min((secondsElapsed / totalSeconds) * 100, 100) : 0;
  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const isComplete = pomodoroRunning && progress >= 100;

  // Not running - show start button
  if (!pomodoroRunning) {
    return (
      <div
        className="p-3 rounded-lg bg-background border shadow-md"
        style={{ borderLeftColor: 'hsl(var(--primary))', borderLeftWidth: 4 }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">Pomodoro</span>
          </div>
          <Button
            size="sm"
            className="h-7 px-3 gap-1"
            onClick={onStart}
          >
            <Play className="h-3 w-3 fill-current" />
            <span className="text-xs">Iniciar</span>
          </Button>
        </div>
        <div className="mt-2 pl-6 text-xs text-muted-foreground">
          {workDurationMinutes} min de trabajo
        </div>
      </div>
    );
  }

  // Complete - waiting for confirmation
  if (isComplete) {
    return (
      <div
        className="p-3 rounded-lg bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 shadow-md"
        style={{ borderLeftColor: '#ef4444', borderLeftWidth: 4 }}
      >
        <div className="flex items-center gap-2 mb-2">
          <Timer className="h-4 w-4 text-red-500 animate-pulse" />
          <span className="text-sm font-medium text-red-700 dark:text-red-300">
            Tiempo de descanso
          </span>
        </div>

        <div className="flex items-center justify-between pl-6">
          <span className="text-sm text-red-600 dark:text-red-400">
            Pomodoro completado
          </span>
          <Button
            size="sm"
            className="h-7 px-3 gap-1 bg-red-600 hover:bg-red-700"
            onClick={onConfirmBreak}
          >
            <Coffee className="h-3 w-3" />
            <span className="text-xs">Tomar descanso</span>
          </Button>
        </div>
      </div>
    );
  }

  // Running - show progress
  return (
    <div
      className="p-3 rounded-lg bg-background border shadow-md"
      style={{ borderLeftColor: 'hsl(var(--primary))', borderLeftWidth: 4 }}
    >
      <div className="flex items-center gap-2 mb-2">
        <Timer className="h-4 w-4 text-primary" />
        <span className="text-sm font-medium">Pomodoro</span>
      </div>

      <div className="mb-2 pl-6">
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-1000 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between pl-6">
        <span className="text-lg font-mono font-semibold tabular-nums text-foreground">
          {minutes}:{seconds.toString().padStart(2, '0')}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {Math.floor(progress)}%
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-6 px-2 text-xs"
            onClick={onStop}
          >
            <Square className="h-2.5 w-2.5 fill-current mr-1" />
            Stop
          </Button>
        </div>
      </div>
    </div>
  );
}

function BreakTimer({
  breakDurationMinutes,
  breakStartedAt,
  onEndBreak,
}: {
  breakDurationMinutes: number;
  breakStartedAt: number;
  onEndBreak: () => void;
}) {
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [notified, setNotified] = useState(false);

  useEffect(() => {
    // Calculate initial elapsed time (for page refresh)
    const initialElapsed = Math.floor((Date.now() - breakStartedAt) / 1000);
    setSecondsElapsed(initialElapsed);

    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - breakStartedAt) / 1000);
      setSecondsElapsed(elapsed);

      const totalSeconds = breakDurationMinutes * 60;
      if (elapsed >= totalSeconds && !notified) {
        setNotified(true);
        sendWorkNotification();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [breakStartedAt, breakDurationMinutes, notified]);

  const totalSeconds = breakDurationMinutes * 60;
  const secondsRemaining = Math.max(0, totalSeconds - secondsElapsed);
  const progress = Math.min((secondsElapsed / totalSeconds) * 100, 100);
  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const isComplete = progress >= 100;

  return (
    <div
      className="p-3 rounded-lg bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 shadow-md"
      style={{ borderLeftColor: '#22c55e', borderLeftWidth: 4 }}
    >
      <div className="flex items-center gap-2 mb-2">
        <Coffee className={`h-4 w-4 text-green-600 ${isComplete ? 'animate-pulse' : ''}`} />
        <span className="text-sm font-medium text-green-800 dark:text-green-200">
          {isComplete ? 'Descanso completado' : 'Descansando'}
        </span>
      </div>

      <div className="mb-2 pl-6">
        <div className="h-1.5 bg-green-200 dark:bg-green-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-green-500 transition-all duration-1000 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between pl-6">
        <span className="text-lg font-mono font-semibold tabular-nums text-green-700 dark:text-green-300">
          {minutes}:{seconds.toString().padStart(2, '0')}
        </span>
        <Button
          size="sm"
          className="h-7 px-3 gap-1 bg-green-600 hover:bg-green-700"
          onClick={onEndBreak}
        >
          <Play className="h-3 w-3 fill-current" />
          <span className="text-xs">Volver al trabajo</span>
        </Button>
      </div>
    </div>
  );
}

export function ActiveTasksWidget() {
  const {
    activeTasks,
    fetchActiveTasks,
    stopTracking,
    pauseTracking,
    resumeTracking,
    pomodoroEnabled,
    pomodoroRunning,
    pomodoroStartedAt,
    workDurationMinutes,
    breakDurationMinutes,
    isOnBreak,
    breakStartedAt,
    startPomodoro,
    stopPomodoro,
    confirmBreak,
    confirmWork,
  } = useTimeTrackingStore();
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    fetchActiveTasks();
  }, [fetchActiveTasks]);

  const handleConfirmBreak = useCallback(async () => {
    await confirmBreak();
  }, [confirmBreak]);

  const handleConfirmWork = useCallback(async () => {
    await confirmWork();
  }, [confirmWork]);

  // Show widget if: has active tasks, OR pomodoro is enabled, OR is on break
  const shouldShow = activeTasks.length > 0 || pomodoroEnabled || isOnBreak;

  if (!shouldShow) {
    return null;
  }

  const getHeaderText = () => {
    if (isOnBreak) return 'Descansando';
    if (activeTasks.length === 0) return 'Sin tareas activas';
    return `Trabajando en ${activeTasks.length} tarea${activeTasks.length !== 1 ? 's' : ''}`;
  };

  return (
    <div className="fixed bottom-4 right-20 z-40 flex flex-col gap-2 w-[320px]">
      {/* Header */}
      <div className="flex items-center gap-2 self-end">
        <div className="flex items-center rounded-full bg-primary text-primary-foreground shadow-lg">
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium hover:bg-primary-foreground/10 transition-colors rounded-l-full"
          >
            <Clock className="h-4 w-4" />
            <span>{getHeaderText()}</span>
            {isCollapsed ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
          <div className="border-l border-primary-foreground/20">
            <PomodoroSettings />
          </div>
        </div>
      </div>

      {/* Pomodoro card (when enabled and not on break) */}
      {!isCollapsed && pomodoroEnabled && !isOnBreak && (
        <PomodoroCard
          pomodoroRunning={pomodoroRunning}
          pomodoroStartedAt={pomodoroStartedAt}
          workDurationMinutes={workDurationMinutes}
          onStart={startPomodoro}
          onStop={stopPomodoro}
          onConfirmBreak={handleConfirmBreak}
        />
      )}

      {/* Break timer */}
      {!isCollapsed && isOnBreak && breakStartedAt && (
        <BreakTimer
          breakDurationMinutes={breakDurationMinutes}
          breakStartedAt={breakStartedAt}
          onEndBreak={handleConfirmWork}
        />
      )}

      {/* Tasks list (show even during break to see paused tasks) */}
      {!isCollapsed && activeTasks.length > 0 && (
        <div className="flex flex-col gap-2">
          {activeTasks.map((task) => (
            <ActiveTaskItem
              key={task.id}
              task={task}
              onStop={() => stopTracking(task.id)}
              onPause={() => pauseTracking(task.id)}
              onResume={() => resumeTracking(task.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
