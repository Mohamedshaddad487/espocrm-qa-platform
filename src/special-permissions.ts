// The special permissions of the roles for ROLE-12 to ROLE-17. The roles in src/extra-roles.ts take
// their levels from here, and so do the expected answers of the tests.

export type PermissionLevel = 'all' | 'team' | 'no' | 'not-set';

export const permissionLevels: readonly PermissionLevel[] = ['all', 'team', 'no', 'not-set'];

/**
 * Whom a permission is used on. `mate`: in the team of the User. `both`: in that team and in another.
 * `other`: in another team only.
 */
export type Target = 'self' | 'mate' | 'both' | 'other';

export const targets: readonly Target[] = ['self', 'mate', 'both', 'other'];

export function permits(level: PermissionLevel, target: Target): boolean {
  if (target === 'self' || level === 'all') return true;
  return level === 'team' && target !== 'other';
}

type Permission = 'assignment' | 'message' | 'user' | 'mention' | 'userCalendar';
type Permissions = Record<`${Permission}Permission`, PermissionLevel>;

const set = (
  assignment: PermissionLevel,
  message: PermissionLevel,
  user: PermissionLevel,
  mention: PermissionLevel,
  userCalendar: PermissionLevel,
): Permissions => ({
  assignmentPermission: assignment,
  messagePermission: message,
  userPermission: user,
  mentionPermission: mention,
  userCalendarPermission: userCalendar,
});

export const specialRoles = {
  // Message, user, mention and calendar have each level once, and no two of them are the same in all
  // four roles, so that one permission cannot pass with the level of another.
  specialA: set('all', 'all', 'team', 'no', 'not-set'),
  specialB: set('all', 'team', 'no', 'not-set', 'all'),
  specialC: set('all', 'no', 'not-set', 'all', 'team'),
  specialD: set('all', 'not-set', 'all', 'team', 'no'),
  // For the other levels of the assignment permission.
  assignsTeam: set('team', 'all', 'all', 'all', 'all'),
  assignsNoOne: set('no', 'all', 'all', 'all', 'all'),
  assignsNotSet: set('not-set', 'all', 'all', 'all', 'all'),
} as const satisfies Record<string, Permissions>;

export type SpecialRole = keyof typeof specialRoles;

const lettered = ['specialA', 'specialB', 'specialC', 'specialD'] as const;

/** For each level of a permission, the role that has it. */
export function rolesByLevel(permission: Permission): { level: PermissionLevel; role: SpecialRole }[] {
  const key = `${permission}Permission` as const;
  if (permission === 'assignment') {
    const roles = ['specialA', 'assignsTeam', 'assignsNoOne', 'assignsNotSet'] as const;
    return roles.map((role) => ({ level: specialRoles[role][key], role }));
  }
  return permissionLevels.map((level) => ({ level, role: lettered.find((role) => specialRoles[role][key] === level)! }));
}
