import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { ContactPage } from '../../src/pages/contact-page';
import { read } from '../api/rest-support';

// For each format: the name that EspoCRM builds, and the name inputs of the form from left to right.
const formats = [
  { format: 'firstLast', name: ['firstName', 'lastName'] },
  { format: 'lastFirst', name: ['lastName', 'firstName'] },
  { format: 'firstMiddleLast', name: ['firstName', 'middleName', 'lastName'] },
  { format: 'lastFirstMiddle', name: ['lastName', 'firstName', 'middleName'] },
] as const;

for (const { format, name } of formats) {
  test(`CON-02.5: the display order ${format} applies to the name in the API and the UI`, async ({
    admin,
    apiAs,
    createUser,
    pageAs,
    uniqueName,
  }) => {
    const user = await createUser({ rolesIds: [extraRoleId('contactFull')] });
    const api = await apiAs(user);
    const data = { salutationName: 'Dr.', firstName: 'Ada', middleName: 'Bea', lastName: uniqueName('CON-02') };
    // Saved before the change: the order also applies to contacts that exist already.
    const answer = await api.post('Contact', { data });
    await expect(answer).toHaveStatus(200);
    const path = `Contact/${((await answer.json()) as { id: string }).id}`;

    await expect(await admin.put('Settings', { data: { personNameFormat: format } })).toHaveStatus(200);
    const expected = name.map((part) => data[part]).join(' ');
    expect((await read(api, path)).name).toBe(expected);

    // The page reads the settings when it loads, so it is opened after the change.
    const page = await pageAs(user);
    const contactPage = new ContactPage(page);
    await contactPage.goto(path.split('/')[1]!);
    // The page adds the salutation in front.
    await expect(contactPage.field('name')).toHaveText(`Dr. ${expected}`);

    await contactPage.editButton.click();
    const inputs = contactPage.field('name').locator('input[data-name$="Name"]:visible');
    await expect
      .poll(() => inputs.evaluateAll((list) => list.map((input) => input.getAttribute('data-name'))))
      .toEqual(name);
  });
}
