import { KanbanBoard } from '@/components/kanban/KanbanBoard';

export const dynamic = 'force-dynamic';

export default function BoardDetailPage({ params }: { params: { id: string } }) {
  return (
    <div className="p-6">
      <KanbanBoard boardId={params.id} />
    </div>
  );
}
