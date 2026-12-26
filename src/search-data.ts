import { randomInt } from 'node:crypto';

// Numbers for the search tests. Like `uniquePhoneNumber`, each is one that no other test uses.

/** A number with the code of Germany, a preferred country of a new instance. */
export const germanNumber = () => `+4930${randomInt(20_000_000, 100_000_000)}`;

/** A number with the code of the United Kingdom, which is not a preferred country. */
export const britishNumber = () => `+44207${randomInt(1_000_000, 10_000_000)}`;
