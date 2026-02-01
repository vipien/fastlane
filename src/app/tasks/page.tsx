'use client';

import { TasksTable } from '@/components/tasks/TasksTable';

export default function TasksPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Tasks</h1>
          <p className="text-sm text-muted-foreground">
            Native tasks with multi-agent assignment
          </p>
        </div>

        <TasksTable />
      </div>
    </div>
  );
}
