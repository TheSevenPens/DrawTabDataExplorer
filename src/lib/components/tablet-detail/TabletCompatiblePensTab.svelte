<script lang="ts">
	import { resolve } from '$app/paths';
	import { brandName, type Tablet } from '$data/lib/drawtab-loader.js';
	import { type Pen } from '$data/lib/entities/pen-fields.js';
	import CompatEntityTable, { type CompatRow } from '$lib/components/CompatEntityTable.svelte';
	import { tabletBrandAndName } from '$lib/tablet-helpers.js';
	import { penFullName, comparePenByYearDesc } from '$lib/pen-helpers.js';
	import RangeStatsInline from '$lib/components/RangeStatsInline.svelte';
	import {
		formatRangeStats,
		rangeStatsText,
		type RangeStats,
	} from '$lib/pressure/range-summary.js';

	let {
		tablet,
		compatiblePens,
		inventoryPenCounts = new Map<string, number>(),
		penRanges = {},
	}: {
		tablet: Tablet;
		compatiblePens: Pen[];
		/** PenEntityId → count of that pen model owned in inventory. */
		inventoryPenCounts?: ReadonlyMap<string, number>;
		/** PenEntityId → the pen's IAF / MAX summary (same as its own Basics). */
		penRanges?: Record<string, { iaf: RangeStats | null; max: RangeStats | null }>;
	} = $props();

	const NONE = { iaf: null, max: null };
	const rangeOf = (p: Pen) => penRanges[p.EntityId] ?? NONE;
	// MAX is the median alone — the fair single value across readings.
	const maxText = (s: RangeStats | null) => (s ? `${rangeStatsText(s).median} gf` : '—');

	let sortedPens: Pen[] = $derived([...compatiblePens].sort(comparePenByYearDesc));

	let rows: CompatRow[] = $derived(
		sortedPens.map((p) => ({
			href: resolve('/entity/[entityId]', { entityId: p.EntityId }),
			cells: [
				penFullName(p),
				brandName(p.Brand),
				p.ReleaseYear ?? '',
				inventoryPenCounts.get(p.EntityId) ?? 0,
				{ snippet: iafCell, arg: rangeOf(p).iaf },
				{ snippet: maxCell, arg: rangeOf(p).max },
			],
		})),
	);
</script>

{#snippet iafCell(stats: RangeStats | null)}<RangeStatsInline {stats} />{/snippet}
{#snippet maxCell(stats: RangeStats | null)}<RangeStatsInline {stats} medianOnly />{/snippet}

<CompatEntityTable
	columns={['Pen', 'Brand', 'Year', 'Inventory', 'IAF', 'MAX']}
	{rows}
	emptyMessage="No pen compatibility data available for this tablet."
	exportEntityType="tablet-pens"
	exportTitle={`Compatible Pens — ${tabletBrandAndName(tablet)}`}
	exportFilename={`${tablet.Meta.EntityId}-compatible-pens`}
	exportHeaders={['Pen', 'Entity ID', 'Brand', 'Year', 'Inventory', 'IAF', 'MAX (median)']}
	exportRows={sortedPens.map((p) => [
		penFullName(p),
		p.EntityId,
		brandName(p.Brand),
		p.ReleaseYear ?? '',
		inventoryPenCounts.get(p.EntityId) ?? 0,
		formatRangeStats(rangeOf(p).iaf),
		maxText(rangeOf(p).max),
	])}
/>
