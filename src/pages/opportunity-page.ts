import type { Page } from '@playwright/test';
import { RecordPage } from './record-page';

/** The page of a saved opportunity and its form, which **Edit** opens in the same place. */
export class OpportunityPage extends RecordPage<'stage'> {
  constructor(page: Page) {
    super(page, 'Opportunity', { stage: 'choice' });
  }

  /** Opens the form, chooses the stage and saves. The probability is left to EspoCRM. */
  async changeStage(stage: string): Promise<void> {
    await this.editButton.click();
    await this.fillForm({ stage });
    await this.saveButton.click();
  }
}
