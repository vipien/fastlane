/**
 * OpenClaw Gateway Protocol Types
 * 
 * Based on protocol version 3
 */

// ============================================================================
// Core Frame Types
// ============================================================================

export interface RequestFrame {
  type: 'req';
  id: string;
  method: string;
  params: Record<string, unknown>;
}

export interface ResponseFrame {
  type: 'res';
  id: string;
  ok: boolean;
  payload?: unknown;
  error?: ErrorShape;
}

export interface EventFrame {
  type: 'event';
  event: string;
  payload?: unknown;
  seq?: number;
  stateVersion?: unknown;
}

export type GatewayFrame = RequestFrame | ResponseFrame | EventFrame;

export interface ErrorShape {
  code: string;
  message: string;
  details?: unknown;
  retryable?: boolean;
  retryAfterMs?: number;
}

// ============================================================================
// Connect Handshake
// ============================================================================

export interface ConnectChallenge {
  nonce: string;
  ts: number;
}

export interface ConnectParams {
  minProtocol: number;
  maxProtocol: number;
  client: ClientInfo;
  role: 'operator' | 'node';
  scopes: string[];
  caps?: string[];
  commands?: string[];
  permissions?: Record<string, boolean>;
  auth?: {
    token?: string;
    password?: string;
  };
  locale?: string;
  userAgent?: string;
  device?: DeviceParams;
}

export interface ClientInfo {
  id: string;  // e.g., 'fastlane-backend', 'cli', 'openclaw-ios'
  displayName?: string;
  version: string;
  platform: string;
  deviceFamily?: string;
  modelIdentifier?: string;
  mode: 'operator' | 'node' | 'webchat' | 'backend' | 'cli' | 'ui' | 'probe' | 'test';
  instanceId?: string;
}

export interface DeviceParams {
  id: string;           // Device fingerprint (SHA256 of publicKey)
  publicKey: string;    // PEM format
  signature: string;    // Base64 signature of auth payload
  signedAt: number;     // Timestamp (ms)
  nonce?: string;       // Challenge nonce (v2)
}

export interface HelloOkPayload {
  type: 'hello-ok';
  protocol: number;
  server: {
    version: string;
    commit?: string;
    host?: string;
    connId: string;
  };
  features: {
    methods: string[];
    events: string[];
  };
  snapshot?: unknown;
  canvasHostUrl?: string;
  auth?: {
    deviceToken: string;
    role: string;
    scopes: string[];
    issuedAtMs?: number;
  };
  policy: {
    maxPayload: number;
    maxBufferedBytes: number;
    tickIntervalMs: number;
  };
}

// ============================================================================
// Sessions API
// ============================================================================

export interface SessionsListParams {
  limit?: number;
  activeMinutes?: number;
  messageLimit?: number;
  kinds?: string[];
}

export interface Session {
  key: string;
  kind: 'other' | 'group';
  channel: string;
  displayName?: string;
  deliveryContext?: {
    channel: string;
    to?: string;
    accountId?: string;
  };
  updatedAt: number;
  sessionId: string;
  model?: string;
  contextTokens?: number;
  totalTokens?: number;
  thinkingLevel?: string;
  systemSent?: boolean;
  abortedLastRun?: boolean;
  lastChannel?: string;
  lastTo?: string;
  lastAccountId?: string;
  transcriptPath?: string;
  messages?: SessionMessage[];
}

export interface SessionMessage {
  role: 'user' | 'assistant' | 'system';
  content: ContentBlock[];
  api?: string;
  provider?: string;
  model?: string;
  usage?: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    totalTokens: number;
    cost?: {
      input: number;
      output: number;
      cacheRead: number;
      cacheWrite: number;
      total: number;
    };
  };
  stopReason?: string;
  timestamp: number;
}

export interface ContentBlock {
  type: 'text' | 'thinking' | 'toolCall' | 'toolResult' | 'image';
  text?: string;
  thinking?: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
}

// ============================================================================
// Chat History API
// ============================================================================

export interface ChatHistoryParams {
  sessionKey: string;
  limit?: number;
  includeTools?: boolean;
}

export interface ChatHistoryResult {
  sessionKey: string;
  messages: SessionMessage[];
}

// ============================================================================
// Agent Types for UI
// ============================================================================

export type AgentStatus = 'offline' | 'idle' | 'busy';

export interface Agent {
  id: string;           // e.g., 'neo', 'lara'
  name: string;         // e.g., 'Neo', 'Lara'
  role?: string;        // e.g., 'Developer', 'Orchestrator'
  sessionKey: string;   // e.g., 'agent:neo:main'
  status: AgentStatus;
  lastSeen: string;     // ISO timestamp
  model?: string;
  totalTokens?: number;
}

/**
 * Agent configuration from Gateway agents.list
 */
export interface GatewayAgentConfig {
  id: string;
  name?: string;
  role?: string;
  identity?: {
    name?: string;
    role?: string;
    theme?: string;
    emoji?: string;
    avatar?: string;
    avatarUrl?: string;
  };
}

export interface AgentLog {
  at: string;           // ISO timestamp
  role: 'user' | 'assistant';
  message: string;
  level: 'info' | 'debug' | 'error';
}

// ============================================================================
// Gateway Events
// ============================================================================

export interface TickEvent {
  ts: number;
}

export interface ShutdownEvent {
  reason: string;
  restartExpectedMs?: number;
}

// Common event types
export type GatewayEvent =
  | { event: 'connect.challenge'; payload: ConnectChallenge }
  | { event: 'tick'; payload: TickEvent }
  | { event: 'shutdown'; payload: ShutdownEvent }
  | { event: 'sessions.updated'; payload: unknown }
  | { event: 'chat.message'; payload: unknown }
  | { event: 'exec.approval.requested'; payload: unknown }
  | { event: 'pairing.requested'; payload: unknown }
  | { event: 'pairing.approved'; payload: unknown };

// ============================================================================
// Config
// ============================================================================

export interface GatewayConfig {
  url: string;              // ws://localhost:18789
  token?: string;           // Gateway auth token
  password?: string;        // Gateway auth password
  authMode: 'token' | 'password';  // Auth mode
  clientVersion: string;    // e.g., '1.0.0'
  reconnectIntervalMs?: number;
  maxReconnectAttempts?: number;
}

export const PROTOCOL_VERSION = 3;

export const DEFAULT_GATEWAY_CONFIG: Partial<GatewayConfig> = {
  reconnectIntervalMs: 5000,
  maxReconnectAttempts: 10,
};
