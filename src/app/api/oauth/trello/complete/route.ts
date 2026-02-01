import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt } from '@/lib/encryption';
import { parseOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS } from '@/types';
import { nanoid } from 'nanoid';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { token, state } = body || {};
    const apiKey = process.env.TRELLO_API_KEY;

    if (!apiKey) {
      const response = NextResponse.json({ error: 'Missing Trello API key.' }, { status: 400 });
      response.cookies.set('oauth_state', '', { maxAge: 0, path: '/' });
      return response;
    }

    const payload = parseOAuthState(request.cookies.get('oauth_state')?.value);
    if (!payload || payload.state !== state || payload.sourceType !== 'trello') {
      const response = NextResponse.json({ error: 'Invalid OAuth state.' }, { status: 400 });
      response.cookies.set('oauth_state', '', { maxAge: 0, path: '/' });
      return response;
    }

    if (!token) {
      const response = NextResponse.json({ error: 'Missing Trello token.' }, { status: 400 });
      response.cookies.set('oauth_state', '', { maxAge: 0, path: '/' });
      return response;
    }

    const id = `trello_${nanoid(10)}`;
    const credentials = { apiKey, token };
    const { encrypted, iv } = encrypt(JSON.stringify(credentials));

    const existingSources = await db.select({ sortOrder: sourceConfigs.sortOrder }).from(sourceConfigs);
    const maxSortOrder = Math.max(0, ...existingSources.map((s) => s.sortOrder));

    await db.insert(sourceConfigs).values({
      id,
      sourceType: 'trello',
      displayName: payload.displayName || 'Trello',
      color: payload.color || DEFAULT_SOURCE_COLORS.trello,
      enabled: true,
      credentialsEncrypted: encrypted,
      credentialsIv: iv,
      sortOrder: maxSortOrder + 1,
    });

    const response = NextResponse.json({ success: true, returnTo: payload.returnTo || '/settings' });
    response.cookies.set('oauth_state', '', { maxAge: 0, path: '/' });
    return response;
  } catch (error) {
    console.error('Error completing Trello OAuth:', error);
    const response = NextResponse.json({ error: 'Failed to complete OAuth.' }, { status: 500 });
    response.cookies.set('oauth_state', '', { maxAge: 0, path: '/' });
    return response;
  }
}
