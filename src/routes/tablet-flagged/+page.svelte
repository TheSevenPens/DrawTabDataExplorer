<script lang="ts">
	// Flagged tablets and tablet families — the inbox the Compare workspace
	// offers (#373). Each kind is the same EntityExplorer as its own list page
	// (/tablets, /tablet-families), narrowed to what is flagged, so the toolbar,
	// columns and views behave exactly as they do there.
	import { base, resolve } from '$app/paths';
	import type { Tablet } from '$data/lib/drawtab-loader.js';
	import {
		TABLET_FIELDS,
		TABLET_FIELD_GROUPS,
		TABLET_DEFAULT_COLUMNS,
		TABLET_DEFAULT_VIEW,
	} from '$data/lib/entities/tablet-fields.js';
	import {
		TABLET_FAMILY_FIELDS,
		TABLET_FAMILY_FIELD_GROUPS,
		TABLET_FAMILY_DEFAULT_COLUMNS,
		TABLET_FAMILY_DEFAULT_VIEW,
	} from '$data/lib/entities/tablet-family-fields.js';
	import Button from '$lib/components/Button.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import EntityExplorer from '$lib/components/EntityExplorer.svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SectionHeader from '$lib/components/SectionHeader.svelte';
	import SubNav from '$lib/components/SubNav.svelte';
	import TabletPicker from '$lib/components/TabletPicker.svelte';
	import { TABLET_FILTER_PRESETS, TABLET_FAMILY_FILTER_PRESETS } from '$lib/filter-presets.js';
	import {
		flaggedTablets,
		flaggedTabletFamilies,
		flaggedCount,
		toggleFlag,
		toggleFlaggedTabletFamily,
		clearFlags,
		clearFlaggedTabletFamilies,
	} from '$lib/flagged-store.js';
	import { tabletSubNavTabs } from '$lib/nav/subnav-tabs.js';
	import { buildPenNameMap } from '$lib/pen-helpers.js';

	let { data } = $props();

	let tabletTabs = $derived(tabletSubNavTabs({ flaggedCount: $flaggedCount }));
	let tablets: Tablet[] = $derived(data.tablets as Tablet[]);
	let showPicker = $state(false);

	let flaggedTabletSet = $derived(new Set($flaggedTablets.map((id) => id.toLowerCase())));
	let flaggedFamilySet = $derived(new Set($flaggedTabletFamilies.map((id) => id.toLowerCase())));
	let flaggedTabletRows = $derived(
		tablets.filter((t) => flaggedTabletSet.has(t.Meta.EntityId.toLowerCase())),
	);
	let flaggedFamilyRows = $derived(
		data.families.filter((f) => flaggedFamilySet.has(f.EntityId.toLowerCase())),
	);

	// Same Included Pen links as /tablets.
	let penNameMap = $derived(buildPenNameMap(data.pens));
	let cellLinks = $derived({
		ModelIncludedPen: (t: Tablet) =>
			(t.Model.IncludedPen ?? []).map((entityId) => ({
				label: penNameMap.get(entityId) ?? entityId,
				href: `${base}/entity/${encodeURIComponent(entityId)}`,
			})),
	});

	function clearAll() {
		clearFlags();
		clearFlaggedTabletFamilies();
	}
</script>

<Nav />
<SubNav tabs={tabletTabs} />
<h1 class="sr-only">Flagged Tablets</h1>

<div class="header">
	<p class="meta">
		{$flaggedCount} item{$flaggedCount === 1 ? '' : 's'} flagged. Flags are an inbox for
		<a href={resolve('/compare/tablets')}>compare</a>, where they can be added to a comparison.
	</p>
	<div class="actions">
		<Button variant="secondary" onclick={() => (showPicker = true)}>+ flag a tablet</Button>
		{#if $flaggedCount > 0}
			<Button variant="danger" onclick={clearAll}>Clear all flags</Button>
		{/if}
	</div>
</div>

{#if flaggedTabletRows.length === 0 && flaggedFamilyRows.length === 0}
	<EmptyState>
		Nothing flagged yet. Flag tablets from the <a href={resolve('/tablets')}>tablets list</a>, a
		tablet page, or a tablet family page.
	</EmptyState>
{/if}

{#if flaggedTabletRows.length > 0}
	<section>
		<SectionHeader title="Tablets" count={flaggedTabletRows.length} />
		<EntityExplorer
			title="Flagged tablets"
			entityType="tablets"
			entityLabel="tablets"
			compareAs={{ kind: 'tablets', type: 'model', noun: 'tablets' }}
			data={flaggedTabletRows}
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
			flaggedIds={flaggedTabletSet}
			onToggleFlag={toggleFlag}
		/>
	</section>
{/if}

{#if flaggedFamilyRows.length > 0}
	<section>
		<SectionHeader title="Tablet families" count={flaggedFamilyRows.length} />
		<EntityExplorer
			title="Flagged tablet families"
			entityType="tablet-families"
			entityLabel="tablet families"
			compareAs={{ kind: 'tablets', type: 'family', noun: 'tablet families' }}
			data={flaggedFamilyRows}
			fields={TABLET_FAMILY_FIELDS}
			fieldGroups={TABLET_FAMILY_FIELD_GROUPS}
			defaultColumns={TABLET_FAMILY_DEFAULT_COLUMNS}
			defaultView={TABLET_FAMILY_DEFAULT_VIEW}
			linkField="FamilyName"
			detailBasePath="/entity"
			defaultFilterField="FamilyName"
			quickFilterFields={['Brand', 'ModelType']}
			filterPresets={TABLET_FAMILY_FILTER_PRESETS}
			flaggedIds={flaggedFamilySet}
			onToggleFlag={toggleFlaggedTabletFamily}
		/>
	</section>
{/if}

{#if showPicker && tablets.length > 0}
	<TabletPicker
		allTablets={tablets}
		flaggedIds={$flaggedTablets}
		onclose={() => (showPicker = false)}
	/>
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

	.actions {
		display: flex;
		gap: 8px;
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
