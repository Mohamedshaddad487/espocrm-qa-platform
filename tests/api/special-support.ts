import { createRecord } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { extraRoleId } from '../../src/extra-roles';
import { test as base } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import type { SpecialRole, Target } from '../../src/special-permissions';
import type { Actor } from './rest-support';

export interface Scene {
  ownTeamId: string;
  otherTeamId: string;
  /** A new User of the own team with this role. */
  actAs: (role: SpecialRole) => Promise<Actor>;
  /** Whom the actor acts on. See `Target`. */
  user: (target: Target, actor: Actor) => TestUser;
  userId: (target: Target, actor: Actor) => string;
  /** The start of the name and of the user name of `mate`, `both` and `other`, so that one search finds all. */
  tag: string;
}

/** Two teams of its own for each test, with one User for each kind of target. */
export const test = base.extend<{ scene: Scene }>({
  scene: async ({ admin, createUser, apiAs }, use) => {
    const createTeam = async () => (await createRecord(admin, 'Team', { name: `Team ${randomSuffix()}` })).id;
    const ownTeamId = await createTeam();
    const otherTeamId = await createTeam();
    const tag = `s${randomSuffix()}`;
    // They can see the stream of accounts, so EspoCRM notifies them when they are mentioned on one.
    const member = (target: Target, teamsIds: string[]) =>
      createUser({
        rolesIds: [extraRoleId('accountStreamReader')],
        teamsIds,
        userName: `${tag}.${target}`,
        lastName: `${tag} ${target}`,
      });
    const others = {
      mate: await member('mate', [ownTeamId]),
      both: await member('both', [ownTeamId, otherTeamId]),
      other: await member('other', [otherTeamId]),
    };
    const user = (target: Target, actor: Actor) => (target === 'self' ? actor.user : others[target]);

    await use({
      tag,
      ownTeamId,
      otherTeamId,
      actAs: async (role) => {
        const actor = await createUser({ rolesIds: [extraRoleId(role)], teamsIds: [ownTeamId] });
        return { user: actor, api: await apiAs(actor) };
      },
      user,
      userId: (target, actor) => user(target, actor).id,
    });
  },
});
