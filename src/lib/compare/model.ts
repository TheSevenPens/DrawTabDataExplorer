/**
 * The comparison model behind /compare (#373).
 *
 * A comparison is a list of **columns** of one kind (tablets or pens). Each
 * column is one member reference: a single model, a family (kept live — its
 * members come from the data at render time) or, for pens, an inventory
 * unit. Nothing is resolved here; resolve.ts turns a column into concrete
 * records. (Columns used to be able to hold an ad-hoc group of refs; that is
 * gone for now, and saved groups are split on load — see parseComparison.)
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

export interface CompareColumn {
	id: string;
	/** Always exactly one ref; an array so stored comparisons keep their shape. */
	refs: MemberRef[];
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

/**
 * Read a stored comparison defensively: anything malformed becomes an empty
 * comparison of the requested kind rather than a crash on load.
 *
 * Comparisons saved while columns could be groups may hold several refs in
 * one column (and a group name). Each ref becomes a column of its own, in
 * order, keeping each ref's first occurrence and stopping at MAX_COLUMNS;
 * group names are dropped.
 */
export function parseComparison(raw: unknown, kind: CompareKind): Comparison {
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
