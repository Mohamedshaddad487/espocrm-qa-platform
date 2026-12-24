import type { APIRequestContext } from '@playwright/test';
import { createRecord, readJson, requestToken, type EspoRecord } from './api';
import { env } from './env';

/** Someone who can log in, with the password from `env.userPassword`. */
export interface TestUser {
  id: string;
  userName: string;
  name: string;
  token: string;
  /** Only for a portal User. */
  portalId?: string;
}

/** An API User. Both keys are secrets: never use them in a title or in `expect`. */
export interface ApiUser {
  id: string;
  apiKey: string;
  /** Only for the method HMAC. */
  secretKey: string;
}

/** Creates a regular User, or a portal User if `data` says so, and logs them in through the API. */
export async function createTestUser(
  admin: APIRequestContext,
  data: Record<string, unknown> & { userName: string },
  portalId?: string,
): Promise<TestUser> {
  const { id } = await createRecord(admin, 'User', {
    type: 'regular',
    password: env.userPassword,
    ...data,
  });
  // Without a first name, the answer to the create request has the user name as `name`.
  const { name } = await readJson<EspoRecord>(await admin.get(`User/${id}`));
  const token = await requestToken(data.userName, env.userPassword, portalId);
  return { id, name, userName: data.userName, token, portalId };
}

/** The fields EspoCRM requires for a record, with a name that is easy to find. */
export async function requiredFields(
  api: APIRequestContext,
  entityType: string,
  name: string,
  assignedUserId: string,
): Promise<Record<string, unknown>> {
  switch (entityType) {
    case 'Lead':
    case 'Contact':
      return { lastName: name };
    case 'Opportunity':
      return { name, amount: 1000, closeDate: '2030-01-31' };
    case 'Task':
      return { name, assignedUserId };
    case 'Meeting':
    case 'Call':
      return { name, assignedUserId, dateStart: '2030-01-15 09:00:00', dateEnd: '2030-01-15 10:00:00' };
    case 'Email':
      // An archived email was sent or received earlier, so EspoCRM sends nothing.
      return {
        name,
        status: 'Archived',
        dateSent: '2026-01-15 09:00:00',
        from: 'sender@example.com',
        to: 'recipient@example.com',
      };
    case 'Document': {
      const file = await createRecord(api, 'Attachment', {
        name: 'test.txt',
        type: 'text/plain',
        role: 'Attachment',
        relatedType: 'Document',
        field: 'file',
        file: `data:text/plain;base64,${Buffer.from(name).toString('base64')}`,
      });
      return { name, fileId: file.id, publishDate: '2030-01-15' };
    }
    default:
      return { name };
  }
}
