// The text under a Compare rail card's name: what kind of column it is and,
// when it holds more than one model, how many.
import type { ColumnKind } from './resolve';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function cardKindLabel(
	col: { kind: ColumnKind; refs: readonly unknown[]; models: readonly unknown[] },
	noun: 'tablet' | 'pen',
): string {
	const n = col.models.length;
	switch (col.kind) {
		case 'model':
			return noun;
		case 'unit':
			return `${noun} unit`;
		case 'family':
			return `family · ${plural(n, noun)}`;
		case 'group':
			return `group · ${plural(col.refs.length, 'item')} · ${plural(n, noun)}`;
	}
}
