import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { TestUser } from './builders';
import { authDir } from './env';
import type { Settings } from './settings';

export const sharedUserKeys = ['salespersonA', 'salesManagerA', 'salespersonB'] as const;
export type SharedUserKey = (typeof sharedUserKeys)[number];

/** What the setup project creates once per run and every test can rely on. */
export interface SharedState {
  teamAId: string;
  teamBId: string;
  apiKey: string;
  /** One role for all Users of `createMailUser`. The Users themselves are not shared. */
  mailUserRoleId: string;
  /** The portal role of all portal Users without access. The Users themselves are not shared. */
  emptyPortalRoleId: string;
  users: Record<SharedUserKey, TestUser>;
  /** The system-wide settings at the start of the run. Every settings test ends with these values. */
  settings: Settings;
}

const stateFile = path.join(authDir, 'shared-state.json');

/** The saved browser session of a shared User, for `test.use({ storageState })`. */
export function sessionFile(user: SharedUserKey): string {
  return path.join(authDir, `${user}.json`);
}

export function saveSharedState(state: SharedState): void {
  mkdirSync(authDir, { recursive: true });
  writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

export function loadSharedState(): SharedState {
  return JSON.parse(readFileSync(stateFile, 'utf8')) as SharedState;
}
