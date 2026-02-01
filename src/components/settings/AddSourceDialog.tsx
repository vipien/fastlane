'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SourceType, SOURCE_TYPE_LABELS, DEFAULT_SOURCE_COLORS } from '@/types';
import { Calendar, CalendarDays, Trello, MessageSquare, Bug, Loader2, CheckCircle2, XCircle } from 'lucide-react';

interface AddSourceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSourceAdded: () => void;
}

type Step = 'select' | 'configure';

const sourceTypes: { type: SourceType; icon: typeof Calendar; description: string; onlyManual?: boolean }[] = [
  {
    type: 'google_calendar',
    icon: Calendar,
    description: 'Sync events from your Google Calendar',
  },
  {
    type: 'outlook_calendar',
    icon: CalendarDays,
    description: 'Sync events from your Outlook/Microsoft 365 Calendar',
  },
  {
    type: 'trello',
    icon: Trello,
    description: 'Import cards with due dates from Trello boards',
  },
  {
    type: 'slack',
    icon: MessageSquare,
    description: 'View and schedule your Slack saved items',
  },
  {
    type: 'jira',
    icon: Bug,
    description: 'Import issues assigned to you from Jira',
  },
];

export function AddSourceDialog({
  open,
  onOpenChange,
  onSourceAdded,
}: AddSourceDialogProps) {
  const [step, setStep] = useState<Step>('select');
  const [selectedType, setSelectedType] = useState<SourceType | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [color, setColor] = useState('');
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [authMode, setAuthMode] = useState<'oauth' | 'manual'>('oauth');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ valid: boolean; error?: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const resetForm = () => {
    setStep('select');
    setSelectedType(null);
    setDisplayName('');
    setColor('');
    setCredentials({});
    setAuthMode('oauth');
    setTestResult(null);
    setIsTesting(false);
    setIsSaving(false);
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      resetForm();
    }
    onOpenChange(open);
  };

  const handleSelectType = (type: SourceType) => {
    setSelectedType(type);
    setDisplayName(SOURCE_TYPE_LABELS[type]);
    setColor(DEFAULT_SOURCE_COLORS[type]);
    setCredentials({});
    // JIRA only supports manual credentials (API token)
    const sourceConfig = sourceTypes.find((s) => s.type === type);
    setAuthMode(sourceConfig?.onlyManual ? 'manual' : 'oauth');
    setTestResult(null);
    setStep('configure');
  };

  const handleTestConnection = async () => {
    if (!selectedType) return;

    setIsTesting(true);
    setTestResult(null);

    try {
      const response = await fetch('/api/sources/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: selectedType,
          credentials,
        }),
      });

      const data = await response.json();
      setTestResult({ valid: data.valid, error: data.error });
    } catch (error) {
      setTestResult({
        valid: false,
        error: error instanceof Error ? error.message : 'Connection test failed',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    if (!selectedType) return;

    setIsSaving(true);
    try {
      const response = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: selectedType,
          displayName,
          color,
          credentials,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save source');
      }

      onSourceAdded();
      handleOpenChange(false);
    } catch (error) {
      setTestResult({
        valid: false,
        error: error instanceof Error ? error.message : 'Failed to save source',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleOAuthConnect = () => {
    if (!selectedType) return;
    const params = new URLSearchParams();
    params.set('displayName', displayName);
    params.set('color', color);
    params.set('returnTo', '/settings');

    if (selectedType === 'google_calendar' && credentials.calendarId) {
      params.set('calendarId', credentials.calendarId);
    }

    if (selectedType === 'jira' && credentials.projectKeys) {
      params.set('projectKeys', credentials.projectKeys);
    }

    const basePath =
      selectedType === 'google_calendar'
        ? '/api/oauth/google/start'
        : selectedType === 'outlook_calendar'
          ? '/api/oauth/outlook/start'
          : selectedType === 'slack'
            ? '/api/oauth/slack/start'
            : selectedType === 'jira'
              ? '/api/oauth/jira/start'
              : '/api/oauth/trello/start';

    window.location.href = `${basePath}?${params.toString()}`;
  };

  const renderCredentialFields = () => {
    if (!selectedType) return null;

    switch (selectedType) {
      case 'google_calendar':
        return (
          <>
            <div className="space-y-2">
              <Label htmlFor="clientId">Client ID</Label>
              <Input
                id="clientId"
                type="text"
                value={credentials.clientId || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, clientId: e.target.value }))}
                placeholder="Your Google OAuth Client ID"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="clientSecret">Client Secret</Label>
              <Input
                id="clientSecret"
                type="password"
                value={credentials.clientSecret || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, clientSecret: e.target.value }))}
                placeholder="Your Google OAuth Client Secret"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refreshToken">Refresh Token</Label>
              <Input
                id="refreshToken"
                type="password"
                value={credentials.refreshToken || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, refreshToken: e.target.value }))}
                placeholder="OAuth Refresh Token"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="calendarId">Calendar ID (optional)</Label>
              <Input
                id="calendarId"
                type="text"
                value={credentials.calendarId || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, calendarId: e.target.value }))}
                placeholder="primary (default)"
              />
            </div>
          </>
        );

      case 'trello':
        return (
          <>
            <div className="space-y-2">
              <Label htmlFor="apiKey">API Key</Label>
              <Input
                id="apiKey"
                type="text"
                value={credentials.apiKey || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, apiKey: e.target.value }))}
                placeholder="Your Trello API Key"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="token">Token</Label>
              <Input
                id="token"
                type="password"
                value={credentials.token || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, token: e.target.value }))}
                placeholder="Your Trello Token"
              />
            </div>
          </>
        );

      case 'slack':
        return (
          <div className="space-y-2">
            <Label htmlFor="token">Bot Token</Label>
            <Input
              id="token"
              type="password"
              value={credentials.token || ''}
              onChange={(e) => setCredentials((c) => ({ ...c, token: e.target.value }))}
              placeholder="xoxb-your-slack-bot-token"
            />
          </div>
        );

      case 'jira':
        return (
          <>
            <div className="space-y-2">
              <Label htmlFor="instanceUrl">Instance URL</Label>
              <Input
                id="instanceUrl"
                type="url"
                value={credentials.instanceUrl || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, instanceUrl: e.target.value }))}
                placeholder="https://your-company.atlassian.net"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={credentials.email || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, email: e.target.value }))}
                placeholder="your-email@company.com"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="apiToken">API Token</Label>
              <Input
                id="apiToken"
                type="password"
                value={credentials.apiToken || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, apiToken: e.target.value }))}
                placeholder="Your Jira API token"
              />
              <p className="text-xs text-muted-foreground">
                Generate a token at{' '}
                <a
                  href="https://id.atlassian.com/manage-profile/security/api-tokens"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Atlassian Account Settings
                </a>
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="projectKeys">Project Keys (optional)</Label>
              <Input
                id="projectKeys"
                type="text"
                value={credentials.projectKeys || ''}
                onChange={(e) => setCredentials((c) => ({ ...c, projectKeys: e.target.value }))}
                placeholder="PROJ1, PROJ2 (leave empty for all projects)"
              />
            </div>
          </>
        );
    }
  };

  const renderOAuthFields = () => {
    if (selectedType === 'google_calendar') {
      return (
        <div className="space-y-2">
          <Label htmlFor="calendarId">Calendar ID (optional)</Label>
          <Input
            id="calendarId"
            type="text"
            value={credentials.calendarId || ''}
            onChange={(e) => setCredentials((c) => ({ ...c, calendarId: e.target.value }))}
            placeholder="primary (default)"
          />
        </div>
      );
    }

    if (selectedType === 'jira') {
      return (
        <div className="space-y-2">
          <Label htmlFor="projectKeys">Project Keys (optional)</Label>
          <Input
            id="projectKeys"
            type="text"
            value={credentials.projectKeys || ''}
            onChange={(e) => setCredentials((c) => ({ ...c, projectKeys: e.target.value }))}
            placeholder="PROJ1, PROJ2 (leave empty for all projects)"
          />
          <p className="text-xs text-muted-foreground">
            Filter issues to specific projects. Leave empty to see all assigned issues.
          </p>
        </div>
      );
    }

    return null;
  };

  const isCredentialsValid = () => {
    if (!selectedType) return false;

    switch (selectedType) {
      case 'google_calendar':
        return !!credentials.clientId && !!credentials.clientSecret && !!credentials.refreshToken;
      case 'trello':
        return !!credentials.apiKey && !!credentials.token;
      case 'slack':
        return !!credentials.token;
      case 'jira':
        return !!credentials.instanceUrl && !!credentials.email && !!credentials.apiToken;
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {step === 'select' ? 'Add New Source' : `Configure ${SOURCE_TYPE_LABELS[selectedType!]}`}
          </DialogTitle>
        </DialogHeader>

        {step === 'select' ? (
          <div className="space-y-3 py-4">
            {sourceTypes.map(({ type, icon: Icon, description }) => (
              <button
                key={type}
                onClick={() => handleSelectType(type)}
                className="w-full p-4 rounded-lg border hover:border-primary hover:bg-muted/50 transition-colors text-left flex items-start gap-4"
              >
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: DEFAULT_SOURCE_COLORS[type] + '20' }}
                >
                  <Icon className="h-5 w-5" style={{ color: DEFAULT_SOURCE_COLORS[type] }} />
                </div>
                <div>
                  <h3 className="font-medium">{SOURCE_TYPE_LABELS[type]}</h3>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="displayName">Display Name</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="My Calendar"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="color">Color</Label>
              <div className="flex gap-2">
                <Input
                  id="color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-12 h-10 p-1 cursor-pointer"
                />
                <Input
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="#10b981"
                  className="flex-1"
                />
              </div>
            </div>

            <div className="border-t pt-4 space-y-3">
              {/* Only show auth mode toggle if source supports OAuth */}
              {!sourceTypes.find((s) => s.type === selectedType)?.onlyManual && (
                <div>
                  <Label>Authentication</Label>
                  <div className="flex gap-2 mt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={authMode === 'oauth' ? 'secondary' : 'outline'}
                      onClick={() => {
                        setAuthMode('oauth');
                        setTestResult(null);
                      }}
                    >
                      OAuth (Recommended)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={authMode === 'manual' ? 'secondary' : 'outline'}
                      onClick={() => {
                        setAuthMode('manual');
                        setTestResult(null);
                      }}
                    >
                      Manual Credentials
                    </Button>
                  </div>
                </div>
              )}

              {authMode === 'oauth' ? (
                <div className="space-y-3">
                  {renderOAuthFields()}
                  <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                    You will be redirected to authorize access and then returned here.
                  </div>
                </div>
              ) : (
                <div>
                  <h4 className="font-medium mb-3">Credentials</h4>
                  <div className="space-y-3">
                    {renderCredentialFields()}
                  </div>
                </div>
              )}
            </div>

            {/* Test result */}
            {testResult && (
              <div
                className={`p-3 rounded-lg flex items-start gap-2 ${
                  testResult.valid
                    ? 'bg-green-500/10 text-green-700'
                    : 'bg-destructive/10 text-destructive'
                }`}
              >
                {testResult.valid ? (
                  <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
                ) : (
                  <XCircle className="h-5 w-5 flex-shrink-0" />
                )}
                <p className="text-sm">
                  {testResult.valid ? 'Connection successful!' : testResult.error}
                </p>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setStep('select')}
                disabled={isTesting || isSaving}
              >
                Back
              </Button>
              {authMode === 'manual' ? (
                <>
                  <Button
                    variant="outline"
                    onClick={handleTestConnection}
                    disabled={!isCredentialsValid() || isTesting || isSaving}
                  >
                    {isTesting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Testing...
                      </>
                    ) : (
                      'Test Connection'
                    )}
                  </Button>
                  <Button
                    onClick={handleSave}
                    disabled={!isCredentialsValid() || !displayName || isSaving}
                    className="ml-auto"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      'Save'
                    )}
                  </Button>
                </>
              ) : (
                <Button
                  onClick={handleOAuthConnect}
                  disabled={!displayName || !color}
                  className="ml-auto"
                >
                  Connect with {SOURCE_TYPE_LABELS[selectedType!]}
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
