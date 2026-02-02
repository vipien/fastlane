'use client';

import { useEffect } from 'react';
import { DragDropContext, DropResult } from '@hello-pangea/dnd';
import { Button } from '@/components/ui/button';
import { LayoutList, RefreshCw } from 'lucide-react';
import { AgentSwimlane } from '@/components/agent-workflow/AgentSwimlane';
import { AgentPanel } from '@/components/agent-workflow/AgentPanel';
import { BacklogDrawer } from '@/components/agent-workflow/BacklogDrawer';
import { useAgentWorkflowStore } from '@/stores/agent-workflow-store';

export default function AgentWorkflowPage() {
  const {
    agents,
    tasksByAgent,
    filter,
    setFilter,
    selectedAgentId,
    setSelectedAgentId,
    backlogOpen,
    setBacklogOpen,
    isLoading,
    fetchAgents,
    fetchTasks,
    fetchLogs,
    fetchBacklog,
    moveTaskToAgent,
  } = useAgentWorkflowStore();

  // Initial data fetch
  useEffect(() => {
    fetchAgents();
    fetchTasks();
    fetchBacklog();
  }, [fetchAgents, fetchTasks, fetchBacklog]);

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

    // Extract agent IDs from droppable IDs
    const fromAgentId = source.droppableId === '__unassigned__' ? null : source.droppableId;
    const toAgentId = destination.droppableId === '__unassigned__' ? null : destination.droppableId;

    moveTaskToAgent(draggableId, fromAgentId, toAgentId);
  };

  // Refresh data
  const handleRefresh = () => {
    fetchAgents();
    fetchTasks();
    if (selectedAgentId) fetchLogs(selectedAgentId);
  };

  // Build agent list with unassigned
  const agentList = [
    ...agents,
    { id: '__unassigned__', name: 'Sin Asignar', status: 'idle' as const, taskCount: (tasksByAgent['__unassigned__'] || []).length },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Agent Workflow</h1>
          <p className="text-sm text-slate-400">Swimlanes por agente • Arrastra tareas entre agentes</p>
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
            variant="outline" 
            size="sm"
            onClick={() => setBacklogOpen(!backlogOpen)}
          >
            <LayoutList className="h-4 w-4 mr-1" />
            Backlog
          </Button>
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

      {/* Swimlanes */}
      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="space-y-4">
          {agentList.map((agent) => {
            const agentTasks = tasksByAgent[agent.id] || [];
            return (
              <AgentSwimlane
                key={agent.id}
                agent={agent}
                tasks={agentTasks}
                onAgentClick={() => setSelectedAgentId(agent.id === '__unassigned__' ? null : agent.id)}
              />
            );
          })}
        </div>
      </DragDropContext>

      {/* Empty state */}
      {agents.length === 0 && !isLoading && (
        <div className="text-center py-12 text-slate-400">
          <p>No hay agentes configurados.</p>
          <p className="text-sm mt-2">Configura agentes en OpenClaw para verlos aquí.</p>
        </div>
      )}

      {/* Side panels */}
      <AgentPanel 
        agentId={selectedAgentId} 
        onClose={() => setSelectedAgentId(null)} 
      />
      
      <BacklogDrawer 
        open={backlogOpen} 
        onClose={() => setBacklogOpen(false)} 
      />
    </div>
  );
}
