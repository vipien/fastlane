import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { decrypt } from '@/lib/encryption';
import { JiraCredentials } from '@/types';

export const dynamic = 'force-dynamic';

interface JiraStatus {
  id: string;
  name: string;
  category: 'todo' | 'in_progress' | 'done';
  categoryName: string;
}

// GET /api/jira/statuses?sourceId=xxx - Get all available statuses for a JIRA source
export async function GET(request: NextRequest) {
  try {
    const url = request.nextUrl;
    const sourceId = url.searchParams.get('sourceId');

    if (!sourceId) {
      return NextResponse.json(
        { error: 'sourceId query parameter is required' },
        { status: 400 }
      );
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
      return NextResponse.json(
        { error: 'Source is not a JIRA source' },
        { status: 400 }
      );
    }

    const credentialsJson = decrypt(source.credentialsEncrypted, source.credentialsIv);
    const credentials: JiraCredentials = JSON.parse(credentialsJson);

    if (credentials.authType !== 'oauth' || !credentials.cloudId || !credentials.accessToken) {
      return NextResponse.json(
        { error: 'Invalid or incomplete JIRA credentials' },
        { status: 400 }
      );
    }

    const baseUrl = `https://api.atlassian.com/ex/jira/${credentials.cloudId}`;

    // Fetch all statuses from JIRA
    const statusesResponse = await fetch(`${baseUrl}/rest/api/3/status`, {
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        Accept: 'application/json',
      },
    });

    if (!statusesResponse.ok) {
      const errorText = await statusesResponse.text();
      console.error('[JIRA] Failed to fetch statuses:', statusesResponse.status, errorText);
      return NextResponse.json(
        { error: 'Failed to fetch statuses from JIRA' },
        { status: 500 }
      );
    }

    const statusesData = await statusesResponse.json();

    // Map to our format and deduplicate by name
    const statusMap = new Map<string, JiraStatus>();

    for (const status of statusesData) {
      const categoryKey = status.statusCategory?.key || 'new';
      const category = categoryKey === 'done'
        ? 'done'
        : categoryKey === 'indeterminate'
          ? 'in_progress'
          : 'todo';

      // Only add if not already in map (dedup by name)
      if (!statusMap.has(status.name)) {
        statusMap.set(status.name, {
          id: status.id,
          name: status.name,
          category,
          categoryName: status.statusCategory?.name || 'To Do',
        });
      }
    }

    // Sort statuses: done first, then in_progress, then todo (alphabetically within groups)
    const statuses = Array.from(statusMap.values()).sort((a, b) => {
      const categoryOrder = { done: 0, in_progress: 1, todo: 2 };
      const catDiff = categoryOrder[a.category] - categoryOrder[b.category];
      if (catDiff !== 0) return catDiff;
      return a.name.localeCompare(b.name);
    });

    // Also return current doneStatusNames configuration
    const doneStatusNames = credentials.doneStatusNames || [];

    return NextResponse.json({ statuses, doneStatusNames });
  } catch (error) {
    console.error('Error fetching JIRA statuses:', error);
    return NextResponse.json(
      { error: 'Failed to fetch JIRA statuses' },
      { status: 500 }
    );
  }
}
