type Level = 'all' | 'team' | 'own' | 'no';

interface ScopeAccess {
  create?: 'yes' | 'no';
  read: Level;
  edit?: Level;
  delete?: Level;
  stream?: Level;
}

export interface RoleDefinition {
  assignmentPermission: Level;
  data: Record<string, ScopeAccess>;
}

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

/** For the API User that prepares test records. It is never the subject of a permission test. */
export const apiUserRole: RoleDefinition = {
  assignmentPermission: 'all',
  data: {
    ...onSalesRecords({ create: 'yes', read: 'all', edit: 'all', delete: 'all', stream: 'all' }),
    // Needed to assign records to any User and to put them in any team.
    User: { read: 'all', edit: 'no' },
    Team: { read: 'all' },
  },
};
