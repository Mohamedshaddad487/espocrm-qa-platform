import type { EspoRecord } from '../../src/api';
import { expect, test } from '../../src/fixtures';

test.describe('C3: conversion with a missing create permission is refused', { tag: '@critical' }, () => {
  // The rules of the decision table in docs/test-cases/lead-conversion.md. "any" is "yes" here, so
  // that only one permission is missing.
  const rules = [
    { rule: 1, missing: 'Account' },
    { rule: 2, missing: 'Contact' },
    { rule: 3, missing: 'Opportunity' },
  ];

  for (const { rule, missing } of rules) {
    test(`C3: rule ${rule}, the User may not create the ${missing.toLowerCase()}`, async ({
      admin,
      apiAs,
      createRecord,
      createRole,
      createUser,
      uniqueName,
    }) => {
      const allowed = { create: 'yes', read: 'all', edit: 'all' } as const;
      const allAllowed = {
        Lead: { read: 'all', edit: 'all' },
        Account: allowed,
        Contact: allowed,
        Opportunity: allowed,
      } as const;
      const role = await createRole({ data: { ...allAllowed, [missing]: { ...allowed, create: 'no' } } });
      const user = await apiAs(await createUser({ rolesIds: [role.id] }));

      /** A new lead that the User has edited, so that a refusal is not about the lead. */
      const editableLead = async () => {
        const { id } = await createRecord('Lead');
        const edit = { data: { description: uniqueName('C3') } };
        await expect(await user.put(`Lead/${id}`, edit)).toHaveStatus(200);
        return id;
      };
      const convert = (id: string) =>
        user.post('Lead/action/convert', {
          data: {
            id,
            records: {
              Account: { name: uniqueName('Account') },
              Contact: { lastName: uniqueName('Contact') },
              Opportunity: { name: uniqueName('Opportunity'), amount: 1000, closeDate: '2030-01-31' },
            },
          },
        });
      const readLead = async (id: string) => {
        const response = await user.get(`Lead/${id}`);
        await expect(response).toHaveStatus(200);
        return (await response.json()) as EspoRecord;
      };

      const refusedLead = await editableLead();
      const before = await readLead(refusedLead);
      expect(before.status).toBe('New');
      await expect(await convert(refusedLead)).toHaveStatus(403);
      expect(await readLead(refusedLead)).toEqual(before);

      // Control: with the missing permission, the same User converts a lead with the same kind of request.
      await expect(await admin.put(`Role/${role.id}`, { data: { data: allAllowed } })).toHaveStatus(200);
      const convertedLead = await editableLead();
      await expect(await convert(convertedLead)).toHaveStatus(200);
      expect((await readLead(convertedLead)).status).toBe('Converted');
    });
  }
});
