import type { PermissionLevel } from './special-permissions';

type Level = 'all' | 'team' | 'own' | 'no';

interface ScopeAccess {
  create?: 'yes' | 'no';
  read: Level;
  edit?: Level;
  delete?: Level;
  stream?: Level;
}

export interface RoleDefinition {
  assignmentPermission?: PermissionLevel;
  userPermission?: PermissionLevel;
  messagePermission?: PermissionLevel;
  mentionPermission?: PermissionLevel;
  userCalendarPermission?: PermissionLevel;
  /** Access per entity type. Areas without levels, such as Import, are only on or off. */
  data: Record<string, ScopeAccess | boolean>;
  /** Access to single fields. A field that is not listed follows its entity type. */
  fieldData?: Record<string, Record<string, { read: 'yes' | 'no'; edit: 'yes' | 'no' }>>;
}

type PortalLevel = 'all' | 'account' | 'contact' | 'own' | 'no';

/** Access per entity type, for a portal role. */
export type PortalAccess = Record<
  string,
  Partial<Record<'read' | 'edit' | 'delete' | 'stream', PortalLevel>> & { create?: 'yes' | 'no' }
>;

function onSalesRecords(access: ScopeAccess): Record<string, ScopeAccess> {
  return { Lead: access, Opportunity: access, Account: access, Contact: access };
}

export const salespersonRole: RoleDefinition = {
  assignmentPermission: 'no',
  data: onSalesRecords({ create: 'yes', read: 'team', edit: 'own', delete: 'no', stream: 'team' }),
};

export const salesManagerRole: RoleDefinition = {
  assignmentPermission: 'team',
  data: {
    ...onSalesRecords({ create: 'yes', read: 'team', edit: 'team', delete: 'team', stream: 'team' }),
    // EspoCRM refuses an assignment to a User that the assigner cannot read.
    User: { read: 'team', edit: 'no' },
  },
};

/** For Users with an Email Account of their own. See `createMailUser` in src/fixtures.ts. */
export const mailUserRole: RoleDefinition = {
  data: { Email: { create: 'yes', read: 'own', edit: 'own' }, EmailAccountScope: true },
};

const fullAccess: ScopeAccess = { create: 'yes', read: 'all', edit: 'all', delete: 'all' };

/** Every entity type that the `createRecord` fixture is tested with. Add new ones here. */
export const recordTypes = [
  'Lead',
  'Opportunity',
  'Account',
  'Contact',
  'Case',
  'Task',
  'Meeting',
  'Call',
  'Email',
  'EmailTemplate',
  'Campaign',
  'TargetList',
  'KnowledgeBaseArticle',
  'Document',
] as const;

/** For the API User that prepares test records. It is never the subject of a permission test. */
export const apiUserRole: RoleDefinition = {
  assignmentPermission: 'all',
  data: {
    ...Object.fromEntries(recordTypes.map((type) => [type, fullAccess])),
    ...onSalesRecords({ ...fullAccess, stream: 'all' }),
    // Needed to assign records to any User and to put them in any team.
    User: { read: 'all', edit: 'no' },
    Team: { read: 'all' },
    // Without it, EspoCRM accepts only the User's own address as the sender of an email record.
    Import: true,
  },
};
