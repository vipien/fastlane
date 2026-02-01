import { NextRequest, NextResponse } from 'next/server';
import { createOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS } from '@/types';

const TRELLO_AUTH_URL = 'https://trello.com/1/authorize';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const apiKey = process.env.TRELLO_API_KEY;
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  if (!apiKey) {
    const errorUrl = new URL(returnTo, url.origin);
    errorUrl.searchParams.set('oauth', 'error');
    errorUrl.searchParams.set('provider', 'trello');
    errorUrl.searchParams.set('message', 'Missing Trello API key.');
    return NextResponse.redirect(errorUrl);
  }

  const displayName = url.searchParams.get('displayName') || 'Trello';
  const color = url.searchParams.get('color') || DEFAULT_SOURCE_COLORS.trello;

  const { state, cookieValue } = createOAuthState({
    sourceType: 'trello',
    displayName,
    color,
    returnTo,
  });

  const redirectUri =
    process.env.TRELLO_REDIRECT_URI || `${url.origin}/oauth/trello/callback`;

  const callbackUrl = new URL(redirectUri);
  callbackUrl.searchParams.set('state', state);

  const authUrl = new URL(TRELLO_AUTH_URL);
  authUrl.searchParams.set('expiration', 'never');
  authUrl.searchParams.set('name', process.env.TRELLO_APP_NAME || 'Productivity');
  authUrl.searchParams.set('scope', 'read,write');
  authUrl.searchParams.set('response_type', 'token');
  authUrl.searchParams.set('key', apiKey);
  authUrl.searchParams.set('return_url', callbackUrl.toString());
  authUrl.searchParams.set('callback_method', 'fragment');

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
