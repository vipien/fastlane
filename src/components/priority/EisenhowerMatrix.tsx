'use client';

import { useState } from 'react';
import { EisenhowerQuadrant, EISENHOWER_QUADRANTS } from '@/types';
import { cn } from '@/lib/utils';
import { AlertTriangle, Calendar, Users, Trash2, Flame, Clock, Check } from 'lucide-react';

interface EisenhowerMatrixProps {
  selectedQuadrant?: EisenhowerQuadrant;
  onSelect: (quadrant: EisenhowerQuadrant | undefined) => void;
  disabled?: boolean;
  size?: 'sm' | 'default';
}

const QUADRANT_CONFIG: Record<EisenhowerQuadrant, {
  icon: typeof AlertTriangle;
  bgSelected: string;
  bgHover: string;
  borderColor: string;
}> = {
  'do-first': {
    icon: AlertTriangle,
    bgSelected: 'bg-red-500/25',
    bgHover: 'hover:bg-red-500/10',
    borderColor: 'border-red-500',
  },
  'schedule': {
    icon: Calendar,
    bgSelected: 'bg-blue-500/25',
    bgHover: 'hover:bg-blue-500/10',
    borderColor: 'border-blue-500',
  },
  'delegate': {
    icon: Users,
    bgSelected: 'bg-amber-500/25',
    bgHover: 'hover:bg-amber-500/10',
    borderColor: 'border-amber-500',
  },
  'eliminate': {
    icon: Trash2,
    bgSelected: 'bg-gray-500/25',
    bgHover: 'hover:bg-gray-500/10',
    borderColor: 'border-gray-500',
  },
};

export function EisenhowerMatrix({ selectedQuadrant, onSelect, disabled, size = 'default' }: EisenhowerMatrixProps) {
  const [hoveredQuadrant, setHoveredQuadrant] = useState<EisenhowerQuadrant | null>(null);

  const handleClick = (quadrant: EisenhowerQuadrant) => {
    if (disabled) return;
    // Toggle off if clicking the same quadrant
    onSelect(selectedQuadrant === quadrant ? undefined : quadrant);
  };

  const isSmall = size === 'sm';

  return (
    <div className={cn(
      "relative select-none",
      isSmall ? "w-full max-w-[220px]" : "w-full max-w-[300px]"
    )}>
      {/* Axis labels */}
      <div className="absolute -left-1 top-1/2 -translate-y-1/2 -translate-x-full flex flex-col items-center gap-1">
        <div className={cn(
          "writing-mode-vertical rotate-180 text-muted-foreground font-medium tracking-wider flex items-center gap-1",
          isSmall ? "text-[9px]" : "text-[10px]"
        )}
        style={{ writingMode: 'vertical-rl' }}
        >
          <Flame className={cn("rotate-180", isSmall ? "h-2.5 w-2.5" : "h-3 w-3")} />
          URGENTE
        </div>
      </div>

      <div className={cn(
        "absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full text-muted-foreground font-medium tracking-wider flex items-center gap-1",
        isSmall ? "text-[9px]" : "text-[10px]"
      )}>
        <Clock className={isSmall ? "h-2.5 w-2.5" : "h-3 w-3"} />
        IMPORTANTE
      </div>

      {/* Matrix grid */}
      <div className={cn(
        "grid grid-cols-2 gap-1.5 p-1.5 rounded-xl bg-muted/50 border",
        isSmall ? "ml-5 mt-5" : "ml-7 mt-6"
      )}>
        {/* Row labels on the side */}
        <div className="absolute left-0 flex flex-col justify-around h-full pointer-events-none"
          style={{ top: isSmall ? '20px' : '24px', height: isSmall ? 'calc(100% - 20px)' : 'calc(100% - 24px)' }}
        >
          <span className={cn(
            "text-muted-foreground/70 font-medium pl-0.5",
            isSmall ? "text-[8px]" : "text-[9px]"
          )}>Sí</span>
          <span className={cn(
            "text-muted-foreground/70 font-medium pl-0.5",
            isSmall ? "text-[8px]" : "text-[9px]"
          )}>No</span>
        </div>

        {/* Column labels on top */}
        <div className="absolute top-0 flex justify-around w-full pointer-events-none"
          style={{ left: isSmall ? '20px' : '28px', width: isSmall ? 'calc(100% - 20px)' : 'calc(100% - 28px)' }}
        >
          <span className={cn(
            "text-muted-foreground/70 font-medium",
            isSmall ? "text-[8px]" : "text-[9px]"
          )}>Sí</span>
          <span className={cn(
            "text-muted-foreground/70 font-medium",
            isSmall ? "text-[8px]" : "text-[9px]"
          )}>No</span>
        </div>

        {(['do-first', 'schedule', 'delegate', 'eliminate'] as EisenhowerQuadrant[]).map((quadrant) => {
          const config = QUADRANT_CONFIG[quadrant];
          const quadrantData = EISENHOWER_QUADRANTS[quadrant];
          const Icon = config.icon;
          const isSelected = selectedQuadrant === quadrant;
          const isHovered = hoveredQuadrant === quadrant;

          return (
            <button
              key={quadrant}
              onClick={() => handleClick(quadrant)}
              onMouseEnter={() => setHoveredQuadrant(quadrant)}
              onMouseLeave={() => setHoveredQuadrant(null)}
              disabled={disabled}
              className={cn(
                "relative flex flex-col items-center justify-center rounded-lg transition-all duration-200 border-2",
                isSmall ? "p-2.5 min-h-[70px]" : "p-4 min-h-[90px]",
                isSelected
                  ? `${config.bgSelected} ${config.borderColor} shadow-md`
                  : `bg-background/50 border-transparent ${config.bgHover}`,
                isSelected && "scale-[1.02]",
                !disabled && "cursor-pointer",
                disabled && "opacity-50 cursor-not-allowed"
              )}
            >
              {/* Selection checkmark */}
              {isSelected && (
                <div
                  className="absolute top-1.5 right-1.5 rounded-full p-0.5"
                  style={{ backgroundColor: quadrantData.color }}
                >
                  <Check className="h-3 w-3 text-white" strokeWidth={3} />
                </div>
              )}

              <Icon
                className={cn(
                  "transition-all duration-200",
                  isSmall ? "h-5 w-5 mb-1.5" : "h-6 w-6 mb-2",
                  isSelected ? "scale-110" : isHovered ? "scale-105" : ""
                )}
                style={{ color: quadrantData.color }}
              />
              <span
                className={cn(
                  "font-semibold text-center leading-tight transition-colors",
                  isSmall ? "text-[10px]" : "text-xs",
                  isSelected ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {quadrantData.labelEs}
              </span>

              {/* Hover tooltip with description */}
              {isHovered && !isSmall && !isSelected && (
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 translate-y-full z-10 pointer-events-none">
                  <div className="bg-popover text-popover-foreground text-[10px] px-2 py-1 rounded shadow-lg border whitespace-nowrap">
                    {getQuadrantDescription(quadrant)}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Clear button when selected */}
      {selectedQuadrant && !disabled && (
        <button
          onClick={() => onSelect(undefined)}
          className={cn(
            "absolute -bottom-1 right-0 translate-y-full text-muted-foreground hover:text-destructive transition-colors underline underline-offset-2",
            isSmall ? "text-[10px] mt-1.5" : "text-xs mt-2"
          )}
        >
          Limpiar
        </button>
      )}
    </div>
  );
}

function getQuadrantDescription(quadrant: EisenhowerQuadrant): string {
  switch (quadrant) {
    case 'do-first':
      return 'Urgente e importante: ¡Hazlo ahora!';
    case 'schedule':
      return 'Importante pero no urgente: Agéndalo';
    case 'delegate':
      return 'Urgente pero no importante: Delégalo';
    case 'eliminate':
      return 'Ni urgente ni importante: Elimínalo';
  }
}
