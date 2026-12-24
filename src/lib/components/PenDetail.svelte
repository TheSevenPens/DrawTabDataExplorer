<script lang="ts">
	import { resolve } from '$app/paths';
	import EntityLink from '$lib/components/EntityLink.svelte';
	import {
		brandName,
		type Tablet,
		type PressureResponse,
		type PressureRange,
	} from '$data/lib/drawtab-loader.js';
	import type { DefectInfo } from '$data/lib/pressure/defects.js';
	import DetailPageFrame from '$lib/components/DetailPageFrame.svelte';
	import { type Pen, PEN_FIELDS, penFamilyName } from '$data/lib/entities/pen-fields.js';
	import { entityHref, withFieldHref } from '$lib/field-links.js';
	import { orderFields, PEN_MODEL_ORDER } from '$lib/basics-field-order.js';
	import { penAgeField } from '$lib/pen-age.js';
	// Model fields in the order the tablet Basics uses too, plus an Age row
	// right after Year (as on the tablet). Basics links the pen's family, as
	// the summary strip above does.
	const ORDERED_FIELDS = orderFields(PEN_FIELDS, PEN_MODEL_ORDER);
	const AFTER_YEAR = ORDERED_FIELDS.findIndex((f) => f.key === 'ReleaseYear') + 1;
	const MODEL_FIELDS = withFieldHref(
		[...ORDERED_FIELDS.slice(0, AFTER_YEAR), penAgeField, ...ORDERED_FIELDS.slice(AFTER_YEAR)],
		'PenFamily',
		(p: Pen) => entityHref(p.PenFamily),
	);
	import type { InventoryPen } from '$data/lib/entities/inventory-pen-fields.js';
	import DetailView from '$lib/components/DetailView.svelte';
	import JsonTab from '$lib/components/JsonTab.svelte';
	import RecommendationTab from '$lib/components/RecommendationTab.svelte';
	import { formatPrice, recommendationView } from '$lib/recommendation-view.js';
	import EntityLinksSection from '$lib/components/EntityLinksSection.svelte';
	import CompatEntityTable, { type CompatRow } from '$lib/components/CompatEntityTable.svelte';
	import Tabs, { type Tab } from '$lib/components/Tabs.svelte';
	import PressureResponseChart from '$lib/components/PressureResponseChart.svelte';
	import SessionStats from '$lib/components/SessionStats.svelte';
	import PressureResponseChartLegendTable from '$lib/components/PressureResponseChartLegendTable.svelte';
	import { theme } from '$lib/theme-store.js';
	import FlagButton from '$lib/components/FlagButton.svelte';
	import CompareMenu from '$lib/compare/CompareMenu.svelte';
	import PressureRangeTab from '$lib/components/PressureRangeTab.svelte';
	import { ALL_UNITS, focusOnUnit, unitFocusOptions } from '$lib/pressure/unit-focus.js';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import RangeStatsInline from '$lib/components/RangeStatsInline.svelte';
	import {
		cleanRangeUnits,
		rangeStats,
		rangeStatsField,
		rangeStatsByUnit,
	} from '$lib/pressure/range-summary.js';
	import {
		tabletFullName,
		buildTabletNameMap,
		buildTabletNameAndIdMap,
		compareTabletByYearDesc,
	} from '$lib/tablet-helpers.js';
	import { penBrandAndName, penFullName, penModelLabel } from '$lib/pen-helpers.js';
	import {
		buildSessionColorsBy,
		buildChartSessions,
		toggleInSet,
		type ColorBy,
	} from '$lib/pressure/chart-session-state.js';
	import { flaggedPenModels, toggleFlaggedPenModel } from '$lib/flagged-store.js';

	let { data } = $props();
	let pen: Pen = $derived(data.pen);
	let compatibleTablets: Tablet[] = $derived(
		[...data.compatibleTablets].sort(compareTabletByYearDesc),
	);
	let includedWithTablets: Tablet[] = $derived(
		[...data.includedWithTablets].sort(compareTabletByYearDesc),
	);
	let allTablets: Tablet[] = $derived(data.allTablets ?? []);
	let tabletNameById = $derived(buildTabletNameMap(allTablets));
	// "Name (Id)" form for the IAF/MAX by-sample Tablet column.
	let tabletNameAndIdById = $derived(buildTabletNameAndIdMap(allTablets));
	let pressureSessions: PressureResponse[] = $derived(data.pressureSessions ?? []);
	let inventoryUnits: InventoryPen[] = $derived(data.inventoryUnits ?? []);
	let recs = $derived(
		recommendationView(data.recs ?? { ratings: [], notes: [], lists: [], prices: [] }),
	);
	// TabletEntityId → count of that model owned in inventory.
	let inventoryTabletCounts: ReadonlyMap<string, number> = $derived(
		data.inventoryTabletCounts ?? new Map(),
	);
	let defectsByInventoryId: ReadonlyMap<string, DefectInfo> = $derived(
		data.defectsByInventoryId ?? new Map(),
	);

	// Coloring axis for the pressure-response overlay. On a single-model
	// page "model" is degenerate (all sessions share PenEntityId) so we
	// only offer Session / Unit / Tablet in the dropdown. The same color
	// map feeds the embedded Piaf and Pmax charts below so the
	// visual reading stays consistent across all three tabs.
	// Basics: IAF and MAX rows at the end of the Model column, the same
	// per-unit summary the IAF / MAX tabs show.
	let iafStats = $derived(
		rangeStats(
			cleanRangeUnits('IAF', pressureSessions, data.iafMeasurements ?? [], defectsByInventoryId),
		),
	);
	// Inventory tab: each unit's own IAF / MAX readings, as recorded.
	let unitIaf = $derived(rangeStatsByUnit('IAF', pressureSessions, data.iafMeasurements ?? []));
	let unitMax = $derived(rangeStatsByUnit('MAX', pressureSessions, data.maxMeasurements ?? []));
	let maxStats = $derived(
		rangeStats(
			cleanRangeUnits('MAX', pressureSessions, data.maxMeasurements ?? [], defectsByInventoryId),
		),
	);
	// IAF and MAX get their own Pressure section, under Model.
	let basicsFields = $derived([
		...MODEL_FIELDS,
		rangeStatsField('IAF', 'Pressure', iafStats),
		rangeStatsField('MAX', 'Pressure', maxStats),
	]);

	// "Unit" dropdown: focus the IAF, MAX and Pressure Response tabs on one
	// inventory unit. A choice that isn't a unit of this pen (after navigating
	// to another pen) falls back to all units.
	let unitOptions = $derived(
		unitFocusOptions(
			inventoryUnits.map((u) => u.InventoryId),
			pressureSessions,
			[...(data.iafMeasurements ?? []), ...(data.maxMeasurements ?? [])],
		),
	);
	let unitChoice = $state(ALL_UNITS);
	// IAF / MAX "Split" choice, kept as you switch between the two tabs.
	let rangeSplit = $state<'none' | 'tablet' | 'date'>('none');
	let focusUnit = $derived(unitOptions.includes(unitChoice) ? unitChoice : ALL_UNITS);
	let focusSessions = $derived(focusOnUnit(pressureSessions, focusUnit, (s) => s.InventoryId));
	let focusIaf = $derived(
		focusOnUnit<PressureRange>(data.iafMeasurements ?? [], focusUnit, (m) => m.PenInventoryId),
	);
	let focusMax = $derived(
		focusOnUnit<PressureRange>(data.maxMeasurements ?? [], focusUnit, (m) => m.PenInventoryId),
	);
	let focusSuffix = $derived(focusUnit === ALL_UNITS ? '' : ` · ${focusUnit}`);
	let focusEntityLabel = $derived(focusUnit === ALL_UNITS ? 'this pen model' : `unit ${focusUnit}`);

	let colorBy = $state<ColorBy>('session');
	let sessionColors = $derived(buildSessionColorsBy(focusSessions, colorBy, $theme));

	let chartSessions = $derived(
		buildChartSessions(focusSessions, {
			colors: sessionColors,
			defectsByInventoryId,
		}),
	);

	let hiddenSessionIds = $state(new Set<string>());

	function toggleSessionVisibility(id: string) {
		hiddenSessionIds = toggleInSet(hiddenSessionIds, id);
	}

	let links = $derived(pen.Links ?? []);
	let activeTab = $state<
		'basics' | 'tablets' | 'inventory' | 'pressure' | 'iaf' | 'max' | 'recs' | 'links' | 'json'
	>('basics');

	function tabletExportRows(tablets: Tablet[]): (string | number)[][] {
		return tablets.map((t) => [
			tabletFullName(t),
			t.Meta.EntityId,
			t.Model.Type,
			t.Model.ReleaseYear ?? '',
			inventoryTabletCounts.get(t.Meta.EntityId) ?? 0,
		]);
	}

	function tabletCompatRows(tablets: Tablet[]): CompatRow[] {
		return tablets.map((t) => ({
			href: resolve('/entity/[entityId]', { entityId: t.Meta.EntityId }),
			cells: [
				tabletFullName(t),
				t.Model.Type,
				t.Model.ReleaseYear ?? '',
				inventoryTabletCounts.get(t.Meta.EntityId) ?? 0,
			],
		}));
	}
</script>

<DetailPageFrame title={penFullName(pen)}>
	{#snippet actions()}
		<FlagButton
			flagged={$flaggedPenModels.includes(pen.EntityId.toLowerCase())}
			onclick={() => toggleFlaggedPenModel(pen.EntityId)}
			label="Flag this pen model"
		/>
		<CompareMenu
			kind="pens"
			item={{ type: 'model', id: pen.EntityId }}
			family={pen.PenFamily ? { type: 'family', id: pen.PenFamily } : undefined}
		/>
	{/snippet}
	{#snippet summary()}
		<section class="basics">
			<dl class="basics-grid">
				<div class="basics-item">
					<dt>Brand</dt>
					<dd>
						<EntityLink entityId={pen.Brand.toLowerCase()}>{brandName(pen.Brand)}</EntityLink>
					</dd>
				</div>
				<div class="basics-item">
					<dt>Name</dt>
					<dd>{pen.PenName}</dd>
				</div>
				<div class="basics-item">
					<dt>Model ID</dt>
					<dd>{pen.PenId}</dd>
				</div>
				{#if pen.ReleaseYear}
					<div class="basics-item">
						<dt>Year</dt>
						<dd>{pen.ReleaseYear}</dd>
					</div>
				{/if}
				{#if pen.PenFamily}
					<div class="basics-item">
						<dt>Family</dt>
						<dd>
							<EntityLink entityId={pen.PenFamily}>{penFamilyName(pen)}</EntityLink>
						</dd>
					</div>
				{/if}
				{#if recs.rating}
					<div class="basics-item">
						<dt>Seven Pens Rating</dt>
						<dd>{recs.rating.rating}</dd>
					</div>
				{/if}
				{#if recs.current}
					<div class="basics-item">
						<dt>Price (U.S.)</dt>
						<dd>{formatPrice(recs.current.Amount, recs.current.Currency)}</dd>
					</div>
				{/if}
			</dl>
		</section>
	{/snippet}
</DetailPageFrame>

<Tabs
	tabs={[
		{ id: 'basics', label: 'Basics' },
		{ id: 'tablets', label: 'Tablets' },
		{ id: 'inventory', label: 'Inventory', badge: inventoryUnits.length },
		{ id: 'iaf', label: 'IAF' },
		{ id: 'max', label: 'MAX' },
		{ id: 'pressure', label: 'Pressure Response' },
		{ id: 'recs', label: 'Rating & Price', visible: !recs.isEmpty },
		{ id: 'links', label: 'Links', badge: links.length, visible: links.length > 0 },
		{ id: 'json', label: 'JSON' },
	] satisfies Tab[]}
	bind:active={activeTab}
	hashAliases={{ model: 'basics', specs: 'basics', included: 'tablets' }}
/>

{#if activeTab === 'basics'}
	<div class="tab-content">
		<!-- Everything about the pen in one place (Model and Specs were two
			 tabs): the model and its physical specs on the left; pressure, sensors and
			 controls on the right. -->
		{#snippet iafCell()}<RangeStatsInline stats={iafStats} counts />{/snippet}
		{#snippet maxCell()}<RangeStatsInline stats={maxStats} counts />{/snippet}
		<div class="basics-cols">
			<div>
				<DetailView item={pen} fields={basicsFields} fieldGroups={['Model', 'Physical']} />
			</div>
			<div>
				<DetailView
					item={pen}
					fields={basicsFields}
					fieldGroups={['Pressure', 'Sensors', 'Controls']}
					cells={{ RangeIAF: iafCell, RangeMAX: maxCell }}
				/>
			</div>
		</div>
	</div>
{/if}

<!-- One Tablets tab: the tablets that ship with this pen, then every tablet
	 it works with. (These were two tabs; #included still lands here.) -->
{#if activeTab === 'tablets'}
	<div class="tab-content">
		<section class="tablet-section">
			<CompatEntityTable
				title="Included with"
				columns={['Tablet', 'Type', 'Year', 'Inventory']}
				rows={tabletCompatRows(includedWithTablets)}
				emptyMessage="No tablets list this pen as included."
				exportEntityType="pen-tablets"
				exportTitle={`Included With — ${penBrandAndName(pen)}`}
				exportFilename={`${pen.EntityId}-included-with-tablets`}
				exportHeaders={['Tablet', 'Entity ID', 'Type', 'Year', 'Inventory']}
				exportRows={tabletExportRows(includedWithTablets)}
			/>
		</section>

		<section class="tablet-section">
			<CompatEntityTable
				title="Compatible tablets"
				columns={['Tablet', 'Type', 'Year', 'Inventory']}
				rows={tabletCompatRows(compatibleTablets)}
				emptyMessage="No tablet compatibility data available for this pen."
				exportEntityType="pen-tablets"
				exportTitle={`Compatible Tablets — ${penBrandAndName(pen)}`}
				exportFilename={`${pen.EntityId}-compatible-tablets`}
				exportHeaders={['Tablet', 'Entity ID', 'Type', 'Year', 'Inventory']}
				exportRows={tabletExportRows(compatibleTablets)}
			/>
		</section>
	</div>
{/if}

{#if activeTab === 'inventory'}
	<div class="tab-content">
		{#if inventoryUnits.length > 0}
			<table class="compat-table">
				<thead>
					<tr>
						<th>Inventory ID</th>
						<th>Tech</th>
						<th>Came With Tablet</th>
						<th>Defective</th>
						<th>IAF</th>
						<th>MAX</th>
					</tr>
				</thead>
				<tbody>
					{#each inventoryUnits as u (u._id)}
						<tr>
							<td><a href={resolve('/pens/inventory/[id]', { id: u._id })}>{u.InventoryId}</a></td>
							<td>{u.PenTech}{u.PenTechSubtype ? ` (${u.PenTechSubtype})` : ''}</td>
							<td>{u.WithTabletInventoryId || ''}</td>
							<td>{(u.Defects?.length ?? 0) > 0 ? 'YES' : ''}</td>
							<td class="range"><RangeStatsInline stats={unitIaf.get(u.InventoryId) ?? null} /></td>
							<td class="range"><RangeStatsInline stats={unitMax.get(u.InventoryId) ?? null} /></td>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<EmptyState>You don't own a unit of this pen model.</EmptyState>
		{/if}
	</div>
{/if}

{#if activeTab === 'recs'}
	<div class="tab-content">
		<RecommendationTab view={recs} />
	</div>
{/if}

<!-- Unit dropdown: drawn in the same row as each tab's own controls
     (Style / Split on IAF and MAX, Color by on Pressure Response). -->
{#snippet unitControl()}
	{#if unitOptions.length > 1}
		<label class="color-by-label">
			Unit
			<select bind:value={unitChoice}>
				<option value={ALL_UNITS}>All units ({unitOptions.length})</option>
				{#each unitOptions as id (id)}
					<option value={id}>{id}</option>
				{/each}
			</select>
		</label>
	{/if}
{/snippet}

{#if activeTab === 'iaf'}
	<div class="tab-content">
		<PressureRangeTab
			metric="IAF"
			pressureSessions={focusSessions}
			{defectsByInventoryId}
			displayName={penFullName(pen) + focusSuffix}
			chartTitlePrefix={pen.PenName + focusSuffix}
			entityLabel={focusEntityLabel}
			measurements={focusIaf}
			penIdById={new Map([[pen.EntityId, pen.PenId]])}
			penLabelById={new Map([[pen.EntityId, penModelLabel(pen)]])}
			tabletNameById={tabletNameAndIdById}
			bind:split={rangeSplit}
			controls={unitOptions.length > 1 ? unitControl : undefined}
		/>
	</div>
{/if}

{#if activeTab === 'max'}
	<div class="tab-content">
		<PressureRangeTab
			metric="MAX"
			pressureSessions={focusSessions}
			{defectsByInventoryId}
			displayName={penFullName(pen) + focusSuffix}
			chartTitlePrefix={pen.PenName + focusSuffix}
			entityLabel={focusEntityLabel}
			measurements={focusMax}
			penIdById={new Map([[pen.EntityId, pen.PenId]])}
			penLabelById={new Map([[pen.EntityId, penModelLabel(pen)]])}
			tabletNameById={tabletNameAndIdById}
			bind:split={rangeSplit}
			controls={unitOptions.length > 1 ? unitControl : undefined}
		/>
	</div>
{/if}

{#if activeTab === 'pressure'}
	<div class="tab-content">
		{#if unitOptions.length > 1 || focusSessions.length > 0}
			<div class="pr-toolbar">
				{@render unitControl()}
				{#if focusSessions.length > 0}
					<p class="pr-summary">
						{focusSessions.length} measurement session{focusSessions.length === 1 ? '' : 's'} for
						{focusUnit === ALL_UNITS ? 'this pen' : `unit ${focusUnit}`}.
					</p>
					<label class="color-by-label">
						Color by
						<select bind:value={colorBy}>
							<option value="session">Session</option>
							<option value="unit">Pen unit</option>
							<option value="tablet">Tablet</option>
						</select>
					</label>
				{/if}
			</div>
		{/if}
		{#if focusSessions.length > 0}
			<PressureResponseChart
				sessions={chartSessions}
				title={`${pen.PenName}${focusSuffix} pressure response`}
				hiddenIds={hiddenSessionIds}
			/>
			<PressureResponseChartLegendTable
				sessions={focusSessions}
				colors={sessionColors}
				hiddenIds={hiddenSessionIds}
				onToggle={toggleSessionVisibility}
				{tabletNameById}
				{defectsByInventoryId}
			/>
			<SessionStats
				sessions={focusSessions}
				title="Aggregated across sessions"
				{defectsByInventoryId}
			/>
		{:else}
			<EmptyState>No pressure response data available for {focusEntityLabel}.</EmptyState>
		{/if}
	</div>
{/if}

{#if activeTab === 'links'}
	<div class="tab-content">
		<EntityLinksSection {links} name={pen.PenId} />
	</div>
{/if}

{#if activeTab === 'json'}
	<div class="tab-content">
		<JsonTab entity={pen} />
	</div>
{/if}

<style>
	.compat-table td.range {
		white-space: nowrap;
	}

	/* Metro drops the card: the key facts are separated from the tabs by
	   space and a single hairline, not by a boxed surface. */
	.basics-grid {
		display: flex;
		flex-wrap: wrap;
		gap: 0;
		margin: 0;
		padding: 0;
	}
	.basics-item {
		display: flex;
		flex-direction: column;
		padding: 4px 20px 4px 0;
		min-width: 100px;
	}
	.basics-item dt {
		font-size: var(--type-micro);
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		color: var(--text-dim);
		margin-bottom: 3px;
	}
	.basics-item dd {
		font-size: var(--type-subhead);
		font-weight: var(--weight-display);
		letter-spacing: var(--track-tight);
		color: var(--text);
	}

	.tab-content {
		margin-bottom: 24px;
	}

	/* Basics: two columns, stacking on narrow screens. */
	.basics-cols {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
		gap: 0 40px;
		align-items: start;
	}
	.basics-cols > div {
		min-width: 0;
	}

	/* The Tablets tab's two lists: clear space between them, so the second
	   heading reads as a new section, not a row of the first table. */
	.tablet-section + .tablet-section {
		margin-top: 32px;
	}

	.pr-toolbar {
		display: flex;
		align-items: center;
		gap: 16px;
		margin: 0 0 12px;
		flex-wrap: wrap;
	}

	.pr-summary {
		font-size: 13px;
		color: var(--text-muted);
		margin: 0;
	}

	.color-by-label {
		font-size: 12px;
		color: var(--text-muted);
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.color-by-label select {
		font-size: 12px;
		padding: 3px 6px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-input);
		color: var(--text);
	}

	.compat-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}
	.compat-table th {
		text-align: left;
		padding: 6px 10px;
		font-weight: 600;
		color: var(--text-muted);
		border-bottom: 2px solid var(--border);
	}
	.compat-table td {
		padding: 5px 10px;
		border-bottom: 1px solid var(--border);
	}
	.compat-table a {
		color: var(--link);
		text-decoration: none;
	}
	.compat-table a:hover {
		text-decoration: underline;
	}
</style>
