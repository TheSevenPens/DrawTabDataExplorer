<script lang="ts">
	// "3.1 ← **3.6** → 4.1 gf · 8 units, 20 readings": min, the median in
	// bold, max — arrows point out from the median. "—" with no data.
	// `medianOnly` draws just "**734.5** gf · 2 readings": a unit's MAX, where
	// the median of its readings is the fair single value.
	import { rangeStatsText, type RangeStats } from '$lib/pressure/range-summary.js';

	let {
		stats,
		counts = false,
		medianOnly = false,
	}: { stats: RangeStats | null; counts?: boolean; medianOnly?: boolean } = $props();
	let t = $derived(stats ? rangeStatsText(stats) : null);
	let readings = $derived(
		stats ? `${stats.readings} ${stats.readings === 1 ? 'reading' : 'readings'}` : '',
	);
</script>

{#if t && medianOnly}<strong>{t.median}</strong> gf<span class="counts">{` · ${readings}`}</span
	>{:else if t}{t.min ? `${t.min} ← ` : ''}<strong>{t.median}</strong>{t.max ? ` → ${t.max}` : ''} gf{#if counts}<span
			class="counts">{` · ${t.counts}`}</span
		>{/if}{:else}—{/if}

<style>
	.counts {
		color: var(--text-muted);
	}
</style>
