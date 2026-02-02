/**
 * listEndpoints tool
 * Lists all endpoints from the Swagger definition
 */

import swaggerService from '../services/index.js';
import logger from '../utils/logger.js';

// Tool definition
export const listEndpoints = {
  name: 'listEndpoints',
  description:
    "Lists all endpoints from the Swagger definition including their HTTP methods and descriptions. Use 'apiName' parameter to specify which API to query (see listApis for available APIs).",
  inputSchema: {
    type: 'object',
    properties: {
      apiName: {
        type: 'string',
        description:
          "The name of the API to query (e.g., 'oi-api', 'dalpha-api'). Use listApis tool to see available APIs.",
      },
      swaggerFilePath: {
        type: 'string',
        description:
          'Optional path to the Swagger file. Used only if apiName is not provided.',
      },
    },
    required: [],
  },
};

// Tool handler
export async function handleListEndpoints(input: any) {
  logger.info('Calling swaggerService.listEndpoints()');
  logger.info(`Input parameters: ${JSON.stringify(input)}`);

  try {
    const endpoints = await swaggerService.listEndpoints(input);
    logger.info(
      `Endpoints response: ${JSON.stringify(endpoints).substring(0, 200)}...`
    );

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(endpoints, null, 2),
        },
      ],
    };
  } catch (error: any) {
    logger.error(`Error in listEndpoints handler: ${error.message}`);
    return {
      content: [
        {
          type: 'text',
          text: `Error retrieving endpoints: ${error.message}`,
        },
      ],
    };
  }
}
