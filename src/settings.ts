import type { APIRequestContext } from '@playwright/test';
import { readJson } from './api';

export type Settings = Record<string, unknown>;

/**
 * In the answer of `GET Settings`, but not settings. EspoCRM writes the first group itself at any
 * time, for example in a background job, so comparing them would blame a test that did nothing.
 * It works out the second group from real settings, and writing them back would store them.
 */
const notSettings = [
  'microtime',
  'microtimeState',
  'cacheTimestamp',
  'appTimestamp',
  'version',
  'latestVersion',
  'latestExtensionVersions',

  'passwordRecoveryEnabled',
  'logoSrc',
  'loginView',
  'loginData',
];

/**
 * A new instance has no value for these, and EspoCRM refuses to empty them once they have one.
 * `setup` gives them a value that changes nothing, so that they can be restored too.
 */
export const neverEmptySettings = { lastViewedCount: 20, ldapAccountCanonicalForm: 'Dn' };

/** Reads every system-wide setting the administrator can see. EspoCRM never returns passwords. */
export async function readSettings(admin: APIRequestContext): Promise<Settings> {
  const settings = await readJson<Settings>(await admin.get('Settings'));
  for (const name of notSettings) delete settings[name];
  return settings;
}

/** Names of the settings that differ. A setting without a value may be null or missing. */
export function changedSettings(before: Settings, after: Settings): string[] {
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...names].filter(
    (name) => JSON.stringify(before[name] ?? null) !== JSON.stringify(after[name] ?? null),
  );
}

/** Puts back every setting that differs from `original`, and throws if one is still different. */
export async function restoreSettings(admin: APIRequestContext, original: Settings): Promise<void> {
  const changed = changedSettings(original, await readSettings(admin));
  if (changed.length === 0) return;

  const data = Object.fromEntries(changed.map((name) => [name, original[name] ?? null]));
  await readJson(await admin.put('Settings', { data }));

  const left = changedSettings(original, await readSettings(admin));
  // Names only: a value could be private, and this message reaches the public CI log.
  if (left.length > 0) throw new Error(`These system-wide settings were not restored: ${left.join(', ')}.`);
}
