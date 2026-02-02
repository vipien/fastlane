import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { taskLogs, nativeTasks } from '@/db/schema';
import { eq, desc, inArray } from 'drizzle-orm';
import { getGatewayClient, initGatewayClient } from '@/lib/gateway';
import { loadGatewayConfig } from '@/lib/gateway/config';
import type { ContentBlock } from '@/lib/gateway/types';

export const dynamic = 'force-dynamic';

let initPromise: Promise<void> | null = null;

async function ensureGatewayConnected(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const config = loadGatewayConfig();
      await initGatewayClient(config);
    })();
  }
  await initPromise;
}

/**
 * Extract text content from message content blocks
 */
function extractTextContent(content: ContentBlock[]): string {
  const textParts: string[] = [];
  
  for (const block of content) {
    if (block.type === 'text' && block.text) {
      textParts.push(block.text);
    } else if (block.type === 'toolCall' && block.name) {
      textParts.push(`[Tool: ${block.name}]`);
    }
  }
  
  return textParts.join('\n');
}

export interface LogEntry {
  id: string;
  type: 'task' | 'session' | 'system';
  timestamp: string;
  message: string;
  taskId?: string;
  taskTitle?: string;
  agentId?: string;
}

// GET /api/agent-workflow/logs?agentId=<id>&limit=50
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get('agentId');
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    const logs: LogEntry[] = [];

    // Get task logs from DB
    if (agentId) {
      // Get tasks for this agent
      const agentTasks = await db
        .select({ id: nativeTasks.id, title: nativeTasks.title })
        .from(nativeTasks)
        .where(eq(nativeTasks.agentId, agentId));

      if (agentTasks.length > 0) {
        const taskIds = agentTasks.map(t => t.id);
        const taskMap = new Map(agentTasks.map(t => [t.id, t.title]));

        const dbLogs = await db
          .select()
          .from(taskLogs)
          .where(inArray(taskLogs.taskId, taskIds))
          .orderBy(desc(taskLogs.at))
          .limit(limit);

        for (const log of dbLogs) {
          logs.push({
            id: log.id,
            type: 'task',
            timestamp: log.at?.toISOString() || new Date().toISOString(),
            message: formatLogMessage(log.type, log.message),
            taskId: log.taskId,
            taskTitle: taskMap.get(log.taskId),
            agentId: agentId,
          });
        }
      }
    } else {
      // Get all recent logs
      const dbLogs = await db
        .select()
        .from(taskLogs)
        .orderBy(desc(taskLogs.at))
        .limit(limit);

      for (const log of dbLogs) {
        logs.push({
          id: log.id,
          type: 'task',
          timestamp: log.at?.toISOString() || new Date().toISOString(),
          message: formatLogMessage(log.type, log.message),
          taskId: log.taskId,
        });
      }
    }

    // Try to get session history from Gateway
    if (agentId) {
      try {
        await ensureGatewayConnected();
        const client = getGatewayClient();
        const sessionKey = `agent:${agentId}:main`;
        
        const history = await client.chatHistory({
          sessionKey,
          limit: 10,
          includeTools: false,
        });

        // Add recent session messages as logs
        let msgIndex = 0;
        for (const msg of history.messages || []) {
          if (msg.role === 'assistant' && msg.content) {
            // Extract text from ContentBlock[]
            const content = extractTextContent(msg.content);
            if (!content.trim()) continue;
            
            // Truncate long messages
            const truncated = content.length > 200 
              ? content.slice(0, 200) + '...' 
              : content;

            logs.push({
              id: `session-${agentId}-${msgIndex++}`,
              type: 'session',
              timestamp: msg.timestamp ? new Date(msg.timestamp).toISOString() : new Date().toISOString(),
              message: truncated,
              agentId,
            });
          }
        }
      } catch {
        // Gateway unavailable, just use DB logs
      }
    }

    // Sort by timestamp descending
    logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return NextResponse.json({ logs: logs.slice(0, limit) });
  } catch (error) {
    console.error('Error fetching logs:', error);
    return NextResponse.json({ error: 'Failed to fetch logs' }, { status: 500 });
  }
}

function formatLogMessage(type: string, message: string | null): string {
  const prefix = {
    created: '📝 Creada:',
    assigned: '👤 Asignada:',
    unassigned: '❌ Desasignada:',
    completed: '✅ Completada:',
    failed: '🔴 Fallida:',
    comment: '💬',
  }[type] || '•';

  return `${prefix} ${message || type}`;
}
