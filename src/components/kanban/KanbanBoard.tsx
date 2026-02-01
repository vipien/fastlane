'use client';

import { useEffect, useMemo, useState } from 'react';
import { DragDropContext, DropResult } from '@hello-pangea/dnd';
import { KanbanColumn } from './KanbanColumn';
import { ColumnConfig } from '@/components/boards/ColumnConfig';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

interface BoardItem {
  id: string;
  name: string;
  description?: string | null;
}

interface ColumnItem {
  id: string;
  boardId: string;
  name: string;
  order: number;
}

interface CardItem {
  id: string;
  taskId: string;
  columnId: string;
  position: number;
}

interface TaskItem {
  id: string;
  title: string;
  description?: string | null;
  source?: string | null;
}

export function KanbanBoard({ boardId }: { boardId: string }) {
  const [board, setBoard] = useState<BoardItem | null>(null);
  const [columns, setColumns] = useState<ColumnItem[]>([]);
  const [cards, setCards] = useState<CardItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadBoard = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/boards/${boardId}`);
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setBoard(data.board);
      setColumns(data.columns || []);
      setCards(data.cards || []);
      setTasks(data.tasks || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBoard();
  }, [boardId]);

  const tasksById = useMemo(() => {
    const map: Record<string, TaskItem> = {};
    for (const t of tasks) map[t.id] = t;
    return map;
  }, [tasks]);

  const cardsByColumn = useMemo(() => {
    const map: Record<string, CardItem[]> = {};
    for (const col of columns) map[col.id] = [];
    for (const card of cards) {
      if (!map[card.columnId]) map[card.columnId] = [];
      map[card.columnId].push(card);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => a.position - b.position);
    }
    return map;
  }, [columns, cards]);

  const handleDragEnd = async (result: DropResult) => {
    const { destination, source, draggableId } = result;
    if (!destination) return;

    if (destination.droppableId === source.droppableId && destination.index === source.index) {
      return;
    }

    // Optimistic update
    setCards((prev) => {
      const next = [...prev];
      const card = next.find((c) => c.id === draggableId);
      if (!card) return prev;
      card.columnId = destination.droppableId;
      card.position = destination.index;
      return next;
    });

    await fetch(`/api/cards/${draggableId}/move`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        columnId: destination.droppableId,
        position: destination.index,
      }),
    });
  };

  if (loading) return <div className="text-sm text-muted-foreground">Cargando…</div>;
  if (!board) return <div className="text-sm text-muted-foreground">Board no encontrado.</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{board.name}</h1>
          {board.description && <p className="text-sm text-muted-foreground">{board.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <ColumnConfig boardId={boardId} onUpdated={loadBoard} />
          <Button variant="outline" asChild>
            <Link href="/boards">Volver</Link>
          </Button>
        </div>
      </div>

      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="flex gap-4 overflow-x-auto pb-2">
          {columns.map((col) => (
            <KanbanColumn
              key={col.id}
              columnId={col.id}
              name={col.name}
              cards={cardsByColumn[col.id] || []}
              tasksById={tasksById}
            />
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}
