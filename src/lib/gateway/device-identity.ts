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

export interface DeviceIdentity {
  id: string;           // SHA256 fingerprint of public key (first 32 chars)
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
 * Gets existing device identity or creates a new one
 */
export function getOrCreateDeviceIdentity(): DeviceIdentity {
  // Try to load existing identity
  if (fs.existsSync(KEYS_FILE)) {
    try {
      const stored = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf-8'));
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

  // Derive device ID (SHA256 hash of public key, first 32 chars)
  const deviceId = crypto
    .createHash('sha256')
    .update(publicKey)
    .digest('hex')
    .substring(0, 32);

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
 */
export function signPayload(payload: string, privateKeyPem: string): string {
  const privateKey = crypto.createPrivateKey(privateKeyPem);
  const signature = crypto.sign(null, Buffer.from(payload), privateKey);
  return signature.toString('base64');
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
