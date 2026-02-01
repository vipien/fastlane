import { NextRequest, NextResponse } from 'next/server';
import { createOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS } from '@/types';

// Microsoft Identity Platform endpoints
// Use "common" to support both personal and work/school accounts
const MICROSOFT_AUTH_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize';

// Scopes needed (read-only calendar access)
const MICROSOFT_SCOPES = [
  'offline_access',        // For refresh token
  'User.Read',             // Basic user info
  'Calendars.Read',        // Read calendar events
].join(' ');

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  if (!clientId || !clientSecret) {
    const errorUrl = new URL(returnTo, url.origin);
    errorUrl.searchParams.set('oauth', 'error');
    errorUrl.searchParams.set('provider', 'outlook_calendar');
    errorUrl.searchParams.set('message', 'Missing Microsoft OAuth env vars. Configure MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET.');
    return NextResponse.redirect(errorUrl);
  }

  const displayName = url.searchParams.get('displayName') || 'Outlook Calendar';
  const color = url.searchParams.get('color') || DEFAULT_SOURCE_COLORS.outlook_calendar;
  const calendarId = url.searchParams.get('calendarId') || undefined;

  const { state, cookieValue } = createOAuthState({
    sourceType: 'outlook_calendar',
    displayName,
    color,
    calendarId,
    returnTo,
  });

  const redirectUri =
    process.env.MICROSOFT_REDIRECT_URI || `${url.origin}/api/oauth/outlook/callback`;

  const authUrl = new URL(MICROSOFT_AUTH_URL);
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_mode', 'query');
  authUrl.searchParams.set('scope', MICROSOFT_SCOPES);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('prompt', 'consent'); // Force consent to get refresh_token

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set('oauth_state', cookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: url.protocol === 'https:',
    maxAge: 10 * 60,
    path: '/',
  });
  return response;
}
