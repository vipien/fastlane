'use client';

import { motion } from 'framer-motion';

export function AgentStatusIndicator({ status }: { status: 'idle' | 'busy' | 'offline' }) {
  if (status === 'offline') {
    return <div className="h-3 w-3 rounded-full bg-muted-foreground/50" />;
  }

  if (status === 'busy') {
    return (
      <motion.div
        className="h-3 w-3 rounded-full bg-yellow-500"
        animate={{ boxShadow: ['0 0 0px #eab308', '0 0 8px #eab308', '0 0 0px #eab308'] }}
        transition={{ repeat: Infinity, duration: 2 }}
      />
    );
  }

  // idle
  return (
    <motion.div
      className="h-3 w-3 rounded-full bg-emerald-500"
      animate={{ boxShadow: ['0 0 0px #10b981', '0 0 8px #10b981', '0 0 0px #10b981'] }}
      transition={{ repeat: Infinity, duration: 3 }}
    />
  );
}
