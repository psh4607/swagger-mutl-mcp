# Auth & API Call 기능 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** swagger-mcp에 인증 기반 API 호출(`callEndpoint`)과 설정 편집(`configureApi`) 기능을 추가한다.

**Architecture:** apis.yaml에 API별 auth 설정(로그인 엔드포인트 + credentials)을 추가하고, `authManager`가 토큰 획득/캐싱을 담당한다. `callEndpoint`는 자동 인증 후 실제 HTTP 호출을, `configureApi`는 apis.yaml CRUD를 수행한다. Convention-over-Configuration 원칙으로 최소 설정으로 동작한다.

**Tech Stack:** TypeScript, axios, js-yaml, MCP SDK

**Spec:** `docs/specs/2026-03-26-auth-and-api-call-design.md`

---

## 파일 구조

| 작업 | 파일 | 역할 |
|------|------|------|
| 수정 | `src/utils/apiConfigLoader.ts` | `ApiConfig` 타입에 auth 필드 추가 + 환경변수 치환 |
| 생성 | `src/utils/authManager.ts` | 토큰 캐시, 로그인 요청, auth 헤더 생성 |
| 생성 | `src/utils/configWriter.ts` | apis.yaml 쓰기 (CRUD) |
| 생성 | `src/services/callEndpoint.ts` | API 호출 로직 + auth 연동 |
| 생성 | `src/services/configureApi.ts` | 설정 CRUD 비즈니스 로직 |
| 생성 | `src/tools/callEndpoint.ts` | callEndpoint tool 정의 + 핸들러 |
| 생성 | `src/tools/configureApi.ts` | configureApi tool 정의 + 핸들러 |
| 수정 | `src/tools/index.ts` | 새 tool 정의/핸들러 export |
| 수정 | `src/index.ts` | switch문에 새 tool case 추가 |
| 생성 | `tests/test-env-resolver.ts` | 환경변수 치환 테스트 |
| 생성 | `tests/test-auth-manager.ts` | authManager 단위 테스트 |
| 생성 | `tests/test-config-writer.ts` | configWriter 테스트 |

---

### Task 1: ApiConfig 타입 확장 + 환경변수 치환

**Files:**
- Modify: `src/utils/apiConfigLoader.ts`
- Create: `tests/test-env-resolver.ts`

- [ ] **Step 1: 환경변수 치환 테스트 작성**

```typescript
// tests/test-env-resolver.ts
import { resolveEnvVars } from '../build/utils/apiConfigLoader.js';

async function testResolveEnvVars(): Promise<void> {
  console.log('=== Test: resolveEnvVars ===');

  // Setup
  process.env.TEST_EMAIL = 'user@test.com';
  process.env.TEST_PASS = 'secret123';

  // Test 1: 단순 치환
  const result1 = resolveEnvVars('${TEST_EMAIL}');
  console.assert(result1 === 'user@test.com', `Expected 'user@test.com', got '${result1}'`);
  console.log('PASS: 단순 치환');

  // Test 2: 환경변수 없는 값은 그대로
  const result2 = resolveEnvVars('plain-value');
  console.assert(result2 === 'plain-value', `Expected 'plain-value', got '${result2}'`);
  console.log('PASS: 일반 문자열 유지');

  // Test 3: 미설정 환경변수 → 빈 문자열
  const result3 = resolveEnvVars('${NONEXISTENT_VAR}');
  console.assert(result3 === '', `Expected '', got '${result3}'`);
  console.log('PASS: 미설정 변수 → 빈 문자열');

  // Test 4: 객체 deep 치환
  const obj = {
    login: {
      url: 'https://api.test.com/login',
      body: {
        email: '${TEST_EMAIL}',
        password: '${TEST_PASS}',
      },
    },
  };
  const resolved = resolveEnvVarsDeep(obj);
  console.assert(resolved.login.body.email === 'user@test.com', 'Deep resolve email failed');
  console.assert(resolved.login.body.password === 'secret123', 'Deep resolve password failed');
  console.assert(resolved.login.url === 'https://api.test.com/login', 'Non-env value changed');
  console.log('PASS: 객체 deep 치환');

  // Cleanup
  delete process.env.TEST_EMAIL;
  delete process.env.TEST_PASS;

  console.log('=== All resolveEnvVars tests passed ===\n');
}

// resolveEnvVarsDeep import 필요
import { resolveEnvVarsDeep } from '../build/utils/apiConfigLoader.js';

testResolveEnvVars().catch(console.error);
```

- [ ] **Step 2: 빌드 후 테스트 실패 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build && npx tsx tests/test-env-resolver.ts`
Expected: FAIL — `resolveEnvVars` export가 없음

- [ ] **Step 3: ApiConfig 타입 확장 + 환경변수 치환 구현**

`src/utils/apiConfigLoader.ts`에 다음을 추가/수정:

```typescript
// --- 타입 정의 확장 ---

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

// --- 환경변수 치환 ---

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
```

- [ ] **Step 4: 빌드 후 테스트 통과 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build && npx tsx tests/test-env-resolver.ts`
Expected: 모든 assert 통과, "All resolveEnvVars tests passed" 출력

- [ ] **Step 5: 커밋**

```bash
cd /Users/seongho/projects/seongho/mcps/swagger-mcp
git add src/utils/apiConfigLoader.ts tests/test-env-resolver.ts
git commit -m "feat: ApiConfig auth 타입 확장 및 환경변수 치환 구현"
```

---

### Task 2: authManager 구현

**Files:**
- Create: `src/utils/authManager.ts`
- Create: `tests/test-auth-manager.ts`

- [ ] **Step 1: authManager 단위 테스트 작성**

```typescript
// tests/test-auth-manager.ts
import {
  clearTokenCache,
  getCachedToken,
  setCachedToken,
  findTokenInResponse,
} from '../build/utils/authManager.js';

async function testTokenCache(): Promise<void> {
  console.log('=== Test: Token Cache ===');

  clearTokenCache();

  // Test 1: 캐시 비어있음
  const empty = getCachedToken('test-api');
  console.assert(empty === null, 'Expected null for empty cache');
  console.log('PASS: 빈 캐시');

  // Test 2: 토큰 저장 및 조회
  setCachedToken('test-api', 'abc123');
  const token = getCachedToken('test-api');
  console.assert(token === 'abc123', `Expected 'abc123', got '${token}'`);
  console.log('PASS: 토큰 저장/조회');

  // Test 3: 만료된 토큰
  setCachedToken('expiring-api', 'expired-token', 0); // expiresIn = 0초
  // 약간의 지연 후 확인
  await new Promise((r) => setTimeout(r, 50));
  const expiredToken = getCachedToken('expiring-api');
  console.assert(expiredToken === null, `Expected null for expired token, got '${expiredToken}'`);
  console.log('PASS: 만료 토큰 무효');

  clearTokenCache();
  console.log('=== All Token Cache tests passed ===\n');
}

async function testFindTokenInResponse(): Promise<void> {
  console.log('=== Test: findTokenInResponse ===');

  // Test 1: data.accessToken
  const res1 = { data: { accessToken: 'tok1' } };
  console.assert(findTokenInResponse(res1) === 'tok1', 'data.accessToken failed');
  console.log('PASS: data.accessToken');

  // Test 2: accessToken (최상위)
  const res2 = { accessToken: 'tok2' };
  console.assert(findTokenInResponse(res2) === 'tok2', 'accessToken failed');
  console.log('PASS: accessToken');

  // Test 3: token (최상위)
  const res3 = { token: 'tok3' };
  console.assert(findTokenInResponse(res3) === 'tok3', 'token failed');
  console.log('PASS: token');

  // Test 4: 커스텀 tokenPath
  const res4 = { result: { auth: { jwt: 'tok4' } } };
  console.assert(findTokenInResponse(res4, 'result.auth.jwt') === 'tok4', 'custom path failed');
  console.log('PASS: custom tokenPath');

  // Test 5: 토큰 없음
  const res5 = { status: 'ok' };
  console.assert(findTokenInResponse(res5) === null, 'Expected null for no token');
  console.log('PASS: 토큰 없음 → null');

  console.log('=== All findTokenInResponse tests passed ===\n');
}

testTokenCache().then(() => testFindTokenInResponse()).catch(console.error);
```

- [ ] **Step 2: 빌드 후 테스트 실패 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build && npx tsx tests/test-auth-manager.ts`
Expected: FAIL — `authManager.js` 파일 없음

- [ ] **Step 3: authManager 구현**

```typescript
// src/utils/authManager.ts
import axios from 'axios';
import logger from './logger.js';
import type { AuthConfig } from './apiConfigLoader.js';

// --- 토큰 캐시 ---

interface CachedToken {
  accessToken: string;
  obtainedAt: number;
  expiresIn?: number; // 초 단위
}

const tokenCache = new Map<string, CachedToken>();

export function getCachedToken(apiName: string): string | null {
  const cached = tokenCache.get(apiName);
  if (!cached) return null;

  // 만료 체크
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
  // 커스텀 tokenPath 우선
  if (tokenPath) {
    const token = getNestedValue(responseData, tokenPath);
    if (token) return token;
    logger.warn(`Token not found at custom path: ${tokenPath}`);
    return null;
  }

  // 자동 탐색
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
  // static token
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

  // expiresIn 자동 추출 시도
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
```

- [ ] **Step 4: 빌드 후 테스트 통과 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build && npx tsx tests/test-auth-manager.ts`
Expected: 모든 assert 통과

- [ ] **Step 5: 커밋**

```bash
cd /Users/seongho/projects/seongho/mcps/swagger-mcp
git add src/utils/authManager.ts tests/test-auth-manager.ts
git commit -m "feat: authManager 구현 (토큰 캐시, 로그인, 자동 탐색)"
```

---

### Task 3: configWriter 구현

**Files:**
- Create: `src/utils/configWriter.ts`
- Create: `tests/test-config-writer.ts`

- [ ] **Step 1: configWriter 테스트 작성**

```typescript
// tests/test-config-writer.ts
import fs from 'fs';
import path from 'path';
import {
  addApiConfig,
  updateApiConfig,
  removeApiConfig,
  readRawConfig,
} from '../build/utils/configWriter.js';
import { clearConfigCache } from '../build/utils/apiConfigLoader.js';

const TEST_CONFIG_PATH = path.join(process.cwd(), 'tests', 'test-apis.yaml');

async function setup(): Promise<void> {
  // 테스트용 yaml 생성
  fs.writeFileSync(
    TEST_CONFIG_PATH,
    `apis:
  - name: existing-api
    description: Existing API
    url: https://example.com/swagger.json
`,
    'utf8'
  );
  process.env.APIS_CONFIG_PATH = TEST_CONFIG_PATH;
  clearConfigCache();
}

async function cleanup(): Promise<void> {
  if (fs.existsSync(TEST_CONFIG_PATH)) {
    fs.unlinkSync(TEST_CONFIG_PATH);
  }
  delete process.env.APIS_CONFIG_PATH;
  clearConfigCache();
}

async function testAddApi(): Promise<void> {
  console.log('=== Test: addApiConfig ===');
  await setup();

  addApiConfig({
    name: 'new-api',
    description: 'New API',
    url: 'https://new.example.com/swagger.json',
    auth: {
      login: {
        url: 'https://new.example.com/login',
        body: { email: '${NEW_EMAIL}', password: '${NEW_PASS}' },
      },
    },
  });

  const raw = readRawConfig();
  console.assert(raw.apis.length === 2, `Expected 2 apis, got ${raw.apis.length}`);
  console.assert(raw.apis[1].name === 'new-api', 'New API name mismatch');
  console.assert(raw.apis[1].auth?.login?.body.email === '${NEW_EMAIL}', 'Env var should stay as ${VAR}');
  console.log('PASS: API 추가');

  await cleanup();
}

async function testUpdateApi(): Promise<void> {
  console.log('=== Test: updateApiConfig ===');
  await setup();

  updateApiConfig('existing-api', {
    description: 'Updated Description',
    auth: { token: '${STATIC_TOKEN}' },
  });

  const raw = readRawConfig();
  console.assert(raw.apis[0].description === 'Updated Description', 'Description not updated');
  console.assert(raw.apis[0].auth?.token === '${STATIC_TOKEN}', 'Auth not added');
  console.assert(raw.apis[0].url === 'https://example.com/swagger.json', 'URL should not change');
  console.log('PASS: API 업데이트');

  await cleanup();
}

async function testRemoveApi(): Promise<void> {
  console.log('=== Test: removeApiConfig ===');
  await setup();

  removeApiConfig('existing-api');

  const raw = readRawConfig();
  console.assert(raw.apis.length === 0, `Expected 0 apis, got ${raw.apis.length}`);
  console.log('PASS: API 제거');

  await cleanup();
}

testAddApi()
  .then(() => testUpdateApi())
  .then(() => testRemoveApi())
  .then(() => console.log('=== All configWriter tests passed ==='))
  .catch(console.error);
```

- [ ] **Step 2: 빌드 후 테스트 실패 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build && npx tsx tests/test-config-writer.ts`
Expected: FAIL — `configWriter.js` 파일 없음

- [ ] **Step 3: configWriter 구현**

```typescript
// src/utils/configWriter.ts
import fs from 'fs';
import yaml from 'js-yaml';
import logger from './logger.js';
import { clearConfigCache, type ApiConfig, type ApisConfig } from './apiConfigLoader.js';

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
    lineWidth: -1,       // 줄바꿈 방지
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
```

- [ ] **Step 4: 빌드 후 테스트 통과 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build && npx tsx tests/test-config-writer.ts`
Expected: 모든 assert 통과

- [ ] **Step 5: 커밋**

```bash
cd /Users/seongho/projects/seongho/mcps/swagger-mcp
git add src/utils/configWriter.ts tests/test-config-writer.ts
git commit -m "feat: configWriter 구현 (apis.yaml CRUD)"
```

---

### Task 4: configureApi service + tool

**Files:**
- Create: `src/services/configureApi.ts`
- Create: `src/tools/configureApi.ts`

- [ ] **Step 1: configureApi service 작성**

```typescript
// src/services/configureApi.ts
import logger from '../utils/logger.js';
import { readRawConfig } from '../utils/configWriter.js';
import {
  addApiConfig,
  updateApiConfig,
  removeApiConfig,
} from '../utils/configWriter.js';
import type { ApiConfig } from '../utils/apiConfigLoader.js';

export interface ConfigureApiParams {
  action: 'add' | 'update' | 'remove' | 'list';
  apiName?: string;
  config?: Partial<Omit<ApiConfig, 'name'>> & { name?: string };
}

export interface ConfigureApiResult {
  success: boolean;
  message: string;
  data?: any;
}

async function configureApi(params: ConfigureApiParams): Promise<ConfigureApiResult> {
  const { action, apiName, config } = params;

  switch (action) {
    case 'list': {
      const rawConfig = readRawConfig();
      return {
        success: true,
        message: `${rawConfig.apis.length}개의 API가 설정되어 있습니다.`,
        data: rawConfig.apis,
      };
    }

    case 'add': {
      const name = config?.name || apiName;
      if (!name) {
        return { success: false, message: 'API name이 필요합니다. (apiName 또는 config.name)' };
      }
      if (!config?.url) {
        return { success: false, message: 'API url이 필요합니다. (config.url)' };
      }
      const newApi: ApiConfig = {
        name,
        description: config.description,
        url: config.url,
        auth: config.auth,
      };
      addApiConfig(newApi);
      return {
        success: true,
        message: `API '${name}'을(를) 추가했습니다.`,
        data: newApi,
      };
    }

    case 'update': {
      if (!apiName) {
        return { success: false, message: 'apiName이 필요합니다.' };
      }
      if (!config) {
        return { success: false, message: 'config(변경할 내용)이 필요합니다.' };
      }
      const before = readRawConfig().apis.find((a) => a.name === apiName);
      updateApiConfig(apiName, config);
      const after = readRawConfig().apis.find((a) => a.name === apiName);
      return {
        success: true,
        message: `API '${apiName}'을(를) 업데이트했습니다.`,
        data: { before, after },
      };
    }

    case 'remove': {
      if (!apiName) {
        return { success: false, message: 'apiName이 필요합니다.' };
      }
      removeApiConfig(apiName);
      return {
        success: true,
        message: `API '${apiName}'을(를) 제거했습니다.`,
      };
    }

    default:
      return { success: false, message: `Unknown action: ${action}` };
  }
}

export default configureApi;
```

- [ ] **Step 2: configureApi tool 작성**

```typescript
// src/tools/configureApi.ts
import logger from '../utils/logger.js';
import configureApi from '../services/configureApi.js';

export const configureApiTool = {
  name: 'configureApi',
  description:
    'apis.yaml 설정을 편집합니다. API를 추가, 수정, 삭제하거나 현재 설정을 조회할 수 있습니다. 인증 설정(로그인 엔드포인트, credentials, static token)도 이 도구로 관리합니다.',
  inputSchema: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['add', 'update', 'remove', 'list'],
        description: '수행할 작업: add(추가), update(수정), remove(삭제), list(조회)',
      },
      apiName: {
        type: 'string',
        description: 'API 이름 (update, remove 시 필수)',
      },
      config: {
        type: 'object',
        description: 'API 설정 (add, update 시 사용)',
        properties: {
          name: { type: 'string', description: 'API 이름 (add 시 apiName 대신 사용 가능)' },
          description: { type: 'string', description: 'API 설명' },
          url: { type: 'string', description: 'Swagger spec URL' },
          auth: {
            type: 'object',
            description: '인증 설정',
            properties: {
              login: {
                type: 'object',
                description: '로그인 기반 인증',
                properties: {
                  url: { type: 'string', description: '로그인 엔드포인트 URL' },
                  method: { type: 'string', description: 'HTTP method (기본: POST)' },
                  contentType: { type: 'string', description: 'Content-Type (기본: application/json)' },
                  body: { type: 'object', description: '로그인 요청 body (예: {email: "${EMAIL}", password: "${PASS}"})' },
                  tokenPath: { type: 'string', description: '응답에서 토큰 추출 경로 (기본: 자동 탐색)' },
                },
              },
              token: { type: 'string', description: 'Static token (로그인 불필요 시)' },
              headerName: { type: 'string', description: 'Auth 헤더 이름 (기본: Authorization)' },
              headerPrefix: { type: 'string', description: 'Auth 헤더 prefix (기본: "Bearer ")' },
            },
          },
        },
      },
    },
    required: ['action'],
  },
};

export async function handleConfigureApi(input: any) {
  logger.info(`configureApi called: ${JSON.stringify(input)}`);

  try {
    const result = await configureApi(input);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2),
        },
      ],
      isError: !result.success,
    };
  } catch (error: any) {
    logger.error(`Error in configureApi handler: ${error.message}`);
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${error.message}`,
        },
      ],
      isError: true,
    };
  }
}
```

- [ ] **Step 3: 빌드 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build`
Expected: 컴파일 성공 (아직 index.ts에 등록하지 않았으므로 tool은 미노출)

- [ ] **Step 4: 커밋**

```bash
cd /Users/seongho/projects/seongho/mcps/swagger-mcp
git add src/services/configureApi.ts src/tools/configureApi.ts
git commit -m "feat: configureApi service 및 tool 구현"
```

---

### Task 5: callEndpoint service + tool

**Files:**
- Create: `src/services/callEndpoint.ts`
- Create: `src/tools/callEndpoint.ts`

- [ ] **Step 1: callEndpoint service 작성**

```typescript
// src/services/callEndpoint.ts
import axios, { type AxiosError } from 'axios';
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

  if (authConfig && !customHeaders?.['Authorization']) {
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
```

- [ ] **Step 2: callEndpoint tool 작성**

```typescript
// src/tools/callEndpoint.ts
import logger from '../utils/logger.js';
import callEndpoint from '../services/callEndpoint.js';

export const callEndpointTool = {
  name: 'callEndpoint',
  description:
    "API 엔드포인트를 실제로 호출합니다. 인증이 설정된 API는 자동으로 로그인하여 토큰을 획득합니다. 'apiName'으로 대상 API를 지정하세요 (listApis로 확인 가능).",
  inputSchema: {
    type: 'object',
    properties: {
      apiName: {
        type: 'string',
        description: 'API 이름 (apis.yaml에 등록된 이름)',
      },
      path: {
        type: 'string',
        description: '엔드포인트 경로 (예: /api/v1/users)',
      },
      method: {
        type: 'string',
        enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
        description: 'HTTP method',
      },
      body: {
        type: 'object',
        description: '요청 본문 (POST/PUT/PATCH 시)',
      },
      queryParams: {
        type: 'object',
        description: '쿼리 파라미터 (예: {page: "1", limit: "10"})',
      },
      headers: {
        type: 'object',
        description: '추가 헤더. Authorization 헤더를 직접 넣으면 자동 인증을 override합니다.',
      },
    },
    required: ['apiName', 'path', 'method'],
  },
};

export async function handleCallEndpoint(input: any) {
  logger.info(`callEndpoint called: ${input.method} ${input.path} (${input.apiName})`);

  try {
    const result = await callEndpoint(input);

    // AUTH_REQUIRED 에러인 경우
    if ('status' in result && result.status === 'AUTH_REQUIRED') {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (error: any) {
    logger.error(`Error in callEndpoint handler: ${error.message}`);
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${error.message}`,
        },
      ],
      isError: true,
    };
  }
}
```

- [ ] **Step 3: 빌드 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build`
Expected: 컴파일 성공

- [ ] **Step 4: 커밋**

```bash
cd /Users/seongho/projects/seongho/mcps/swagger-mcp
git add src/services/callEndpoint.ts src/tools/callEndpoint.ts
git commit -m "feat: callEndpoint service 및 tool 구현"
```

---

### Task 6: Tool 등록 및 통합

**Files:**
- Modify: `src/tools/index.ts`
- Modify: `src/services/index.ts`
- Modify: `src/index.ts`

- [ ] **Step 1: tools/index.ts에 새 tool 등록**

`src/tools/index.ts`에 추가:

```typescript
// 기존 import 뒤에 추가
import { callEndpointTool } from './callEndpoint.js';
import { configureApiTool } from './configureApi.js';

// toolDefinitions 배열에 추가
export const toolDefinitions = [
  listApis,
  getSwaggerDefinition,
  listEndpoints,
  listEndpointModels,
  generateModelCode,
  generateEndpointToolCode,
  version,
  callEndpointTool,      // 신규
  configureApiTool,      // 신규
];

// handler export 추가
export { handleCallEndpoint } from './callEndpoint.js';
export { handleConfigureApi } from './configureApi.js';
```

- [ ] **Step 2: services/index.ts에 새 service 등록**

`src/services/index.ts`에 추가:

```typescript
// 기존 import 뒤에 추가
import callEndpoint from './callEndpoint.js';
import configureApi from './configureApi.js';

// re-export
export {
  getSwaggerDefinition,
  listEndpoints,
  listEndpointModels,
  generateModelCode,
  generateEndpointToolCode,
  callEndpoint,       // 신규
  configureApi,       // 신규
};

// default export 객체에도 추가
export default {
  getSwaggerDefinition,
  listEndpoints,
  listEndpointModels,
  generateModelCode,
  generateEndpointToolCode,
  callEndpoint,       // 신규
  configureApi,       // 신규
};
```

- [ ] **Step 3: index.ts switch문에 새 tool case 추가**

`src/index.ts`의 import에 추가:

```typescript
import {
  handleGenerateEndpointToolCode,
  handleGenerateModelCode,
  handleGetSwaggerDefinition,
  handleListApis,
  handleListEndpointModels,
  handleListEndpoints,
  handleVersion,
  handleCallEndpoint,    // 신규
  handleConfigureApi,    // 신규
  toolDefinitions,
} from './tools/index.js';
```

switch문에 추가 (default case 앞):

```typescript
      case 'callEndpoint':
        return await handleCallEndpoint(input);

      case 'configureApi':
        return await handleConfigureApi(input);
```

- [ ] **Step 4: 빌드 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build`
Expected: 컴파일 성공, 에러 없음

- [ ] **Step 5: 커밋**

```bash
cd /Users/seongho/projects/seongho/mcps/swagger-mcp
git add src/tools/index.ts src/services/index.ts src/index.ts
git commit -m "feat: callEndpoint, configureApi tool 등록"
```

---

### Task 7: Docker 이미지 빌드 및 통합 테스트

**Files:**
- 없음 (빌드 및 수동 테스트)

- [ ] **Step 1: Docker 이미지 재빌드**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && docker build -t swagger-mcp-multi:latest .`
Expected: 빌드 성공

- [ ] **Step 2: MCP Inspector로 tool 목록 확인**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run inspector`

Inspector UI에서 확인:
- `callEndpoint` tool이 목록에 표시되는지
- `configureApi` tool이 목록에 표시되는지
- 기존 7개 tool도 정상 표시되는지

- [ ] **Step 3: configureApi list 테스트**

Inspector에서 `configureApi` tool 호출:
```json
{ "action": "list" }
```
Expected: 현재 apis.yaml의 API 목록 반환

- [ ] **Step 4: .mcp.json 설정 예시 업데이트 안내**

Docker 실행 시 환경변수 전달이 필요하므로, 사용자에게 `.mcp.json` 업데이트 방법 안내:

```json
{
  "api-docs": {
    "type": "stdio",
    "command": "docker",
    "args": [
      "run", "-i", "--rm", "--network", "host",
      "-v", "/path/to/apis.yaml:/app/apis.yaml:rw",
      "--env-file", "/path/to/.env",
      "swagger-mcp-multi:latest"
    ]
  }
}
```

- [ ] **Step 5: 전체 테스트 실행**

Run: `cd /Users/seongho/projects/seongho/mcps/swagger-mcp && npm run build && npx tsx tests/test-env-resolver.ts && npx tsx tests/test-auth-manager.ts && npx tsx tests/test-config-writer.ts`
Expected: 모든 테스트 통과

- [ ] **Step 6: 최종 커밋**

```bash
cd /Users/seongho/projects/seongho/mcps/swagger-mcp
git add -A
git commit -m "chore: Docker 빌드 및 통합 테스트 검증"
```
