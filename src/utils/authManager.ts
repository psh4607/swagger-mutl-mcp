import axios from 'axios';
import logger from './logger.js';
import type { AuthConfig } from './apiConfigLoader.js';

// --- 토큰 캐시 ---

interface CachedToken {
  accessToken: string;
  obtainedAt: number;
  expiresIn?: number;
}

const tokenCache = new Map<string, CachedToken>();

export function getCachedToken(apiName: string): string | null {
  const cached = tokenCache.get(apiName);
  if (!cached) return null;

  if (cached.expiresIn !== undefined) {
    const expiresAt = cached.obtainedAt + (cached.expiresIn - 10) * 1000;
    if (Date.now() >= expiresAt) {
      logger.info(`Token expired for ${apiName}`);
      tokenCache.delete(apiName);
      return null;
    }
  }

  return cached.accessToken;
}

export function setCachedToken(
  apiName: string,
  accessToken: string,
  expiresIn?: number
): void {
  tokenCache.set(apiName, {
    accessToken,
    obtainedAt: Date.now(),
    expiresIn,
  });
  logger.info(`Token cached for ${apiName}${expiresIn ? ` (expires in ${expiresIn}s)` : ''}`);
}

export function clearTokenCache(): void {
  tokenCache.clear();
}

// --- 토큰 자동 탐색 ---

const DEFAULT_TOKEN_PATHS = [
  'data.accessToken',
  'data.access_token',
  'accessToken',
  'access_token',
  'token',
  'data.token',
];

function getNestedValue(obj: any, path: string): string | null {
  const parts = path.split('.');
  let current = obj;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return null;
    }
    current = current[part];
  }
  return typeof current === 'string' ? current : null;
}

export function findTokenInResponse(
  responseData: any,
  tokenPath?: string
): string | null {
  if (tokenPath) {
    const token = getNestedValue(responseData, tokenPath);
    if (token) return token;
    logger.warn(`Token not found at custom path: ${tokenPath}`);
    return null;
  }

  for (const path of DEFAULT_TOKEN_PATHS) {
    const token = getNestedValue(responseData, path);
    if (token) {
      logger.info(`Token found at path: ${path}`);
      return token;
    }
  }

  return null;
}

// --- 로그인 ---

export async function login(
  apiName: string,
  authConfig: AuthConfig
): Promise<string> {
  if (authConfig.token) {
    setCachedToken(apiName, authConfig.token);
    return authConfig.token;
  }

  if (!authConfig.login) {
    throw new Error(`No login configuration for API: ${apiName}`);
  }

  const { url, method = 'POST', contentType = 'application/json', body, tokenPath } =
    authConfig.login;

  logger.info(`Logging in to ${apiName} at ${url}`);

  const response = await axios({
    method,
    url,
    headers: { 'Content-Type': contentType },
    data: body,
  });

  const token = findTokenInResponse(response.data, tokenPath);
  if (!token) {
    throw new Error(
      `Login succeeded (${response.status}) but no token found in response. ` +
        `Try setting auth.login.tokenPath in apis.yaml. ` +
        `Response keys: ${JSON.stringify(Object.keys(response.data))}`
    );
  }

  const expiresIn =
    getNestedValue(response.data, 'data.expiresIn') ??
    getNestedValue(response.data, 'expiresIn') ??
    getNestedValue(response.data, 'expires_in');
  const expiresInNum = expiresIn ? Number(expiresIn) : undefined;

  setCachedToken(apiName, token, expiresInNum);
  return token;
}

// --- Auth 헤더 생성 ---

export function buildAuthHeader(
  token: string,
  authConfig?: AuthConfig
): Record<string, string> {
  const headerName = authConfig?.headerName ?? 'Authorization';
  const headerPrefix = authConfig?.headerPrefix ?? 'Bearer ';
  return { [headerName]: `${headerPrefix}${token}` };
}
