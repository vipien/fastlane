'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, RefreshCw, Send, User, Pause, Play, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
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
  const agentTasks = agentId ? (tasksByAgent[agentId] || []) : [];

  // Logs state (separate from store for better control)
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [paused, setPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Fetch logs
  const fetchLogs = useCallback(async () => {
    if (!agentId || paused) return;
    try {
      setLogsLoading(true);
      const res = await fetch(`/api/agents/${agentId}/logs?limit=200`);
      if (res.ok) {
        const data = await res.json();
        // API returns newest first; reverse for display (oldest at top)
        setLogs([...(data || [])].reverse());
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

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  // Detect manual scroll to disable auto-scroll
  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
    setAutoScroll(atBottom);
  }, []);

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
              
              <div 
                ref={scrollRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto space-y-1 font-mono text-xs"
              >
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
                <div ref={bottomRef} />
              </div>

              {!autoScroll && logs.length > 0 && (
                <div className="pt-2 text-center shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setAutoScroll(true);
                      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    ↓ Ir al final
                  </Button>
                </div>
              )}
            </TabsContent>

            {/* Tasks tab */}
            <TabsContent value="tasks" className="flex-1 px-4 pb-4 overflow-auto">
              {agentTasks.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-8">
                  Sin tareas asignadas
                </div>
              ) : (
                <div className="space-y-2">
                  {agentTasks.map((task) => (
                    <div 
                      key={task.id}
                      className="p-3 rounded-md bg-muted/50 border"
                    >
                      <div className="font-medium text-sm">{task.title}</div>
                      {task.description && (
                        <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {task.description}
                        </div>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        {task.boardName && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-muted">
                            {task.boardName}
                          </span>
                        )}
                        {task.columnName && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-primary/20 text-primary">
                            {task.columnName}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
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
