import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt } from '@/lib/encryption';
import { parseOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS, OutlookCalendarCredentials } from '@/types';
import { nanoid } from 'nanoid';

const MICROSOFT_TOKEN_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');
  const errorDescription = url.searchParams.get('error_description');
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  const redirectUri =
    process.env.MICROSOFT_REDIRECT_URI || `${url.origin}/api/oauth/outlook/callback`;

  // Handle OAuth errors from Microsoft
  if (error) {
    return redirectWithError(url.origin, returnTo, 'outlook_calendar', errorDescription || error);
  }

  if (!clientId || !clientSecret) {
    return redirectWithError(url.origin, returnTo, 'outlook_calendar', 'Missing Microsoft OAuth env vars.');
  }

  const payload = parseOAuthState(request.cookies.get('oauth_state')?.value);
  if (!payload || payload.state !== state || payload.sourceType !== 'outlook_calendar') {
    return redirectWithError(url.origin, returnTo, 'outlook_calendar', 'Invalid OAuth state. Try again.');
  }

  if (!code) {
    return redirectWithError(url.origin, returnTo, 'outlook_calendar', 'Missing OAuth code.');
  }

  try {
    // Exchange code for tokens
    const tokenResponse = await fetch(MICROSOFT_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        scope: 'offline_access User.Read Calendars.Read',
      }),
    });

    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok) {
      console.error('Microsoft token exchange error:', tokenData);
      return redirectWithError(
        url.origin,
        returnTo,
        'outlook_calendar',
        tokenData.error_description || 'Failed to exchange OAuth code.'
      );
    }

    const { access_token, refresh_token, expires_in } = tokenData;
    if (!refresh_token) {
      return redirectWithError(
        url.origin,
        returnTo,
        'outlook_calendar',
        'No refresh token returned. Please revoke access and try again.'
      );
    }

    // Optionally fetch user info to get email for display
    let userEmail: string | undefined;
    try {
      const userResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      if (userResponse.ok) {
        const userData = await userResponse.json();
        userEmail = userData.mail || userData.userPrincipalName;
      }
    } catch {
      // User info is optional, continue without it
    }

    const id = `outlook_${nanoid(10)}`;
    const credentials: OutlookCalendarCredentials = {
      accessToken: access_token,
      refreshToken: refresh_token,
      tokenExpiresAt: Date.now() + expires_in * 1000,
      calendarId: payload.calendarId,
      userEmail,
    };
    const { encrypted, iv } = encrypt(JSON.stringify(credentials));

    const existingSources = await db.select({ sortOrder: sourceConfigs.sortOrder }).from(sourceConfigs);
    const maxSortOrder = Math.max(0, ...existingSources.map((s) => s.sortOrder));

    await db.insert(sourceConfigs).values({
      id,
      sourceType: 'outlook_calendar',
      displayName: payload.displayName || 'Outlook Calendar',
      color: payload.color || DEFAULT_SOURCE_COLORS.outlook_calendar,
      enabled: true,
      credentialsEncrypted: encrypted,
      credentialsIv: iv,
      sortOrder: maxSortOrder + 1,
    });

    return redirectWithSuccess(url.origin, payload.returnTo || returnTo, 'outlook_calendar');
  } catch (error) {
    console.error('Error completing Microsoft OAuth:', error);
    return redirectWithError(url.origin, returnTo, 'outlook_calendar', 'Failed to complete OAuth.');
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
