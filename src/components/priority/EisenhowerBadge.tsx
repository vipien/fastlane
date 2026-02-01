'use client';

import { Badge } from '@/components/ui/badge';
import { EisenhowerQuadrant, EISENHOWER_QUADRANTS } from '@/types';
import { AlertTriangle, Calendar, Users, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EisenhowerBadgeProps {
  quadrant: EisenhowerQuadrant;
  size?: 'sm' | 'default';
  showIcon?: boolean;
}

const QUADRANT_ICONS = {
  'do-first': AlertTriangle,
  'schedule': Calendar,
  'delegate': Users,
  'eliminate': Trash2,
};

export function EisenhowerBadge({ quadrant, size = 'default', showIcon = true }: EisenhowerBadgeProps) {
  const config = EISENHOWER_QUADRANTS[quadrant];
  const Icon = QUADRANT_ICONS[quadrant];

  return (
    <Badge
      className={cn(
        'text-white border-0',
        size === 'sm' && 'text-[10px] px-1.5 py-0'
      )}
      style={{ backgroundColor: config.color }}
    >
      {showIcon && <Icon className={cn('mr-1', size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3')} />}
      {config.labelEs}
    </Badge>
  );
}
