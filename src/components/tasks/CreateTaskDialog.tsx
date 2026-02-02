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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, CalendarIcon, Clock, Inbox, CalendarDays, User, Bot, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { AppMetadata, UnifiedCalendarItem } from '@/types';
import { RecurrencePicker } from './RecurrencePicker';
import { RecurrencePreset } from '@/lib/rrule-utils';

type TaskType = 'task' | 'event';

interface TaskLogEntry {
  id: string;
  taskId: string;
  type: string;
  agent: string | null; // JSON string
  at: string;
  message: string | null;
  payload: string;
}

interface ParsedAgent {
  id?: string;
  name?: string;
  type?: 'user' | 'agent';
}

function parseAgent(agentJson: string | null): ParsedAgent | null {
  if (!agentJson) return null;
  try {
    return JSON.parse(agentJson);
  } catch {
    return null;
  }
}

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
  const [taskType, setTaskType] = useState<'task' | 'event'>('task');
  const [scheduledDate, setScheduledDate] = useState<Date | undefined>();
  const [scheduledTime, setScheduledTime] = useState('');
  const [rrule, setRrule] = useState<string | null>(null);
  const [agentId, setAgentId] = useState<string>('');
  const [agentOptions, setAgentOptions] = useState<Array<{ id: string; label: string }>>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Activity Log state
  const [logs, setLogs] = useState<TaskLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [isSendingLog, setIsSendingLog] = useState(false);

  const isEditMode = !!editTask;
  const canChangeType = !isEditMode || !((editTask?.metadata as AppMetadata | undefined)?.agentId);

  // Fetch agents when dialog opens
  useEffect(() => {
    if (!open) return;

    const loadAgents = async () => {
      try {
        const res = await fetch('/api/agents', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const agents = Array.isArray(data) ? data : [];
        setAgentOptions([
          { id: 'unassigned', label: 'Sin asignar' },
          ...agents.map((a: { id: string; name: string }) => ({ id: a.id, label: a.name })),
        ]);
      } catch (err) {
        console.error('Error fetching agents:', err);
      }
    };

    loadAgents();
  }, [open]);

  // Populate form when editing
  useEffect(() => {
    if (editTask && open) {
      setTitle(editTask.title || '');
      setDescription(
        typeof editTask.description === 'string' ? editTask.description : ''
      );
      // Determine type from metadata
      if (editTask.metadata?.type === 'app') {
        const meta = editTask.metadata as AppMetadata;
        const nextType = meta.taskType || (meta.scheduledDate ? 'event' : 'task');
        setTaskType(nextType);
        setAgentId(meta.agentId || '');

        if (nextType === 'event') {
          // Parse scheduled date/time
          const schedDate = meta.scheduledDate;
          const schedTime = meta.scheduledTime;
          const taskRrule = meta.rrule;
          if (schedDate) {
            setScheduledDate(parseISO(schedDate));
          }
          if (schedTime) {
            setScheduledTime(schedTime);
          }
          if (taskRrule) {
            setRrule(taskRrule);
          }
        }
      }
    }
  }, [editTask, open]);

  // Pre-fill form when clicking on calendar (not edit mode)
  useEffect(() => {
    if (open && !editTask && initialDate) {
      setTaskType('event');
      setScheduledDate(initialDate);
      if (initialTime) {
        setScheduledTime(initialTime);
      }
    }
  }, [open, editTask, initialDate, initialTime]);

  // Fetch logs when in edit mode
  useEffect(() => {
    if (open && isEditMode && editTask) {
      const taskId = (editTask.metadata as AppMetadata).parentTaskId || editTask.id;
      fetchLogs(taskId);
    }
  }, [open, isEditMode, editTask]);

  const fetchLogs = async (taskId: string) => {
    setLogsLoading(true);
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/logs`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (err) {
      console.error('Error fetching logs:', err);
    } finally {
      setLogsLoading(false);
    }
  };

  const handleSendLog = async () => {
    if (!newMessage.trim() || !editTask) return;

    const taskId = (editTask.metadata as AppMetadata).parentTaskId || editTask.id;
    setIsSendingLog(true);

    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: newMessage.trim(),
          authorType: 'user',
          authorId: 'user',
          authorName: 'Usuario',
        }),
      });

      if (res.ok) {
        setNewMessage('');
        fetchLogs(taskId);
      }
    } catch (err) {
      console.error('Error sending log:', err);
    } finally {
      setIsSendingLog(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setTaskType('task');
    setScheduledDate(undefined);
    setScheduledTime('');
    setRrule(null);
    setAgentId('');
    setIsDeleting(false);
    setShowDeleteConfirm(false);
    setError(null);
    setLogs([]);
    setNewMessage('');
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

    if (taskType === 'event' && !scheduledDate) {
      setError('Selecciona una fecha para el evento');
      return;
    }

    if (taskType === 'event' && initialDate && !agentId) {
      setError('Selecciona un agente para crear el evento desde el calendario');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        taskType,
        scheduledDate: taskType === 'event' && scheduledDate
          ? format(scheduledDate, 'yyyy-MM-dd')
          : undefined,
        scheduledTime: taskType === 'event' && scheduledTime
          ? scheduledTime
          : undefined,
        rrule: taskType === 'event' && rrule ? rrule : undefined,
        agentId: agentId || undefined,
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

  const typeOptions: Array<{ value: TaskType; label: string; icon: React.ReactNode; description: string }> = [
    {
      value: 'task',
      label: 'Tarea',
      icon: <Inbox className="h-4 w-4" />,
      description: 'Va al Backlog',
    },
    {
      value: 'event',
      label: 'Evento',
      icon: <CalendarDays className="h-4 w-4" />,
      description: 'Con fecha/hora',
    },
  ];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditMode ? 'Editar Tarea' : 'Nueva Tarea'}</DialogTitle>
        </DialogHeader>

        {isEditMode ? (
          <Tabs defaultValue="detalles" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="detalles">Detalles</TabsTrigger>
              <TabsTrigger value="log">Log</TabsTrigger>
            </TabsList>

            <TabsContent value="detalles" className="mt-4">
              <div className="space-y-4">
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

          {/* Type Selection */}
          <div className="space-y-2">
            <Label>Tipo</Label>
            <div className="grid grid-cols-2 gap-2">
              {typeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => canChangeType && setTaskType(option.value)}
                  disabled={!canChangeType}
                  className={cn(
                    "flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-all text-center disabled:opacity-50 disabled:cursor-not-allowed",
                    taskType === option.value
                      ? "border-primary bg-primary/5"
                      : "border-muted hover:border-muted-foreground/25"
                  )}
                >
                  <div className={cn(
                    "p-2 rounded-full",
                    taskType === option.value ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  )}>
                    {option.icon}
                  </div>
                  <span className={cn(
                    "text-sm font-medium",
                    taskType === option.value ? "text-primary" : "text-foreground"
                  )}>
                    {option.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Agent Selection */}
          <div className="space-y-2">
            <Label>Agente (opcional)</Label>
            <Select value={agentId || 'unassigned'} onValueChange={(val) => setAgentId(val === 'unassigned' ? '' : val)}>
              <SelectTrigger>
                <SelectValue placeholder="Sin asignar" />
              </SelectTrigger>
              <SelectContent>
                {agentOptions.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Date/Time Selection (only for events) */}
          {taskType === 'event' && (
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
            </TabsContent>

            <TabsContent value="log" className="mt-4">
              <div className="space-y-4">
                {/* Log entries */}
                <ScrollArea className="h-[300px] pr-4">
                  {logsLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : logs.length === 0 ? (
                    <div className="text-center text-sm text-muted-foreground py-8">
                      No hay actividad aún
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {logs.map((log) => {
                        const agent = parseAgent(log.agent);
                        const isUser = agent?.type === 'user';
                        return (
                          <div key={log.id} className="flex gap-3">
                            <div className={cn(
                              "h-8 w-8 rounded-full flex items-center justify-center shrink-0",
                              isUser ? "bg-primary/10" : "bg-muted"
                            )}>
                              {isUser ? (
                                <User className="h-4 w-4 text-primary" />
                              ) : (
                                <Bot className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-sm">
                                  {agent?.name || 'Sistema'}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {formatRelativeTime(log.at)}
                                </span>
                              </div>
                              {log.message && (
                                <p className="text-sm text-muted-foreground mt-0.5">
                                  {log.message}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </ScrollArea>

                {/* New message input */}
                <div className="flex gap-2 pt-2 border-t">
                  <Input
                    placeholder="Escribe un mensaje..."
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendLog();
                      }
                    }}
                    disabled={isSendingLog}
                  />
                  <Button
                    size="icon"
                    onClick={handleSendLog}
                    disabled={!newMessage.trim() || isSendingLog}
                  >
                    {isSendingLog ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        ) : (
          /* Create mode - no tabs */
          <div className="space-y-4 py-4">
            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="title-create">Título</Label>
              <Input
                id="title-create"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="¿Qué necesitas hacer?"
                autoFocus
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description-create">Descripción (opcional)</Label>
              <textarea
                id="description-create"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detalles adicionales..."
                className={cn(
                  "flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 resize-none"
                )}
              />
            </div>

            {/* Type Selection */}
            <div className="space-y-2">
              <Label>Tipo</Label>
              <div className="grid grid-cols-2 gap-2">
                {typeOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => canChangeType && setTaskType(option.value)}
                    disabled={!canChangeType}
                    className={cn(
                      "flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-all text-center disabled:opacity-50 disabled:cursor-not-allowed",
                      taskType === option.value
                        ? "border-primary bg-primary/5"
                        : "border-muted hover:border-muted-foreground/25"
                    )}
                  >
                    <div className={cn(
                      "p-2 rounded-full",
                      taskType === option.value ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    )}>
                      {option.icon}
                    </div>
                    <span className={cn(
                      "text-sm font-medium",
                      taskType === option.value ? "text-primary" : "text-foreground"
                    )}>
                      {option.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Agent Selection */}
            <div className="space-y-2">
              <Label>Agente (opcional)</Label>
              <Select value={agentId || 'unassigned'} onValueChange={(val) => setAgentId(val === 'unassigned' ? '' : val)}>
                <SelectTrigger>
                  <SelectValue placeholder="Sin asignar" />
                </SelectTrigger>
                <SelectContent>
                  {agentOptions.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Date/Time Selection (only for events) */}
            {taskType === 'event' && (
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
                  <Label htmlFor="time-create">Hora (opcional)</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="time-create"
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
                disabled={isSubmitting}
              >
                Cancelar
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={!title.trim() || isSubmitting}
                className="ml-auto"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Creando...
                  </>
                ) : (
                  'Crear Tarea'
                )}
              </Button>
            </div>
          </div>
        )}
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
