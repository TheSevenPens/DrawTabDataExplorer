import { describe, expect, it } from 'vitest';
import { recencyCutoff, releaseEnd, releasedSince } from './recency';

const today = new Date(2026, 11, 5); // 2026-12-05, local time

describe('recencyCutoff', () => {
	it('counts back whole years from today', () => {
		expect(recencyCutoff('', today)).toBeUndefined();
		expect(recencyCutoff('10y', today)).toBe('2016-12-05');
		expect(recencyCutoff('5y', today)).toBe('2021-12-05');
		expect(recencyCutoff('12m', today)).toBe('2025-12-05');
	});

	it('lands 29 February on the 28th in a non-leap year', () => {
		expect(recencyCutoff('12m', new Date(2028, 1, 29))).toBe('2027-02-28');
	});
});

describe('releaseEnd', () => {
	it('takes the last day of a year or month', () => {
		expect(releaseEnd('2021')).toBe('2021-12-31');
		expect(releaseEnd('2024-02')).toBe('2024-02-29');
		expect(releaseEnd('2021-06-15')).toBe('2021-06-15');
	});

	it('ignores anything that is not a date', () => {
		expect(releaseEnd('')).toBeUndefined();
		expect(releaseEnd(undefined)).toBeUndefined();
		expect(releaseEnd('unknown')).toBeUndefined();
	});
});

describe('releasedSince', () => {
	it('keeps a release if any part of its period is on or after the cutoff', () => {
		expect(releasedSince(['2025'], '2025-12-05')).toBe(true);
		expect(releasedSince(['2025-11'], '2025-12-05')).toBe(false);
		expect(releasedSince(['2025-12-04'], '2025-12-05')).toBe(false);
		expect(releasedSince(['2025-12-05'], '2025-12-05')).toBe(true);
	});

	it('a family counts if any member does; no date counts only with no cutoff', () => {
		expect(releasedSince(['2010', '2023'], '2021-12-05')).toBe(true);
		expect(releasedSince([], '2021-12-05')).toBe(false);
		expect(releasedSince([], undefined)).toBe(true);
	});
});
