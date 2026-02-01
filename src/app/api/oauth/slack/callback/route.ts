import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt } from '@/lib/encryption';
import { parseOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS } from '@/types';
import { nanoid } from 'nanoid';

const SLACK_TOKEN_URL = 'https://slack.com/api/oauth.v2.access';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  const clientId = process.env.SLACK_CLIENT_ID;
  const clientSecret = process.env.SLACK_CLIENT_SECRET;
  const redirectUri =
    process.env.SLACK_REDIRECT_URI || `${url.origin}/api/oauth/slack/callback`;

  if (!clientId || !clientSecret) {
    return redirectWithError(url.origin, returnTo, 'slack', 'Missing Slack OAuth env vars.');
  }

  const payload = parseOAuthState(request.cookies.get('oauth_state')?.value);
  if (!payload || payload.state !== state || payload.sourceType !== 'slack') {
    return redirectWithError(url.origin, returnTo, 'slack', 'Invalid OAuth state. Try again.');
  }

  if (!code) {
    return redirectWithError(url.origin, returnTo, 'slack', 'Missing OAuth code.');
  }

  try {
    const tokenResponse = await fetch(SLACK_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      }),
    });

    const tokenData = await tokenResponse.json();
    if (!tokenData.ok) {
      return redirectWithError(
        url.origin,
        returnTo,
        'slack',
        tokenData.error || 'Failed to exchange OAuth code.'
      );
    }

    const userToken = tokenData.authed_user?.access_token as string | undefined;
    if (!userToken) {
      return redirectWithError(
        url.origin,
        returnTo,
        'slack',
        'Missing user access token. Check Slack scopes.'
      );
    }

    const id = `slack_${nanoid(10)}`;
    const credentials = {
      token: userToken,
      workspaceId: tokenData.team?.id,
    };
    const { encrypted, iv } = encrypt(JSON.stringify(credentials));

    const existingSources = await db.select({ sortOrder: sourceConfigs.sortOrder }).from(sourceConfigs);
    const maxSortOrder = Math.max(0, ...existingSources.map((s) => s.sortOrder));

    await db.insert(sourceConfigs).values({
      id,
      sourceType: 'slack',
      displayName: payload.displayName || 'Slack',
      color: payload.color || DEFAULT_SOURCE_COLORS.slack,
      enabled: true,
      credentialsEncrypted: encrypted,
      credentialsIv: iv,
      sortOrder: maxSortOrder + 1,
    });

    return redirectWithSuccess(url.origin, payload.returnTo || returnTo, 'slack');
  } catch (error) {
    console.error('Error completing Slack OAuth:', error);
    return redirectWithError(url.origin, returnTo, 'slack', 'Failed to complete OAuth.');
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
