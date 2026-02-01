'use client';

import { AgentSwimlane } from '@/components/agent-workflow/AgentSwimlane';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

const MOCK_AGENTS = [
  { id: 'lara', name: 'Lara', avatar: '/favicon.ico', status: 'working', taskCount: 3 },
  { id: 'neo', name: 'Neo', avatar: '/favicon.ico', status: 'idle', taskCount: 1 },
  { id: 'vera', name: 'Vera', avatar: '/favicon.ico', status: 'waiting', taskCount: 0 },
];

const MOCK_TASKS = [
  { id: 't1', title: 'Definir spec', assigneeAgentId: 'lara' },
  { id: 't2', title: 'Implementar UI', assigneeAgentId: 'neo' },
  { id: 't3', title: 'QA', assigneeAgentId: 'lara' },
];

export default function AgentWorkflowPage() {
  const [filter, setFilter] = useState<'today' | 'week' | 'all'>('today');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Agent Workflow</h1>
          <p className="text-sm text-slate-400">Swimlanes por agente</p>
        </div>
        <div className="flex gap-2">
          <Button variant={filter === 'today' ? 'default' : 'outline'} onClick={() => setFilter('today')}>Hoy</Button>
          <Button variant={filter === 'week' ? 'default' : 'outline'} onClick={() => setFilter('week')}>Semana</Button>
          <Button variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>Todo</Button>
        </div>
      </header>

      <div className="space-y-4">
        {MOCK_AGENTS.map((agent) => (
          <AgentSwimlane
            key={agent.id}
            agent={agent}
            tasks={MOCK_TASKS.filter((t) => t.assigneeAgentId === agent.id)}
          />
        ))}
      </div>
    </div>
  );
}
