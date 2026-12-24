<script lang="ts">
	import {
		PEN_FAMILY_FIELDS,
		PEN_FAMILY_FIELD_GROUPS,
		PEN_FAMILY_DEFAULT_COLUMNS,
		PEN_FAMILY_DEFAULT_VIEW,
	} from '$data/lib/entities/pen-family-fields.js';
	import EntityListLayout from '$lib/components/EntityListLayout.svelte';
	import { PEN_FAMILY_FILTER_PRESETS } from '$lib/filter-presets.js';
	import {
		flaggedPenTotalCount,
		flaggedPenFamilies,
		toggleFlaggedPenFamily,
	} from '$lib/flagged-store.js';
	import type { RowToggle } from '$lib/entity-explorer/row-toggles.js';
	import type { PenFamily } from '$data/lib/drawtab-loader.js';
	import { penSubNavTabs } from '$lib/nav/subnav-tabs.js';

	let { data } = $props();

	let penTabs = $derived(penSubNavTabs({ flaggedPenCount: $flaggedPenTotalCount }));

	let flaggedSet = $derived(new Set($flaggedPenFamilies));
	let rowToggles: RowToggle<PenFamily>[] = $derived([
		{ id: 'flagged', label: 'Flagged', matches: (f) => flaggedSet.has(f.EntityId) },
	]);
</script>

<EntityListLayout
	subNavTabs={penTabs}
	title="Pen Families"
	compareAs={{ kind: 'pens', type: 'family', noun: 'pen families' }}
	entityType="pen-families"
	entityLabel="pen families"
	data={data.families}
	fields={PEN_FAMILY_FIELDS}
	fieldGroups={PEN_FAMILY_FIELD_GROUPS}
	defaultColumns={PEN_FAMILY_DEFAULT_COLUMNS}
	defaultView={PEN_FAMILY_DEFAULT_VIEW}
	linkField="FamilyName"
	detailBasePath="/entity"
	defaultFilterField="EntityId"
	quickFilterFields={['Brand']}
	filterPresets={PEN_FAMILY_FILTER_PRESETS}
	flaggedIds={flaggedSet}
	onToggleFlag={toggleFlaggedPenFamily}
	{rowToggles}
/>
