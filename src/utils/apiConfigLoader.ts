/**
 * API Configuration Loader
 * 다중 API 설정을 로드하고 관리하는 유틸리티
 */

import fs from 'fs';
import yaml from 'js-yaml';
import path from 'path';
import logger from './logger.js';

export interface AuthLoginConfig {
  url: string;
  method?: string;           // default: 'POST'
  contentType?: string;      // default: 'application/json'
  body: Record<string, string>;
  tokenPath?: string;        // default: auto-discovery
}

export interface AuthConfig {
  login?: AuthLoginConfig;
  token?: string;            // static token
  headerName?: string;       // default: 'Authorization'
  headerPrefix?: string;     // default: 'Bearer '
}

export interface ApiConfig {
  name: string;
  description?: string;
  url: string;
  auth?: AuthConfig;         // 신규 필드
}

export interface ApisConfig {
  apis: ApiConfig[];
}

// 설정 파일 경로 (환경변수 또는 기본값)
const CONFIG_FILE_PATH =
  process.env.APIS_CONFIG_PATH || path.join(process.cwd(), 'apis.yaml');

// 캐시된 설정
let cachedConfig: ApisConfig | null = null;

/**
 * API 설정 파일을 로드합니다
 * @returns API 설정 객체
 */
export function loadApisConfig(): ApisConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  try {
    if (!fs.existsSync(CONFIG_FILE_PATH)) {
      logger.warn(
        `API config file not found at ${CONFIG_FILE_PATH}, using empty config`
      );
      cachedConfig = { apis: [] };
      return cachedConfig;
    }

    const configContent = fs.readFileSync(CONFIG_FILE_PATH, 'utf8');
    const config = yaml.load(configContent) as ApisConfig;

    if (!config.apis || !Array.isArray(config.apis)) {
      logger.warn('Invalid API config: missing or invalid "apis" array');
      cachedConfig = { apis: [] };
      return cachedConfig;
    }

    // 유효성 검사
    config.apis = config.apis.filter((api) => {
      if (!api.name || !api.url) {
        logger.warn(`Skipping invalid API config: ${JSON.stringify(api)}`);
        return false;
      }
      return true;
    });

    logger.info(`Loaded ${config.apis.length} API configurations`);
    cachedConfig = config;
    return cachedConfig;
  } catch (error: any) {
    logger.error(`Failed to load API config: ${error.message}`);
    cachedConfig = { apis: [] };
    return cachedConfig;
  }
}

/**
 * 특정 API 설정을 가져옵니다
 * @param apiName API 이름
 * @returns API 설정 또는 undefined
 */
export function getApiConfig(apiName: string): ApiConfig | undefined {
  const config = loadApisConfig();
  return config.apis.find((api) => api.name === apiName);
}

/**
 * 모든 API 이름 목록을 가져옵니다
 * @returns API 이름 배열
 */
export function getApiNames(): string[] {
  const config = loadApisConfig();
  return config.apis.map((api) => api.name);
}

/**
 * 모든 API 설정 목록을 가져옵니다
 * @returns API 설정 배열
 */
export function getAllApis(): ApiConfig[] {
  const config = loadApisConfig();
  return config.apis;
}

/**
 * 설정 캐시를 초기화합니다 (테스트용)
 */
export function clearConfigCache(): void {
  cachedConfig = null;
}

/**
 * 문자열 내 ${VAR_NAME} 패턴을 process.env 값으로 치환
 * 미설정 환경변수는 빈 문자열로 치환 + warning 로그
 */
export function resolveEnvVars(value: string): string {
  return value.replace(/\$\{([^}]+)\}/g, (_, varName) => {
    const envValue = process.env[varName];
    if (envValue === undefined) {
      logger.warn(`Environment variable not set: ${varName}`);
      return '';
    }
    return envValue;
  });
}

/**
 * 객체의 모든 문자열 값에 대해 재귀적으로 환경변수 치환
 */
export function resolveEnvVarsDeep<T>(obj: T): T {
  if (typeof obj === 'string') {
    return resolveEnvVars(obj) as T;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => resolveEnvVarsDeep(item)) as T;
  }
  if (obj !== null && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = resolveEnvVarsDeep(value);
    }
    return result as T;
  }
  return obj;
}

/**
 * API 설정을 환경변수가 치환된 상태로 반환
 * auth 블록 내 값만 치환 (name, url, description은 치환 불필요)
 */
export function getResolvedApiConfig(apiName: string): ApiConfig | undefined {
  const config = getApiConfig(apiName);
  if (!config || !config.auth) {
    return config;
  }
  return {
    ...config,
    auth: resolveEnvVarsDeep(config.auth),
  };
}
