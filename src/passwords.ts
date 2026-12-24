import { expect } from '@playwright/test';
import { logInStatus } from './api';
import type { TestUser } from './builders';
import { env } from './env';

/** Proves that a password did not change: the refused one, if given, does not work, and the old one does. */
export async function expectOldPassword({ userName, portalId }: TestUser, refused?: string): Promise<void> {
  if (refused) expect(await logInStatus(userName, refused, portalId), 'login with the refused password').toBe(401);
  expect(await logInStatus(userName, env.userPassword, portalId), 'login with the old password').toBe(200);
}
