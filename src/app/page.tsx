'use client';

import { useState, useCallback } from 'react';
import { UnscheduledPanel } from '@/components/unscheduled/UnscheduledPanel';
import { NextPanel } from '@/components/next/NextPanel';
import { CalendarHeader } from '@/components/calendar/CalendarHeader';
import { UnifiedCalendar } from '@/components/calendar/UnifiedCalendar';
import { FloatingActionButton } from '@/components/shared/FloatingActionButton';
import { CreateTaskDialog } from '@/components/tasks/CreateTaskDialog';
import { ActiveTasksWidget } from '@/components/time-tracking/ActiveTasksWidget';
import { useCalendarStore } from '@/stores/calendar-store';
import { Loader2 } from 'lucide-react';

export default function Home() {
  const { isLoading, error, refreshSources } = useCalendarStore();

  // Dialog state for creating tasks
  const [dialogOpen, setDialogOpen] = useState(false);
  const [initialDate, setInitialDate] = useState<Date | undefined>();
  const [initialTime, setInitialTime] = useState<string | undefined>();

  // Handle calendar date click
  const handleCalendarDateClick = useCallback((date: Date, hasTime: boolean, time?: string) => {
    setInitialDate(date);
    setInitialTime(hasTime ? time : undefined);
    setDialogOpen(true);
  }, []);

  // Handle dialog open/close
  const handleDialogOpenChange = useCallback((open: boolean) => {
    if (!open) {
      // Clear initial values when dialog closes
      setInitialDate(undefined);
      setInitialTime(undefined);
    }
    setDialogOpen(open);
  }, []);

  // Handle FAB click - open dialog without initial values
  const handleFabClick = useCallback(() => {
    setInitialDate(undefined);
    setInitialTime(undefined);
    setDialogOpen(true);
  }, []);

  return (
    <div className="flex h-[calc(100vh-3.5rem)]">
      <UnscheduledPanel />
      <NextPanel />

      <main className="flex-1 flex flex-col min-w-0">
        <CalendarHeader />

        <div className="flex-1 p-4 relative">
          {isLoading && (
            <div className="absolute inset-0 bg-background/80 flex items-center justify-center z-10">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          )}

          {error && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-destructive text-destructive-foreground px-4 py-2 rounded-md text-sm z-20">
              {error}
            </div>
          )}

          <UnifiedCalendar onDateClick={handleCalendarDateClick} />
        </div>
      </main>

      <ActiveTasksWidget />
      <FloatingActionButton onClick={handleFabClick} />

      <CreateTaskDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        onTaskCreated={refreshSources}
        initialDate={initialDate}
        initialTime={initialTime}
      />
    </div>
  );
}
