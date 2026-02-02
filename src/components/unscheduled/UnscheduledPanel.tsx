'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { useCalendarStore, useSortedUnscheduledItems } from '@/stores/calendar-store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EventModal } from '@/components/calendar/EventModal';
import { TaskCard } from '@/components/shared/TaskCard';
// SortDropdown removed - Priority system removed
import { SourceType, UnifiedCalendarItem } from '@/types';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Bookmark,
  Trello,
  Calendar,
  Inbox,
  Bug,
  GripVertical,
  ListTodo,
  Plus
} from 'lucide-react';
import { CreateTaskDialog } from '@/components/tasks/CreateTaskDialog';
import { ImportSourcesModal } from '@/components/unscheduled/ImportSourcesModal';
import { cn } from '@/lib/utils';

const MIN_PANEL_WIDTH = 200;
const MAX_PANEL_WIDTH = 500;
const DEFAULT_PANEL_WIDTH = 288; // w-72 = 18rem = 288px

export function UnscheduledPanel() {
  const [isOpen, setIsOpen] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const [collapsedSourceIds, setCollapsedSourceIds] = useState<Set<string>>(() => new Set());
  const [selectedEvent, setSelectedEvent] = useState<UnifiedCalendarItem | null>(null);
  const [panelWidth, setPanelWidth] = useState<number>(DEFAULT_PANEL_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const [editingTask, setEditingTask] = useState<UnifiedCalendarItem | null>(null);

  // Move-to-board dialog
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveTask, setMoveTask] = useState<UnifiedCalendarItem | null>(null);
  const [boards, setBoards] = useState<Array<{ id: string; name: string }>>([]);
  const [columns, setColumns] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<string>('');
  const [selectedColumnId, setSelectedColumnId] = useState<string>('');
  const [isMoving, setIsMoving] = useState(false);

  // Import from sources modal
  const [importOpen, setImportOpen] = useState(false);

  // Load saved width from localStorage after hydration
  useEffect(() => {
    const saved = localStorage.getItem('unscheduled-panel-width');
    if (saved) {
      setPanelWidth(parseInt(saved, 10));
    }
  }, []);
  const panelRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const { unscheduleItem, removeFromNext, sourceConfigs, toggleItemComplete, completeSlackItem, transitionJiraItem, refreshSources } = useCalendarStore();

  const openMoveDialog = async (item: UnifiedCalendarItem) => {
    setMoveTask(item);
    setMoveOpen(true);
    setSelectedBoardId('');
    setSelectedColumnId('');
    const res = await fetch('/api/boards');
    const data = await res.json();
    setBoards(data.boards || []);
  };

  useEffect(() => {
    if (!selectedBoardId) {
      setColumns([]);
      return;
    }
    const fetchColumns = async () => {
      const res = await fetch(`/api/boards/${selectedBoardId}/columns`);
      const data = await res.json();
      setColumns(data.columns || []);
    };
    fetchColumns();
  }, [selectedBoardId]);

  const handleMoveToBoard = async () => {
    if (!moveTask || !selectedBoardId || !selectedColumnId) return;
    setIsMoving(true);
    try {
      await fetch(`/api/boards/${selectedBoardId}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId: moveTask.id, columnId: selectedColumnId }),
      });
      setMoveOpen(false);
    } finally {
      setIsMoving(false);
    }
  };

  // Handle resize
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  useEffect(() => {
    if (!isResizing) return;

    // Add class to body for global cursor
    document.body.classList.add('resizing-panel');

    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = e.clientX;
      const clampedWidth = Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, newWidth));
      setPanelWidth(clampedWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.classList.remove('resizing-panel');
      // Save to localStorage
      localStorage.setItem('unscheduled-panel-width', panelWidth.toString());
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.classList.remove('resizing-panel');
    };
  }, [isResizing, panelWidth]);

  // Get sorted unscheduled items
  const allUnscheduledItems = useSortedUnscheduledItems();

  // Filter to only show native tasks (imported/created in Fastlane)
  const sortedUnscheduledItems = useMemo(() => {
    return allUnscheduledItems.filter((item) => item.sourceType === 'app');
  }, [allUnscheduledItems]);

  // Group items by source instance
  const groupedItems = useMemo(() => {
    const groups = new Map<string, typeof sortedUnscheduledItems>();
    for (const item of sortedUnscheduledItems) {
      const existing = groups.get(item.sourceInstanceId) || [];
      groups.set(item.sourceInstanceId, [...existing, item]);
    }
    return groups;
  }, [sortedUnscheduledItems]);

  const totalItems = sortedUnscheduledItems.length;

  // Import items from external sources
  const handleImportItems = async (items: UnifiedCalendarItem[]) => {
    for (const item of items) {
      // Create native task from external source item
      await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: item.title,
          description: item.description || '',
          state: 'unscheduled',
          // Store reference to original source
          source: item.sourceType,
          sourceId: item.id,
        }),
      });
    }
    // Refresh to show new items
    refreshSources();
  };

  // Track mouse position during FullCalendar drag or Next panel drag to show visual feedback
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // Check if a calendar event or next item is being dragged
      const isDraggingCalEvent = document.body.hasAttribute('data-dragging-calendar-event');
      const isDraggingNextItem = document.body.hasAttribute('data-dragging-next-item');

      if (!isDraggingCalEvent && !isDraggingNextItem) {
        if (isDragOver) setIsDragOver(false);
        return;
      }

      // Check if mouse is over the panel
      if (panelRef.current) {
        const rect = panelRef.current.getBoundingClientRect();
        const isOver = e.clientX >= rect.left && e.clientX <= rect.right &&
                       e.clientY >= rect.top && e.clientY <= rect.bottom;
        setIsDragOver(isOver);
      }
    };

    // Clean up drag state and body attributes
    const cleanupDragState = () => {
      setIsDragOver(false);
      // Clean up all drag attributes from body
      document.body.removeAttribute('data-dragging-calendar-event');
      document.body.removeAttribute('data-dragging-next-item');
      document.body.removeAttribute('data-dragging-unscheduled-item');
      document.body.removeAttribute('data-dragging-event-data');
    };

    // Listen to mouseup and dragend to detect when drag ends
    const handleDragEnd = () => {
      setTimeout(cleanupDragState, 50);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleDragEnd);
    document.addEventListener('dragend', handleDragEnd);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleDragEnd);
      document.removeEventListener('dragend', handleDragEnd);
    };
  }, [isDragOver]);

  // Handle drop from calendar or Next panel
  const handleDragOver = useCallback((e: React.DragEvent) => {
    // Check for native dataTransfer or body attribute (from calendar or Next panel items being dragged)
    const isFromCalendar = e.dataTransfer.types.includes('text/calendar-event');
    const isFromNext = e.dataTransfer.types.includes('text/next-item') ||
                       e.dataTransfer.types.includes('application/json') && document.body.hasAttribute('data-dragging-next-item');
    const isFromCalendarEvent = e.dataTransfer.types.includes('application/json') && document.body.hasAttribute('data-dragging-calendar-event');

    if (isFromCalendar || isFromNext || isFromCalendarEvent) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setIsDragOver(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;

    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      setIsDragOver(false);
    }
  }, []);

  // Also clear drag state when drag ends anywhere
  const handleDragEnd = useCallback(() => {
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    try {
      // Check if this is from Next panel
      const isFromNext = e.dataTransfer.types.includes('text/next-item') ||
                         document.body.hasAttribute('data-dragging-next-item');

      // Try to get data from native dataTransfer first
      let data = e.dataTransfer.getData('text/calendar-event') ||
                 e.dataTransfer.getData('application/json');

      // Fallback: try to get from body attribute (for FullCalendar's non-native drag)
      if (!data) {
        data = document.body.getAttribute('data-dragging-event-data') || '';
      }

      if (!data) return;

      const item = JSON.parse(data);
      if (!item.id) return;

      // Don't allow unscheduling Google Calendar events
      if (item.sourceType === 'google_calendar') {
        return;
      }

      // Track this item for highlight animation
      setRecentlyAddedId(item.id);

      // Call appropriate action based on source
      if (isFromNext) {
        removeFromNext(item.id);
      } else {
        unscheduleItem(item.id);
      }

      // Scroll to the item after a brief delay (to let the DOM update)
      setTimeout(() => {
        const cardElement = cardRefs.current.get(item.id);
        if (cardElement) {
          cardElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);

      // Clear the highlight after animation
      setTimeout(() => {
        setRecentlyAddedId(null);
      }, 2000);
    } catch (error) {
      console.error('Error handling drop:', error);
    }
  }, [unscheduleItem, removeFromNext]);

  const toggleSourceCollapse = useCallback((sourceId: string) => {
    setCollapsedSourceIds((prev) => {
      const next = new Set(prev);
      if (next.has(sourceId)) {
        next.delete(sourceId);
      } else {
        next.add(sourceId);
      }
      return next;
    });
  }, []);

  return (
    <div
      ref={panelRef}
      data-unscheduled-panel
      className={cn(
        "bg-background flex flex-col h-full relative border-r",
        !isResizing && "transition-all duration-300 ease-in-out",
        isDragOver && "bg-primary/5 ring-2 ring-primary/20 ring-inset"
      )}
      style={{ width: isOpen ? panelWidth : 40 }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDragEnd={handleDragEnd}
      onDrop={handleDrop}
    >
      {/* Resize handle */}
      {isOpen && (
        <div
          className={cn(
            "absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/20 transition-colors z-10",
            isResizing && "bg-primary/30"
          )}
          onMouseDown={handleResizeStart}
        />
      )}
      {/* Toggle button */}
      <div className={cn(
        "p-2 border-b",
        isOpen ? "flex items-center justify-between" : "flex flex-col items-center gap-1"
      )}>
        {isOpen ? (
          <div className="flex items-center gap-2 px-2">
            <ListTodo className="h-4 w-4 text-blue-500" />
            <span className="font-medium text-sm">Backlog</span>
            <Badge variant="secondary" className="text-xs bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400">
              {totalItems}
            </Badge>
          </div>
        ) : (
          <>
            <ListTodo className="h-4 w-4 text-blue-500" />
            <Badge variant="secondary" className="text-xs bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400">
              {totalItems}
            </Badge>
          </>
        )}
        <div className="flex items-center gap-1">
          {isOpen && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setImportOpen(true)}
              className="h-8 w-8 p-0"
              title="Importar desde sources"
            >
              <Plus className="h-4 w-4" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsOpen(!isOpen)}
            className="h-8 w-8 p-0"
          >
            {isOpen ? (
              <ChevronLeft className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Content */}
      {isOpen && (
        <ScrollArea className="flex-1 overflow-x-hidden">
          <div className="p-3 space-y-4 min-w-0 overflow-x-hidden">
            {/* Drop preview card */}
            {isDragOver && (
              <div className="p-3 rounded-lg border-2 border-dashed border-primary bg-primary/10">
                <div className="flex items-center justify-center gap-2">
                  <GripVertical className="h-5 w-5 text-primary" />
                  <p className="text-sm font-semibold text-primary">
                    Soltar aquí para desagendar
                  </p>
                </div>
              </div>
            )}

            {totalItems === 0 && !isDragOver ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                Backlog vacío. Importa tareas desde tus sources.
              </p>
            ) : (
              <>
                {/* Render items grouped by source instance */}
                {Array.from(groupedItems.entries()).map(([sourceId, items]) => {
                  const sourceConfig = sourceConfigs.find((s) => s.id === sourceId);
                  if (!sourceConfig || items.length === 0) return null;

                  const Icon = getSourceIcon(sourceConfig.sourceType);
                  const isCollapsed = collapsedSourceIds.has(sourceId);

                  return (
                    <div key={sourceId} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Icon
                          className="h-4 w-4"
                          style={{ color: sourceConfig.color }}
                        />
                        <span className="text-xs font-medium uppercase text-muted-foreground tracking-wider truncate">
                          {sourceConfig.displayName}
                        </span>
                        <Badge variant="outline" className="text-xs ml-auto">
                          {items.length}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleSourceCollapse(sourceId)}
                          className="h-6 w-6 p-0"
                          aria-label={isCollapsed ? 'Expand source' : 'Collapse source'}
                        >
                          {isCollapsed ? (
                            <ChevronRight className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                      {!isCollapsed && (
                        <div className="space-y-2">
                          {items.map((item) => (
                            <TaskCard
                              key={item.id}
                              item={item}
                              isHighlighted={recentlyAddedId === item.id}
                              onToggleComplete={
                                item.sourceType === 'trello' || item.sourceType === 'jira' || item.sourceType === 'app'
                                  ? (isComplete) => toggleItemComplete(item.id, isComplete)
                                  : undefined
                              }
                              onComplete={
                                item.sourceType === 'slack'
                                  ? () => completeSlackItem(item.id)
                                  : undefined
                              }
                              onJiraTransition={
                                item.sourceType === 'jira'
                                  ? (transitionId, transitionName, toStatus, toCategory) =>
                                      transitionJiraItem(item.id, transitionId, transitionName, toStatus, toCategory)
                                  : undefined
                              }
                              onItemClick={() => setSelectedEvent(item)}
                              onMoveToBoard={item.sourceType === 'app' ? () => openMoveDialog(item) : undefined}
                              onEdit={item.sourceType === 'app' ? () => setEditingTask(item) : undefined}
                              dragDataAttribute="data-dragging-unscheduled-item"
                              showDetailedMetadata={true}
                              showSourceIndicator={true}
                              sourceDisplayName={sourceConfig?.displayName}
                              ref={(el) => {
                                if (el) cardRefs.current.set(item.id, el);
                                else cardRefs.current.delete(item.id);
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </ScrollArea>
      )}


      {/* Event detail modal */}
      <EventModal
        event={selectedEvent}
        open={!!selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />

      {/* Edit task dialog */}
      <CreateTaskDialog
        open={!!editingTask}
        onOpenChange={(open) => !open && setEditingTask(null)}
        editTask={editingTask}
        onTaskUpdated={refreshSources}
      />

      {/* Move to board dialog */}
      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mover a board</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Board</label>
              <Select value={selectedBoardId} onValueChange={setSelectedBoardId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona board" />
                </SelectTrigger>
                <SelectContent>
                  {boards.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Columna</label>
              <Select value={selectedColumnId} onValueChange={setSelectedColumnId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona columna" />
                </SelectTrigger>
                <SelectContent>
                  {columns.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleMoveToBoard} disabled={isMoving || !selectedBoardId || !selectedColumnId}>
              {isMoving ? 'Moviendo…' : 'Mover'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import from sources modal */}
      <ImportSourcesModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImportItems}
      />
    </div>
  );
}

// Get icon component for source type
function getSourceIcon(sourceType: SourceType) {
  switch (sourceType) {
    case 'trello':
      return Trello;
    case 'slack':
      return Bookmark;
    case 'jira':
      return Bug;
    case 'app':
      return ListTodo;
    case 'google_calendar':
    default:
      return Calendar;
  }
}
