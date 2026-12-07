<script lang="ts">
	// The Compare "sizes" view for tablets (#373): the compared tablets'
	// digitizer outlines, every tablet of every comparison item (single models
	// and family / group members, each once) in its item's colour. Modes:
	// "stacked" overlays them in one chart; the split modes draw each as its
	// own rectangle at one scale — in a row, in a column, or packed into the
	// page width as a gallery. Their diagonals on the
	// size-category scale are the "size distribution" tab
	// (TabletSizeDistributionView).
	import type { Tablet } from '$data/lib/drawtab-loader.js';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import SegmentedControl from '$lib/components/SegmentedControl.svelte';
	import TabletDimensionComparison from '$lib/components/TabletDimensionComparison.svelte';
	import { tabletBrandAndName } from '$lib/tablet-helpers.js';
	import type { ResolvedColumn } from './resolve';
	import { outlineGroups } from './tablet-sizes';

	let { columns, colors }: { columns: ResolvedColumn<Tablet>[]; colors: string[] } = $props();

	let mode: 'stacked' | 'split-horizontal' | 'split-vertical' | 'split-gallery' = $state('stacked');

	let outlines = $derived(
		outlineGroups(
			columns,
			colors,
			(t) => t.Digitizer?.Dimensions,
			(t) => t.Meta.EntityId,
			tabletBrandAndName,
		),
	);
</script>

{#if outlines.merged.length === 0}
	<EmptyState>None of the compared tablets has digitizer dimensions recorded.</EmptyState>
{:else}
	<section>
		<div class="head">
			<h2>digitizer dimensions</h2>
			<SegmentedControl
				ariaLabel="Outline mode"
				options={[
					{ value: 'stacked', label: 'stacked' },
					{ value: 'split-horizontal', label: 'split horizontal' },
					{ value: 'split-vertical', label: 'split vertical' },
					{ value: 'split-gallery', label: 'split gallery' },
				]}
				bind:value={mode}
			/>
		</div>
		<TabletDimensionComparison
			items={outlines.merged}
			showISO={false}
			stacked={mode === 'stacked'}
			split={mode === 'split-vertical'
				? 'vertical'
				: mode === 'split-gallery'
					? 'gallery'
					: 'horizontal'}
		/>
	</section>
{/if}

<style>
	section {
		margin-top: 20px;
	}

	h2 {
		font-size: var(--type-subhead);
		font-weight: 400;
		letter-spacing: var(--track-tight);
		color: var(--text);
		margin: 0;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 6px;
	}
</style>
