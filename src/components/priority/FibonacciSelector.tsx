'use client';

import { Button } from '@/components/ui/button';
import { FIBONACCI_SCORES, FibonacciScore } from '@/types';
import { cn } from '@/lib/utils';

interface FibonacciSelectorProps {
  label: string;
  value?: FibonacciScore;
  onChange: (value: FibonacciScore | undefined) => void;
  disabled?: boolean;
}

export function FibonacciSelector({ label, value, onChange, disabled }: FibonacciSelectorProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex gap-1">
        {FIBONACCI_SCORES.map((score) => (
          <Button
            key={score}
            variant={value === score ? 'default' : 'outline'}
            size="sm"
            className={cn(
              'w-8 h-8 p-0 text-xs font-medium',
              value === score && 'ring-2 ring-primary ring-offset-1'
            )}
            onClick={() => onChange(value === score ? undefined : score)}
            disabled={disabled}
          >
            {score}
          </Button>
        ))}
      </div>
    </div>
  );
}
