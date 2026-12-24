import { randomBytes } from 'node:crypto';

export function randomSuffix(): string {
  return randomBytes(4).toString('hex');
}

/** A random password of this length, with capital and small letters, digits and a dash. */
export function newPassword(length = 16): string {
  const random = randomBytes(length).toString('hex');
  return `New-1${random}`.slice(0, length);
}
