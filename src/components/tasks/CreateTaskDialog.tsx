'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Loader2, CalendarIcon, Clock, Inbox, ListOrdered, CalendarDays } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { AppMetadata, UnifiedCalendarItem } from '@/types';
import { RecurrencePicker } from './RecurrencePicker';
import { RecurrencePreset } from '@/lib/rrule-utils';

type TaskState = 'unscheduled' | 'next' | 'scheduled';

interface CreateTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTaskCreated?: () => void;
  // Edit mode props
  editTask?: UnifiedCalendarItem | null;
  onTaskUpdated?: () => void;
  // Calendar click-to-create props
  initialDate?: Date;
  initialTime?: string; // Format: "HH:mm"
}

export function CreateTaskDialog({
  open,
  onOpenChange,
  onTaskCreated,
  editTask,
  onTaskUpdated,
  initialDate,
  initialTime,
}: CreateTaskDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [state, setState] = useState<TaskState>('unscheduled');
  const [scheduledDate, setScheduledDate] = useState<Date | undefined>();
  const [scheduledTime, setScheduledTime] = useState('');
  const [rrule, setRrule] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditMode = !!editTask;

  // Populate form when editing
  useEffect(() => {
    if (editTask && open) {
      setTitle(editTask.title || '');
      setDescription(
        typeof editTask.description === 'string' ? editTask.description : ''
      );
      // Determine state from metadata
      if (editTask.metadata?.type === 'app') {
        const appState = (editTask.metadata as { state?: string }).state;
        if (appState === 'next') {
          setState('next');
        } else if (appState === 'scheduled') {
          setState('scheduled');
          // Parse scheduled date/time
          const schedDate = (editTask.metadata as { scheduledDate?: string }).scheduledDate;
          const schedTime = (editTask.metadata as { scheduledTime?: string }).scheduledTime;
          const taskRrule = (editTask.metadata as { rrule?: string }).rrule;
          if (schedDate) {
            setScheduledDate(parseISO(schedDate));
          }
          if (schedTime) {
            setScheduledTime(schedTime);
          }
          if (taskRrule) {
            setRrule(taskRrule);
          }
        } else {
          setState('unscheduled');
        }
      }
    }
  }, [editTask, open]);

  // Pre-fill form when clicking on calendar (not edit mode)
  useEffect(() => {
    if (open && !editTask && initialDate) {
      setState('scheduled');
      setScheduledDate(initialDate);
      if (initialTime) {
        setScheduledTime(initialTime);
      }
    }
  }, [open, editTask, initialDate, initialTime]);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setState('unscheduled');
    setScheduledDate(undefined);
    setScheduledTime('');
    setRrule(null);
    setIsDeleting(false);
    setShowDeleteConfirm(false);
    setError(null);
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      resetForm();
    }
    onOpenChange(newOpen);
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError('El título es requerido');
      return;
    }

    if (state === 'scheduled' && !scheduledDate) {
      setError('Selecciona una fecha para la tarea');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        state,
        scheduledDate: state === 'scheduled' && scheduledDate
          ? format(scheduledDate, 'yyyy-MM-dd')
          : undefined,
        scheduledTime: state === 'scheduled' && scheduledTime
          ? scheduledTime
          : undefined,
        rrule: state === 'scheduled' && rrule ? rrule : undefined,
      };

      if (isEditMode && editTask) {
        // Update existing task
        const response = await fetch(`/api/tasks/${editTask.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Error al actualizar la tarea');
        }

        resetForm();
        onOpenChange(false);
        onTaskUpdated?.();
      } else {
        // Create new task
        const response = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Error al crear la tarea');
        }

        resetForm();
        onOpenChange(false);
        onTaskCreated?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : isEditMode ? 'Error al actualizar la tarea' : 'Error al crear la tarea');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editTask || editTask.metadata.type !== 'app') return;

    setIsDeleting(true);
    setError(null);

    const metadata = editTask.metadata as AppMetadata;
    const deleteId = metadata.parentTaskId || editTask.id;

    try {
      const response = await fetch(`/api/tasks/${encodeURIComponent(deleteId)}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Error al eliminar la tarea');
      }

      resetForm();
      onOpenChange(false);
      onTaskUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar la tarea');
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const stateOptions: Array<{ value: TaskState; label: string; icon: React.ReactNode; description: string }> = [
    {
      value: 'unscheduled',
      label: 'Por agendar',
      icon: <Inbox className="h-4 w-4" />,
      description: 'En la bandeja de entrada',
    },
    {
      value: 'next',
      label: 'Next',
      icon: <ListOrdered className="h-4 w-4" />,
      description: 'Priorizado para hacer pronto',
    },
    {
      value: 'scheduled',
      label: 'Agendar',
      icon: <CalendarDays className="h-4 w-4" />,
      description: 'Con fecha específica',
    },
  ];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditMode ? 'Editar Tarea' : 'Nueva Tarea'}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">Título</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="¿Qué necesitas hacer?"
              autoFocus
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Descripción (opcional)</Label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalles adicionales..."
              className={cn(
                "flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 resize-none"
              )}
            />
          </div>

          {/* State Selection */}
          <div className="space-y-2">
            <Label>Estado</Label>
            <div className="grid grid-cols-3 gap-2">
              {stateOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setState(option.value)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-all text-center",
                    state === option.value
                      ? "border-primary bg-primary/5"
                      : "border-muted hover:border-muted-foreground/25"
                  )}
                >
                  <div className={cn(
                    "p-2 rounded-full",
                    state === option.value ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  )}>
                    {option.icon}
                  </div>
                  <span className={cn(
                    "text-sm font-medium",
                    state === option.value ? "text-primary" : "text-foreground"
                  )}>
                    {option.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Date/Time Selection (only for scheduled) */}
          {state === 'scheduled' && (
            <div className="space-y-3 pt-2 border-t">
              <div className="space-y-2">
                <Label>Fecha</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !scheduledDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {scheduledDate ? (
                        format(scheduledDate, "PPP", { locale: es })
                      ) : (
                        <span>Selecciona una fecha</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={scheduledDate}
                      onSelect={setScheduledDate}
                      disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label htmlFor="time">Hora (opcional)</Label>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="time"
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              {/* Recurrence */}
              {scheduledDate && (
                <div className="space-y-2">
                  <Label>Repetir</Label>
                  <RecurrencePicker
                    date={scheduledDate}
                    value={rrule}
                    onChange={(newRrule: string | null, _preset: RecurrencePreset) => {
                      setRrule(newRrule);
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting || isDeleting}
            >
              Cancelar
            </Button>
            {isEditMode && editTask?.metadata.type === 'app' && (
              <Button
                variant="destructive"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={isSubmitting || isDeleting}
              >
                Eliminar
              </Button>
            )}
            <Button
              onClick={handleSubmit}
              disabled={!title.trim() || isSubmitting || isDeleting}
              className="ml-auto"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {isEditMode ? 'Guardando...' : 'Creando...'}
                </>
              ) : (
                isEditMode ? 'Guardar' : 'Crear Tarea'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar tarea</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. La tarea se eliminará por completo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? 'Eliminando...' : 'Eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
