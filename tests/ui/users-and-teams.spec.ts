import { mergeTests } from '@playwright/test';
import { createRecord, logInStatus } from '../../src/api';
import { env } from '../../src/env';
import { extraRoleId } from '../../src/extra-roles';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { AccountPage } from '../../src/pages/account-page';
import { chooseRecord } from '../../src/pages/dropdown';
import { writesOf } from '../../src/pages/record-page';
import { TeamPage } from '../../src/pages/team-page';
import { UserPage } from '../../src/pages/user-page';
import { test as adminTest } from '../../src/temporary-admins';
import { idsStarting, read, test as restTest } from '../api/rest-support';
import { createPortal } from '../api/user-support';

const test = mergeTests(restTest, adminTest);
const savedId = (url: string) => /\/view\/(\w+)$/.exec(url)![1]!;

test('ADM-01.6: create a User in the UI, with the messages for missing and taken names', async ({
  admin,
  createAdmin,
  createUser,
  pageAs,
}) => {
  const taken = await createUser();
  const page = await pageAs(await createAdmin());
  const userPage = new UserPage(page);
  const suffix = randomSuffix();
  await page.goto('/#User');
  await page.getByRole('link', { name: 'Create User' }).click();
  await expect(userPage.saveButton).toBeVisible();
  const writes = writesOf(page);
  await userPage.saveButton.click();
  await expect(page.getByText('User Name is required')).toBeVisible();
  await expect(page.getByText('Last Name is required').first()).toBeVisible();
  expect(writes).toEqual([]);

  await userPage.fillForm({ userName: taken.userName, lastName: suffix });
  await userPage.saveButton.click();
  await expect(page.getByText('User Name already exists')).toBeVisible();
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([]);

  // The form turns capitals into small letters and spaces into underscores.
  await userPage.fillForm({ userName: `ADM Test.${suffix}` });
  await userPage.saveButton.click();
  await expect(page).toHaveURL(/#User\/view\/\w+$/);
  const path = `User/${savedId(page.url())}`;
  expect(await read(admin, path)).toMatchObject({ userName: `adm_test.${suffix}`, type: 'regular', isActive: true });

  await userPage.editButton.click();
  await userPage.field('isActive').getByRole('checkbox').uncheck();
  await userPage.saveButton.click();
  // The form of a User is a page of its own. EspoCRM leaves it once the User is saved.
  await expect(page).toHaveURL(/#User\/view\/\w+$/);
  expect((await read(admin, path)).isActive).toBe(false);
});

test('ADM-02.4: the form offers regular Users and administrators, and saves the chosen type', async ({
  admin,
  createAdmin,
  pageAs,
  removeIfCreated,
}) => {
  const page = await pageAs(await createAdmin());
  const userPage = new UserPage(page);
  const suffix = randomSuffix();
  await userPage.gotoCreate();
  // First the names: text that is entered right after a choice in the list can get lost.
  await userPage.fillForm({ userName: `adm.${suffix}`, lastName: suffix });
  await userPage.field('type').locator('.selectize-input').click();
  const options = userPage.field('type').locator('.option');
  await expect(options.first()).toBeVisible();
  expect((await options.allTextContents()).map((text) => text.trim())).toEqual(['Regular', 'Admin']);
  await options.getByText('Admin', { exact: true }).click();

  const answer = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/User'));
  await userPage.saveButton.click();
  expect((await removeIfCreated(await answer)).status()).toBe(200);
  await expect(page).toHaveURL(/#User\/view\/\w+$/);
  expect((await read(admin, `User/${savedId(page.url())}`)).type).toBe('admin');
});

test('ADM-02.5: the administrator creates a portal User on the page for portal Users', async ({
  admin,
  createAdmin,
  pageAs,
}) => {
  const portalId = await createPortal(admin);
  const portal = await read(admin, `Portal/${portalId}`);
  const page = await pageAs(await createAdmin());
  const userPage = new UserPage(page);
  const suffix = randomSuffix();
  await page.goto('/#PortalUser');
  await page.getByText('Create Portal User', { exact: true }).click();
  // EspoCRM asks for a contact first.
  await page.getByRole('button', { name: 'Proceed w/o Contact' }).click();
  await userPage.fillForm({ userName: `adm.${suffix}`, lastName: suffix });
  await expect(userPage.field('type')).toHaveText('Portal');
  await chooseRecord(userPage.field('portals'), portal.name);
  for (const field of ['password', 'passwordConfirm']) {
    await userPage.field(field).locator('input').fill(env.userPassword);
  }
  await userPage.saveButton.click();
  await expect(page).toHaveURL(/#PortalUser\/view\/\w+$/);
  expect(await read(admin, `User/${savedId(page.url())}`)).toMatchObject({ type: 'portal', portalsIds: [portalId] });
  expect(await logInStatus(`adm.${suffix}`, env.userPassword, portalId)).toBe(200);
});

test('ADM-04.7: with the right, the own form has inputs for the profile only', async ({ admin, createUser, pageAs }) => {
  const user = await createUser({ rolesIds: [extraRoleId('ownUser')] });
  const page = await pageAs(user);
  const userPage = new UserPage(page);
  await userPage.goto(user.id);
  await userPage.editButton.click();
  await userPage.fillForm({ firstName: 'Ada', title: 'Tester' });
  await expect(userPage.field('phoneNumber').locator('input.phone-number')).toBeVisible();
  for (const field of ['userName', 'emailAddress', 'type', 'teams', 'defaultTeam', 'roles', 'workingTimeCalendar']) {
    await expect(userPage.field(field)).toBeVisible();
    await expect(userPage.field(field).locator('input'), field).toHaveCount(0);
  }
  // A checkbox shows whether the User is active, but it cannot be changed.
  await expect(userPage.field('isActive').getByRole('checkbox')).toBeDisabled();
  await expect(userPage.field('password')).toHaveCount(0);

  await userPage.saveButton.click();
  await expect(page).toHaveURL(/#User\/view\/\w+$/);
  expect(await read(admin, `User/${user.id}`)).toMatchObject({ firstName: 'Ada', title: 'Tester' });
});

test('ADM-04.8: without the right, the own page has no Edit and the form does not open', async ({ createUser, pageAs }) => {
  const user = await createUser({ rolesIds: [extraRoleId('ownUserReadOnly')] });
  const page = await pageAs(user);
  const userPage = new UserPage(page);
  await userPage.goto(user.id);
  await expect(userPage.field('userName')).toHaveText(user.userName);
  await expect(userPage.recordActions.getByRole('button', { name: 'Security' })).toBeVisible();
  await expect(userPage.editButton).toBeHidden();

  await page.goto(`/#User/edit/${user.id}`);
  await expect(page.getByText("You don't have access to this area.")).toBeVisible();
});

test('ADM-05.5: the administrator removes a User in the UI', async ({ admin, createAdmin, createUser, pageAs }) => {
  const user = await createUser();
  const page = await pageAs(await createAdmin());
  const userPage = new UserPage(page);
  await userPage.goto(user.id);
  await userPage.openRecordActions();
  await userPage.recordActions.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page).toHaveURL(/#User$/);
  expect((await read(admin, `User/${user.id}`)).deleted).toBe(true);
});

test('ADM-06.6: create a team with all fields in the UI and change it', async ({
  admin,
  createAdmin,
  pageAs,
  uniqueName,
}) => {
  const name = uniqueName('ADM-06');
  const layoutSet = await createRecord(admin, 'LayoutSet', { name: `${name} layouts` });
  const calendar = await createRecord(admin, 'WorkingTimeCalendar', { name: `${name} calendar` });
  const roleId = extraRoleId('accountReader');
  const role = await read(admin, `Role/${roleId}`);
  const page = await pageAs(await createAdmin());
  const teamPage = new TeamPage(page);

  await teamPage.gotoCreate();
  await teamPage.fillForm({ name });
  await expect(teamPage.field('name').locator('input')).toHaveAttribute('maxlength', '100');
  await chooseRecord(teamPage.field('roles'), role.name);
  for (const position of ['Lead', 'Member']) await teamPage.addPosition(position);
  await chooseRecord(teamPage.field('layoutSet'), layoutSet.name);
  await chooseRecord(teamPage.field('workingTimeCalendar'), calendar.name);
  await teamPage.saveButton.click();
  await expect(page).toHaveURL(/#Team\/view\/\w+$/);
  const path = `Team/${savedId(page.url())}`;
  const saved = {
    name,
    rolesIds: [roleId],
    positionList: ['Lead', 'Member'],
    layoutSetId: layoutSet.id,
    workingTimeCalendarId: calendar.id,
  };
  expect(await read(admin, path)).toMatchObject(saved);

  await teamPage.editButton.click();
  await teamPage.fillForm({ name: `${name} changed`, description: 'Changed' });
  await teamPage.saveButton.click();
  await expect(teamPage.savedMessage).toBeVisible();
  await page.reload();
  for (const [field, text] of [
    ['name', `${name} changed`],
    ['description', 'Changed'],
    ['roles', role.name],
    ['positionList', /Lead\s*Member/],
    ['layoutSet', layoutSet.name],
    ['workingTimeCalendar', calendar.name],
  ] as const) {
    await expect(teamPage.field(field)).toContainText(text);
  }
});

test('ADM-07.5: the page of a team offers its positions for a member', async ({
  admin,
  createAdmin,
  createUser,
  pageAs,
}) => {
  const team = await createRecord(admin, 'Team', { name: `Team ${randomSuffix()}`, positionList: ['Lead', 'Member'] });
  const user = await createUser({ teamsIds: [team.id] });
  const page = await pageAs(await createAdmin());
  const teamPage = new TeamPage(page);
  await teamPage.goto(team.id);
  await teamPage.chooseMemberAction(user.id, 'Change Position');

  const position = teamPage.positionDialog.locator('.field[data-name="position"]');
  await position.locator('.selectize-input').click();
  const options = position.locator('.option');
  await expect(options.first()).toBeVisible();
  // The empty option has no text.
  expect((await options.allTextContents()).map((text) => text.trim())).toEqual(['', 'Lead', 'Member']);
  await position.locator('.option').getByText('Lead', { exact: true }).click();
  await teamPage.positionDialog.getByRole('button', { name: 'Save' }).click();
  await expect(teamPage.member(user.id)).toContainText('Lead');
  await page.reload();
  await expect(teamPage.member(user.id)).toContainText('Lead');
  expect((await read(admin, `User/${user.id}`)).teamsColumns).toEqual({ [team.id]: { role: 'Lead' } });
});

test('ADM-08.5: the form of a new record starts with the default team, which the User can replace', async ({
  admin,
  createUser,
  pageAs,
  uniqueName,
}) => {
  const create = () => createRecord(admin, 'Team', { name: `Team ${randomSuffix()}` });
  const [team, other] = [await create(), await create()];
  const member = (defaultTeamId: string | null) =>
    createUser({ rolesIds: [extraRoleId('accountAssignsAnyone')], teamsIds: [team.id, other.id], defaultTeamId });
  const page = await pageAs(await member(team.id));
  const accountPage = new AccountPage(page);
  const teams = accountPage.field('teams');
  const save = async () => {
    await accountPage.fillForm({ name: uniqueName('ADM-08') });
    await accountPage.saveButton.click();
    await expect(page).toHaveURL(/#Account\/view\/\w+$/);
    return (await read(admin, `Account/${savedId(page.url())}`)).teamsIds;
  };

  await accountPage.gotoCreate();
  await expect(teams.getByText(team.name)).toBeVisible();
  expect(await save()).toEqual([team.id]);

  await accountPage.gotoCreate();
  await teams.locator('[data-action="clearLink"]').click();
  await chooseRecord(teams, other.name);
  expect(await save()).toEqual([other.id]);

  const secondPage = await pageAs(await member(null));
  const emptyForm = new AccountPage(secondPage);
  await emptyForm.gotoCreate();
  await expect(emptyForm.field('teams').locator('input.main-element')).toBeVisible();
  await expect(emptyForm.field('teams').getByText(/^Team /)).toHaveCount(0);
});
