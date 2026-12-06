<script lang="ts">
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { resolve } from '$app/paths';
	import Nav from '$lib/components/Nav.svelte';
	import CompareMenu from '$lib/compare/CompareMenu.svelte';
	import DetailView from '$lib/components/DetailView.svelte';
	import { entityHref, withFieldHref } from '$lib/field-links.js';
	import PressureResponseChart from '$lib/components/PressureResponseChart.svelte';
	import SessionStats from '$lib/components/SessionStats.svelte';
	import PressureResponseChartLegendTable from '$lib/components/PressureResponseChartLegendTable.svelte';
	import { theme } from '$lib/theme-store.js';
	import PressureRangeTab from '$lib/components/PressureRangeTab.svelte';
	import Tabs, { type Tab } from '$lib/components/Tabs.svelte';
	import {
		type InventoryPen,
		INVENTORY_PEN_FIELDS,
		INVENTORY_PEN_FIELD_GROUPS,
	} from '$data/lib/entities/inventory-pen-fields.js';
	import type { PressureResponse } from '$data/lib/drawtab-loader.js';
	import type { DefectInfo } from '$data/lib/pressure/defects.js';
	import {
		buildSessionColors,
		buildChartSessions,
		toggleInSet,
	} from '$lib/pressure/chart-session-state.js';

	// Basics links the unit's pen model, as the title row does.
	const UNIT_FIELDS = withFieldHref(INVENTORY_PEN_FIELDS, 'PenEntityId', (u: InventoryPen) =>
		entityHref(u.PenEntityId),
	);

	let { data } = $props();
	let item: InventoryPen = $derived(data.item);
	let modelName: string = $derived(data.modelName ?? data.item.PenEntityId);
	let penId: string = $derived(data.penId ?? data.item.PenEntityId);
	let pressureSessions: PressureResponse[] = $derived(data.pressureSessions ?? []);
	let defectsByInventoryId: ReadonlyMap<string, DefectInfo> = $derived(
		data.defectsByInventoryId ?? new Map(),
	);

	let sessionColors = $derived(buildSessionColors(pressureSessions, $theme));

	let chartSessions = $derived(
		buildChartSessions(pressureSessions, {
			colors: sessionColors,
			defectsByInventoryId,
			labelFor: (s) => `${s.Date}`,
		}),
	);

	let hiddenSessionIds = $state(new Set<string>());
	function toggleSessionVisibility(id: string) {
		hiddenSessionIds = toggleInSet(hiddenSessionIds, id);
	}

	let activeTab = $state<'basics' | 'pressure' | 'iaf' | 'max'>('basics');
</script>

<Nav />

<div class="title-row">
	<h1>{item.InventoryId}</h1>
	<span class="model-link">
		<a href={resolve('/entity/[entityId]', { entityId: item.PenEntityId })}>{modelName}</a>
		{#if data.family}
			<span class="sep">·</span>
			<a href={resolve('/entity/[entityId]', { entityId: data.family.id })}>{data.family.name}</a>
		{/if}
	</span>
	<CompareMenu
		kind="pens"
		item={{ type: 'unit', id: item.InventoryId }}
		family={{ type: 'model', id: item.PenEntityId }}
		familyLabel="Compare with its pen model"
	/>
</div>

<Tabs
	tabs={[
		{ id: 'basics', label: 'Basics' },
		{ id: 'iaf', label: 'IAF' },
		{ id: 'max', label: 'MAX' },
		{ id: 'pressure', label: 'Pressure Response', badge: pressureSessions.length },
	] satisfies Tab[]}
	bind:active={activeTab}
	hashAliases={{ specs: 'basics' }}
/>

{#if activeTab === 'basics'}
	<div class="tab-content">
		<DetailView item={{ ...item }} fields={UNIT_FIELDS} fieldGroups={INVENTORY_PEN_FIELD_GROUPS} />
	</div>
{/if}

{#if activeTab === 'pressure'}
	<div class="tab-content">
		{#if pressureSessions.length > 0}
			<PressureResponseChart
				sessions={chartSessions}
				title={`${item.InventoryId} pressure response`}
				hiddenIds={hiddenSessionIds}
			/>
			<PressureResponseChartLegendTable
				sessions={pressureSessions}
				colors={sessionColors}
				hiddenIds={hiddenSessionIds}
				onToggle={toggleSessionVisibility}
				{defectsByInventoryId}
			/>
			<SessionStats
				sessions={pressureSessions}
				title={`Aggregated across sessions for ${item.InventoryId}`}
				{defectsByInventoryId}
			/>
		{:else}
			<EmptyState>No pressure response sessions recorded for this pen unit.</EmptyState>
		{/if}
	</div>
{/if}

{#if activeTab === 'iaf'}
	<div class="tab-content">
		<PressureRangeTab
			metric="IAF"
			{pressureSessions}
			{defectsByInventoryId}
			displayName={`${modelName} ${item.InventoryId}`}
			chartTitlePrefix={item.InventoryId}
			entityLabel="this pen unit"
			measurements={data.iafMeasurements ?? []}
			penIdById={new Map([[item.PenEntityId, penId]])}
			penLabelById={new Map([[item.PenEntityId, modelName]])}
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
			displayName={`${modelName} ${item.InventoryId}`}
			chartTitlePrefix={item.InventoryId}
			entityLabel="this pen unit"
			measurements={data.maxMeasurements ?? []}
			penIdById={new Map([[item.PenEntityId, penId]])}
			penLabelById={new Map([[item.PenEntityId, modelName]])}
			tabletNameById={data.tabletNameById ?? new Map()}
		/>
	</div>
{/if}

<style>
	.title-row {
		display: flex;
		align-items: baseline;
		gap: 12px;
		margin-bottom: 16px;
	}
	h1 {
		margin: 0;
		font-family: ui-monospace, 'Cascadia Mono', Menlo, monospace;
	}
	.model-link {
		font-size: 16px;
		color: var(--text-muted);
	}
	.model-link .sep {
		margin: 0 0.4em;
		color: var(--text-dim);
	}
	.model-link a {
		color: var(--link);
		text-decoration: none;
	}
	.model-link a:hover {
		text-decoration: underline;
	}
	.tab-content {
		margin-bottom: 24px;
	}
</style>
