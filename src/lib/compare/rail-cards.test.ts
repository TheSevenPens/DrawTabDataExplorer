import { describe, expect, it } from 'vitest';
import { cardRows, matrixKindLabel } from './rail-cards';

const col = (kind: 'model' | 'family' | 'unit' | 'group', refs: number, models: number) => ({
	kind,
	refs: Array(refs).fill(0),
	models: Array(models).fill(0),
});

describe('cardRows', () => {
	it('shows a model’s number and type from its picker entry', () => {
		expect(
			cardRows(col('model', 1, 1), { kindLabel: 'pen display', detail: 'DTH-172' }, 'tablet'),
		).toEqual({ detail: 'DTH-172', kindLabel: 'pen display' });
	});

	it('leaves the number out when the name already says it', () => {
		expect(cardRows(col('model', 1, 1), { kindLabel: 'pen' }, 'pen')).toEqual({
			detail: undefined,
			kindLabel: 'pen',
		});
	});

	it('counts a custom group’s pens', () => {
		expect(cardRows(col('group', 2, 5), undefined, 'pen').kindLabel).toBe('group · 5 pens');
	});

	it('falls back to the noun when the model is not in the data', () => {
		expect(cardRows(col('model', 1, 0), undefined, 'tablet').kindLabel).toBe('tablet');
	});

	it('calls a unit a unit (its name already names the pen)', () => {
		expect(
			cardRows(
				col('unit', 1, 1),
				{ kindLabel: 'unit · its own sessions', detail: 'Wacom Pro Pen 2' },
				'pen',
			),
		).toEqual({ kindLabel: 'pen unit' });
	});

	it('counts a family’s members, singular when one', () => {
		expect(cardRows(col('family', 1, 4), undefined, 'tablet')).toEqual({
			kindLabel: 'family · 4 tablets',
		});
		expect(cardRows(col('family', 1, 1), undefined, 'pen').kindLabel).toBe('family · 1 pen');
	});
});

describe('matrixKindLabel', () => {
	const col = (kind: 'model' | 'unit' | 'family' | 'group', n: number) => ({
		kind,
		models: Array.from({ length: n }),
	});
	it('counts a family or group with the noun, like the rail card', () => {
		expect(matrixKindLabel(col('group', 3), 'pen')).toBe('group · 3 pens');
		expect(matrixKindLabel(col('family', 1), 'tablet')).toBe('family · 1 tablet');
		expect(matrixKindLabel(col('group', 0), 'pen')).toBe('group · 0 pens');
	});
	it('a model or unit column says what it is', () => {
		expect(matrixKindLabel(col('model', 1), 'pen')).toBe('model');
		expect(matrixKindLabel(col('unit', 1), 'pen')).toBe('pen unit');
	});
	it('agrees with the rail card for families and groups', () => {
		for (const kind of ['family', 'group'] as const)
			expect(matrixKindLabel(col(kind, 4), 'tablet')).toBe(
				cardRows(col(kind, 4) as never, undefined, 'tablet').kindLabel,
			);
	});
});
