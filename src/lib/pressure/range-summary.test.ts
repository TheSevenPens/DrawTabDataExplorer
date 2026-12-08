import { describe, expect, it } from 'vitest';
import type { PressureRange } from '$data/lib/drawtab-loader.js';
import type { DefectInfo } from '$data/lib/pressure/defects.js';
import {
	cleanRangeUnits,
	formatRangeStats,
	rangeStats,
	penRangeSummary,
	rangeStatsByUnit,
	rangeStatsField,
	rangeStatsText,
	unitRangeStats,
} from './range-summary';
import { resolveRangeByUnit } from '$data/lib/pressure/range-resolve.js';

const m = (unit: string, metric: 'IAF' | 'MAX', value: number) =>
	({
		Metric: metric,
		Value: String(value),
		PenInventoryId: unit,
		PenEntityId: 'wacom.pen.kp504e',
		TabletEntityId: '',
		Driver: '',
		Date: '2026-01-01',
	}) as unknown as PressureRange;

const defects = (kind: string): DefectInfo => ({
	defects: [{ Kind: kind, Notes: '' }],
	kindsLabel: kind,
	detailsLabel: kind,
});

describe('cleanRangeUnits + rangeStats', () => {
	const ms = [
		m('A', 'IAF', 2),
		m('A', 'IAF', 4),
		m('B', 'IAF', 6),
		m('C', 'IAF', 1),
		m('A', 'MAX', 400),
	];

	it('takes one value per unit (the median of its readings) and summarises across units', () => {
		const units = cleanRangeUnits('IAF', [], ms, new Map());
		expect(units.map((u) => [u.inventoryId, u.value])).toEqual([
			['C', 1],
			['A', 3],
			['B', 6],
		]);
		expect(rangeStats(units)).toEqual({ min: 1, median: 3, max: 6, units: 3, readings: 4 });
	});

	it("leaves out a unit with this metric's outlier defect, but not another metric's", () => {
		const iafBad = new Map([['B', defects('pressure-outlier-iaf')]]);
		expect(cleanRangeUnits('IAF', [], ms, iafBad).map((u) => u.inventoryId)).toEqual(['C', 'A']);
		const maxBad = new Map([['B', defects('pressure-outlier-max')]]);
		expect(cleanRangeUnits('IAF', [], ms, maxBad)).toHaveLength(3);
	});

	it('has no stats without data', () => {
		expect(rangeStats([])).toBeNull();
	});
});

describe('formatRangeStats', () => {
	it('reads min ← median → max, then the counts, or a dash', () => {
		expect(formatRangeStats({ min: 1, median: 3, max: 6, units: 3, readings: 4 })).toBe(
			'1.0 ← 3.0 → 6.0 gf · 3 units, 4 readings',
		);
		expect(formatRangeStats({ min: 2, median: 2, max: 2, units: 1, readings: 1 })).toBe(
			'2.0 gf · 1 unit, 1 reading',
		);
		expect(formatRangeStats(null)).toBe('—');
	});

	it('splits into pieces so a page can bold the median', () => {
		expect(rangeStatsText({ min: 1, median: 3, max: 6, units: 3, readings: 4 })).toEqual({
			min: '1.0',
			median: '3.0',
			max: '6.0',
			counts: '3 units, 4 readings',
		});
		expect(rangeStatsText({ min: 2, median: 2, max: 2, units: 1, readings: 1 }).min).toBe('');
	});
});

describe('rangeStatsField', () => {
	it('is a computed row keyed by metric that reads as the plain-text summary', () => {
		const s = { min: 1, median: 2, max: 3, units: 2, readings: 3 };
		const f = rangeStatsField('MAX', 'Model', s);
		expect(f).toMatchObject({ key: 'RangeMAX', label: 'MAX', computed: true, group: 'Model' });
		expect(f.getValue()).toBe(formatRangeStats(s));
		expect(rangeStatsField('IAF', 'Model', null).getValue()).toBe('—');
	});
});

describe('rangeStatsByUnit', () => {
	const m = (inv: string, value: number): PressureRange =>
		({
			Brand: 'WACOM',
			PenEntityId: 'wacom.pen.kp504e',
			PenInventoryId: inv,
			Metric: 'IAF',
			Value: value,
			Date: '2024-01-01',
		}) as unknown as PressureRange;

	it("summarises each unit's own readings, keyed by InventoryId", () => {
		const by = rangeStatsByUnit(
			'IAF',
			[],
			[m('WAP.0001', 3), m('WAP.0001', 5), m('WAP.0001', 4), m('WAP.0002', 6)],
		);
		expect(by.get('WAP.0001')).toMatchObject({ min: 3, median: 4, max: 5, units: 1, readings: 3 });
		expect(by.get('WAP.0002')).toMatchObject({ min: 6, median: 6, max: 6, readings: 1 });
		expect(by.has('WAP.0003')).toBe(false);
	});
});

describe('penRangeSummary', () => {
	const m = (pen: string, inv: string, metric: string, value: number): PressureRange =>
		({
			Brand: 'WACOM',
			PenEntityId: pen,
			PenInventoryId: inv,
			Metric: metric,
			Value: value,
			Date: '2024-01-01',
		}) as unknown as PressureRange;

	it("summarises only that pen's units, per metric", () => {
		const all = [
			m('wacom.pen.a', 'U1', 'IAF', 2),
			m('wacom.pen.a', 'U2', 'IAF', 4),
			m('wacom.pen.a', 'U1', 'MAX', 700),
			m('wacom.pen.b', 'U3', 'IAF', 9),
		];
		const s = penRangeSummary('wacom.pen.a', [], all, new Map());
		expect(s.iaf).toMatchObject({ min: 2, median: 3, max: 4, units: 2 });
		expect(s.max).toMatchObject({ min: 700, max: 700, units: 1 });
		expect(penRangeSummary('wacom.pen.c', [], all, new Map())).toEqual({ iaf: null, max: null });
	});
});

describe('unitRangeStats', () => {
	it("gives min / median / max over one unit's own samples", () => {
		const [u] = resolveRangeByUnit('IAF', [], [
			{
				Brand: 'WACOM',
				PenEntityId: 'wacom.pen.kp504e',
				PenInventoryId: 'WAP.0001',
				Metric: 'IAF',
				Value: 3,
				Date: '2024-01-01',
			},
			{
				Brand: 'WACOM',
				PenEntityId: 'wacom.pen.kp504e',
				PenInventoryId: 'WAP.0001',
				Metric: 'IAF',
				Value: 7,
				Date: '2024-01-02',
			},
		] as unknown as PressureRange[]);
		expect(unitRangeStats(u)).toMatchObject({ min: 3, median: 5, max: 7, units: 1, readings: 2 });
	});
});
