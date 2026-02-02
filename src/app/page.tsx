'use client';

import { useEffect, useState, useLayoutEffect, useRef, useCallback } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { RefreshCw, Plus, ListTodo, Pencil, Calendar, ChevronRight, ChevronLeft } from 'lucide-react';
import { AgentSwimlane } from '@/components/agent-workflow/AgentSwimlane';
import { AgentPanel } from '@/components/agent-workflow/AgentPanel';
import { CreateTaskDialog } from '@/components/tasks/CreateTaskDialog';
import { UnifiedCalendar } from '@/components/calendar/UnifiedCalendar';
import { useAgentWorkflowStore, WorkflowTask } from '@/stores/agent-workflow-store';
import { useCalendarStore } from '@/stores/calendar-store';
import { cn } from '@/lib/utils';

const MIN_CALENDAR_WIDTH = 300;
const MAX_CALENDAR_WIDTH = 800;
const DEFAULT_CALENDAR_WIDTH = 450;

export default function Home() {
  const {
    agents,
    tasksByAgent,
    filter,
    setFilter,
    selectedAgentId,
    setSelectedAgentId,
    isLoading,
    fetchAgents,
    fetchTasks,
    fetchLogs,
    moveTaskToAgent,
  } = useAgentWorkflowStore();

  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<WorkflowTask | null>(null);
  const { refreshSources } = useCalendarStore();

  // Calendar panel state
  const [calendarOpen, setCalendarOpen] = useState(true);
  const [calendarWidth, setCalendarWidth] = useState(DEFAULT_CALENDAR_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  // Dialog state for creating tasks from calendar
  const [initialDate, setInitialDate] = useState<Date | undefined>();
  const [initialTime, setInitialTime] = useState<string | undefined>();

  // Load saved width
  useEffect(() => {
    const saved = localStorage.getItem('calendar-panel-width');
    if (saved) setCalendarWidth(parseInt(saved, 10));
    const savedOpen = localStorage.getItem('calendar-panel-open');
    if (savedOpen !== null) setCalendarOpen(savedOpen === 'true');
  }, []);

  // Force dark mode
  useLayoutEffect(() => {
    document.documentElement.classList.add('dark');
    return () => document.documentElement.classList.remove('dark');
  }, []);

  // Initial data fetch + polling
  useEffect(() => {
    fetchAgents();
    fetchTasks();
    refreshSources();
    
    const interval = setInterval(() => {
      fetchAgents();
      fetchTasks();
      refreshSources();
    }, 5000);
    
    return () => clearInterval(interval);
  }, [fetchAgents, fetchTasks, refreshSources]);

  // Fetch logs when agent selected
  useEffect(() => {
    if (selectedAgentId) {
      fetchLogs(selectedAgentId);
    }
  }, [selectedAgentId, fetchLogs]);

  // Handle resize
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  useEffect(() => {
    if (!isResizing) return;
    document.body.classList.add('resizing-panel');

    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = window.innerWidth - e.clientX;
      const clampedWidth = Math.min(MAX_CALENDAR_WIDTH, Math.max(MIN_CALENDAR_WIDTH, newWidth));
      setCalendarWidth(clampedWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.classList.remove('resizing-panel');
      localStorage.setItem('calendar-panel-width', calendarWidth.toString());
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.classList.remove('resizing-panel');
    };
  }, [isResizing, calendarWidth]);

  // Handle drag end
  const handleDragEnd = (result: DropResult) => {
    const { draggableId, source, destination } = result;

    if (!destination) return;
    if (source.droppableId === destination.droppableId) return;

    const fromAgentId = source.droppableId === '__unassigned__' ? null : source.droppableId;
    const toAgentId = destination.droppableId === '__unassigned__' ? null : destination.droppableId;

    moveTaskToAgent(draggableId, fromAgentId, toAgentId);
    setTimeout(() => refreshSources(), 500);
  };

  const handleRefresh = () => {
    fetchAgents();
    fetchTasks();
    refreshSources();
    if (selectedAgentId) fetchLogs(selectedAgentId);
  };

  const toggleCalendar = () => {
    const newOpen = !calendarOpen;
    setCalendarOpen(newOpen);
    localStorage.setItem('calendar-panel-open', String(newOpen));
  };

  // Handle calendar date click
  const handleCalendarDateClick = useCallback((date: Date, hasTime: boolean, time?: string) => {
    setInitialDate(date);
    setInitialTime(hasTime ? time : undefined);
    setCreateTaskOpen(true);
  }, []);

  const backlogTasks = tasksByAgent['__unassigned__'] || [];

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="h-[calc(100vh-3.5rem)] flex bg-background text-foreground">
        {/* Left panel - Backlog */}
        <div className="w-72 border-r bg-background flex flex-col">
          <div className="p-3 border-b flex items-center gap-2">
            <ListTodo className="h-4 w-4 text-blue-500" />
            <span className="font-medium text-sm">Backlog</span>
            <Badge variant="secondary" className="text-xs bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400">
              {backlogTasks.length}
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCreateTaskOpen(true)}
              className="h-7 w-7 p-0 ml-auto"
              title="Nueva tarea"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          
          <ScrollArea className="flex-1">
            <Droppable droppableId="__unassigned__" direction="vertical">
              {(provided, snapshot) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`p-3 min-h-[200px] ${snapshot.isDraggingOver ? 'bg-accent/50' : ''}`}
                >
                  {backlogTasks.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-sm">
                      Sin tareas pendientes
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {backlogTasks.map((task, index) => (
                        <Draggable key={task.id} draggableId={task.id} index={index}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              className={`group rounded-md bg-card border p-3 cursor-grab active:cursor-grabbing transition-all hover:border-primary/50 ${
                                snapshot.isDragging ? 'shadow-lg ring-2 ring-primary/50' : ''
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-medium text-sm flex-1">{task.title}</div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingTask(task);
                                  }}
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              </div>
                              {task.description && (
                                <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                  {task.description}
                                </div>
                              )}
                            </div>
                          )}
                        </Draggable>
                      ))}
                    </div>
                  )}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </ScrollArea>
        </div>

        {/* Main content */}
        <div className="flex-1 p-6 space-y-6 overflow-auto">
          <header className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold">Agent Workflow</h1>
              <p className="text-sm text-muted-foreground">Arrastra tareas del backlog a los agentes</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex gap-1">
                <Button 
                  variant={filter === 'today' ? 'default' : 'outline'} 
                  size="sm"
                  onClick={() => setFilter('today')}
                >
                  Hoy
                </Button>
                <Button 
                  variant={filter === 'week' ? 'default' : 'outline'} 
                  size="sm"
                  onClick={() => setFilter('week')}
                >
                  Semana
                </Button>
                <Button 
                  variant={filter === 'all' ? 'default' : 'outline'} 
                  size="sm"
                  onClick={() => setFilter('all')}
                >
                  Todo
                </Button>
              </div>
              <Button 
                variant="ghost" 
                size="sm"
                onClick={handleRefresh}
                disabled={isLoading}
              >
                <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {agents.map((agent) => {
              const agentTasks = tasksByAgent[agent.id] || [];
              return (
                <AgentSwimlane
                  key={agent.id}
                  agent={agent}
                  tasks={agentTasks}
                  onAgentClick={() => setSelectedAgentId(agent.id)}
                />
              );
            })}
          </div>

          {agents.length === 0 && !isLoading && (
            <div className="text-center py-12 text-muted-foreground">
              <p>No hay agentes configurados.</p>
              <p className="text-sm mt-2">Configura agentes en OpenClaw para verlos aquí.</p>
            </div>
          )}
        </div>

        {/* Right panel - Calendar (collapsible, resizable) */}
        <div
          ref={calendarRef}
          className={cn(
            "border-l bg-background flex flex-col relative",
            !isResizing && "transition-all duration-300 ease-in-out"
          )}
          style={{ width: calendarOpen ? calendarWidth : 40 }}
        >
          {/* Resize handle */}
          {calendarOpen && (
            <div
              className={cn(
                "absolute top-0 left-0 w-1 h-full cursor-col-resize hover:bg-primary/20 transition-colors z-10",
                isResizing && "bg-primary/30"
              )}
              onMouseDown={handleResizeStart}
            />
          )}

          {/* Toggle button */}
          <div className={cn(
            "p-2 border-b",
            calendarOpen ? "flex items-center justify-between" : "flex flex-col items-center gap-1"
          )}>
            {calendarOpen ? (
              <div className="flex items-center gap-2 px-2">
                <Calendar className="h-4 w-4 text-orange-500" />
                <span className="font-medium text-sm">Calendario</span>
              </div>
            ) : (
              <Calendar className="h-4 w-4 text-orange-500" />
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleCalendar}
              className="h-8 w-8 p-0"
            >
              {calendarOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </Button>
          </div>

          {/* Calendar content */}
          {calendarOpen && (
            <div className="flex-1 p-2 overflow-hidden">
              <UnifiedCalendar onDateClick={handleCalendarDateClick} />
            </div>
          )}
        </div>

        {/* Agent details panel (overlay) */}
        <AgentPanel 
          agentId={selectedAgentId} 
          onClose={() => setSelectedAgentId(null)} 
        />

        {/* Create task dialog */}
        <CreateTaskDialog
          open={createTaskOpen}
          onOpenChange={(open) => {
            if (!open) {
              setInitialDate(undefined);
              setInitialTime(undefined);
            }
            setCreateTaskOpen(open);
          }}
          onTaskCreated={() => {
            refreshSources();
            fetchTasks();
          }}
          initialDate={initialDate}
          initialTime={initialTime}
        />

        {/* Edit task dialog */}
        <CreateTaskDialog
          open={!!editingTask}
          onOpenChange={(open) => !open && setEditingTask(null)}
          editTask={editingTask ? {
            id: editingTask.id,
            title: editingTask.title,
            description: editingTask.description || undefined,
            sourceInstanceId: 'app_tasks',
            sourceType: 'app',
            sourceUrl: '',
            start: new Date().toISOString(),
            isAllDay: true,
            color: '#3b82f6',
            metadata: {
              type: 'app' as const,
              state: editingTask.state as 'backlog' | 'scheduled' | 'completed',
              scheduledDate: editingTask.scheduledDate || undefined,
              scheduledTime: editingTask.scheduledTime || undefined,
              isComplete: editingTask.isComplete,
              createdAt: editingTask.createdAt 
                ? (typeof editingTask.createdAt === 'string' ? editingTask.createdAt : editingTask.createdAt.toISOString())
                : new Date().toISOString(),
            },
          } : undefined}
          onTaskUpdated={() => {
            refreshSources();
            fetchTasks();
            setEditingTask(null);
          }}
        />
      </div>
    </DragDropContext>
  );
}
