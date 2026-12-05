import { describe, expect, it } from 'vitest';
import { MIN_VARIATION_SAMPLES, rankBy } from './ranking.js';

const row = (key: string, median: number, stdDev: number, n: number) => ({
	key,
	median,
	stdDev,
	samples: Array.from({ length: n }),
});

const rows = [
	row('a', 5, 0, 1), // one reading: no spread to speak of
	row('b', 3, 0.2, 4),
	row('c', 8, 2.5, 6),
	row('d', 3, 0.9, 3),
	row('e', 6, 0.2, 2), // two readings: below the minimum
];
const keys = (rs: { key: string }[]) => rs.map((r) => r.key);

describe('rankBy', () => {
	it('ranks by median either way, every row eligible', () => {
		expect(keys(rankBy(rows, 'median', 'asc', 3))).toEqual(['b', 'd', 'a']);
		expect(keys(rankBy(rows, 'median', 'desc', 2))).toEqual(['c', 'e']);
	});

	it('lowest variation skips rows with too few datapoints', () => {
		expect(MIN_VARIATION_SAMPLES).toBe(3);
		expect(keys(rankBy(rows, 'stdDev', 'asc', 10))).toEqual(['b', 'd', 'c']);
	});

	it('highest variation keeps every row', () => {
		expect(keys(rankBy(rows, 'stdDev', 'desc', 10))).toEqual(['c', 'd', 'b', 'e', 'a']);
	});

	it('breaks ties on key, whatever the input order', () => {
		const tied = [row('z', 1, 0.5, 3), row('m', 1, 0.5, 3), row('q', 1, 0.5, 3)];
		expect(keys(rankBy(tied, 'stdDev', 'asc', 3))).toEqual(['m', 'q', 'z']);
		expect(keys(rankBy(tied, 'median', 'desc', 3))).toEqual(['m', 'q', 'z']);
	});

	it('does not reorder its input', () => {
		const input = [...rows];
		rankBy(input, 'median', 'asc', 5);
		expect(keys(input)).toEqual(keys(rows));
	});
});
