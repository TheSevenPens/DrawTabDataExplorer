/**
 * The pen page's "Unit" dropdown: focus the IAF, MAX and Pressure Response
 * tabs on one inventory unit of the model. `ALL_UNITS` (the default) leaves
 * everything as it was.
 */

export const ALL_UNITS = '';

/**
 * The units to offer, in InventoryId order: every inventory unit of the
 * model, plus any unit that only appears in its readings (so a reading is
 * never unreachable from the dropdown).
 */
export function unitFocusOptions(
	inventoryIds: readonly string[],
	sessions: readonly { InventoryId: string }[],
	measurements: readonly { PenInventoryId: string }[],
): string[] {
	const ids = new Set<string>(inventoryIds);
	for (const s of sessions) if (s.InventoryId) ids.add(s.InventoryId);
	for (const m of measurements) if (m.PenInventoryId) ids.add(m.PenInventoryId);
	return [...ids].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** The rows belonging to `unit`, or all rows for `ALL_UNITS`. */
export function focusOnUnit<T>(rows: readonly T[], unit: string, idOf: (row: T) => string): T[] {
	return unit === ALL_UNITS ? [...rows] : rows.filter((r) => idOf(r) === unit);
}
