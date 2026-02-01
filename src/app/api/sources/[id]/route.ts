import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt, decrypt } from '@/lib/encryption';
import { SourceConfig, SourceType } from '@/types';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// GET /api/sources/[id] - Get a single source configuration (without credentials)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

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
      .where(eq(sourceConfigs.id, id))
      .limit(1);

    if (sources.length === 0) {
      return NextResponse.json(
        { error: 'Source not found' },
        { status: 404 }
      );
    }

    const s = sources[0];
    const config: SourceConfig = {
      id: s.id,
      sourceType: s.sourceType as SourceType,
      displayName: s.displayName,
      color: s.color,
      enabled: s.enabled,
      sortOrder: s.sortOrder,
      createdAt: s.createdAt ?? undefined,
      updatedAt: s.updatedAt ?? undefined,
    };

    return NextResponse.json({ source: config });
  } catch (error) {
    console.error('Error fetching source:', error);
    return NextResponse.json(
      { error: 'Failed to fetch source' },
      { status: 500 }
    );
  }
}

// PUT /api/sources/[id] - Update a source configuration
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { displayName, color, enabled, credentials, credentialsUpdate, sortOrder } = body;

    // Check if source exists
    const existing = await db
      .select()
      .from(sourceConfigs)
      .where(eq(sourceConfigs.id, id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json(
        { error: 'Source not found' },
        { status: 404 }
      );
    }

    // Build update object
    const updates: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (displayName !== undefined) updates.displayName = displayName;
    if (color !== undefined) updates.color = color;
    if (enabled !== undefined) updates.enabled = enabled;
    if (sortOrder !== undefined) updates.sortOrder = sortOrder;

    // If credentials are being fully replaced, encrypt them
    if (credentials !== undefined) {
      const sourceType = existing[0].sourceType as SourceType;
      const credentialsError = validateCredentials(sourceType, credentials);
      if (credentialsError) {
        return NextResponse.json({ error: credentialsError }, { status: 400 });
      }
      const credentialsJson = JSON.stringify(credentials);
      const { encrypted, iv } = encrypt(credentialsJson);
      updates.credentialsEncrypted = encrypted;
      updates.credentialsIv = iv;
    }

    // If partial credentials update is provided, merge with existing credentials
    // This is used for things like updating doneStatusNames without providing full credentials
    if (credentialsUpdate !== undefined && typeof credentialsUpdate === 'object') {
      const existingCredentialsJson = decrypt(
        existing[0].credentialsEncrypted,
        existing[0].credentialsIv
      );
      const existingCredentials = JSON.parse(existingCredentialsJson);
      const mergedCredentials = { ...existingCredentials, ...credentialsUpdate };
      const credentialsJson = JSON.stringify(mergedCredentials);
      const { encrypted, iv } = encrypt(credentialsJson);
      updates.credentialsEncrypted = encrypted;
      updates.credentialsIv = iv;
    }

    // Update the source
    await db
      .update(sourceConfigs)
      .set(updates)
      .where(eq(sourceConfigs.id, id));

    // Fetch and return updated source (without credentials)
    const updated = await db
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
      .where(eq(sourceConfigs.id, id))
      .limit(1);

    const s = updated[0];
    const config: SourceConfig = {
      id: s.id,
      sourceType: s.sourceType as SourceType,
      displayName: s.displayName,
      color: s.color,
      enabled: s.enabled,
      sortOrder: s.sortOrder,
      createdAt: s.createdAt ?? undefined,
      updatedAt: s.updatedAt ?? undefined,
    };

    return NextResponse.json({ source: config });
  } catch (error) {
    console.error('Error updating source:', error);
    return NextResponse.json(
      { error: 'Failed to update source' },
      { status: 500 }
    );
  }
}

// DELETE /api/sources/[id] - Delete a source configuration
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Check if source exists
    const existing = await db
      .select({ id: sourceConfigs.id })
      .from(sourceConfigs)
      .where(eq(sourceConfigs.id, id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json(
        { error: 'Source not found' },
        { status: 404 }
      );
    }

    // Delete the source
    await db.delete(sourceConfigs).where(eq(sourceConfigs.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting source:', error);
    return NextResponse.json(
      { error: 'Failed to delete source' },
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
  }
  return null;
}
