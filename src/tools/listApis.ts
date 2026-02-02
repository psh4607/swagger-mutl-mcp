/**
 * listApis tool
 * Lists all configured APIs from apis.yaml
 */

import { getAllApis } from '../utils/apiConfigLoader.js';
import logger from '../utils/logger.js';

// Tool definition
export const listApis = {
  name: 'listApis',
  description:
    'Lists all configured APIs from apis.yaml. Use this to see available API names that can be used with other tools.',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

// Tool handler
export async function handleListApis(_input: any) {
  logger.info('Calling listApis()');

  try {
    const apis = getAllApis();

    if (apis.length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: 'No APIs configured. Please add APIs to apis.yaml file.',
          },
        ],
      };
    }

    const result = {
      totalApis: apis.length,
      apis: apis.map((api) => ({
        name: api.name,
        description: api.description || 'No description',
        url: api.url,
      })),
    };

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (error: any) {
    logger.error(`Error in listApis handler: ${error.message}`);
    return {
      content: [
        {
          type: 'text',
          text: `Error retrieving APIs: ${error.message}`,
        },
      ],
    };
  }
}
