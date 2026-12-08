/**
 * The IAF / MAX tab's "Split" options: the sessions and direct measurements
 * behind a pen's readings, grouped by the tablet they were taken on or by
 * the date they were measured. Each group is then resolved on its own (one
 * value per unit per group), so a unit read on two tablets, or on two days,
 * appears in both groups.
 */

export interface ReadingSplit<S, M> {
	/** The group's key (TabletEntityId or ISO date), or '' when not recorded. */
	key: string;
	label: string;
	sessions: S[];
	measurements: M[];
}

/**
 * Groups by `keyOf`, ordered by `order`; readings with no key come last,
 * labelled `unknownLabel`.
 */
function splitReadings<S, M>(
	sessions: readonly S[],
	measurements: readonly M[],
	keyOfSession: (s: S) => string | undefined,
	keyOfMeasurement: (m: M) => string | undefined,
	labelOf: (key: string) => string,
	unknownLabel: string,
	order: (a: ReadingSplit<S, M>, b: ReadingSplit<S, M>) => number,
): ReadingSplit<S, M>[] {
	const groups = new Map<string, ReadingSplit<S, M>>();
	const groupOf = (k: string | undefined) => {
		const key = k ?? '';
		let g = groups.get(key);
		if (!g) {
			g = { key, label: key ? labelOf(key) || key : unknownLabel, sessions: [], measurements: [] };
			groups.set(key, g);
		}
		return g;
	};
	for (const s of sessions) groupOf(keyOfSession(s)).sessions.push(s);
	for (const m of measurements) groupOf(keyOfMeasurement(m)).measurements.push(m);
	return [...groups.values()].sort((a, b) => (!a.key !== !b.key ? (a.key ? -1 : 1) : order(a, b)));
}

/** By tablet, ordered by label (e.g. "Intuos Pro (PTH-660)"). */
export function splitByTablet<
	S extends { TabletEntityId?: string },
	M extends { TabletEntityId?: string },
>(
	sessions: readonly S[],
	measurements: readonly M[],
	labelOf: (tabletEntityId: string) => string,
): ReadingSplit<S, M>[] {
	return splitReadings(
		sessions,
		measurements,
		(s) => s.TabletEntityId,
		(m) => m.TabletEntityId,
		labelOf,
		'Unknown tablet',
		(a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }),
	);
}

/** By measurement date (YYYY-MM-DD), oldest first. */
export function splitByDate<S extends { Date?: string }, M extends { Date?: string }>(
	sessions: readonly S[],
	measurements: readonly M[],
): ReadingSplit<S, M>[] {
	return splitReadings(
		sessions,
		measurements,
		(s) => s.Date,
		(m) => m.Date,
		(d) => d,
		'Unknown date',
		(a, b) => a.key.localeCompare(b.key),
	);
}
