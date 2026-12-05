// Filter presets — the "Quick filters" menu inside a list page's Filters
// dropdown. A preset is shorthand for one or more ordinary filter steps:
// picking it appends them to the page's filter list, so they show as normal
// pills, stay editable and removable, and save into views and ?filter= URLs
// exactly like hand-written filters. There is no preset state of its own.
//
// Date presets filter on `AgeInDays` (days since release, computed from
// today) rather than a cut-off date frozen at pick time, so a saved view
// still means "the last 6 months" next year. A tablet with only a
// ReleaseYear counts from Jan 1 of that year — see AgeInDays in
// data-repo/lib/entities/tablet-fields.ts.

export interface PresetFilter {
	field: string;
	operator: string;
	value: string;
}

export interface FilterPreset {
	/** Stable id, unique within one page's list. */
	id: string;
	/** Menu text, e.g. "In inventory". */
	label: string;
	filters: PresetFilter[];
}

/** Rolling windows, in days. Six months is half a year rounded up. */
export const DAYS_IN_6_MONTHS = 183;
export const DAYS_IN_12_MONTHS = 365;

const IN_INVENTORY: FilterPreset = {
	id: 'in-inventory',
	label: 'In inventory',
	filters: [{ field: 'UnitsInInventory', operator: '>', value: '0' }],
};

export const TABLET_FILTER_PRESETS: FilterPreset[] = [
	IN_INVENTORY,
	{
		id: 'released-6-months',
		label: 'Released in the last 6 months',
		filters: [{ field: 'AgeInDays', operator: '<=', value: String(DAYS_IN_6_MONTHS) }],
	},
	{
		id: 'released-12-months',
		label: 'Released in the last 12 months',
		filters: [{ field: 'AgeInDays', operator: '<=', value: String(DAYS_IN_12_MONTHS) }],
	},
];

// An inventory unit carries its model's AgeInDays (data-repo
// inventory-tablet-fields.ts), so the date windows mean "the model was
// released in the last N months", not when the unit was bought. A units list
// is all inventory already, so there is no In inventory preset.
export const INVENTORY_TABLET_FILTER_PRESETS: FilterPreset[] = [
	{
		id: 'model-released-6-months',
		label: 'Model released in the last 6 months',
		filters: [{ field: 'AgeInDays', operator: '<=', value: String(DAYS_IN_6_MONTHS) }],
	},
	{
		id: 'model-released-12-months',
		label: 'Model released in the last 12 months',
		filters: [{ field: 'AgeInDays', operator: '<=', value: String(DAYS_IN_12_MONTHS) }],
	},
];

// Families count their units in InventoryCount. They record only an
// earliest ReleaseYear, so like pens they get no date windows.
const FAMILY_IN_INVENTORY: FilterPreset = {
	id: 'in-inventory',
	label: 'In inventory',
	filters: [{ field: 'InventoryCount', operator: '>', value: '0' }],
};
export const TABLET_FAMILY_FILTER_PRESETS: FilterPreset[] = [FAMILY_IN_INVENTORY];
export const PEN_FAMILY_FILTER_PRESETS: FilterPreset[] = [FAMILY_IN_INVENTORY];

// Pens record only a ReleaseYear, so a rolling "last N months" can't be
// expressed honestly for them; they get the inventory preset alone.
export const PEN_FILTER_PRESETS: FilterPreset[] = [IN_INVENTORY];

function sameFilter(a: PresetFilter, b: PresetFilter): boolean {
	return a.field === b.field && a.operator === b.operator && a.value === b.value;
}

/** True when every filter the preset would add is already present and enabled. */
export function isPresetApplied(
	current: readonly (PresetFilter & { disabled?: boolean })[],
	preset: FilterPreset,
): boolean {
	return preset.filters.every((p) => current.some((c) => !c.disabled && sameFilter(c, p)));
}

/**
 * The filter list after picking `preset`: its filters appended, skipping any
 * already present (a disabled copy is re-enabled instead of duplicated), so
 * picking the same preset twice is a no-op. Returns a new array.
 */
export function applyFilterPreset<F extends PresetFilter & { disabled?: boolean }>(
	current: readonly F[],
	preset: FilterPreset,
): (F | PresetFilter)[] {
	const next: (F | PresetFilter)[] = current.map((c) => ({ ...c }));
	for (const p of preset.filters) {
		const existing = next.find((c) => sameFilter(c, p)) as
			(PresetFilter & { disabled?: boolean }) | undefined;
		if (!existing) next.push({ ...p });
		else if (existing.disabled) existing.disabled = false;
	}
	return next;
}
