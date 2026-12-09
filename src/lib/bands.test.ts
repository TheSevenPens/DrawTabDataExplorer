import { describe, expect, it } from 'vitest';
import { PIAF_BANDS, PMAX_BANDS, type Band } from './bands.js';

const rows = (bands: Band[]) => bands.map((b) => [b.label, b.min, b.max]);

/** The band a value falls in: lower edge included, upper edge excluded. */
const rankOf = (bands: Band[], v: number) =>
	bands.find((b) => v >= b.min && (b.max === null || v < b.max))?.label;

// The 7P Demos "IAF ranking" and "Max pressure ranking" pages (GitHub #458).
describe('PIAF_BANDS', () => {
	it('matches the IAF ranking', () => {
		expect(rows(PIAF_BANDS)).toEqual([
			['S+', 0, 1],
			['S', 1, 2],
			['A', 2, 4],
			['B', 4, 6],
			['C', 6, 10],
			['D', 10, 13],
			['F', 13, null],
		]);
	});

	it('includes the lower edge and excludes the upper edge', () => {
		expect(rankOf(PIAF_BANDS, 0)).toBe('S+');
		expect(rankOf(PIAF_BANDS, 4)).toBe('B');
		expect(rankOf(PIAF_BANDS, 9.99)).toBe('C');
		expect(rankOf(PIAF_BANDS, 10)).toBe('D');
		expect(rankOf(PIAF_BANDS, 12.99)).toBe('D');
		expect(rankOf(PIAF_BANDS, 13)).toBe('F');
	});
});

describe('PMAX_BANDS', () => {
	it('matches the max pressure ranking', () => {
		expect(rows(PMAX_BANDS)).toEqual([
			['D', 0, 100],
			['C', 100, 200],
			['B', 200, 300],
			['A', 300, 400],
			['S', 400, 700],
			['S+', 700, 900],
			['X', 900, null],
		]);
	});

	it('includes the lower edge and excludes the upper edge', () => {
		expect(rankOf(PMAX_BANDS, 50)).toBe('D');
		expect(rankOf(PMAX_BANDS, 300)).toBe('A');
		expect(rankOf(PMAX_BANDS, 699)).toBe('S');
		expect(rankOf(PMAX_BANDS, 700)).toBe('S+');
		expect(rankOf(PMAX_BANDS, 900)).toBe('X');
	});
});

describe.each([
	['PIAF_BANDS', PIAF_BANDS],
	['PMAX_BANDS', PMAX_BANDS],
])('%s', (_, bands) => {
	it('starts at 0 and leaves no gaps', () => {
		expect(bands[0].min).toBe(0);
		for (let i = 1; i < bands.length; i++) expect(bands[i].min).toBe(bands[i - 1].max);
		expect(bands.at(-1)?.max).toBeNull();
	});
});
