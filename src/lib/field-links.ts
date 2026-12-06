/**
 * Detail pages turn a field into a link by giving it a `getHref` (DetailView
 * renders it as `<a>`). Where a shared FieldDef has none, this
 * adds one for a single page without changing the shared definition.
 *
 * Used so the pen pages link to each other from their Basics fields — the
 * pen's Family, and a unit's Pen — not only from the title rows.
 */

import type { AnyFieldDisplayDef } from '@thesevenpens/queriton';

export function withFieldHref<F extends Pick<AnyFieldDisplayDef, 'key'>>(
	fields: readonly F[],
	key: string,
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	getHref: (item: any) => string | null,
): F[] {
	return fields.map((f) => (f.key === key ? { ...f, getHref } : f));
}

/** The canonical detail URL for an EntityId, or null when there isn't one. */
export const entityHref = (entityId: string | undefined | null): string | null =>
	entityId ? `/entity/${entityId.toLowerCase()}` : null;
