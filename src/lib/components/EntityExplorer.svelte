<!-- Agent note: list pages use EntityExplorer + queriton executePipeline; data from +page.ts only. -->
<script lang="ts">
	import type { FilterPreset } from '$lib/filter-presets.js';
	import {
		type Step,
		type FilterStep as FilterStepType,
		type SortStep as SortStepType,
		type SelectStep as SelectStepType,
		type AnyFieldDisplayDef,
		executePipeline,
	} from '@thesevenpens/queriton';
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import QueryPipelineBar from '$lib/components/QueryPipelineBar.svelte';
	import ResultsTable from '$lib/components/ResultsTable.svelte';
	import CompareSelectionBar from '$lib/compare/CompareSelectionBar.svelte';
	import type { CompareKind, MemberType } from '$lib/compare/model';
	import { setAll, toggleOne } from '$lib/selection.js';
	import SearchBar from '$lib/components/SearchBar.svelte';
	import ExportDialog from '$lib/components/ExportDialog.svelte';
	import { loadColumnWidths, saveColumnWidths } from '$lib/column-widths.js';
	import type { CellLinks } from '$lib/table-types.js';
	import {
		buildActiveSteps,
		type FilterItem,
		type SortItem,
	} from '$lib/entity-explorer/view-state.js';
	import {
		applyChoiceFilter,
		applyQuickFilters,
		applyTextSearch,
		type ListValues,
	} from '$lib/entity-explorer/search.js';
	import {
		applyRowToggles,
		parseShowParams,
		type RowToggle,
	} from '$lib/entity-explorer/row-toggles.js';
	import { cellText } from '$lib/cell-text.js';
	import { strippedCandidates } from '$lib/search-match.js';
	import { migrateFilterValue } from '$lib/filter-value-migrations.js';
	import { parseFilterParams, parseSortParams, parseColumnParams } from '$lib/filter-url.js';
	import { unitPreference } from '$lib/unit-store.js';

	let {
		title,
		entityType,
		entityLabel,
		data,
		fields,
		fieldGroups,
		defaultColumns,
		defaultView,
		detailBasePath = '',
		linkField = 'EntityId',
		cellLinks = {} as CellLinks,
		quickFilterFields = [],
		defaultFilterField,
		alwaysSearchFields = [],
		filterPresets = [],
		flaggedIds,
		onToggleFlag,
		compareAs,
		rowToggles = [],
		quickFilterLists = {},
		choiceFilter,
	}: {
		/** Page title. Rendered for assistive tech and the document
		 * outline only — the Metro Nav already states the section in
		 * type, so painting it again here was pure duplication. */
		title: string;
		entityType: string;
		entityLabel: string;
		// Heterogeneous entity rows (Tablet/Pen/inventory/compat/…). Kept as
		// `any[]` at this boundary: callers pass interface-typed arrays that
		// aren't assignable to `Record<string, unknown>`, and rows are only ever
		// read through `fields[].getValue`. See table-types.ts / issue #221.
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		data: any[];
		fields: AnyFieldDisplayDef[];
		fieldGroups: string[];
		defaultColumns: string[];
		defaultView: Step[];
		detailBasePath?: string;
		linkField?: string;
		cellLinks?: CellLinks;
		quickFilterFields?: string[];
		defaultFilterField?: string;
		/** Field keys to always include in text search even when not in
		 * the user's visible columns (e.g. AlternateNames on tablets). */
		alwaysSearchFields?: string[];
		/** Ready-made filters offered in the Filters panel ("Quick filters").
		 * Picking one appends ordinary filter steps — see $lib/filter-presets. */
		filterPresets?: FilterPreset[];
		flaggedIds?: Set<string>;
		onToggleFlag?: (entityId: string) => void;
		/** Turns on row selection with a Compare action bar (#379): which
		 * comparison the rows go to, and whether a row is a model or a family. */
		compareAs?: { kind: CompareKind; type: MemberType; noun: string };
		/** On/off toolbar toggles ("In inventory", "Flagged") that narrow the
		 * rows. See $lib/entity-explorer/row-toggles. */
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		rowToggles?: RowToggle<any>[];
		/** Quick-filter fields whose value is a list (software Pricing): the
		 * dropdown offers each value once and matches by membership. */
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		quickFilterLists?: ListValues<any>;
		/** A row of one-click buttons above the toolbar (the apps list's
		 * platforms). `valuesOf` gives the option values a row matches. */
		choiceFilter?: {
			label: string;
			options: readonly { value: string; label: string }[];
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			valuesOf: (row: any) => readonly string[];
		};
	} = $props();

	let choice = $state('');

	let selectedIds = $state(new Set<string>());

	function getInitialColumns(): string[] {
		const urlColumns = parseColumnParams(page.url.searchParams).filter((key) =>
			fields.some((field) => field.key === key),
		);
		if (urlColumns.length) return urlColumns;
		const parsed = JSON.parse(JSON.stringify(defaultView)) as Step[];
		const selectStep = parsed.find((s): s is SelectStepType => s.kind === 'select');
		return selectStep ? selectStep.fields : [...defaultColumns];
	}

	function getInitialFilters(): FilterItem[] {
		// Check URL for ?filter=Field:operator:value params
		const urlFilters = parseFilterParams(page.url.searchParams);
		if (urlFilters.length > 0) {
			// Old links may carry a display label (Brand:==:Wacom) — #332.
			return urlFilters.map((f) => ({
				...f,
				value: migrateFilterValue(f.field, f.operator, f.value),
			}));
		}
		const parsed = JSON.parse(JSON.stringify(defaultView)) as Step[];
		return parsed
			.filter((s): s is FilterStepType => s.kind === 'filter')
			.map((s) => ({ field: s.field, operator: s.operator, value: s.value }));
	}

	function getInitialSorts(): SortItem[] {
		const urlSorts = parseSortParams(page.url.searchParams).filter((sort) =>
			fields.some((field) => field.key === sort.field),
		);
		if (urlSorts.length) return urlSorts;
		const parsed = JSON.parse(JSON.stringify(defaultView)) as Step[];
		return parsed
			.filter((s): s is SortStepType => s.kind === 'sort')
			.map((s) => ({ field: s.field, direction: s.direction }));
	}

	let filters: FilterItem[] = $state(getInitialFilters());
	let sorts: SortItem[] = $state(getInitialSorts());
	let selectedColumns: string[] = $state(getInitialColumns());
	let columnWidths: Record<string, number> = $state({});
	let tick = $state(0);
	let searchText = $state('');
	let quickFilters: Record<string, string> = $state({});
	// Toggles a link switched on (?show=flagged) — read once, like the
	// initial filters; later clicks are local state.
	function getInitialToggles(): Set<string> {
		return parseShowParams(page.url.searchParams, rowToggles);
	}
	let activeToggles = $state(getInitialToggles());
	let showExport = $state(false);

	// SvelteKit reuses this component when query parameters change. Treat an
	// explicit list-link navigation (including Back or a repeated WebMCP
	// query) as a fresh query, without stale search/quick filters narrowing it.
	afterNavigate(({ from, to }) => {
		if (!from?.url || !to?.url || from.url.pathname !== to.url.pathname) return;
		if (
			!['filter', 'sort', 'column', 'show'].some(
				(key) => from.url.searchParams.has(key) || to.url.searchParams.has(key),
			)
		)
			return;
		filters = getInitialFilters();
		sorts = getInitialSorts();
		selectedColumns = getInitialColumns();
		searchText = '';
		quickFilters = {};
		activeToggles = parseShowParams(to.url.searchParams, rowToggles);
		selectedIds = new Set();
	});

	interface QuickFilterOption {
		fieldDef: AnyFieldDisplayDef;
		values: { value: string; label: string }[];
	}

	let quickFilterOptions = $derived.by((): QuickFilterOption[] => {
		return quickFilterFields
			.map((key) => {
				const fieldDef = fields.find((f) => f.key === key);
				if (!fieldDef) return null;
				// Filter on the stored value, but show its display label: pen Brand
				// stores "XPPEN" and the dropdown should say "XP-Pen" (#332).
				const labels = new Map<string, string>();
				const list = quickFilterLists[key];
				if (list) {
					// A list field: offer each member once, labelled through the
					// field's own display text for that single value.
					for (const row of data) {
						for (const v of list(row)) {
							if (!labels.has(v)) labels.set(v, fieldDef.getDisplayValue?.({ [key]: [v] }) || v);
						}
					}
					const values = [...labels].map(([value, label]) => ({ value, label }));
					values.sort((a, b) => a.label.localeCompare(b.label));
					return { fieldDef, values };
				}
				for (const row of data) {
					const v = String(fieldDef.getValue(row) ?? '').trim();
					if (!v || v === '-' || labels.has(v)) continue;
					labels.set(v, fieldDef.getDisplayValue ? fieldDef.getDisplayValue(row) : v);
				}
				const values = [...labels].map(([value, label]) => ({ value, label }));
				values.sort((a, b) => a.label.localeCompare(b.label));
				return { fieldDef, values };
			})
			.filter(Boolean) as QuickFilterOption[];
	});

	onMount(() => {
		columnWidths = loadColumnWidths(entityType);
	});

	function onWidthChange() {
		saveColumnWidths(entityType, columnWidths);
	}

	let allSteps = $derived.by((): Step[] => {
		void tick;
		return buildActiveSteps(filters, sorts, selectedColumns);
	});

	let pipelineResult = $derived.by(() => {
		return executePipeline(data, allSteps, fields, defaultColumns);
	});

	let result = $derived.by(() => {
		const r = pipelineResult;
		let filtered = r.data;

		filtered = applyQuickFilters(filtered, quickFilters, fields, quickFilterLists);
		if (choiceFilter) filtered = applyChoiceFilter(filtered, choice, choiceFilter.valuesOf);
		filtered = applyRowToggles(filtered, rowToggles, activeToggles);

		// Search across visible fields plus any always-search fields the parent
		// flagged (force-included even when their column is hidden).
		if (searchText.trim()) {
			const visibleDefs = r.visibleFields
				.map((key) => fields.find((f) => f.key === key))
				.filter((f): f is AnyFieldDisplayDef => Boolean(f));
			const alwaysDefs = fields.filter(
				(f) => alwaysSearchFields.includes(f.key) && !r.visibleFields.includes(f.key),
			);
			// Search the text the table actually draws, not just the stored
			// value — see $lib/cell-text.ts. Without this the Tablet column on
			// the inventory pages says "Cintiq Pro 27" while search reads
			// "wacom.tablet.dth271", and typing what you see finds nothing.
			const textOptions = { cellLinks, unitPreference: $unitPreference };
			filtered = applyTextSearch(
				filtered,
				searchText,
				[...visibleDefs, ...alwaysDefs],
				(row, f) => cellText(row, f, textOptions),
				(row, f) => strippedCandidates(row, f, textOptions),
			);
		}

		return { ...r, data: filtered };
	});

	function refresh() {
		tick++;
	}

	function loadView(loaded: Step[]) {
		const selectStep = loaded.find((s): s is SelectStepType => s.kind === 'select');
		selectedColumns = selectStep ? [...selectStep.fields] : [...defaultColumns];
		filters = loaded
			.filter((s): s is FilterStepType => s.kind === 'filter')
			.map((s) => ({ field: s.field, operator: s.operator, value: s.value }));
		sorts = loaded
			.filter((s): s is SortStepType => s.kind === 'sort')
			.map((s) => ({ field: s.field, direction: s.direction }));
		refresh();
	}
</script>

<h1 class="sr-only">{title}</h1>

{#if showExport}
	<ExportDialog
		allData={data}
		filteredData={result.data}
		allFields={fields}
		visibleFields={result.visibleFields}
		{entityType}
		onclose={() => (showExport = false)}
	/>
{/if}

<div class="top-bar">
	{#if choiceFilter}
		<div class="choice-row" role="group" aria-label={choiceFilter.label}>
			<span class="choice-label">{choiceFilter.label}</span>
			<button class="toolbar-btn" aria-pressed={choice === ''} onclick={() => (choice = '')}
				>All</button
			>
			{#each choiceFilter.options as o (o.value)}
				<button
					class="toolbar-btn"
					aria-pressed={choice === o.value}
					onclick={() => (choice = choice === o.value ? '' : o.value)}>{o.label}</button
				>
			{/each}
		</div>
	{/if}
	<QueryPipelineBar
		bind:filters
		bind:sorts
		bind:columns={selectedColumns}
		{fields}
		{fieldGroups}
		{defaultFilterField}
		{filterPresets}
		onchange={refresh}
		steps={allSteps}
		{entityType}
		{defaultView}
		onload={loadView}
	>
		{#snippet filterRowStart()}
			<SearchBar bind:searchText bind:quickFilters {quickFilterOptions} />
			{#each rowToggles as t (t.id)}
				<button
					class="toolbar-btn"
					aria-pressed={activeToggles.has(t.id)}
					onclick={() => (activeToggles = toggleOne(activeToggles, t.id))}
				>
					{t.label}
				</button>
			{/each}
		{/snippet}
		{#snippet viewRowEnd()}
			<span class="results-count">Showing {result.data.length} of {data.length} {entityLabel}</span>
			<button class="toolbar-btn" onclick={() => (showExport = true)} title="Export data">
				<svg
					width="14"
					height="14"
					viewBox="0 0 16 16"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M8 2v8M5 7l3 3 3-3M2 11v2a1 1 0 001 1h10a1 1 0 001-1v-2" />
				</svg>
				Export
			</button>
		{/snippet}
	</QueryPipelineBar>
</div>

<ResultsTable
	data={result.data}
	visibleFields={result.visibleFields}
	{fields}
	{detailBasePath}
	{linkField}
	{cellLinks}
	bind:columnWidths
	onwidthchange={onWidthChange}
	{flaggedIds}
	{onToggleFlag}
	selectedIds={compareAs ? selectedIds : undefined}
	onToggleSelect={compareAs ? (id) => (selectedIds = toggleOne(selectedIds, id)) : undefined}
	onSelectAll={compareAs ? (ids, on) => (selectedIds = setAll(selectedIds, ids, on)) : undefined}
/>

{#if compareAs && selectedIds.size > 0}
	<!-- Room for the fixed bar, so it never covers the last rows. -->
	<div class="bar-spacer"></div>
	<CompareSelectionBar
		kind={compareAs.kind}
		type={compareAs.type}
		noun={compareAs.noun}
		ids={[...selectedIds]}
		onclear={() => (selectedIds = new Set())}
	/>
{/if}

<style>
	.choice-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-bottom: 10px;
	}

	.choice-label {
		font-size: var(--type-caption);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		color: var(--text-dim);
		margin-right: 4px;
	}

	.bar-spacer {
		height: 64px;
	}

	/* Sits on the view row, just before Export. */
	.results-count {
		margin-left: auto;
		padding-right: 4px;
		font-size: var(--type-caption);
		color: var(--text);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		white-space: nowrap;
	}

	.top-bar {
		margin-bottom: 12px;
	}
</style>
