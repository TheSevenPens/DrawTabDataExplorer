<script lang="ts">
	import { resolve } from '$app/paths';
	import { brandName, type Pen, type PressureResponse } from '$data/lib/drawtab-loader.js';
	import SummaryStrip from '$lib/components/SummaryStrip.svelte';
	import { yearSpan } from '$lib/year-span.js';
	import DetailPageFrame from '$lib/components/DetailPageFrame.svelte';
	import {
		type PenFamily,
		PEN_FAMILY_FIELDS,
		PEN_FAMILY_FIELD_GROUPS,
	} from '$data/lib/entities/pen-family-fields.js';
	import DetailView from '$lib/components/DetailView.svelte';
	import ExportTableButton from '$lib/components/ExportTableButton.svelte';
	import Tabs, { type Tab } from '$lib/components/Tabs.svelte';
	import SectionHeader from '$lib/components/SectionHeader.svelte';
	import { comparePenByYearDesc } from '$lib/pen-helpers.js';
	import PressureResponseChart from '$lib/components/PressureResponseChart.svelte';
	import SessionStats from '$lib/components/SessionStats.svelte';
	import PressureResponseChartLegendTable from '$lib/components/PressureResponseChartLegendTable.svelte';
	import { theme } from '$lib/theme-store.js';
	import FlagButton from '$lib/components/FlagButton.svelte';
	import CompareMenu from '$lib/compare/CompareMenu.svelte';
	import PressureRangeTab from '$lib/components/PressureRangeTab.svelte';
	import { penIdRedundantInName } from '$data/lib/entities/pen-fields.js';
	import { penBrandAndName, penNameAndId, penModelLabel } from '$lib/pen-helpers.js';
	import { flaggedPenFamilies, toggleFlaggedPenFamily } from '$lib/flagged-store.js';
	import {
		buildSessionColors,
		buildChartSessions,
		toggleInSet,
	} from '$lib/pressure/chart-session-state.js';
	import type { DefectInfo } from '$data/lib/pressure/defects.js';
	import type { ResolvedRangeUnit } from '$data/lib/pressure/range-resolve.js';
	import {
		cleanRangeUnits,
		rangeStats,
		rangeStatsField,
		rangeStatsByUnit,
	} from '$lib/pressure/range-summary.js';
	import RangeStatsInline from '$lib/components/RangeStatsInline.svelte';
	import { orderFields, PEN_FAMILY_ORDER } from '$lib/basics-field-order.js';
	import type { InventoryPen } from '$data/lib/entities/inventory-pen-fields.js';
	import EmptyState from '$lib/components/EmptyState.svelte';

	let { data } = $props();
	let family: PenFamily = $derived(data.family);
	let memberPens: Pen[] = $derived(data.memberPens);
	let pressureSessions: PressureResponse[] = $derived(data.pressureSessions ?? []);
	// The units in inventory whose pen is in this family.
	let inventoryUnits: InventoryPen[] = $derived(data.inventoryUnits ?? []);
	let defectsByInventoryId: ReadonlyMap<string, DefectInfo> = $derived(
		data.defectsByInventoryId ?? new Map(),
	);
	// PenEntityId → number of (assigned) inventory units of that model.
	let inventoryPenCounts: ReadonlyMap<string, number> = $derived(
		data.inventoryPenCounts ?? new Map(),
	);

	// Build a per-pen label so the chart legend distinguishes models
	// within the same family.
	let penLabelById = $derived(new Map(memberPens.map((p) => [p.EntityId, penNameAndId(p)])));
	// PenEntityId → Pen Model ID, for the IAF/MAX tables' first column.
	let penIdById = $derived(new Map(memberPens.map((p) => [p.EntityId, p.PenId])));
	let penModelLabelById = $derived(new Map(memberPens.map((p) => [p.EntityId, penModelLabel(p)])));

	let sessionColors = $derived(buildSessionColors(pressureSessions, $theme));

	let chartSessions = $derived(
		buildChartSessions(pressureSessions, {
			colors: sessionColors,
			defectsByInventoryId,
			labelFor: (s) =>
				`${penLabelById.get(s.PenEntityId) ?? s.PenEntityId} · ${s.InventoryId} ${s.Date}`,
		}),
	);

	let hiddenSessionIds = $state(new Set<string>());

	function toggleSessionVisibility(id: string) {
		hiddenSessionIds = toggleInSet(hiddenSessionIds, id);
	}

	// Basics: IAF and MAX rows under Model IDs, summarising the same per-unit
	// values the IAF / MAX tabs chart (cleanRangeUnits).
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
	// Per pen: the same per-unit rule, over that pen's units only.
	const statsByPen = (units: ResolvedRangeUnit[]) => {
		const byPen = new Map<string, ResolvedRangeUnit[]>();
		for (const u of units) byPen.set(u.penEntityId, [...(byPen.get(u.penEntityId) ?? []), u]);
		return new Map([...byPen].map(([id, us]) => [id, rangeStats(us)]));
	};
	let penIaf = $derived(
		statsByPen(
			cleanRangeUnits('IAF', pressureSessions, data.iafMeasurements ?? [], defectsByInventoryId),
		),
	);
	let penMax = $derived(
		statsByPen(
			cleanRangeUnits('MAX', pressureSessions, data.maxMeasurements ?? [], defectsByInventoryId),
		),
	);
	// Laid out like the pen Basics: the family on the left, its IAF and MAX
	// in a Pressure section on the right.
	let basicsFields = $derived([
		...orderFields(PEN_FAMILY_FIELDS, PEN_FAMILY_ORDER),
		rangeStatsField('IAF', 'Pressure', iafStats),
		rangeStatsField('MAX', 'Pressure', maxStats),
	]);

	let activeTab = $state<'basics' | 'inventory' | 'pressure' | 'iaf' | 'max'>('basics');

	let sortedMemberPens: Pen[] = $derived([...memberPens].sort(comparePenByYearDesc));
</script>

<DetailPageFrame title={family.FamilyName}>
	{#snippet actions()}
		<FlagButton
			flagged={$flaggedPenFamilies.includes(family.EntityId.toLowerCase())}
			onclick={() => toggleFlaggedPenFamily(family.EntityId)}
			label="Flag this pen family"
		/>
		<CompareMenu
			kind="pens"
			item={{ type: 'family', id: family.EntityId }}
			members={memberPens.map((p) => ({ type: 'model' as const, id: p.EntityId }))}
		/>
	{/snippet}
	{#snippet summary()}
		<SummaryStrip
			items={[
				{ label: 'Brand', value: brandName(family.Brand), entityId: family.Brand.toLowerCase() },
				{ label: 'Pens', value: memberPens.length },
				{ label: 'Years', value: yearSpan(memberPens.map((p) => p.ReleaseYear)) },
				{ label: 'Units in Inventory', value: inventoryUnits.length },
			]}
		/>
	{/snippet}
</DetailPageFrame>

<Tabs
	tabs={[
		{ id: 'basics', label: 'Basics' },
		{ id: 'inventory', label: 'Inventory', badge: inventoryUnits.length },
		{ id: 'iaf', label: 'IAF' },
		{ id: 'max', label: 'MAX' },
		{ id: 'pressure', label: 'Pressure Response', badge: pressureSessions.length },
	] satisfies Tab[]}
	bind:active={activeTab}
	hashAliases={{ specs: 'basics', members: 'basics' }}
/>

{#if activeTab === 'basics'}
	<div class="tab-content">
		{#snippet iafCell()}<RangeStatsInline stats={iafStats} counts />{/snippet}
		{#snippet maxCell()}<RangeStatsInline stats={maxStats} counts />{/snippet}
		<div class="basics-cols">
			<div>
				<DetailView item={family} fields={basicsFields} fieldGroups={PEN_FAMILY_FIELD_GROUPS} />
			</div>
			<div>
				<DetailView
					item={family}
					fields={basicsFields}
					fieldGroups={['Pressure']}
					cells={{ RangeIAF: iafCell, RangeMAX: maxCell }}
				/>
			</div>
		</div>

		<!-- The family's pen models — was its own "Pens" tab. -->
		<SectionHeader title="Pens" count={sortedMemberPens.length}>
			{#snippet actions()}
				{#if sortedMemberPens.length > 0}
					<ExportTableButton
						entityType="pen-family-members"
						title={`${family.FamilyName} — Members`}
						filename={`${family.EntityId}-members`}
						headers={['Pen', 'Pen ID', 'Entity ID', 'Year', 'In inventory']}
						rows={sortedMemberPens.map((p) => [
							penBrandAndName(p),
							p.PenId,
							p.EntityId,
							p.ReleaseYear ?? '',
							inventoryPenCounts.get(p.EntityId) ?? 0,
						])}
					/>
				{/if}
			{/snippet}
		</SectionHeader>
		{#if sortedMemberPens.length > 0}
			<table class="pen-table">
				<thead>
					<tr>
						<th>Name</th>
						<th>Year</th>
						<th class="num">Buttons</th>
						<th>Eraser</th>
						<th>IAF</th>
						<th>MAX</th>
						<th class="num">In inventory</th>
					</tr>
				</thead>
				<tbody>
					{#each sortedMemberPens as p (p.EntityId)}
						{@const inv = inventoryPenCounts.get(p.EntityId) ?? 0}
						<tr>
							<td>
								<a href={resolve('/entity/[entityId]', { entityId: p.EntityId })}>
									{penBrandAndName(p)}
									{#if !penIdRedundantInName(p)}<span class="dim">({p.PenId})</span>{/if}
								</a>
							</td>
							<td class="year">{p.ReleaseYear || ''}</td>
							<td class="num">{p.ButtonCount ?? ''}</td>
							<td>{p.Eraser ?? ''}</td>
							<td class="range"><RangeStatsInline stats={penIaf.get(p.EntityId) ?? null} /></td>
							<td class="range"><RangeStatsInline stats={penMax.get(p.EntityId) ?? null} /></td>
							<td class="num"
								>{#if inv > 0}{inv}{:else}<span class="dim">0</span>{/if}</td
							>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<p class="dim">No pens are linked to this family.</p>
		{/if}
	</div>
{/if}

{#if activeTab === 'inventory'}
	<div class="tab-content">
		{#if inventoryUnits.length > 0}
			<table class="pen-table">
				<thead>
					<tr>
						<th>Inventory ID</th>
						<th>Pen</th>
						<th>Tech</th>
						<th>Came With Tablet</th>
						<th>Defective</th>
						<th>IAF</th>
						<th>MAX</th>
					</tr>
				</thead>
				<tbody>
					{#each inventoryUnits as u (u._id)}
						{@const pen = memberPens.find((p) => p.EntityId === u.PenEntityId)}
						<tr>
							<td><a href={resolve('/pen-inventory/[id]', { id: u._id })}>{u.InventoryId}</a></td>
							<td>
								{#if pen}
									<a href={resolve('/entity/[entityId]', { entityId: pen.EntityId })}>
										{penBrandAndName(pen)}
										{#if !penIdRedundantInName(pen)}<span class="dim">({pen.PenId})</span>{/if}
									</a>
								{:else}{u.PenEntityId}{/if}
							</td>
							<td>{u.PenTech}{u.PenTechSubtype ? ` (${u.PenTechSubtype})` : ''}</td>
							<td>{u.WithTabletInventoryId || ''}</td>
							<td>{(u.Defects?.length ?? 0) > 0 ? 'YES' : ''}</td>
							<td class="range"><RangeStatsInline stats={unitIaf.get(u.InventoryId) ?? null} /></td>
							<td class="range"
								><RangeStatsInline stats={unitMax.get(u.InventoryId) ?? null} medianOnly /></td
							>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<EmptyState>You don't own a unit of any pen in this family.</EmptyState>
		{/if}
	</div>
{/if}

{#if activeTab === 'pressure'}
	<div class="tab-content">
		{#if pressureSessions.length > 0}
			<PressureResponseChart
				sessions={chartSessions}
				title={`${family.FamilyName} pressure response`}
				hiddenIds={hiddenSessionIds}
			/>
			<PressureResponseChartLegendTable
				sessions={pressureSessions}
				colors={sessionColors}
				hiddenIds={hiddenSessionIds}
				onToggle={toggleSessionVisibility}
				penNameById={penLabelById}
				{defectsByInventoryId}
				showModel
			/>
			<SessionStats
				sessions={pressureSessions}
				title="Aggregated across sessions in this family"
				{defectsByInventoryId}
			/>
		{:else}
			<p class="dim">No pressure response data available for any pen in this family.</p>
		{/if}
	</div>
{/if}

{#if activeTab === 'iaf'}
	<div class="tab-content">
		<PressureRangeTab
			metric="IAF"
			{pressureSessions}
			{defectsByInventoryId}
			displayName={family.FamilyName}
			chartTitlePrefix={family.FamilyName}
			entityLabel="this family"
			measurements={data.iafMeasurements ?? []}
			{penIdById}
			penLabelById={penModelLabelById}
			tabletNameById={data.tabletNameById ?? new Map()}
		/>
	</div>
{/if}

{#if activeTab === 'max'}
	<div class="tab-content">
		<PressureRangeTab
			metric="MAX"
			{pressureSessions}
			{defectsByInventoryId}
			displayName={family.FamilyName}
			chartTitlePrefix={family.FamilyName}
			entityLabel="this family"
			measurements={data.maxMeasurements ?? []}
			{penIdById}
			penLabelById={penModelLabelById}
			tabletNameById={data.tabletNameById ?? new Map()}
		/>
	</div>
{/if}

<style>
	/* Same two columns as the pen Basics. */
	.basics-cols {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
		gap: 0 40px;
		align-items: start;
	}
	.basics-cols > div {
		min-width: 0;
	}

	.tab-content {
		margin-bottom: 24px;
	}
	.pen-table {
		border-collapse: collapse;
		font-size: 13px;
		width: 100%;
	}
	.pen-table th {
		text-align: left;
		padding: 5px 10px;
		background: var(--th-bg);
		color: var(--th-text);
		border-bottom: 1px solid var(--border);
	}
	.pen-table td {
		padding: 5px 10px;
		border-bottom: 1px solid var(--border);
	}
	.pen-table tr:hover td {
		background: var(--hover-bg);
	}
	.pen-table a {
		color: var(--link);
		text-decoration: none;
	}
	.pen-table a:hover {
		text-decoration: underline;
	}
	.year {
		color: var(--text-muted);
		width: 60px;
	}
	.pen-table td.range {
		white-space: nowrap;
	}

	.pen-table th.num,
	.pen-table td.num {
		text-align: right;
		white-space: nowrap;
		width: 90px;
	}
</style>
