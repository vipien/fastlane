'use client';

import { useState, useCallback, useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown, Loader2, Check, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { UnifiedCalendarItem, TrelloMetadata } from '@/types';

interface TrelloList {
  id: string;
  name: string;
}

interface TrelloListDropdownProps {
  item: UnifiedCalendarItem;
  onMove: (listId: string, listName: string) => Promise<void>;
  disabled?: boolean;
}

export function TrelloListDropdown({ item, onMove, disabled }: TrelloListDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [lists, setLists] = useState<TrelloList[]>([]);
  const [currentListId, setCurrentListId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const metadata = item.metadata as TrelloMetadata;
  const currentListName = metadata.listName;

  const fetchLists = useCallback(async () => {
    if (lists.length > 0 || isLoading) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/trello/lists?itemId=${encodeURIComponent(item.id)}`);
      if (!response.ok) {
        throw new Error('Failed to fetch lists');
      }
      const data = await response.json();
      setLists(data.lists || []);
      setCurrentListId(data.currentListId || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load lists');
    } finally {
      setIsLoading(false);
    }
  }, [item.id, lists.length, isLoading]);

  // Fetch lists when popover opens
  useEffect(() => {
    if (isOpen && lists.length === 0 && !isLoading) {
      fetchLists();
    }
  }, [isOpen, fetchLists, lists.length, isLoading]);

  const handleMove = useCallback(async (list: TrelloList) => {
    if (list.id === currentListId) return;

    setIsMoving(true);
    try {
      await onMove(list.id, list.name);
      setIsOpen(false);
      // Update the current list ID after successful move
      setCurrentListId(list.id);
    } catch (err) {
      console.error('Move failed:', err);
    } finally {
      setIsMoving(false);
    }
  }, [onMove, currentListId]);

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
          disabled={disabled || isMoving}
        >
          <span className="text-muted-foreground/70">{currentListName}</span>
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
        ) : lists.length === 0 ? (
          <div className="px-2 py-3 text-sm text-muted-foreground">No lists available</div>
        ) : (
          <div className="space-y-0.5">
            {/* Current list indicator */}
            <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground border-b mb-1">
              Move to list
            </div>
            {/* Available lists */}
            {lists.map((list) => {
              const isCurrentList = list.id === currentListId;
              return (
                <button
                  key={list.id}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded-sm transition-colors",
                    "hover:bg-muted focus:bg-muted focus:outline-none",
                    isCurrentList && "bg-muted/50",
                    isMoving && "opacity-50 pointer-events-none"
                  )}
                  onClick={() => handleMove(list)}
                  disabled={isMoving || isCurrentList}
                >
                  {isCurrentList ? (
                    <Check className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-muted-foreground/30 flex-shrink-0" />
                  )}
                  <span className="flex-1 text-left truncate">{list.name}</span>
                </button>
              );
            })}
          </div>
        )}
        {isMoving && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-md">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
