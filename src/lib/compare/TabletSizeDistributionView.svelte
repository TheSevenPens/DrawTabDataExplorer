<script lang="ts">
	// The Compare "size distribution" view for tablets (#373): the compared
	// tablets' diagonals on the size-category scale, one marker per member in
	// its column's colour. The population of all tablets is a context layer
	// (on by default, #380) with its own year filter — the text always says
	// which marks are the comparison. Split out of the Sizes tab (which keeps
	// the digitizer outlines) into a tab of its own.
	import { getDiagonal, type Tablet } from '$data/lib/drawtab-loader.js';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import ValueHistogram from '$lib/components/ValueHistogram.svelte';
	import { unitPreference } from '$lib/unit-store.js';
	import {
		penTabletRangesCm,
		penTabletRangesIn,
		displayRangesCm,
		displayRangesIn,
		mixedRangesCm,
		mixedRangesIn,
		MM_TO_IN,
		MM_TO_CM,
	} from '$lib/tablet-size-ranges.js';
	import type { ResolvedColumn } from './resolve';
	import {
		populationNoun,
		sizeMarkers,
		sizeSubtitle,
		sizeTypeFilter,
		type SizeTypeFilter,
	} from './tablet-sizes';

	let {
		columns,
		colors,
		allTablets,
	}: { columns: ResolvedColumn<Tablet>[]; colors: string[]; allTablets: Tablet[] } = $props();

	let isMetric = $derived($unitPreference === 'metric');
	const currentYear = new Date().getFullYear();
	let compareYears = $state<number | null>(15);
	let showContext = $state(true);

	let typeFilter: SizeTypeFilter = $derived(
		sizeTypeFilter(columns.flatMap((c) => c.models).map((t) => t.Model.Type)),
	);
	let noun = $derived(populationNoun(typeFilter));

	const ofType = (t: Tablet, f: SizeTypeFilter) =>
		f === 'ALL' ||
		(f === 'PENTABLET' ? t.Model.Type === 'PENTABLET' : t.Model.Type !== 'PENTABLET');
	const diag = (t: Tablet) => {
		const d = getDiagonal(t.Digitizer?.Dimensions);
		return d ? (isMetric ? d * MM_TO_CM : d * MM_TO_IN) : null;
	};

	let histValues = $derived(
		allTablets
			.filter((t) => {
				if (!ofType(t, typeFilter)) return false;
				if (compareYears === null) return true;
				const y = parseInt(t.Model.ReleaseYear, 10);
				return isNaN(y) || y >= currentYear - compareYears;
			})
			.map(diag)
			.filter((d): d is number => d !== null),
	);
	let markers = $derived(sizeMarkers(columns, colors, diag, (t) => t.Model.Name));

	let ranges = $derived(
		typeFilter === 'ALL'
			? isMetric
				? mixedRangesCm
				: mixedRangesIn
			: typeFilter === 'PENTABLET'
				? isMetric
					? penTabletRangesCm
					: penTabletRangesIn
				: isMetric
					? displayRangesCm
					: displayRangesIn,
	);
	let subtitle = $derived(
		sizeSubtitle({
			markerCount: markers.length,
			columnCount: columns.length,
			context: showContext ? { noun, years: compareYears, count: histValues.length } : null,
		}),
	);
</script>

{#if markers.length === 0}
	<EmptyState>None of the compared tablets has digitizer dimensions recorded.</EmptyState>
{:else}
	<section>
		<!-- The chart titles itself; the heading stays for screen readers. -->
		<h2 class="sr-only">Diagonal size</h2>
		<ValueHistogram
			title="Diagonal size of the compared tablets"
			{subtitle}
			values={histValues}
			distribution={showContext}
			currentValue={null}
			{ranges}
			unit={isMetric ? ' cm' : '"'}
			binSize={isMetric ? 1 : 0.5}
			bandwidthMultiplier={0.2}
			{markers}
			bind:compareYears
		>
			{#snippet extraControls()}
				<label class="context">
					<input type="checkbox" bind:checked={showContext} />
					show all {noun} for context
				</label>
			{/snippet}
		</ValueHistogram>
	</section>
{/if}

<style>
	section {
		margin-top: 20px;
	}

	.context {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		cursor: pointer;
	}
</style>
