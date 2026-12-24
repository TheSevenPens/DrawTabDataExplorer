/**
 * What the Compare add picker can offer (#373): models, families and, for pens,
 * inventory units — searched the same way the pickers search (compileSearch:
 * the drawn label plus separator-insensitive IDs), and annotated with where
 * each one already sits in the comparison.
 */

import { compileSearch } from '$lib/search-match.js';
import { releasedSince } from './recency';
import type { MemberRef, MemberType } from './model';
import { refKey } from './model';
import type { ResolvedColumn } from './resolve';

export interface Candidate {
	ref: MemberRef;
	/** Brand code (`WACOM`, `XPPEN`) — the picker's Brand filter. */
	brand: string;
	/** Release dates ("YYYY", "YYYY-MM" or "YYYY-MM-DD") for the Released
	 * filter: a model's own, a family's members', a unit's model's. */
	releases: string[];
	/** "family · 3 tablets", "pen", "unit" … */
	kindLabel: string;
	label: string;
	/** Dimmed text after the label, e.g. a model id. */
	detail?: string;
	/** Model EntityId (lowercase) — a model or unit candidate's model, for presence. */
	modelId?: string;
	/** A unit's page id (`/pens/inventory/<id>`); models and families link by EntityId. */
	unitPageId?: string;
	/** Strings the search matches besides the label: ids, alternate names. */
	searchTexts: string[];
}

const KIND_ORDER: Record<MemberRef['type'], number> = { family: 0, model: 1, unit: 2 };

/** Families first, then models, then units; alphabetical within each. */
export function sortCandidates(candidates: readonly Candidate[]): Candidate[] {
	return [...candidates].sort(
		(a, b) =>
			KIND_ORDER[a.ref.type] - KIND_ORDER[b.ref.type] ||
			a.label.localeCompare(b.label, undefined, { numeric: true }),
	);
}

export interface CandidateFilter {
	/** Only these refKeys (the Flagged and Selected views). */
	only?: ReadonlySet<string>;
	/** Only this brand code. */
	brand?: string;
	/** Only these kinds of ref (the Kind filter). */
	types?: ReadonlySet<MemberType>;
	/** Only items released on or after this ISO day (see recency.ts). */
	since?: string;
}

/**
 * The picker's list: every candidate, narrowed by `query` (compileSearch —
 * the drawn label plus separator-insensitive ids) and by `filter`. An empty
 * query and filter keep everything; order is the input's (sort once with
 * sortCandidates).
 */
export function filterCandidates(
	candidates: readonly Candidate[],
	query: string,
	filter: CandidateFilter = {},
): Candidate[] {
	const search = compileSearch(query);
	const { only, brand, types, since } = filter;
	return candidates.filter((c) => {
		if (only && !only.has(refKey(c.ref))) return false;
		if (brand && c.brand !== brand) return false;
		if (types && !types.has(c.ref.type)) return false;
		if (since && !releasedSince(c.releases, since)) return false;
		if (!search) return true;
		const all = [c.label, c.detail ?? '', ...c.searchTexts];
		return search.exact(all.join(' ')) || all.some((t) => t && search.stripped(t));
	});
}

/** The brand codes present, ordered by the name they're shown as. */
export function candidateBrands(
	candidates: readonly Candidate[],
	name: (code: string) => string,
): string[] {
	return [...new Set(candidates.map((c) => c.brand))].sort((x, y) =>
		name(x).localeCompare(name(y)),
	);
}

/**
 * Select or unselect one refKey in the picker's multi-select. Selection order
 * is kept (it's the order the columns get added); a new selection is refused
 * once `limit` items are chosen — the free column slots.
 */
export function toggleSelected(selected: readonly string[], key: string, limit: number): string[] {
	if (selected.includes(key)) return selected.filter((k) => k !== key);
	return selected.length >= limit ? [...selected] : [...selected, key];
}

/** Add every one of `keys` not already selected, in order, up to `limit` in all. */
export function selectAll(
	selected: readonly string[],
	keys: readonly string[],
	limit: number,
): string[] {
	const out = [...selected];
	for (const k of keys) {
		if (out.length >= limit) break;
		if (!out.includes(k)) out.push(k);
	}
	return out;
}

/**
 * Where a candidate already is: the names of columns that hold it directly,
 * and of columns that reach its model through a family or another ref.
 * "in Mediums, and in Intuos Pro 2025 via its family".
 */
export function presenceOf<T>(
	c: Candidate,
	columns: readonly (Pick<ResolvedColumn<T>, 'name' | 'refs' | 'models'> & { id: string })[],
	modelId: (m: T) => string,
): string {
	const key = refKey(c.ref);
	const direct = columns
		.filter((col) => col.refs.some((r) => refKey(r.ref) === key))
		.map((c2) => c2.name);
	const via = c.modelId
		? columns
				.filter(
					(col) => !direct.includes(col.name) && col.models.some((m) => modelId(m) === c.modelId),
				)
				.map((c2) => c2.name)
		: [];
	if (direct.length === 0 && via.length === 0) return '';
	const parts = [];
	if (direct.length) parts.push(`in ${direct.join(', ')}`);
	if (via.length)
		parts.push(`${direct.length ? 'and ' : ''}in ${via.join(', ')} via another member`);
	return parts.join(', ');
}
