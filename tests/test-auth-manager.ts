import {
  clearTokenCache,
  getCachedToken,
  setCachedToken,
  findTokenInResponse,
} from '../build/utils/authManager.js';

async function testTokenCache(): Promise<void> {
  console.log('=== Test: Token Cache ===');

  clearTokenCache();

  const empty = getCachedToken('test-api');
  console.assert(empty === null, 'Expected null for empty cache');
  console.log('PASS: 빈 캐시');

  setCachedToken('test-api', 'abc123');
  const token = getCachedToken('test-api');
  console.assert(token === 'abc123', `Expected 'abc123', got '${token}'`);
  console.log('PASS: 토큰 저장/조회');

  setCachedToken('expiring-api', 'expired-token', 0);
  await new Promise((r) => setTimeout(r, 50));
  const expiredToken = getCachedToken('expiring-api');
  console.assert(expiredToken === null, `Expected null for expired token, got '${expiredToken}'`);
  console.log('PASS: 만료 토큰 무효');

  clearTokenCache();
  console.log('=== All Token Cache tests passed ===\n');
}

async function testFindTokenInResponse(): Promise<void> {
  console.log('=== Test: findTokenInResponse ===');

  const res1 = { data: { accessToken: 'tok1' } };
  console.assert(findTokenInResponse(res1) === 'tok1', 'data.accessToken failed');
  console.log('PASS: data.accessToken');

  const res2 = { accessToken: 'tok2' };
  console.assert(findTokenInResponse(res2) === 'tok2', 'accessToken failed');
  console.log('PASS: accessToken');

  const res3 = { token: 'tok3' };
  console.assert(findTokenInResponse(res3) === 'tok3', 'token failed');
  console.log('PASS: token');

  const res4 = { result: { auth: { jwt: 'tok4' } } };
  console.assert(findTokenInResponse(res4, 'result.auth.jwt') === 'tok4', 'custom path failed');
  console.log('PASS: custom tokenPath');

  const res5 = { status: 'ok' };
  console.assert(findTokenInResponse(res5) === null, 'Expected null for no token');
  console.log('PASS: 토큰 없음 → null');

  console.log('=== All findTokenInResponse tests passed ===\n');
}

testTokenCache().then(() => testFindTokenInResponse()).catch(console.error);
