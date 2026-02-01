'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { SourceConfig, SOURCE_TYPE_LABELS } from '@/types';
import { Loader2, CheckCircle, Circle, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface JiraStatus {
  id: string;
  name: string;
  category: 'todo' | 'in_progress' | 'done';
  categoryName: string;
}

interface EditSourceDialogProps {
  source: SourceConfig;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSourceUpdated: (source: SourceConfig) => void;
}

export function EditSourceDialog({
  source,
  open,
  onOpenChange,
  onSourceUpdated,
}: EditSourceDialogProps) {
  const [displayName, setDisplayName] = useState(source.displayName);
  const [color, setColor] = useState(source.color);
  const [enabled, setEnabled] = useState(source.enabled);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // JIRA-specific state
  const [jiraStatuses, setJiraStatuses] = useState<JiraStatus[]>([]);
  const [doneStatusNames, setDoneStatusNames] = useState<string[]>([]);
  const [isLoadingStatuses, setIsLoadingStatuses] = useState(false);
  const [statusesError, setStatusesError] = useState<string | null>(null);

  // Fetch JIRA statuses when dialog opens for JIRA sources
  useEffect(() => {
    if (open && source.sourceType === 'jira') {
      fetchJiraStatuses();
    }
  }, [open, source.id, source.sourceType]);

  const fetchJiraStatuses = async () => {
    setIsLoadingStatuses(true);
    setStatusesError(null);
    try {
      const response = await fetch(`/api/jira/statuses?sourceId=${source.id}`);
      if (!response.ok) {
        throw new Error('Failed to fetch JIRA statuses');
      }
      const data = await response.json();
      setJiraStatuses(data.statuses || []);
      setDoneStatusNames(data.doneStatusNames || []);
    } catch (err) {
      setStatusesError(err instanceof Error ? err.message : 'Failed to load statuses');
    } finally {
      setIsLoadingStatuses(false);
    }
  };

  const toggleDoneStatus = (statusName: string) => {
    setDoneStatusNames(prev =>
      prev.includes(statusName)
        ? prev.filter(s => s !== statusName)
        : [...prev, statusName]
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);

    try {
      const updateBody: Record<string, unknown> = {
        displayName,
        color,
        enabled,
      };

      // For JIRA sources, include completion config update
      if (source.sourceType === 'jira') {
        updateBody.credentialsUpdate = {
          doneStatusNames: doneStatusNames.length > 0 ? doneStatusNames : undefined,
        };
      }

      const response = await fetch(`/api/sources/${source.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateBody),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update source');
      }

      const data = await response.json();
      onSourceUpdated(data.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit {SOURCE_TYPE_LABELS[source.sourceType]}</DialogTitle>
        </DialogHeader>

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

          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="enabled">Enabled</Label>
              <p className="text-xs text-muted-foreground">
                Show events from this source in the calendar
              </p>
            </div>
            <Switch
              id="enabled"
              checked={enabled}
              onCheckedChange={setEnabled}
            />
          </div>

          {/* JIRA Completion Config */}
          {source.sourceType === 'jira' && (
            <>
              <Separator />
              <div className="space-y-3">
                <div>
                  <Label>Completion Statuses</Label>
                  <p className="text-xs text-muted-foreground">
                    Select which statuses count as "completed" (show strikethrough)
                  </p>
                </div>

                {isLoadingStatuses ? (
                  <div className="flex items-center gap-2 py-4 justify-center text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-sm">Loading statuses...</span>
                  </div>
                ) : statusesError ? (
                  <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
                    {statusesError}
                    <Button
                      variant="link"
                      size="sm"
                      className="ml-2 h-auto p-0"
                      onClick={fetchJiraStatuses}
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* Selected statuses */}
                    {doneStatusNames.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {doneStatusNames.map((status) => (
                          <Badge
                            key={status}
                            variant="secondary"
                            className="gap-1 pr-1 bg-green-500/10 text-green-700 hover:bg-green-500/20"
                          >
                            <CheckCircle className="h-3 w-3" />
                            {status}
                            <button
                              type="button"
                              onClick={() => toggleDoneStatus(status)}
                              className="ml-1 rounded-full p-0.5 hover:bg-green-500/30"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* Status list grouped by category */}
                    <div className="max-h-48 overflow-y-auto border rounded-lg divide-y">
                      {['done', 'in_progress', 'todo'].map((category) => {
                        const categoryStatuses = jiraStatuses.filter(
                          (s) => s.category === category
                        );
                        if (categoryStatuses.length === 0) return null;

                        const categoryLabels = {
                          done: 'Done',
                          in_progress: 'In Progress',
                          todo: 'To Do',
                        };

                        return (
                          <div key={category}>
                            <div className="px-3 py-1.5 bg-muted/50 text-xs font-medium text-muted-foreground">
                              {categoryLabels[category as keyof typeof categoryLabels]}
                            </div>
                            {categoryStatuses.map((status) => {
                              const isSelected = doneStatusNames.includes(status.name);
                              return (
                                <label
                                  key={status.id}
                                  className={cn(
                                    "flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-muted/50 transition-colors",
                                    isSelected && "bg-green-500/5"
                                  )}
                                >
                                  <Checkbox
                                    checked={isSelected}
                                    onCheckedChange={() => toggleDoneStatus(status.name)}
                                  />
                                  <span className="text-sm flex-1">{status.name}</span>
                                  {isSelected && (
                                    <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>

                    {doneStatusNames.length === 0 && (
                      <p className="text-xs text-muted-foreground italic">
                        No statuses selected. Items will show as completed only when in the "Done" category.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
              {error}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={!displayName || isSaving}
              className="ml-auto"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
