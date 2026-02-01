import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt } from '@/lib/encryption';
import { parseOAuthState } from '@/lib/oauth-state';
import { DEFAULT_SOURCE_COLORS, JiraCredentials } from '@/types';
import { nanoid } from 'nanoid';

const JIRA_TOKEN_URL = 'https://auth.atlassian.com/oauth/token';
const JIRA_ACCESSIBLE_RESOURCES_URL = 'https://api.atlassian.com/oauth/token/accessible-resources';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const requestedReturnTo = url.searchParams.get('returnTo') || '/settings';
  const returnTo = requestedReturnTo.startsWith('/') ? requestedReturnTo : '/settings';

  const clientId = process.env.JIRA_CLIENT_ID;
  const clientSecret = process.env.JIRA_CLIENT_SECRET;
  const redirectUri =
    process.env.JIRA_REDIRECT_URI || `${url.origin}/api/oauth/jira/callback`;

  if (!clientId || !clientSecret) {
    return redirectWithError(url.origin, returnTo, 'jira', 'Missing JIRA OAuth env vars.');
  }

  const payload = parseOAuthState(request.cookies.get('oauth_state')?.value);
  if (!payload || payload.state !== state || payload.sourceType !== 'jira') {
    return redirectWithError(url.origin, returnTo, 'jira', 'Invalid OAuth state. Try again.');
  }

  if (!code) {
    return redirectWithError(url.origin, returnTo, 'jira', 'Missing OAuth code.');
  }

  try {
    // Exchange code for tokens
    const tokenResponse = await fetch(JIRA_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });

    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok) {
      console.error('JIRA token exchange error:', tokenData);
      return redirectWithError(
        url.origin,
        returnTo,
        'jira',
        tokenData.error_description || 'Failed to exchange OAuth code.'
      );
    }

    const { access_token, refresh_token, expires_in } = tokenData;
    if (!access_token || !refresh_token) {
      return redirectWithError(
        url.origin,
        returnTo,
        'jira',
        'No tokens returned. Please try again.'
      );
    }

    // Get accessible resources to find cloudId
    const resourcesResponse = await fetch(JIRA_ACCESSIBLE_RESOURCES_URL, {
      headers: {
        Authorization: `Bearer ${access_token}`,
        Accept: 'application/json',
      },
    });

    if (!resourcesResponse.ok) {
      console.error('JIRA resources error:', await resourcesResponse.text());
      return redirectWithError(
        url.origin,
        returnTo,
        'jira',
        'Failed to fetch JIRA sites. Please try again.'
      );
    }

    const resources = await resourcesResponse.json();
    if (!resources.length) {
      return redirectWithError(
        url.origin,
        returnTo,
        'jira',
        'No JIRA sites found for this account.'
      );
    }

    // Use the first accessible JIRA site
    const cloudId = resources[0].id;
    const siteUrl = resources[0].url;

    const id = `jira_${nanoid(10)}`;
    const credentials: JiraCredentials = {
      authType: 'oauth',
      accessToken: access_token,
      refreshToken: refresh_token,
      cloudId,
      tokenExpiresAt: Date.now() + (expires_in * 1000),
      projectKeys: payload.projectKeys,
      instanceUrl: siteUrl, // Store for sourceUrl generation
    };
    const { encrypted, iv } = encrypt(JSON.stringify(credentials));

    const existingSources = await db.select({ sortOrder: sourceConfigs.sortOrder }).from(sourceConfigs);
    const maxSortOrder = Math.max(0, ...existingSources.map((s) => s.sortOrder));

    await db.insert(sourceConfigs).values({
      id,
      sourceType: 'jira',
      displayName: payload.displayName || 'Jira',
      color: payload.color || DEFAULT_SOURCE_COLORS.jira,
      enabled: true,
      credentialsEncrypted: encrypted,
      credentialsIv: iv,
      sortOrder: maxSortOrder + 1,
    });

    return redirectWithSuccess(url.origin, payload.returnTo || returnTo, 'jira');
  } catch (error) {
    console.error('Error completing JIRA OAuth:', error);
    return redirectWithError(url.origin, returnTo, 'jira', 'Failed to complete OAuth.');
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
