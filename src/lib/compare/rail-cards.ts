// The rows under a Compare rail card's name: the model number (when the
// name doesn't already say it) and what kind of column it is.
import type { Candidate } from './candidates';
import type { ColumnKind } from './resolve';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/**
 * The kind line of a spec-matrix column header: "model", "pen unit",
 * "family · 4 pens", "group · 3 tablets" — the same count and noun as the
 * rail card (`cardRows`), so the two never read differently.
 */
export function matrixKindLabel(
	col: { kind: ColumnKind; models: readonly unknown[] },
	noun: 'tablet' | 'pen',
): string {
	const n = col.models.length;
	switch (col.kind) {
		case 'model':
			return 'model';
		case 'unit':
			return `${noun} unit`;
		case 'family':
		case 'group':
			return `${col.kind} · ${plural(n, noun)}`;
	}
}

export interface CardRows {
	/** Second row: a model's number. Absent when it would restate the name
	 * (same rule as the full-name formatters). */
	detail?: string;
	/** Third row: "pen display", "family · 4 tablets" … */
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
			return { kindLabel: `group · ${plural(n, noun)}` };
	}
}
