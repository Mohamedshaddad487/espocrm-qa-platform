import { openApi, apiKeyAuth, passwordAuth } from '../../src/api';
import { expect, test } from '../../src/fixtures';

test.describe('P2: API request without valid credentials is refused', () => {
  test('P2: the same request with a valid API key is accepted', async ({ api }) => {
    await expect(await api.get('Lead')).toHaveStatus(200);
  });

  const invalidCredentials = [
    { title: 'no credentials', headers: () => ({}) },
    { title: 'an unknown API key', headers: () => apiKeyAuth('unknown-key') },
    {
      title: 'a wrong password',
      headers: (userName: string) => passwordAuth(userName, 'wrong-password'),
    },
  ];

  for (const { title, headers } of invalidCredentials) {
    test(`P2: ${title}`, async ({ shared }) => {
      const api = await openApi(headers(shared.users.salespersonA.userName));
      await expect(await api.get('Lead')).toHaveStatus(401);
      await api.dispose();
    });
  }
});
