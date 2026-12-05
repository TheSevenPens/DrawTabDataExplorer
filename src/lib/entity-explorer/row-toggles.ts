// On/off toolbar toggles that narrow an EntityExplorer list ("In inventory",
// "Flagged"). Unlike a filter pill they are not part of the query pipeline:
// "flagged" lives in the browser, not in the data, so it cannot be a filter
// step a saved view or the API could replay.

export interface RowToggle<Row = unknown> {
	/** Stable key, unique within one explorer. */
	id: string;
	/** Button text, e.g. "In inventory". */
	label: string;
	/** True when the row belongs in the list while this toggle is on. */
	matches: (row: Row) => boolean;
}

/** Rows that pass every active toggle. No active toggle → the rows unchanged. */
export function applyRowToggles<Row>(
	rows: Row[],
	toggles: readonly RowToggle<Row>[],
	active: ReadonlySet<string>,
): Row[] {
	const on = toggles.filter((t) => active.has(t.id));
	if (on.length === 0) return rows;
	return rows.filter((row) => on.every((t) => t.matches(row)));
}
