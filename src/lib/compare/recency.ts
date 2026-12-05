/**
 * The Compare add picker's "Released" filter: Any / last 10 years / last 5
 * years / last 12 months, counted back from today.
 *
 * Release data is often only a year ("2021") or a month ("2021-06"), so a
 * release counts as recent if any part of that period is on or after the
 * cutoff — its **last** day is compared. A tablet known only as "2025" is in
 * "the last 12 months" on 2026-12-05 (2025-12-31 ≥ 2025-12-05), even if it
 * actually shipped in January 2025: the filter would rather show one too many
 * than hide one the data can't rule out. Items with no usable date are left
 * out whenever a recency filter is set.
 */

export type Recency = '' | '10y' | '5y' | '12m';

export const RECENCY_OPTIONS: { value: Recency; label: string }[] = [
	{ value: '', label: 'Any' },
	{ value: '10y', label: 'Last 10 years' },
	{ value: '5y', label: 'Last 5 years' },
	{ value: '12m', label: 'Last 12 months' },
];

const pad = (n: number) => String(n).padStart(2, '0');

/** The earliest ISO day (YYYY-MM-DD) that counts as recent, or undefined for Any. */
export function recencyCutoff(choice: Recency, today: Date): string | undefined {
	if (!choice) return undefined;
	const years = choice === '10y' ? 10 : choice === '5y' ? 5 : 1;
	const y = today.getFullYear() - years;
	const m = today.getMonth() + 1;
	// 29 Feb minus whole years lands on 28 Feb in a non-leap year.
	const d = Math.min(today.getDate(), new Date(y, m, 0).getDate());
	return `${y}-${pad(m)}-${pad(d)}`;
}

/** The last day of a "YYYY", "YYYY-MM" or "YYYY-MM-DD" release, or undefined if it isn't one. */
export function releaseEnd(s: string | undefined): string | undefined {
	const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(s?.trim() ?? '');
	if (!m) return undefined;
	const [, y, mo, d] = m;
	if (d) return `${y}-${mo}-${d}`;
	if (mo) return `${y}-${mo}-${pad(new Date(Number(y), Number(mo), 0).getDate())}`;
	return `${y}-12-31`;
}

/** Whether any of `releases` is on or after `cutoff` (no cutoff: always). */
export function releasedSince(releases: readonly string[], cutoff: string | undefined): boolean {
	if (!cutoff) return true;
	return releases.some((r) => {
		const end = releaseEnd(r);
		return !!end && end >= cutoff;
	});
}
