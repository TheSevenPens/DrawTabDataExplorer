/**
 * The tablet Compare "Pens" tab: each column's included pens. A family or a
 * custom group pools the included pens of its member tablets (already minus
 * excluded members — `ResolvedColumn.models`), each pen once, in the order
 * first reached, with the tablets that include it.
 */

export interface IncludedPenRow<T> {
	/** Pen EntityId, lowercase. */
	penId: string;
	/** The column's tablets that include this pen, in column order. */
	tablets: T[];
}

export function columnIncludedPens<T>(
	models: readonly T[],
	includedPenIds: (tablet: T) => readonly string[] | undefined,
): IncludedPenRow<T>[] {
	const rows = new Map<string, IncludedPenRow<T>>();
	for (const t of models) {
		for (const raw of includedPenIds(t) ?? []) {
			const penId = raw.trim().toLowerCase();
			if (!penId) continue;
			const row = rows.get(penId);
			if (!row) rows.set(penId, { penId, tablets: [t] });
			else if (!row.tablets.includes(t)) row.tablets.push(t);
		}
	}
	return [...rows.values()];
}
