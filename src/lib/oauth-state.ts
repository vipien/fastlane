import crypto from 'crypto';
import { encrypt, decrypt } from '@/lib/encryption';
import { SourceType } from '@/types';

export interface OAuthStatePayload {
  state: string;
  sourceType: SourceType;
  displayName: string;
  color: string;
  calendarId?: string;
  projectKeys?: string[]; // JIRA project filter
  returnTo?: string;
}

export function createOAuthState(payload: Omit<OAuthStatePayload, 'state'>): {
  state: string;
  cookieValue: string;
} {
  const state = crypto.randomBytes(16).toString('hex');
  const data = JSON.stringify({ ...payload, state });
  const { encrypted, iv } = encrypt(data);
  return { state, cookieValue: `${iv}:${encrypted}` };
}

export function parseOAuthState(cookieValue: string | undefined): OAuthStatePayload | null {
  if (!cookieValue) return null;
  const [iv, encrypted] = cookieValue.split(':');
  if (!iv || !encrypted) return null;
  try {
    const decoded = decrypt(encrypted, iv);
    return JSON.parse(decoded) as OAuthStatePayload;
  } catch {
    return null;
  }
}
