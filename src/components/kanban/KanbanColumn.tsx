'use client';

import { Droppable } from '@hello-pangea/dnd';
import { KanbanCard } from './KanbanCard';

interface TaskItem {
  id: string;
  title: string;
  description?: string | null;
  source?: string | null;
}

interface CardItem {
  id: string;
  taskId: string;
  position: number;
}

interface KanbanColumnProps {
  columnId: string;
  name: string;
  cards: CardItem[];
  tasksById: Record<string, TaskItem>;
}

export function KanbanColumn({ columnId, name, cards, tasksById }: KanbanColumnProps) {
  return (
    <div className="w-72 flex-shrink-0">
      <div className="mb-2 text-sm font-semibold">{name}</div>
      <Droppable droppableId={columnId}>
        {(provided) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className="space-y-2 min-h-[60px] rounded-md border bg-muted/30 p-2"
          >
            {cards.map((card, index) => {
              const task = tasksById[card.taskId];
              if (!task) return null;
              return <KanbanCard key={card.id} cardId={card.id} index={index} task={task} />;
            })}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
}
