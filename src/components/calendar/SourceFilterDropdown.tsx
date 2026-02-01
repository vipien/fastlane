'use client';

import { useCalendarStore, useItemCountBySource } from '@/stores/calendar-store';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SOURCE_TYPE_LABELS, SOURCE_TYPE_ICONS } from '@/types';
import { Filter, Settings, Calendar, Trello, MessageSquare } from 'lucide-react';
import Link from 'next/link';

// Icon map for source types
const IconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Calendar,
  Trello,
  MessageSquare,
};

export function SourceFilterDropdown() {
  const {
    sourceConfigs,
    enabledSourceIds,
    toggleSourceById,
    enableAllSources,
    disableAllSources,
    isDemo,
  } = useCalendarStore();

  // Calculate item counts per source
  const itemCounts = useItemCountBySource();

  const enabledCount = enabledSourceIds.size;
  const totalSources = sourceConfigs.length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Filter className="h-4 w-4" />
          <div className="flex gap-1">
            {sourceConfigs.slice(0, 5).map((source) => (
              <span
                key={source.id}
                className="w-2 h-2 rounded-full transition-opacity"
                style={{
                  backgroundColor: source.color,
                  opacity: enabledSourceIds.has(source.id) ? 1 : 0.25,
                }}
              />
            ))}
            {sourceConfigs.length > 5 && (
              <span className="text-xs text-muted-foreground">+{sourceConfigs.length - 5}</span>
            )}
          </div>
          {enabledCount < totalSources && totalSources > 0 && (
            <span className="text-xs text-muted-foreground">
              {enabledCount}/{totalSources}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        {sourceConfigs.length === 0 ? (
          <div className="p-2 text-sm text-muted-foreground text-center">
            No sources configured
          </div>
        ) : (
          <>
            {/* Quick actions */}
            <div className="flex gap-1 mb-2 px-1">
              <Button
                variant="ghost"
                size="sm"
                className="text-xs h-7 px-2"
                onClick={enableAllSources}
              >
                Select All
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs h-7 px-2"
                onClick={disableAllSources}
              >
                Clear All
              </Button>
            </div>

            <div className="space-y-0.5">
              {sourceConfigs.map((source) => {
                const IconComponent = IconMap[SOURCE_TYPE_ICONS[source.sourceType]] || Calendar;
                const count = itemCounts.get(source.id) || 0;

                return (
                  <label
                    key={source.id}
                    className="flex items-center gap-2 p-2 rounded-md hover:bg-muted/50 cursor-pointer transition-colors"
                  >
                    <Checkbox
                      checked={enabledSourceIds.has(source.id)}
                      onCheckedChange={() => toggleSourceById(source.id)}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: source.color }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm truncate">{source.displayName}</div>
                      <div className="text-xs text-muted-foreground">
                        {SOURCE_TYPE_LABELS[source.sourceType]}
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {count}
                    </span>
                  </label>
                );
              })}
            </div>

            {/* Settings link */}
            <div className="border-t mt-2 pt-2">
              <Link href="/settings" className="w-full">
                <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-muted-foreground">
                  <Settings className="h-4 w-4" />
                  Manage Sources
                  {isDemo && (
                    <span className="ml-auto text-xs bg-amber-500/10 text-amber-600 px-1.5 py-0.5 rounded">
                      Demo
                    </span>
                  )}
                </Button>
              </Link>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
