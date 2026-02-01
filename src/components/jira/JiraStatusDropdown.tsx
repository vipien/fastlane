'use client';

import { useState, useCallback, useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown, Loader2, Check, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { JiraTransition, UnifiedCalendarItem, JiraMetadata } from '@/types';

interface JiraStatusDropdownProps {
  item: UnifiedCalendarItem;
  onTransition: (transitionId: string, transitionName: string, toStatus: string, toCategory: string) => Promise<void>;
  disabled?: boolean;
}

export function JiraStatusDropdown({ item, onTransition, disabled }: JiraStatusDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [transitions, setTransitions] = useState<JiraTransition[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const metadata = item.metadata as JiraMetadata;
  const currentStatus = metadata.status;

  const fetchTransitions = useCallback(async () => {
    if (transitions.length > 0 || isLoading) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/jira/transitions?itemId=${encodeURIComponent(item.id)}`);
      if (!response.ok) {
        throw new Error('Failed to fetch transitions');
      }
      const data = await response.json();
      setTransitions(data.transitions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transitions');
    } finally {
      setIsLoading(false);
    }
  }, [item.id, transitions.length, isLoading]);

  // Fetch transitions when popover opens
  useEffect(() => {
    if (isOpen && transitions.length === 0 && !isLoading) {
      fetchTransitions();
    }
  }, [isOpen, fetchTransitions, transitions.length, isLoading]);

  const handleTransition = useCallback(async (transition: JiraTransition) => {
    setIsTransitioning(true);
    try {
      await onTransition(transition.id, transition.name, transition.toStatus, transition.toCategory);
      setIsOpen(false);
      // Clear cached transitions since the available transitions may change
      setTransitions([]);
    } catch (err) {
      console.error('Transition failed:', err);
    } finally {
      setIsTransitioning(false);
    }
  }, [onTransition]);

  // Get category color
  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'done':
        return 'text-green-600 bg-green-50';
      case 'indeterminate':
        return 'text-blue-600 bg-blue-50';
      case 'new':
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            "inline-flex items-center gap-0.5 text-xs hover:text-foreground transition-colors rounded px-1 -mx-1",
            "hover:bg-muted/50",
            disabled && "opacity-50 pointer-events-none"
          )}
          onClick={(e) => {
            e.stopPropagation();
          }}
          disabled={disabled || isTransitioning}
        >
          <span className="text-muted-foreground/70">{currentStatus}</span>
          <ChevronDown className="h-3 w-3 text-muted-foreground/50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-56 p-1"
        align="start"
        onClick={(e) => e.stopPropagation()}
      >
        {isLoading ? (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            <span className="ml-2 text-sm text-muted-foreground">Loading...</span>
          </div>
        ) : error ? (
          <div className="px-2 py-3 text-sm text-destructive">{error}</div>
        ) : transitions.length === 0 ? (
          <div className="px-2 py-3 text-sm text-muted-foreground">No transitions available</div>
        ) : (
          <div className="space-y-0.5">
            {/* Current status indicator */}
            <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground border-b mb-1">
              Current: {currentStatus}
            </div>
            {/* Available transitions */}
            {transitions.map((transition) => {
              const isCurrentStatus = transition.toStatus === currentStatus;
              return (
                <button
                  key={transition.id}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded-sm transition-colors",
                    "hover:bg-muted focus:bg-muted focus:outline-none",
                    isCurrentStatus && "bg-muted/50",
                    isTransitioning && "opacity-50 pointer-events-none"
                  )}
                  onClick={() => handleTransition(transition)}
                  disabled={isTransitioning || isCurrentStatus}
                >
                  {isCurrentStatus ? (
                    <Check className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-muted-foreground/30 flex-shrink-0" />
                  )}
                  <span className="flex-1 text-left truncate">{transition.name}</span>
                  <span className={cn(
                    "text-[10px] px-1.5 py-0.5 rounded",
                    getCategoryColor(transition.toCategory)
                  )}>
                    {transition.toCategoryName}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {isTransitioning && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-md">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
