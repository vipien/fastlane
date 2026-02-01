import { NextRequest, NextResponse } from 'next/server';
import { createOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS } from '@/types';

const SLACK_AUTH_URL = 'https://slack.com/oauth/v2/authorize';
const SLACK_USER_SCOPE = 'reactions:read,reactions:write';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const clientId = process.env.SLACK_CLIENT_ID;
  const clientSecret = process.env.SLACK_CLIENT_SECRET;
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  if (!clientId || !clientSecret) {
    const errorUrl = new URL(returnTo, url.origin);
    errorUrl.searchParams.set('oauth', 'error');
    errorUrl.searchParams.set('provider', 'slack');
    errorUrl.searchParams.set('message', 'Missing Slack OAuth env vars.');
    return NextResponse.redirect(errorUrl);
  }

  const displayName = url.searchParams.get('displayName') || 'Slack';
  const color = url.searchParams.get('color') || DEFAULT_SOURCE_COLORS.slack;

  const { state, cookieValue } = createOAuthState({
    sourceType: 'slack',
    displayName,
    color,
    returnTo,
  });

  const redirectUri =
    process.env.SLACK_REDIRECT_URI || `${url.origin}/api/oauth/slack/callback`;

  const authUrl = new URL(SLACK_AUTH_URL);
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('user_scope', SLACK_USER_SCOPE);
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
