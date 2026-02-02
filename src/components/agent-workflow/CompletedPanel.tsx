'use client';

import { useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { CheckCircle2, ChevronLeft, ChevronRight, RotateCcw, Trash2, Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CompletedTask {
  id: string;
  title: string;
  description?: string | null;
  taskType: 'task' | 'event';
  completedAt?: string | null;
  agentId?: string | null;
}

interface CompletedPanelProps {
  onTaskRestored?: () => void;
}

export function CompletedPanel({ onTaskRestored }: CompletedPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [tasks, setTasks] = useState<CompletedTask[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Load saved state
  useEffect(() => {
    const saved = localStorage.getItem('completed-panel-open');
    if (saved !== null) setIsOpen(saved === 'true');
  }, []);

  const fetchCompleted = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/tasks?state=completed', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks || []);
      }
    } catch (err) {
      console.error('Failed to fetch completed tasks:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch when panel opens
  useEffect(() => {
    if (isOpen) {
      fetchCompleted();
    }
  }, [isOpen, fetchCompleted]);

  const togglePanel = () => {
    const newOpen = !isOpen;
    setIsOpen(newOpen);
    localStorage.setItem('completed-panel-open', String(newOpen));
  };

  const handleRestore = async (taskId: string) => {
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: 'backlog', isComplete: false }),
      });
      if (res.ok) {
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
        onTaskRestored?.();
      }
    } catch (err) {
      console.error('Failed to restore task:', err);
    }
  };

  const handleDelete = async (taskId: string) => {
    if (!confirm('¿Eliminar esta tarea permanentemente?')) return;
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
      if (res.ok) {
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
      }
    } catch (err) {
      console.error('Failed to delete task:', err);
    }
  };

  return (
    <div
      className={cn(
        "border-l bg-background flex flex-col transition-all duration-300 ease-in-out"
      )}
      style={{ width: isOpen ? 280 : 40 }}
    >
      {/* Header */}
      <div className={cn(
        "p-2 border-b",
        isOpen ? "flex items-center justify-between" : "flex flex-col items-center gap-1"
      )}>
        {isOpen ? (
          <div className="flex items-center gap-2 px-2">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            <span className="font-medium text-sm">Completadas</span>
            <Badge variant="secondary" className="text-xs bg-green-500/10 text-green-700 dark:bg-green-500/20 dark:text-green-400">
              {tasks.length}
            </Badge>
          </div>
        ) : (
          <CheckCircle2 className="h-4 w-4 text-green-500" />
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={togglePanel}
          className="h-8 w-8 p-0"
        >
          {isOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>

      {/* Content */}
      {isOpen && (
        <ScrollArea className="flex-1">
          <div className="p-3 space-y-2">
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                Cargando...
              </div>
            ) : tasks.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                Sin tareas completadas
              </div>
            ) : (
              tasks.map((task) => (
                <div
                  key={task.id}
                  className="group rounded-md bg-card border p-3 opacity-75 hover:opacity-100 transition-opacity"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium text-sm flex-1 flex items-center gap-2 line-through text-muted-foreground">
                      {task.taskType === 'event' && <Calendar className="h-3 w-3 text-orange-500" />}
                      <span>{task.title}</span>
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={() => handleRestore(task.id)}
                        title="Restaurar al backlog"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 text-destructive hover:text-destructive"
                        onClick={() => handleDelete(task.id)}
                        title="Eliminar"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  {task.description && (
                    <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                      {task.description}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}
