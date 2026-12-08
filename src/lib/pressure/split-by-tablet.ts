/**
 * The IAF / MAX tab's "Split by tablet" option: the sessions and direct
 * measurements behind a pen's readings, grouped by the tablet each reading
 * was taken on. Each group is then resolved on its own (one value per unit
 * per tablet), so a unit read on two tablets appears in both groups.
 */

export interface TabletSplit<S, M> {
	/** TabletEntityId, or '' for readings with no tablet recorded. */
	tabletEntityId: string;
	label: string;
	sessions: S[];
	measurements: M[];
}

/**
 * Groups by tablet, ordered by label; readings with no tablet come last as
 * "Unknown tablet". `labelOf` names a tablet (e.g. "Intuos Pro (PTH-660)").
 */
export function splitByTablet<
	S extends { TabletEntityId?: string },
	M extends { TabletEntityId?: string },
>(
	sessions: readonly S[],
	measurements: readonly M[],
	labelOf: (tabletEntityId: string) => string,
): TabletSplit<S, M>[] {
	const groups = new Map<string, TabletSplit<S, M>>();
	const groupOf = (id: string | undefined) => {
		const key = id ?? '';
		let g = groups.get(key);
		if (!g) {
			g = {
				tabletEntityId: key,
				label: key ? labelOf(key) || key : 'Unknown tablet',
				sessions: [],
				measurements: [],
			};
			groups.set(key, g);
		}
		return g;
	};
	for (const s of sessions) groupOf(s.TabletEntityId).sessions.push(s);
	for (const m of measurements) groupOf(m.TabletEntityId).measurements.push(m);
	return [...groups.values()].sort((a, b) =>
		!a.tabletEntityId !== !b.tabletEntityId
			? a.tabletEntityId
				? -1
				: 1
			: a.label.localeCompare(b.label, undefined, { numeric: true }),
	);
}
