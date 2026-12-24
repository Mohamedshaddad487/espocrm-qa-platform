import { randomBytes, randomInt } from 'node:crypto';

export function randomSuffix(): string {
  return randomBytes(4).toString('hex');
}

/** A valid phone number that no other test uses: EspoCRM shares a number, with its type, between records. */
export function uniquePhoneNumber(): string {
  return `+1201${randomInt(2_000_000, 10_000_000)}`;
}
