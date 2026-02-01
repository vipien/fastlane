'use client';

import { motion } from 'framer-motion';
import { AgentStatusIndicator } from './AgentStatusIndicator';

interface Agent {
  id: string;
  name: string;
  avatar: string;
  status: 'idle' | 'working' | 'waiting' | 'offline';
  taskCount: number;
}

interface Task {
  id: string;
  title: string;
  assigneeAgentId: string;
}

export function AgentSwimlane({ agent, tasks }: { agent: Agent; tasks: Task[] }) {
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-4">
      <div className="flex items-center gap-3 mb-3">
        <div className="h-8 w-8 rounded-full bg-slate-700" />
        <div>
          <div className="text-sm font-medium">{agent.name}</div>
          <div className="text-xs text-slate-400">{agent.taskCount} tareas</div>
        </div>
        <AgentStatusIndicator status={agent.status} />
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2">
        {tasks.map((task) => (
          <motion.div
            key={task.id}
            layoutId={task.id}
            className="min-w-[180px] rounded-md bg-slate-900 border border-slate-700 p-3 text-sm"
            whileHover={{ scale: 1.02 }}
          >
            {task.title}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
