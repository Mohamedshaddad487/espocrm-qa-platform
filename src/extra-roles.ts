import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { actionLevels, categoryActionLevels, categoryTypes, type Level } from './access-levels';
import { createRecord } from './api';
import { authDir } from './env';
import { randomSuffix } from './names';
import type { RoleDefinition } from './roles';
import { specialRoles, type SpecialRole } from './special-permissions';

// Roles that tests give to Users of their own. Each is created once per run, by the setup project.

type Data = RoleDefinition['data'];
const editor = { create: 'yes', read: 'all', edit: 'all' } as const;
const full = { ...editor, delete: 'all' } as const;
const change = { read: 'all', edit: 'all' } as const;
const readOnly = { read: 'all', edit: 'no' } as const;
const own = { read: 'own' } as const;
const all = { read: 'all' } as const;
const role = (data: Data): RoleDefinition => ({ data });
const levelActs = (acts: (typeof actionLevels)[keyof typeof actionLevels]) =>
  role({ Account: { create: 'yes', read: 'all', ...acts } });
const onCategories = (access: Exclude<Data[string], boolean>) =>
  role(Object.fromEntries(categoryTypes.map((type) => [type, access])));
const categoryReader = (read: Level) => onCategories({ create: 'no', read, edit: 'no', delete: 'no' });
const categoryActs = (acts: (typeof categoryActionLevels)[keyof typeof categoryActionLevels]) =>
  onCategories({ create: 'yes', read: 'all', ...acts });

/** Everything that the special permissions are about, so that only their levels differ. */
const special = (name: SpecialRole): RoleDefinition => ({
  ...specialRoles[name],
  data: {
    Account: { create: 'yes', read: 'all', edit: 'all', stream: 'all' },
    User: { read: 'all', edit: 'no' },
    Team: all,
    Meeting: all,
    Calendar: true,
    Activities: true,
  },
});

const definitions = {
  accountOwnRecords: role({ Account: { create: 'yes', read: 'own', edit: 'own', delete: 'own' } }),
  accountFull: role({ Account: full }),
  accountNoCreate: role({ Account: { ...full, create: 'no' } }),
  accountNoRead: role({ Account: { ...full, read: 'no' } }),
  accountNoEdit: role({ Account: { ...full, edit: 'no' } }),
  accountNoDelete: role({ Account: { ...full, delete: 'no' } }),
  accountEditor: role({ Account: editor }),
  accountReadOnly: role({ Account: readOnly }),
  accountEditsOwn: role({ Account: { read: 'all', edit: 'own' } }),
  accountChangesOwn: role({ Account: { create: 'yes', read: 'all', edit: 'own', delete: 'own' } }),
  accountCreatorOwn: role({ Account: { create: 'yes', read: 'own' } }),
  accountReader: role({ Account: all }),
  caseFull: role({ Case: full }),
  accountOwnReader: role({ Account: own }),
  contactFull: role({ Contact: full }),
  contactEditor: role({ Contact: editor }),
  contactChangesOwn: role({ Contact: { create: 'yes', read: 'all', edit: 'own', delete: 'own' } }),
  contactCreatorOwn: role({ Contact: { create: 'yes', read: 'own' } }),
  contactEditorAccountReader: role({ Contact: editor, Account: all }),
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
  meetingReader: role({ Meeting: all }),
  documentReader: role({ Document: all }),
  ownUser: role({ User: { read: 'own', edit: 'own' } }),
  accountTeamReader: role({ Account: { read: 'team' } }),
  accountUnreadable: role({ Account: { read: 'no' } }),
  levelActsA: levelActs(actionLevels.levelActsA),
  levelActsB: levelActs(actionLevels.levelActsB),
  levelActsC: levelActs(actionLevels.levelActsC),
  levelActsD: levelActs(actionLevels.levelActsD),
  categoryReadAll: categoryReader('all'),
  categoryReadTeam: categoryReader('team'),
  categoryReadNo: categoryReader('no'),
  categoryActsA: categoryActs(categoryActionLevels.categoryActsA),
  categoryActsB: categoryActs(categoryActionLevels.categoryActsB),
  categoryActsC: categoryActs(categoryActionLevels.categoryActsC),
  accountDisabled: role({ Account: false, Contact: all }),
  accountNotListed: role({ Contact: all }),
  accountAllActions: role({ Account: { ...full, stream: 'all' }, Contact: change }),
  /** Reads every account and edits none. Contacts are disabled. */
  mergeReads: role({ Account: { read: 'all', edit: 'no', delete: 'no' }, Contact: false }),
  /** Reads own accounts, and has the edit level all. */
  mergeEdits: role({ Account: { read: 'own', edit: 'all', delete: 'no' }, Contact: all }),
  ownUserReadOnly: role({ User: { read: 'own', edit: 'no' } }),
  userAndTeamReader: role({ User: { read: 'all', edit: 'own' }, Team: all }),
  accountAssignsNobody: { assignmentPermission: 'no', data: { Account: editor, Team: all } },
  accountAssignsAnyone: { assignmentPermission: 'all', data: { Account: editor, Team: all } },
  /** Like the one before, but the teams of an account cannot be changed. */
  accountTeamsLocked: {
    assignmentPermission: 'all',
    data: { Account: editor, Team: all },
    fieldData: { Account: { teams: { read: 'yes', edit: 'no' } } },
  },
  specialA: special('specialA'),
  specialB: special('specialB'),
  specialC: special('specialC'),
  specialD: special('specialD'),
  assignsTeam: special('assignsTeam'),
  assignsNoOne: special('assignsNoOne'),
  assignsNotSet: special('assignsNotSet'),
} satisfies Record<string, RoleDefinition>;

export type ExtraRole = keyof typeof definitions;

const rolesFile = path.join(authDir, 'extra-roles.json');

/** For the setup project: creates every role and saves the IDs. */
export async function createExtraRoles(admin: APIRequestContext): Promise<void> {
  const run = randomSuffix();
  const ids: Record<string, string> = {};
  for (const [name, definition] of Object.entries(definitions)) {
    ids[name] = (await createRecord(admin, 'Role', { name: `${name} ${run}`, ...definition })).id;
  }
  mkdirSync(authDir, { recursive: true });
  writeFileSync(rolesFile, JSON.stringify(ids, null, 2));
}

/** The ID of a role, as created by the last run of the setup project. */
export function extraRoleId(name: ExtraRole): string {
  let ids: Partial<Record<ExtraRole, string>> = {};
  try {
    ids = JSON.parse(readFileSync(rolesFile, 'utf8')) as typeof ids;
  } catch {
    // Reported below.
  }
  const id = ids[name];
  if (!id) throw new Error(`There is no ID for the role "${name}" in ${path.basename(rolesFile)}. Run the setup project first.`);
  return id;
}
