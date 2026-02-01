/**
 * Browser notifications utility for Pomodoro timer
 */

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  return audioContext;
}

function playNotificationSound(type: 'break' | 'work'): void {
  try {
    const ctx = getAudioContext();

    // Resume context if suspended (required after user interaction)
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    if (type === 'break') {
      // Pleasant chime for break time (higher pitch, cheerful)
      oscillator.frequency.setValueAtTime(880, ctx.currentTime); // A5
      oscillator.frequency.setValueAtTime(1100, ctx.currentTime + 0.15); // C#6
      oscillator.frequency.setValueAtTime(1320, ctx.currentTime + 0.3); // E6
    } else {
      // Gentle tone for back to work (lower pitch, calm)
      oscillator.frequency.setValueAtTime(440, ctx.currentTime); // A4
      oscillator.frequency.setValueAtTime(550, ctx.currentTime + 0.2); // C#5
      oscillator.frequency.setValueAtTime(440, ctx.currentTime + 0.4); // A4
    }

    oscillator.type = 'sine';

    // Fade in and out for smoother sound
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05);
    gainNode.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.4);
    gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.6);
  } catch (error) {
    console.warn('Could not play notification sound:', error);
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) {
    console.warn('This browser does not support notifications');
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission === 'denied') {
    return false;
  }

  const permission = await Notification.requestPermission();
  return permission === 'granted';
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function sendNotification(title: string, body: string, options?: NotificationOptions): void {
  if (!('Notification' in window)) {
    console.warn('This browser does not support notifications');
    return;
  }

  if (Notification.permission !== 'granted') {
    console.warn('Notification permission not granted');
    return;
  }

  const notification = new Notification(title, {
    body,
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    tag: 'pomodoro',
    ...options,
  } as NotificationOptions);

  // Auto-close after 10 seconds
  setTimeout(() => notification.close(), 10000);
}

export function sendBreakNotification(): void {
  playNotificationSound('break');
  sendNotification(
    'Tiempo de descanso',
    'Has completado un Pomodoro. Toma un descanso.',
    { tag: 'pomodoro-break' }
  );
}

export function sendWorkNotification(): void {
  playNotificationSound('work');
  sendNotification(
    'Volver al trabajo',
    'Tu descanso ha terminado. Es hora de volver al trabajo.',
    { tag: 'pomodoro-work' }
  );
}
