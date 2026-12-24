// Single source of truth for the Tablets and Pens sub-navigation tabs.
// Every tab's URL is /menu/submenu. Routes call these helpers with reactive badge counts; the SubNav
// component renders the result.

export interface SubNavTab {
	href: string;
	label: string;
	badge?: number;
}

export function tabletSubNavTabs(opts: { flaggedCount?: number } = {}): SubNavTab[] {
	return [
		{ href: '/tablets/models', label: 'Models' },
		{ href: '/tablets/families', label: 'Families' },
		{ href: '/tablets/analysis', label: 'Analysis' },
		{ href: '/tablets/inventory', label: 'Inventory' },
		// The tablet comparison (#373). Flags are its inbox, so the flagged
		// count rides on this tab now that the Flagged page is a list toggle.
		{ href: '/tablets/compare', label: 'Compare', badge: opts.flaggedCount },
	];
}

/** The Software nav word: community drivers and front-ends (data/software),
 * and the vendor driver releases (data/drivers). */
export function softwareSubNavTabs(): SubNavTab[] {
	return [
		{ href: '/software/drivers', label: 'Drivers' },
		{ href: '/software/apps', label: 'Apps' },
		{ href: '/software/driver-releases', label: 'Driver Releases' },
	];
}

export function dataSubNavTabs(): SubNavTab[] {
	return [
		{ href: '/data/reference', label: 'Reference' },
		{ href: '/data/dictionary', label: 'Data Dictionary' },
		{ href: '/data/measurements', label: 'Measurements' },
		{ href: '/data/api-explorer', label: 'API Explorer' },
		{ href: '/data/query-builder', label: 'Query Builder' },
		{ href: '/data/quality', label: 'Data Quality' },
	];
}

export function penSubNavTabs(opts: { flaggedPenCount?: number } = {}): SubNavTab[] {
	return [
		{ href: '/pens/models', label: 'Models' },
		{ href: '/pens/families', label: 'Families' },
		{ href: '/pens/analysis', label: 'Analysis' },
		{ href: '/pens/inventory', label: 'Inventory' },
		{ href: '/pens/compare', label: 'Compare', badge: opts.flaggedPenCount },
	];
}
