# Swagger MCP: 인증 및 API 호출 기능 설계

## 목적

swagger-mcp를 "API 명세 조회 도구"에서 "API 상호작용 도구"로 확장한다.
인증이 필요한 API를 로그인 기반으로 토큰을 자동 획득하여 실제 호출할 수 있게 한다.

## 요구사항

1. apis.yaml에 API별 인증 설정 (로그인 엔드포인트, credentials)
2. 실제 API 호출 도구 (`callEndpoint`)
3. apis.yaml 대화형 편집 도구 (`configureApi`) — 필수
4. 인증 실패 시 graceful degradation (재시도 → 유저 질문 → spec-only)
5. Static token 옵션 지원 (admin 토큰 등)

## 설계 원칙

- **Convention-over-Configuration**: 최소 설정으로 대부분 커버, 예외만 override
- **Graceful Degradation**: 인증 실패해도 명세 조회는 가능
- **보안**: credentials는 환경변수 참조(`${VAR}`), yaml에 실제 값 직접 입력 비추천

---

## 1. apis.yaml 스키마 확장

### 인증 유형별 설정

```yaml
apis:
  # Case 1: 로그인 기반 인증
  - name: lens-api
    description: Lens API
    url: https://api.exp.dalpha.so/swagger-json
    auth:
      login:
        url: https://api.exp.dalpha.so/auth/login
        body:
          email: ${LENS_EMAIL}
          password: ${LENS_PASSWORD}
      # Optional overrides (아래는 convention 기본값):
      # method: POST
      # contentType: application/json
      # tokenPath: auto
      # headerName: Authorization
      # headerPrefix: "Bearer "

  # Case 2: Static token (갱신 불필요)
  - name: admin-api
    description: Admin API
    url: https://admin.api.dalpha.so/swagger-json
    auth:
      token: ${ADMIN_TOKEN}

  # Case 3: 인증 없음 (기존과 동일)
  - name: oi-api
    description: OI API
    url: https://oi-api.exp.dalpha.so/openapi/api.json
```

### Convention 기본값

| 항목 | 기본값 | Override 필드 |
|------|--------|--------------|
| HTTP method | `POST` | `auth.login.method` |
| Content-Type | `application/json` | `auth.login.contentType` |
| Token 추출 경로 | 자동 탐색 | `auth.login.tokenPath` |
| Auth header 이름 | `Authorization` | `auth.headerName` |
| Auth header prefix | `Bearer ` | `auth.headerPrefix` |

### Token 자동 탐색 순서

로그인 응답 JSON에서 다음 경로를 순서대로 탐색하여 첫 번째 매칭값을 토큰으로 사용:

1. `data.accessToken`
2. `data.access_token`
3. `accessToken`
4. `access_token`
5. `token`
6. `data.token`

### 환경변수 치환 규칙

- `${VAR_NAME}` 패턴 → `process.env.VAR_NAME` 값으로 치환
- 적용 범위: `auth` 블록 내 값에만 적용
- 미설정 환경변수 → 빈 문자열 + warning 로그
- 치환 시점: `getApiConfig()` 호출 시 (lazy evaluation)
- 원본 yaml은 `${VAR}` 그대로 유지 (configureApi로 수정해도 시크릿 노출 없음)

---

## 2. 새로운 MCP Tools

### 2.1 callEndpoint

Swagger spec에 정의된 엔드포인트를 실제로 호출한다.

**입력:**

```typescript
{
  apiName: string;           // 필수 — apis.yaml에 등록된 API 이름
  path: string;              // 필수 — 엔드포인트 경로 (예: "/api/v1/users")
  method: string;            // 필수 — HTTP method (GET, POST, PUT, DELETE, PATCH)
  body?: object;             // POST/PUT/PATCH 시 요청 본문
  queryParams?: object;      // 쿼리 파라미터
  headers?: object;          // 추가 헤더 (auth 헤더는 자동 주입, 수동 override 시 수동값 우선)
}
```

**Base URL 결정:**

Swagger spec의 `servers[0].url` (OpenAPI 3.x) 또는 `host` + `basePath` (Swagger 2.0)에서 추출.
최종 요청 URL = `{baseUrl}{path}`.
spec에 서버 정보가 없으면 swagger spec URL의 origin을 fallback으로 사용.
```

**출력:**

```typescript
{
  status: number;            // HTTP 상태 코드
  headers: object;           // 응답 헤더
  body: any;                 // 응답 본문
  authUsed: boolean;         // 인증 사용 여부
  note?: string;             // 부가 정보 (예: "토큰이 만료되어 자동 재로그인했습니다")
}
```

**동작 플로우:**

```
callEndpoint 호출
  ├─ auth 설정 없음 → 바로 호출
  ├─ auth 설정 있음
  │   ├─ 캐시된 토큰 있음 → 토큰 붙여서 호출
  │   │   ├─ 성공 → 결과 반환
  │   │   └─ 401 → 토큰 재발급 → 재시도 (1회)
  │   └─ 캐시된 토큰 없음 → 로그인 시도
  │       ├─ credentials 있음 → 로그인 → 토큰 캐시 → 호출
  │       ├─ credentials 없음/로그인 실패 → AUTH_REQUIRED 에러 반환
  │       └─ (LLM이 유저에게 질문 → configureApi로 설정 또는 headers에 직접 전달)
  └─ 결과 반환
```

### 2.2 configureApi

apis.yaml을 CRUD 편집한다. 대화형 UX는 LLM 에이전트가 담당.

**입력:**

```typescript
{
  action: "add" | "update" | "remove" | "list";
  apiName?: string;          // add/update/remove 시 필수
  config?: {                 // add/update 시
    description?: string;
    url?: string;
    auth?: {
      login?: {
        url: string;
        body: object;
        method?: string;
        contentType?: string;
        tokenPath?: string;
      };
      token?: string;        // static token
      headerName?: string;
      headerPrefix?: string;
    };
  };
}
```

**출력:**

| action | 반환 내용 |
|--------|----------|
| `list` | 현재 apis.yaml 전체 내용 (환경변수는 치환하지 않고 `${VAR}` 그대로) |
| `add` | 추가 확인 메시지 + 업데이트된 설정 |
| `update` | 변경 전후 diff + 업데이트된 설정 |
| `remove` | 제거 확인 메시지 |

**제약사항:**
- 수정 후 `cachedConfig`를 자동 초기화 (`clearConfigCache()`)
- 환경변수 치환값(`${VAR}`)은 원본 그대로 유지

---

## 3. 토큰 라이프사이클

### 인메모리 캐시

```typescript
// MCP 서버 프로세스 수명과 동일한 라이프사이클
Map<apiName, {
  accessToken: string;
  obtainedAt: number;       // Date.now() 기준
  expiresIn?: number;       // 서버 응답에서 추출한 TTL (초)
}>
```

### 만료 판단

1. `expiresIn` 있음 → `obtainedAt + (expiresIn - 10) * 1000 < Date.now()` 시 만료
2. `expiresIn` 없음 → 만료 체크 안 함, 401 수신 시 재발급
3. MCP 서버 프로세스 재시작 → 캐시 소멸 → 다음 호출 시 자동 재로그인

### Graceful Degradation

```
인증 실패 시 반환:
{
  status: "AUTH_REQUIRED",
  message: "{apiName} 인증에 실패했습니다.",
  hint: "configureApi tool로 credentials를 설정하거나, callEndpoint의 headers에 직접 토큰을 전달할 수 있습니다.",
  skipAuth: "인증 없이 호출하려면 headers를 비우고 재시도하세요."
}
```

**원칙:**
- MCP tool이 유저에게 직접 질문하지 않음 → 설명적 에러 메시지로 LLM이 판단
- 재시도 최대 1회 (무한 루프 방지)
- `callEndpoint`의 `headers` 파라미터로 수동 토큰 전달 가능 (escape hatch)

---

## 4. 코드 구조

### 신규 파일 (4개)

```
src/
├── utils/
│   ├── authManager.ts       # 토큰 캐시, 로그인 요청, 헤더 생성
│   └── configWriter.ts      # apis.yaml 쓰기 (CRUD)
├── tools/
│   ├── callEndpoint.ts      # callEndpoint tool 정의
│   └── configureApi.ts      # configureApi tool 정의
└── services/
    ├── callEndpoint.ts      # API 호출 로직 + auth 연동
    └── configureApi.ts      # CRUD 비즈니스 로직
```

### 기존 파일 수정 (2개)

- `src/utils/apiConfigLoader.ts`: `ApiConfig` 타입에 `auth` 필드 추가 + 환경변수 치환 함수
- `src/index.ts`: 새 tool 핸들러 등록

### Docker 설정 변경

```json
// 변경 전
"args": ["-v", "/path/apis.yaml:/app/apis.yaml:ro"]

// 변경 후
"args": [
  "-v", "/path/apis.yaml:/app/apis.yaml:rw",
  "-e", "LENS_EMAIL=${LENS_EMAIL}",
  "-e", "LENS_PASSWORD=${LENS_PASSWORD}"
]
```

변경 포인트:
1. `:ro` → `:rw` (configureApi 쓰기 지원)
2. `-e` 플래그로 환경변수 주입 (호스트 → 컨테이너)
3. `.env` 파일 사용 시 `--env-file` 옵션도 가능

---

## 5. 기존 기능과의 관계

| 기존 도구 | 변경 사항 |
|-----------|----------|
| `listApis` | 변경 없음 (auth 설정 유무 표시 추가 가능) |
| `getSwaggerDefinition` | 변경 없음 |
| `listEndpoints` | 변경 없음 |
| `listEndpointModels` | 변경 없음 |
| `generateModelCode` | 변경 없음 |
| `generateEndpointToolCode` | 변경 없음 |
| `version` | 버전 번호 업데이트 |

기존 7개 도구는 Swagger spec 조회 전용으로 유지. 인증은 `callEndpoint`에서만 필요.
