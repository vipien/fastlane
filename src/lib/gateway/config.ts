/**
 * Gateway Configuration
 * 
 * Reads OpenClaw Gateway configuration from environment or config file.
 */

import * as fs from 'fs';
import * as path from 'path';
import type { GatewayConfig } from './types';

const OPENCLAW_CONFIG_PATH = process.env.OPENCLAW_CONFIG_PATH || 
  path.join(process.env.HOME || '/root', '.openclaw', 'openclaw.json');

interface OpenClawConfig {
  gateway?: {
    port?: number;
    auth?: {
      token?: string;
      password?: string;
      mode?: string;
    };
  };
}

/**
 * Load Gateway configuration from OpenClaw config file
 */
export function loadGatewayConfig(): GatewayConfig {
  // Try environment variables first
  const envUrl = process.env.GATEWAY_URL;
  const envToken = process.env.GATEWAY_TOKEN;
  const envPassword = process.env.GATEWAY_PASSWORD;
  
  if (envUrl && (envToken || envPassword)) {
    return {
      url: envUrl,
      token: envToken,
      password: envPassword,
      authMode: envPassword ? 'password' : 'token',
      clientVersion: process.env.npm_package_version || '1.0.0',
    };
  }

  // Read from OpenClaw config file
  if (!fs.existsSync(OPENCLAW_CONFIG_PATH)) {
    throw new Error(
      `OpenClaw config not found at ${OPENCLAW_CONFIG_PATH}. ` +
      'Set GATEWAY_URL and GATEWAY_TOKEN environment variables or install OpenClaw.'
    );
  }

  const rawConfig = fs.readFileSync(OPENCLAW_CONFIG_PATH, 'utf-8');
  const config: OpenClawConfig = JSON.parse(rawConfig);

  const port = config.gateway?.port || 18789;
  const token = config.gateway?.auth?.token;
  const password = config.gateway?.auth?.password;
  const authMode = (config.gateway?.auth?.mode as 'token' | 'password') || 'token';

  if (!token && !password) {
    throw new Error('No gateway auth token or password found in OpenClaw config');
  }

  return {
    url: `ws://127.0.0.1:${port}`,
    token,
    password,
    authMode,
    clientVersion: '1.0.0',
  };
}

/**
 * Check if Gateway is configured
 */
export function isGatewayConfigured(): boolean {
  try {
    loadGatewayConfig();
    return true;
  } catch {
    return false;
  }
}

interface FullOpenClawConfig {
  agents?: {
    defaults?: {
      model?: string | { primary?: string };
    };
  };
}

/**
 * Get the default model from OpenClaw config
 * Returns the primary model or a fallback
 */
export function getDefaultAgentModel(): string {
  try {
    if (!fs.existsSync(OPENCLAW_CONFIG_PATH)) {
      return 'kimi-coding/kimi-k2-thinking';
    }

    const rawConfig = fs.readFileSync(OPENCLAW_CONFIG_PATH, 'utf-8');
    const config: FullOpenClawConfig = JSON.parse(rawConfig);

    const model = config.agents?.defaults?.model;
    if (typeof model === 'string') {
      return model;
    }
    if (typeof model === 'object' && model?.primary) {
      return model.primary;
    }

    return 'kimi-coding/kimi-k2-thinking';
  } catch {
    return 'kimi-coding/kimi-k2-thinking';
  }
}
