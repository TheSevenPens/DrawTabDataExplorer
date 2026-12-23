import { describe, expect, it } from 'vitest';
import pressureTiers from '$data/data/reference/pressure-tiers.json';
import { PIAF_BANDS, PMAX_BANDS, type Band } from './bands.js';

const rows = (bands: Band[]) => bands.map((b) => [b.label, b.min, b.max]);

/** The band a value falls in: lower edge included, upper edge excluded. */
const rankOf = (bands: Band[], v: number) =>
	bands.find((b) => v >= b.min && (b.max === null || v < b.max))?.label;

// The limits belong to DrawTabData, which tests them. These check only that
// the Explorer shows what the data says.
describe.each([
	['IAF', PIAF_BANDS],
	['MAX', PMAX_BANDS],
] as const)('%s bands', (metric, bands) => {
	const tiers = pressureTiers.PressureTiers.find((s) => s.Metric === metric)!.Tiers;

	it('are the DrawTabData tiers', () => {
		expect(rows(bands)).toEqual(tiers.map((t) => [t.Label, t.Min, t.Max]));
	});

	it('include the lower edge and exclude the upper edge', () => {
		for (const t of tiers) {
			expect(rankOf(bands, t.Min)).toBe(t.Label);
			if (t.Max !== null) expect(rankOf(bands, t.Max)).not.toBe(t.Label);
		}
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
