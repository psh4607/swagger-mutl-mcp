import fs from 'fs';
import yaml from 'js-yaml';
import { clearConfigCache, type ApiConfig, type ApisConfig } from './apiConfigLoader.js';
import logger from './logger.js';

function getConfigPath(): string {
  return process.env.APIS_CONFIG_PATH || './apis.yaml';
}

/**
 * apis.yaml을 파싱하여 raw 설정 반환 (환경변수 치환 없이)
 */
export function readRawConfig(): ApisConfig {
  const configPath = getConfigPath();
  if (!fs.existsSync(configPath)) {
    return { apis: [] };
  }
  const content = fs.readFileSync(configPath, 'utf8');
  const config = yaml.load(content) as ApisConfig;
  return config?.apis ? config : { apis: [] };
}

/**
 * ApisConfig를 yaml로 직렬화하여 파일에 저장
 */
function writeConfig(config: ApisConfig): void {
  const configPath = getConfigPath();
  const yamlContent = yaml.dump(config, {
    indent: 2,
    lineWidth: -1,
    quotingType: "'",
    forceQuotes: false,
  });
  fs.writeFileSync(configPath, yamlContent, 'utf8');
  clearConfigCache();
  logger.info(`Config written to ${configPath}`);
}

/**
 * 새 API 설정 추가
 * @throws 이미 같은 name이 존재하면 에러
 */
export function addApiConfig(api: ApiConfig): void {
  const config = readRawConfig();
  const exists = config.apis.some((a) => a.name === api.name);
  if (exists) {
    throw new Error(`API already exists: ${api.name}. Use updateApiConfig instead.`);
  }
  config.apis.push(api);
  writeConfig(config);
  logger.info(`Added API: ${api.name}`);
}

/**
 * 기존 API 설정 업데이트 (부분 업데이트)
 * @throws name이 없으면 에러
 */
export function updateApiConfig(
  apiName: string,
  updates: Partial<Omit<ApiConfig, 'name'>>
): void {
  const config = readRawConfig();
  const index = config.apis.findIndex((a) => a.name === apiName);
  if (index === -1) {
    throw new Error(`API not found: ${apiName}`);
  }
  config.apis[index] = { ...config.apis[index], ...updates };
  writeConfig(config);
  logger.info(`Updated API: ${apiName}`);
}

/**
 * API 설정 제거
 * @throws name이 없으면 에러
 */
export function removeApiConfig(apiName: string): void {
  const config = readRawConfig();
  const index = config.apis.findIndex((a) => a.name === apiName);
  if (index === -1) {
    throw new Error(`API not found: ${apiName}`);
  }
  config.apis.splice(index, 1);
  writeConfig(config);
  logger.info(`Removed API: ${apiName}`);
}
