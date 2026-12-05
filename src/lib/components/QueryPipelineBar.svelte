<script lang="ts">
	import type { Snippet } from 'svelte';
	import { type AnyFieldDisplayDef, type Step } from '@thesevenpens/queriton';
	import FilterBar from '$lib/components/FilterBar.svelte';
	import SortBar from '$lib/components/SortBar.svelte';
	import ColumnBar from '$lib/components/ColumnBar.svelte';
	import SavedViews from '$lib/components/SavedViews.svelte';
	import { BUILTIN_VIEW_NAME } from '$lib/views.js';
	import type { FilterPreset } from '$lib/filter-presets.js';

	interface FilterItem {
		field: string;
		operator: string;
		value: string;
		disabled?: boolean;
	}

	interface SortItem {
		field: string;
		direction: 'asc' | 'desc';
	}

	let {
		filters = $bindable(),
		sorts = $bindable(),
		columns = $bindable(),
		fields,
		fieldGroups,
		defaultFilterField,
		filterPresets = [],
		onchange,
		steps,
		entityType,
		defaultView,
		onload,
		filterRowStart,
		viewRowEnd,
	}: {
		filters: FilterItem[];
		sorts: SortItem[];
		columns: string[];
		fields: AnyFieldDisplayDef[];
		fieldGroups: string[];
		defaultFilterField?: string;
		filterPresets?: FilterPreset[];
		onchange: () => void;
		steps: Step[];
		entityType: string;
		defaultView: Step[];
		onload: (steps: Step[]) => void;
		/** Row 1 (what's in the result): drawn before the Filters control — the search box and quick filters. */
		filterRowStart?: Snippet;
		/** Row 2 (how it's shown): drawn after Views — the result count and Export. */
		viewRowEnd?: Snippet;
	} = $props();

	let openPanel: 'filter' | 'sort' | 'columns' | 'views' | null = $state(null);
	// Kept here, not in SavedViews: the views panel unmounts when a view loads.
	let selectedViewName = $state(BUILTIN_VIEW_NAME);

	function toggle(name: 'filter' | 'sort' | 'columns' | 'views') {
		openPanel = openPanel === name ? null : name;
	}

	function closeAll() {
		openPanel = null;
	}
</script>

<svelte:window onclick={closeAll} />

<!-- Two rows: row 1 narrows what's in the result (search, quick filters,
     Filters); row 2 controls how it's shown (Sort, Columns, Views) and ends
     with the count and Export. One wrapper so a click anywhere in either row
     doesn't close an open panel. -->
<div class="toolbar" role="none" onclick={(e) => e.stopPropagation()}>
	<div class="toolbar-row filter-row">
		{@render filterRowStart?.()}
		<FilterBar
			bind:filters
			{fields}
			{fieldGroups}
			{defaultFilterField}
			presets={filterPresets}
			isOpen={openPanel === 'filter'}
			{onchange}
			ontoggle={() => toggle('filter')}
		/>
	</div>

	<div class="toolbar-row view-row">
		<SortBar
			bind:sorts
			{fields}
			{fieldGroups}
			isOpen={openPanel === 'sort'}
			{onchange}
			ontoggle={() => toggle('sort')}
		/>

		<ColumnBar
			bind:columns
			{fields}
			{fieldGroups}
			isOpen={openPanel === 'columns'}
			{onchange}
			ontoggle={() => toggle('columns')}
		/>

		<!-- Views -->
		<div class="toolbar-item views-item">
			<button
				class="toolbar-btn views-btn"
				class:open={openPanel === 'views'}
				onclick={() => toggle('views')}
			>
				Views
			</button>
			{#if openPanel === 'views'}
				<div class="panel views-panel">
					<SavedViews
						bind:selectedName={selectedViewName}
						{steps}
						{entityType}
						{defaultView}
						onload={(s) => {
							onload(s);
							openPanel = null;
						}}
					/>
				</div>
			{/if}
		</div>
		{@render viewRowEnd?.()}
	</div>
</div>

<style>
	.toolbar {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.toolbar-row {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-wrap: wrap;
	}

	/* The search box and quick filters keep their own spacing from Filters. */
	.filter-row {
		gap: 8px;
	}

	.toolbar-item {
		position: relative;
	}

	.toolbar-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 5px 10px;
		font-size: 13px;
		min-height: 28px;
		border: 1px solid var(--border);
		border-radius: 4px;
		background: var(--bg-input);
		color: var(--text-muted);
		cursor: pointer;
		white-space: nowrap;
		line-height: 1;
	}

	.toolbar-btn:hover,
	.toolbar-btn.open {
		border-color: var(--text-dim);
		color: var(--text);
		background: var(--hover-bg);
	}

	.panel {
		position: absolute;
		top: calc(100% + 4px);
		z-index: 100;
		background: var(--bg-card);
		border: 1px solid var(--border-light);
		border-radius: 6px;
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
		padding: 10px 12px;
		min-width: 260px;
	}

	.views-item .panel {
		left: auto;
		right: 0;
		min-width: 360px;
	}
</style>
