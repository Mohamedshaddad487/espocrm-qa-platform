import type { APIRequestContext } from '@playwright/test';
import type { EspoRecord } from '../../src/api';
import { expect, test } from '../../src/fixtures';

// Every request about a permission is sent as a regular User. The `api` client only creates leads.

/** Reads a lead as a User who must be able to see it. */
async function readLead(user: APIRequestContext, id: string): Promise<EspoRecord> {
  const response = await user.get(`Lead/${id}`);
  await expect(response).toHaveStatus(200);
  return (await response.json()) as EspoRecord;
}

/** Asks for a list of these leads only, and returns the IDs of those the User gets. */
async function listedIds(user: APIRequestContext, ids: string[]): Promise<string[]> {
  const params = new URLSearchParams({ 'whereGroup[0][type]': 'in', 'whereGroup[0][attribute]': 'id' });
  for (const id of ids) params.append('whereGroup[0][value][]', id);
  const response = await user.get('Lead', { params });
  await expect(response).toHaveStatus(200);
  const { list } = (await response.json()) as { list: EspoRecord[] };
  return list.map(({ id }) => id);
}

test.describe('P3: a Salesperson sees the leads of their own team only', { tag: '@critical' }, () => {
  // The two leads differ only in the team. Each User shows that the other one's denied lead is readable.
  test('P3: read and list a lead of each team', async ({ apiAs, createRecord, shared }) => {
    const leadA = await createRecord('Lead', { teamsIds: [shared.teamAId] });
    const leadB = await createRecord('Lead', { teamsIds: [shared.teamBId] });
    const both = [leadA.id, leadB.id];
    const salespersonA = await apiAs('salespersonA');
    const salespersonB = await apiAs('salespersonB');

    const [beforeA, beforeB] = [await readLead(salespersonA, leadA.id), await readLead(salespersonB, leadB.id)];

    await expect(await salespersonA.get(`Lead/${leadB.id}`)).toHaveStatus(403);
    await expect(await salespersonB.get(`Lead/${leadA.id}`)).toHaveStatus(403);
    expect(await listedIds(salespersonA, both)).toEqual([leadA.id]);
    expect(await listedIds(salespersonB, both)).toEqual([leadB.id]);

    expect(await readLead(salespersonA, leadA.id)).toEqual(beforeA);
    expect(await readLead(salespersonB, leadB.id)).toEqual(beforeB);
  });
});

test.describe('P4: a Salesperson edits only the leads assigned to them', { tag: '@critical' }, () => {
  test('P4: the edit of their own lead is saved', async ({ apiAs, createRecord, shared, uniqueName }) => {
    const { id } = await createRecord('Lead', {
      teamsIds: [shared.teamAId],
      assignedUserId: shared.users.salespersonA.id,
    });
    const salesperson = await apiAs('salespersonA');
    const description = uniqueName('P4');

    await expect(await salesperson.put(`Lead/${id}`, { data: { description } })).toHaveStatus(200);

    expect(await readLead(salesperson, id)).toMatchObject({ description });
  });

  test("P4: the edit of a teammate's lead is refused", async ({ apiAs, createRecord, shared, uniqueName }) => {
    const { id } = await createRecord('Lead', {
      teamsIds: [shared.teamAId],
      assignedUserId: shared.users.salesManagerA.id,
    });
    const salesperson = await apiAs('salespersonA');
    const salesManager = await apiAs('salesManagerA');
    const data = { description: uniqueName('P4') };
    // The Salesperson can read this lead, so the refusal is about editing.
    const before = await readLead(salesperson, id);

    await expect(await salesperson.put(`Lead/${id}`, { data })).toHaveStatus(403);
    expect(await readLead(salesperson, id)).toEqual(before);

    // The same request is fine for a User whose role allows it.
    await expect(await salesManager.put(`Lead/${id}`, { data })).toHaveStatus(200);
    expect(await readLead(salesperson, id)).toMatchObject(data);
  });
});

test('P5: a Salesperson cannot delete a lead, even one assigned to them', { tag: '@critical' }, async ({
  apiAs,
  createRecord,
  shared,
  uniqueName,
}) => {
  const { id } = await createRecord('Lead', {
    teamsIds: [shared.teamAId],
    assignedUserId: shared.users.salespersonA.id,
  });
  const salesperson = await apiAs('salespersonA');
  const salesManager = await apiAs('salesManagerA');
  // The Salesperson can edit this lead, so EspoCRM takes it for their own.
  const edit = { data: { description: uniqueName('P5') } };
  await expect(await salesperson.put(`Lead/${id}`, edit)).toHaveStatus(200);
  const before = await readLead(salesperson, id);

  await expect(await salesperson.delete(`Lead/${id}`)).toHaveStatus(403);
  expect(await readLead(salesperson, id)).toEqual(before);
  expect(await listedIds(salesperson, [id])).toEqual([id]);

  // The same request is fine for a User whose role allows it.
  await expect(await salesManager.delete(`Lead/${id}`)).toHaveStatus(200);
});

test('P6: a Sales Manager edits and deletes a lead assigned to a teammate', async ({
  apiAs,
  createRecord,
  shared,
  uniqueName,
}) => {
  const { id } = await createRecord('Lead', {
    teamsIds: [shared.teamAId],
    assignedUserId: shared.users.salespersonA.id,
  });
  const salesManager = await apiAs('salesManagerA');
  const salesperson = await apiAs('salespersonA');
  const description = uniqueName('P6');

  await expect(await salesManager.put(`Lead/${id}`, { data: { description } })).toHaveStatus(200);
  for (const user of [salesManager, salesperson]) {
    expect(await readLead(user, id)).toMatchObject({
      description,
      assignedUserId: shared.users.salespersonA.id,
    });
    expect(await listedIds(user, [id])).toEqual([id]);
  }

  await expect(await salesManager.delete(`Lead/${id}`)).toHaveStatus(200);
  // Both could read the lead until now. 404 and not 403: the lead is gone, not out of reach.
  for (const user of [salesManager, salesperson]) {
    await expect(await user.get(`Lead/${id}`)).toHaveStatus(404);
    expect(await listedIds(user, [id])).toEqual([]);
  }
});
