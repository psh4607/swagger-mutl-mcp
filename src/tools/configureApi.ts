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
