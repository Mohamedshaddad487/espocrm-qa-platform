import type { APIRequestContext } from '@playwright/test';
import type { EspoRecord } from '../../src/api';
import { expect, test } from '../../src/fixtures';
import { read, where } from './rest-support';

// The rules that P3 to P6 check for leads, on the other sales records. Every request under test is
// sent as a shared User: Salesperson A or B, or Sales Manager A. See docs/test-plan.md.

const types = ['Opportunity', 'Account', 'Contact'] as const;

/** The IDs of these records that the User gets in the list. */
async function listed(user: APIRequestContext, entityType: string, id: string): Promise<string[]> {
  const params = where('equals', 'id', id);
  const { list } = await read<{ list: EspoRecord[] }>(user, `${entityType}?${params}`);
  return list.map((record) => record.id);
}

for (const type of types) {
  test.describe(`ROLE-06: ${type}`, { tag: '@critical' }, () => {
    test(`ROLE-06.1: a Salesperson cannot read, list or follow the stream of another team's ${type}`, async ({
      apiAs,
      createRecord,
      shared,
    }) => {
      const salespersonA = await apiAs('salespersonA');
      const salespersonB = await apiAs('salespersonB');
      const records = [
        { record: await createRecord(type, { teamsIds: [shared.teamAId] }), member: salespersonA, other: salespersonB },
        { record: await createRecord(type, { teamsIds: [shared.teamBId] }), member: salespersonB, other: salespersonA },
      ];

      // Each User shows that the record refused to the other one is there.
      for (const { record, member, other } of records) {
        const path = `${type}/${record.id}`;
        const before = await read(member, path);

        await expect(await other.get(path)).toHaveStatus(403);
        await expect(await other.get(`${path}/stream`)).toHaveStatus(403);
        expect(await listed(other, type, record.id)).toEqual([]);
        await expect(await member.get(`${path}/stream`)).toHaveStatus(200);
        expect(await listed(member, type, record.id)).toEqual([record.id]);
        expect(await read(member, path)).toEqual(before);
      }
    });

    test(`ROLE-06.2: a Salesperson edits their own ${type}, but not a teammate's`, async ({
      apiAs,
      createRecord,
      shared,
      uniqueName,
    }) => {
      const teamsIds = [shared.teamAId];
      const own = await createRecord(type, { teamsIds, assignedUserId: shared.users.salespersonA.id });
      const teammates = await createRecord(type, { teamsIds, assignedUserId: shared.users.salesManagerA.id });
      const salesperson = await apiAs('salespersonA');
      const salesManager = await apiAs('salesManagerA');
      const data = { description: uniqueName('ROLE-06') };

      await expect(await salesperson.put(`${type}/${own.id}`, { data })).toHaveStatus(200);
      expect(await read(salesperson, `${type}/${own.id}`)).toMatchObject(data);

      const before = await read(salesperson, `${type}/${teammates.id}`);
      await expect(await salesperson.put(`${type}/${teammates.id}`, { data })).toHaveStatus(403);
      expect(await read(salesperson, `${type}/${teammates.id}`)).toEqual(before);

      await expect(await salesManager.put(`${type}/${teammates.id}`, { data })).toHaveStatus(200);
      expect(await read(salesperson, `${type}/${teammates.id}`)).toMatchObject(data);
    });

    test(`ROLE-06.3: a Sales Manager deletes the team's ${type}, a Salesperson cannot`, async ({
      apiAs,
      createRecord,
      shared,
    }) => {
      const { id } = await createRecord(type, {
        teamsIds: [shared.teamAId],
        assignedUserId: shared.users.salespersonA.id,
      });
      const salesperson = await apiAs('salespersonA');
      const salesManager = await apiAs('salesManagerA');
      const before = await read(salesperson, `${type}/${id}`);

      await expect(await salesperson.delete(`${type}/${id}`)).toHaveStatus(403);
      expect(await read(salesperson, `${type}/${id}`)).toEqual(before);

      await expect(await salesManager.delete(`${type}/${id}`)).toHaveStatus(200);
      await expect(await salesperson.get(`${type}/${id}`)).toHaveStatus(404);
    });
  });
}
