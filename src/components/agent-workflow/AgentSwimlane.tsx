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
    <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-4">
      {/* Agent header */}
      <div 
        className="flex items-center gap-3 mb-3 cursor-pointer hover:opacity-80 transition-opacity"
        onClick={onAgentClick}
      >
        <div className={`h-8 w-8 rounded-full ${isUnassigned ? 'bg-slate-600' : 'bg-gradient-to-br from-blue-500 to-purple-600'} flex items-center justify-center text-sm font-medium`}>
          {agent.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1">
          <div className="text-sm font-medium">{agent.name}</div>
          <div className="text-xs text-slate-400">
            {tasks.length} tarea{tasks.length !== 1 ? 's' : ''}
          </div>
        </div>
        {!isUnassigned && <AgentStatusIndicator status={agent.status} />}
        <ChevronRight className="h-4 w-4 text-slate-500" />
      </div>

      {/* Tasks dropzone */}
      <Droppable droppableId={agent.id} direction="horizontal">
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`flex gap-3 min-h-[80px] overflow-x-auto pb-2 rounded-md transition-colors ${
              snapshot.isDraggingOver ? 'bg-slate-700/50' : ''
            }`}
          >
            {tasks.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
                {isUnassigned ? 'Arrastra tareas aquí para desasignar' : 'Sin tareas asignadas'}
              </div>
            ) : (
              tasks.map((task, index) => (
                <Draggable key={task.id} draggableId={task.id} index={index}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      className={`min-w-[200px] max-w-[280px] rounded-md bg-slate-900 border border-slate-700 p-3 text-sm cursor-grab active:cursor-grabbing transition-all hover:scale-[1.02] ${
                        snapshot.isDragging ? 'shadow-lg ring-2 ring-blue-500/50' : ''
                      }`}
                    >
                      <div className="font-medium truncate">{task.title}</div>
                      {task.description && (
                        <div className="text-xs text-slate-400 mt-1 line-clamp-2">
                          {task.description}
                        </div>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        {task.boardName && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">
                            {task.boardName}
                          </span>
                        )}
                        {task.columnName && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-blue-900/50 text-blue-300">
                            {task.columnName}
                          </span>
                        )}
                        {task.source !== 'native' && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-purple-900/50 text-purple-300">
                            {task.source}
                          </span>
                        )}
                      </div>
                      {task.failedAt && (
                        <div className="text-xs text-red-400 mt-2 flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                          Error: {task.lastError?.slice(0, 50)}...
                        </div>
                      )}
                    </div>
                  )}
                </Draggable>
              ))
            )}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
}
