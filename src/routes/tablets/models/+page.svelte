<script lang="ts">
	import { base } from '$app/paths';
	import { type Tablet } from '$data/lib/drawtab-loader.js';
	import {
		TABLET_FIELDS,
		TABLET_FIELD_GROUPS,
		TABLET_DEFAULT_COLUMNS,
		TABLET_DEFAULT_VIEW,
	} from '$data/lib/entities/tablet-fields.js';
	import EntityExplorer from '$lib/components/EntityExplorer.svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SubNav from '$lib/components/SubNav.svelte';
	import { flaggedTablets, flaggedCount, toggleFlag } from '$lib/flagged-store.js';
	import { buildPenNameMap } from '$lib/pen-helpers.js';
	import { tabletSubNavTabs } from '$lib/nav/subnav-tabs.js';
	import { TABLET_FILTER_PRESETS } from '$lib/filter-presets.js';
	import type { RowToggle } from '$lib/entity-explorer/row-toggles.js';

	let { data } = $props();

	let tabletTabs = $derived(tabletSubNavTabs({ flaggedCount: $flaggedCount }));

	let flaggedSet = $derived(new Set($flaggedTablets));
	let penNameMap = $derived(buildPenNameMap(data.pens));

	const unitsInInventory = TABLET_FIELDS.find((f) => f.key === 'UnitsInInventory')!.getValue;
	let rowToggles: RowToggle<Tablet>[] = $derived([
		{ id: 'inventory', label: 'In inventory', matches: (t) => Number(unitsInInventory(t)) > 0 },
		{ id: 'flagged', label: 'Flagged', matches: (t) => flaggedSet.has(t.Meta.EntityId) },
	]);

	let cellLinks = $derived({
		ModelIncludedPen: (t: Tablet) =>
			(t.Model.IncludedPen ?? []).map((entityId) => ({
				label: penNameMap.get(entityId) ?? entityId,
				href: `${base}/entity/${encodeURIComponent(entityId)}`,
			})),
	});
</script>

<Nav />
<SubNav tabs={tabletTabs} />
<EntityExplorer
	title="Tablets"
	entityType="tablets"
	entityLabel="tablets"
	compareAs={{ kind: 'tablets', type: 'model', noun: 'tablets' }}
	data={data.tablets}
	fields={TABLET_FIELDS}
	fieldGroups={TABLET_FIELD_GROUPS}
	defaultColumns={TABLET_DEFAULT_COLUMNS}
	defaultView={TABLET_DEFAULT_VIEW}
	detailBasePath="/entity"
	linkField="ModelName"
	{cellLinks}
	defaultFilterField="Brand"
	quickFilterFields={['Brand', 'ModelType', 'DigitizerSizeCategory']}
	alwaysSearchFields={['AlternateNames']}
	filterPresets={TABLET_FILTER_PRESETS}
	flaggedIds={flaggedSet}
	onToggleFlag={toggleFlag}
	{rowToggles}
/>
