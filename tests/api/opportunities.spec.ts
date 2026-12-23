import { validationFailure, type EspoRecord } from '../../src/api';
import { expect, test } from '../../src/fixtures';

test('O1: a new opportunity starts as Prospecting with 10%', { tag: '@smoke' }, async ({ api, uniqueName }) => {
  // No stage and no probability: both must come from EspoCRM.
  const data = { name: uniqueName('O1'), amount: 12500, closeDate: '2030-01-31' };

  const created = await api.post('Opportunity', { data });
  await expect(created).toHaveStatus(200);
  const { id } = (await created.json()) as EspoRecord;

  const saved = await api.get(`Opportunity/${id}`);
  await expect(saved).toHaveStatus(200);
  expect(await saved.json()).toMatchObject({ ...data, stage: 'Prospecting', probability: 10 });
});

test.describe('O2: each stage sets its default probability', { tag: '@critical' }, () => {
  const stages = [
    { stage: 'Prospecting', probability: 10, previousStage: 'Closed Lost' },
    { stage: 'Qualification', probability: 20, previousStage: 'Prospecting' },
    { stage: 'Proposal', probability: 50, previousStage: 'Qualification' },
    { stage: 'Negotiation', probability: 80, previousStage: 'Proposal' },
    { stage: 'Closed Won', probability: 100, previousStage: 'Negotiation' },
    { stage: 'Closed Lost', probability: 0, previousStage: 'Closed Won' },
  ];

  for (const { stage, probability, previousStage } of stages) {
    test(`O2: created as ${stage}: ${probability}%`, async ({ createRecord }) => {
      // `createRecord` sends no probability and returns the saved record.
      expect(await createRecord('Opportunity', { stage })).toMatchObject({ stage, probability });
    });

    test(`O2: changed from ${previousStage} to ${stage}: ${probability}%`, async ({ api, createRecord }) => {
      const { id } = await createRecord('Opportunity', { stage: previousStage });

      await expect(await api.put(`Opportunity/${id}`, { data: { stage } })).toHaveStatus(200);

      const saved = await api.get(`Opportunity/${id}`);
      await expect(saved).toHaveStatus(200);
      expect(await saved.json()).toMatchObject({ stage, probability });
    });
  }
});

test.describe('O4: the probability is limited to 0 to 100', () => {
  // The default of this stage is 50, so a probability that EspoCRM ignored would be noticed.
  const stage = 'Proposal';

  for (const probability of [0, 100]) {
    test(`O4: ${probability} is saved`, async ({ createRecord }) => {
      expect(await createRecord('Opportunity', { stage, probability })).toMatchObject({ stage, probability });
    });
  }

  for (const { probability, brokenRule } of [
    { probability: -1, brokenRule: 'min' },
    { probability: 101, brokenRule: 'max' },
  ]) {
    test(`O4: ${probability} is refused`, async ({ api, uniqueName }) => {
      const data = { name: uniqueName('O4'), amount: 1000, closeDate: '2030-01-31', stage, probability };

      const refused = await api.post('Opportunity', { data });
      await expect(refused).toHaveStatus(400);
      expect(await refused.json()).toMatchObject(validationFailure('probability', brokenRule));
    });
  }
});
