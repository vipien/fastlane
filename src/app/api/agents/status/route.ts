import { NextResponse } from 'next/server';
import { db } from '@/db';
import { nativeTasks, boardCards } from '@/db/schema';
import { eq, and, isNotNull, sql } from 'drizzle-orm';
import { getGatewayClient, initGatewayClient } from '@/lib/gateway';
import { loadGatewayConfig } from '@/lib/gateway/config';
import type { AgentStatus } from '@/lib/gateway/types';

export const dynamic = 'force-dynamic';

// Gateway client initialization state
let initPromise: Promise<void> | null = null;
let initError: Error | null = null;

async function ensureGatewayConnected(): Promise<void> {
  if (initError) {
    throw initError;
  }
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const config = loadGatewayConfig();
        await initGatewayClient(config);
      } catch (err) {
        initError = err as Error;
        throw err;
      }
    })();
  }
  await initPromise;
}

function deriveStatus(updatedAt: number): AgentStatus {
  const now = Date.now();
  const diffMinutes = (now - updatedAt) / 60000;
  if (diffMinutes < 2) return 'busy';
  if (diffMinutes < 30) return 'idle';
  return 'offline';
}

function extractAgentIdFromSessionKey(sessionKey: string): string | null {
  const match = sessionKey.match(/^agent:([^:]+):main$/);
  return match ? match[1] : null;
}

interface AgentStatusInfo {
  id: string;
  name: string;
  status: AgentStatus;
  taskCount: number;
  activeTaskId?: string;
  activeTaskTitle?: string;
}

// GET /api/agents/status
export async function GET() {
  try {
    // Get task counts per agent from native_tasks
    const taskCounts = await db
      .select({
        agentId: nativeTasks.agentId,
        count: sql<number>`count(*)`.as('count'),
      })
      .from(nativeTasks)
      .where(and(
        eq(nativeTasks.isComplete, false),
        isNotNull(nativeTasks.agentId)
      ))
      .groupBy(nativeTasks.agentId);

    // Also count from board_cards (assigneeAgentId)
    const cardCounts = await db
      .select({
        agentId: boardCards.assigneeAgentId,
        count: sql<number>`count(*)`.as('count'),
      })
      .from(boardCards)
      .where(isNotNull(boardCards.assigneeAgentId))
      .groupBy(boardCards.assigneeAgentId);

    // Merge counts (dedupe by taskId would be better but this is MVP)
    const countMap = new Map<string, number>();
    for (const { agentId, count } of taskCounts) {
      if (agentId) countMap.set(agentId, (countMap.get(agentId) || 0) + count);
    }
    for (const { agentId, count } of cardCounts) {
      if (agentId) countMap.set(agentId, (countMap.get(agentId) || 0) + count);
    }

    // Try to get live status from Gateway
    let sessionMap = new Map<string, { status: AgentStatus; name: string }>();
    try {
      await ensureGatewayConnected();
      const client = getGatewayClient();
      const [agentsResult, sessionsResult] = await Promise.all([
        client.agentsList(),
        client.sessionsList({ limit: 100, activeMinutes: 60 * 24 }),
      ]);

      // Build session status map
      for (const session of sessionsResult.sessions) {
        const agentId = extractAgentIdFromSessionKey(session.key);
        if (agentId) {
          sessionMap.set(agentId, {
            status: deriveStatus(session.updatedAt),
            name: agentId,
          });
        }
      }

      // Add configured agents that might not have sessions
      for (const agent of agentsResult.agents) {
        if (!sessionMap.has(agent.id)) {
          sessionMap.set(agent.id, {
            status: 'offline',
            name: agent.identity?.name || agent.name || agent.id,
          });
        } else {
          // Update name from config
          const existing = sessionMap.get(agent.id)!;
          existing.name = agent.identity?.name || agent.name || agent.id;
        }
      }
    } catch (err) {
      console.warn('[agents/status] Gateway unavailable:', (err as Error).message);
      // Fall back to task-based agent list
      for (const agentId of countMap.keys()) {
        sessionMap.set(agentId, { status: 'offline', name: agentId });
      }
    }

    // Build final agent status list
    const agents: AgentStatusInfo[] = [];
    const allAgentIds = new Set([...sessionMap.keys(), ...countMap.keys()]);

    for (const agentId of allAgentIds) {
      const sessionInfo = sessionMap.get(agentId);
      agents.push({
        id: agentId,
        name: sessionInfo?.name || capitalize(agentId),
        status: sessionInfo?.status || 'offline',
        taskCount: countMap.get(agentId) || 0,
      });
    }

    // Sort by name
    agents.sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({ agents });
  } catch (error) {
    console.error('Error fetching agent status:', error);
    return NextResponse.json({ error: 'Failed to fetch status' }, { status: 500 });
  }
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
