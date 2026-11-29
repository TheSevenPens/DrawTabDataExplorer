<script lang="ts">
	// All comparison columns' IAF or MAX readings on one chart, one row per
	// column so the bands never collide. Each row: the column's min–max stripe,
	// a thin tick per pen unit, a heavy median — in the column's colour, under
	// its name. The chart grows a row at a time. Values follow the same
	// per-unit rule as the per-column PressureRangeTab sections below it.
	//
	// A "Readings" toggle shows the same columns in the 7P Demos ranking-page
	// style instead (PressureRankLanesChart: one lane per column, one dot per
	// sample on shaded rank bands). Both renderings are kept.
	import type { Pen, PressureResponse, PressureRange } from '$data/lib/drawtab-loader.js';
	import type { DefectInfo } from '$data/lib/pressure/defects.js';
	import PressureBandsChart from '$lib/components/PressureBandsChart.svelte';
	import PressureRankLanesChart, {
		type RankLane,
	} from '$lib/components/PressureRankLanesChart.svelte';
	import PressureDistributionChart from '$lib/components/PressureDistributionChart.svelte';
	import SegmentedControl from '$lib/components/SegmentedControl.svelte';
	import { PIAF_BANDS, PMAX_BANDS } from '$lib/bands.js';
	import {
		columnMeasurements,
		median,
		columnRangeValues,
		columnRangeSamples,
		columnRangeUnits,
		columnSessions,
		rangeRowsChart,
		type RangeRow,
	} from './pen-groups';
	import type { ResolvedColumn } from './resolve';
	import { modelsWithUnitCounts } from '$lib/pen-helpers.js';

	let {
		metric,
		columns,
		colors,
		sessions,
		measurements,
		defectsByInventoryId,
		tabletNameById = new Map<string, string>(),
		penIdById = new Map<string, string>(),
		penLabelById = new Map<string, string>(),
	}: {
		metric: 'IAF' | 'MAX';
		columns: ResolvedColumn<Pen>[];
		colors: string[];
		sessions: PressureResponse[];
		/** This metric's direct measurements. */
		measurements: PressureRange[];
		defectsByInventoryId: ReadonlyMap<string, DefectInfo>;
		/** TabletEntityId → name, for the Readings tooltips. */
		tabletNameById?: ReadonlyMap<string, string>;
		/** PenEntityId → Pen Model ID, to list exactly which models each column's data comes from. */
		penIdById?: ReadonlyMap<string, string>;
		/** PenEntityId → "Pro Pen 2 KP-504E" (name and model ID). */
		penLabelById?: ReadonlyMap<string, string>;
	} = $props();

	type Style = 'ranges' | 'dist' | 'distSample' | 'lanes' | 'unitLanes';
	let style = $state<Style>('ranges');

	// Same axes as PressureRangeTab: IAF runs to 15 gf (values clamp), MAX to 1000.
	let axisMax = $derived(metric === 'IAF' ? 15 : 1000);
	let axisStep = $derived(metric === 'IAF' ? 1 : 100);

	let rows: RangeRow[] = $derived(
		columns.map((col, i) => {
			const values = columnRangeValues(
				metric,
				columnSessions(col, sessions),
				columnMeasurements(col, measurements),
				defectsByInventoryId,
			);
			return { label: col.name, color: colors[i], values, median: median(values) };
		}),
	);
	// Exactly which pen models each column's data comes from, with the units
	// of each: "Pro Pen 2 KP-504E (8 units), Pro Pen 3D KP-505 (2 units)".
	const modelLabel = (id: string) => penLabelById.get(id) ?? penIdById.get(id) ?? id;
	let modelIds: string[] = $derived(
		columns.map((col) =>
			modelsWithUnitCounts(
				columnRangeUnits(
					metric,
					columnSessions(col, sessions),
					columnMeasurements(col, measurements),
					defectsByInventoryId,
				),
				modelLabel,
			),
		),
	);
	// Ranges and Distribution rows/keys name the column and its models.
	let labelled: RangeRow[] = $derived(
		rows.map((r, i) => (modelIds[i] ? { ...r, label: `${r.label} — ${modelIds[i]}` } : r)),
	);
	let chart = $derived(rangeRowsChart(labelled, axisMax));
	let unitCount = $derived(rows.reduce((n, r) => n + r.values.length, 0));

	// Readings: every sample of each column (the 7P axes: IAF to 15 gf).
	let lanes: RankLane[] = $derived(
		style === 'unitLanes'
			? columns.map((col, i) => {
					const units = columnRangeUnits(
						metric,
						columnSessions(col, sessions),
						columnMeasurements(col, measurements),
						defectsByInventoryId,
					);
					return {
						label: col.name,
						models: modelIds[i],
						color: colors[i],
						measurementCount: units.reduce((n, u) => n + u.count, 0),
						points: units.map((u) => ({
							value: u.value,
							inventoryId: u.inventoryId,
							source: u.source,
							note:
								u.count > 1
									? `median of ${u.count} ${u.source === 'measured' ? 'measurements' : 'sessions'}`
									: `1 ${u.source === 'measured' ? 'measurement' : 'session'}`,
						})),
					};
				})
			: style !== 'lanes'
				? []
				: columns.map((col, i) => ({
						label: col.name,
						models: modelIds[i],
						color: colors[i],
						points: columnRangeSamples(
							metric,
							columnSessions(col, sessions),
							columnMeasurements(col, measurements),
							defectsByInventoryId,
						).map((s) => ({
							value: s.value,
							inventoryId: s.inventoryId,
							tablet: s.tabletEntityId
								? (tabletNameById.get(s.tabletEntityId) ?? s.tabletEntityId)
								: undefined,
							date: s.date,
							source: s.source,
						})),
					})),
	);
	// Distribution by sample: every sample of each column, not unit medians.
	let sampleSeries = $derived(
		style !== 'distSample'
			? []
			: columns.map((col, i) => ({
					label: modelIds[i] ? `${col.name} — ${modelIds[i]}` : col.name,
					color: colors[i],
					values: columnRangeSamples(
						metric,
						columnSessions(col, sessions),
						columnMeasurements(col, measurements),
						defectsByInventoryId,
					).map((s) => s.value),
				})),
	);
	let sampleTotal = $derived(sampleSeries.reduce((n, s) => n + s.values.length, 0));
	let dotCount = $derived(lanes.reduce((n, l) => n + l.points.length, 0));
</script>

<section class="combined">
	<div class="style-toggle">
		<SegmentedControl
			ariaLabel="Chart style"
			bind:value={style}
			options={[
				{ value: 'ranges', label: 'Ranges' },
				{ value: 'dist', label: 'Distribution by unit' },
				{ value: 'distSample', label: 'Distribution by sample' },
				{ value: 'unitLanes', label: 'Readings by unit' },
				{ value: 'lanes', label: 'Readings by sample' },
			]}
		/>
	</div>
	{#if style === 'dist'}
		<PressureDistributionChart
			bands={metric === 'IAF' ? PIAF_BANDS : PMAX_BANDS}
			series={labelled.map((r) => ({ label: r.label, color: r.color, values: r.values }))}
			axisMax={metric === 'IAF' ? 15 : 1000}
			{axisStep}
			axisTitle="{metric} per pen unit (gf)"
			heading="{metric} comparison"
			subtitle="smoothed distribution of per-unit values · median called out · {unitCount} units"
			title="compare-{metric.toLowerCase()}-distribution-by-unit"
		/>
	{:else if style === 'distSample'}
		<PressureDistributionChart
			bands={metric === 'IAF' ? PIAF_BANDS : PMAX_BANDS}
			series={sampleSeries}
			axisMax={metric === 'IAF' ? 15 : 1000}
			{axisStep}
			axisTitle="{metric} per sample (gf)"
			heading="{metric} comparison"
			subtitle="smoothed distribution of every sample · median called out · {sampleTotal} samples"
			title="compare-{metric.toLowerCase()}-distribution-by-sample"
		/>
	{:else if style === 'lanes' || style === 'unitLanes'}
		<PressureRankLanesChart
			bands={metric === 'IAF' ? PIAF_BANDS : PMAX_BANDS}
			{lanes}
			axisMax={metric === 'IAF' ? 15 : 1000}
			{axisStep}
			axisTitle="{metric === 'IAF' ? 'Estimated IAF' : 'Estimated max pressure'} (gf)"
			heading="{metric} comparison"
			subtitle={style === 'unitLanes'
				? `one lane per column · a dot per pen unit (median of its readings) · ${dotCount} units`
				: `one lane per column · a dot per sample · ${dotCount} samples`}
			title="compare-{metric.toLowerCase()}-readings{style === 'unitLanes'
				? '-by-unit'
				: '-by-sample'}"
		/>
	{:else}
		<PressureBandsChart
			bands={metric === 'IAF' ? PIAF_BANDS : PMAX_BANDS}
			{axisMax}
			{axisStep}
			unit="gf"
			showUnitInAxis={false}
			axisTitle="{metric} (gf)"
			heading="{metric} comparison"
			subtitle="one row per column · range across pen units, a tick per unit, heavy line = median · {unitCount} units"
			title="compare-{metric.toLowerCase()}-by-column"
			shadedRanges={chart.shadedRanges}
			markers={chart.markers}
			rowHeight={44}
		/>
	{/if}
</section>

<style>
	.combined {
		margin-bottom: 28px;
	}
	.style-toggle {
		margin-bottom: 8px;
	}
</style>
