import { KanbanBoard } from '@/components/kanban/KanbanBoard';

export const dynamic = 'force-dynamic';

export default async function BoardDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="p-6">
      <KanbanBoard boardId={id} />
    </div>
  );
}
