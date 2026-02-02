'use client';

import { useEffect, useState, useLayoutEffect } from 'react';
import { DragDropContext, DropResult } from '@hello-pangea/dnd';
import { Button } from '@/components/ui/button';
import { RefreshCw, Plus } from 'lucide-react';
import { AgentSwimlane } from '@/components/agent-workflow/AgentSwimlane';
import { AgentPanel } from '@/components/agent-workflow/AgentPanel';
import { UnscheduledPanel } from '@/components/unscheduled/UnscheduledPanel';
import { CreateTaskDialog } from '@/components/tasks/CreateTaskDialog';
import { useAgentWorkflowStore } from '@/stores/agent-workflow-store';
import { useCalendarStore } from '@/stores/calendar-store';

export default function AgentWorkflowPage() {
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
  const { refreshSources } = useCalendarStore();

  // Force dark mode on html element (for portals like modals)
  useLayoutEffect(() => {
    document.documentElement.classList.add('dark');
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, []);

  // Initial data fetch + polling
  useEffect(() => {
    fetchAgents();
    fetchTasks();
    
    // Poll every 5 seconds
    const interval = setInterval(() => {
      fetchAgents();
      fetchTasks();
    }, 5000);
    
    return () => clearInterval(interval);
  }, [fetchAgents, fetchTasks]);

  // Fetch logs when agent selected
  useEffect(() => {
    if (selectedAgentId) {
      fetchLogs(selectedAgentId);
    }
  }, [selectedAgentId, fetchLogs]);

  // Handle drag end
  const handleDragEnd = (result: DropResult) => {
    const { draggableId, source, destination } = result;

    if (!destination) return;
    if (source.droppableId === destination.droppableId) return;

    const fromAgentId = source.droppableId;
    const toAgentId = destination.droppableId;

    moveTaskToAgent(draggableId, fromAgentId, toAgentId);
  };

  // Refresh data
  const handleRefresh = () => {
    fetchAgents();
    fetchTasks();
    if (selectedAgentId) fetchLogs(selectedAgentId);
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground">
        {/* Left panel - Backlog */}
        <UnscheduledPanel />

        {/* Main content */}
        <div className="flex-1 p-6 space-y-6 overflow-auto">
          {/* Header */}
          <header className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold">Agent Workflow</h1>
              <p className="text-sm text-muted-foreground">Swimlanes por agente • Arrastra tareas entre agentes</p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCreateTaskOpen(true)}
              >
                <Plus className="h-4 w-4 mr-1" />
                Nueva tarea
              </Button>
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

          {/* Swimlanes - Grid responsive: 3 cols on xl, 2 on lg, 1 on smaller */}
          <DragDropContext onDragEnd={handleDragEnd}>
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
          </DragDropContext>

          {/* Empty state */}
          {agents.length === 0 && !isLoading && (
            <div className="text-center py-12 text-muted-foreground">
              <p>No hay agentes configurados.</p>
              <p className="text-sm mt-2">Configura agentes en OpenClaw para verlos aquí.</p>
            </div>
          )}
        </div>

        {/* Right panel - Agent details */}
        <AgentPanel 
          agentId={selectedAgentId} 
          onClose={() => setSelectedAgentId(null)} 
        />

        {/* Create task dialog */}
        <CreateTaskDialog
          open={createTaskOpen}
          onOpenChange={setCreateTaskOpen}
          onTaskCreated={refreshSources}
        />
    </div>
  );
}
