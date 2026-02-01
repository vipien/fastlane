'use client';

import { useState, forwardRef } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { JiraStatusDropdown } from '@/components/jira/JiraStatusDropdown';
import { PriorityIndicator } from '@/components/priority/PriorityIndicator';
import { PriorityPopover } from '@/components/priority/PriorityPopover';
import { SourceIcon } from '@/components/shared/SourceIcon';
import { UnifiedCalendarItem, ItemPriorityData } from '@/types';
import {
  ExternalLink,
  GripVertical,
  Flag,
  Pencil,
  Play,
  Square
} from 'lucide-react';
import { useTimeTrackingStore } from '@/stores/time-tracking-store';
import { cn } from '@/lib/utils';

function getTrelloLabelColor(color: string): string {
  const colors: Record<string, string> = {
    green: '#61bd4f',
    yellow: '#f2d600',
    orange: '#ff9f1a',
    red: '#eb5a46',
    purple: '#c377e0',
    blue: '#0079bf',
    sky: '#00c2e0',
    lime: '#51e898',
    pink: '#ff78cb',
    black: '#344563',
  };
  return colors[color] || '#9ca3af';
}

export interface TaskCardProps {
  item: UnifiedCalendarItem;
  isHighlighted?: boolean;

  // Completion handlers
  onToggleComplete?: (isComplete: boolean) => void;
  onComplete?: () => void; // For Slack items (removes emoji)
  onJiraTransition?: (transitionId: string, transitionName: string, toStatus: string, toCategory: string) => Promise<void>;

  // Priority handlers
  priority?: ItemPriorityData;
  onPriorityChange?: (priority: Partial<ItemPriorityData>) => void;
  onPriorityClear?: () => void;

  // Click handler for opening detail modal
  onItemClick?: () => void;

  // Edit handler for app tasks
  onEdit?: () => void;

  // Drag configuration
  dragDataAttribute?: string; // e.g., 'data-dragging-unscheduled-item' or 'data-dragging-next-item'

  // Visual options
  showColoredBorder?: boolean;
  sourceColor?: string;

  // Metadata display options
  showDetailedMetadata?: boolean; // Show full metadata (board/list for Trello, project for JIRA)
  showSourceIndicator?: boolean; // Show source icon and name (for Next panel)
  sourceDisplayName?: string;

  // Time tracking option
  showTimeTracking?: boolean; // Show play/stop button for time tracking (default: true)
}

export const TaskCard = forwardRef<HTMLDivElement, TaskCardProps>(
  ({
    item,
    isHighlighted,
    onToggleComplete,
    onComplete,
    onJiraTransition,
    priority,
    onPriorityChange,
    onPriorityClear,
    onItemClick,
    onEdit,
    dragDataAttribute = 'data-dragging-item',
    showColoredBorder = false,
    sourceColor,
    showDetailedMetadata = true,
    showSourceIndicator = false,
    sourceDisplayName,
    showTimeTracking = true,
  }, ref) => {
    const [isCompleting, setIsCompleting] = useState(false);
    const { isTracking, getActiveSession, startTracking, stopTracking, isOnBreak } = useTimeTrackingStore();
    const isCurrentlyTracking = isTracking(item.id);
    const activeSession = getActiveSession(item.id);

    const handleToggleComplete = (checked: boolean) => {
      if (checked) {
        // Show check animation first, then update store after delay
        setIsCompleting(true);
        setTimeout(() => {
          if (onComplete) {
            // Slack: just complete (removes emoji)
            onComplete();
          } else if (onToggleComplete) {
            // Trello/Jira: toggle completion state
            onToggleComplete(checked);
          }
        }, 400);
      } else if (onToggleComplete) {
        // Only Trello supports unchecking
        onToggleComplete(checked);
      }
    };

    const isItemComplete =
      (item.metadata.type === 'trello' && item.metadata.isComplete) ||
      (item.metadata.type === 'jira' && item.metadata.isComplete) ||
      (item.metadata.type === 'slack' && item.metadata.isComplete) ||
      (item.metadata.type === 'app' && item.metadata.isComplete);

    return (
      <div
        ref={ref}
        draggable={!isCompleting}
        onDragStart={(e) => {
          if (isCompleting) {
            e.preventDefault();
            return;
          }
          e.dataTransfer.setData('application/json', JSON.stringify(item));
          e.dataTransfer.effectAllowed = 'move';

          // Set drag attribute
          document.body.setAttribute(dragDataAttribute, 'true');
          document.body.setAttribute('data-dragging-event-data', JSON.stringify(item));

          // Clean up when drag ends
          const cleanup = () => {
            document.body.removeAttribute(dragDataAttribute);
            document.body.removeAttribute('data-dragging-event-data');
            document.removeEventListener('dragend', cleanup);
            document.removeEventListener('drop', cleanup);
          };
          document.addEventListener('dragend', cleanup);
          document.addEventListener('drop', cleanup);
        }}
        onClick={isCompleting ? undefined : onItemClick}
        className={cn(
          "w-full max-w-full min-w-0 overflow-hidden p-2.5 rounded-lg border bg-card hover:shadow-sm transition-all cursor-grab active:cursor-grabbing group",
          isHighlighted && "recently-added-highlight",
          isCompleting && "opacity-50 scale-95 pointer-events-none"
        )}
        style={showColoredBorder && sourceColor ? { borderLeftColor: sourceColor, borderLeftWidth: 3 } : undefined}
      >
        <div className="flex items-start gap-2">
          {/* Left column: Drag handle, Source icon, Checkbox */}
          <div className="flex flex-col items-center gap-1 flex-shrink-0">
            <GripVertical className="h-4 w-4 flex-shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" />
            <SourceIcon
              sourceType={item.sourceType}
              color={sourceColor || item.color}
              size="xs"
              variant="badge"
            />
            {(onToggleComplete || onComplete) && (
              <Checkbox
                checked={isCompleting || isItemComplete || false}
                onCheckedChange={handleToggleComplete}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="flex-shrink-0"
                disabled={isCompleting}
              />
            )}
          </div>

          <div className="flex-1 min-w-0">
            {/* Title with strikethrough for completed items */}
            <div className="flex items-start gap-1">
              <p className={cn(
                "text-sm font-medium line-clamp-2 break-words flex-1",
                isItemComplete && "line-through opacity-60"
              )}>
                {item.title}
              </p>
              <PriorityIndicator priority={priority} />
            </div>

            {/* Trello metadata */}
            {item.metadata.type === 'trello' && showDetailedMetadata && (
              <div className="mt-1 space-y-1">
                <p className="text-xs text-muted-foreground break-words">
                  {item.metadata.boardName} • {item.metadata.listName}
                </p>
                {item.metadata.labels && item.metadata.labels.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {item.metadata.labels.map((label, idx) => (
                      <span
                        key={idx}
                        className="inline-block max-w-full text-[10px] px-1.5 py-0.5 rounded text-white break-words"
                        style={{ backgroundColor: getTrelloLabelColor(label.color) }}
                      >
                        {label.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Jira metadata */}
            {item.metadata.type === 'jira' && (
              <div className="mt-1 space-y-0.5">
                {showDetailedMetadata && (
                  <p className="text-xs text-muted-foreground break-words">
                    {item.metadata.issueKey} • {item.metadata.projectName}
                  </p>
                )}
                {!showDetailedMetadata && (
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-muted-foreground truncate">
                      {item.metadata.issueKey}
                    </span>
                  </div>
                )}
                <div className="text-xs text-muted-foreground/70 break-words flex items-center gap-1">
                  <span>{item.metadata.issueType}</span>
                  <span>•</span>
                  {onJiraTransition ? (
                    <JiraStatusDropdown
                      item={item}
                      onTransition={onJiraTransition}
                      disabled={isCompleting}
                    />
                  ) : (
                    <span>{item.metadata.status}</span>
                  )}
                </div>
              </div>
            )}

            {/* Slack metadata */}
            {item.metadata.type === 'slack' && item.metadata.channelName && showDetailedMetadata && (
              <p className="text-xs text-muted-foreground mt-1 break-words">
                #{item.metadata.channelName}
              </p>
            )}

            {/* Source indicator text (used in Next panel) - icon is now always shown above */}
            {showSourceIndicator && sourceDisplayName && (
              <div className="flex items-center gap-1 mt-1">
                <span className="text-xs text-muted-foreground truncate">
                  {sourceDisplayName}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1 flex-shrink-0">
            {/* Time tracking button */}
            {showTimeTracking && (
              <Button
                variant="ghost"
                size="sm"
                className={cn(
                  "h-6 w-6 p-0 transition-opacity",
                  isCurrentlyTracking
                    ? "opacity-100 text-red-500 hover:text-red-600 hover:bg-red-50"
                    : "opacity-0 group-hover:opacity-100 text-green-600 hover:text-green-700 hover:bg-green-50"
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isCurrentlyTracking && activeSession) {
                    stopTracking(activeSession.id);
                  } else {
                    // Start paused if currently on break
                    startTracking(item, isOnBreak);
                  }
                }}
                title={isCurrentlyTracking ? 'Detener tiempo' : (isOnBreak ? 'Iniciar tiempo (pausado)' : 'Iniciar tiempo')}
              >
                {isCurrentlyTracking ? (
                  <Square className="h-3 w-3 fill-current" />
                ) : (
                  <Play className="h-3 w-3 fill-current" />
                )}
              </Button>
            )}

            {/* Priority popover */}
            {onPriorityChange && (
              <div onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                <PriorityPopover
                  priority={priority}
                  onSave={onPriorityChange}
                  onClear={onPriorityClear}
                  disabled={isCompleting}
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn(
                      "h-5 w-5 p-0 transition-opacity",
                      (priority?.eisenhowerQuadrant || priority?.computedScore !== undefined)
                        ? "opacity-100 text-primary"
                        : "opacity-0 group-hover:opacity-100"
                    )}
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </Button>
                </PriorityPopover>
              </div>
            )}

            {/* Edit button for app tasks */}
            {onEdit && item.sourceType === 'app' && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
              >
                <Pencil className="h-3 w-3" />
              </Button>
            )}

            {/* External link */}
            {item.sourceUrl && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                asChild
              >
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }
);

TaskCard.displayName = 'TaskCard';
