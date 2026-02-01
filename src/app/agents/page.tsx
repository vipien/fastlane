'use client';

import { AgentsList } from '@/components/agents/AgentsList';

export default function AgentsPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Agents</h1>
          <p className="text-sm text-muted-foreground">
            Live status from OpenClaw Gateway
          </p>
        </div>

        <AgentsList pollMs={5000} />
      </div>
    </div>
  );
}
