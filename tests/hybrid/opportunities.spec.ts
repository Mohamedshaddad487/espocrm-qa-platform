import { expect, test } from '../../src/fixtures';
import { OpportunityPage } from '../../src/pages/opportunity-page';
import { sessionFile } from '../../src/shared-state';

test.use({ storageState: sessionFile('salespersonA') });

test('O3: the probability follows the stage when a deal is closed and reopened', { tag: '@critical' }, async ({
  page,
  api,
  shared,
  createRecord,
}) => {
  // The stage, and so the probability, is a new one each time: a value left from any earlier step fails.
  const changes = [
    { step: 'move an open deal on', stage: 'Negotiation', probability: 80 },
    { step: 'close it as won', stage: 'Closed Won', probability: 100 },
    { step: 'reopen the won deal', stage: 'Proposal', probability: 50 },
    { step: 'close it as lost', stage: 'Closed Lost', probability: 0 },
    { step: 'reopen the lost deal', stage: 'Qualification', probability: 20 },
  ];
  const opportunityPage = new OpportunityPage(page);
  const opportunity = await createRecord('Opportunity', { assignedUserId: shared.users.salespersonA.id });
  expect(opportunity).toMatchObject({ stage: 'Prospecting', probability: 10 });

  await opportunityPage.goto(opportunity.id);
  for (const { step, stage, probability } of changes) {
    await test.step(`${step}: ${stage}, ${probability}%`, async () => {
      await opportunityPage.changeStage(stage);
      await expect(opportunityPage.savedMessage).toBeVisible();
      await expect(opportunityPage.field('stage')).toHaveText(stage);
      await expect(opportunityPage.field('probability')).toHaveText(String(probability));

      // The page also shows values that were not saved, so ask EspoCRM itself.
      const saved = await api.get(`Opportunity/${opportunity.id}`);
      await expect(saved).toHaveStatus(200);
      expect(await saved.json()).toMatchObject({ stage, probability });
    });
  }
});
