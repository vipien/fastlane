'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Draggable } from '@hello-pangea/dnd';

interface TaskItem {
  id: string;
  title: string;
  description?: string | null;
  source?: string | null;
}

interface KanbanCardProps {
  cardId: string;
  index: number;
  task: TaskItem;
}

const SOURCE_LABELS: Record<string, string> = {
  native: 'Native',
  trello: 'Trello',
  slack: 'Slack',
  gcal: 'GCal',
};

export function KanbanCard({ cardId, index, task }: KanbanCardProps) {
  const label = task.source ? SOURCE_LABELS[task.source] ?? task.source : 'Native';

  return (
    <Draggable draggableId={cardId} index={index}>
      {(provided) => (
        <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}>
          <Card className="shadow-sm">
            <CardContent className="p-3 space-y-2">
              <div className="text-sm font-medium">{task.title}</div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-xs">{label}</Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </Draggable>
  );
}
