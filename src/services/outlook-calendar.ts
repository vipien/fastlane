import {
  UnifiedCalendarItem,
  OutlookCalendarMetadata,
  OutlookCalendarCredentials,
} from '@/types';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { encrypt } from '@/lib/encryption';
import { eq } from 'drizzle-orm';

// Token refresh buffer - refresh 5 minutes before expiration
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;
const MICROSOFT_TOKEN_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
const GRAPH_API_BASE = 'https://graph.microsoft.com/v1.0';

interface OutlookCalendarEvent {
  id: string;
  subject: string;
  bodyPreview?: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  isAllDay: boolean;
  location?: { displayName: string };
  attendees?: Array<{ emailAddress: { address: string; name: string } }>;
  onlineMeeting?: { joinUrl: string };
  webLink: string;
}

interface OutlookCalendarResponse {
  value: OutlookCalendarEvent[];
  '@odata.nextLink'?: string;
}

interface TokenRefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

async function refreshAccessToken(refreshToken: string): Promise<TokenRefreshResult> {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Missing Microsoft OAuth env vars');
  }

  const response = await fetch(MICROSOFT_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
      scope: 'offline_access User.Read Calendars.Read',
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error_description || 'Failed to refresh Microsoft token');
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken, // Microsoft may or may not rotate
    expiresIn: data.expires_in,
  };
}

async function getValidAccessToken(
  credentials: OutlookCalendarCredentials,
  sourceId: string
): Promise<{ accessToken: string; credentials: OutlookCalendarCredentials }> {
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

  // Update credentials with new tokens
  const updatedCredentials: OutlookCalendarCredentials = {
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

export async function fetchOutlookCalendarEvents(
  credentials: OutlookCalendarCredentials,
  startDate: string,
  endDate: string,
  instanceId: string,
  instanceColor: string,
  instanceName: string
): Promise<UnifiedCalendarItem[]> {
  try {
    const { accessToken } = await getValidAccessToken(credentials, instanceId);

    // Use calendarView endpoint for recurring events expansion
    const calendarId = credentials.calendarId;
    const calendarPath = calendarId
      ? `/me/calendars/${encodeURIComponent(calendarId)}/calendarView`
      : '/me/calendarView';

    const params = new URLSearchParams({
      startDateTime: new Date(startDate).toISOString(),
      endDateTime: new Date(endDate).toISOString(),
      $select: 'id,subject,bodyPreview,start,end,isAllDay,location,attendees,onlineMeeting,webLink',
      $orderby: 'start/dateTime',
      $top: '250',
    });

    const response = await fetch(
      `${GRAPH_API_BASE}${calendarPath}?${params}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Prefer: 'outlook.timezone="UTC"',
        },
      }
    );

    if (!response.ok) {
      console.error('Outlook Calendar API error:', response.status, await response.text());
      return [];
    }

    const data: OutlookCalendarResponse = await response.json();

    return data.value.map((event): UnifiedCalendarItem => {
      const metadata: OutlookCalendarMetadata = {
        type: 'outlook_calendar',
        calendarName: instanceName,
        location: event.location?.displayName,
        attendees: event.attendees?.map((a) => a.emailAddress.address),
        conferenceLink: event.onlineMeeting?.joinUrl,
      };

      // Microsoft Graph returns dateTime in the requested timezone (UTC)
      // For all-day events, only the date portion is relevant
      const startDateTime = event.isAllDay
        ? event.start.dateTime.split('T')[0]
        : event.start.dateTime;
      const endDateTime = event.isAllDay
        ? event.end.dateTime.split('T')[0]
        : event.end.dateTime;

      return {
        id: `${instanceId}:${event.id}`,
        sourceInstanceId: instanceId,
        sourceType: 'outlook_calendar',
        title: event.subject || '(No title)',
        description: event.bodyPreview,
        start: startDateTime,
        end: endDateTime,
        isAllDay: event.isAllDay,
        color: instanceColor,
        sourceUrl: event.webLink,
        metadata,
      };
    });
  } catch (error) {
    console.error('Error fetching Outlook Calendar events:', error);
    return [];
  }
}

export async function validateOutlookCalendarCredentials(
  credentials: OutlookCalendarCredentials,
  sourceId: string
): Promise<boolean> {
  try {
    const { accessToken } = await getValidAccessToken(credentials, sourceId);

    // Test with a simple calendars list request
    const response = await fetch(`${GRAPH_API_BASE}/me/calendars?$top=1`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    return response.ok;
  } catch {
    return false;
  }
}
