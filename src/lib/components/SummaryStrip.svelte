<script lang="ts" module>
	export interface SummaryItem {
		label: string;
		value: string | number;
		/** EntityId to link the value to. */
		entityId?: string;
	}
</script>

<script lang="ts">
	// The key facts under a detail page's title (brand, year, counts …), for
	// DetailPageFrame's `summary` — same look as the tablet and pen strips.
	// Items with an empty value are left out.
	import EntityLink from '$lib/components/EntityLink.svelte';

	let { items }: { items: SummaryItem[] } = $props();
	let shown = $derived(items.filter((i) => i.value !== '' && i.value != null));
</script>

<dl class="summary-strip">
	{#each shown as item (item.label)}
		<div class="item">
			<dt>{item.label}</dt>
			<dd>
				{#if item.entityId}<EntityLink entityId={item.entityId}>{item.value}</EntityLink
					>{:else}{item.value}{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	.summary-strip {
		display: flex;
		flex-wrap: wrap;
		gap: 0;
		margin: 0;
		padding: 0;
	}
	.item {
		display: flex;
		flex-direction: column;
		padding: 4px 20px 4px 0;
		min-width: 100px;
	}
	dt {
		font-size: var(--type-micro);
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		color: var(--text-dim);
		margin-bottom: 3px;
	}
	dd {
		margin: 0;
		font-size: var(--type-subhead);
		font-weight: var(--weight-display);
		letter-spacing: var(--track-tight);
		color: var(--text);
	}
</style>
