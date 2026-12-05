import { describe, expect, it } from 'vitest';
import { cardKindLabel } from './rail-cards';

const col = (kind: 'model' | 'family' | 'unit' | 'group', refs: number, models: number) => ({
	kind,
	refs: Array(refs).fill(0),
	models: Array(models).fill(0),
});

describe('cardKindLabel', () => {
	it('names a single model or unit by the noun', () => {
		expect(cardKindLabel(col('model', 1, 1), 'tablet')).toBe('tablet');
		expect(cardKindLabel(col('unit', 1, 1), 'pen')).toBe('pen unit');
	});

	it('counts a family’s members and a group’s items, singular when one', () => {
		expect(cardKindLabel(col('family', 1, 4), 'tablet')).toBe('family · 4 tablets');
		expect(cardKindLabel(col('family', 1, 1), 'pen')).toBe('family · 1 pen');
		expect(cardKindLabel(col('group', 3, 7), 'tablet')).toBe('group · 3 items · 7 tablets');
	});
});
