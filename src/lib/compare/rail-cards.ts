// The rows under a Compare rail card's name: the model number (when the
// name doesn't already say it) and what kind of column it is.
import type { Candidate } from './candidates';
import type { ColumnKind } from './resolve';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export interface CardRows {
	/** Second row: a model's number. Absent when it would restate the name
	 * (same rule as the full-name formatters). */
	detail?: string;
	/** Third row: "pen display", "family · 4 tablets", "group · 3 items · 7 tablets" … */
	kindLabel: string;
}

/**
 * `candidate` is the add-picker entry for the column's only ref (model or
 * unit columns); it already carries the type and the non-redundant id.
 */
export function cardRows(
	col: { kind: ColumnKind; refs: readonly unknown[]; models: readonly unknown[] },
	candidate: Pick<Candidate, 'kindLabel' | 'detail'> | undefined,
	noun: 'tablet' | 'pen',
): CardRows {
	const n = col.models.length;
	switch (col.kind) {
		case 'model':
			return { detail: candidate?.detail, kindLabel: candidate?.kindLabel ?? noun };
		case 'unit':
			// The unit's column name already reads "WAP.0001 · Wacom Pro Pen 2".
			return { kindLabel: `${noun} unit` };
		case 'family':
			return { kindLabel: `family · ${plural(n, noun)}` };
		case 'group':
			return { kindLabel: `group · ${plural(col.refs.length, 'item')} · ${plural(n, noun)}` };
	}
}
