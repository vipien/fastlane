'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { useCalendarStore } from '@/stores/calendar-store';
import { TaskCard } from '@/components/shared/TaskCard';
import { UnifiedCalendarItem, SourceType } from '@/types';
import { Trello, MessageSquare, Bug, Calendar, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ImportSourcesModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (items: UnifiedCalendarItem[]) => Promise<void>;
}

interface SourceConfig {
  id: string;
  sourceType: SourceType;
  displayName: string;
  color: string;
}

const SOURCE_ICONS: Record<string, React.ElementType> = {
  trello: Trello,
  slack: MessageSquare,
  jira: Bug,
  google_calendar: Calendar,
};

export function ImportSourcesModal({ open, onClose, onImport }: ImportSourcesModalProps) {
  const { sourceConfigs, unscheduledItems } = useCalendarStore();
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [isImporting, setIsImporting] = useState(false);

  // Filter sources that have importable items (not 'app' type)
  const importableSources = sourceConfigs.filter(
    (s) => s.sourceType !== 'app' && s.enabled
  );

  // Get items for selected source
  const sourceItems = selectedSourceId
    ? unscheduledItems.filter((item) => item.sourceInstanceId === selectedSourceId)
    : [];

  // Reset selection when source changes
  useEffect(() => {
    setSelectedItems(new Set());
  }, [selectedSourceId]);

  // Reset when modal closes
  useEffect(() => {
    if (!open) {
      setSelectedSourceId(null);
      setSelectedItems(new Set());
    }
  }, [open]);

  const toggleItem = (itemId: string) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedItems.size === sourceItems.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(sourceItems.map((i) => i.id)));
    }
  };

  const handleImport = async () => {
    const itemsToImport = sourceItems.filter((i) => selectedItems.has(i.id));
    if (itemsToImport.length === 0) return;

    setIsImporting(true);
    try {
      await onImport(itemsToImport);
      onClose();
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Importar desde Sources</DialogTitle>
        </DialogHeader>

        {/* Source buttons */}
        <div className="flex flex-wrap gap-2 pb-4 border-b">
          {importableSources.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay sources configurados. Configura Trello, Slack o Jira en Settings.
            </p>
          ) : (
            importableSources.map((source) => {
              const Icon = SOURCE_ICONS[source.sourceType] || Calendar;
              const itemCount = unscheduledItems.filter(
                (i) => i.sourceInstanceId === source.id
              ).length;
              const isSelected = selectedSourceId === source.id;

              return (
                <Button
                  key={source.id}
                  variant={isSelected ? 'default' : 'outline'}
                  className={cn(
                    'flex items-center gap-2 h-auto py-2 px-3',
                    isSelected && 'ring-2 ring-primary'
                  )}
                  onClick={() => setSelectedSourceId(source.id)}
                >
                  <Icon
                    className="h-4 w-4"
                    style={{ color: isSelected ? undefined : source.color }}
                  />
                  <div className="text-left">
                    <div className="text-sm font-medium">{source.displayName}</div>
                    <div className="text-xs text-muted-foreground">
                      {itemCount} disponibles
                    </div>
                  </div>
                </Button>
              );
            })
          )}
        </div>

        {/* Items list */}
        {selectedSourceId && (
          <>
            <div className="flex items-center justify-between py-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleAll}
                disabled={sourceItems.length === 0}
              >
                {selectedItems.size === sourceItems.length && sourceItems.length > 0
                  ? 'Deseleccionar todo'
                  : 'Seleccionar todo'}
              </Button>
              <Badge variant="secondary">
                {selectedItems.size} seleccionados
              </Badge>
            </div>

            <ScrollArea className="flex-1 min-h-[200px] max-h-[400px]">
              {sourceItems.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No hay items disponibles en este source
                </p>
              ) : (
                <div className="space-y-2 pr-4">
                  {sourceItems.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        'flex items-start gap-3 p-2 rounded-lg border transition-colors cursor-pointer',
                        selectedItems.has(item.id)
                          ? 'bg-primary/10 border-primary'
                          : 'hover:bg-muted/50'
                      )}
                      onClick={() => toggleItem(item.id)}
                    >
                      <Checkbox
                        checked={selectedItems.has(item.id)}
                        onCheckedChange={() => toggleItem(item.id)}
                        className="mt-1"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm truncate">
                          {item.title}
                        </div>
                        {item.description && (
                          <div className="text-xs text-muted-foreground line-clamp-2 mt-1">
                            {item.description}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            onClick={handleImport}
            disabled={selectedItems.size === 0 || isImporting}
          >
            {isImporting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Importar {selectedItems.size > 0 && `(${selectedItems.size})`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
