'use client';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, ArrowUp, ArrowDown, Check } from 'lucide-react';
import { PrioritySortField } from '@/stores/calendar-store';
import { cn } from '@/lib/utils';

interface SortDropdownProps {
  sortField: PrioritySortField;
  sortDirection: 'asc' | 'desc';
  onSortFieldChange: (field: PrioritySortField) => void;
  onSortDirectionChange: (direction: 'asc' | 'desc') => void;
}

const SORT_OPTIONS: { value: PrioritySortField; label: string }[] = [
  { value: 'default', label: 'Por defecto' },
  { value: 'priority-score', label: 'Puntuación' },
  { value: 'eisenhower', label: 'Eisenhower' },
  { value: 'impact', label: 'Impacto' },
  { value: 'urgency', label: 'Urgencia' },
  { value: 'effort', label: 'Esfuerzo' },
];

export function SortDropdown({
  sortField,
  sortDirection,
  onSortFieldChange,
  onSortDirectionChange,
}: SortDropdownProps) {
  const currentOption = SORT_OPTIONS.find(o => o.value === sortField);
  const isActive = sortField !== 'default';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            'h-7 px-2 gap-1',
            isActive && 'text-primary'
          )}
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          <span className="text-xs hidden sm:inline">
            {currentOption?.label || 'Ordenar'}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {SORT_OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() => onSortFieldChange(option.value)}
            className="flex items-center justify-between"
          >
            <span>{option.label}</span>
            {sortField === option.value && (
              <Check className="h-4 w-4 text-primary" />
            )}
          </DropdownMenuItem>
        ))}

        {isActive && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onSortDirectionChange(sortDirection === 'asc' ? 'desc' : 'asc')}
              className="flex items-center gap-2"
            >
              {sortDirection === 'desc' ? (
                <>
                  <ArrowDown className="h-4 w-4" />
                  <span>Mayor a menor</span>
                </>
              ) : (
                <>
                  <ArrowUp className="h-4 w-4" />
                  <span>Menor a mayor</span>
                </>
              )}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
