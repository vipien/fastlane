'use client';

import { useState, useEffect } from 'react';
import { Settings, Timer, Coffee } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useTimeTrackingStore } from '@/stores/time-tracking-store';
import { requestNotificationPermission, getNotificationPermission } from '@/lib/notifications';

export function PomodoroSettings() {
  const {
    pomodoroEnabled,
    workDurationMinutes,
    breakDurationMinutes,
    togglePomodoro,
    setPomodoroConfig,
  } = useTimeTrackingStore();

  const [localWork, setLocalWork] = useState(workDurationMinutes);
  const [localBreak, setLocalBreak] = useState(breakDurationMinutes);
  const [notificationStatus, setNotificationStatus] = useState<string>('checking');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const status = getNotificationPermission();
    setNotificationStatus(status);
  }, []);

  useEffect(() => {
    setLocalWork(workDurationMinutes);
    setLocalBreak(breakDurationMinutes);
  }, [workDurationMinutes, breakDurationMinutes]);

  const handleToggle = async (enabled: boolean) => {
    if (enabled && notificationStatus !== 'granted') {
      const granted = await requestNotificationPermission();
      setNotificationStatus(granted ? 'granted' : 'denied');
      if (!granted) {
        return; // Don't enable if notifications denied
      }
    }
    togglePomodoro(enabled);
  };

  const handleSave = () => {
    setPomodoroConfig(localWork, localBreak);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-full hover:bg-primary-foreground/20"
        >
          <Settings className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72" align="end">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-primary" />
              <span className="font-medium">Pomodoro</span>
            </div>
            <Switch
              checked={pomodoroEnabled}
              onCheckedChange={handleToggle}
            />
          </div>

          {notificationStatus === 'denied' && (
            <p className="text-xs text-destructive">
              Las notificaciones fueron bloqueadas. Habilitalas en la configuracion del navegador.
            </p>
          )}

          {pomodoroEnabled && (
            <>
              <div className="space-y-2">
                <Label htmlFor="work-duration" className="flex items-center gap-2 text-sm">
                  <Timer className="h-3 w-3" />
                  Tiempo de trabajo (min)
                </Label>
                <Input
                  id="work-duration"
                  type="number"
                  min={1}
                  max={120}
                  value={localWork}
                  onChange={(e) => setLocalWork(Math.max(1, parseInt(e.target.value) || 1))}
                  className="h-8"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="break-duration" className="flex items-center gap-2 text-sm">
                  <Coffee className="h-3 w-3" />
                  Tiempo de descanso (min)
                </Label>
                <Input
                  id="break-duration"
                  type="number"
                  min={1}
                  max={60}
                  value={localBreak}
                  onChange={(e) => setLocalBreak(Math.max(1, parseInt(e.target.value) || 1))}
                  className="h-8"
                />
              </div>

              <Button
                onClick={handleSave}
                size="sm"
                className="w-full"
                disabled={localWork === workDurationMinutes && localBreak === breakDurationMinutes}
              >
                Guardar
              </Button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
