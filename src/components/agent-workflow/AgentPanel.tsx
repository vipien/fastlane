'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, RefreshCw, Send, User, Pause, Play, Trash2, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Droppable, Draggable } from '@hello-pangea/dnd';
import { useAgentWorkflowStore } from '@/stores/agent-workflow-store';

interface AgentPanelProps {
  agentId: string | null;
  onClose: () => void;
}

interface AgentLog {
  at: string;
  role: 'user' | 'assistant';
  message: string;
  level: 'info' | 'debug' | 'error';
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function AgentPanel({ agentId, onClose }: AgentPanelProps) {
  const { agents, tasksByAgent } = useAgentWorkflowStore();
  
  const agent = agents.find(a => a.id === agentId);
  const allAgentTasks = agentId ? (tasksByAgent[agentId] || []).filter((t) => t.taskType === 'task') : [];
  // In the Tasks tab: show assigned but NOT in-progress tasks
  const agentTasks = allAgentTasks.filter(t => !t.inProgress);
  const inProgressTasks = allAgentTasks.filter(t => t.inProgress);

  // Logs state (separate from store for better control)
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [paused, setPaused] = useState(false);

  // Fetch logs
  const fetchLogs = useCallback(async () => {
    if (!agentId || paused) return;
    try {
      setLogsLoading(true);
      const res = await fetch(`/api/agents/${agentId}/logs?limit=200`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        // API returns newest first - keep that order (newest at top)
        setLogs(data || []);
      }
    } catch (err) {
      console.error('Error fetching logs:', err);
    } finally {
      setLogsLoading(false);
    }
  }, [agentId, paused]);

  // Initial fetch and polling
  useEffect(() => {
    if (agentId) {
      fetchLogs();
      const interval = setInterval(fetchLogs, 3000);
      return () => clearInterval(interval);
    }
  }, [agentId, fetchLogs]);

  // No auto-scroll needed - newest logs are at top

  const handleClear = () => setLogs([]);
  const togglePause = () => setPaused((p) => !p);

  return (
    <AnimatePresence>
      {agentId && (
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="fixed right-0 top-0 h-full w-[420px] bg-card border-l z-50 shadow-xl flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b shrink-0">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-lg font-medium text-white">
                {agent?.name.charAt(0).toUpperCase() || <User className="h-5 w-5" />}
              </div>
              <div>
                <h2 className="font-semibold">{agent?.name || agentId}</h2>
                <div className="text-xs text-muted-foreground">
                  {agent?.status === 'busy' && '🟡 Busy'}
                  {agent?.status === 'idle' && '🟢 Idle'}
                  {agent?.status === 'offline' && '⚫ Offline'}
                  {agent?.model && <span className="ml-2">• {agent.model.split('/').pop()}</span>}
                </div>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="logs" className="flex-1 flex flex-col min-h-0">
            <TabsList className="mx-4 mt-4 shrink-0">
              <TabsTrigger value="logs">Logs</TabsTrigger>
              <TabsTrigger value="tasks">Tareas ({agentTasks.length})</TabsTrigger>
              <TabsTrigger value="active">Activas ({inProgressTasks.length})</TabsTrigger>
              <TabsTrigger value="actions">Acciones</TabsTrigger>
            </TabsList>

            {/* Logs tab */}
            <TabsContent value="logs" className="flex-1 flex flex-col px-4 pb-4 min-h-0">
              <div className="flex items-center justify-between mb-2 shrink-0">
                <span className="text-xs text-muted-foreground">
                  {logsLoading ? 'Cargando...' : `${logs.length} entradas`}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant={paused ? 'default' : 'outline'}
                    size="sm"
                    onClick={togglePause}
                    className="h-7 px-2"
                  >
                    {paused ? <Play className="h-3 w-3 mr-1" /> : <Pause className="h-3 w-3 mr-1" />}
                    {paused ? 'Resume' : 'Pause'}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={handleClear} className="h-7 px-2">
                    <Trash2 className="h-3 w-3" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={fetchLogs} className="h-7 px-2">
                    <RefreshCw className={`h-3 w-3 ${logsLoading ? 'animate-spin' : ''}`} />
                  </Button>
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto pr-4">
                <div className="space-y-1 font-mono text-xs">
                  {logs.length === 0 ? (
                    <div className="text-sm text-muted-foreground text-center py-8">
                      No hay logs disponibles
                    </div>
                  ) : (
                    logs.map((log, i) => (
                      <div
                        key={`${log.at}-${i}`}
                        className="flex gap-2 items-start py-1 border-b border-border/50 last:border-b-0"
                      >
                        <span className="text-muted-foreground shrink-0 w-16">
                          {formatTime(log.at)}
                        </span>
                        <Badge
                          variant={log.role === 'assistant' ? 'default' : 'secondary'}
                          className="shrink-0 text-[10px] px-1.5"
                        >
                          {log.role === 'assistant' ? 'AI' : 'USR'}
                        </Badge>
                        <span className={`whitespace-pre-wrap break-words ${log.level === 'error' ? 'text-destructive' : ''}`}>
                          {log.message}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </TabsContent>

            {/* Tasks tab */}
            <TabsContent value="tasks" className="flex-1 px-4 pb-4 overflow-auto">
              {agentTasks.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-8">
                  Sin tareas asignadas
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Arrastra para ordenar la prioridad (arriba = más importante).
                  </p>
                  <Droppable droppableId={`agent-panel:${agentId}`} direction="vertical">
                    {(provided) => (
                      <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-2">
                        {agentTasks.map((task, index) => (
                          <Draggable key={`panel:${task.id}`} draggableId={`panel:${task.id}`} index={index}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                className={`p-3 rounded-md bg-muted/50 border flex items-start gap-2 ${
                                  snapshot.isDragging ? 'shadow-lg ring-2 ring-primary/50' : ''
                                }`}
                              >
                                <div
                                  {...provided.dragHandleProps}
                                  className="mt-0.5 text-muted-foreground cursor-grab"
                                >
                                  <GripVertical className="h-4 w-4" />
                                </div>
                                <div className="flex-1">
                                  <div className="font-medium text-sm">{task.title}</div>
                                  {task.description && (
                                    <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                      {task.description}
                                    </div>
                                  )}
                                  <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                                    {task.state}
                                  </div>
                                </div>
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </div>
              )}
            </TabsContent>

            {/* Active tasks tab */}
            <TabsContent value="active" className="flex-1 px-4 pb-4 overflow-auto">
              {inProgressTasks.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-8">
                  Sin tareas activas
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Tareas que el agente está trabajando activamente.
                  </p>
                  <div className="space-y-2">
                    {inProgressTasks.map((task) => (
                      <div
                        key={`active:${task.id}`}
                        className="p-3 rounded-md bg-green-500/10 border border-green-500/30 flex items-start gap-2"
                      >
                        <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse mt-1.5" />
                        <div className="flex-1">
                          <div className="font-medium text-sm">{task.title}</div>
                          {task.description && (
                            <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                              {task.description}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </TabsContent>

            {/* Actions tab */}
            <TabsContent value="actions" className="flex-1 px-4 pb-4">
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground mb-4">
                  Envía comandos o instrucciones al agente.
                </p>
                <Button 
                  variant="outline" 
                  className="w-full justify-start"
                  disabled
                >
                  <Send className="h-4 w-4 mr-2" />
                  Enviar mensaje
                  <span className="ml-auto text-xs text-muted-foreground">Próximamente</span>
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full justify-start text-yellow-500 border-yellow-500/30 hover:bg-yellow-500/10"
                  disabled
                >
                  Pausar agente
                  <span className="ml-auto text-xs text-muted-foreground">Próximamente</span>
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full justify-start text-destructive border-destructive/30 hover:bg-destructive/10"
                  disabled
                >
                  Reiniciar sesión
                  <span className="ml-auto text-xs text-muted-foreground">Próximamente</span>
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
