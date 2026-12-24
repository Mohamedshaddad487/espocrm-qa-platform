import { readFileSync } from 'node:fs';
import path from 'node:path';
import { authDir } from '../../src/env';
import type { RoleDefinition } from '../../src/roles';

/** Where `tests/setup/api-roles.setup.ts` saves the ID of each role. */
export const apiRolesFile = path.join(authDir, 'api-roles.json');

type Data = RoleDefinition['data'];
const editor = { create: 'yes', read: 'all', edit: 'all' } as const;
const full = { ...editor, delete: 'all' } as const;
const change = { read: 'all', edit: 'all' } as const;
const readOnly = { read: 'all', edit: 'no' } as const;
const own = { read: 'own' } as const;
const all = { read: 'all' } as const;
const role = (data: Data): RoleDefinition => ({ data });

/** The roles of the API record tests. Each is created once per run and given to new Users. */
export const apiRoles = {
  accountOwnRecords: role({ Account: { create: 'yes', read: 'own', edit: 'own', delete: 'own' } }),
  accountFull: role({ Account: full }),
  accountNoCreate: role({ Account: { ...full, create: 'no' } }),
  accountNoRead: role({ Account: { ...full, read: 'no' } }),
  accountNoEdit: role({ Account: { ...full, edit: 'no' } }),
  accountNoDelete: role({ Account: { ...full, delete: 'no' } }),
  accountEditor: role({ Account: editor }),
  accountReadOnly: role({ Account: readOnly }),
  accountEditsOwn: role({ Account: { read: 'all', edit: 'own' } }),
  accountCreatorOwn: role({ Account: { create: 'yes', read: 'own' } }),
  accountReader: role({ Account: all }),
  accountOwnReader: role({ Account: own }),
  accountAndContactReader: role({ Account: all, Contact: all }),
  /** The website can be read but not changed, and the SIC code is hidden. */
  restrictedFields: {
    data: { Account: editor },
    fieldData: { Account: { website: { read: 'yes', edit: 'no' }, sicCode: { read: 'no', edit: 'no' } } },
  },
  noSicCode: { data: { Account: editor }, fieldData: { Account: { sicCode: { read: 'no', edit: 'no' } } } },
  linker: role({ Account: change, Contact: change, Opportunity: change }),
  noAccountEdit: role({ Account: readOnly, Contact: change }),
  noContactEdit: role({ Account: change, Contact: readOnly }),
  listLinker: role({ TargetList: editor, Contact: change }),
  listReader: role({ TargetList: change, Contact: all }),
  ownListLinker: role({ TargetList: { create: 'yes', read: 'own', edit: 'own' }, Contact: own }),
  ownListEditor: role({ TargetList: { read: 'all', edit: 'own' }, Contact: change }),
  opportunityAndAccountEditor: role({ Opportunity: editor, Account: editor }),
  accountReadContactCreate: role({ Account: readOnly, Contact: { create: 'yes', read: 'all' } }),
  leadAndAccountEditor: role({ Account: editor, Lead: editor }),
  versionedTypes: role({
    Account: editor,
    Opportunity: editor,
    Case: editor,
    Task: editor,
    KnowledgeBaseArticle: editor,
    EmailTemplate: editor,
  }),
  emailReader: role({ Email: all }),
  ownDocuments: role({ Document: { create: 'yes', read: 'own', edit: 'own' } }),
  allDocumentsAndArticles: role({ Document: editor, KnowledgeBaseArticle: editor }),
  accountStream: role({ Account: { read: 'own', edit: 'own', stream: 'own' } }),
  accountStreamReader: role({ Account: { read: 'all', stream: 'all' } }),
  documentReader: role({ Document: all }),
  ownUser: role({ User: { read: 'own', edit: 'own' } }),
} satisfies Record<string, RoleDefinition>;

export type ApiRole = keyof typeof apiRoles;

export function loadRoleIds(): Record<ApiRole, string> {
  return JSON.parse(readFileSync(apiRolesFile, 'utf8')) as Record<ApiRole, string>;
}
