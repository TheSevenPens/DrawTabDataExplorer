<script lang="ts">
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { resolve } from '$app/paths';
	import { brandName, getDiagonal, type Tablet } from '$data/lib/drawtab-loader.js';
	import DetailPageFrame from '$lib/components/DetailPageFrame.svelte';
	import SummaryStrip from '$lib/components/SummaryStrip.svelte';
	import { yearSpan } from '$lib/year-span.js';
	import { tabletTypeLabel } from '$lib/tablet-analysis/helpers.js';
	import FlagButton from '$lib/components/FlagButton.svelte';
	import CompareMenu from '$lib/compare/CompareMenu.svelte';
	import { flaggedTabletFamilies, toggleFlaggedTabletFamily } from '$lib/flagged-store.js';
	import {
		type TabletFamily,
		TABLET_FAMILY_FIELDS,
		TABLET_FAMILY_FIELD_GROUPS,
	} from '$data/lib/entities/tablet-family-fields.js';
	import DetailView from '$lib/components/DetailView.svelte';
	import ValueHistogram, {
		type HistogramRange,
		type HistogramMarker,
	} from '$lib/components/ValueHistogram.svelte';
	import TabletDimensionComparison from '$lib/components/TabletDimensionComparison.svelte';
	import { unitPreference } from '$lib/unit-store.js';
	import {
		penTabletRangesCm,
		penTabletRangesIn,
		displayRangesCm,
		displayRangesIn,
		MM_TO_IN,
		MM_TO_CM,
	} from '$lib/tablet-size-ranges.js';

	let { data } = $props();
	let family: TabletFamily = $derived(data.family);
	let familyTablets: Tablet[] = $derived(data.familyTablets);
	let allTablets: Tablet[] = $derived(data.allTablets);
	let dimsItems = $derived(
		familyTablets
			.filter(
				(t) => t.Digitizer?.Dimensions?.Width != null && t.Digitizer?.Dimensions?.Height != null,
			)
			.map((t) => ({ dims: t.Digitizer!.Dimensions!, label: t.Model.Name })),
	);

	let isMetric = $derived($unitPreference === 'metric');

	let familyType = $derived(
		familyTablets.find((t) => getDiagonal(t.Digitizer?.Dimensions) !== null)?.Model.Type ??
			'PENTABLET',
	);

	let histogramRanges = $derived<HistogramRange[]>(
		familyType === 'PENTABLET'
			? isMetric
				? penTabletRangesCm
				: penTabletRangesIn
			: isMetric
				? displayRangesCm
				: displayRangesIn,
	);

	let histogramValues = $derived(
		allTablets
			.filter((t) => t.Model.Type === familyType)
			.map((t) => {
				const d = getDiagonal(t.Digitizer?.Dimensions);
				return d ? (isMetric ? d * MM_TO_CM : d * MM_TO_IN) : null;
			})
			.filter((d): d is number => d !== null),
	);

	let stackedDims = $state(false);

	let histogramMarkers = $derived<HistogramMarker[]>(
		familyTablets
			.map((t) => {
				const d = getDiagonal(t.Digitizer?.Dimensions);
				if (!d) return null;
				return { value: isMetric ? d * MM_TO_CM : d * MM_TO_IN, label: t.Model.Name };
			})
			.filter((m): m is HistogramMarker => m !== null),
	);
</script>

<DetailPageFrame title={family.FamilyName}>
	{#snippet actions()}
		<FlagButton
			flagged={$flaggedTabletFamilies.includes(family.EntityId.toLowerCase())}
			onclick={() => toggleFlaggedTabletFamily(family.EntityId)}
			label="Flag this tablet family"
		/>
		<CompareMenu
			kind="tablets"
			item={{ type: 'family', id: family.EntityId }}
			members={familyTablets.map((t) => ({ type: 'model' as const, id: t.Meta.EntityId }))}
		/>
	{/snippet}
	{#snippet summary()}
		<SummaryStrip
			items={[
				{ label: 'Brand', value: brandName(family.Brand), entityId: family.Brand.toLowerCase() },
				{
					label: 'Type',
					value: [...new Set(familyTablets.map((t) => tabletTypeLabel(t.Model.Type)))].join(', '),
				},
				{ label: 'Tablets', value: familyTablets.length },
				{ label: 'Years', value: yearSpan(familyTablets.map((t) => t.Model.ReleaseYear)) },
			]}
		/>
	{/snippet}
</DetailPageFrame>
<DetailView item={family} fields={TABLET_FAMILY_FIELDS} fieldGroups={TABLET_FAMILY_FIELD_GROUPS} />

<section class="family-section">
	<h2>Tablets in this Family</h2>
	{#if familyTablets.length > 0}
		<table>
			<thead>
				<tr>
					<th>Model ID</th>
					<th>Name</th>
					<th>Alternate Names</th>
					<th>Type</th>
					<th>Year</th>
					<th>Status</th>
				</tr>
			</thead>
			<tbody>
				{#each familyTablets as tablet (tablet.Meta.EntityId)}
					<tr>
						<td
							><a href={resolve('/entity/[entityId]', { entityId: tablet.Meta.EntityId })}
								>{tablet.Model.Id}</a
							></td
						>
						<td>{tablet.Model.Name}</td>
						<td>{(tablet.Model.AlternateNames ?? []).join(', ')}</td>
						<td>{tablet.Model.Type}</td>
						<td>{tablet.Model.ReleaseYear || ''}</td>
						<td>{tablet.Model.Status || ''}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{:else}
		<EmptyState>No tablets found in this family.</EmptyState>
	{/if}
</section>

{#if histogramMarkers.length > 0}
	<section class="family-section">
		<h2>Size Comparison</h2>
		<ValueHistogram
			title="{family.FamilyName} — active area diagonal"
			values={histogramValues}
			currentValue={null}
			ranges={histogramRanges}
			unit={isMetric ? ' cm' : '"'}
			binSize={isMetric ? 1 : 0.5}
			bandwidthMultiplier={0.2}
			markers={histogramMarkers}
		/>
		<div class="dim-chart-section">
			<div class="dim-chart-header">
				<h3 class="dim-chart-title">Active Area — Family Comparison</h3>
				{#if dimsItems.length > 1}
					<button
						class="stack-toggle"
						class:active={stackedDims}
						onclick={() => (stackedDims = !stackedDims)}
					>
						{stackedDims ? 'Side by side' : 'Stacked'}
					</button>
				{/if}
			</div>
			<TabletDimensionComparison items={dimsItems} showISO={false} stacked={stackedDims} />
		</div>
	</section>
{/if}

<style>
	.family-section {
		margin-top: 32px;
	}

	.family-section h2 {
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
		margin-bottom: 8px;
		padding-bottom: 4px;
		border-bottom: 1px solid var(--border);
	}

	/*
	 * This table used to restate the whole table style locally with
	 * hard-coded light-mode colours (#fff ground, #333 header, #e0e0e0
	 * rules), which overrode the globals and rendered wrong in dark mode.
	 * The shared :global(table) rules in +layout.svelte cover all of it now.
	 */
	td a {
		color: var(--text);
		text-decoration: none;
	}
	tr:hover td a {
		color: var(--accent);
	}

	.dim-chart-section {
		margin-top: 24px;
	}

	.dim-chart-header {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 10px;
	}

	.dim-chart-title {
		font-size: 13px;
		font-weight: 600;
		color: var(--text-muted);
		margin: 0;
	}

	.stack-toggle {
		font-size: var(--type-micro);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		padding: 2px 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-muted);
		cursor: pointer;
	}

	.stack-toggle:hover {
		color: var(--text);
		border-color: var(--text-muted);
	}

	.stack-toggle.active {
		background: var(--hover-bg);
		border-color: var(--link);
		color: var(--text);
	}
</style>
