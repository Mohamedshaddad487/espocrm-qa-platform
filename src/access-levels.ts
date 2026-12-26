// The decision table of access level by ownership, for the cases of ROLE-05 and ROLE-11. The roles in
// src/extra-roles.ts take their levels from here, and so do the expected answers of the tests.

export type Ownership = 'own' | 'team' | 'other';
export type Level = 'all' | 'team' | 'own' | 'no';

/**
 * Whether a level reaches a record. `own`: assigned to the User. `team`: assigned to someone else, in
 * a team of the User. `other`: assigned to someone else, in another team.
 */
export const reaches: Record<Level, Record<Ownership, boolean>> = {
  all: { own: true, team: true, other: true },
  team: { own: true, team: true, other: false },
  own: { own: true, team: false, other: false },
  no: { own: false, team: false, other: false },
};

export const levels = Object.keys(reaches) as Level[];

/**
 * The levels of the roles for edit, delete and stream. All of them read every record, so that only the
 * level of the action decides. Each action has each level once, and the three levels of a role differ,
 * so that one action cannot pass with the level of another.
 */
export const actionLevels = {
  levelActsA: { edit: 'all', delete: 'team', stream: 'own' },
  levelActsB: { edit: 'team', delete: 'own', stream: 'no' },
  levelActsC: { edit: 'own', delete: 'no', stream: 'all' },
  levelActsD: { edit: 'no', delete: 'all', stream: 'team' },
} as const satisfies Record<string, Record<'edit' | 'delete' | 'stream', Level>>;

/** Categories and folders have their own access levels, without `own`. */
export const categoryTypes = [
  'KnowledgeBaseCategory',
  'DocumentFolder',
  'TargetListCategory',
  'EmailTemplateCategory',
] as const;

export const categoryLevels = ['all', 'team', 'no'] as const satisfies readonly Level[];

/** As `actionLevels`, for categories and folders, which have no stream. */
export const categoryActionLevels = {
  categoryActsA: { edit: 'all', delete: 'team' },
  categoryActsB: { edit: 'team', delete: 'no' },
  categoryActsC: { edit: 'no', delete: 'all' },
} as const satisfies Record<string, Record<'edit' | 'delete', (typeof categoryLevels)[number]>>;
