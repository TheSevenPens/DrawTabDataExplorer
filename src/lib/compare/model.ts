/**
 * The comparison model behind /compare (#373).
 *
 * A comparison is a list of **columns** of one kind (tablets or pens). Each
 * column is one member reference: a single model, a family (kept live — its
 * members come from the data at render time) or, for pens, an inventory
 * unit. Nothing is resolved here; resolve.ts turns a column into concrete
 * records.
 *
 * **Custom groups** (pens): a second, separately stored comparison whose
 * columns are named groups — each holds any number of model and family refs
 * and is treated downstream as one column, like a family. Its operations are
 * createGroup / renameGroup / addRefsToColumn / removeRefFromColumn. In the
 * normal comparison a column is still exactly one ref, and a stored
 * multi-ref column is split on load (see parseComparison).
 *
 * All operations are pure: they take a Comparison and return a new one, so
 * the Svelte store reassigns (see CLAUDE.md on reactive state) and the logic
 * is testable without a DOM.
 *
 * **A ref appears at most once.** Adding one that's already present is a
 * no-op. Overlap through different refs stays allowed on purpose — a pen
 * beside its own family, a unit beside its pen — and resolve.ts's
 * findOverlaps reports it.
 */

export type CompareKind = 'tablets' | 'pens';

/** Most columns one comparison holds — also the chart palette's identity slots. */
export const MAX_COLUMNS = 8;

export type MemberType = 'model' | 'family' | 'unit';

export interface MemberRef {
	type: MemberType;
	/** Model / family EntityId, or an inventory unit's InventoryId. Stored lowercase. */
	id: string;
}

/** The two working comparisons a kind can have: one column per pick, or named groups. */
export type CompareMode = 'refs' | 'groups';

export interface CompareColumn {
	id: string;
	/** Exactly one ref in the normal comparison; any number in a custom group. */
	refs: MemberRef[];
	/** A custom group's name. Present exactly on group columns. */
	name?: string;
	/** Model EntityIds (lowercase) dropped from this column's family. */
	excluded: string[];
}

export interface Comparison {
	kind: CompareKind;
	columns: CompareColumn[];
	/** Monotonic counter for column ids. */
	seq: number;
}

export function emptyComparison(kind: CompareKind): Comparison {
	return { kind, columns: [], seq: 0 };
}

export const refKey = (r: MemberRef) => `${r.type}:${r.id.toLowerCase()}`;

const normalize = (r: MemberRef): MemberRef => ({ type: r.type, id: r.id.toLowerCase() });

export function isFull(c: Comparison): boolean {
	return c.columns.length >= MAX_COLUMNS;
}

/** The column that holds `ref`, if any. */
export function holderOf(c: Comparison, ref: MemberRef): CompareColumn | undefined {
	const key = refKey(ref);
	return c.columns.find((col) => col.refs.some((r) => refKey(r) === key));
}

/** Add a reference as a column of its own: a no-op if it's already there, refused past MAX_COLUMNS. */
export function addRef(c: Comparison, ref: MemberRef): Comparison {
	if (holderOf(c, ref) || isFull(c)) return c;
	const seq = c.seq + 1;
	const col: CompareColumn = { id: `c${seq}`, refs: [normalize(ref)], excluded: [] };
	return { ...c, seq, columns: [...c.columns, col] };
}

/** Add several refs, each as its own column, stopping at MAX_COLUMNS. */
export function addRefs(c: Comparison, refs: readonly MemberRef[]): Comparison {
	return refs.reduce((acc, r) => addRef(acc, r), c);
}

export function removeColumn(c: Comparison, columnId: string): Comparison {
	return { ...c, columns: c.columns.filter((col) => col.id !== columnId) };
}

/**
 * Move a column to position `toIndex` (clamped), shifting the others — the
 * rail's card reorder. Column order is display order everywhere: matrix,
 * colours, charts.
 */
export function moveColumn(c: Comparison, columnId: string, toIndex: number): Comparison {
	const from = c.columns.findIndex((col) => col.id === columnId);
	if (from === -1) return c;
	const to = Math.max(0, Math.min(c.columns.length - 1, toIndex));
	if (to === from) return c;
	const columns = [...c.columns];
	const [col] = columns.splice(from, 1);
	columns.splice(to, 0, col);
	return { ...c, columns };
}

/** Drop (or restore) one family member from a column. */
export function toggleExcluded(c: Comparison, columnId: string, modelId: string): Comparison {
	const id = modelId.toLowerCase();
	return {
		...c,
		columns: c.columns.map((col) =>
			col.id !== columnId
				? col
				: {
						...col,
						excluded: col.excluded.includes(id)
							? col.excluded.filter((e) => e !== id)
							: [...col.excluded, id],
					},
		),
	};
}

// --- custom groups ---

// "Untitled", so a default name reads as a placeholder to replace. Names
// saved under the old "Group N" default are left as they are.
const GROUP_NAME = /^Untitled group (\d+)$/;

/** "Untitled group N" with the smallest N no other column uses. */
export function defaultGroupName(c: Comparison, exceptId?: string): string {
	const used = new Set(
		c.columns
			.filter((col) => col.id !== exceptId)
			.map((col) => Number(GROUP_NAME.exec(col.name ?? '')?.[1]))
			.filter((n) => n > 0),
	);
	let n = 1;
	while (used.has(n)) n++;
	return `Untitled group ${n}`;
}

/** Append an empty, named group column; refused past MAX_COLUMNS. */
export function createGroup(c: Comparison, name?: string): Comparison {
	if (isFull(c)) return c;
	const seq = c.seq + 1;
	const col: CompareColumn = {
		id: `c${seq}`,
		name: name?.trim() || defaultGroupName(c),
		refs: [],
		excluded: [],
	};
	return { ...c, seq, columns: [...c.columns, col] };
}

/** Rename a group; a blank name falls back to the default "Untitled group N". */
export function renameGroup(c: Comparison, columnId: string, name: string): Comparison {
	const next = name.trim() || defaultGroupName(c, columnId);
	return {
		...c,
		columns: c.columns.map((col) => (col.id === columnId ? { ...col, name: next } : col)),
	};
}

/** Add refs to one column, in order, skipping any ref already held by any column. */
export function addRefsToColumn(
	c: Comparison,
	columnId: string,
	refs: readonly MemberRef[],
): Comparison {
	if (!c.columns.some((col) => col.id === columnId)) return c;
	return refs.reduce((acc, ref) => {
		if (holderOf(acc, ref)) return acc;
		return {
			...acc,
			columns: acc.columns.map((col) =>
				col.id === columnId ? { ...col, refs: [...col.refs, normalize(ref)] } : col,
			),
		};
	}, c);
}

/**
 * Take one ref out of a column. When the column has no family left, its
 * excluded-member list goes too, so re-adding a family starts complete.
 */
export function removeRefFromColumn(c: Comparison, columnId: string, ref: MemberRef): Comparison {
	const key = refKey(ref);
	return {
		...c,
		columns: c.columns.map((col) => {
			if (col.id !== columnId) return col;
			const refs = col.refs.filter((r) => refKey(r) !== key);
			const excluded = refs.some((r) => r.type === 'family') ? col.excluded : [];
			return { ...col, refs, excluded };
		}),
	};
}

/**
 * Read a stored comparison defensively: anything malformed becomes an empty
 * comparison of the requested kind rather than a crash on load.
 *
 * In the normal comparison ('refs'), a column holding several refs (saved
 * while columns could be groups) becomes one column per ref, in order,
 * keeping each ref's first occurrence and stopping at MAX_COLUMNS; names are
 * dropped. In the custom-groups comparison ('groups') a column keeps all its
 * refs (each ref's first occurrence across the comparison) and its name —
 * a column saved without one gets the default "Untitled group N".
 */
export function parseComparison(
	raw: unknown,
	kind: CompareKind,
	mode: CompareMode = 'refs',
): Comparison {
	if (!raw || typeof raw !== 'object') return emptyComparison(kind);
	const r = raw as Partial<Comparison>;
	if (r.kind !== kind || !Array.isArray(r.columns)) return emptyComparison(kind);
	const seen = new Set<string>();
	const columns: CompareColumn[] = [];
	for (const col of r.columns) {
		if (
			!col ||
			typeof col.id !== 'string' ||
			!Array.isArray(col.refs) ||
			!col.refs.every(
				(x) =>
					x &&
					typeof x.id === 'string' &&
					(x.type === 'model' || x.type === 'family' || x.type === 'unit'),
			)
		)
			continue;
		const excluded = Array.isArray(col.excluded)
			? col.excluded.filter((e) => typeof e === 'string')
			: [];
		if (mode === 'groups') {
			if (columns.length >= MAX_COLUMNS) continue;
			const refs = col.refs.map(normalize).filter((ref) => {
				const key = refKey(ref);
				if (seen.has(key)) return false;
				seen.add(key);
				return true;
			});
			const name = typeof col.name === 'string' ? col.name.trim() : '';
			const partial: Comparison = { kind, columns, seq: 0 };
			columns.push({
				id: col.id,
				name: name || defaultGroupName(partial),
				refs,
				excluded: refs.some((ref) => ref.type === 'family') ? excluded : [],
			});
			continue;
		}
		col.refs.map(normalize).forEach((ref, i) => {
			const key = refKey(ref);
			if (seen.has(key) || columns.length >= MAX_COLUMNS) return;
			seen.add(key);
			columns.push({
				id: i === 0 ? col.id : `${col.id}-${i}`,
				refs: [ref],
				excluded: ref.type === 'family' ? excluded : [],
			});
		});
	}
	return {
		kind,
		columns,
		seq: typeof r.seq === 'number' ? r.seq : columns.length,
	};
}
