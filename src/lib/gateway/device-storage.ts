/**
 * Device Token Storage
 * 
 * Persists and retrieves device tokens issued by the Gateway.
 * Tokens are stored per-device for re-use across connections.
 */

import * as fs from 'fs';
import * as path from 'path';

const DEVICE_KEYS_DIR = path.join(process.cwd(), '.gateway-device');
const TOKENS_FILE = path.join(DEVICE_KEYS_DIR, 'tokens.json');

interface TokenStore {
  [deviceId: string]: {
    token: string;
    role: string;
    scopes: string[];
    issuedAt: string;
  };
}

/**
 * Gets the stored device token for a device ID
 */
export function getDeviceToken(deviceId: string): string | null {
  if (!fs.existsSync(TOKENS_FILE)) {
    return null;
  }

  try {
    const store: TokenStore = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf-8'));
    return store[deviceId]?.token || null;
  } catch {
    return null;
  }
}

/**
 * Gets the full token info for a device ID
 */
export function getDeviceTokenInfo(deviceId: string): TokenStore[string] | null {
  if (!fs.existsSync(TOKENS_FILE)) {
    return null;
  }

  try {
    const store: TokenStore = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf-8'));
    return store[deviceId] || null;
  } catch {
    return null;
  }
}

/**
 * Saves a device token
 */
export function saveDeviceToken(
  deviceId: string,
  token: string,
  role: string,
  scopes: string[]
): void {
  let store: TokenStore = {};

  if (fs.existsSync(TOKENS_FILE)) {
    try {
      store = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf-8'));
    } catch {
      store = {};
    }
  }

  store[deviceId] = {
    token,
    role,
    scopes,
    issuedAt: new Date().toISOString(),
  };

  fs.mkdirSync(DEVICE_KEYS_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(TOKENS_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });

  console.log('[DeviceStorage] Saved device token for:', deviceId);
}

/**
 * Removes a device token
 */
export function removeDeviceToken(deviceId: string): void {
  if (!fs.existsSync(TOKENS_FILE)) {
    return;
  }

  try {
    const store: TokenStore = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf-8'));
    delete store[deviceId];
    fs.writeFileSync(TOKENS_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
    console.log('[DeviceStorage] Removed device token for:', deviceId);
  } catch {
    // Ignore errors
  }
}

/**
 * Checks if we have a valid device token
 */
export function hasDeviceToken(deviceId: string): boolean {
  return getDeviceToken(deviceId) !== null;
}
