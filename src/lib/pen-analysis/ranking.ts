// Ordering for the Pens ▸ Analysis ranking sections (Lowest / Highest IAF,
// IAF variation, Lowest / Highest MAX). The rows are aggregated in the page;
// this decides which of them make the top-N cut.

/** Fewest datapoints a row needs before its spread means anything. */
export const MIN_VARIATION_SAMPLES = 3;

export interface Rankable {
	/** penEntityId or inventoryId — the stable tie-break. */
	key: string;
	median: number;
	stdDev: number;
	samples: readonly unknown[];
}

/**
 * The `count` rows with the lowest (`asc`) or highest (`desc`) median or
 * standard deviation. Ties break on `key`, so the cut never depends on the
 * order sessions happen to be stored in.
 *
 * Lowest `stdDev` drops rows with fewer than `MIN_VARIATION_SAMPLES`
 * datapoints. A single reading has a standard deviation of 0, and two can
 * match by chance, so "Lowest IAF Variation" would otherwise be topped by
 * every pen measured once — a lack of data, not consistency. Highest
 * variation keeps them: a big spread is real even across two readings, and
 * one reading (0) never reaches the top of that list anyway.
 */
export function rankBy<T extends Rankable>(
	rows: readonly T[],
	sortKey: 'median' | 'stdDev',
	dir: 'asc' | 'desc',
	count: number,
): T[] {
	const eligible =
		sortKey === 'stdDev' && dir === 'asc'
			? rows.filter((r) => r.samples.length >= MIN_VARIATION_SAMPLES)
			: rows;
	const value = (r: T) => r[sortKey];
	return [...eligible]
		.sort(
			(a, b) =>
				(dir === 'desc' ? value(b) - value(a) : value(a) - value(b)) ||
				(a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
		)
		.slice(0, count);
}
