import { expect, test } from '../../src/fixtures';
import { runJob } from '../../src/jobs';
import {
  createMailbox,
  emailAccountFields,
  mailServer,
  readMessages,
  sendMail,
  uniqueAddress,
  waitForMessage,
} from '../../src/mail';

test.describe('Test mail server', { tag: '@mail' }, () => {
  test('ENV-01.1: the server receives an email that a User sends from EspoCRM', async ({
    apiAs,
    createMailUser,
    uniqueName,
  }) => {
    const { user, mailbox } = await createMailUser();
    const api = await apiAs(user);
    const recipient = uniqueAddress();
    const subject = uniqueName('Outgoing');
    const body = uniqueName('Text');

    const email = { status: 'Sending', from: mailbox.address, to: recipient, name: subject, body, isHtml: false };
    await expect(await api.post('Email', { data: email })).toHaveStatus(200);

    const { mimeMessage } = await waitForMessage(recipient, subject);
    // Only the From header: the server adds a line with the address that the connection gave.
    const from = mimeMessage.split('\r\n').find((line) => line.startsWith('From: '));
    expect(from).toContain(`<${mailbox.address}>`);
    expect(mimeMessage).toContain(body);
  });

  test('ENV-01.2: EspoCRM fetches an incoming message when the job runs', async ({
    apiAs,
    createMailUser,
    uniqueName,
  }) => {
    const { user, mailbox, emailAccountId } = await createMailUser();
    const api = await apiAs(user);
    const sender = uniqueAddress();
    const subject = uniqueName('Incoming');
    const text = uniqueName('Text');
    const findEmails = async () => {
      const where = { 'where[0][type]': 'equals', 'where[0][attribute]': 'name', 'where[0][value]': subject };
      const answer = await api.get('Email', { params: where });
      await expect(answer).toHaveStatus(200);
      return ((await answer.json()) as { list: { id: string }[] }).list;
    };

    await sendMail({ from: sender, to: mailbox.address, subject, text });
    await waitForMessage(mailbox.address, subject);
    // The subject is unique, so this is about one email and not about an empty list.
    expect(await findEmails()).toEqual([]);

    await runJob('CheckEmailAccounts', { type: 'EmailAccount', id: emailAccountId });

    const [email, ...others] = await findEmails();
    expect(others).toEqual([]);
    const saved = await api.get(`Email/${email?.id}`);
    await expect(saved).toHaveStatus(200);
    const fields = (await saved.json()) as { from: string; body: string; bodyPlain: string };
    expect(fields.from).toBe(sender);
    expect(fields.bodyPlain || fields.body).toContain(text);
  });

  // The server itself listens on port 8080 too, for its API. Only the mail ports are on the list.
  for (const { protocol, change } of [
    { protocol: 'IMAP', change: { port: 8080 } },
    { protocol: 'SMTP', change: { smtpPort: 8080 } },
  ]) {
    test(`ENV-01.3: EspoCRM refuses the host of the server with another ${protocol} port`, async ({
      apiAs,
      createMailUser,
    }) => {
      // Creating this User proves that EspoCRM accepts the same fields with the right ports.
      const { user, mailbox, emailAccountId } = await createMailUser();
      const api = await apiAs(user);

      const account = { ...emailAccountFields(mailbox), ...change };
      await expect(await api.post('EmailAccount', { data: account })).toHaveStatus(403);
      await expect(await api.put(`EmailAccount/${emailAccountId}`, { data: change })).toHaveStatus(403);

      const saved = await api.get(`EmailAccount/${emailAccountId}`);
      expect(await saved.json()).toMatchObject({ port: mailServer.imapPort, smtpPort: mailServer.smtpPort });
      const own = (await (await api.get('EmailAccount')).json()) as { list: { id: string }[] };
      expect(own.list.map(({ id }) => id)).toEqual([emailAccountId]);
    });
  }

  test('ENV-01.4: the server refuses a wrong password and keeps nothing', async ({ apiAs, createMailUser }) => {
    const { user, mailbox } = await createMailUser();
    const api = await apiAs(user);
    const recipient = uniqueAddress();
    const send = (password: string) =>
      api.post('Email/sendTest', {
        data: {
          server: mailServer.host,
          port: mailServer.smtpPort,
          auth: true,
          username: mailbox.address,
          password,
          security: '',
          fromAddress: mailbox.address,
          emailAddress: recipient,
        },
      });

    await expect(await send(`not ${mailbox.password}`)).toHaveStatus(500);
    expect(await readMessages(recipient)).toEqual([]);

    await expect(await send(mailbox.password)).toHaveStatus(200);
    expect(await readMessages(recipient)).toHaveLength(1);
  });

  test('ENV-01.5: a User whose role has no access to Email Accounts cannot connect a mailbox', async ({
    admin,
    apiAs,
    createPortalUser,
    createRole,
    createUser,
  }) => {
    const role = await createRole({ data: { Email: { create: 'yes', read: 'own' }, EmailAccountScope: false } });
    const users = [await createUser({ rolesIds: [role.id] }), await createPortalUser({})];

    for (const user of users) {
      const mailbox = await createMailbox();
      const api = await apiAs(user);
      await expect(await api.get('App/user')).toHaveStatus(200);
      const data = emailAccountFields(mailbox);
      await expect(await api.post('EmailAccount', { data })).toHaveStatus(403);

      const where = { 'where[0][type]': 'equals', 'where[0][attribute]': 'name', 'where[0][value]': data.name };
      const accounts = (await (await admin.get('EmailAccount', { params: where })).json()) as { list: unknown[] };
      expect(accounts.list).toEqual([]);
    }
  });
});
