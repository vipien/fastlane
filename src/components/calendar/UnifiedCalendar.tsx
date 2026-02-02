'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import type { EventClickArg, EventDropArg } from '@fullcalendar/core';
import type { DateClickArg } from '@fullcalendar/interaction';
import { useCalendarStore, useFilteredItems } from '@/stores/calendar-store';
import { EventModal } from './EventModal';
import { UnifiedCalendarItem, AppMetadata } from '@/types';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface UnifiedCalendarProps {
  onDateClick?: (date: Date, hasTime: boolean, time?: string) => void;
}

export function UnifiedCalendar({ onDateClick }: UnifiedCalendarProps) {
  const calendarRef = useRef<FullCalendar>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedEvent, setSelectedEvent] = useState<UnifiedCalendarItem | null>(null);
  const [isExternalDragOver, setIsExternalDragOver] = useState(false);
  const highlightedSlotRef = useRef<HTMLElement | null>(null);
  const highlightOverlayRef = useRef<HTMLElement | null>(null);

  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignAgentId, setAssignAgentId] = useState<string>('');
  const [agentOptions, setAgentOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [pendingDrop, setPendingDrop] = useState<{ itemId: string; date: string; time?: string } | null>(null);

  const {
    currentView,
    currentDate,
    fetchItems,
    scheduleItem,
    unscheduleItem,
    moveToNext,
  } = useCalendarStore();

  // Get filtered items using the selector
  const filteredItems = useFilteredItems();

  useEffect(() => {
    fetchItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount - fetchItems is stable from zustand

  useEffect(() => {
    if (!assignDialogOpen) return;

    const loadAgents = async () => {
      try {
        const res = await fetch('/api/agents', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const agents = Array.isArray(data) ? data : [];
        setAgentOptions(agents.map((a: { id: string; name: string }) => ({ id: a.id, name: a.name })));
      } catch (err) {
        console.error('Error fetching agents:', err);
      }
    };

    loadAgents();
  }, [assignDialogOpen]);

  useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (api) {
      api.changeView(currentView);
      api.gotoDate(currentDate);
    }
  }, [currentView, currentDate]);

  // Convert to FullCalendar events
  const events = filteredItems.map((item) => {
    // Check if item is completed (any source type)
    const isComplete =
      (item.metadata.type === 'trello' && item.metadata.isComplete) ||
      (item.metadata.type === 'jira' && item.metadata.isComplete) ||
      (item.metadata.type === 'slack' && item.metadata.isComplete) ||
      (item.metadata.type === 'app' && item.metadata.isComplete);

    return {
      id: item.id,
      title: item.title,
      start: item.start,
      end: item.end,
      allDay: item.isAllDay,
      backgroundColor: item.color,
      borderColor: item.color,
      classNames: isComplete ? ['completed-event'] : [],
      extendedProps: {
        ...item,
      },
    };
  });

  const handleEventClick = (info: EventClickArg) => {
    setSelectedEvent(info.event.extendedProps as UnifiedCalendarItem);
  };

  const handleEventDrop = async (info: EventDropArg) => {
    // Handle drag and drop for scheduled items (re-scheduling)
    const item = info.event.extendedProps as UnifiedCalendarItem;
    const eventId = info.event.id;

    // Allow moving Trello and Slack items to different dates
    if (item.sourceType !== 'google_calendar' && info.event.start) {
      const newDate = format(info.event.start, 'yyyy-MM-dd');
      const newTime = info.event.allDay ? undefined : format(info.event.start, 'HH:mm');
      try {
        const appMeta = item.metadata?.type === 'app' ? (item.metadata as AppMetadata) : null;
        await scheduleItem(eventId, newDate, newTime, appMeta?.agentId || undefined);
      } catch {
        info.revert();
      }
    }
  };

  // Handle clicking on a date/time slot to create a new task
  const handleDateClick = useCallback((info: DateClickArg) => {
    if (!onDateClick) return;

    // Month view: date only (no time)
    // Week/Day view: date + time
    const isTimeGridView = info.view.type.startsWith('timeGrid');

    if (isTimeGridView) {
      // For time grid views, info.date includes the time
      const time = format(info.date, 'HH:mm');
      onDateClick(info.date, true, time);
    } else {
      // For day grid (month) view, only pass the date
      onDateClick(info.date, false);
    }
  }, [onDateClick]);

  // Track when dragging starts from calendar (for drag to unscheduled panel)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleEventDragStart = (info: any) => {
    const item = info.event.extendedProps as UnifiedCalendarItem;

    // Skip Google Calendar events - they can't be unscheduled
    if (item.sourceType === 'google_calendar') return;

    // Set a global flag and data for the unscheduled panel to detect
    document.body.setAttribute('data-dragging-calendar-event', 'true');
    document.body.setAttribute('data-dragging-event-data', JSON.stringify(item));

    // Also try to set native dataTransfer for browsers that support it
    const dragEl = info.el;
    const handleNativeDragStart = (e: DragEvent) => {
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/calendar-event', JSON.stringify(item));
        e.dataTransfer.effectAllowed = 'move';
      }
    };
    dragEl.addEventListener('dragstart', handleNativeDragStart, { once: true });
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleEventDragStop = (info: any) => {
    // Clean up the global drag flag
    document.body.removeAttribute('data-dragging-calendar-event');
    document.body.removeAttribute('data-dragging-event-data');

    // Check if dropped outside calendar (on unscheduled or next panel)
    const item = info.event.extendedProps as UnifiedCalendarItem;

    // Get the element under the mouse
    const dropTarget = document.elementFromPoint(info.jsEvent.clientX, info.jsEvent.clientY);

    // Check if dropped on the unscheduled panel
    const unscheduledPanel = dropTarget?.closest('[data-unscheduled-panel]');
    if (unscheduledPanel && item.sourceType !== 'google_calendar') {
      // Immediately remove from FullCalendar to avoid the "snap back" animation
      info.event.remove();
      // Then update the store
      unscheduleItem(item.id);
      return;
    }

    // Check if dropped on the next panel
    const nextPanel = dropTarget?.closest('[data-next-panel]');
    if (nextPanel && item.sourceType !== 'google_calendar') {
      // Immediately remove from FullCalendar to avoid the "snap back" animation
      info.event.remove();
      // Then update the store
      moveToNext(item.id);
    }
  };

  // Check if this is an external drag (from panel) vs internal FullCalendar drag
  const isExternalDrag = useCallback((e: React.DragEvent) => {
    return e.dataTransfer.types.includes('application/json');
  }, []);

  // Clear any highlighted slot
  const clearHighlight = useCallback(() => {
    if (highlightedSlotRef.current) {
      highlightedSlotRef.current.classList.remove('drop-target-highlight');
      highlightedSlotRef.current = null;
    }
    if (highlightOverlayRef.current) {
      highlightOverlayRef.current.remove();
      highlightOverlayRef.current = null;
    }
  }, []);

  // Handle external drop from the "Por Agendar" panel
  const handleDragOver = useCallback((e: React.DragEvent) => {
    // Only handle external drags from the panel, not FullCalendar's internal drags
    if (!isExternalDrag(e)) return;

    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setIsExternalDragOver(true);

    // Find and highlight the time slot or day cell under the cursor
    const elementUnderCursor = document.elementFromPoint(e.clientX, e.clientY);

    // For day grid (month view)
    const dayCell = elementUnderCursor?.closest('.fc-daygrid-day');

    // For time grid (day/week view)
    const timeGridBody = elementUnderCursor?.closest('.fc-timegrid-body');

    if (dayCell) {
      // In day grid (month view), highlight the day cell
      if (dayCell !== highlightedSlotRef.current) {
        clearHighlight();
        (dayCell as HTMLElement).classList.add('drop-target-highlight');
        highlightedSlotRef.current = dayCell as HTMLElement;
      }
    } else if (timeGridBody) {
      // In time grid (day/week view), create an overlay for the specific cell
      // Find the column (day) under the cursor
      const columns = containerRef.current?.querySelectorAll('.fc-timegrid-col:not(.fc-timegrid-axis)');
      let targetCol: HTMLElement | null = null;
      let colDate: string | null = null;

      if (columns) {
        for (const col of columns) {
          const rect = col.getBoundingClientRect();
          if (e.clientX >= rect.left && e.clientX < rect.right) {
            targetCol = col as HTMLElement;
            colDate = col.getAttribute('data-date');
            break;
          }
        }
      }

      // Find the time slot row under the cursor
      // The .fc-timegrid-slot elements have the data-time attribute
      let targetSlot: HTMLElement | null = null;
      let slotTime: string | null = null;
      const slots = containerRef.current?.querySelectorAll('.fc-timegrid-slot[data-time]');
      if (slots) {
        for (const slot of slots) {
          const rect = slot.getBoundingClientRect();
          if (e.clientY >= rect.top && e.clientY < rect.bottom) {
            targetSlot = slot as HTMLElement;
            slotTime = slot.getAttribute('data-time');
            break;
          }
        }
      }

      // Create/update overlay to highlight just the intersection
      if (targetCol && targetSlot) {
        const colRect = targetCol.getBoundingClientRect();
        const slotRect = targetSlot.getBoundingClientRect();
        const containerRect = containerRef.current?.getBoundingClientRect();

        if (containerRect) {
          if (!highlightOverlayRef.current) {
            const overlay = document.createElement('div');
            overlay.className = 'drop-target-overlay';
            overlay.style.cssText = `
              position: fixed;
              pointer-events: none;
              background-color: oklch(0.85 0.15 250 / 60%);
              border: 2px dashed oklch(0.5 0.2 250);
              z-index: 1000;
              transition: all 0.05s ease;
            `;
            document.body.appendChild(overlay);
            highlightOverlayRef.current = overlay;
          }

          // Position the overlay at the cell intersection
          highlightOverlayRef.current.style.left = `${colRect.left}px`;
          highlightOverlayRef.current.style.top = `${slotRect.top}px`;
          highlightOverlayRef.current.style.width = `${colRect.width}px`;
          highlightOverlayRef.current.style.height = `${slotRect.height}px`;

          // Store the date and time for the drop handler
          highlightOverlayRef.current.setAttribute('data-date', colDate || '');
          highlightOverlayRef.current.setAttribute('data-time', slotTime || '');
        }
      }
    }
  }, [isExternalDrag, clearHighlight]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!isExternalDrag(e)) return;

    // Only set to false if we're actually leaving the container
    if (!containerRef.current?.contains(e.relatedTarget as Node)) {
      setIsExternalDragOver(false);
      clearHighlight();
    }
  }, [isExternalDrag, clearHighlight]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    // Only handle external drags from the panel
    if (!isExternalDrag(e)) return;

    e.preventDefault();
    setIsExternalDragOver(false);

    // Get date/time from the highlight overlay BEFORE clearing it
    const overlayDate = highlightOverlayRef.current?.getAttribute('data-date');
    const overlayTime = highlightOverlayRef.current?.getAttribute('data-time');

    clearHighlight();

    try {
      const data = e.dataTransfer.getData('application/json');
      if (!data) return;

      const item = JSON.parse(data);
      if (!item.id) return;

      let dropDate: string;
      let dropTime: string | undefined;

      if (currentView === 'dayGridMonth') {
        // In month view, find which day cell was dropped on
        const dayEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.fc-daygrid-day');
        if (dayEl) {
          const dateAttr = dayEl.getAttribute('data-date');
          if (dateAttr) {
            dropDate = dateAttr;
          } else {
            dropDate = format(currentDate, 'yyyy-MM-dd');
          }
        } else {
          dropDate = format(currentDate, 'yyyy-MM-dd');
        }
      } else {
        // In week/day view, use the overlay's stored date/time (more reliable)
        if (overlayDate) {
          dropDate = overlayDate;
          if (overlayTime) {
            dropTime = overlayTime.substring(0, 5); // Get HH:mm
          }
        } else {
          // Fallback: try to get from DOM elements
          const dayEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.fc-timegrid-col');
          const timeEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.fc-timegrid-slot');

          if (dayEl) {
            const dateAttr = dayEl.getAttribute('data-date');
            dropDate = dateAttr || format(currentDate, 'yyyy-MM-dd');
          } else {
            dropDate = format(currentDate, 'yyyy-MM-dd');
          }

          if (timeEl) {
            const timeAttr = timeEl.getAttribute('data-time');
            if (timeAttr) {
              dropTime = timeAttr.substring(0, 5);
            }
          }
        }
      }

      // Require agent for app events
      const isAppEvent = item.metadata?.type === 'app' && (item.metadata as AppMetadata).taskType === 'event';
      const currentAgentId = (item.metadata as AppMetadata | undefined)?.agentId || null;

      if (isAppEvent && !currentAgentId) {
        setPendingDrop({ itemId: item.id, date: dropDate, time: dropTime });
        setAssignAgentId('');
        setAssignDialogOpen(true);
        return;
      }

      // Schedule the item
      scheduleItem(item.id, dropDate, dropTime, currentAgentId || undefined);
    } catch (error) {
      console.error('Error handling drop:', error);
    }
  }, [isExternalDrag, clearHighlight, currentView, currentDate, scheduleItem]);

  return (
    <div
      ref={containerRef}
      className={`h-full transition-colors ${isExternalDragOver ? 'calendar-drag-active' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <FullCalendar
        ref={calendarRef}
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView={currentView}
        initialDate={currentDate}
        headerToolbar={false}
        events={events}
        eventClick={handleEventClick}
        eventDrop={handleEventDrop}
        eventDragStart={handleEventDragStart}
        eventDragStop={handleEventDragStop}
        dateClick={handleDateClick}
        selectable={true}
        editable={true}
        dayMaxEvents={4}
        nowIndicator={true}
        height="100%"
        eventDisplay="block"
        eventTimeFormat={{
          hour: 'numeric',
          minute: '2-digit',
          meridiem: 'short',
        }}
        slotMinTime="00:00:00"
        slotMaxTime="24:00:00"
      />

      <EventModal
        event={selectedEvent}
        open={!!selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />

      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Selecciona un agente</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <Select value={assignAgentId} onValueChange={setAssignAgentId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un agente" />
              </SelectTrigger>
              <SelectContent>
                {agentOptions.map((agent) => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setAssignDialogOpen(false);
                setPendingDrop(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (!pendingDrop || !assignAgentId) return;
                scheduleItem(pendingDrop.itemId, pendingDrop.date, pendingDrop.time, assignAgentId);
                setAssignDialogOpen(false);
                setPendingDrop(null);
              }}
              disabled={!assignAgentId}
            >
              Asignar y agendar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
