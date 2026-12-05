<script lang="ts">
	import ChromeLayout from '$lib/components/ChromeLayout.svelte';
	import SectionedPage, { type Section } from '$lib/components/SectionedPage.svelte';
	import EntityExplorer from '$lib/components/EntityExplorer.svelte';
	import PressureResponseSessions from '$lib/measurements/PressureResponseSessions.svelte';
	import { PRESSURE_RANGE_FIELD_GROUPS } from '$data/lib/entities/pressure-range-fields.js';
	import {
		RANGE_DEFAULT_COLUMNS,
		RANGE_DEFAULT_VIEW,
		rangeCellLinks,
		rangeFields,
		rowsForMetric,
		type RangeMetric,
	} from '$lib/measurements/range-list.js';
	import { dataSubNavTabs } from '$lib/nav/subnav-tabs.js';

	let { data } = $props();

	const dataTabs = dataSubNavTabs();

	let iafRows = $derived(rowsForMetric(data.ranges, 'IAF'));
	let maxRows = $derived(rowsForMetric(data.ranges, 'MAX'));

	let sections: Section[] = $derived([
		{
			id: 'pressure-response',
			category: 'Pen Pressure',
			label: 'Pressure Response',
			count: data.sessions.length,
		},
		{ id: 'iaf', category: 'Pen Pressure', label: 'IAF', count: iafRows.length },
		{ id: 'max', category: 'Pen Pressure', label: 'MAX', count: maxRows.length },
	]);

	let cellLinks = $derived(
		rangeCellLinks({
			penNames: data.penNames,
			tabletNames: data.tabletNames,
			penUnitIds: data.penUnitIds,
			tabletUnitIds: data.tabletUnitIds,
		}),
	);
</script>

{#snippet rangeList(metric: RangeMetric, rows: typeof iafRows)}
	<EntityExplorer
		title={`${metric} measurements`}
		entityType={`measurements-${metric.toLowerCase()}`}
		entityLabel="readings"
		data={rows}
		fields={rangeFields(metric)}
		fieldGroups={PRESSURE_RANGE_FIELD_GROUPS}
		defaultColumns={RANGE_DEFAULT_COLUMNS}
		defaultView={RANGE_DEFAULT_VIEW}
		defaultFilterField="Brand"
		quickFilterFields={['Brand']}
		{cellLinks}
	/>
{/snippet}

<ChromeLayout subNavTabs={dataTabs}>
	<h1 class="sr-only">Measurements</h1>

	<SectionedPage {sections} defaultSection="pressure-response">
		{#snippet content(activeSection: string)}
			{#if activeSection === 'iaf'}
				{#key 'iaf'}
					{@render rangeList('IAF', iafRows)}
				{/key}
			{:else if activeSection === 'max'}
				{#key 'max'}
					{@render rangeList('MAX', maxRows)}
				{/key}
			{:else}
				<PressureResponseSessions
					sessions={data.sessions}
					pens={data.pens}
					inventoryPens={data.inventoryPens}
				/>
			{/if}
		{/snippet}
	</SectionedPage>
</ChromeLayout>
