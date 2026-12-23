import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { authDir } from './env';

export const sharedUserKeys = ['salespersonA', 'salesManagerA', 'salespersonB'] as const;
export type SharedUserKey = (typeof sharedUserKeys)[number];

export interface SharedUser {
  id: string;
  userName: string;
  name: string;
  token: string;
}

/** What the setup project creates once per run and every test can rely on. */
export interface SharedState {
  teamAId: string;
  teamBId: string;
  apiKey: string;
  users: Record<SharedUserKey, SharedUser>;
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
