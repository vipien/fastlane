'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { GripHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface BacklogDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function BacklogDrawer({ open, onClose }: BacklogDrawerProps) {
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
          className="fixed bottom-0 left-0 right-0 h-80 bg-slate-900 border-t border-slate-700 z-40 rounded-t-xl"
        >
          <div className="flex justify-center py-2">
            <GripHorizontal className="h-5 w-5 text-slate-600" />
          </div>

          <div className="flex items-center justify-between px-4 pb-2">
            <h2 className="font-semibold">Backlog</h2>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <Tabs defaultValue="trello" className="px-4">
            <TabsList className="bg-slate-800">
              <TabsTrigger value="trello">Trello</TabsTrigger>
              <TabsTrigger value="slack">Slack</TabsTrigger>
              <TabsTrigger value="gcal">GCal</TabsTrigger>
            </TabsList>
            <TabsContent value="trello" className="mt-2">
              <div className="grid grid-cols-3 gap-2">
                {['Card 1', 'Card 2', 'Card 3'].map((c) => (
                  <div key={c} className="p-2 bg-slate-800 rounded text-sm">{c}</div>
                ))}
              </div>
            </TabsContent>
            <TabsContent value="slack">
              <div className="text-sm text-slate-400">Items de Slack</div>
            </TabsContent>
            <TabsContent value="gcal">
              <div className="text-sm text-slate-400">Eventos de GCal</div>
            </TabsContent>
          </Tabs>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
