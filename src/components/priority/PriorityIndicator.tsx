'use client';

import { ItemPriorityData, EISENHOWER_QUADRANTS, EisenhowerQuadrant } from '@/types';
import { cn } from '@/lib/utils';
import { AlertTriangle, Calendar, Users, Trash2 } from 'lucide-react';

interface PriorityIndicatorProps {
  priority?: ItemPriorityData;
  showScore?: boolean;
  showQuadrant?: boolean;
}

const QUADRANT_ICONS: Record<EisenhowerQuadrant, typeof AlertTriangle> = {
  'do-first': AlertTriangle,
  'schedule': Calendar,
  'delegate': Users,
  'eliminate': Trash2,
};

export function PriorityIndicator({ priority, showScore = true, showQuadrant = true }: PriorityIndicatorProps) {
  if (!priority) return null;

  const hasEisenhower = priority.eisenhowerQuadrant !== undefined;
  const hasScore = priority.computedScore !== undefined;

  if (!hasEisenhower && !hasScore) return null;

  const quadrant = priority.eisenhowerQuadrant;
  const Icon = quadrant ? QUADRANT_ICONS[quadrant] : null;
  const quadrantConfig = quadrant ? EISENHOWER_QUADRANTS[quadrant] : null;

  return (
    <div className="flex items-center gap-0.5 flex-shrink-0">
      {/* Eisenhower quadrant icon */}
      {showQuadrant && hasEisenhower && quadrant && Icon && quadrantConfig && (
        <div
          className="flex items-center justify-center h-5 w-5 rounded flex-shrink-0"
          style={{ backgroundColor: `${quadrantConfig.color}15` }}
          title={quadrantConfig.labelEs}
        >
          <Icon
            className="h-3 w-3"
            style={{ color: quadrantConfig.color }}
          />
        </div>
      )}

      {/* Score badge */}
      {showScore && hasScore && (
        <div
          className={cn(
            'flex items-center justify-center h-5 min-w-[20px] px-1 rounded',
            'bg-primary/10 text-primary'
          )}
          title={`Score: ${priority.computedScore}`}
        >
          <span className="text-[10px] font-bold leading-none">
            {priority.computedScore}
          </span>
        </div>
      )}
    </div>
  );
}
