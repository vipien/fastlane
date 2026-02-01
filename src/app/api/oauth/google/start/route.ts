import { NextRequest, NextResponse } from 'next/server';
import { createOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS } from '@/types';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  if (!clientId || !clientSecret) {
    const errorUrl = new URL(returnTo, url.origin);
    errorUrl.searchParams.set('oauth', 'error');
    errorUrl.searchParams.set('provider', 'google_calendar');
    errorUrl.searchParams.set('message', 'Missing Google OAuth env vars.');
    return NextResponse.redirect(errorUrl);
  }

  const displayName = url.searchParams.get('displayName') || 'Google Calendar';
  const color = url.searchParams.get('color') || DEFAULT_SOURCE_COLORS.google_calendar;
  const calendarId = url.searchParams.get('calendarId') || undefined;

  const { state, cookieValue } = createOAuthState({
    sourceType: 'google_calendar',
    displayName,
    color,
    calendarId,
    returnTo,
  });

  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${url.origin}/api/oauth/google/callback`;

  const authUrl = new URL(GOOGLE_AUTH_URL);
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');
  authUrl.searchParams.set('scope', GOOGLE_SCOPE);
  authUrl.searchParams.set('state', state);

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
