/**
 * Device Identity + Keypair Management
 * 
 * Generates and persists Ed25519 keypair for device authentication
 * with OpenClaw Gateway.
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const DEVICE_KEYS_DIR = path.join(process.cwd(), '.gateway-device');
const KEYS_FILE = path.join(DEVICE_KEYS_DIR, 'keys.json');

// Ed25519 SPKI prefix (12 bytes): 30 2a 30 05 06 03 2b 65 70 03 21 00
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export interface DeviceIdentity {
  id: string;           // SHA256 fingerprint of raw public key bytes (64 hex chars)
  publicKey: string;    // PEM format
  privateKey: string;   // PEM format
  createdAt: string;    // ISO timestamp
}

export interface SignatureParams {
  deviceId: string;
  clientId: string;
  clientMode: string;
  role: string;
  scopes: string[];
  signedAtMs: number;
  token: string;
  nonce: string;
}

/**
 * Extracts the raw 32-byte Ed25519 public key from PEM format
 */
function derivePublicKeyRaw(publicKeyPem: string): Buffer {
  const key = crypto.createPublicKey(publicKeyPem);
  const spki = key.export({ type: 'spki', format: 'der' });
  
  // Ed25519 SPKI is exactly prefix (12 bytes) + raw key (32 bytes) = 44 bytes
  if (spki.length === ED25519_SPKI_PREFIX.length + 32 &&
      spki.subarray(0, ED25519_SPKI_PREFIX.length).equals(ED25519_SPKI_PREFIX)) {
    return spki.subarray(ED25519_SPKI_PREFIX.length);
  }
  
  // Fallback (shouldn't happen for Ed25519)
  return spki;
}

/**
 * Derives device ID from public key PEM (SHA256 of raw key bytes)
 */
function fingerprintPublicKey(publicKeyPem: string): string {
  const raw = derivePublicKeyRaw(publicKeyPem);
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Converts raw public key bytes to base64url encoding (for connect params)
 */
export function publicKeyRawBase64Url(publicKeyPem: string): string {
  const raw = derivePublicKeyRaw(publicKeyPem);
  return raw
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/g, '');
}

/**
 * Gets existing device identity or creates a new one
 */
export function getOrCreateDeviceIdentity(): DeviceIdentity {
  // Try to load existing identity
  if (fs.existsSync(KEYS_FILE)) {
    try {
      const stored = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf-8'));
      // Re-derive device ID to ensure it's correct
      const derivedId = fingerprintPublicKey(stored.publicKey);
      if (derivedId !== stored.id) {
        console.log('[DeviceIdentity] Fixing device ID mismatch:', stored.id, '->', derivedId);
        stored.id = derivedId;
        fs.writeFileSync(KEYS_FILE, JSON.stringify(stored, null, 2), { mode: 0o600 });
      }
      console.log('[DeviceIdentity] Loaded existing identity:', stored.id);
      return stored as DeviceIdentity;
    } catch (err) {
      console.warn('[DeviceIdentity] Failed to load existing keys, regenerating');
    }
  }

  // Generate new Ed25519 keypair
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  // Derive device ID (SHA256 hash of raw public key bytes)
  const deviceId = fingerprintPublicKey(publicKey);

  const identity: DeviceIdentity = {
    id: deviceId,
    publicKey,
    privateKey,
    createdAt: new Date().toISOString(),
  };

  // Persist with secure permissions
  fs.mkdirSync(DEVICE_KEYS_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(KEYS_FILE, JSON.stringify(identity, null, 2), { mode: 0o600 });

  console.log('[DeviceIdentity] Created new identity:', deviceId);
  return identity;
}

/**
 * Builds the payload string for signing according to OpenClaw protocol v2
 * 
 * Format: version|deviceId|clientId|clientMode|role|scopes|signedAtMs|token|nonce
 */
export function buildSignaturePayload(params: SignatureParams): string {
  const version = 'v2'; // Always use v2 with nonce
  const scopesStr = params.scopes.join(',');
  
  return [
    version,
    params.deviceId,
    params.clientId,
    params.clientMode,
    params.role,
    scopesStr,
    String(params.signedAtMs),
    params.token,
    params.nonce,
  ].join('|');
}

/**
 * Signs a payload with the device's private key using Ed25519
 * Returns base64url-encoded signature (as required by Gateway)
 */
export function signPayload(payload: string, privateKeyPem: string): string {
  const privateKey = crypto.createPrivateKey(privateKeyPem);
  const signature = crypto.sign(null, Buffer.from(payload, 'utf8'), privateKey);
  // Convert to base64url
  return signature
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/g, '');
}

/**
 * Signs the connect challenge for OpenClaw Gateway authentication
 */
export function signConnectChallenge(params: {
  identity: DeviceIdentity;
  nonce: string;
  signedAtMs: number;
  clientId: string;
  clientMode: string;
  role: string;
  scopes: string[];
  token: string;
}): string {
  const payload = buildSignaturePayload({
    deviceId: params.identity.id,
    clientId: params.clientId,
    clientMode: params.clientMode,
    role: params.role,
    scopes: params.scopes,
    signedAtMs: params.signedAtMs,
    token: params.token,
    nonce: params.nonce,
  });

  return signPayload(payload, params.identity.privateKey);
}

/**
 * Verifies that the device identity is valid and the keypair works
 */
export function verifyIdentity(identity: DeviceIdentity): boolean {
  try {
    // Test sign and verify
    const testPayload = 'test-payload';
    const signature = signPayload(testPayload, identity.privateKey);
    
    const publicKey = crypto.createPublicKey(identity.publicKey);
    const signatureBuffer = Buffer.from(signature, 'base64');
    
    return crypto.verify(null, Buffer.from(testPayload), publicKey, signatureBuffer);
  } catch {
    return false;
  }
}
