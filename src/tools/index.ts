/**
 * Tools index file
 * Exports all tool definitions and implementations
 */

import { generateEndpointToolCode } from './generateEndpointToolCode.js';
import { generateModelCode } from './generateModelCode.js';
import { getSwaggerDefinition } from './getSwaggerDefinition.js';
import { listApis } from './listApis.js';
import { listEndpointModels } from './listEndpointModels.js';
import { listEndpoints } from './listEndpoints.js';
import { version } from './version.js';
import { callEndpointTool } from './callEndpoint.js';
import { configureApiTool } from './configureApi.js';

// Tool definitions array
export const toolDefinitions = [
  listApis, // 가장 먼저 노출 - 사용 가능한 API 목록 조회
  getSwaggerDefinition,
  listEndpoints,
  listEndpointModels,
  generateModelCode,
  generateEndpointToolCode,
  version,
  callEndpointTool,
  configureApiTool,
];

// Export all tool handlers
export { handleGenerateEndpointToolCode } from './generateEndpointToolCode.js';
export { handleGenerateModelCode } from './generateModelCode.js';
export { handleGetSwaggerDefinition } from './getSwaggerDefinition.js';
export { handleListApis } from './listApis.js';
export { handleListEndpointModels } from './listEndpointModels.js';
export { handleListEndpoints } from './listEndpoints.js';
export { handleVersion } from './version.js';
export { handleCallEndpoint } from './callEndpoint.js';
export { handleConfigureApi } from './configureApi.js';
