import { expect, type Browser } from '@playwright/test';
import { env } from './env';
import { LoginPage } from './pages/login-page';
import { sessionFile, type SharedUserKey } from './shared-state';

/** Logs a shared User in through the UI, and saves the browser session for `pageAs` and `test.use`. */
export async function saveSharedSession(browser: Browser, key: SharedUserKey, userName: string): Promise<void> {
  const context = await browser.newContext();
  const loginPage = new LoginPage(await context.newPage());
  await loginPage.goto();
  await loginPage.logIn(userName, env.userPassword);
  await expect(loginPage.userMenu).toBeVisible({ timeout: 30_000 });
  await context.storageState({ path: sessionFile(key) });
  await context.close();

  // Prove that the saved session alone is enough, as the UI tests rely on it.
  const savedContext = await browser.newContext({ storageState: sessionFile(key) });
  const savedPage = new LoginPage(await savedContext.newPage());
  await savedPage.goto();
  await expect(savedPage.userMenu).toBeVisible({ timeout: 30_000 });
  await savedContext.close();
}
