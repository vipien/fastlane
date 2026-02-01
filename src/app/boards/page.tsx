import { BoardList } from '@/components/boards/BoardList';

export const dynamic = 'force-dynamic';

export default function BoardsPage() {
  return (
    <div className="p-6">
      <BoardList />
    </div>
  );
}
