/**
 * API Configuration Loader
 * 다중 API 설정을 로드하고 관리하는 유틸리티
 */

import fs from 'fs';
import yaml from 'js-yaml';
import path from 'path';
import logger from './logger.js';

export interface ApiConfig {
  name: string;
  description?: string;
  url: string;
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
