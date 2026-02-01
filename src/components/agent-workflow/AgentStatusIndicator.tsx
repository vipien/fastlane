'use client';

import { motion } from 'framer-motion';

export function AgentStatusIndicator({ status }: { status: 'idle' | 'working' | 'waiting' | 'offline' }) {
  if (status === 'offline') {
    return <div className="h-3 w-3 rounded-full bg-slate-500 opacity-60" />;
  }

  if (status === 'working') {
    return (
      <motion.div
        className="h-3 w-3 rounded-full bg-yellow-400"
        animate={{ boxShadow: ['0 0 0px #facc15', '0 0 12px #facc15', '0 0 0px #facc15'] }}
        transition={{ repeat: Infinity, duration: 2 }}
      />
    );
  }

  if (status === 'waiting') {
    return (
      <motion.div
        className="h-3 w-3 rounded-full border border-orange-400"
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 4, ease: 'linear' }}
      />
    );
  }

  return (
    <motion.div
      className="h-3 w-3 rounded-full bg-emerald-400"
      animate={{ boxShadow: ['0 0 0px #34d399', '0 0 10px #34d399', '0 0 0px #34d399'] }}
      transition={{ repeat: Infinity, duration: 3 }}
    />
  );
}
