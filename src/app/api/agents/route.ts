/**
 * GET /api/agents
 * 
 * Returns list of OpenClaw agents with status derived from Gateway sessions.
 * Dynamically fetches agents from Gateway configuration (no hardcoded mapping).
 */

import { NextResponse } from 'next/server';
import { getGatewayClient, initGatewayClient } from '@/lib/gateway';
import { loadGatewayConfig, getDefaultAgentModel } from '@/lib/gateway/config';
import type { Agent, AgentStatus, Session } from '@/lib/gateway/types';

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
 * Build session key from agent ID
 * Pattern: agent:<id>:main
 */
function buildSessionKey(agentId: string): string {
  return `agent:${agentId}:main`;
}

/**
 * Extract agent ID from session key
 * Pattern: agent:<id>:main
 */
function extractAgentIdFromSessionKey(sessionKey: string): string | null {
  const match = sessionKey.match(/^agent:([^:]+):main$/);
  return match ? match[1] : null;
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

    // Fetch agents configuration and sessions in parallel
    const [agentsResult, sessionsResult] = await Promise.all([
      client.agentsList(),
      client.sessionsList({
        limit: 100,
        activeMinutes: 60 * 24 * 7, // Last 7 days
      }),
    ]);

    // Build a map of session keys to session data for quick lookup
    const sessionMap = new Map<string, Session>();
    for (const session of sessionsResult.sessions) {
      const agentId = extractAgentIdFromSessionKey(session.key);
      if (agentId) {
        sessionMap.set(agentId, session);
      }
    }

    // Get default model from Gateway config
    const defaultModel = getDefaultAgentModel();

    // Map configured agents to Agent objects with live status
    const agents: Agent[] = [];
    const seenAgentIds = new Set<string>();

    for (const configAgent of agentsResult.agents) {
      const agentId = configAgent.id;
      if (!agentId || seenAgentIds.has(agentId)) {
        continue; // Skip duplicates or invalid entries
      }
      seenAgentIds.add(agentId);

      // Determine display name: prefer identity.name, then agent name, then capitalize ID
      const displayName = configAgent.identity?.name || configAgent.name || capitalizeFirst(agentId);
      
      // Determine role: prefer identity.role, then agent.role, then default
      const role = configAgent.identity?.role || configAgent.role || 'Agent';
      
      // Build session key from pattern
      const sessionKey = buildSessionKey(agentId);

      // Check if there's a live session for this agent
      const session = sessionMap.get(agentId);

      if (session) {
        // Agent has an active session - use session model or fall back to default
        agents.push({
          id: agentId,
          name: displayName,
          role,
          sessionKey: session.key,
          status: deriveStatus(session.updatedAt),
          lastSeen: new Date(session.updatedAt).toISOString(),
          model: session.model || defaultModel,
          totalTokens: session.totalTokens,
        });
      } else {
        // Agent is offline (no active session) - show configured/default model
        agents.push({
          id: agentId,
          name: displayName,
          role,
          sessionKey,
          status: 'offline',
          lastSeen: new Date(0).toISOString(),
          model: defaultModel,
        });
      }
    }

    // Also check for any agent sessions that might not be in agents.list
    // (e.g., dynamically created agents or agents with active sessions)
    for (const session of sessionsResult.sessions) {
      const agentId = extractAgentIdFromSessionKey(session.key);
      if (!agentId || seenAgentIds.has(agentId)) {
        continue;
      }

      // This is an agent session not in the configured list
      seenAgentIds.add(agentId);
      agents.push({
        id: agentId,
        name: capitalizeFirst(agentId),
        role: 'Agent', // Default role for dynamically discovered agents
        sessionKey: session.key,
        status: deriveStatus(session.updatedAt),
        lastSeen: new Date(session.updatedAt).toISOString(),
        model: session.model || defaultModel,
        totalTokens: session.totalTokens,
      });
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

/**
 * Capitalize first letter of a string
 */
function capitalizeFirst(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}
