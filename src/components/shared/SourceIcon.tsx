'use client';

import { SourceType } from '@/types';
import { Calendar, Trello, MessageSquare, Bug, ListTodo, LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

// Consistent icon mapping for all source types
const SOURCE_ICONS: Record<SourceType, LucideIcon> = {
  google_calendar: Calendar,
  outlook_calendar: Calendar,
  trello: Trello,
  slack: MessageSquare, // Using MessageSquare consistently (not Bookmark)
  jira: Bug,
  app: ListTodo,
};

interface SourceIconProps {
  sourceType: SourceType;
  color?: string;
  size?: 'xs' | 'sm' | 'default' | 'lg';
  variant?: 'plain' | 'badge' | 'circle';
  className?: string;
}

const SIZE_CONFIG = {
  xs: {
    icon: 'h-3 w-3',
    badge: 'h-4 w-4 p-0.5',
    circle: 'h-5 w-5 p-1',
  },
  sm: {
    icon: 'h-3.5 w-3.5',
    badge: 'h-5 w-5 p-0.5',
    circle: 'h-6 w-6 p-1',
  },
  default: {
    icon: 'h-4 w-4',
    badge: 'h-6 w-6 p-1',
    circle: 'h-8 w-8 p-1.5',
  },
  lg: {
    icon: 'h-5 w-5',
    badge: 'h-8 w-8 p-1.5',
    circle: 'h-10 w-10 p-2',
  },
};

export function SourceIcon({
  sourceType,
  color,
  size = 'default',
  variant = 'plain',
  className,
}: SourceIconProps) {
  const Icon = SOURCE_ICONS[sourceType];
  const sizeConfig = SIZE_CONFIG[size];

  if (variant === 'plain') {
    return (
      <Icon
        className={cn(sizeConfig.icon, className)}
        style={color ? { color } : undefined}
      />
    );
  }

  if (variant === 'badge') {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded flex-shrink-0',
          sizeConfig.badge,
          className
        )}
        style={{
          backgroundColor: color ? `${color}15` : 'var(--muted)',
        }}
      >
        <Icon
          className={sizeConfig.icon}
          style={color ? { color } : undefined}
        />
      </div>
    );
  }

  // variant === 'circle'
  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-full flex-shrink-0',
        sizeConfig.circle,
        className
      )}
      style={{
        backgroundColor: color ? `${color}20` : 'var(--muted)',
      }}
    >
      <Icon
        className={sizeConfig.icon}
        style={color ? { color } : undefined}
      />
    </div>
  );
}

// Export the icon mapping for components that need direct access
export { SOURCE_ICONS };
