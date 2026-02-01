import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt } from '@/lib/encryption';
import { SourceConfig, SourceType, DEFAULT_SOURCE_COLORS } from '@/types';
import { nanoid } from 'nanoid';
import { asc } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// GET /api/sources - List all source configurations (without credentials)
export async function GET() {
  try {
    const sources = await db
      .select({
        id: sourceConfigs.id,
        sourceType: sourceConfigs.sourceType,
        displayName: sourceConfigs.displayName,
        color: sourceConfigs.color,
        enabled: sourceConfigs.enabled,
        sortOrder: sourceConfigs.sortOrder,
        createdAt: sourceConfigs.createdAt,
        updatedAt: sourceConfigs.updatedAt,
      })
      .from(sourceConfigs)
      .orderBy(asc(sourceConfigs.sortOrder), asc(sourceConfigs.createdAt));

    // Transform to SourceConfig type (credentials are never returned)
    const configs: SourceConfig[] = sources.map((s) => ({
      id: s.id,
      sourceType: s.sourceType as SourceType,
      displayName: s.displayName,
      color: s.color,
      enabled: s.enabled,
      sortOrder: s.sortOrder,
      createdAt: s.createdAt ?? undefined,
      updatedAt: s.updatedAt ?? undefined,
    }));

    return NextResponse.json({ sources: configs });
  } catch (error) {
    console.error('Error fetching sources:', error);
    return NextResponse.json(
      { error: 'Failed to fetch sources' },
      { status: 500 }
    );
  }
}

// POST /api/sources - Create a new source configuration
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sourceType, displayName, color, credentials } = body;

    // Validate required fields
    if (!sourceType || !displayName || !credentials) {
      return NextResponse.json(
        { error: 'Missing required fields: sourceType, displayName, credentials' },
        { status: 400 }
      );
    }

    // Validate source type
    const validSourceTypes: SourceType[] = ['google_calendar', 'trello', 'slack', 'jira'];
    if (!validSourceTypes.includes(sourceType)) {
      return NextResponse.json(
        { error: `Invalid sourceType. Must be one of: ${validSourceTypes.join(', ')}` },
        { status: 400 }
      );
    }

    // Validate credentials structure based on source type
    const credentialsError = validateCredentials(sourceType, credentials);
    if (credentialsError) {
      return NextResponse.json({ error: credentialsError }, { status: 400 });
    }

    // Generate unique ID
    const prefix = sourceType === 'google_calendar' ? 'gcal' : sourceType;
    const id = `${prefix}_${nanoid(10)}`;

    // Transform credentials (e.g., convert comma-separated strings to arrays)
    const transformedCredentials = transformCredentials(sourceType, credentials);

    // Encrypt credentials
    const credentialsJson = JSON.stringify(transformedCredentials);
    const { encrypted, iv } = encrypt(credentialsJson);

    // Get next sort order
    const existingSources = await db.select({ sortOrder: sourceConfigs.sortOrder }).from(sourceConfigs);
    const maxSortOrder = Math.max(0, ...existingSources.map((s) => s.sortOrder));

    // Insert new source
    await db.insert(sourceConfigs).values({
      id,
      sourceType,
      displayName,
      color: color || DEFAULT_SOURCE_COLORS[sourceType as SourceType],
      enabled: true,
      credentialsEncrypted: encrypted,
      credentialsIv: iv,
      sortOrder: maxSortOrder + 1,
    });

    // Return the created source (without credentials)
    const newSource: SourceConfig = {
      id,
      sourceType,
      displayName,
      color: color || DEFAULT_SOURCE_COLORS[sourceType as SourceType],
      enabled: true,
      sortOrder: maxSortOrder + 1,
    };

    return NextResponse.json({ source: newSource }, { status: 201 });
  } catch (error) {
    console.error('Error creating source:', error);
    return NextResponse.json(
      { error: 'Failed to create source' },
      { status: 500 }
    );
  }
}

function validateCredentials(sourceType: SourceType, credentials: Record<string, unknown>): string | null {
  switch (sourceType) {
    case 'google_calendar':
      if (!credentials.clientId || !credentials.clientSecret || !credentials.refreshToken) {
        return 'Google Calendar requires: clientId, clientSecret, refreshToken';
      }
      break;
    case 'trello':
      if (!credentials.apiKey || !credentials.token) {
        return 'Trello requires: apiKey, token';
      }
      break;
    case 'slack':
      if (!credentials.token) {
        return 'Slack requires: token';
      }
      break;
    case 'jira':
      if (!credentials.instanceUrl || !credentials.email || !credentials.apiToken) {
        return 'Jira requires: instanceUrl, email, apiToken';
      }
      break;
  }
  return null;
}

// Transform credentials for specific source types
function transformCredentials(sourceType: SourceType, credentials: Record<string, unknown>): Record<string, unknown> {
  if (sourceType === 'jira') {
    // Parse projectKeys from comma-separated string to array
    const projectKeysStr = typeof credentials.projectKeys === 'string' ? credentials.projectKeys.trim() : '';
    const projectKeys = projectKeysStr
      ? projectKeysStr.split(',').map((k: string) => k.trim()).filter(Boolean)
      : undefined;

    // Add authType: 'basic' for manual credential entry
    return {
      ...credentials,
      projectKeys,
      authType: 'basic',
    };
  }
  return credentials;
}
