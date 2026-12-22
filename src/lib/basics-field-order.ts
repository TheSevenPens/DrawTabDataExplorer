/**
 * The Model section of the tablet and pen Basics tabs lists its fields in one
 * shared order, so the two pages read alike: identity, then what it is and
 * when it shipped, then what came with it, then the owner's view, then
 * references. The field definitions live in data-repo and keep their own
 * order (tables, pickers); this only reorders the detail page.
 *
 * Keys a list doesn't name keep their original relative order, after the
 * named ones — a field added in data-repo still shows up.
 */

export const TABLET_MODEL_ORDER = [
	'EntityId',
	'FullName',
	'NameAndModelId',
	'Brand',
	'ModelId',
	'ModelName',
	'AlternateNames',
	'ModelFamily',
	'ModelType',
	'ModelReleaseYear',
	'ReleaseDate',
	'Age',
	'AgeInDays',
	'ModelStatus',
	'ModelAudience',
	'ModelIncludedPen',
	'IncludedInBox',
	'FirstSupportedWindowsDriver',
	'FirstSupportedMacOSDriver',
	'LastSupportedWindowsDriver',
	'LastSupportedMacOSDriver',
	'UnitsInInventory',
	'Rating',
	'PriceUSD',
	'PriceUSDDate',
	'LinkCount',
	'ModelProductLink',
	'ModelUserManual',
	'ModelNotes',
];

export const PEN_MODEL_ORDER = [
	'EntityId',
	'FullName',
	'Brand',
	'PenId',
	'PenName',
	'PenFamily',
	'PenTech',
	'PenTechSubtype',
	'ReleaseYear',
	'UnitsInInventory',
	'Rating',
	'PriceUSD',
	'PriceUSDDate',
	'LinkCount',
	'Tags',
	'Notes',
];

/** The pen family's own section: identity, then its pens and units. */
export const PEN_FAMILY_ORDER = [
	'EntityId',
	'Brand',
	'FamilyName',
	'ModelIds',
	'PenCount',
	'InventoryCount',
];

/** `fields` with the named keys first, in `order`; the rest after, as they were. */
export function orderFields<F extends { key: string }>(
	fields: readonly F[],
	order: readonly string[],
): F[] {
	const rank = new Map(order.map((k, i) => [k, i]));
	return fields
		.map((f, i) => ({ f, r: rank.get(f.key) ?? order.length + i }))
		.sort((a, b) => a.r - b.r)
		.map(({ f }) => f);
}
