'use client';

import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { SourceConfig, SOURCE_TYPE_LABELS } from '@/types';
import { Trash2, Loader2, GripVertical } from 'lucide-react';
import { EditSourceDialog } from './EditSourceDialog';
import { SourceIcon } from '@/components/shared/SourceIcon';
import { cn } from '@/lib/utils';

interface SourceListProps {
  sources: SourceConfig[];
  isLoading: boolean;
  onSourceDeleted: (sourceId: string) => void;
  onSourceUpdated: (source: SourceConfig) => void;
  onSourcesReordered?: (orderedIds: string[]) => void;
}


export function SourceList({
  sources,
  isLoading,
  onSourceDeleted,
  onSourceUpdated,
  onSourcesReordered,
}: SourceListProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingSource, setEditingSource] = useState<SourceConfig | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const dragNodeRef = useRef<HTMLDivElement | null>(null);

  const handleDragStart = (e: React.DragEvent, sourceId: string) => {
    setDraggedId(sourceId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', sourceId);
    // Add a slight delay to let the drag image render
    setTimeout(() => {
      if (dragNodeRef.current) {
        dragNodeRef.current.style.opacity = '0.5';
      }
    }, 0);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
    if (dragNodeRef.current) {
      dragNodeRef.current.style.opacity = '1';
    }
  };

  const handleDragOver = (e: React.DragEvent, sourceId: string) => {
    e.preventDefault();
    if (draggedId && draggedId !== sourceId) {
      setDragOverId(sourceId);
    }
  };

  const handleDragLeave = () => {
    setDragOverId(null);
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) return;

    // Calculate new order
    const currentOrder = sources.map(s => s.id);
    const draggedIndex = currentOrder.indexOf(draggedId);
    const targetIndex = currentOrder.indexOf(targetId);

    if (draggedIndex === -1 || targetIndex === -1) return;

    // Remove dragged item and insert at new position
    const newOrder = [...currentOrder];
    newOrder.splice(draggedIndex, 1);
    newOrder.splice(targetIndex, 0, draggedId);

    // Notify parent of new order
    onSourcesReordered?.(newOrder);

    setDraggedId(null);
    setDragOverId(null);
  };

  const handleDelete = async () => {
    if (!deletingId) return;

    setIsDeleting(true);
    try {
      const response = await fetch(`/api/sources/${deletingId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete source');
      }

      onSourceDeleted(deletingId);
    } catch (error) {
      console.error('Error deleting source:', error);
    } finally {
      setIsDeleting(false);
      setDeletingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (sources.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="text-muted-foreground">
          No sources configured yet. Add your first source to get started.
        </p>
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {sources.map((source) => {
          const isDragging = draggedId === source.id;
          const isDragOver = dragOverId === source.id;

          return (
            <Card
              key={source.id}
              ref={isDragging ? dragNodeRef : null}
              draggable
              onDragStart={(e) => handleDragStart(e, source.id)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => handleDragOver(e, source.id)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, source.id)}
              className={cn(
                "p-4 transition-all cursor-grab active:cursor-grabbing",
                isDragging && "opacity-50 scale-[0.98]",
                isDragOver && "ring-2 ring-primary ring-offset-2"
              )}
            >
              <div className="flex items-center gap-4">
                {/* Drag Handle */}
                <div className="flex-shrink-0 text-muted-foreground/50 hover:text-muted-foreground">
                  <GripVertical className="h-5 w-5" />
                </div>

                <SourceIcon
                  sourceType={source.sourceType}
                  color={source.color}
                  size="lg"
                  variant="circle"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium truncate">{source.displayName}</h3>
                    <Badge variant="secondary" className="text-xs">
                      {SOURCE_TYPE_LABELS[source.sourceType]}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    ID: {source.id}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingSource(source)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeletingId(source.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deletingId} onOpenChange={() => setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Source</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this source? This action cannot be
              undone and will remove all associated credentials.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Dialog */}
      {editingSource && (
        <EditSourceDialog
          source={editingSource}
          open={!!editingSource}
          onOpenChange={(open) => !open && setEditingSource(null)}
          onSourceUpdated={(updated) => {
            onSourceUpdated(updated);
            setEditingSource(null);
          }}
        />
      )}
    </>
  );
}
