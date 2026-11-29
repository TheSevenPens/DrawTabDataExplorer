<script lang="ts">
	import EmptyState from '$lib/components/EmptyState.svelte';
	import EntityLink from '$lib/components/EntityLink.svelte';
	import PressureRankLanesChart from '$lib/components/PressureRankLanesChart.svelte';
	import PressureDistributionChart from '$lib/components/PressureDistributionChart.svelte';
	import { PIAF_BANDS, PMAX_BANDS } from '$lib/bands.js';
	import type { PressureResponse, PressureRange } from '$data/lib/drawtab-loader.js';
	import type { DefectInfo } from '$data/lib/pressure/defects.js';
	import { fmtP } from '$data/lib/pressure/interpolate.js';
	import {
		resolveRangeByUnit,
		type RangeMetric,
		type RangeSample,
	} from '$data/lib/pressure/range-resolve.js';
	import ExportTableButton from '$lib/components/ExportTableButton.svelte';
	import { slugify } from '$lib/chart-export/filenames.js';
	import { modelsWithUnitCounts } from '$lib/pen-helpers.js';

	let {
		metric,
		pressureSessions,
		measurements = [],
		defectsByInventoryId,
		displayName,
		chartTitlePrefix,
		entityLabel,
		penIdById = new Map<string, string>(),
		penLabelById = new Map<string, string>(),
		tabletNameById = new Map<string, string>(),
		laneColor = 'var(--accent)',
	}: {
		metric: RangeMetric;
		pressureSessions: PressureResponse[];
		/** Direct measurements for this metric, scoped to the entity. Measured
		 * values for a unit win over its estimated samples. */
		measurements?: PressureRange[];
		defectsByInventoryId: ReadonlyMap<string, DefectInfo>;
		/** Used in the chart `heading` overlay, e.g. "Wacom Pro Pen 3 (KP-504E)". */
		displayName: string;
		/** Used in chart `title` (export filename slug); typically shorter. */
		chartTitlePrefix: string;
		/** Inserted into the empty-state message: "No {metric} data available for
		 * {entityLabel}". */
		entityLabel: string;
		/** PenEntityId → Pen Model ID (e.g. "ACP-700") — shown as the first
		 * "Pen Model ID" column in the by-unit and by-sample tables. */
		penIdById?: ReadonlyMap<string, string>;
		/** PenEntityId → "Pro Pen 2 KP-504E" (name and model ID), for the chart
		 * subtitle's list of models. Falls back to `penIdById`. */
		penLabelById?: ReadonlyMap<string, string>;
		/** TabletEntityId → "Name (Id)" label, for the by-sample Tablet column. */
		tabletNameById?: ReadonlyMap<string, string>;
		/** Dot colour in the "Readings" view (e.g. a Compare column's colour). */
		laneColor?: string;
	} = $props();

	let bands = $derived(metric === 'IAF' ? PIAF_BANDS : PMAX_BANDS);
	let axisStep = $derived(metric === 'IAF' ? 1 : 100);

	// Units flagged with THIS metric's outlier defect (pressure-outlier-iaf for
	// IAF, pressure-outlier-max for MAX) are known-bad for the metric: kept out
	// of the chart and stats so they can't skew them, but still listed (marked)
	// in the by-unit / by-sample tables and noted in the summary.
	let OUTLIER_KIND = $derived(metric === 'IAF' ? 'pressure-outlier-iaf' : 'pressure-outlier-max');
	function hasOutlierDefect(inventoryId: string): boolean {
		const info = defectsByInventoryId.get(inventoryId);
		return !!info && info.defects.some((d) => d.Kind === OUTLIER_KIND);
	}

	let nonDefectiveSessions = $derived(
		pressureSessions.filter((s) => !defectsByInventoryId.has(s.InventoryId)),
	);

	const byValue = (a: { value: number }, b: { value: number }) => a.value - b.value;

	// Clean set — drives the chart, stats, and summary. One resolved value per
	// unit (direct measurement wins, else the median session estimate);
	// outlier-defect units are excluded from both sources.
	let resolved = $derived(
		[
			...resolveRangeByUnit(
				metric,
				nonDefectiveSessions,
				measurements.filter((m) => !hasOutlierDefect(m.PenInventoryId)),
			),
		].sort(byValue),
	);

	// Outlier-defect units, resolved from their own data — listed in the tables
	// (marked defective) but kept out of the chart.
	let outlierUnits = $derived(
		[
			...resolveRangeByUnit(
				metric,
				pressureSessions.filter((s) => hasOutlierDefect(s.InventoryId)),
				measurements.filter((m) => hasOutlierDefect(m.PenInventoryId)),
			),
		].sort(byValue),
	);

	// Clean + outlier, sorted by value — what the by-unit / by-sample tables
	// list. The chart and stats use only `resolved`.
	let allUnits = $derived([...resolved, ...outlierUnits].sort(byValue));

	// "WAP.0024 (5.7 gf), WAP.0030 (6.1 gf)" — the outlier-defect units kept out
	// of the chart, listed in the summary note.
	let outlierNote = $derived(
		outlierUnits.map((u) => `${u.inventoryId} (${fmtP(u.value)} gf)`).join(', '),
	);

	// Resolved-source datapoints, flattened for the by-sample view (grouped by
	// unit, then chronological). `samples` (clean) drives the chart markers;
	// `allSamples` (incl. outlier units) drives the by-sample table.
	const bySampleOrder = (a: RangeSample, b: RangeSample) =>
		a.inventoryId === b.inventoryId
			? a.date.localeCompare(b.date)
			: a.inventoryId.localeCompare(b.inventoryId);
	let samples = $derived(
		resolved
			.flatMap((u) => u.samples)
			.slice()
			.sort(bySampleOrder),
	);
	let allSamples = $derived(
		allUnits
			.flatMap((u) => u.samples)
			.slice()
			.sort(bySampleOrder),
	);

	function penModelId(id: string): string {
		return penIdById.get(id) ?? id;
	}
	function tabletName(id: string): string {
		return id ? (tabletNameById.get(id) ?? id) : '';
	}

	let stats = $derived.by(() => {
		const xs = resolved.map((r) => r.value).sort((a, b) => a - b);
		if (xs.length === 0) return null;
		const min = xs[0];
		const max = xs[xs.length - 1];
		const mid = Math.floor(xs.length / 2);
		const median = xs.length % 2 === 0 ? (xs[mid - 1] + xs[mid]) / 2 : xs[mid];
		return { min, median, max };
	});

	// The old Summary, By unit and By sample marker views were replaced by the
	// two Distribution views; their tables stay: Distribution by unit shows the
	// min / median / max and by-unit tables, Distribution by sample the
	// by-sample table.
	type View = 'dist' | 'distSample' | 'lanes' | 'unitLanes';
	let view = $state<View>('dist');

	let viewWord = $derived(
		view === 'dist'
			? 'distribution by unit'
			: view === 'distSample'
				? 'distribution by sample'
				: view === 'lanes'
					? 'readings by sample'
					: 'readings by unit',
	);

	// "Readings" view: the 7P Demos ranking-page rendering (one dot per
	// sample on the shaded rank bands). Uses the 7P axes (IAF to 15 gf, MAX to
	// 1000 gf); readings beyond the axis are drawn hollow at its edge.
	let laneAxisMax = $derived(metric === 'IAF' ? 15 : 1000);
	let lanes = $derived([
		{
			label: displayName,
			color: laneColor,
			points: samples.map((s) => ({
				value: s.value,
				inventoryId: s.inventoryId,
				tablet: tabletName(s.tabletEntityId),
				date: s.date,
				source: s.source,
			})),
		},
	]);
	// "Readings by unit": the same chart with one dot per pen unit, at the
	// unit's resolved value (the median of its measurements, or of its session
	// estimates when it has no direct measurement).
	let unitLanes = $derived([
		{
			label: displayName,
			color: laneColor,
			measurementCount: samples.length,
			points: resolved.map((u) => ({
				value: u.value,
				inventoryId: u.inventoryId,
				source: u.source,
				note:
					u.count > 1
						? `median of ${u.count} ${u.source === 'measured' ? 'measurements' : 'sessions'}`
						: `1 ${u.source === 'measured' ? 'measurement' : 'session'}`,
			})),
		},
	]);
	let currentHeading = $derived(`${displayName} — ${metric} ${viewWord}`);
	let currentTitle = $derived(`${chartTitlePrefix} ${metric} ${viewWord}`);

	let chartSubtitle = $derived.by(() => {
		if (resolved.length === 0) return undefined;
		const fmt = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
		// Exactly which pen models the data comes from (a family spans several),
		// each with its number of units: "Pro Pen 2 KP-504E (8 units)".
		const models = modelsWithUnitCounts(resolved, (id) => penLabelById.get(id) ?? penModelId(id));
		const sampleViews = view === 'distSample' || view === 'lanes';
		return sampleViews ? `${models} · ${fmt(samples.length, 'sample', 'samples')}` : models;
	});

	let nameSlug = $derived(slugify(chartTitlePrefix) || 'pen');
	let metricLower = $derived(metric.toLowerCase());

	let summaryExportRows = $derived<(string | number)[][]>(
		stats
			? [
					['Min', fmtP(stats.min)],
					['Median', fmtP(stats.median)],
					['Max', fmtP(stats.max)],
				]
			: [],
	);
	let unitExportHeaders = $derived([
		'Pen Model ID',
		'Inventory ID',
		`${metric} (gf)`,
		'Source',
		'Samples',
		'Defect',
	]);
	let unitExportRows = $derived<(string | number)[][]>(
		allUnits.map((r) => [
			penModelId(r.penEntityId),
			r.inventoryId,
			fmtP(r.value),
			r.source,
			r.count,
			hasOutlierDefect(r.inventoryId) ? OUTLIER_KIND : '',
		]),
	);
	let sampleExportHeaders = $derived([
		'Pen Model ID',
		'Inventory ID',
		'Date',
		'Tablet',
		'Driver',
		`${metric} (gf)`,
		'Source',
		'Defect',
	]);
	let sampleExportRows = $derived<(string | number)[][]>(
		allSamples.map((s) => [
			penModelId(s.penEntityId),
			s.inventoryId,
			s.date,
			tabletName(s.tabletEntityId),
			s.driver,
			fmtP(s.value),
			s.source,
			hasOutlierDefect(s.inventoryId) ? OUTLIER_KIND : '',
		]),
	);
</script>

{#if stats}
	<div class="view-toggle" role="group" aria-label="View">
		<button
			type="button"
			class:active={view === 'dist'}
			onclick={() => (view = 'dist')}
			aria-pressed={view === 'dist'}
			title="A smoothed distribution of the per-unit values, with the median called out"
			>Distribution by unit</button
		>
		<button
			type="button"
			class:active={view === 'distSample'}
			onclick={() => (view = 'distSample')}
			aria-pressed={view === 'distSample'}
			title="A smoothed distribution of every sample, with the median called out"
			>Distribution by sample</button
		>
		<button
			type="button"
			class:active={view === 'unitLanes'}
			onclick={() => (view = 'unitLanes')}
			aria-pressed={view === 'unitLanes'}
			title="Readings with one dot per pen unit: the median of that unit's measurements"
			>Readings by unit</button
		>
		<button
			type="button"
			class:active={view === 'lanes'}
			onclick={() => (view = 'lanes')}
			aria-pressed={view === 'lanes'}
			title="One dot per sample on the shaded rank bands (the 7P Demos ranking-page style)"
			>Readings by sample</button
		>
	</div>
{/if}

{#if (view === 'dist' || view === 'distSample') && stats}
	<PressureDistributionChart
		{bands}
		series={[
			{
				label: displayName,
				color: laneColor,
				values: view === 'distSample' ? samples.map((s) => s.value) : resolved.map((r) => r.value),
			},
		]}
		axisMax={laneAxisMax}
		{axisStep}
		axisTitle="{metric} per {view === 'distSample' ? 'sample' : 'pen unit'} (gf)"
		heading={currentHeading}
		subtitle={chartSubtitle}
		title={currentTitle}
	/>
{:else if (view === 'lanes' || view === 'unitLanes') && stats}
	<PressureRankLanesChart
		{bands}
		lanes={view === 'unitLanes' ? unitLanes : lanes}
		axisMax={laneAxisMax}
		{axisStep}
		axisTitle="{metric === 'IAF' ? 'Estimated IAF' : 'Estimated max pressure'} (gf)"
		heading={currentHeading}
		subtitle={chartSubtitle}
		title={currentTitle}
	/>
{/if}

{#if stats}
	{#if view === 'dist'}
		{#if outlierUnits.length > 0}
			<p class="outlier-note">
				⚠ Excluded from this distribution — {outlierUnits.length}
				unit{outlierUnits.length === 1 ? '' : 's'} marked
				<code>{OUTLIER_KIND}</code>: {outlierNote}.
			</p>
		{/if}
		<div class="table-block">
			<div class="table-toolbar">
				<span class="table-label">{metric} — min / median / max</span>
				<ExportTableButton
					entityType="pressure-range"
					title={`${displayName} — ${metric} summary`}
					filename={`${metricLower}-summary-${nameSlug}`}
					headers={['Statistic', `${metric} (gf)`]}
					rows={summaryExportRows}
				/>
			</div>
			<table class="range-summary-table">
				<tbody>
					<tr>
						<th>Min <span class="unit">(gf)</span></th>
						<td class="mono">{fmtP(stats.min)}</td>
					</tr>
					<tr>
						<th>Median <span class="unit">(gf)</span></th>
						<td class="mono">{fmtP(stats.median)}</td>
					</tr>
					<tr>
						<th>Max <span class="unit">(gf)</span></th>
						<td class="mono">{fmtP(stats.max)}</td>
					</tr>
				</tbody>
			</table>
		</div>
	{/if}
	{#if view === 'dist' || view === 'unitLanes'}
		<div class="table-block">
			<div class="table-toolbar">
				<span class="table-label">{metric} by unit</span>
				<ExportTableButton
					entityType="pressure-range"
					title={`${displayName} — ${metric} by unit`}
					filename={`${metricLower}-by-unit-${nameSlug}`}
					headers={unitExportHeaders}
					rows={unitExportRows}
				/>
			</div>
			<table class="range-table">
				<thead>
					<tr>
						<th>Pen Model ID</th>
						<th>Inventory ID</th>
						<th class="num">{metric}<br /><span class="unit">(gf)</span></th>
						<th>Source</th>
						<th class="num" title="Number of datapoints">n</th>
					</tr>
				</thead>
				<tbody>
					{#each allUnits as r (r.inventoryId)}
						<tr class:outlier={hasOutlierDefect(r.inventoryId)}>
							<td class="mono">
								<EntityLink entityId={r.penEntityId}>{penModelId(r.penEntityId)}</EntityLink>
							</td>
							<td class="mono">{r.inventoryId}</td>
							<td class="num mono">{fmtP(r.value)}</td>
							<td>
								{#if r.source === 'measured'}
									<span class="tag measured" title="Direct measurement ({r.count})">measured</span>
								{:else}
									<span
										class="tag estimated"
										title="Estimated from {r.count} pressure session{r.count === 1 ? '' : 's'}"
										>est.</span
									>
								{/if}
								{#if hasOutlierDefect(r.inventoryId)}
									<span
										class="tag defect"
										title={defectsByInventoryId.get(r.inventoryId)?.detailsLabel}
										>⚠ {OUTLIER_KIND}</span
									>
								{/if}
							</td>
							<td class="num mono">{r.count}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<div class="table-block">
			<div class="table-toolbar">
				<span class="table-label">{metric} by sample</span>
				<ExportTableButton
					entityType="pressure-range"
					title={`${displayName} — ${metric} by sample`}
					filename={`${metricLower}-by-sample-${nameSlug}`}
					headers={sampleExportHeaders}
					rows={sampleExportRows}
				/>
			</div>
			<table class="range-table">
				<thead>
					<tr>
						<th>Pen Model ID</th>
						<th>Inventory ID</th>
						<th>Date</th>
						<th>Tablet</th>
						<th>Driver</th>
						<th class="num">{metric}<br /><span class="unit">(gf)</span></th>
						<th>Source</th>
					</tr>
				</thead>
				<tbody>
					{#each allSamples as s, i (s.inventoryId + '|' + s.date + '|' + i)}
						<tr class:outlier={hasOutlierDefect(s.inventoryId)}>
							<td class="mono">
								<EntityLink entityId={s.penEntityId}>{penModelId(s.penEntityId)}</EntityLink>
							</td>
							<td class="mono">
								{#if s.sessionEntityId}
									<EntityLink entityId={s.sessionEntityId}>{s.inventoryId}</EntityLink>
								{:else}
									{s.inventoryId}
								{/if}
							</td>
							<td class="mono">
								{#if s.sessionEntityId}
									<EntityLink entityId={s.sessionEntityId}>{s.date}</EntityLink>
								{:else}
									{s.date}
								{/if}
							</td>
							<td>
								{#if s.tabletEntityId}
									<EntityLink entityId={s.tabletEntityId}>{tabletName(s.tabletEntityId)}</EntityLink
									>
								{/if}
							</td>
							<td class="mono">{s.driver}</td>
							<td class="num mono">{fmtP(s.value)}</td>
							<td>
								{#if s.source === 'measured'}
									<span class="tag measured">measured</span>
								{:else}
									<span class="tag estimated">est.</span>
								{/if}
								{#if hasOutlierDefect(s.inventoryId)}
									<span
										class="tag defect"
										title={defectsByInventoryId.get(s.inventoryId)?.detailsLabel}
										>⚠ {OUTLIER_KIND}</span
									>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
{:else}
	<EmptyState>No {metric} data available for {entityLabel}.</EmptyState>
{/if}

<style>
	.view-toggle {
		display: inline-flex;
		gap: 0;
		margin: 0 0 8px;
		border: 1px solid var(--border);
		border-radius: 6px;
		overflow: hidden;
	}
	.view-toggle button {
		appearance: none;
		border: none;
		background: var(--bg-card);
		color: var(--text-muted);
		padding: 5px 12px;
		font-size: 12px;
		cursor: pointer;
		border-right: 1px solid var(--border);
	}
	.view-toggle button:last-child {
		border-right: none;
	}
	.view-toggle button:hover {
		color: var(--text);
	}
	.view-toggle button.active {
		background: var(--bg);
		color: var(--text);
		font-weight: 600;
	}

	.table-block {
		margin: 16px 0;
	}
	.table-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		max-width: 640px;
		margin-bottom: 6px;
	}
	.table-label {
		font-size: 12px;
		font-weight: 600;
		color: var(--text-muted);
	}

	.range-summary-table {
		border-collapse: collapse;
		font-size: 13px;
		margin: 0;
		width: fit-content;
	}
	.range-summary-table th {
		text-align: left;
		padding: 6px 14px;
		font-weight: 600;
		color: var(--text-muted);
	}
	.range-summary-table th .unit {
		font-size: 11px;
		font-weight: 400;
	}
	.range-summary-table td {
		padding: 6px 14px;
		font-variant-numeric: tabular-nums;
	}
	.range-summary-table tr {
		border-bottom: 1px solid var(--border);
	}
	.range-summary-table tr:last-child {
		border-bottom: none;
	}

	.range-table {
		border-collapse: collapse;
		font-size: 13px;
		margin: 0;
		width: fit-content;
	}
	.range-table th {
		text-align: left;
		padding: 6px 14px;
		font-weight: 600;
		color: var(--text-muted);
		border-bottom: 2px solid var(--border);
		vertical-align: bottom;
	}
	.range-table th.num {
		text-align: right;
	}
	.range-table th .unit {
		font-size: 11px;
		font-weight: 400;
	}
	.range-table td {
		padding: 5px 14px;
		border-bottom: 1px solid var(--border);
		font-variant-numeric: tabular-nums;
	}
	.range-table td.num {
		text-align: right;
	}
	.range-table tr:last-child td {
		border-bottom: none;
	}
	.range-table tr:hover td {
		background: var(--hover-bg);
	}
	.mono {
		font-family: ui-monospace, 'Cascadia Mono', Menlo, monospace;
	}
	.tag {
		display: inline-block;
		font-size: 10px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.3px;
		padding: 1px 6px;
		border-radius: 3px;
	}
	.tag.measured {
		color: #166534;
		background: #dcfce7;
	}
	.tag.estimated {
		color: #92400e;
		background: #fde68a;
	}
	.tag.defect {
		color: #991b1b;
		background: #fee2e2;
	}
	.range-table tr.outlier td {
		background: rgba(220, 38, 38, 0.06);
	}
	.outlier-note {
		font-size: 12px;
		color: #991b1b;
		background: #fef2f2;
		border: 1px solid #fecaca;
		border-left: 3px solid #dc2626;
		border-radius: 4px;
		padding: 8px 12px;
		margin: 0 0 12px;
		max-width: 640px;
		line-height: 1.45;
	}
	.outlier-note code {
		font-family: ui-monospace, 'Cascadia Mono', Menlo, monospace;
		font-size: 11px;
	}
</style>
