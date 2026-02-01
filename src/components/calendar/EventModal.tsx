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
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { JiraStatusDropdown } from '@/components/jira/JiraStatusDropdown';
import { TrelloListDropdown } from '@/components/trello/TrelloListDropdown';
import { FibonacciSelector } from '@/components/priority/FibonacciSelector';
import { EisenhowerMatrix } from '@/components/priority/EisenhowerMatrix';
// TaskTimeline removed - logs are now rendered inline in the Log tab
import {
  UnifiedCalendarItem,
  SOURCE_TYPE_LABELS,
  FibonacciScore,
  EisenhowerQuadrant,
  computePriorityScore,
  AppMetadata,
} from '@/types';
import { useCalendarStore, usePriority } from '@/stores/calendar-store';
import { cn } from '@/lib/utils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// Agent options for multi-agent assignment
const AGENT_OPTIONS = [
  { id: 'unassigned', label: 'Unassigned' },
  { id: 'lara', label: 'Lara' },
  { id: 'neo', label: 'Neo' },
  { id: 'vera', label: 'Vera' },
  { id: 'max', label: 'Max' },
  { id: 'mia', label: 'Mia' },
  { id: 'atlas', label: 'Atlas' },
];
import { format } from 'date-fns';
import {
  ExternalLink,
  Calendar,
  MapPin,
  Users,
  Video,
  Tag,
  MessageSquare,
  Bug,
  CircleDot,
  AlertTriangle,
  Flag,
  User,
  Bot,
  Send,
  Loader2,
} from 'lucide-react';

interface EventModalProps {
  event: UnifiedCalendarItem | null;
  open: boolean;
  onClose: () => void;
}

interface LogEntry {
  id: string;
  taskId: string;
  type: string;
  agent: string | null;
  at: string;
  message: string | null;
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

export function EventModal({ event: eventProp, open, onClose }: EventModalProps) {
  const {
    toggleItemComplete,
    completeSlackItem,
    transitionJiraItem,
    moveTrelloCard,
    items,
    unscheduledItems,
    nextItems,
    setPriority,
    removePriority,
    fetchItems,
  } = useCalendarStore();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Activity log state
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [isSendingLog, setIsSendingLog] = useState(false);

  // Get priority data for this event
  const priority = usePriority(eventProp?.id || '');

  // Fetch logs when modal opens for app tasks
  useEffect(() => {
    if (open && eventProp?.sourceType === 'app') {
      const meta = eventProp.metadata as AppMetadata;
      const taskId = meta.parentTaskId || eventProp.id;
      fetchLogs(taskId);
    }
    if (!open) {
      setLogs([]);
      setNewMessage('');
    }
  }, [open, eventProp]);

  const fetchLogs = async (taskId: string) => {
    setLogsLoading(true);
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/logs`);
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
    if (!newMessage.trim() || !eventProp) return;
    const meta = eventProp.metadata as AppMetadata;
    const taskId = meta.parentTaskId || eventProp.id;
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

  if (!eventProp) return null;

  // Get the live item from store to reflect optimistic updates
  const event = items.find((i) => i.id === eventProp.id)
    || unscheduledItems.find((i) => i.id === eventProp.id)
    || nextItems.find((i) => i.id === eventProp.id)
    || eventProp;

  // Priority data
  const currentQuadrant = priority?.eisenhowerQuadrant;
  const impactScore = priority?.impactScore;
  const urgencyScore = priority?.urgencyScore;
  const effortScore = priority?.effortScore;
  const currentScore = computePriorityScore(impactScore, urgencyScore, effortScore);

  // Convert quadrant to urgent/important booleans
  const quadrantToFlags = (quadrant: EisenhowerQuadrant | undefined): { isUrgent: boolean; isImportant: boolean } => {
    switch (quadrant) {
      case 'do-first':
        return { isUrgent: true, isImportant: true };
      case 'schedule':
        return { isUrgent: false, isImportant: true };
      case 'delegate':
        return { isUrgent: true, isImportant: false };
      case 'eliminate':
        return { isUrgent: false, isImportant: false };
      default:
        return { isUrgent: false, isImportant: false };
    }
  };

  const handleQuadrantChange = (quadrant: EisenhowerQuadrant | undefined) => {
    if (!quadrant) {
      // Clear Eisenhower values
      setPriority(event.id, { isUrgent: undefined, isImportant: undefined });
    } else {
      const { isUrgent, isImportant } = quadrantToFlags(quadrant);
      // Preserve false values - they're meaningful for "eliminate" quadrant
      setPriority(event.id, { isUrgent, isImportant });
    }
  };

  const handleScoreChange = (updates: {
    impactScore?: FibonacciScore;
    urgencyScore?: FibonacciScore;
    effortScore?: FibonacciScore;
  }) => {
    setPriority(event.id, updates);
  };

  const handleClearPriority = () => {
    removePriority(event.id);
  };

  const hasPriority = currentQuadrant || currentScore !== undefined;
  const showExternalLink = !!event.sourceUrl;

  const handleDeleteAppTask = async () => {
    if (event.sourceType !== 'app' || event.metadata.type !== 'app') return;

    setIsDeleting(true);

    const metadata = event.metadata as AppMetadata;
    const deleteId = metadata.parentTaskId || event.id;

    try {
      const response = await fetch(`/api/tasks/${encodeURIComponent(deleteId)}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Error al eliminar la tarea');
      }

      await fetchItems();
      onClose();
    } catch (error) {
      console.error('Error deleting task:', error);
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  // Handler to update app task (agentId, isComplete)
  const handleUpdateAppTask = async (updates: {
    agentId?: string | null;
    isComplete?: boolean;
  }) => {
    if (event.sourceType !== 'app' || event.metadata.type !== 'app') return;

    setIsSaving(true);
    const metadata = event.metadata as AppMetadata;
    const taskId = metadata.parentTaskId || event.id;

    try {
      const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Error al actualizar la tarea');
      }

      await fetchItems();
    } catch (error) {
      console.error('Error updating task:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const renderMetadata = () => {
    switch (event.metadata.type) {
      case 'google_calendar':
        return (
          <div className="space-y-3">
            {event.metadata.location && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <MapPin className="h-4 w-4" />
                <span>{event.metadata.location}</span>
              </div>
            )}
            {event.metadata.attendees && event.metadata.attendees.length > 0 && (
              <div className="flex items-start gap-2 text-sm text-muted-foreground">
                <Users className="h-4 w-4 mt-0.5" />
                <span>{event.metadata.attendees.join(', ')}</span>
              </div>
            )}
            {event.metadata.conferenceLink && (
              <div className="flex items-center gap-2 text-sm">
                <Video className="h-4 w-4" />
                <a
                  href={event.metadata.conferenceLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  Join video call
                </a>
              </div>
            )}
          </div>
        );

      case 'trello':
        return (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="font-medium">Board:</span>
              <span>{event.metadata.boardName}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="font-medium">List:</span>
              <TrelloListDropdown
                item={event}
                onMove={async (listId, listName) => {
                  await moveTrelloCard(event.id, listId, listName);
                }}
              />
            </div>
            {event.metadata.labels.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <Tag className="h-4 w-4 text-muted-foreground" />
                {event.metadata.labels.map((label, i) => (
                  <Badge
                    key={i}
                    variant="secondary"
                    className="text-xs"
                    style={{
                      backgroundColor: getTrelloLabelColor(label.color),
                      color: 'white',
                    }}
                  >
                    {label.name || label.color}
                  </Badge>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2 pt-2">
              <Checkbox
                id="complete-toggle"
                checked={event.metadata.isComplete}
                onCheckedChange={(checked) => {
                  toggleItemComplete(event.id, checked as boolean);
                }}
              />
              <label
                htmlFor="complete-toggle"
                className={cn(
                  'text-sm cursor-pointer',
                  event.metadata.isComplete && 'text-green-600'
                )}
              >
                {event.metadata.isComplete ? 'Completed' : 'Mark as complete'}
              </label>
            </div>
          </div>
        );

      case 'slack':
        return (
          <div className="space-y-3">
            {event.metadata.channelName && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <MessageSquare className="h-4 w-4" />
                <span>#{event.metadata.channelName}</span>
              </div>
            )}
            {event.metadata.messagePreview && (
              <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md">
                {event.metadata.messagePreview}
              </div>
            )}
            <div className="text-xs text-muted-foreground">
              Saved on {format(new Date(event.metadata.savedAt), 'PPP')}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Checkbox
                id="slack-complete-toggle"
                checked={false}
                onCheckedChange={(checked) => {
                  if (checked) {
                    completeSlackItem(event.id);
                    onClose();
                  }
                }}
              />
              <label
                htmlFor="slack-complete-toggle"
                className="text-sm cursor-pointer"
              >
                Marcar como completado (quita el emoji)
              </label>
            </div>
          </div>
        );

      case 'jira':
        return (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Bug className="h-4 w-4" />
              <span className="font-medium">{event.metadata.issueKey}</span>
              <span className="text-xs">({event.metadata.issueType})</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="font-medium">Project:</span>
              <span>{event.metadata.projectName}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CircleDot className="h-4 w-4" />
              <span className="font-medium">Status:</span>
              <JiraStatusDropdown
                item={event}
                onTransition={async (transitionId, transitionName, toStatus, toCategory) => {
                  await transitionJiraItem(event.id, transitionId, transitionName, toStatus, toCategory);
                }}
              />
            </div>
            {event.metadata.priority && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <AlertTriangle className="h-4 w-4" />
                <span className="font-medium">Priority:</span>
                <span>{event.metadata.priority}</span>
              </div>
            )}
            {event.metadata.assignee && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Users className="h-4 w-4" />
                <span className="font-medium">Assignee:</span>
                <span>{event.metadata.assignee}</span>
              </div>
            )}
            {event.metadata.labels && event.metadata.labels.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <Tag className="h-4 w-4 text-muted-foreground" />
                {event.metadata.labels.map((label, i) => (
                  <Badge key={i} variant="secondary" className="text-xs">
                    {label}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        );

      case 'app':
        const appMeta = event.metadata as AppMetadata;
        return (
          <div className="space-y-4">
            {/* Agent Assignment */}
            <div className="flex items-center gap-3">
              <Users className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="text-sm font-medium shrink-0">Asignado a:</span>
              <Select
                value={appMeta.agentId || 'unassigned'}
                onValueChange={(val) =>
                  handleUpdateAppTask({ agentId: val === 'unassigned' ? null : val })
                }
                disabled={isSaving}
              >
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Unassigned" />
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

            {/* Completion Checkbox */}
            <div className="flex items-center gap-2">
              <Checkbox
                id="app-complete-toggle"
                checked={appMeta.isComplete}
                onCheckedChange={(checked) =>
                  handleUpdateAppTask({ isComplete: checked as boolean })
                }
                disabled={isSaving}
              />
              <label
                htmlFor="app-complete-toggle"
                className={cn(
                  'text-sm cursor-pointer',
                  appMeta.isComplete && 'text-green-600'
                )}
              >
                {appMeta.isComplete ? 'Completada' : 'Marcar como completada'}
              </label>
            </div>

            {/* Show failure info if failed */}
            {appMeta.failedAt && (
              <div className="flex items-center gap-2 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4" />
                <span>Falló: {appMeta.lastError || 'Error desconocido'}</span>
              </div>
            )}

            {/* Created date */}
            <div className="text-xs text-muted-foreground">
              Creada el {format(new Date(appMeta.createdAt), 'PPP')}
            </div>
          </div>
        );
    }
  };

  // Render the details content (shared between tabbed and non-tabbed views)
  const renderDetailsContent = () => (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Calendar className="h-4 w-4" />
        <span>
          {event.isAllDay
            ? format(new Date(event.start), 'EEEE, MMMM d, yyyy')
            : `${format(new Date(event.start), 'EEEE, MMMM d, yyyy h:mm a')}${
                event.end ? ` - ${format(new Date(event.end), 'h:mm a')}` : ''
              }`}
        </span>
      </div>

      {event.description && (
        <div className="text-sm text-muted-foreground whitespace-pre-wrap max-h-48 overflow-y-auto bg-muted/50 p-3 rounded-md">
          {formatDescription(event.description)}
        </div>
      )}

      {renderMetadata()}

      {/* Priority Section - for non-Google Calendar items */}
      {event.sourceType !== 'google_calendar' && (
        <>
          <Separator />
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium text-sm">Prioridad</span>
              </div>
              {hasPriority && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={handleClearPriority}
                >
                  Limpiar
                </Button>
              )}
            </div>

            {/* Eisenhower Matrix */}
            <div className="space-y-3">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Matriz de Eisenhower
              </span>
              <div className="flex justify-center py-2">
                <EisenhowerMatrix
                  selectedQuadrant={currentQuadrant}
                  onSelect={handleQuadrantChange}
                />
              </div>
            </div>

            {/* Custom Score */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Puntuación
                </span>
                {currentScore !== undefined && (
                  <span className="text-sm font-semibold text-primary">
                    Score: {currentScore}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                <FibonacciSelector
                  label="Impacto (×3)"
                  value={impactScore}
                  onChange={(value) => handleScoreChange({ impactScore: value })}
                />
                <FibonacciSelector
                  label="Urgencia (×2)"
                  value={urgencyScore}
                  onChange={(value) => handleScoreChange({ urgencyScore: value })}
                />
                <FibonacciSelector
                  label="Esfuerzo (−1)"
                  value={effortScore}
                  onChange={(value) => handleScoreChange({ effortScore: value })}
                />
              </div>
            </div>
          </div>
        </>
      )}

      {event.sourceType === 'app' ? (
        <div className="pt-4 border-t">
          <Button
            variant="destructive"
            className="w-full"
            onClick={() => setShowDeleteConfirm(true)}
            disabled={isDeleting}
          >
            {isDeleting ? 'Eliminando...' : 'Eliminar tarea'}
          </Button>
        </div>
      ) : (
        showExternalLink && (
          <div className="pt-4 border-t">
            <Button asChild className="w-full">
              <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4 mr-2" />
                Open in {SOURCE_TYPE_LABELS[event.sourceType]}
              </a>
            </Button>
          </div>
        )
      )}
    </div>
  );

  // Render the log tab content
  const renderLogContent = () => (
    <div className="space-y-4">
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
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <Badge
              style={{ backgroundColor: event.color, color: 'white' }}
              className="text-xs"
            >
              {SOURCE_TYPE_LABELS[event.sourceType]}
            </Badge>
          </div>
          <DialogTitle className="text-xl">{event.title}</DialogTitle>
        </DialogHeader>

        {event.sourceType === 'app' ? (
          <Tabs defaultValue="detalles" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="detalles">Detalles</TabsTrigger>
              <TabsTrigger value="log">Log</TabsTrigger>
            </TabsList>
            <TabsContent value="detalles" className="mt-4">
              {renderDetailsContent()}
            </TabsContent>
            <TabsContent value="log" className="mt-4">
              {renderLogContent()}
            </TabsContent>
          </Tabs>
        ) : (
          renderDetailsContent()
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
            <AlertDialogAction onClick={handleDeleteAppTask} disabled={isDeleting}>
              {isDeleting ? 'Eliminando...' : 'Eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

function getTrelloLabelColor(color: string): string {
  const colors: Record<string, string> = {
    green: '#61bd4f',
    yellow: '#f2d600',
    orange: '#ff9f1a',
    red: '#eb5a46',
    purple: '#c377e0',
    blue: '#0079bf',
    sky: '#00c2e0',
    lime: '#51e898',
    pink: '#ff78cb',
    black: '#344563',
  };
  return colors[color] || '#838c91';
}

// Format description, handling Atlassian Document Format (ADF) for JIRA
function formatDescription(description: string | object | undefined): string {
  if (!description) return '';

  // If it's already a string, return it
  if (typeof description === 'string') return description;

  // Handle ADF (Atlassian Document Format) objects
  if (typeof description === 'object' && 'type' in description && 'content' in description) {
    return extractTextFromADF(description);
  }

  // Fallback: try to stringify
  try {
    return JSON.stringify(description);
  } catch {
    return '';
  }
}

// Extract plain text from ADF content
function extractTextFromADF(node: unknown): string {
  if (!node || typeof node !== 'object') return '';

  const adfNode = node as { type?: string; text?: string; content?: unknown[] };

  // If it's a text node, return the text
  if (adfNode.type === 'text' && adfNode.text) {
    return adfNode.text;
  }

  // If it has content, recursively extract text
  if (Array.isArray(adfNode.content)) {
    return adfNode.content
      .map(child => extractTextFromADF(child))
      .join(adfNode.type === 'paragraph' ? '\n' : '');
  }

  return '';
}
