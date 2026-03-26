import { resolveEnvVars, resolveEnvVarsDeep } from '../build/utils/apiConfigLoader.js';

async function testResolveEnvVars(): Promise<void> {
  console.log('=== Test: resolveEnvVars ===');

  process.env.TEST_EMAIL = 'user@test.com';
  process.env.TEST_PASS = 'secret123';

  // Test 1: 단순 치환
  const result1 = resolveEnvVars('${TEST_EMAIL}');
  console.assert(result1 === 'user@test.com', `Expected 'user@test.com', got '${result1}'`);
  console.log('PASS: 단순 치환');

  // Test 2: 환경변수 없는 값은 그대로
  const result2 = resolveEnvVars('plain-value');
  console.assert(result2 === 'plain-value', `Expected 'plain-value', got '${result2}'`);
  console.log('PASS: 일반 문자열 유지');

  // Test 3: 미설정 환경변수 → 빈 문자열
  const result3 = resolveEnvVars('${NONEXISTENT_VAR}');
  console.assert(result3 === '', `Expected '', got '${result3}'`);
  console.log('PASS: 미설정 변수 → 빈 문자열');

  // Test 4: 객체 deep 치환
  const obj = {
    login: {
      url: 'https://api.test.com/login',
      body: {
        email: '${TEST_EMAIL}',
        password: '${TEST_PASS}',
      },
    },
  };
  const resolved = resolveEnvVarsDeep(obj);
  console.assert(resolved.login.body.email === 'user@test.com', 'Deep resolve email failed');
  console.assert(resolved.login.body.password === 'secret123', 'Deep resolve password failed');
  console.assert(resolved.login.url === 'https://api.test.com/login', 'Non-env value changed');
  console.log('PASS: 객체 deep 치환');

  delete process.env.TEST_EMAIL;
  delete process.env.TEST_PASS;

  console.log('=== All resolveEnvVars tests passed ===\n');
}

testResolveEnvVars().catch(console.error);
