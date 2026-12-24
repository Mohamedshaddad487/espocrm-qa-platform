import { defineConfig, devices } from '@playwright/test';
import { env } from './src/env';

const isCI = Boolean(process.env.CI);

export default defineConfig({
  fullyParallel: true,
  forbidOnly: isCI,
  // Not a command line option: with one, Playwright still runs every test of a project that
  // another project depends on.
  grepInvert: env.withMail ? undefined : /@mail/,
  retries: isCI ? 1 : 0,
  reporter: isCI
    ? [
        ['list'],
        ['github'],
        ['html', { open: 'never' }],
        // For scripts/all-tests-ran.mjs.
        ['json', { outputFile: 'test-results/results.json' }],
      ]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: env.baseURL,
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    timezoneId: 'UTC',
    screenshot: 'only-on-failure',
    trace: isCI ? 'retain-on-first-failure' : 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testDir: 'tests/setup', testMatch: '**/*.setup.ts' },
    { name: 'api', testDir: 'tests/api', dependencies: ['setup'] },
    { name: 'ui', testDir: 'tests/ui', dependencies: ['setup'] },
    { name: 'hybrid', testDir: 'tests/hybrid', dependencies: ['setup'] },
    // Needs no EspoCRM, so it does not wait for setup.
    { name: 'docs', testDir: 'tests/docs' },
    // Tests that change a system-wide setting: after all others, and one at a time in any run.
    // `--workers` does not override the limit of a project. See docs/test-plan.md.
    { name: 'settings', testDir: 'tests/settings', dependencies: ['api', 'ui', 'hybrid'], workers: 1 },
  ],
});
