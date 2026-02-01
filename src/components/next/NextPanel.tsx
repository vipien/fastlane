'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useCalendarStore, useSortedNextItems, usePriorities } from '@/stores/calendar-store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { EventModal } from '@/components/calendar/EventModal';
import { TaskCard } from '@/components/shared/TaskCard';
import { SortDropdown } from '@/components/priority/SortDropdown';
import { UnifiedCalendarItem } from '@/types';
import {
  ChevronLeft,
  ChevronRight,
  Zap,
  Eye,
  EyeOff
} from 'lucide-react';
import { CreateTaskDialog } from '@/components/tasks/CreateTaskDialog';
import { cn } from '@/lib/utils';

const MIN_PANEL_WIDTH = 200;
const MAX_PANEL_WIDTH = 400;
const DEFAULT_PANEL_WIDTH = 260;

export function NextPanel() {
  const [isOpen, setIsOpen] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<UnifiedCalendarItem | null>(null);
  const [panelWidth, setPanelWidth] = useState<number>(DEFAULT_PANEL_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const [showCompleted, setShowCompleted] = useState(true);
  const [editingTask, setEditingTask] = useState<UnifiedCalendarItem | null>(null);

  // Load saved preferences from localStorage after hydration
  useEffect(() => {
    const savedWidth = localStorage.getItem('next-panel-width');
    if (savedWidth) {
      setPanelWidth(parseInt(savedWidth, 10));
    }
    const savedShowCompleted = localStorage.getItem('next-panel-show-completed');
    if (savedShowCompleted !== null) {
      setShowCompleted(savedShowCompleted === 'true');
    }
  }, []);

  const panelRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const { moveToNext, scheduleItem, sourceConfigs, toggleItemComplete, completeSlackItem, transitionJiraItem, sortField, sortDirection, setSortField, setSortDirection, setPriority, removePriority, refreshSources } = useCalendarStore();

  // Get priorities map
  const priorities = usePriorities();

  // Handle resize
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  useEffect(() => {
    if (!isResizing) return;

    document.body.classList.add('resizing-panel');
    const startX = panelRef.current?.getBoundingClientRect().left || 0;

    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = e.clientX - startX;
      const clampedWidth = Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, newWidth));
      setPanelWidth(clampedWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.classList.remove('resizing-panel');
      localStorage.setItem('next-panel-width', panelWidth.toString());
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.classList.remove('resizing-panel');
    };
  }, [isResizing, panelWidth]);

  // Get sorted next items and filter by completion status
  const allNextItems = useSortedNextItems();

  // Helper to check if item is complete (check both top-level and metadata)
  const isItemComplete = (item: UnifiedCalendarItem) => {
    if (item.isComplete) return true;
    if (item.metadata && 'isComplete' in item.metadata && item.metadata.isComplete) return true;
    return false;
  };

  const sortedNextItems = showCompleted
    ? allNextItems
    : allNextItems.filter(item => !isItemComplete(item));
  const totalItems = allNextItems.length;
  const completedCount = allNextItems.filter(isItemComplete).length;

  // Toggle completed filter
  const handleToggleCompleted = useCallback(() => {
    const newValue = !showCompleted;
    setShowCompleted(newValue);
    localStorage.setItem('next-panel-show-completed', String(newValue));
  }, [showCompleted]);

  // Track mouse position during FullCalendar drag to show visual feedback
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // Check if a calendar event is being dragged or an unscheduled item
      const isDraggingCalEvent = document.body.hasAttribute('data-dragging-calendar-event');
      const isDraggingUnscheduled = document.body.hasAttribute('data-dragging-unscheduled-item');

      if (!isDraggingCalEvent && !isDraggingUnscheduled) {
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

  // Handle drop
  const handleDragOver = useCallback((e: React.DragEvent) => {
    // Accept drops from calendar or unscheduled panel
    if (e.dataTransfer.types.includes('text/calendar-event') ||
        e.dataTransfer.types.includes('application/json')) {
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

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    try {
      // Try to get data from native dataTransfer
      let data = e.dataTransfer.getData('text/calendar-event') ||
                 e.dataTransfer.getData('application/json');

      // Fallback: try to get from body attribute (for FullCalendar's non-native drag)
      if (!data) {
        data = document.body.getAttribute('data-dragging-event-data') || '';
      }

      if (!data) return;

      const item = JSON.parse(data);
      if (!item.id) return;

      // Don't allow Google Calendar events
      if (item.sourceType === 'google_calendar') {
        return;
      }

      // Track this item for highlight animation
      setRecentlyAddedId(item.id);

      // Move to next
      moveToNext(item.id);

      // Scroll to the item after a brief delay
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
  }, [moveToNext]);

  return (
    <div
      ref={panelRef}
      data-next-panel
      className={cn(
        "bg-background flex flex-col h-full relative border-r",
        !isResizing && "transition-all duration-300 ease-in-out",
        isDragOver && "bg-amber-500/5 ring-2 ring-amber-500/20 ring-inset"
      )}
      style={{ width: isOpen ? panelWidth : 40 }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Resize handle */}
      {isOpen && (
        <div
          className={cn(
            "absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-amber-500/20 transition-colors z-10",
            isResizing && "bg-amber-500/30"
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
            <Zap className="h-4 w-4 text-amber-500" />
            <span className="font-medium text-sm">Next</span>
            <Badge variant="secondary" className="text-xs bg-amber-500/10 text-amber-700">
              {!showCompleted && completedCount > 0 ? `${sortedNextItems.length}/${totalItems}` : totalItems}
            </Badge>
          </div>
        ) : (
          <>
            <Zap className="h-4 w-4 text-amber-500" />
            <Badge variant="secondary" className="text-xs bg-amber-500/10 text-amber-700">
              {!showCompleted && completedCount > 0 ? `${sortedNextItems.length}/${totalItems}` : totalItems}
            </Badge>
          </>
        )}
        <div className="flex items-center gap-1">
          {isOpen && (
            <>
              <SortDropdown
                sortField={sortField}
                sortDirection={sortDirection}
                onSortFieldChange={setSortField}
                onSortDirectionChange={setSortDirection}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={handleToggleCompleted}
                className={cn(
                  "h-8 w-8 p-0",
                  !showCompleted && "text-amber-600"
                )}
                title={showCompleted ? "Ocultar completadas" : `Mostrar completadas (${completedCount})`}
              >
                {showCompleted ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )}
              </Button>
            </>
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
          <div className="p-3 space-y-2 min-w-0 overflow-x-hidden">
            {/* Drop preview card */}
            {isDragOver && (
              <div className="p-3 rounded-lg border-2 border-dashed border-amber-500 bg-amber-500/10">
                <div className="flex items-center justify-center gap-2">
                  <Zap className="h-5 w-5 text-amber-500" />
                  <p className="text-sm font-semibold text-amber-700">
                    Soltar aquí para Next
                  </p>
                </div>
              </div>
            )}

            {totalItems === 0 && !isDragOver ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                Arrastra tareas aquí para priorizarlas
              </p>
            ) : (
              <div className="space-y-2">
                {sortedNextItems.map((item) => {
                  const sourceConfig = sourceConfigs.find((s) => s.id === item.sourceInstanceId);
                  return (
                    <TaskCard
                      key={item.id}
                      item={item}
                      isHighlighted={recentlyAddedId === item.id}
                      priority={priorities.get(item.id)}
                      onPriorityChange={(data) => setPriority(item.id, data)}
                      onPriorityClear={() => removePriority(item.id)}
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
                      onEdit={item.sourceType === 'app' ? () => setEditingTask(item) : undefined}
                      dragDataAttribute="data-dragging-next-item"
                      showColoredBorder={true}
                      sourceColor={sourceConfig?.color}
                      showDetailedMetadata={false}
                      showSourceIndicator={true}
                      sourceDisplayName={sourceConfig?.displayName}
                      ref={(el) => {
                        if (el) cardRefs.current.set(item.id, el);
                        else cardRefs.current.delete(item.id);
                      }}
                    />
                  );
                })}
              </div>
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
    </div>
  );
}
