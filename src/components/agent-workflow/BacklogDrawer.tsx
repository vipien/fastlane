'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Draggable, Droppable } from '@hello-pangea/dnd';
import { GripHorizontal, X, RefreshCw, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAgentWorkflowStore } from '@/stores/agent-workflow-store';

interface BacklogDrawerProps {
  open: boolean;
  onClose: () => void;
}

interface SourceItem {
  id: string;
  title: string;
  source: string;
  color?: string;
  url?: string;
}

export function BacklogDrawer({ open, onClose }: BacklogDrawerProps) {
  const { backlogItems, fetchBacklog } = useAgentWorkflowStore();
  const [trelloItems, setTrelloItems] = useState<SourceItem[]>([]);
  const [slackItems, setSlackItems] = useState<SourceItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Fetch external sources
  useEffect(() => {
    if (open) {
      fetchBacklog();
      fetchExternalSources();
    }
  }, [open, fetchBacklog]);

  const fetchExternalSources = async () => {
    setIsLoading(true);
    try {
      // Fetch Trello cards
      const trelloRes = await fetch('/api/trello/cards?limit=20');
      if (trelloRes.ok) {
        const data = await trelloRes.json();
        setTrelloItems((data.cards || []).map((card: { id: string; name: string; idBoard: string }) => ({
          id: `trello:${card.id}`,
          title: card.name,
          source: 'trello',
          url: `https://trello.com/c/${card.id}`,
        })));
      }
    } catch {
      // Trello not configured
    }

    try {
      // Fetch Slack items
      const slackRes = await fetch('/api/slack-items');
      if (slackRes.ok) {
        const data = await slackRes.json();
        setSlackItems((data.items || []).map((item: { id: string; text: string; permalink: string }) => ({
          id: `slack:${item.id}`,
          title: item.text?.slice(0, 100) || 'Slack item',
          source: 'slack',
          url: item.permalink,
        })));
      }
    } catch {
      // Slack not configured
    }
    setIsLoading(false);
  };

  // Group backlog items by source
  const nativeItems = backlogItems.filter(i => i.source === 'native');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 300 }}
          dragElastic={0.1}
          className="fixed bottom-0 left-0 right-0 h-80 bg-slate-900 border-t border-slate-700 z-40 rounded-t-xl shadow-xl"
        >
          {/* Drag handle */}
          <div className="flex justify-center py-2 cursor-grab active:cursor-grabbing">
            <GripHorizontal className="h-5 w-5 text-slate-600" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-4 pb-2">
            <div>
              <h2 className="font-semibold">Backlog</h2>
              <p className="text-xs text-slate-400">Arrastra items a un swimlane para asignarlos</p>
            </div>
            <div className="flex items-center gap-2">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={fetchExternalSources}
                disabled={isLoading}
              >
                <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              </Button>
              <Button variant="ghost" size="sm" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="native" className="px-4">
            <TabsList className="bg-slate-800">
              <TabsTrigger value="native">
                Tareas ({nativeItems.length})
              </TabsTrigger>
              <TabsTrigger value="trello">
                Trello ({trelloItems.length})
              </TabsTrigger>
              <TabsTrigger value="slack">
                Slack ({slackItems.length})
              </TabsTrigger>
            </TabsList>

            {/* Native tasks */}
            <TabsContent value="native" className="mt-2">
              <ScrollArea className="h-40">
                <Droppable droppableId="__backlog__" direction="horizontal">
                  {(provided) => (
                    <div 
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className="flex gap-2 pb-2"
                    >
                      {nativeItems.length === 0 ? (
                        <div className="text-sm text-slate-500 py-4">
                          No hay tareas sin asignar
                        </div>
                      ) : (
                        nativeItems.map((item, index) => (
                          <Draggable key={item.id} draggableId={item.id} index={index}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                className={`min-w-[180px] p-2 bg-slate-800 rounded border border-slate-700 text-sm cursor-grab ${
                                  snapshot.isDragging ? 'shadow-lg ring-2 ring-blue-500/50' : ''
                                }`}
                              >
                                <div className="truncate">{item.title}</div>
                              </div>
                            )}
                          </Draggable>
                        ))
                      )}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </ScrollArea>
            </TabsContent>

            {/* Trello cards */}
            <TabsContent value="trello" className="mt-2">
              <ScrollArea className="h-40">
                <div className="flex gap-2 pb-2">
                  {trelloItems.length === 0 ? (
                    <div className="text-sm text-slate-500 py-4">
                      {isLoading ? 'Cargando...' : 'No hay cards de Trello'}
                    </div>
                  ) : (
                    trelloItems.map((item) => (
                      <div
                        key={item.id}
                        className="min-w-[180px] p-2 bg-blue-900/30 rounded border border-blue-700/50 text-sm"
                      >
                        <div className="truncate">{item.title}</div>
                        {item.url && (
                          <a 
                            href={item.url} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-xs text-blue-400 hover:underline flex items-center gap-1 mt-1"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Ver en Trello
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            {/* Slack items */}
            <TabsContent value="slack" className="mt-2">
              <ScrollArea className="h-40">
                <div className="flex gap-2 pb-2">
                  {slackItems.length === 0 ? (
                    <div className="text-sm text-slate-500 py-4">
                      {isLoading ? 'Cargando...' : 'No hay items de Slack'}
                    </div>
                  ) : (
                    slackItems.map((item) => (
                      <div
                        key={item.id}
                        className="min-w-[180px] p-2 bg-purple-900/30 rounded border border-purple-700/50 text-sm"
                      >
                        <div className="truncate">{item.title}</div>
                        {item.url && (
                          <a 
                            href={item.url} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-xs text-purple-400 hover:underline flex items-center gap-1 mt-1"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Ver en Slack
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
