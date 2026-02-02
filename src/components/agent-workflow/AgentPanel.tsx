'use client';

import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, RefreshCw, Send, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAgentWorkflowStore } from '@/stores/agent-workflow-store';

interface AgentPanelProps {
  agentId: string | null;
  onClose: () => void;
}

export function AgentPanel({ agentId, onClose }: AgentPanelProps) {
  const { agents, tasksByAgent, logs, fetchLogs } = useAgentWorkflowStore();
  
  const agent = agents.find(a => a.id === agentId);
  const agentTasks = agentId ? (tasksByAgent[agentId] || []) : [];

  // Refresh logs when panel opens
  useEffect(() => {
    if (agentId) {
      fetchLogs(agentId);
    }
  }, [agentId, fetchLogs]);

  return (
    <AnimatePresence>
      {agentId && (
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="fixed right-0 top-0 h-full w-96 bg-slate-900 border-l border-slate-700 z-50 shadow-xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-slate-700">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-lg font-medium">
                {agent?.name.charAt(0).toUpperCase() || <User className="h-5 w-5" />}
              </div>
              <div>
                <h2 className="font-semibold">{agent?.name || agentId}</h2>
                <div className="text-xs text-slate-400">
                  {agent?.status === 'busy' && '🟡 Trabajando'}
                  {agent?.status === 'idle' && '🟢 Disponible'}
                  {agent?.status === 'offline' && '⚫ Offline'}
                </div>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="logs" className="flex-1 flex flex-col">
            <TabsList className="mx-4 mt-4 bg-slate-800">
              <TabsTrigger value="logs">Logs</TabsTrigger>
              <TabsTrigger value="tasks">Tareas ({agentTasks.length})</TabsTrigger>
              <TabsTrigger value="actions">Acciones</TabsTrigger>
            </TabsList>

            {/* Logs tab */}
            <TabsContent value="logs" className="flex-1 px-4 pb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-slate-400">Actividad reciente</span>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => fetchLogs(agentId)}
                  className="h-6 px-2"
                >
                  <RefreshCw className="h-3 w-3" />
                </Button>
              </div>
              <ScrollArea className="h-[calc(100vh-220px)]">
                {logs.length === 0 ? (
                  <div className="text-sm text-slate-500 text-center py-8">
                    No hay logs recientes
                  </div>
                ) : (
                  <div className="space-y-2">
                    {logs.map((log) => (
                      <div 
                        key={log.id} 
                        className={`text-xs p-2 rounded ${
                          log.type === 'session' ? 'bg-slate-800' : 'bg-slate-800/50'
                        }`}
                      >
                        <div className="text-slate-500 text-[10px] mb-1">
                          {new Date(log.timestamp).toLocaleTimeString('es-ES')}
                          {log.taskTitle && (
                            <span className="ml-2 text-slate-400">• {log.taskTitle}</span>
                          )}
                        </div>
                        <div className="text-slate-300 whitespace-pre-wrap break-words">
                          {log.message}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            {/* Tasks tab */}
            <TabsContent value="tasks" className="flex-1 px-4 pb-4">
              <ScrollArea className="h-[calc(100vh-220px)]">
                {agentTasks.length === 0 ? (
                  <div className="text-sm text-slate-500 text-center py-8">
                    Sin tareas asignadas
                  </div>
                ) : (
                  <div className="space-y-2">
                    {agentTasks.map((task) => (
                      <div 
                        key={task.id}
                        className="p-3 rounded-md bg-slate-800 border border-slate-700"
                      >
                        <div className="font-medium text-sm">{task.title}</div>
                        {task.description && (
                          <div className="text-xs text-slate-400 mt-1 line-clamp-2">
                            {task.description}
                          </div>
                        )}
                        <div className="flex items-center gap-2 mt-2">
                          {task.boardName && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-slate-700">
                              {task.boardName}
                            </span>
                          )}
                          {task.columnName && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-blue-900/50 text-blue-300">
                              {task.columnName}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            {/* Actions tab */}
            <TabsContent value="actions" className="flex-1 px-4 pb-4">
              <div className="space-y-3">
                <p className="text-xs text-slate-400 mb-4">
                  Envía comandos o instrucciones al agente.
                </p>
                <Button 
                  variant="outline" 
                  className="w-full justify-start"
                  disabled
                >
                  <Send className="h-4 w-4 mr-2" />
                  Enviar mensaje
                  <span className="ml-auto text-xs text-slate-500">Próximamente</span>
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full justify-start text-yellow-400 border-yellow-400/30 hover:bg-yellow-400/10"
                  disabled
                >
                  Pausar agente
                  <span className="ml-auto text-xs text-slate-500">Próximamente</span>
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full justify-start text-red-400 border-red-400/30 hover:bg-red-400/10"
                  disabled
                >
                  Reiniciar sesión
                  <span className="ml-auto text-xs text-slate-500">Próximamente</span>
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
