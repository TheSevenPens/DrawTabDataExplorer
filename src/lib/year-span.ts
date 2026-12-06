/**
 * "2016 – 2021" for a family's members' release years, "2016" when they all
 * share one, "" with none. Blank and non-numeric years are ignored.
 */
export function yearSpan(years: readonly (string | number | undefined | null)[]): string {
	const ys = years.map((y) => parseInt(String(y ?? ''), 10)).filter((y) => !isNaN(y));
	if (ys.length === 0) return '';
	const lo = Math.min(...ys);
	const hi = Math.max(...ys);
	return lo === hi ? String(lo) : `${lo} – ${hi}`;
}
