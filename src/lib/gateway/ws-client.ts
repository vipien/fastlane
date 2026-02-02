/**
 * OpenClaw Gateway WebSocket Client
 * 
 * Implements the full handshake protocol with device authentication.
 */

import WebSocket from 'ws';
import { EventEmitter } from 'events';
import {
  getOrCreateDeviceIdentity,
  signConnectChallenge,
  publicKeyRawBase64Url,
  type DeviceIdentity,
} from './device-identity';
import { getDeviceToken, saveDeviceToken } from './device-storage';
import {
  type GatewayConfig,
  type ConnectChallenge,
  type HelloOkPayload,
  type Session,
  type ChatHistoryResult,
  type RequestFrame,
  type ResponseFrame,
  type EventFrame,
  PROTOCOL_VERSION,
  DEFAULT_GATEWAY_CONFIG,
} from './types';

type ConnectionState = 'disconnected' | 'connecting' | 'handshaking' | 'connected' | 'error';

interface PendingRequest {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

export class GatewayWSClient extends EventEmitter {
  private ws: WebSocket | null = null;
  private config: Required<GatewayConfig>;
  private identity: DeviceIdentity;
  private deviceToken: string | null = null;
  private connectionState: ConnectionState = 'disconnected';
  private requestId = 0;
  private pendingRequests = new Map<string, PendingRequest>();
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private helloOk: HelloOkPayload | null = null;

  constructor(config: GatewayConfig) {
    super();
    this.config = { ...DEFAULT_GATEWAY_CONFIG, ...config } as Required<GatewayConfig>;
    this.identity = getOrCreateDeviceIdentity();
    this.deviceToken = getDeviceToken(this.identity.id);
    
    console.log('[GatewayWS] Initialized with device:', this.identity.id);
    if (this.deviceToken) {
      console.log('[GatewayWS] Found existing device token');
    }
  }

  /**
   * Connect to the Gateway
   */
  async connect(): Promise<void> {
    if (this.connectionState === 'connected' || this.connectionState === 'connecting') {
      console.log('[GatewayWS] Already connected or connecting');
      return;
    }

    this.connectionState = 'connecting';
    
    return new Promise((resolve, reject) => {
      console.log('[GatewayWS] Connecting to:', this.config.url);
      
      this.ws = new WebSocket(this.config.url);

      const connectTimeout = setTimeout(() => {
        this.ws?.close();
        reject(new Error('Connection timeout'));
      }, 30000);

      this.ws.on('open', () => {
        console.log('[GatewayWS] Socket opened, waiting for challenge...');
        this.connectionState = 'handshaking';
      });

      this.ws.on('message', async (data: Buffer) => {
        try {
          const msg = JSON.parse(data.toString());
          await this.handleMessage(msg, resolve, reject, connectTimeout);
        } catch (err) {
          console.error('[GatewayWS] Failed to parse message:', err);
        }
      });

      this.ws.on('error', (err) => {
        console.error('[GatewayWS] Socket error:', err.message);
        this.connectionState = 'error';
        clearTimeout(connectTimeout);
        reject(err);
      });

      this.ws.on('close', (code, reason) => {
        console.log(`[GatewayWS] Socket closed: ${code} ${reason?.toString() || ''}`);
        this.handleDisconnect();
      });
    });
  }

  /**
   * Handle incoming message
   */
  private async handleMessage(
    msg: Record<string, unknown>,
    connectResolve?: (value: void) => void,
    connectReject?: (reason: Error) => void,
    connectTimeout?: NodeJS.Timeout
  ): Promise<void> {
    // Challenge event
    if (msg.type === 'event' && msg.event === 'connect.challenge') {
      const challenge = msg.payload as ConnectChallenge;
      console.log('[GatewayWS] Received challenge, nonce:', challenge.nonce.substring(0, 8) + '...');
      
      try {
        await this.respondToChallenge(challenge);
      } catch (err) {
        console.error('[GatewayWS] Failed to respond to challenge:', err);
        connectReject?.(err as Error);
        clearTimeout(connectTimeout);
      }
      return;
    }

    // Response to connect request (hello-ok)
    if (msg.type === 'res' && (msg as unknown as ResponseFrame).payload) {
      const response = msg as unknown as ResponseFrame;
      const payload = response.payload as HelloOkPayload | undefined;
      
      if (payload?.type === 'hello-ok') {
        this.helloOk = payload;
        this.connectionState = 'connected';
        this.reconnectAttempts = 0;
        
        console.log('[GatewayWS] Handshake complete! Server:', payload.server.version);
        console.log('[GatewayWS] Features:', payload.features.methods.length, 'methods,', payload.features.events.length, 'events');
        
        // Save device token if issued
        if (payload.auth?.deviceToken) {
          this.deviceToken = payload.auth.deviceToken;
          saveDeviceToken(
            this.identity.id,
            payload.auth.deviceToken,
            payload.auth.role,
            payload.auth.scopes
          );
          console.log('[GatewayWS] Device token saved');
        }
        
        clearTimeout(connectTimeout);
        connectResolve?.();
        this.emit('connected', payload);
        return;
      }
      
      // Check for error response
      if (!response.ok && response.error) {
        const errorMsg = response.error.message || 'Connect failed';
        console.error('[GatewayWS] Connect error:', errorMsg);
        
        // Check for pairing required
        if (response.error.code === 'NOT_PAIRED' || errorMsg.includes('pairing')) {
          console.log('[GatewayWS] Device pairing required. Approve in OpenClaw Control UI or CLI:');
          console.log(`  openclaw gateway pairing approve ${this.identity.id}`);
          this.emit('pairing-required', this.identity.id);
        }
        
        clearTimeout(connectTimeout);
        connectReject?.(new Error(errorMsg));
        return;
      }
    }

    // Response to regular request
    if (msg.type === 'res') {
      const response = msg as unknown as ResponseFrame;
      const pending = this.pendingRequests.get(response.id);
      
      if (pending) {
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(response.id);
        
        if (response.ok) {
          pending.resolve(response.payload);
        } else {
          pending.reject(new Error(response.error?.message || 'Request failed'));
        }
      }
      return;
    }

    // Event
    if (msg.type === 'event') {
      const event = msg as unknown as EventFrame;
      console.log('[GatewayWS] Event:', event.event);
      this.emit('event', event);
      this.emit(event.event, event.payload);
      return;
    }
  }

  /**
   * Build auth object based on config mode and device token
   */
  private buildAuthObject(): { token?: string; password?: string } {
    // If we have a device token, use it (after first pairing)
    if (this.deviceToken) {
      return { token: this.deviceToken };
    }

    // In password mode, send password for auth
    // Note: we also include token if available, since signature uses auth.token
    if (this.config.authMode === 'password') {
      return {
        token: this.config.token,  // May be undefined, but needed for signature verification
        password: this.config.password,
      };
    }

    return { token: this.config.token };
  }

  /**
   * Respond to the connect challenge
   */
  private async respondToChallenge(challenge: ConnectChallenge): Promise<void> {
    const signedAt = challenge.ts;
    const role = 'operator';
    const scopes = ['operator.read', 'operator.write'];

    // For signing, use the token (signature is verified against auth.token, not password)
    // If we have a device token from previous pairing, use that
    // Otherwise use the configured token (may be undefined/empty in password-only mode)
    const tokenForSigning = this.deviceToken || this.config.token || '';

    // Sign the challenge
    const signature = signConnectChallenge({
      identity: this.identity,
      nonce: challenge.nonce,
      signedAtMs: signedAt,
      clientId: 'gateway-client',
      clientMode: 'backend',
      role,
      scopes,
      token: tokenForSigning,
    });

    // Build connect request
    const connectReq: RequestFrame = {
      type: 'req',
      id: this.nextRequestId(),
      method: 'connect',
      params: {
        minProtocol: PROTOCOL_VERSION,
        maxProtocol: PROTOCOL_VERSION,
        client: {
          id: 'gateway-client',
          displayName: 'Fastlane Backend',
          version: this.config.clientVersion,
          platform: 'linux',
          mode: 'backend',
        },
        role,
        scopes,
        caps: [],
        commands: [],
        permissions: {},
        auth: this.buildAuthObject(),
        locale: 'en-US',
        userAgent: `fastlane-backend/${this.config.clientVersion}`,
        device: {
          id: this.identity.id,
          publicKey: publicKeyRawBase64Url(this.identity.publicKey),
          signature,
          signedAt,
          nonce: challenge.nonce,
        },
      },
    };

    console.log('[GatewayWS] Sending connect request...');
    this.send(connectReq);
  }

  /**
   * Send a request and wait for response
   */
  async request<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    if (this.connectionState !== 'connected') {
      throw new Error('Not connected to Gateway');
    }

    const id = this.nextRequestId();
    const req: RequestFrame = { type: 'req', id, method, params };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Request timeout: ${method}`));
      }, 30000);

      this.pendingRequests.set(id, {
        resolve: resolve as (result: unknown) => void,
        reject,
        timeout,
      });

      this.send(req);
    });
  }

  /**
   * Get list of sessions
   */
  async sessionsList(params: {
    limit?: number;
    activeMinutes?: number;
  } = {}): Promise<{ sessions: Session[] }> {
    return this.request('sessions.list', params);
  }

  /**
   * Get list of configured agents from Gateway
   * Returns: { defaultId, mainKey, scope, agents: [{ id, name?, role?, identity? }] }
   */
  async agentsList(): Promise<{
    defaultId: string;
    mainKey?: string;
    scope: string;
    agents: Array<{
      id: string;
      name?: string;
      role?: string;
      identity?: { name?: string; role?: string; theme?: string; emoji?: string; avatar?: string; avatarUrl?: string };
    }>;
  }> {
    return this.request('agents.list', {});
  }

  /**
   * Get chat history for a session
   */
  async chatHistory(params: {
    sessionKey: string;
    limit?: number;
    includeTools?: boolean;
  }): Promise<ChatHistoryResult> {
    return this.request('chat.history', params);
  }

  /**
   * Send raw data
   */
  private send(data: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    } else {
      console.warn('[GatewayWS] Cannot send, socket not open');
    }
  }

  /**
   * Generate next request ID
   */
  private nextRequestId(): string {
    return `req-${++this.requestId}`;
  }

  /**
   * Handle disconnection
   */
  private handleDisconnect(): void {
    const wasConnected = this.connectionState === 'connected';
    this.connectionState = 'disconnected';
    this.ws = null;
    this.helloOk = null;

    // Clear pending requests
    this.pendingRequests.forEach((pending) => {
      clearTimeout(pending.timeout);
      pending.reject(new Error('Connection closed'));
    });
    this.pendingRequests.clear();

    this.emit('disconnected');

    // Auto-reconnect if was connected
    if (wasConnected && this.reconnectAttempts < this.config.maxReconnectAttempts) {
      this.scheduleReconnect();
    }
  }

  /**
   * Schedule reconnection
   */
  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      return;
    }

    this.reconnectAttempts++;
    const delay = this.config.reconnectIntervalMs * Math.min(this.reconnectAttempts, 5);
    
    console.log(`[GatewayWS] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        await this.connect();
      } catch (err) {
        console.error('[GatewayWS] Reconnect failed:', (err as Error).message);
        if (this.reconnectAttempts < this.config.maxReconnectAttempts) {
          this.scheduleReconnect();
        } else {
          console.error('[GatewayWS] Max reconnect attempts reached');
          this.emit('reconnect-failed');
        }
      }
    }, delay);
  }

  /**
   * Disconnect from Gateway
   */
  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    this.reconnectAttempts = this.config.maxReconnectAttempts; // Prevent auto-reconnect
    this.ws?.close();
  }

  /**
   * Get connection state
   */
  getState(): ConnectionState {
    return this.connectionState;
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connectionState === 'connected';
  }

  /**
   * Get device ID
   */
  getDeviceId(): string {
    return this.identity.id;
  }
}

// Singleton instance
let gatewayClient: GatewayWSClient | null = null;

/**
 * Get or create the Gateway client singleton
 */
export function getGatewayClient(config?: GatewayConfig): GatewayWSClient {
  if (!gatewayClient && config) {
    gatewayClient = new GatewayWSClient(config);
  }
  
  if (!gatewayClient) {
    throw new Error('Gateway client not initialized. Call getGatewayClient(config) first.');
  }
  
  return gatewayClient;
}

/**
 * Initialize and connect the Gateway client
 */
export async function initGatewayClient(config: GatewayConfig): Promise<GatewayWSClient> {
  const client = getGatewayClient(config);
  await client.connect();
  return client;
}
