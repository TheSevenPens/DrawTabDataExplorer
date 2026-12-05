<script lang="ts">
	import {
		TABLET_FAMILY_FIELDS,
		TABLET_FAMILY_FIELD_GROUPS,
		TABLET_FAMILY_DEFAULT_COLUMNS,
		TABLET_FAMILY_DEFAULT_VIEW,
	} from '$data/lib/entities/tablet-family-fields.js';
	import EntityListLayout from '$lib/components/EntityListLayout.svelte';
	import { TABLET_FAMILY_FILTER_PRESETS } from '$lib/filter-presets.js';
	import {
		flaggedCount,
		flaggedTabletFamilies,
		toggleFlaggedTabletFamily,
	} from '$lib/flagged-store.js';
	import type { RowToggle } from '$lib/entity-explorer/row-toggles.js';
	import type { TabletFamilyRow } from '$lib/tablet-family-rows.js';
	import { tabletSubNavTabs } from '$lib/nav/subnav-tabs.js';

	let { data } = $props();

	let tabletTabs = $derived(tabletSubNavTabs({ flaggedCount: $flaggedCount }));

	let flaggedSet = $derived(new Set($flaggedTabletFamilies));
	let rowToggles: RowToggle<TabletFamilyRow>[] = $derived([
		{ id: 'flagged', label: 'Flagged', matches: (f) => flaggedSet.has(f.EntityId) },
	]);
</script>

<EntityListLayout
	subNavTabs={tabletTabs}
	title="Tablet Families"
	compareAs={{ kind: 'tablets', type: 'family', noun: 'tablet families' }}
	entityType="tablet-families"
	entityLabel="tablet families"
	data={data.data}
	fields={TABLET_FAMILY_FIELDS}
	fieldGroups={TABLET_FAMILY_FIELD_GROUPS}
	defaultColumns={TABLET_FAMILY_DEFAULT_COLUMNS}
	defaultView={TABLET_FAMILY_DEFAULT_VIEW}
	linkField="FamilyName"
	detailBasePath="/entity"
	defaultFilterField="FamilyName"
	quickFilterFields={['Brand', 'ModelType']}
	filterPresets={TABLET_FAMILY_FILTER_PRESETS}
	flaggedIds={flaggedSet}
	onToggleFlag={toggleFlaggedTabletFamily}
	{rowToggles}
/>
