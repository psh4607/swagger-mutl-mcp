import axios from 'axios';
import logger from '../utils/logger.js';
import { getResolvedApiConfig } from '../utils/apiConfigLoader.js';
import { loadSwaggerDefinition } from '../utils/swaggerLoader.js';
import {
  getCachedToken,
  login,
  buildAuthHeader,
} from '../utils/authManager.js';

export interface CallEndpointParams {
  apiName: string;
  path: string;
  method: string;
  body?: any;
  queryParams?: Record<string, string>;
  headers?: Record<string, string>;
}

export interface CallEndpointResult {
  status: number;
  headers: Record<string, string>;
  body: any;
  authUsed: boolean;
  note?: string;
}

interface AuthRequiredError {
  status: 'AUTH_REQUIRED';
  message: string;
  hint: string;
  skipAuth: string;
}

/**
 * Swagger spec에서 base URL 추출
 * OpenAPI 3.x: servers[0].url
 * Swagger 2.0: host + basePath (+ scheme)
 * Fallback: swagger spec URL의 origin
 */
async function resolveBaseUrl(apiName: string): Promise<string> {
  const swaggerDef = await loadSwaggerDefinition(undefined, apiName);

  // OpenAPI 3.x
  if (swaggerDef.openapi && swaggerDef.servers?.length > 0) {
    return swaggerDef.servers[0].url.replace(/\/$/, '');
  }

  // Swagger 2.0
  if (swaggerDef.swagger && swaggerDef.host) {
    const scheme = swaggerDef.schemes?.[0] || 'https';
    const basePath = swaggerDef.basePath || '';
    return `${scheme}://${swaggerDef.host}${basePath}`.replace(/\/$/, '');
  }

  // Fallback: swagger spec URL의 origin
  const apiConfig = getResolvedApiConfig(apiName);
  if (apiConfig?.url) {
    const url = new URL(apiConfig.url);
    return url.origin;
  }

  throw new Error(`Cannot resolve base URL for API: ${apiName}`);
}

function buildAuthRequiredError(apiName: string, reason: string): AuthRequiredError {
  return {
    status: 'AUTH_REQUIRED',
    message: `${apiName} 인증에 실패했습니다. (${reason})`,
    hint: 'configureApi tool로 credentials를 설정하거나, callEndpoint의 headers에 직접 토큰을 전달할 수 있습니다.',
    skipAuth: '인증 없이 호출하려면 headers를 비우고 재시도하세요.',
  };
}

async function callEndpoint(
  params: CallEndpointParams
): Promise<CallEndpointResult | AuthRequiredError> {
  const { apiName, path: endpointPath, method, body, queryParams, headers: customHeaders } = params;

  const apiConfig = getResolvedApiConfig(apiName);
  if (!apiConfig) {
    throw new Error(`API not found: ${apiName}. Use configureApi tool to add it.`);
  }

  const baseUrl = await resolveBaseUrl(apiName);
  const fullUrl = `${baseUrl}${endpointPath}`;
  const authConfig = apiConfig.auth;

  // auth 헤더 구성
  let authHeaders: Record<string, string> = {};
  let authUsed = false;
  let note: string | undefined;

  const authHeaderName = authConfig?.headerName ?? 'Authorization';
  if (authConfig && !customHeaders?.[authHeaderName]) {
    // 캐시된 토큰 확인
    let token = getCachedToken(apiName);

    if (!token) {
      // 로그인 시도
      try {
        token = await login(apiName, authConfig);
      } catch (loginErr: any) {
        logger.error(`Login failed for ${apiName}: ${loginErr.message}`);
        return buildAuthRequiredError(apiName, loginErr.message);
      }
    }

    authHeaders = buildAuthHeader(token, authConfig);
    authUsed = true;
  }

  // API 호출
  const requestHeaders = { ...authHeaders, ...customHeaders };

  try {
    const response = await axios({
      method: method.toLowerCase(),
      url: fullUrl,
      headers: requestHeaders,
      data: body,
      params: queryParams,
      validateStatus: () => true, // 모든 상태 코드 허용
    });

    // 401 수신 시 토큰 재발급 1회 시도
    if (response.status === 401 && authConfig && authUsed) {
      logger.info(`Got 401 for ${apiName}, attempting re-login`);
      try {
        const newToken = await login(apiName, authConfig);
        const newAuthHeaders = buildAuthHeader(newToken, authConfig);
        const retryHeaders = { ...newAuthHeaders, ...customHeaders };

        const retryResponse = await axios({
          method: method.toLowerCase(),
          url: fullUrl,
          headers: retryHeaders,
          data: body,
          params: queryParams,
          validateStatus: () => true,
        });

        if (retryResponse.status === 401) {
          return buildAuthRequiredError(apiName, '재로그인 후에도 401');
        }

        return {
          status: retryResponse.status,
          headers: retryResponse.headers as Record<string, string>,
          body: retryResponse.data,
          authUsed: true,
          note: '토큰이 만료되어 자동 재로그인했습니다.',
        };
      } catch (reLoginErr: any) {
        return buildAuthRequiredError(apiName, reLoginErr.message);
      }
    }

    return {
      status: response.status,
      headers: response.headers as Record<string, string>,
      body: response.data,
      authUsed,
      note,
    };
  } catch (error: any) {
    logger.error(`API call failed: ${error.message}`);
    throw new Error(`API call to ${method} ${fullUrl} failed: ${error.message}`);
  }
}

export default callEndpoint;
