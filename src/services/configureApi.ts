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
