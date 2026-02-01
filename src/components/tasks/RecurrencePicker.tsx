'use client';

import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Repeat, Check, ChevronDown } from 'lucide-react';
import { getRecurrencePresets, RecurrencePreset } from '@/lib/rrule-utils';

interface RecurrencePickerProps {
  date: Date;
  value: string | null; // RRULE string or null
  onChange: (rrule: string | null, preset: RecurrencePreset) => void;
  disabled?: boolean;
}

export function RecurrencePicker({
  date,
  value,
  onChange,
  disabled = false,
}: RecurrencePickerProps) {
  const [open, setOpen] = useState(false);

  // Generate presets based on the selected date
  const presets = useMemo(() => getRecurrencePresets(date), [date]);

  // Find the current preset based on the RRULE value
  const currentPreset = useMemo(() => {
    if (!value) return presets[0]; // 'none'
    return presets.find((p) => p.rrule === value) || {
      value: 'custom' as RecurrencePreset,
      label: 'Personalizado',
      rrule: value,
    };
  }, [value, presets]);

  const handleSelect = (preset: typeof presets[0]) => {
    onChange(preset.rrule, preset.value);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'w-full justify-between font-normal',
            !value && 'text-muted-foreground'
          )}
        >
          <span className="flex items-center gap-2">
            <Repeat className={cn(
              'h-4 w-4',
              value ? 'text-primary' : 'text-muted-foreground'
            )} />
            {currentPreset.label}
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[280px] p-0" align="start">
        <div className="p-1">
          {presets.map((preset) => (
            <button
              key={preset.value}
              onClick={() => handleSelect(preset)}
              className={cn(
                'relative flex w-full cursor-pointer select-none items-center rounded-sm py-2 px-3 text-sm outline-none transition-colors',
                'hover:bg-accent hover:text-accent-foreground',
                'focus:bg-accent focus:text-accent-foreground',
                currentPreset.value === preset.value && 'bg-accent'
              )}
            >
              <span className="flex-1 text-left">{preset.label}</span>
              {currentPreset.value === preset.value && (
                <Check className="h-4 w-4 text-primary" />
              )}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
