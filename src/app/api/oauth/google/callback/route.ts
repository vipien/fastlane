import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt } from '@/lib/encryption';
import { parseOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS } from '@/types';
import { nanoid } from 'nanoid';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${url.origin}/api/oauth/google/callback`;

  if (!clientId || !clientSecret) {
    return redirectWithError(url.origin, returnTo, 'google_calendar', 'Missing Google OAuth env vars.');
  }

  const payload = parseOAuthState(request.cookies.get('oauth_state')?.value);
  if (!payload || payload.state !== state || payload.sourceType !== 'google_calendar') {
    return redirectWithError(url.origin, returnTo, 'google_calendar', 'Invalid OAuth state. Try again.');
  }

  if (!code) {
    return redirectWithError(url.origin, returnTo, 'google_calendar', 'Missing OAuth code.');
  }

  try {
    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok) {
      return redirectWithError(
        url.origin,
        returnTo,
        'google_calendar',
        tokenData.error_description || 'Failed to exchange OAuth code.'
      );
    }

    const refreshToken = tokenData.refresh_token as string | undefined;
    if (!refreshToken) {
      return redirectWithError(
        url.origin,
        returnTo,
        'google_calendar',
        'No refresh token returned. Revoke access and try again.'
      );
    }

    const id = `gcal_${nanoid(10)}`;
    const credentials = {
      clientId,
      clientSecret,
      refreshToken,
      calendarId: payload.calendarId,
    };
    const { encrypted, iv } = encrypt(JSON.stringify(credentials));

    const existingSources = await db.select({ sortOrder: sourceConfigs.sortOrder }).from(sourceConfigs);
    const maxSortOrder = Math.max(0, ...existingSources.map((s) => s.sortOrder));

    await db.insert(sourceConfigs).values({
      id,
      sourceType: 'google_calendar',
      displayName: payload.displayName || 'Google Calendar',
      color: payload.color || DEFAULT_SOURCE_COLORS.google_calendar,
      enabled: true,
      credentialsEncrypted: encrypted,
      credentialsIv: iv,
      sortOrder: maxSortOrder + 1,
    });

    return redirectWithSuccess(url.origin, payload.returnTo || returnTo, 'google_calendar');
  } catch (error) {
    console.error('Error completing Google OAuth:', error);
    return redirectWithError(url.origin, returnTo, 'google_calendar', 'Failed to complete OAuth.');
  }
}

function redirectWithError(origin: string, returnTo: string, provider: string, message: string) {
  const redirectUrl = new URL(returnTo, origin);
  redirectUrl.searchParams.set('oauth', 'error');
  redirectUrl.searchParams.set('provider', provider);
  redirectUrl.searchParams.set('message', message);
  const response = NextResponse.redirect(redirectUrl);
  response.cookies.set('oauth_state', '', { maxAge: 0, path: '/' });
  return response;
}

function redirectWithSuccess(origin: string, returnTo: string, provider: string) {
  const redirectUrl = new URL(returnTo, origin);
  redirectUrl.searchParams.set('oauth', 'success');
  redirectUrl.searchParams.set('provider', provider);
  const response = NextResponse.redirect(redirectUrl);
  response.cookies.set('oauth_state', '', { maxAge: 0, path: '/' });
  return response;
}
