import { NextRequest, NextResponse } from 'next/server';
import { createOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS } from '@/types';

const JIRA_AUTH_URL = 'https://auth.atlassian.com/authorize';
// JIRA OAuth scopes:
// - read:jira-work: Read issues, projects, etc.
// - write:jira-work: Transition issues, update fields
// - read:me: Get current user info
// - offline_access: Get refresh tokens
const JIRA_SCOPES = 'read:jira-work write:jira-work read:me offline_access';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const clientId = process.env.JIRA_CLIENT_ID;
  const clientSecret = process.env.JIRA_CLIENT_SECRET;
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  if (!clientId || !clientSecret) {
    const errorUrl = new URL(returnTo, url.origin);
    errorUrl.searchParams.set('oauth', 'error');
    errorUrl.searchParams.set('provider', 'jira');
    errorUrl.searchParams.set('message', 'Missing JIRA OAuth env vars. Configure JIRA_CLIENT_ID and JIRA_CLIENT_SECRET.');
    return NextResponse.redirect(errorUrl);
  }

  const displayName = url.searchParams.get('displayName') || 'Jira';
  const color = url.searchParams.get('color') || DEFAULT_SOURCE_COLORS.jira;
  const projectKeysParam = url.searchParams.get('projectKeys');
  const projectKeys = projectKeysParam
    ? projectKeysParam.split(',').map((k) => k.trim()).filter(Boolean)
    : undefined;

  const { state, cookieValue } = createOAuthState({
    sourceType: 'jira',
    displayName,
    color,
    projectKeys,
    returnTo,
  });

  const redirectUri =
    process.env.JIRA_REDIRECT_URI || `${url.origin}/api/oauth/jira/callback`;

  const authUrl = new URL(JIRA_AUTH_URL);
  authUrl.searchParams.set('audience', 'api.atlassian.com');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('scope', JIRA_SCOPES);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('prompt', 'consent');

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
