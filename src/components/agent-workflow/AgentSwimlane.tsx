'use client';

import { Droppable, Draggable } from '@hello-pangea/dnd';
import { ChevronRight } from 'lucide-react';
import { AgentStatusIndicator } from './AgentStatusIndicator';
import type { WorkflowTask, AgentInfo } from '@/stores/agent-workflow-store';

interface AgentSwimlaneProps {
  agent: AgentInfo;
  tasks: WorkflowTask[];
  onAgentClick?: () => void;
}

export function AgentSwimlane({ agent, tasks, onAgentClick }: AgentSwimlaneProps) {
  const isUnassigned = agent.id === '__unassigned__';

  return (
    <div className="rounded-lg border bg-card p-4 flex flex-col h-fit">
      {/* Agent header */}
      <div 
        className="flex items-center gap-3 mb-3 cursor-pointer hover:opacity-80 transition-opacity"
        onClick={onAgentClick}
      >
        <div className={`h-10 w-10 rounded-full ${isUnassigned ? 'bg-muted' : 'bg-gradient-to-br from-blue-500 to-purple-600'} flex items-center justify-center text-sm font-medium text-primary-foreground`}>
          {agent.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate">{agent.name}</div>
          <div className="text-xs text-muted-foreground">
            {tasks.length} tarea{tasks.length !== 1 ? 's' : ''}
          </div>
        </div>
        {!isUnassigned && <AgentStatusIndicator status={agent.status} />}
        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
      </div>

      {/* Tasks dropzone - vertical list */}
      <Droppable droppableId={agent.id} direction="vertical">
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`flex flex-col gap-2 min-h-[60px] rounded-md transition-colors ${
              snapshot.isDraggingOver ? 'bg-accent/50' : ''
            }`}
          >
            {tasks.length === 0 ? (
              <div className="flex items-center justify-center text-muted-foreground text-xs py-4 border-2 border-dashed border-border rounded-md">
                {isUnassigned ? 'Arrastra aquí' : 'Sin tareas'}
              </div>
            ) : (
              tasks.slice(0, 5).map((task, index) => (
                <Draggable key={task.id} draggableId={task.id} index={index}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      className={`rounded-md bg-background border p-2 text-xs cursor-grab active:cursor-grabbing transition-all hover:border-primary/50 ${
                        snapshot.isDragging ? 'shadow-lg ring-2 ring-primary/50' : ''
                      }`}
                    >
                      <div className="font-medium truncate">{task.title}</div>
                      {task.boardName && (
                        <div className="flex items-center gap-1 mt-1">
                          <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px]">
                            {task.boardName}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </Draggable>
              ))
            )}
            {tasks.length > 5 && (
              <div className="text-xs text-muted-foreground text-center py-1">
                +{tasks.length - 5} más
              </div>
            )}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
}
