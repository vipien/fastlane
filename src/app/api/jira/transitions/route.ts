import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { decrypt } from '@/lib/encryption';
import { JiraCredentials, JiraTransition } from '@/types';

export const dynamic = 'force-dynamic';

// GET /api/jira/transitions - Get available transitions for JIRA issues
// Query params:
//   - itemId: specific item (format: "sourceId:issueKey") - returns transitions for that issue only
//   - (no params): returns transitions for all issues (debug/admin mode)
export async function GET(request: NextRequest) {
  try {
    const url = request.nextUrl;
    const itemId = url.searchParams.get('itemId');

    // If itemId is provided, get transitions for that specific issue
    if (itemId) {
      return await getTransitionsForItem(itemId);
    }

    // Otherwise, return all transitions (original behavior)
    return await getAllTransitions();
  } catch (error) {
    console.error('Error fetching transitions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch transitions' },
      { status: 500 }
    );
  }
}

async function getTransitionsForItem(itemId: string): Promise<NextResponse> {
  // Parse itemId format: "sourceId:issueKey"
  const [sourceId, issueKey] = itemId.split(':');
  if (!sourceId || !issueKey) {
    return NextResponse.json({ error: 'Invalid itemId format' }, { status: 400 });
  }

  // Find the source
  const sources = await db
    .select()
    .from(sourceConfigs)
    .where(eq(sourceConfigs.id, sourceId));

  if (sources.length === 0) {
    return NextResponse.json({ error: 'Source not found' }, { status: 404 });
  }

  const source = sources[0];
  if (source.sourceType !== 'jira') {
    return NextResponse.json({ error: 'Source is not a JIRA source' }, { status: 400 });
  }

  const credentialsJson = decrypt(source.credentialsEncrypted, source.credentialsIv);
  const credentials: JiraCredentials = JSON.parse(credentialsJson);

  if (credentials.authType !== 'oauth' || !credentials.cloudId || !credentials.accessToken) {
    return NextResponse.json({ error: 'Invalid JIRA credentials' }, { status: 400 });
  }

  const baseUrl = `https://api.atlassian.com/ex/jira/${credentials.cloudId}`;

  // Get transitions for the specific issue
  const transitionsResponse = await fetch(
    `${baseUrl}/rest/api/3/issue/${issueKey}/transitions`,
    {
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        Accept: 'application/json',
      },
    }
  );

  if (!transitionsResponse.ok) {
    const errorText = await transitionsResponse.text();
    console.error('Failed to fetch transitions:', transitionsResponse.status, errorText);
    return NextResponse.json({ error: 'Failed to fetch transitions from JIRA' }, { status: 500 });
  }

  const transitionsData = await transitionsResponse.json();
  const transitions: JiraTransition[] = transitionsData.transitions.map((t: {
    id: string;
    name: string;
    to: { name: string; statusCategory: { key: string; name: string } };
  }) => ({
    id: t.id,
    name: t.name,
    toStatus: t.to.name,
    toCategory: t.to.statusCategory.key,
    toCategoryName: t.to.statusCategory.name,
  }));

  // Also return the configured doneStatusNames for this source
  const doneStatusNames = credentials.doneStatusNames || ['Done'];

  return NextResponse.json({
    issueKey,
    transitions,
    doneStatusNames,
  });
}

async function getAllTransitions(): Promise<NextResponse> {
  // Find JIRA sources
  const jiraSources = await db
    .select()
    .from(sourceConfigs)
    .where(eq(sourceConfigs.sourceType, 'jira'));

  if (jiraSources.length === 0) {
    return NextResponse.json({ error: 'No JIRA sources configured' });
  }

  const results = [];

  for (const source of jiraSources) {
    const credentialsJson = decrypt(source.credentialsEncrypted, source.credentialsIv);
    const credentials: JiraCredentials = JSON.parse(credentialsJson);

    if (credentials.authType !== 'oauth' || !credentials.cloudId || !credentials.accessToken) {
      continue;
    }

    const baseUrl = `https://api.atlassian.com/ex/jira/${credentials.cloudId}`;

    // First get the issues
    const searchResponse = await fetch(`${baseUrl}/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jql: 'assignee = currentUser() AND statusCategory != Done ORDER BY duedate ASC',
        maxResults: 20,
        fields: ['summary', 'status'],
      }),
    });

    if (!searchResponse.ok) {
      results.push({ source: source.displayName, error: 'Failed to fetch issues' });
      continue;
    }

    const searchData = await searchResponse.json();
    const issues = searchData.issues || [];

    // For each issue, get available transitions
    const issueTransitions = [];
    for (const issue of issues) {
      const transitionsResponse = await fetch(
        `${baseUrl}/rest/api/3/issue/${issue.key}/transitions`,
        {
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
            Accept: 'application/json',
          },
        }
      );

      if (transitionsResponse.ok) {
        const transitionsData = await transitionsResponse.json();
        issueTransitions.push({
          key: issue.key,
          summary: issue.fields.summary,
          currentStatus: issue.fields.status.name,
          currentCategory: issue.fields.status.statusCategory?.key,
          availableTransitions: transitionsData.transitions.map((t: {
            id: string;
            name: string;
            to: { name: string; statusCategory: { key: string; name: string } };
          }) => ({
            id: t.id,
            name: t.name,
            toStatus: t.to.name,
            toCategory: t.to.statusCategory.key,
            toCategoryName: t.to.statusCategory.name,
          })),
        });
      }
    }

    results.push({
      source: source.displayName,
      issueCount: issues.length,
      issues: issueTransitions,
      doneStatusNames: credentials.doneStatusNames || ['Done'],
    });
  }

  return NextResponse.json({ results });
}
