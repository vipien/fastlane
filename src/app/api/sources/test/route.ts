import { NextRequest, NextResponse } from 'next/server';
import { SourceType, GoogleCalendarCredentials, TrelloCredentials, SlackCredentials, JiraCredentials } from '@/types';
import { validateGoogleCalendarCredentials } from '@/services/google-calendar';
import { validateTrelloCredentials } from '@/services/trello';
import { validateSlackCredentials } from '@/services/slack';
import { validateJiraCredentials } from '@/services/jira';

export const dynamic = 'force-dynamic';

// POST /api/sources/test - Test credentials before saving
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sourceType, credentials } = body;

    // Validate required fields
    if (!sourceType || !credentials) {
      return NextResponse.json(
        { error: 'Missing required fields: sourceType, credentials' },
        { status: 400 }
      );
    }

    // Validate source type
    const validSourceTypes: SourceType[] = ['google_calendar', 'trello', 'slack', 'jira'];
    if (!validSourceTypes.includes(sourceType)) {
      return NextResponse.json(
        { error: `Invalid sourceType. Must be one of: ${validSourceTypes.join(', ')}` },
        { status: 400 }
      );
    }

    let isValid = false;
    let errorMessage = '';

    try {
      switch (sourceType) {
        case 'google_calendar': {
          const creds: GoogleCalendarCredentials = {
            clientId: credentials.clientId,
            clientSecret: credentials.clientSecret,
            refreshToken: credentials.refreshToken,
            calendarId: credentials.calendarId,
          };
          if (!creds.clientId || !creds.clientSecret || !creds.refreshToken) {
            errorMessage = 'Missing required fields: clientId, clientSecret, refreshToken';
            break;
          }
          isValid = await validateGoogleCalendarCredentials(creds);
          if (!isValid) {
            errorMessage = 'Failed to authenticate with Google Calendar. Please check your credentials.';
          }
          break;
        }

        case 'trello': {
          const creds: TrelloCredentials = {
            apiKey: credentials.apiKey,
            token: credentials.token,
            boardIds: credentials.boardIds,
          };
          if (!creds.apiKey || !creds.token) {
            errorMessage = 'Missing required fields: apiKey, token';
            break;
          }
          isValid = await validateTrelloCredentials(creds);
          if (!isValid) {
            errorMessage = 'Failed to authenticate with Trello. Please check your API key and token.';
          }
          break;
        }

        case 'slack': {
          const creds: SlackCredentials = {
            token: credentials.token,
            workspaceId: credentials.workspaceId,
          };
          if (!creds.token) {
            errorMessage = 'Missing required field: token';
            break;
          }
          isValid = await validateSlackCredentials(creds);
          if (!isValid) {
            errorMessage = 'Failed to authenticate with Slack. Please check your token.';
          }
          break;
        }

        case 'jira': {
          // Basic Auth credentials (manual entry)
          const creds: JiraCredentials = {
            authType: 'basic',
            instanceUrl: credentials.instanceUrl,
            email: credentials.email,
            apiToken: credentials.apiToken,
            projectKeys: credentials.projectKeys,
          };
          if (!creds.instanceUrl || !creds.email || !creds.apiToken) {
            errorMessage = 'Missing required fields: instanceUrl, email, apiToken';
            break;
          }
          isValid = await validateJiraCredentials(creds);
          if (!isValid) {
            errorMessage = 'Failed to authenticate with Jira. Please check your instance URL, email, and API token.';
          }
          break;
        }
      }
    } catch (error) {
      console.error(`Error validating ${sourceType} credentials:`, error);
      errorMessage = error instanceof Error ? error.message : 'Validation failed';
    }

    if (isValid) {
      return NextResponse.json({ valid: true });
    } else {
      return NextResponse.json(
        { valid: false, error: errorMessage || 'Credentials validation failed' },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error('Error testing credentials:', error);
    return NextResponse.json(
      { error: 'Failed to test credentials' },
      { status: 500 }
    );
  }
}
