/**
 * GET /api/agents
 * 
 * Returns list of OpenClaw agents with status derived from Gateway sessions.
 */

import { NextResponse } from 'next/server';
import { getGatewayClient, initGatewayClient } from '@/lib/gateway';
import { loadGatewayConfig } from '@/lib/gateway/config';
import type { Agent, AgentStatus, Session } from '@/lib/gateway/types';

// Agent ID mapping (session key patterns)
const AGENT_MAPPING: Record<string, { name: string; sessionKeyPattern: string }> = {
  lara: { name: 'Lara', sessionKeyPattern: 'agent:main:main' },
  neo: { name: 'Neo', sessionKeyPattern: 'agent:neo:main' },
  vera: { name: 'Vera', sessionKeyPattern: 'agent:vera:main' },
  max: { name: 'Max', sessionKeyPattern: 'agent:max:main' },
  mia: { name: 'Mia', sessionKeyPattern: 'agent:mia:main' },
  atlas: { name: 'Atlas', sessionKeyPattern: 'agent:atlas:main' },
};

/**
 * Derive agent status from session updatedAt
 */
function deriveStatus(updatedAt: number): AgentStatus {
  const now = Date.now();
  const diffMinutes = (now - updatedAt) / 60000;

  if (diffMinutes < 2) return 'busy';
  if (diffMinutes < 30) return 'idle';
  return 'offline';
}

/**
 * Extract agent ID from session key
 */
function extractAgentId(sessionKey: string): string | null {
  // Pattern: agent:<id>:main
  const match = sessionKey.match(/^agent:([^:]+):main$/);
  if (!match) return null;
  
  // Special case: 'main' agent ID maps to 'lara'
  const rawId = match[1];
  return rawId === 'main' ? 'lara' : rawId;
}

/**
 * Map session to Agent
 */
function sessionToAgent(session: Session): Agent | null {
  const agentId = extractAgentId(session.key);
  if (!agentId) return null;

  const mapping = AGENT_MAPPING[agentId];
  if (!mapping) return null;

  return {
    id: agentId,
    name: mapping.name,
    sessionKey: session.key,
    status: deriveStatus(session.updatedAt),
    lastSeen: new Date(session.updatedAt).toISOString(),
    model: session.model,
    totalTokens: session.totalTokens,
  };
}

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

export async function GET() {
  try {
    // Ensure Gateway client is connected
    await ensureGatewayConnected();
    const client = getGatewayClient();

    // Get sessions from Gateway
    const result = await client.sessionsList({
      limit: 100,
      activeMinutes: 60 * 24 * 7, // Last 7 days
      messageLimit: 0,
    });

    // Filter and map to agents
    const agents: Agent[] = [];
    const seenAgentIds = new Set<string>();

    for (const session of result.sessions) {
      const agent = sessionToAgent(session);
      if (agent && !seenAgentIds.has(agent.id)) {
        agents.push(agent);
        seenAgentIds.add(agent.id);
      }
    }

    // Add offline agents that weren't found
    for (const [agentId, mapping] of Object.entries(AGENT_MAPPING)) {
      if (!seenAgentIds.has(agentId)) {
        agents.push({
          id: agentId,
          name: mapping.name,
          sessionKey: mapping.sessionKeyPattern,
          status: 'offline',
          lastSeen: new Date(0).toISOString(),
        });
      }
    }

    // Sort by name
    agents.sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json(agents);
  } catch (err) {
    console.error('[API /agents] Error:', err);
    
    // Check if it's a pairing error
    const errorMsg = (err as Error).message || 'Unknown error';
    if (errorMsg.includes('pairing')) {
      return NextResponse.json(
        { error: 'Device pairing required. Approve in OpenClaw Control UI or CLI.' },
        { status: 403 }
      );
    }
    
    return NextResponse.json(
      { error: `Failed to fetch agents: ${errorMsg}` },
      { status: 500 }
    );
  }
}
