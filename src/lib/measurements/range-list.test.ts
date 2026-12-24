import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/paths', () => ({ base: '' }));

import { RANGE_DEFAULT_COLUMNS, rangeCellLinks, rangeFields, rowsForMetric } from './range-list.js';
import type { PressureRange } from '$data/lib/entities/pressure-range-fields.js';

const row = (over: Partial<PressureRange>): PressureRange =>
	({
		Brand: 'WACOM',
		PenEntityId: 'wacom.pen.kp503e',
		PenInventoryId: 'WAP.0001',
		Metric: 'IAF',
		Value: '3.5',
		Date: '2026-01-01',
		TabletEntityId: 'wacom.tablet.ctl4100',
		Driver: 'WACOM',
		OS: 'WINDOWS',
		Method: '',
		_id: 'x',
		...over,
	}) as PressureRange;

describe('rangeFields', () => {
	it('drops the Metric column and names the value after the metric', () => {
		const iaf = rangeFields('IAF');
		expect(iaf.some((f) => f.key === 'Metric')).toBe(false);
		expect(iaf.find((f) => f.key === 'Value')?.label).toBe('IAF (gf)');
		expect(rangeFields('MAX').find((f) => f.key === 'Value')?.label).toBe('MAX (gf)');
	});

	it('draws the brand name, keeps the brand code as the value', () => {
		const brand = rangeFields('IAF').find((f) => f.key === 'Brand')!;
		expect(brand.getValue(row({ Brand: 'XPPEN' }))).toBe('XPPEN');
		expect(brand.getDisplayValue?.(row({ Brand: 'XPPEN' }))).toBe('XP-Pen');
	});

	it('every default column is a field', () => {
		const keys = new Set(rangeFields('IAF').map((f) => f.key));
		for (const c of RANGE_DEFAULT_COLUMNS) expect(keys.has(c)).toBe(true);
	});
});

describe('rowsForMetric', () => {
	it('keeps only the asked metric', () => {
		const rows = [row({ Metric: 'IAF' }), row({ Metric: 'MAX' }), row({ Metric: 'IAF' })];
		expect(rowsForMetric(rows, 'IAF')).toHaveLength(2);
		expect(rowsForMetric(rows, 'MAX')).toHaveLength(1);
	});
});

describe('rangeCellLinks', () => {
	const links = rangeCellLinks({
		penNames: new Map([['wacom.pen.kp503e', 'Pro Pen 2 (KP-503E)']]),
		tabletNames: new Map(),
		penUnitIds: new Map([['WAP.0001', 'uuid-1']]),
		tabletUnitIds: new Map(),
	});

	it('labels the pen by name and links to its entity page', () => {
		expect(links.PenEntityId(row({}))).toEqual([
			{ label: 'Pro Pen 2 (KP-503E)', href: '/entity/wacom.pen.kp503e' },
		]);
	});

	it('links a known unit to its detail page, an unknown one to the list', () => {
		expect(links.PenInventoryId(row({}))[0].href).toBe('/pens/inventory/uuid-1');
		expect(links.PenInventoryId(row({ PenInventoryId: 'WAP.9999' }))[0]).toEqual({
			label: 'WAP.9999',
			href: '/pens/inventory',
		});
	});

	it('draws nothing for a missing tablet unit', () => {
		expect(links.TabletInventoryId(row({ TabletInventoryId: undefined }))).toEqual([]);
	});
});
