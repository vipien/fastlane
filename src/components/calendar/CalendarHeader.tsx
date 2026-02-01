'use client';

import { Button } from '@/components/ui/button';
import { useCalendarStore } from '@/stores/calendar-store';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';
import { SourceFilterDropdown } from './SourceFilterDropdown';

export function CalendarHeader() {
  const {
    currentView,
    currentDate,
    setView,
    goToToday,
    goToPrev,
    goToNext,
  } = useCalendarStore();

  const getTitle = () => {
    if (currentView === 'dayGridMonth') {
      return format(currentDate, 'MMMM yyyy');
    } else if (currentView === 'timeGridWeek') {
      return format(currentDate, "'Week of' MMM d, yyyy");
    } else {
      return format(currentDate, 'EEEE, MMMM d, yyyy');
    }
  };

  return (
    <div className="flex items-center justify-between px-4 py-3 border-b bg-background">
      <div className="flex items-center gap-4">
        <SourceFilterDropdown />
        <h1 className="text-xl font-semibold tracking-tight">{getTitle()}</h1>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={goToPrev}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={goToToday}>
            Today
          </Button>
          <Button variant="ghost" size="icon" onClick={goToNext}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-1 bg-muted p-1 rounded-lg">
        <Button
          variant={currentView === 'timeGridDay' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setView('timeGridDay')}
          className="text-xs"
        >
          Day
        </Button>
        <Button
          variant={currentView === 'timeGridWeek' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setView('timeGridWeek')}
          className="text-xs"
        >
          Week
        </Button>
        <Button
          variant={currentView === 'dayGridMonth' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setView('dayGridMonth')}
          className="text-xs"
        >
          Month
        </Button>
      </div>
    </div>
  );
}
