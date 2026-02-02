/**
 * listEndpointModels tool
 * Lists all models used by a specific endpoint from the Swagger definition
 */

import swaggerService from '../services/index.js';
import logger from '../utils/logger.js';

// Tool definition
export const listEndpointModels = {
  name: 'listEndpointModels',
  description:
    "Lists all models used by a specific endpoint from the Swagger definition. Use 'apiName' parameter to specify which API to query.",
  inputSchema: {
    type: 'object',
    properties: {
      apiName: {
        type: 'string',
        description:
          "The name of the API to query (e.g., 'oi-api', 'dalpha-api'). Use listApis tool to see available APIs.",
      },
      path: {
        type: 'string',
        description: 'The path of the endpoint (e.g. /pets)',
      },
      method: {
        type: 'string',
        description:
          'The HTTP method of the endpoint (e.g. GET, POST, PUT, DELETE)',
      },
      swaggerFilePath: {
        type: 'string',
        description:
          'Optional path to the Swagger file. Used only if apiName is not provided.',
      },
    },
    required: ['path', 'method'],
  },
};

// Tool handler
export async function handleListEndpointModels(input: any) {
  logger.info('Calling swaggerService.listEndpointModels()');
  logger.info(`Query parameters: ${JSON.stringify(input)}`);

  try {
    const models = await swaggerService.listEndpointModels(input);
    logger.info(
      `Models response: ${JSON.stringify(models).substring(0, 200)}...`
    );

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(models, null, 2),
        },
      ],
    };
  } catch (error: any) {
    logger.error(`Error in listEndpointModels handler: ${error.message}`);
    return {
      content: [
        {
          type: 'text',
          text: `Error retrieving endpoint models: ${error.message}`,
        },
      ],
    };
  }
}
