'use client';

import { Droppable, Draggable } from '@hello-pangea/dnd';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { AgentStatusIndicator } from './AgentStatusIndicator';
import type { WorkflowTask, AgentInfo } from '@/stores/agent-workflow-store';

interface AgentSwimlaneProps {
  agent: AgentInfo;
  tasks: WorkflowTask[];
  onAgentClick?: () => void;
}

function formatRelative(iso?: string): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t) || t === 0) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 48) return `${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  return `${diffD}d`;
}

function formatTokens(tokens?: number): string {
  if (typeof tokens !== 'number') return '—';
  if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(1)}M`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}K`;
  return tokens.toString();
}

export function AgentSwimlane({ agent, tasks, onAgentClick }: AgentSwimlaneProps) {
  return (
    <div className="rounded-lg border bg-card p-4 flex flex-col h-fit">
      {/* Agent header */}
      <div 
        className="flex items-center gap-3 mb-3 cursor-pointer hover:opacity-80 transition-opacity"
        onClick={onAgentClick}
      >
        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-sm font-medium text-white shrink-0">
          {agent.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{agent.name}</span>
            <AgentStatusIndicator status={agent.status} />
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{tasks.length} tarea{tasks.length !== 1 ? 's' : ''}</span>
            {tasks.filter(t => t.inProgress).length > 0 && (
              <>
                <span>•</span>
                <span className="text-green-600 dark:text-green-400">
                  {tasks.filter(t => t.inProgress).length} activa{tasks.filter(t => t.inProgress).length !== 1 ? 's' : ''}
                </span>
              </>
            )}
            <span>•</span>
            <span>{formatRelative(agent.lastSeen)}</span>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
      </div>

      {/* Model & tokens */}
      <div className="flex items-center gap-2 mb-3 text-xs">
        {agent.model && (
          <Badge variant="outline" className="font-mono text-[10px] truncate max-w-[120px]">
            {agent.model.split('/').pop()}
          </Badge>
        )}
        {agent.totalTokens !== undefined && (
          <Badge variant="secondary" className="text-[10px]">
            {formatTokens(agent.totalTokens)} tok
          </Badge>
        )}
      </div>

      {/* Tasks dropzone - show only in-progress tasks */}
      <Droppable droppableId={agent.id} direction="vertical">
        {(provided, snapshot) => {
          const inProgressTasks = tasks.filter(t => t.inProgress);
          const currentTask = inProgressTasks[0];
          return (
            <div
              ref={provided.innerRef}
              {...provided.droppableProps}
              className={`flex flex-col gap-2 min-h-[60px] rounded-md transition-colors ${
                snapshot.isDraggingOver ? 'bg-accent/50' : ''
              }`}
            >
              {!currentTask ? (
                <div className="flex items-center justify-center text-muted-foreground text-xs py-4 border-2 border-dashed border-border rounded-md">
                  Sin tareas activas
                </div>
              ) : (
                <Draggable key={`swimlane:${currentTask.id}`} draggableId={`swimlane:${currentTask.id}`} index={0}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      className={`rounded-md bg-background border p-2 text-xs cursor-grab active:cursor-grabbing transition-all hover:border-primary/50 ${
                        snapshot.isDragging ? 'shadow-lg ring-2 ring-primary/50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                        <div className="font-medium truncate">{currentTask.title}</div>
                      </div>
                      {inProgressTasks.length > 1 && (
                        <div className="text-[10px] text-muted-foreground mt-1">
                          +{inProgressTasks.length - 1} más activas
                        </div>
                      )}
                    </div>
                  )}
                </Draggable>
              )}
              {provided.placeholder}
            </div>
          );
        }}
      </Droppable>
    </div>
  );
}
