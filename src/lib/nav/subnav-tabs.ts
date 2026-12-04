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
		{ href: '/tablets', label: 'Tablet models' },
		{ href: '/tablet-families', label: 'Tablet families' },
		{ href: '/tablet-analysis', label: 'Analysis' },
		{ href: '/tablet-inventory', label: 'Inventory' },
		// The tablet comparison (#373); flags are its inbox.
		{ href: '/compare/tablets', label: 'Compare' },
		{ href: '/tablet-flagged', label: 'Flagged', badge: opts.flaggedCount },
	];
}

export function dataSubNavTabs(): SubNavTab[] {
	return [
		{ href: '/reference', label: 'Reference' },
		{ href: '/data-dictionary', label: 'Data Dictionary' },
		{ href: '/timeline', label: 'Timeline' },
		{ href: '/pressure-response', label: 'Pressure Response' },
		{ href: '/api-explorer', label: 'API Explorer' },
		{ href: '/query-builder', label: 'Query Builder' },
		{ href: '/data-quality', label: 'Data Quality' },
	];
}

export function penSubNavTabs(opts: { flaggedPenCount?: number } = {}): SubNavTab[] {
	return [
		{ href: '/pens', label: 'Pen models' },
		{ href: '/pen-families', label: 'Pen families' },
		{ href: '/pen-analysis', label: 'Analysis' },
		{ href: '/pen-inventory', label: 'Inventory' },
		{ href: '/compare/pens', label: 'Compare' },
		{ href: '/pen-flagged', label: 'Flagged', badge: opts.flaggedPenCount },
	];
}
