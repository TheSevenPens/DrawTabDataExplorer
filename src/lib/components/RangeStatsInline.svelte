<script lang="ts">
	// "3.1 ← **3.6** → 4.1 gf · 8 units, 20 readings": min, the median in
	// bold, max — arrows point out from the median. "—" with no data.
	import { rangeStatsText, type RangeStats } from '$lib/pressure/range-summary.js';

	let { stats, counts = false }: { stats: RangeStats | null; counts?: boolean } = $props();
	let t = $derived(stats ? rangeStatsText(stats) : null);
</script>

{#if t}{t.min ? `${t.min} ← ` : ''}<strong>{t.median}</strong>{t.max ? ` → ${t.max}` : ''} gf{#if counts}<span
			class="counts">{` · ${t.counts}`}</span
		>{/if}{:else}—{/if}

<style>
	.counts {
		color: var(--text-muted);
	}
</style>
