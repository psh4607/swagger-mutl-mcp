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
