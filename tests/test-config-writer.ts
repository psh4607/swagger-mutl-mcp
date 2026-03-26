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
