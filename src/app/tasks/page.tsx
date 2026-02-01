'use client';

import Link from 'next/link';
import { TasksTable } from '@/components/tasks/TasksTable';
import { Button } from '@/components/ui/button';

export default function TasksPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Tasks</h1>
            <p className="text-sm text-muted-foreground">
              Native tasks with multi-agent assignment
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/">Back to Calendar</Link>
          </Button>
        </div>

        <TasksTable />
      </div>
    </div>
  );
}
