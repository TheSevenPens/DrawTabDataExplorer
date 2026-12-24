<script lang="ts">
	import { base } from '$app/paths';
	import {
		type Pen,
		PEN_FIELDS,
		PEN_FIELD_GROUPS,
		PEN_DEFAULT_COLUMNS,
		PEN_DEFAULT_VIEW,
	} from '$data/lib/entities/pen-fields.js';
	import EntityExplorer from '$lib/components/EntityExplorer.svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SubNav from '$lib/components/SubNav.svelte';
	import {
		flaggedPenModels,
		flaggedPenTotalCount,
		toggleFlaggedPenModel,
	} from '$lib/flagged-store.js';
	import { penSubNavTabs } from '$lib/nav/subnav-tabs.js';
	import { PEN_FILTER_PRESETS } from '$lib/filter-presets.js';
	import type { RowToggle } from '$lib/entity-explorer/row-toggles.js';

	let { data } = $props();

	let penTabs = $derived(penSubNavTabs({ flaggedPenCount: $flaggedPenTotalCount }));

	// flaggedPenModels stores lowercased EntityIds, which matches the lowercase
	// EntityIds the rows expose, so direct Set.has() lookups work.
	let flaggedSet = $derived(new Set($flaggedPenModels));

	const unitsInInventory = PEN_FIELDS.find((f) => f.key === 'UnitsInInventory')!.getValue;
	let rowToggles: RowToggle<Pen>[] = $derived([
		{ id: 'inventory', label: 'In inventory', matches: (p) => Number(unitsInInventory(p)) > 0 },
		{ id: 'flagged', label: 'Flagged', matches: (p) => flaggedSet.has(p.EntityId) },
	]);

	let cellLinks = $derived({
		PenFamily: (p: Pen) => {
			const id = p.PenFamily;
			if (!id) return [];
			return [
				{
					label: data.familyNames[id] ?? id,
					href: `${base}/entity/${encodeURIComponent(id)}`,
				},
			];
		},
	});
</script>

<Nav />
<SubNav tabs={penTabs} />
<EntityExplorer
	title="Pens"
	entityType="pens"
	entityLabel="pens"
	compareAs={{ kind: 'pens', type: 'model', noun: 'pens' }}
	data={data.pens}
	fields={PEN_FIELDS}
	fieldGroups={PEN_FIELD_GROUPS}
	defaultColumns={PEN_DEFAULT_COLUMNS}
	defaultView={PEN_DEFAULT_VIEW}
	linkField="PenName"
	detailBasePath="/entity"
	{cellLinks}
	defaultFilterField="PenFamily"
	quickFilterFields={['Brand']}
	filterPresets={PEN_FILTER_PRESETS}
	flaggedIds={flaggedSet}
	onToggleFlag={toggleFlaggedPenModel}
	{rowToggles}
/>
