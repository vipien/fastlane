'use client';

import { useState, useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { FibonacciSelector } from './FibonacciSelector';
import { EisenhowerMatrix } from './EisenhowerMatrix';
import { Flag, X } from 'lucide-react';
import {
  ItemPriorityData,
  FibonacciScore,
  EisenhowerQuadrant,
  getEisenhowerQuadrant,
  computePriorityScore,
} from '@/types';
import { cn } from '@/lib/utils';

interface PriorityPopoverProps {
  priority?: ItemPriorityData;
  onSave: (priority: Partial<ItemPriorityData>) => void;
  onClear?: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
}

// Convert quadrant to urgent/important booleans
function quadrantToFlags(quadrant: EisenhowerQuadrant | undefined): { isUrgent: boolean; isImportant: boolean } {
  switch (quadrant) {
    case 'do-first':
      return { isUrgent: true, isImportant: true };
    case 'schedule':
      return { isUrgent: false, isImportant: true };
    case 'delegate':
      return { isUrgent: true, isImportant: false };
    case 'eliminate':
      return { isUrgent: false, isImportant: false };
    default:
      return { isUrgent: false, isImportant: false };
  }
}

export function PriorityPopover({
  priority,
  onSave,
  onClear,
  disabled,
  children,
}: PriorityPopoverProps) {
  const [open, setOpen] = useState(false);
  const [selectedQuadrant, setSelectedQuadrant] = useState<EisenhowerQuadrant | undefined>();
  const [impactScore, setImpactScore] = useState<FibonacciScore | undefined>();
  const [urgencyScore, setUrgencyScore] = useState<FibonacciScore | undefined>();
  const [effortScore, setEffortScore] = useState<FibonacciScore | undefined>();

  // Sync state when priority changes or popover opens
  useEffect(() => {
    if (open) {
      setSelectedQuadrant(priority?.eisenhowerQuadrant);
      setImpactScore(priority?.impactScore);
      setUrgencyScore(priority?.urgencyScore);
      setEffortScore(priority?.effortScore);
    }
  }, [open, priority]);

  const currentScore = computePriorityScore(impactScore, urgencyScore, effortScore);

  const handleSave = () => {
    const { isUrgent, isImportant } = quadrantToFlags(selectedQuadrant);
    onSave({
      // Preserve false values when a quadrant is selected, otherwise clear
      isUrgent: selectedQuadrant !== undefined ? isUrgent : undefined,
      isImportant: selectedQuadrant !== undefined ? isImportant : undefined,
      impactScore,
      urgencyScore,
      effortScore,
    });
    setOpen(false);
  };

  const handleClear = () => {
    onClear?.();
    setOpen(false);
  };

  const hasPriority = priority?.eisenhowerQuadrant || priority?.computedScore !== undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {children || (
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              'h-7 px-2',
              hasPriority && 'text-primary'
            )}
            disabled={disabled}
          >
            <Flag className="h-3.5 w-3.5" />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-[340px]" align="start" side="top" sideOffset={8} collisionPadding={16}>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-medium text-sm">Prioridad</h4>
            {onClear && hasPriority && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-muted-foreground hover:text-destructive"
                onClick={handleClear}
              >
                <X className="h-3 w-3 mr-1" />
                Limpiar todo
              </Button>
            )}
          </div>

          {/* Eisenhower Matrix */}
          <div className="space-y-3">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Matriz de Eisenhower
            </div>
            <div className="flex justify-center pt-4 pb-2">
              <EisenhowerMatrix
                selectedQuadrant={selectedQuadrant}
                onSelect={setSelectedQuadrant}
                size="sm"
              />
            </div>
          </div>

          <Separator />

          {/* Custom Score */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Puntuación personalizada
              </span>
              {currentScore !== undefined && (
                <span className="text-sm font-semibold text-primary">
                  Score: {currentScore}
                </span>
              )}
            </div>
            <div className="space-y-2">
              <FibonacciSelector
                label="Impacto (×3)"
                value={impactScore}
                onChange={setImpactScore}
              />
              <FibonacciSelector
                label="Urgencia (×2)"
                value={urgencyScore}
                onChange={setUrgencyScore}
              />
              <FibonacciSelector
                label="Esfuerzo (−1)"
                value={effortScore}
                onChange={setEffortScore}
              />
            </div>
            {currentScore !== undefined && (
              <p className="text-[10px] text-muted-foreground">
                = {impactScore || 0}×3 + {urgencyScore || 0}×2 − {effortScore || 0}×1 = {currentScore}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={handleSave}>
              Guardar
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
