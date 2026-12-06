<script lang="ts">
	// The Compare "sizes" view for tablets (#373): the compared tablets'
	// digitizer outlines — all together or one set per column, at one shared
	// scale. Their diagonals on the size-category scale are the "size
	// distribution" tab (TabletSizeDistributionView).
	import type { Tablet } from '$data/lib/drawtab-loader.js';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import SegmentedControl from '$lib/components/SegmentedControl.svelte';
	import TabletDimensionComparison from '$lib/components/TabletDimensionComparison.svelte';
	import { tabletBrandAndName } from '$lib/tablet-helpers.js';
	import type { ResolvedColumn } from './resolve';
	import { outlineGroups } from './tablet-sizes';

	let { columns, colors }: { columns: ResolvedColumn<Tablet>[]; colors: string[] } = $props();

	let layout: 'stacked' | 'side' = $state('stacked');
	let grouping = $state<'together' | 'column'>('together');

	let outlines = $derived(
		outlineGroups(
			columns,
			colors,
			(t) => t.Digitizer?.Dimensions,
			(t) => t.Meta.EntityId,
			tabletBrandAndName,
		),
	);
	// Splitting only means something with more than one column to split into.
	let byColumn = $derived(grouping === 'column' && outlines.byColumn.length > 1);
</script>

{#if outlines.together.length === 0}
	<EmptyState>None of the compared tablets has digitizer dimensions recorded.</EmptyState>
{:else}
	<section>
		<div class="head">
			<h2>digitizer dimensions</h2>
			<SegmentedControl
				ariaLabel="Outline layout"
				options={[
					{ value: 'stacked', label: 'stacked' },
					{ value: 'side', label: 'side by side' },
				]}
				bind:value={layout}
			/>
			{#if outlines.byColumn.length > 1}
				<SegmentedControl
					ariaLabel="Outline grouping"
					options={[
						{ value: 'together', label: 'together' },
						{ value: 'column', label: 'by column' },
					]}
					bind:value={grouping}
				/>
			{/if}
		</div>
		{#if byColumn}
			<!-- One chart per column, all at the same mm-to-pixel scale. -->
			<div class="by-column" class:stacked={layout === 'stacked'}>
				{#each outlines.byColumn as g (g.id)}
					<div class="column-outlines">
						<h3>
							<span class="swatch" style:background={g.color} aria-hidden="true"></span>{g.name}
						</h3>
						<TabletDimensionComparison
							items={g.items}
							showISO={false}
							stacked={layout === 'stacked'}
							scaleRefMm={outlines.scaleRefMm}
							title="{g.name} dimensions"
						/>
					</div>
				{/each}
			</div>
		{:else}
			<TabletDimensionComparison
				items={outlines.together}
				showISO={false}
				stacked={layout === 'stacked'}
			/>
		{/if}
	</section>
{/if}

<style>
	section {
		margin-top: 20px;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 6px;
	}

	h2 {
		font-size: var(--type-subhead);
		font-weight: 400;
		letter-spacing: var(--track-tight);
		color: var(--text);
		margin: 0 0 6px 0;
	}

	.head h2 {
		margin: 0;
	}

	.by-column {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	/* Stacks are compact: put them side by side so groups compare at a glance. */
	.by-column.stacked {
		flex-direction: row;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 18px 32px;
	}

	.column-outlines {
		min-width: 0;
	}

	h3 {
		display: flex;
		align-items: center;
		font-size: var(--type-body);
		font-weight: 600;
		color: var(--text);
		margin: 0 0 4px 0;
	}

	.swatch {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 6px;
	}
</style>
