<script lang="ts">
	import EntityLink from '$lib/components/EntityLink.svelte';
	import { brandName, type Tablet, type ISOPaperSize } from '$data/lib/drawtab-loader.js';
	import DetailPageFrame from '$lib/components/DetailPageFrame.svelte';
	import FlagButton from '$lib/components/FlagButton.svelte';
	import CompareMenu from '$lib/compare/CompareMenu.svelte';
	import { type Pen } from '$data/lib/entities/pen-fields.js';
	import { type TabletFamily } from '$data/lib/entities/tablet-family-fields.js';
	import type { InventoryTablet } from '$data/lib/entities/inventory-tablet-fields.js';
	import TabletSizeComparison from '$lib/components/TabletSizeComparison.svelte';
	import ForceProportionsView from '$lib/components/ForceProportionsView.svelte';
	import { flaggedTablets, toggleFlag } from '$lib/flagged-store.js';
	import { tabletFullName } from '$lib/tablet-helpers.js';
	import Tabs, { type Tab } from '$lib/components/Tabs.svelte';
	import { buildPenNameMap } from '$lib/pen-helpers.js';
	import JsonTab from '$lib/components/JsonTab.svelte';
	import TabletModelTab from '$lib/components/tablet-detail/TabletModelTab.svelte';
	import TabletCompatiblePensTab from '$lib/components/tablet-detail/TabletCompatiblePensTab.svelte';
	import TabletInventoryTab from '$lib/components/tablet-detail/TabletInventoryTab.svelte';
	import TabletSimilarTab from '$lib/components/tablet-detail/TabletSimilarTab.svelte';
	import TabletSoftwareTab from '$lib/components/tablet-detail/TabletSoftwareTab.svelte';
	import type { Software } from '$data/lib/entities/software-fields.js';
	import EntityLinksSection from '$lib/components/EntityLinksSection.svelte';
	import RecommendationTab from '$lib/components/RecommendationTab.svelte';
	import { formatPrice, recommendationView } from '$lib/recommendation-view.js';

	let { data } = $props();
	let tablet: Tablet = $derived(data.tablet);
	let links = $derived(tablet.Model.Links ?? []);
	let allTablets: Tablet[] = $derived(data.allTablets);
	let allPens: Pen[] = $derived(data.allPens);
	let compatiblePens: Pen[] = $derived(data.compatiblePens);
	let isoSizes: ISOPaperSize[] = $derived(data.isoSizes);
	let family: TabletFamily | null = $derived(data.family);
	let inventoryUnits: InventoryTablet[] = $derived(data.inventoryUnits ?? []);
	let software: Software[] = $derived(data.software ?? []);
	let recs = $derived(
		recommendationView(data.recs ?? { ratings: [], notes: [], lists: [], prices: [] }),
	);

	let activeTab = $state<
		| 'basics'
		| 'size'
		| 'force'
		| 'pens'
		| 'inventory'
		| 'similar'
		| 'software'
		| 'recs'
		| 'links'
		| 'json'
	>('basics');

	let isPenTablet = $derived(tablet.Model.Type === 'PENTABLET');
	let activeAreaW = $derived(tablet.Digitizer?.Dimensions?.Width ?? 0);
	let activeAreaH = $derived(tablet.Digitizer?.Dimensions?.Height ?? 0);
	let canShowForce = $derived(isPenTablet && activeAreaW > 0 && activeAreaH > 0);

	let penNameMap = $derived(buildPenNameMap(allPens));

	let includedPenItems = $derived(
		(tablet.Model.IncludedPen ?? []).map((id) => ({
			entityId: id,
			name: penNameMap.get(id) ?? id,
		})),
	);
</script>

<DetailPageFrame title={tabletFullName(tablet)}>
	{#snippet actions()}
		<FlagButton
			flagged={$flaggedTablets.includes(tablet.Meta.EntityId)}
			onclick={() => toggleFlag(tablet.Meta.EntityId)}
			label="Flag this tablet for comparison"
		/>
		<CompareMenu
			kind="tablets"
			item={{ type: 'model', id: tablet.Meta.EntityId }}
			family={tablet.Model.Family ? { type: 'family', id: tablet.Model.Family } : undefined}
		/>
	{/snippet}
	{#snippet summary()}
		<section class="basics">
			<dl class="basics-grid">
				<div class="basics-item">
					<dt>Brand</dt>
					<dd>
						<EntityLink entityId={tablet.Model.Brand.toLowerCase()}
							>{brandName(tablet.Model.Brand)}</EntityLink
						>
					</dd>
				</div>
				{#if family}
					<div class="basics-item">
						<dt>Family</dt>
						<dd>
							<EntityLink entityId={family.EntityId}>{family.FamilyName}</EntityLink>
						</dd>
					</div>
				{/if}
				<div class="basics-item">
					<dt>Model ID</dt>
					<dd>{tablet.Model.Id}</dd>
				</div>
				<div class="basics-item">
					<dt>Type</dt>
					<dd>{tablet.Model.Type}</dd>
				</div>
				{#if tablet.Model.ReleaseYear}
					<div class="basics-item">
						<dt>Year</dt>
						<dd>{tablet.Model.ReleaseYear}</dd>
					</div>
				{/if}
				{#if tablet.Model.Status}
					<div class="basics-item">
						<dt>Status</dt>
						<dd>{tablet.Model.Status}</dd>
					</div>
				{/if}
				{#if tablet.Model.Audience}
					<div class="basics-item">
						<dt>Audience</dt>
						<dd>{tablet.Model.Audience}</dd>
					</div>
				{/if}
				{#if recs.rating}
					<div class="basics-item">
						<dt>Seven Pens Rating</dt>
						<dd>{recs.rating.rating}</dd>
					</div>
				{/if}
				{#if recs.current}
					<div class="basics-item">
						<dt>Price (U.S.)</dt>
						<dd>{formatPrice(recs.current.Amount, recs.current.Currency)}</dd>
					</div>
				{/if}
				{#if includedPenItems.length > 0}
					<div class="basics-item">
						<dt>Included Pen</dt>
						<dd>
							{#each includedPenItems as pen, i (pen.entityId)}
								{#if i > 0},
								{/if}
								<EntityLink entityId={pen.entityId}>{pen.name}</EntityLink>
							{/each}
						</dd>
					</div>
				{/if}
			</dl>
		</section>
	{/snippet}
</DetailPageFrame>

<Tabs
	tabs={[
		{ id: 'basics', label: 'Basics' },
		{ id: 'pens', label: 'Pens' },
		{ id: 'inventory', label: 'Inventory', badge: inventoryUnits.length },
		{ id: 'size', label: 'Size' },
		{ id: 'force', label: 'Force Proportions', visible: canShowForce },
		{ id: 'similar', label: 'Similar Tablets' },
		{ id: 'software', label: 'Software', badge: software.length, visible: software.length > 0 },
		{ id: 'recs', label: 'Rating & Price', visible: !recs.isEmpty },
		{ id: 'links', label: 'Links', badge: links.length, visible: links.length > 0 },
		{ id: 'json', label: 'JSON' },
	] satisfies Tab[]}
	bind:active={activeTab}
	hashAliases={{ model: 'basics', specs: 'basics' }}
/>

<section class="tab-content">
	{#if activeTab === 'basics'}
		<TabletModelTab
			{tablet}
			{family}
			{isoSizes}
			includedPens={data.includedPens ?? []}
			lastDriverIds={data.lastDriverIds ?? {}}
		/>
	{:else if activeTab === 'size'}
		<TabletSizeComparison {tablet} {allTablets} {isoSizes} />
	{:else if activeTab === 'force' && canShowForce}
		<ForceProportionsView width={activeAreaW} height={activeAreaH} />
	{:else if activeTab === 'pens'}
		<TabletCompatiblePensTab
			{tablet}
			{compatiblePens}
			inventoryPenCounts={data.inventoryPenCounts ?? new Map()}
			penRanges={data.penRanges ?? {}}
		/>
	{:else if activeTab === 'inventory'}
		<TabletInventoryTab {inventoryUnits} />
	{:else if activeTab === 'similar'}
		<TabletSimilarTab {tablet} {allTablets} />
	{:else if activeTab === 'software'}
		<TabletSoftwareTab {software} tabletEntityId={tablet.Meta.EntityId} />
	{:else if activeTab === 'recs'}
		<RecommendationTab view={recs} />
	{:else if activeTab === 'links'}
		<EntityLinksSection {links} name={tablet.Model.Id} />
	{:else if activeTab === 'json'}
		<JsonTab entity={tablet} />
	{/if}
</section>

<style>
	/* Matches PenDetail: no card, just space and a hairline. */

	.basics-grid {
		display: flex;
		flex-wrap: wrap;
		gap: 0;
		margin: 0;
		padding: 0;
	}

	.basics-item {
		display: flex;
		flex-direction: column;
		padding: 4px 20px 4px 0;
		min-width: 100px;
	}

	.basics-item dt {
		font-size: var(--type-micro);
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		color: var(--text-dim);
		margin-bottom: 3px;
	}

	.basics-item dd {
		font-size: var(--type-subhead);
		font-weight: var(--weight-display);
		letter-spacing: var(--track-tight);
		color: var(--text);
	}

	.tab-content {
		margin-bottom: 24px;
	}
</style>
