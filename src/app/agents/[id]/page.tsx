'use client';

import { use } from 'react';
import Link from 'next/link';
import { AgentLogs } from '@/components/agents/AgentLogs';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

// Agent display names
const AGENT_NAMES: Record<string, string> = {
  lara: 'Lara',
  neo: 'Neo',
  vera: 'Vera',
  max: 'Max',
  mia: 'Mia',
  atlas: 'Atlas',
};

export default function AgentLogsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const name = AGENT_NAMES[id] || id;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button asChild variant="ghost" size="icon">
              <Link href="/agents">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
            <div>
              <h1 className="text-2xl font-semibold">{name}</h1>
              <p className="text-sm text-muted-foreground">
                Session: agent:{id === 'lara' ? 'main' : id}:main
              </p>
            </div>
          </div>
          <Button asChild variant="outline">
            <Link href="/">Back to Calendar</Link>
          </Button>
        </div>

        <AgentLogs agentId={id} pollMs={3000} />
      </div>
    </div>
  );
}
