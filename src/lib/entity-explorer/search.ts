// Pure client-side row filters applied after the queriton pipeline in
// EntityExplorer: quick filters, the "owned only" toggle, and free-text
// search. Extracted so they're unit-testable without rendering Svelte
// (GitHub #219). Generic over the row type so callers keep their entity types.

import type { AnyFieldDisplayDef } from '@thesevenpens/queriton';
import { compileSearch } from '$lib/search-match.js';

/** Reads the separate values of a list-valued field (software Pricing,
 * stored joined as "ONE_TIME, SUBSCRIPTION"), keyed by field. */
export type ListValues<T> = Record<string, (row: T) => readonly string[]>;

/** Keep rows matching every active quick filter (field key → value).
 * A field in `listValues` matches when the row's list contains the value;
 * any other field compares its stored value exactly. Entries with an empty
 * value are ignored; unknown field keys pass through. */
export function applyQuickFilters<T>(
	rows: T[],
	quickFilters: Record<string, string>,
	fields: AnyFieldDisplayDef[],
	listValues: ListValues<T> = {},
): T[] {
	const active = Object.entries(quickFilters).filter(([, v]) => v !== '');
	if (active.length === 0) return rows;
	return rows.filter((row) =>
		active.every(([key, val]) => {
			const list = listValues[key];
			if (list) return list(row).includes(val);
			const fd = fields.find((f) => f.key === key);
			if (!fd) return true;
			return String(fd.getValue(row) ?? '') === val;
		}),
	);
}

/** One-click choice row (the apps list's platform buttons): keep rows whose
 * `valuesOf` includes `value`; an empty value keeps every row. */
export function applyChoiceFilter<T>(
	rows: T[],
	value: string,
	valuesOf: (row: T) => readonly string[],
): T[] {
	if (value === '') return rows;
	return rows.filter((row) => valuesOf(row).includes(value));
}

/**
 * Free-text search over rows. **What you see is what you search:** a row
 * matches when the query appears in the text a column actually draws, and
 * the stored value behind it is matched too so ids keep working.
 *
 * `displayText` resolves the rendered string for a row/field pair — pass
 * `cellText` from $lib/cell-text.ts, which is the same resolution
 * `ResultsTable` renders with. Omit it and only stored values are searched,
 * which is what every caller did before GitHub #324 and is why typing
 * "XP-Pen" on /tablets/models matched nothing while every row on screen said
 * "XP-Pen".
 *
 * Both strings are tested, not one or the other: the rendered text is what
 * the reader can see, and the raw value is what they may have pasted from a
 * URL or an id column. Case-insensitive substring; blank query is a no-op.
 *
 * `strippedCandidates` adds the separator-insensitive check for identity
 * fields (PTK1240 finds PTK-1240 — GitHub #327): return the single-value
 * candidates for a row/field, or null when the field isn't eligible. Pass
 * `strippedCandidates` from $lib/search-match.ts. The rules live there.
 */
export function applyTextSearch<T>(
	rows: T[],
	query: string,
	searchDefs: AnyFieldDisplayDef[],
	displayText?: (row: T, field: AnyFieldDisplayDef) => string,
	strippedCandidates?: (row: T, field: AnyFieldDisplayDef) => string[] | null,
): T[] {
	const search = compileSearch(query);
	if (!search) return rows;
	return rows.filter((row) =>
		searchDefs.some(
			(f) =>
				search.exact(f.getValue(row)) ||
				(displayText ? search.exact(displayText(row, f)) : false) ||
				(strippedCandidates?.(row, f) ?? []).some((c) => search.stripped(c)),
		),
	);
}
