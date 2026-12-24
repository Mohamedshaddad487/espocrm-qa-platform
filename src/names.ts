import { randomBytes, randomInt } from 'node:crypto';

export function randomSuffix(): string {
  return randomBytes(4).toString('hex');
}

/** A valid phone number that no other test uses: EspoCRM shares a number, with its type, between records. */
export function uniquePhoneNumber(): string {
  return `+1201${randomInt(2_000_000, 10_000_000)}`;
}

/** A random password of this length, with capital and small letters, digits and a dash. */
export function newPassword(length = 16): string {
  const random = randomBytes(length).toString('hex');
  return `New-1${random}`.slice(0, length);
}
