// Single source of truth for the Tablets and Pens sub-navigation tabs.
// Routes call these helpers with reactive badge counts; the SubNav
// component renders the result.

export interface SubNavTab {
	href: string;
	label: string;
	badge?: number;
}

export function tabletSubNavTabs(opts: { flaggedCount?: number } = {}): SubNavTab[] {
	return [
		{ href: '/tablets', label: 'Models' },
		{ href: '/tablet-families', label: 'Families' },
		{ href: '/tablet-analysis', label: 'Analysis' },
		{ href: '/tablet-inventory', label: 'Inventory' },
		// The tablet comparison (#373). Flags are its inbox, so the flagged
		// count rides on this tab now that the Flagged page is a list toggle.
		{ href: '/compare/tablets', label: 'Compare', badge: opts.flaggedCount },
	];
}

/** The Software nav word: community drivers and front-ends (data/software),
 * and the vendor driver releases (data/drivers), which keep their /drivers URL. */
export function softwareSubNavTabs(): SubNavTab[] {
	return [
		{ href: '/software', label: 'Drivers' },
		{ href: '/apps', label: 'Apps' },
		{ href: '/drivers', label: 'Driver Releases' },
	];
}

export function dataSubNavTabs(): SubNavTab[] {
	return [
		{ href: '/reference', label: 'Reference' },
		{ href: '/data-dictionary', label: 'Data Dictionary' },
		{ href: '/measurements', label: 'Measurements' },
		{ href: '/api-explorer', label: 'API Explorer' },
		{ href: '/query-builder', label: 'Query Builder' },
		{ href: '/data-quality', label: 'Data Quality' },
	];
}

export function penSubNavTabs(opts: { flaggedPenCount?: number } = {}): SubNavTab[] {
	return [
		{ href: '/pens', label: 'Models' },
		{ href: '/pen-families', label: 'Families' },
		{ href: '/pen-analysis', label: 'Analysis' },
		{ href: '/pen-inventory', label: 'Inventory' },
		{ href: '/compare/pens', label: 'Compare', badge: opts.flaggedPenCount },
	];
}
