// The safety allow-list. Every Gmail write goes through these checks (MailboxWriter, Phase 3).
// In the Gmail API, deleting, archiving, marking read and spamming are all label changes
// (TRASH, INBOX, UNREAD, SPAM), and a filter can forward. So the rule is simple:
// we may only add or remove labels that Labelwise itself created. Nothing else, ever.

export class ForbiddenAction extends Error {
  constructor(message: string) {
    super(`Labelwise refused: ${message}`);
    this.name = 'ForbiddenAction';
  }
}

/** Adding/removing labels on messages or threads. `own` = ids of labels Labelwise created. */
export function checkLabelChange(add: string[], remove: string[], own: ReadonlySet<string>): void {
  for (const id of [...add, ...remove]) {
    if (!own.has(id)) throw new ForbiddenAction(`label "${id}" is not a Labelwise label`);
  }
}

export interface FilterSpec {
  criteria: Record<string, unknown>;
  action: { addLabelIds?: string[]; removeLabelIds?: string[]; forward?: string };
}

/** A new Gmail filter may only add exactly one Labelwise label. No archive, no forward. */
export function checkFilter(filter: FilterSpec, own: ReadonlySet<string>): void {
  const { addLabelIds = [], removeLabelIds = [], forward } = filter.action;
  if (forward) throw new ForbiddenAction('filters must not forward mail');
  if (removeLabelIds.length) throw new ForbiddenAction('filters must not remove labels (that archives, marks read, etc.)');
  if (addLabelIds.length !== 1) throw new ForbiddenAction('a filter adds exactly one label');
  checkLabelChange(addLabelIds, [], own);
}

/** Undo may remove only label definitions and filters that Labelwise recorded creating.
 * Removing a label definition never deletes emails; they just lose that label. */
export function checkUndo(kind: 'label' | 'filter' | 'trigger', id: string, manifest: ReadonlySet<string>): void {
  if (!manifest.has(`${kind}:${id}`)) throw new ForbiddenAction(`${kind} "${id}" was not created by Labelwise`);
}
