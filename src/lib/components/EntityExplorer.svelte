<!-- Agent note: list pages use EntityExplorer + queriton executePipeline; data from +page.ts only. -->
<script lang="ts">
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
		applyQuickFilters,
		applyOwnedOnly,
		applyTextSearch,
	} from '$lib/entity-explorer/search.js';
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
		ownedOnlyFilter,
		flaggedIds,
		onToggleFlag,
		compareAs,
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
		/** When provided, renders an "owned only" checkbox in the SearchBar
		 * that hides rows where the named field's numeric value is 0 or
		 * empty. Used on /tablets and /pens to scope the list to models
		 * we own at least one unit of. */
		ownedOnlyFilter?: { field: string; label: string };
		flaggedIds?: Set<string>;
		onToggleFlag?: (entityId: string) => void;
		/** Turns on row selection with a Compare action bar (#379): which
		 * comparison the rows go to, and whether a row is a model or a family. */
		compareAs?: { kind: CompareKind; type: MemberType; noun: string };
	} = $props();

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
	let ownedOnly = $state(false);
	let showExport = $state(false);

	// SvelteKit reuses this component when query parameters change. Treat an
	// explicit list-link navigation (including Back or a repeated WebMCP
	// query) as a fresh query, without stale search/quick filters narrowing it.
	afterNavigate(({ from, to }) => {
		if (!from?.url || !to?.url || from.url.pathname !== to.url.pathname) return;
		if (
			!['filter', 'sort', 'column'].some(
				(key) => from.url.searchParams.has(key) || to.url.searchParams.has(key),
			)
		)
			return;
		filters = getInitialFilters();
		sorts = getInitialSorts();
		selectedColumns = getInitialColumns();
		searchText = '';
		quickFilters = {};
		ownedOnly = false;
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

		filtered = applyQuickFilters(filtered, quickFilters, fields);

		// "Owned only" toggle — keep rows whose configured counter field is > 0.
		if (ownedOnly && ownedOnlyFilter) {
			filtered = applyOwnedOnly(
				filtered,
				fields.find((f) => f.key === ownedOnlyFilter.field),
			);
		}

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

<div class="title-row">
	<h1 class="sr-only">{title}</h1>
	<span class="results-count">Showing {result.data.length} of {data.length} {entityLabel}</span>
</div>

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
	<SearchBar
		bind:searchText
		bind:quickFilters
		{quickFilterOptions}
		bind:ownedOnly
		ownedOnlyLabel={ownedOnlyFilter?.label}
	/>
	<QueryPipelineBar
		bind:filters
		bind:sorts
		bind:columns={selectedColumns}
		{fields}
		{fieldGroups}
		{defaultFilterField}
		onchange={refresh}
		steps={allSteps}
		{entityType}
		{defaultView}
		onload={loadView}
	/>
	<button class="export-btn" onclick={() => (showExport = true)} title="Export data">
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
	.bar-spacer {
		height: 64px;
	}

	/* The h1 is .sr-only, so this row paints only the count. */
	.title-row {
		display: flex;
		align-items: baseline;
		gap: 16px;
		margin-bottom: 10px;
	}

	.results-count {
		font-size: var(--type-caption);
		color: var(--text-dim);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		white-space: nowrap;
	}

	.export-btn {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 10px;
		font-size: var(--type-micro);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-input);
		color: var(--text-muted);
		cursor: pointer;
	}
	.export-btn:hover {
		border-color: var(--accent);
		color: var(--accent);
	}

	.top-bar {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		margin-bottom: 12px;
	}
</style>
