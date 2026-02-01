import {
  UnifiedCalendarItem,
  GoogleCalendarMetadata,
  GoogleCalendarCredentials,
} from '@/types';

interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  location?: string;
  attendees?: Array<{ email: string }>;
  hangoutLink?: string;
  htmlLink: string;
}

interface GoogleCalendarResponse {
  items: GoogleCalendarEvent[];
}

async function refreshAccessToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to refresh Google access token');
  }

  const data = await response.json();
  return data.access_token;
}

export async function fetchGoogleCalendarEvents(
  credentials: GoogleCalendarCredentials,
  startDate: string,
  endDate: string,
  instanceId: string,
  instanceColor: string,
  instanceName: string
): Promise<UnifiedCalendarItem[]> {
  try {
    const accessToken = await refreshAccessToken(
      credentials.clientId,
      credentials.clientSecret,
      credentials.refreshToken
    );

    const calendarId = credentials.calendarId || 'primary';

    const params = new URLSearchParams({
      timeMin: new Date(startDate).toISOString(),
      timeMax: new Date(endDate).toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '250',
    });

    const response = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      console.error('Google Calendar API error:', response.status);
      return [];
    }

    const data: GoogleCalendarResponse = await response.json();

    return data.items.map((event): UnifiedCalendarItem => {
      const isAllDay = !event.start.dateTime;
      const metadata: GoogleCalendarMetadata = {
        type: 'google_calendar',
        calendarName: instanceName,
        location: event.location,
        attendees: event.attendees?.map((a) => a.email),
        conferenceLink: event.hangoutLink,
      };

      return {
        id: `${instanceId}:${event.id}`,
        sourceInstanceId: instanceId,
        sourceType: 'google_calendar',
        title: event.summary || '(No title)',
        description: event.description,
        start: event.start.dateTime || event.start.date || '',
        end: event.end.dateTime || event.end.date,
        isAllDay,
        color: instanceColor,
        sourceUrl: event.htmlLink,
        metadata,
      };
    });
  } catch (error) {
    console.error('Error fetching Google Calendar events:', error);
    return [];
  }
}

export async function validateGoogleCalendarCredentials(
  credentials: GoogleCalendarCredentials
): Promise<boolean> {
  try {
    const accessToken = await refreshAccessToken(
      credentials.clientId,
      credentials.clientSecret,
      credentials.refreshToken
    );
    return !!accessToken;
  } catch {
    return false;
  }
}
