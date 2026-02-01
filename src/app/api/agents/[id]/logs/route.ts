/**
 * GET /api/agents/:id/logs
 * 
 * Returns chat history (logs) for an agent from Gateway.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getGatewayClient, initGatewayClient } from '@/lib/gateway';
import { loadGatewayConfig } from '@/lib/gateway/config';
import type { AgentLog, SessionMessage, ContentBlock } from '@/lib/gateway/types';

// Session key mapping
const AGENT_SESSION_KEYS: Record<string, string> = {
  lara: 'agent:main:main',
  neo: 'agent:neo:main',
  vera: 'agent:vera:main',
  max: 'agent:max:main',
  mia: 'agent:mia:main',
  atlas: 'agent:atlas:main',
};

/**
 * Extract text content from message content blocks
 */
function extractTextContent(content: ContentBlock[]): string {
  const textParts: string[] = [];
  
  for (const block of content) {
    if (block.type === 'text' && block.text) {
      textParts.push(block.text);
    } else if (block.type === 'thinking' && block.thinking) {
      // Optionally include thinking blocks (summarized)
      const thinking = block.thinking;
      if (thinking.length > 200) {
        textParts.push(`[Thinking: ${thinking.substring(0, 200)}...]`);
      } else {
        textParts.push(`[Thinking: ${thinking}]`);
      }
    } else if (block.type === 'toolCall' && block.name) {
      textParts.push(`[Tool: ${block.name}]`);
    }
  }
  
  return textParts.join('\n');
}

/**
 * Convert session message to agent log
 */
function messageToLog(message: SessionMessage): AgentLog | null {
  const text = extractTextContent(message.content);
  if (!text.trim()) return null;

  return {
    at: new Date(message.timestamp).toISOString(),
    role: message.role as 'user' | 'assistant',
    message: text,
    level: message.role === 'assistant' ? 'info' : 'debug',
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: agentId } = await params;
  
  // Get limit from query params
  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get('limit') || '200', 10);

  // Validate agent ID
  const sessionKey = AGENT_SESSION_KEYS[agentId];
  if (!sessionKey) {
    return NextResponse.json(
      { error: `Unknown agent: ${agentId}` },
      { status: 404 }
    );
  }

  try {
    // Ensure Gateway client is connected
    await ensureGatewayConnected();
    const client = getGatewayClient();

    // Get chat history from Gateway
    const result = await client.chatHistory({
      sessionKey,
      limit,
      includeTools: false,
    });

    // Convert messages to logs
    const logs: AgentLog[] = [];
    
    for (const message of result.messages) {
      const log = messageToLog(message);
      if (log) {
        logs.push(log);
      }
    }

    // Sort by timestamp (most recent first)
    logs.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    return NextResponse.json(logs);
  } catch (err) {
    console.error(`[API /agents/${agentId}/logs] Error:`, err);
    
    const errorMsg = (err as Error).message || 'Unknown error';
    
    // Check if it's a pairing error
    if (errorMsg.includes('pairing')) {
      return NextResponse.json(
        { error: 'Device pairing required. Approve in OpenClaw Control UI or CLI.' },
        { status: 403 }
      );
    }
    
    return NextResponse.json(
      { error: `Failed to fetch logs: ${errorMsg}` },
      { status: 500 }
    );
  }
}
