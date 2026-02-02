'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';

interface AgentPanelProps {
  agentId: string | null;
  onClose: () => void;
}

export function AgentPanel({ agentId, onClose }: AgentPanelProps) {
  return (
    <AnimatePresence>
      {agentId && (
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="fixed right-0 top-0 h-full w-96 bg-slate-900 border-l border-slate-700 z-50"
        >
          <div className="flex items-center justify-between p-4 border-b border-slate-700">
            <h2 className="font-semibold">Agente: {agentId}</h2>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <Tabs defaultValue="logs" className="p-4">
            <TabsList className="bg-slate-800">
              <TabsTrigger value="logs">Logs</TabsTrigger>
              <TabsTrigger value="tasks">Tasks</TabsTrigger>
              <TabsTrigger value="actions">Actions</TabsTrigger>
            </TabsList>
            <TabsContent value="logs">
              <ScrollArea className="h-[400px] mt-2">
                <pre className="text-xs text-slate-400 font-mono p-2 bg-slate-950 rounded">
                  [12:00] Iniciando tarea...{'\n'}
                  [12:01] Procesando...{'\n'}
                  [12:02] Completado.
                </pre>
              </ScrollArea>
            </TabsContent>
            <TabsContent value="tasks">
              <div className="text-sm text-slate-400 mt-2">Lista de tareas del agente</div>
            </TabsContent>
            <TabsContent value="actions">
              <div className="space-y-2 mt-2">
                <Button variant="outline" className="w-full">Pausar</Button>
                <Button variant="outline" className="w-full">Reiniciar</Button>
              </div>
            </TabsContent>
          </Tabs>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
