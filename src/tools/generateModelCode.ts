/**
 * generateModelCode tool
 * Generates TypeScript code for a model from the Swagger definition
 */

import swaggerService from '../services/index.js';
import logger from '../utils/logger.js';

// Tool definition
export const generateModelCode = {
  name: 'generateModelCode',
  description:
    "Generates TypeScript code for a model from the Swagger definition. Use 'apiName' parameter to specify which API to query.",
  inputSchema: {
    type: 'object',
    properties: {
      apiName: {
        type: 'string',
        description:
          "The name of the API to query (e.g., 'oi-api', 'dalpha-api'). Use listApis tool to see available APIs.",
      },
      modelName: {
        type: 'string',
        description: 'The name of the model to generate code for',
      },
      swaggerFilePath: {
        type: 'string',
        description:
          'Optional path to the Swagger file. Used only if apiName is not provided.',
      },
    },
    required: ['modelName'],
  },
};

// Tool handler
export async function handleGenerateModelCode(input: any) {
  logger.info('Calling swaggerService.generateModelCode()');
  logger.info(`Query parameters: ${JSON.stringify(input)}`);

  try {
    const tsCode = await swaggerService.generateModelCode(input);
    logger.info(`Generated TypeScript code for model ${input.modelName}`);

    return {
      content: [
        {
          type: 'text',
          text: tsCode,
        },
      ],
    };
  } catch (error: any) {
    logger.error(`Error in generateModelCode handler: ${error.message}`);
    return {
      content: [
        {
          type: 'text',
          text: `Error generating model code: ${error.message}`,
        },
      ],
    };
  }
}
