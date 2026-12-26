import type { Page } from '@playwright/test';
import { createRecord } from '../../src/api';
import { expect } from '../../src/fixtures';
import { AccountPage } from '../../src/pages/account-page';
import { UserPage } from '../../src/pages/user-page';
import { permits, rolesByLevel, type PermissionLevel, type SpecialRole } from '../../src/special-permissions';
import { test } from '../api/special-support';

// What a person sees at the levels all and team, and mostly no. The API tests cover every level and target.

const shown = (permission: Parameters<typeof rolesByLevel>[0]) =>
  rolesByLevel(permission).filter(({ level }) => level !== 'not-set') as { level: PermissionLevel; role: SpecialRole }[];

const targets = ['mate', 'other'] as const;

/** Types into an input that suggests Users, and returns once EspoCRM has answered the search for this text. */
async function search(page: Page, input: string, text: string): Promise<void> {
  const answered = page.waitForResponse((response) => {
    const url = decodeURIComponent(response.url().replaceAll('+', ' '));
    return url.includes('/api/v1/User') && url.includes(text.replace('@', ''));
  });
  await page.locator(input).fill('');
  await page.locator(input).pressSequentially(text);
  await answered;
}

/** Opens the form of a new post on the stream page. */
async function openPostForm(page: Page) {
  await page.goto('/#Stream');
  await page.getByRole('button', { name: 'Create Post' }).click();
  return page.getByRole('dialog');
}

test.describe('the special permissions in the UI', { tag: '@critical' }, () => {
  test('ROLE-12.5: the form has no input for Assigned User at no', async ({ scene, admin, pageAs, uniqueName }) => {
    const actor = await scene.actAs('assignsNoOne');
    const data = { name: uniqueName('ROLE-12'), assignedUserId: actor.user.id };
    const { id } = await createRecord(admin, 'Account', data);
    const page = await pageAs(actor.user);
    const accountPage = new AccountPage(page);
    await page.goto(`/#Account/edit/${id}`);
    await expect(accountPage.input('name')).toHaveValue(data.name);

    await expect(accountPage.field('assignedUser')).toContainText(actor.user.name);
    await expect(accountPage.field('assignedUser').locator('input')).toHaveCount(0);
  });

  for (const { level, role } of shown('assignment').filter(({ level }) => level !== 'no')) {
    test(`ROLE-12.5: the Users that the form offers for Assigned User at ${level}`, async ({
      scene,
      admin,
      pageAs,
      uniqueName,
    }) => {
      const actor = await scene.actAs(role);
      const data = { name: uniqueName('ROLE-12'), assignedUserId: actor.user.id };
      const { id } = await createRecord(admin, 'Account', data);
      const page = await pageAs(actor.user);
      const accountPage = new AccountPage(page);
      await page.goto(`/#Account/edit/${id}`);
      await expect(accountPage.input('name')).toHaveValue(data.name);
      // One search that both match: once the mate is there, the list is drawn.
      await search(page, '.field[data-name="assignedUser"] input:not([type="hidden"])', scene.tag);
      const suggestion = (target: 'mate' | 'other') =>
        page.locator('.autocomplete-suggestion:visible').filter({ hasText: scene.user(target, actor).name });
      await expect(suggestion('mate')).toHaveCount(1);
      await expect(suggestion('other')).toHaveCount(permits(level, 'other') ? 1 : 0);
    });
  }

  for (const { level, role } of shown('user')) {
    test(`ROLE-14.3: the stream of other Users and the access to a record at ${level}`, async ({
      scene,
      pageAs,
      createRecord,
    }) => {
      const actor = await scene.actAs(role);
      const account = await createRecord('Account');
      const page = await pageAs(actor.user);

      for (const target of targets) {
        const user = scene.user(target, actor);
        const userPage = new UserPage(page);
        await userPage.goto(user.id);
        await expect(userPage.field('userName')).toContainText(user.userName);
        // The panel is on the page, hidden or not, so its state is set once it is there.
        await expect(page.locator('.panel[data-name="stream"]')).toHaveCount(1);
        await expect(page.locator('.panel[data-name="stream"]')).toBeVisible({ visible: permits(level, target) });
      }

      const accountPage = new AccountPage(page);
      await accountPage.goto(account.id);
      await expect(accountPage.field('name')).toContainText(account.name);
      await accountPage.openRecordActions();
      await expect(accountPage.recordActions.getByText('Duplicate', { exact: true })).toBeVisible();
      await expect(accountPage.recordActions.getByText('View User Access', { exact: true })).toBeVisible({
        visible: level !== 'no',
      });
    });
  }

  const postTargets: Partial<Record<PermissionLevel, string[]>> = {
    all: ['Self', 'Users', 'Teams', 'All Internal Users'],
    team: ['Self', 'Users', 'Teams'],
    no: ['Self'],
  };

  for (const { level, role } of shown('message')) {
    test(`ROLE-15.5: the targets of a new post at ${level}`, async ({ scene, pageAs }) => {
      const actor = await scene.actAs(role);
      const form = await openPostForm(await pageAs(actor.user));
      const field = form.locator('.field[data-name="targetType"]');
      await field.locator('.selectize-control').click();

      await expect(field.locator('.selectize-dropdown-content [data-value]')).toHaveText(postTargets[level]!);
    });
  }

  // At the level no, the form asks for no Users at all, so there is nothing to wait for. ROLE-16.1 has it.
  for (const { level, role } of shown('mention').filter(({ level }) => level !== 'no')) {
    test(`ROLE-16.2: the Users that a post suggests for a mention at ${level}`, async ({ scene, pageAs }) => {
      const actor = await scene.actAs(role);
      const page = await pageAs(actor.user);
      await openPostForm(page);
      const suggestions = page.locator('.textcomplete-dropdown:visible, .autocomplete-suggestions:visible');

      // One search that both match: once the mate is there, the list is drawn.
      await search(page, '.modal textarea[data-name="post"]', `@${scene.tag}`);
      const suggestion = (target: 'mate' | 'other') =>
        suggestions.getByText(`@${scene.user(target, actor).userName}`, { exact: true });
      await expect(suggestion('mate')).toHaveCount(1);
      await expect(suggestion('other')).toHaveCount(permits(level, 'other') ? 1 : 0);
    });
  }

  for (const { level, role } of shown('userCalendar')) {
    test(`ROLE-17.4: the Calendar button on the page of another User at ${level}`, async ({ scene, pageAs }) => {
      const actor = await scene.actAs(role);
      const page = await pageAs(actor.user);
      const userPage = new UserPage(page);

      for (const target of targets) {
        const user = scene.user(target, actor);
        await userPage.goto(user.id);
        await expect(userPage.field('userName')).toContainText(user.userName);
        await expect(page.locator('.header-buttons [data-action="calendar"]')).toBeVisible({
          visible: permits(level, target),
        });
      }
    });
  }
});
