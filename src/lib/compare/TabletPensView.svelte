<script lang="ts">
	// The Compare "pens" view for tablets: each column's included pens (a
	// family or group pools its members'), with each pen's IAF and MAX as
	// min ← median → max — the tablet page's Included Pen numbers.
	import type { Pen, Tablet } from '$data/lib/drawtab-loader.js';
	import EntityLink from '$lib/components/EntityLink.svelte';
	import RangeStatsInline from '$lib/components/RangeStatsInline.svelte';
	import { penFullName } from '$lib/pen-helpers.js';
	import type { RangeStats } from '$lib/pressure/range-summary.js';
	import type { ResolvedColumn } from './resolve';
	import { columnIncludedPens } from './tablet-pens';

	let {
		columns,
		colors,
		allPens,
		penRanges,
	}: {
		columns: ResolvedColumn<Tablet>[];
		colors: string[];
		allPens: Pen[];
		/** IAF / MAX per included pen, keyed by lowercase EntityId. */
		penRanges: Record<string, { iaf: RangeStats | null; max: RangeStats | null }>;
	} = $props();

	let penById = $derived(new Map(allPens.map((p) => [p.EntityId.toLowerCase(), p])));
	let blocks = $derived(
		columns.map((col) => ({
			col,
			pens: columnIncludedPens(col.models, (t) => t.Model.IncludedPen),
		})),
	);
	// "Included with" only says something when a column has several tablets.
	let showTablets = $derived(columns.some((c) => c.models.length > 1));
</script>

<table class="pens">
	<thead>
		<tr>
			<th scope="col">Pen</th>
			<th scope="col">IAF</th>
			<th scope="col">MAX</th>
			{#if showTablets}<th scope="col">Included with</th>{/if}
		</tr>
	</thead>
	{#each blocks as { col, pens }, i (col.id)}
		<tbody>
			<tr class="column">
				<th scope="rowgroup" colspan={showTablets ? 4 : 3}
					><span class="swatch" style:background={colors[i]} aria-hidden="true"
					></span>{col.name}</th
				>
			</tr>
			{#each pens as row (row.penId)}
				{@const pen = penById.get(row.penId)}
				<tr>
					<td>
						{#if pen}
							<EntityLink entityId={pen.EntityId}>{penFullName(pen)}</EntityLink>
						{:else}
							{row.penId}
						{/if}
					</td>
					<td><RangeStatsInline stats={penRanges[row.penId]?.iaf ?? null} counts /></td>
					<td><RangeStatsInline stats={penRanges[row.penId]?.max ?? null} counts /></td>
					{#if showTablets}
						<td class="with">
							{row.tablets.length === col.models.length && col.models.length > 1
								? 'all'
								: row.tablets.map((t) => t.Model.Name).join(', ')}
						</td>
					{/if}
				</tr>
			{:else}
				<tr>
					<td class="none" colspan={showTablets ? 4 : 3}>No included pen recorded.</td>
				</tr>
			{/each}
		</tbody>
	{/each}
</table>

<style>
	.pens {
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}

	.column th {
		padding-top: 14px;
		font-weight: 600;
		color: var(--text);
		text-transform: none;
		letter-spacing: normal;
	}

	.swatch {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 8px;
	}

	.with,
	.none {
		color: var(--text-muted);
	}
</style>
