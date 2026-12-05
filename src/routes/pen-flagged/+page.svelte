<script lang="ts">
	// Flagged pens, pen families and pen units — the inbox the Compare
	// workspace offers (#373). Each kind is the same EntityExplorer as its own
	// list page (/pens, /pen-families, /pen-inventory), narrowed to what is
	// flagged, so the toolbar, columns and views behave exactly as they do there.
	import { base, resolve } from '$app/paths';
	import {
		type Pen,
		PEN_FIELDS,
		PEN_FIELD_GROUPS,
		PEN_DEFAULT_COLUMNS,
		PEN_DEFAULT_VIEW,
	} from '$data/lib/entities/pen-fields.js';
	import {
		PEN_FAMILY_FIELDS,
		PEN_FAMILY_FIELD_GROUPS,
		PEN_FAMILY_DEFAULT_COLUMNS,
		PEN_FAMILY_DEFAULT_VIEW,
	} from '$data/lib/entities/pen-family-fields.js';
	import {
		INVENTORY_PEN_FIELDS,
		INVENTORY_PEN_FIELD_GROUPS,
		INVENTORY_PEN_DEFAULT_COLUMNS,
		INVENTORY_PEN_DEFAULT_VIEW,
	} from '$data/lib/entities/inventory-pen-fields.js';
	import Button from '$lib/components/Button.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import EntityExplorer from '$lib/components/EntityExplorer.svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SectionHeader from '$lib/components/SectionHeader.svelte';
	import SubNav from '$lib/components/SubNav.svelte';
	import { PEN_FILTER_PRESETS, PEN_FAMILY_FILTER_PRESETS } from '$lib/filter-presets.js';
	import {
		flaggedPenUnits,
		flaggedPenModels,
		flaggedPenFamilies,
		flaggedPenTotalCount,
		toggleFlaggedPenUnit,
		toggleFlaggedPenModel,
		toggleFlaggedPenFamily,
		clearAllPenFlags,
	} from '$lib/flagged-store.js';
	import { inventoryPenCellLinks } from '$lib/inventory-cell-links.js';
	import { penSubNavTabs } from '$lib/nav/subnav-tabs.js';

	let { data } = $props();

	let penTabs = $derived(penSubNavTabs({ flaggedPenCount: $flaggedPenTotalCount }));

	// The flag store keeps lowercase ids. Pen and family EntityIds are
	// lowercase already; inventory IDs are stored uppercase, so the unit set is
	// uppercased to match the rows — same as /pen-inventory.
	let flaggedModelSet = $derived(new Set($flaggedPenModels));
	let flaggedFamilySet = $derived(new Set($flaggedPenFamilies));
	let flaggedUnitSet = $derived(new Set($flaggedPenUnits.map((id) => id.toUpperCase())));

	let modelRows = $derived(data.pens.filter((p) => flaggedModelSet.has(p.EntityId)));
	let familyRows = $derived(data.families.filter((f) => flaggedFamilySet.has(f.EntityId)));
	let unitRows = $derived(
		data.inventoryPens.filter((u) => flaggedUnitSet.has(u.InventoryId.toUpperCase())),
	);

	// Same Family links as /pens.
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
<h1 class="sr-only">Flagged Pens</h1>

<div class="header">
	<p class="meta">
		{$flaggedPenTotalCount} item{$flaggedPenTotalCount === 1 ? '' : 's'} flagged across pens, families
		and units. Flags are an inbox for
		<a href={resolve('/compare/pens')}>compare</a>, where they can be added to a comparison.
	</p>
	{#if $flaggedPenTotalCount > 0}
		<Button variant="danger" onclick={clearAllPenFlags}>Clear all flags</Button>
	{/if}
</div>

{#if modelRows.length === 0 && familyRows.length === 0 && unitRows.length === 0}
	<EmptyState>
		Nothing flagged yet. Flag pens from the <a href={resolve('/pens')}>pens list</a>, a pen or pen
		family page, or the <a href={resolve('/pen-inventory')}>pen inventory</a>.
	</EmptyState>
{/if}

{#if modelRows.length > 0}
	<section>
		<SectionHeader title="Pens" count={modelRows.length} />
		<EntityExplorer
			title="Flagged pens"
			entityType="pens"
			entityLabel="pens"
			compareAs={{ kind: 'pens', type: 'model', noun: 'pens' }}
			data={modelRows}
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
			flaggedIds={flaggedModelSet}
			onToggleFlag={toggleFlaggedPenModel}
		/>
	</section>
{/if}

{#if familyRows.length > 0}
	<section>
		<SectionHeader title="Pen families" count={familyRows.length} />
		<EntityExplorer
			title="Flagged pen families"
			entityType="pen-families"
			entityLabel="pen families"
			compareAs={{ kind: 'pens', type: 'family', noun: 'pen families' }}
			data={familyRows}
			fields={PEN_FAMILY_FIELDS}
			fieldGroups={PEN_FAMILY_FIELD_GROUPS}
			defaultColumns={PEN_FAMILY_DEFAULT_COLUMNS}
			defaultView={PEN_FAMILY_DEFAULT_VIEW}
			linkField="FamilyName"
			detailBasePath="/entity"
			defaultFilterField="EntityId"
			quickFilterFields={['Brand']}
			filterPresets={PEN_FAMILY_FILTER_PRESETS}
			flaggedIds={flaggedFamilySet}
			onToggleFlag={toggleFlaggedPenFamily}
		/>
	</section>
{/if}

{#if unitRows.length > 0}
	<section>
		<SectionHeader title="Pen units" count={unitRows.length} />
		<EntityExplorer
			title="Flagged pen units"
			entityType="inventory-pens"
			entityLabel="pens"
			data={unitRows}
			fields={INVENTORY_PEN_FIELDS}
			fieldGroups={INVENTORY_PEN_FIELD_GROUPS}
			defaultColumns={INVENTORY_PEN_DEFAULT_COLUMNS}
			defaultView={INVENTORY_PEN_DEFAULT_VIEW}
			defaultFilterField="Brand"
			quickFilterFields={['Brand']}
			flaggedIds={flaggedUnitSet}
			onToggleFlag={toggleFlaggedPenUnit}
			cellLinks={inventoryPenCellLinks(data.penNameMap)}
		/>
	</section>
{/if}

<style>
	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 16px;
	}

	.meta {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--type-body);
	}

	section + section {
		margin-top: 32px;
	}
</style>
