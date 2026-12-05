<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import type { AnyFieldDisplayDef } from '@thesevenpens/queriton';

	interface QuickFilterOption {
		fieldDef: AnyFieldDisplayDef;
		/** `value` is what the filter compares (getValue); `label` is what
		 * the dropdown shows (getDisplayValue when the field has one). */
		values: { value: string; label: string }[];
	}

	let {
		searchText = $bindable(),
		quickFilters = $bindable(),
		quickFilterOptions,
	}: {
		searchText: string;
		quickFilters: Record<string, string>;
		quickFilterOptions: QuickFilterOption[];
	} = $props();

	let isDirty = $derived(searchText !== '' || Object.values(quickFilters).some((v) => v !== ''));

	function clear() {
		searchText = '';
		quickFilters = {};
	}
</script>

<div class="search-bar">
	<div class="input-wrap">
		<input type="text" placeholder="Search..." bind:value={searchText} />
		{#if searchText !== ''}
			<button class="input-clear" onclick={() => (searchText = '')} aria-label="Clear search"
				>×</button
			>
		{/if}
	</div>
	{#each quickFilterOptions as qf (qf.fieldDef.key)}
		<select bind:value={quickFilters[qf.fieldDef.key]}>
			<!-- "Any brand", not "All Brand": the label is a singular field name. -->
			<option value="">Any {qf.fieldDef.label.toLowerCase()}</option>
			{#each qf.values as v (v.value)}
				<option value={v.value}>{v.label}</option>
			{/each}
		</select>
	{/each}
	{#if isDirty}
		<Button variant="subtle" onclick={clear}>Clear</Button>
	{/if}
</div>

<style>
	/* Its controls join the toolbar's filter row directly, so they wrap
	   one at a time on narrow screens instead of overflowing as a block. */
	.search-bar {
		display: contents;
	}

	.input-wrap {
		position: relative;
		display: inline-flex;
		align-items: center;
	}

	.search-bar input[type='text'] {
		box-sizing: border-box;
		height: var(--control-height);
		padding: 0 26px 0 10px;
		font-size: 13px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-input);
		color: var(--text);
		width: 260px;
	}

	.search-bar input[type='text']:focus {
		outline: none;
		border-color: var(--accent);
	}

	.input-clear {
		position: absolute;
		right: 6px;
		background: none;
		border: none;
		cursor: pointer;
		color: var(--text-muted);
		font-size: 16px;
		line-height: 1;
		padding: 0 2px;
		display: flex;
		align-items: center;
	}

	.input-clear:hover {
		color: var(--text);
	}

	.search-bar select {
		box-sizing: border-box;
		height: var(--control-height);
		padding: 0 10px;
		font-size: 13px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-input);
		color: var(--text);
	}

	.search-bar select:focus {
		outline: none;
		border-color: var(--accent);
	}
</style>
