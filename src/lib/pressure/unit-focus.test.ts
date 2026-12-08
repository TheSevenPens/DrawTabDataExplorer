import { describe, expect, it } from 'vitest';
import { ALL_UNITS, focusOnUnit, unitFocusOptions } from './unit-focus';

describe('unitFocusOptions', () => {
	it('lists inventory units plus units seen only in readings, sorted, once each', () => {
		expect(
			unitFocusOptions(
				['WAP.0010', 'WAP.0002'],
				[{ InventoryId: 'WAP.0002' }, { InventoryId: 'WAP.0007' }],
				[{ PenInventoryId: 'WAP.0001' }, { PenInventoryId: '' }],
			),
		).toEqual(['WAP.0001', 'WAP.0002', 'WAP.0007', 'WAP.0010']);
	});
});

describe('focusOnUnit', () => {
	const rows = [{ id: 'A' }, { id: 'B' }, { id: 'A' }];
	it('keeps every row for all units', () => {
		expect(focusOnUnit(rows, ALL_UNITS, (r) => r.id)).toHaveLength(3);
	});
	it("keeps only the chosen unit's rows", () => {
		expect(focusOnUnit(rows, 'A', (r) => r.id)).toEqual([{ id: 'A' }, { id: 'A' }]);
	});
});
