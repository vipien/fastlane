import { UnifiedCalendarItem, JiraMetadata, JiraCredentials } from '@/types';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt } from '@/lib/encryption';
import { eq } from 'drizzle-orm';

// Token refresh buffer - refresh 5 minutes before expiration
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

interface JiraIssue {
  id: string;
  key: string;
  self: string;
  fields: {
    summary: string;
    description?: string;
    duedate: string | null;
    status: {
      name: string;
      statusCategory: {
        key: string; // 'new', 'indeterminate', 'done'
        name: string;
      };
    };
    issuetype: {
      name: string;
      iconUrl: string;
    };
    project: {
      key: string;
      name: string;
    };
    assignee?: {
      displayName: string;
      emailAddress: string;
    };
    priority?: {
      name: string;
    };
    labels?: string[];
  };
}

interface JiraSearchResponse {
  issues: JiraIssue[];
  total: number;
  startAt: number;
  maxResults: number;
}

interface TokenRefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// ==================== AUTH HELPERS ====================

async function refreshAccessToken(refreshToken: string): Promise<TokenRefreshResult> {
  const clientId = process.env.JIRA_CLIENT_ID;
  const clientSecret = process.env.JIRA_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Missing JIRA OAuth env vars');
  }

  const response = await fetch('https://auth.atlassian.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error_description || 'Failed to refresh JIRA token');
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token, // IMPORTANT: New rotating refresh token
    expiresIn: data.expires_in,
  };
}

async function getValidAccessToken(
  credentials: JiraCredentials,
  sourceId: string
): Promise<{ accessToken: string; credentials: JiraCredentials }> {
  if (credentials.authType !== 'oauth') {
    throw new Error('getValidAccessToken called with non-OAuth credentials');
  }

  const now = Date.now();
  const needsRefresh =
    !credentials.tokenExpiresAt ||
    now >= credentials.tokenExpiresAt - TOKEN_REFRESH_BUFFER_MS;

  if (!needsRefresh && credentials.accessToken) {
    return { accessToken: credentials.accessToken, credentials };
  }

  if (!credentials.refreshToken) {
    throw new Error('No refresh token available');
  }

  // Refresh the token
  const refreshed = await refreshAccessToken(credentials.refreshToken);

  // Update credentials with new tokens (ROTATING REFRESH TOKEN)
  const updatedCredentials: JiraCredentials = {
    ...credentials,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken,
    tokenExpiresAt: Date.now() + refreshed.expiresIn * 1000,
  };

  // Persist updated credentials to database immediately
  const { encrypted, iv } = encrypt(JSON.stringify(updatedCredentials));
  await db
    .update(sourceConfigs)
    .set({
      credentialsEncrypted: encrypted,
      credentialsIv: iv,
      updatedAt: new Date(),
    })
    .where(eq(sourceConfigs.id, sourceId));

  return { accessToken: refreshed.accessToken, credentials: updatedCredentials };
}

function getBasicAuthHeader(credentials: JiraCredentials): string {
  if (!credentials.email || !credentials.apiToken) {
    throw new Error('Missing email or apiToken for basic auth');
  }
  const encoded = Buffer.from(`${credentials.email}:${credentials.apiToken}`).toString('base64');
  return `Basic ${encoded}`;
}

function normalizeInstanceUrl(url: string): string {
  let normalized = url.trim();
  if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
    normalized = `https://${normalized}`;
  }
  return normalized.replace(/\/$/, '');
}

function getOAuthBaseUrl(cloudId: string): string {
  return `https://api.atlassian.com/ex/jira/${cloudId}`;
}

function mapStatusCategory(category: string): 'todo' | 'in_progress' | 'done' {
  switch (category) {
    case 'done':
      return 'done';
    case 'indeterminate':
      return 'in_progress';
    default:
      return 'todo';
  }
}

// ==================== API FUNCTIONS ====================

export async function fetchJiraIssues(
  credentials: JiraCredentials,
  startDate: string,
  endDate: string,
  instanceId: string,
  instanceColor: string
): Promise<UnifiedCalendarItem[]> {
  try {
    let baseUrl: string;
    let authHeader: string;
    let browseBaseUrl: string;

    if (credentials.authType === 'oauth') {
      if (!credentials.cloudId) {
        console.error('[JIRA] OAuth credentials missing cloudId');
        return [];
      }
      try {
        const tokenResult = await getValidAccessToken(credentials, instanceId);
        baseUrl = getOAuthBaseUrl(credentials.cloudId);
        authHeader = `Bearer ${tokenResult.accessToken}`;
      } catch (tokenError) {
        console.error('[JIRA] Error getting valid access token:', tokenError);
        return [];
      }
      // Use instanceUrl for browse URLs (stored during OAuth callback)
      browseBaseUrl = credentials.instanceUrl
        ? normalizeInstanceUrl(credentials.instanceUrl)
        : `https://atlassian.net`;
    } else if (credentials.authType === 'basic') {
      // Basic Auth (legacy)
      if (!credentials.instanceUrl) {
        console.error('[JIRA] Basic auth credentials missing instanceUrl');
        return [];
      }
      baseUrl = normalizeInstanceUrl(credentials.instanceUrl);
      browseBaseUrl = baseUrl;
      authHeader = getBasicAuthHeader(credentials);
    } else {
      console.error('[JIRA] Unknown authType:', credentials.authType);
      return [];
    }

    // Build JQL query
    let jql = 'assignee = currentUser() AND statusCategory != Done';

    if (credentials.projectKeys && credentials.projectKeys.length > 0) {
      const projectsFilter = credentials.projectKeys.map((p) => `"${p}"`).join(', ');
      jql += ` AND project IN (${projectsFilter})`;
    }

    // Note: JIRA JQL doesn't support NULLS LAST, issues without due dates will appear at the end anyway
    jql += ' ORDER BY duedate ASC';

    // Use the new /search/jql endpoint (the old /search was deprecated and removed in 2025)
    // See: https://developer.atlassian.com/changelog/#CHANGE-2046
    const searchUrl = `${baseUrl}/rest/api/3/search/jql`;

    const response = await fetch(searchUrl, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jql,
        maxResults: 100,
        fields: ['summary', 'description', 'duedate', 'status', 'issuetype', 'project', 'assignee', 'priority', 'labels'],
      }),
    });

    if (!response.ok) {
      console.error('[JIRA] Search API error:', response.status, await response.text());
      return [];
    }

    const data: JiraSearchResponse = await response.json();

    // Filter issues with due dates in range, but keep issues without due dates
    const start = new Date(startDate);
    const end = new Date(endDate);

    const filteredIssues = data.issues.filter((issue) => {
      if (!issue.fields.duedate) return true;
      const dueDate = new Date(issue.fields.duedate);
      return dueDate >= start && dueDate <= end;
    });

    const fallbackStart = new Date().toISOString();

    const items: UnifiedCalendarItem[] = [];
    for (const issue of filteredIssues) {
      try {
        const statusCategory = mapStatusCategory(issue.fields.status.statusCategory.key);
        const statusName = issue.fields.status.name;

        // Check if this status is considered "complete"
        // - If user configured doneStatusNames, check if current status is in that list
        // - Otherwise, fall back to standard "done" category check
        const doneStatusNames = credentials.doneStatusNames;
        const isComplete = doneStatusNames && doneStatusNames.length > 0
          ? doneStatusNames.some(name => name.toLowerCase() === statusName.toLowerCase())
          : statusCategory === 'done';

        const metadata: JiraMetadata = {
          type: 'jira',
          projectKey: issue.fields.project.key,
          projectName: issue.fields.project.name,
          issueKey: issue.key,
          issueType: issue.fields.issuetype.name,
          status: statusName,
          statusCategory,
          assignee: issue.fields.assignee?.displayName,
          priority: issue.fields.priority?.name,
          labels: issue.fields.labels,
          isComplete,
        };

        items.push({
          id: `${instanceId}:${issue.key}`,
          sourceInstanceId: instanceId,
          sourceType: 'jira',
          title: issue.fields.summary,
          description: issue.fields.description || undefined,
          start: issue.fields.duedate || fallbackStart,
          isAllDay: true,
          color: instanceColor,
          sourceUrl: `${browseBaseUrl}/browse/${issue.key}`,
          metadata,
        });
      } catch (mapError) {
        console.error('[JIRA] Error mapping issue:', issue.key, mapError);
      }
    }

    return items;
  } catch (error) {
    console.error('[JIRA] Error fetching issues:', error);
    return [];
  }
}

export async function validateJiraCredentials(
  credentials: JiraCredentials
): Promise<boolean> {
  try {
    let baseUrl: string;
    let authHeader: string;

    if (credentials.authType === 'oauth') {
      if (!credentials.accessToken || !credentials.cloudId) return false;
      baseUrl = getOAuthBaseUrl(credentials.cloudId);
      authHeader = `Bearer ${credentials.accessToken}`;
    } else {
      if (!credentials.instanceUrl) return false;
      baseUrl = normalizeInstanceUrl(credentials.instanceUrl);
      authHeader = getBasicAuthHeader(credentials);
    }

    // Use search/jql endpoint which works with read:jira-work scope
    // (The /myself endpoint requires read:me scope which may not be configured)
    const response = await fetch(`${baseUrl}/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jql: 'assignee = currentUser()',
        maxResults: 1,
        fields: ['summary'],
      }),
    });

    return response.ok;
  } catch {
    return false;
  }
}

export interface TransitionResult {
  success: boolean;
  newStatus?: string;
  newStatusCategory?: 'todo' | 'in_progress' | 'done';
  error?: string;
}

export type TransitionOptions =
  | { targetStatus: 'done' | 'todo' }  // Legacy: auto-select transition
  | { transitionId: string; transitionName: string };  // New: execute specific transition

export async function transitionJiraIssue(
  credentials: JiraCredentials,
  issueKey: string,
  options: TransitionOptions,
  sourceId: string
): Promise<TransitionResult> {
  try {
    let baseUrl: string;
    let authHeader: string;

    if (credentials.authType === 'oauth') {
      if (!credentials.cloudId) {
        return { success: false, error: 'Missing cloudId' };
      }
      const tokenResult = await getValidAccessToken(credentials, sourceId);
      baseUrl = getOAuthBaseUrl(credentials.cloudId);
      authHeader = `Bearer ${tokenResult.accessToken}`;
    } else {
      if (!credentials.instanceUrl) {
        return { success: false, error: 'Missing instanceUrl' };
      }
      baseUrl = normalizeInstanceUrl(credentials.instanceUrl);
      authHeader = getBasicAuthHeader(credentials);
    }

    const transitionsUrl = `${baseUrl}/rest/api/3/issue/${issueKey}/transitions`;
    let transitionId: string;
    let targetStatusName: string | undefined;
    let targetCategory: string | undefined;

    if ('transitionId' in options) {
      // New mode: use provided transitionId directly
      transitionId = options.transitionId;
      targetStatusName = options.transitionName;
    } else {
      // Legacy mode: find transition by target status category
      const transitionsResponse = await fetch(transitionsUrl, {
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
        },
      });

      if (!transitionsResponse.ok) {
        console.error('JIRA transitions API error:', transitionsResponse.status);
        return { success: false, error: 'Failed to fetch transitions' };
      }

      const transitionsData = await transitionsResponse.json();
      const transitions = transitionsData.transitions as Array<{
        id: string;
        name: string;
        to: { name: string; statusCategory: { key: string } };
      }>;

      // Find a transition that leads to the target status category
      const targetCategoryKey = options.targetStatus === 'done' ? 'done' : 'new';
      const transition = transitions.find((t) => t.to.statusCategory.key === targetCategoryKey);

      if (!transition) {
        console.error(`No transition found to ${options.targetStatus} status`);
        return { success: false, error: `No transition available to ${options.targetStatus}` };
      }

      transitionId = transition.id;
      targetStatusName = transition.to.name;
      targetCategory = transition.to.statusCategory.key;
    }

    // Execute the transition
    const executeResponse = await fetch(transitionsUrl, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        transition: { id: transitionId },
      }),
    });

    if (!executeResponse.ok && executeResponse.status !== 204) {
      const errorText = await executeResponse.text();
      console.error('JIRA transition error:', executeResponse.status, errorText);
      return { success: false, error: 'Failed to execute transition' };
    }

    // Fetch the issue to get the actual new status
    const issueResponse = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}?fields=status`, {
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
    });

    if (issueResponse.ok) {
      const issueData = await issueResponse.json();
      const newStatus = issueData.fields?.status;
      return {
        success: true,
        newStatus: newStatus?.name || targetStatusName,
        newStatusCategory: mapStatusCategory(newStatus?.statusCategory?.key || targetCategory || 'new'),
      };
    }

    // If we couldn't fetch the updated issue, return success with the expected status
    return {
      success: true,
      newStatus: targetStatusName,
      newStatusCategory: targetCategory ? mapStatusCategory(targetCategory) : undefined,
    };
  } catch (error) {
    console.error('Error transitioning JIRA issue:', error);
    return { success: false, error: 'Unexpected error during transition' };
  }
}
