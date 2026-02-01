import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { decrypt } from '@/lib/encryption';
import { JiraCredentials } from '@/types';
import { transitionJiraIssue, TransitionOptions } from '@/services/jira';

// POST /api/jira/transition - Execute a transition on a JIRA issue
// Request body options:
//   { itemId, isComplete: boolean }     - Legacy: auto-select transition to done/todo
//   { itemId, transitionId, transitionName }  - New: execute specific transition
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { itemId, isComplete, transitionId, transitionName } = body;

    if (!itemId) {
      return NextResponse.json(
        { error: 'Missing itemId' },
        { status: 400 }
      );
    }

    // Validate request - must have either isComplete (boolean) or transitionId
    const hasLegacyMode = typeof isComplete === 'boolean';
    const hasNewMode = typeof transitionId === 'string' && transitionId.length > 0;

    if (!hasLegacyMode && !hasNewMode) {
      return NextResponse.json(
        { error: 'Missing isComplete or transitionId' },
        { status: 400 }
      );
    }

    // Extract sourceInstanceId and issueKey from itemId (format: "instanceId:PROJ-123")
    const colonIndex = itemId.indexOf(':');
    if (colonIndex === -1) {
      return NextResponse.json(
        { error: 'Invalid itemId format' },
        { status: 400 }
      );
    }

    const sourceInstanceId = itemId.substring(0, colonIndex);
    const issueKey = itemId.substring(colonIndex + 1);

    if (!sourceInstanceId || !issueKey) {
      return NextResponse.json(
        { error: 'Invalid itemId format' },
        { status: 400 }
      );
    }

    // Get source config to retrieve credentials
    const [source] = await db
      .select()
      .from(sourceConfigs)
      .where(eq(sourceConfigs.id, sourceInstanceId));

    if (!source || source.sourceType !== 'jira') {
      return NextResponse.json(
        { error: 'Jira source not found' },
        { status: 404 }
      );
    }

    // Decrypt credentials
    const credentialsJson = decrypt(source.credentialsEncrypted, source.credentialsIv);
    const credentials: JiraCredentials = JSON.parse(credentialsJson);

    // Build transition options
    let options: TransitionOptions;
    if (hasNewMode) {
      options = { transitionId, transitionName: transitionName || 'Unknown' };
    } else {
      options = { targetStatus: isComplete ? 'done' : 'todo' };
    }

    // Transition the issue (pass sourceInstanceId for OAuth token refresh)
    const result = await transitionJiraIssue(credentials, issueKey, options, sourceInstanceId);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to transition Jira issue. The workflow may not allow this transition.' },
        { status: 500 }
      );
    }

    // Return success with new status info
    return NextResponse.json({
      success: true,
      newStatus: result.newStatus,
      newStatusCategory: result.newStatusCategory,
      // Also return doneStatusNames so client can check if this is considered "done"
      doneStatusNames: credentials.doneStatusNames || ['Done'],
    });
  } catch (error) {
    console.error('Error transitioning Jira issue:', error);
    return NextResponse.json(
      { error: 'Failed to update issue status' },
      { status: 500 }
    );
  }
}
