<script lang="ts">
	import type { Snippet } from 'svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import EntityLink from '$lib/components/EntityLink.svelte';
	import PressureRankLanesChart from '$lib/components/PressureRankLanesChart.svelte';
	import PressureBandsChart from '$lib/components/PressureBandsChart.svelte';
	import { rangeRowsChart } from '$lib/compare/pen-groups.js';
	import { PIAF_BANDS, PMAX_BANDS } from '$lib/bands.js';
	import type { PressureResponse, PressureRange } from '$data/lib/drawtab-loader.js';
	import type { DefectInfo } from '$data/lib/pressure/defects.js';
	import { fmtP } from '$data/lib/pressure/interpolate.js';
	import {
		cleanRangeUnits,
		outlierDefectKind,
		rangeStats,
		rangeStatsText,
		unitRangeStats,
	} from '$lib/pressure/range-summary.js';
	import {
		resolveRangeByUnit,
		type RangeMetric,
		type RangeSample,
		type ResolvedRangeUnit,
	} from '$data/lib/pressure/range-resolve.js';
	import { splitByDate, splitByTablet } from '$lib/pressure/split-readings.js';
	import RangeStatsInline from '$lib/components/RangeStatsInline.svelte';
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
		split = $bindable('none'),
		controls,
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
		/** "Split" choice (by tablet or by measurement date); bind it to keep the choice across tabs. */
		split?: 'none' | 'tablet' | 'date';
		/** Extra controls drawn first in the Style / Split row (the pen page's
		 * Unit dropdown). Shown even when there is no data, so a choice that
		 * leaves nothing to show can be undone. */
		controls?: Snippet;
	} = $props();

	let bands = $derived(metric === 'IAF' ? PIAF_BANDS : PMAX_BANDS);
	let axisStep = $derived(metric === 'IAF' ? 1 : 100);

	// Units flagged with THIS metric's outlier defect (pressure-outlier-iaf for
	// IAF, pressure-outlier-max for MAX) are known-bad for the metric: kept out
	// of the chart and stats so they can't skew them, but still listed (marked)
	// in the by-unit / by-sample tables and noted in the summary.
	let OUTLIER_KIND = $derived(outlierDefectKind(metric));
	function hasOutlierDefect(inventoryId: string): boolean {
		const info = defectsByInventoryId.get(inventoryId);
		return !!info && info.defects.some((d) => d.Kind === OUTLIER_KIND);
	}

	const byValue = (a: { value: number }, b: { value: number }) => a.value - b.value;

	// Clean set — drives the chart, stats, and summary. One resolved value per
	// unit (direct measurement wins, else the median session estimate);
	// outlier-defect units are excluded from both sources.
	// (cleanRangeUnits — shared with the pen family Basics IAF / MAX rows.)
	let resolved = $derived(
		cleanRangeUnits(metric, pressureSessions, measurements, defectsByInventoryId),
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

	let stats = $derived(rangeStats(resolved));

	// "Split": every chart row / lane and table group is one tablet's (or one date's)
	// readings, resolved on their own (a unit read on two tablets is in both).
	// Unsplit is one group over everything — the same numbers as above.
	interface Group {
		key: string;
		label: string;
		tabletEntityId: string;
		resolved: ResolvedRangeUnit[];
		allUnits: ResolvedRangeUnit[];
		samples: RangeSample[];
		allSamples: RangeSample[];
	}
	function buildGroup(
		key: string,
		label: string,
		tabletEntityId: string,
		sessions: PressureResponse[],
		meas: PressureRange[],
	): Group {
		const clean = cleanRangeUnits(metric, sessions, meas, defectsByInventoryId);
		const outliers = resolveRangeByUnit(
			metric,
			sessions.filter((s) => hasOutlierDefect(s.InventoryId)),
			meas.filter((m) => hasOutlierDefect(m.PenInventoryId)),
		);
		const all = [...clean, ...outliers].sort(byValue);
		return {
			key,
			label,
			tabletEntityId,
			resolved: clean,
			allUnits: all,
			samples: clean.flatMap((u) => u.samples).sort(bySampleOrder),
			allSamples: all.flatMap((u) => u.samples).sort(bySampleOrder),
		};
	}
	let isSplit = $derived(split !== 'none');
	// "Tablet" / "Date" — the export column and group-row noun.
	let splitNoun = $derived(split === 'tablet' ? 'Tablet' : 'Date');
	let splits = $derived(
		split === 'tablet'
			? splitByTablet(pressureSessions, measurements, tabletName)
			: split === 'date'
				? splitByDate(pressureSessions, measurements)
				: [],
	);
	let groups = $derived<Group[]>(
		isSplit
			? splits.map((g) =>
					buildGroup(
						g.key || 'unknown',
						g.label,
						split === 'tablet' ? g.key : '',
						g.sessions,
						g.measurements,
					),
				)
			: [
					{
						key: 'all',
						label: displayName,
						tabletEntityId: '',
						resolved,
						allUnits,
						samples,
						allSamples,
					},
				],
	);
	// The chart drops groups with nothing clean to draw (e.g. a tablet whose
	// only readings are from an outlier unit); the tables still list them.
	let chartGroups = $derived(groups.filter((g) => g.resolved.length > 0));

	// One unit's own readings as "2.6 ← 3.2 → 3.4" (the median alone when they
	// agree), for the by-unit table's export.
	function unitRangeText(u: ResolvedRangeUnit): string {
		const t = rangeStatsText(unitRangeStats(u));
		return t.min ? `${t.min} ← ${t.median} → ${t.max}` : t.median;
	}

	// The same three chart views as the Compare IAF / MAX chart, plus "Raw
	// data": the min / median / max summary, by-unit and by-sample tables,
	// which used to sit under the charts. (The two smoothed Distribution
	// views were removed.)
	type View = 'range' | 'lanes' | 'unitLanes' | 'raw';
	const VIEW_OPTIONS: { value: View; label: string; title: string }[] = [
		{
			value: 'range',
			label: 'Range',
			title: 'The range across pen units, a tick per unit, and a heavy median',
		},
		{
			value: 'unitLanes',
			label: 'Readings by unit',
			title: "Readings with one dot per pen unit: the median of that unit's measurements",
		},
		{
			value: 'lanes',
			label: 'Readings by sample',
			title: 'One dot per sample on the shaded rank bands (the 7P Demos ranking-page style)',
		},
		{
			value: 'raw',
			label: 'Raw data',
			title: 'The summary, by-unit and by-sample tables behind the charts',
		},
	];
	let view = $state<View>('range');

	let viewWord = $derived(
		view === 'range'
			? 'range'
			: view === 'lanes'
				? 'readings by sample'
				: view === 'unitLanes'
					? 'readings by unit'
					: 'raw data',
	);

	// "Range": one row — the min–max stripe, a tick per unit, a heavy median
	// (the Compare chart's rendering, for a single entity).
	let rangeChart = $derived(
		rangeRowsChart(
			chartGroups.map((g) => ({
				label: g.label,
				color: laneColor,
				values: g.resolved.map((r) => r.value),
				median: rangeStats(g.resolved)?.median ?? null,
			})),
			metric === 'IAF' ? 15 : 1000,
		),
	);

	// "Readings" view: the 7P Demos ranking-page rendering (one dot per
	// sample on the shaded rank bands). Uses the 7P axes (IAF to 15 gf, MAX to
	// 1000 gf); readings beyond the axis are drawn hollow at its edge.
	let laneAxisMax = $derived(metric === 'IAF' ? 15 : 1000);
	let lanes = $derived(
		chartGroups.map((g) => ({
			label: g.label,
			color: laneColor,
			points: g.samples.map((s) => ({
				value: s.value,
				inventoryId: s.inventoryId,
				tablet: tabletName(s.tabletEntityId),
				date: s.date,
				source: s.source,
			})),
		})),
	);
	// "Readings by unit": the same chart with one dot per pen unit, at the
	// unit's resolved value (the median of its measurements, or of its session
	// estimates when it has no direct measurement).
	let unitLanes = $derived(
		chartGroups.map((g) => ({
			label: g.label,
			color: laneColor,
			measurementCount: g.samples.length,
			points: g.resolved.map((u) => ({
				value: u.value,
				inventoryId: u.inventoryId,
				source: u.source,
				note:
					u.count > 1
						? `median of ${u.count} ${u.source === 'measured' ? 'measurements' : 'sessions'}`
						: `1 ${u.source === 'measured' ? 'measurement' : 'session'}`,
			})),
		})),
	);
	let splitWord = $derived(isSplit ? ` by ${splitNoun.toLowerCase()}` : '');
	let currentHeading = $derived(`${displayName} — ${metric} ${viewWord}${splitWord}`);
	let currentTitle = $derived(`${chartTitlePrefix} ${metric} ${viewWord}${splitWord}`);

	let chartSubtitle = $derived.by(() => {
		if (resolved.length === 0) return undefined;
		const fmt = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
		// Exactly which pen models the data comes from (a family spans several),
		// each with its number of units: "Pro Pen 2 KP-504E (8 units)".
		const models = modelsWithUnitCounts(resolved, (id) => penLabelById.get(id) ?? penModelId(id));
		const sampleViews = view === 'lanes';
		return sampleViews ? `${models} · ${fmt(samples.length, 'sample', 'samples')}` : models;
	});

	let nameSlug = $derived(slugify(chartTitlePrefix) || 'pen');
	let metricLower = $derived(metric.toLowerCase());

	let summaryExportRows = $derived<(string | number)[][]>(
		isSplit
			? groups.flatMap((g) => {
					const st = rangeStats(g.resolved);
					return st ? [[g.label, fmtP(st.min), fmtP(st.median), fmtP(st.max)]] : [];
				})
			: stats
				? [
						['Min', fmtP(stats.min)],
						['Median', fmtP(stats.median)],
						['Max', fmtP(stats.max)],
					]
				: [],
	);
	let summaryExportHeaders = $derived(
		isSplit
			? [splitNoun, `Min ${metric} (gf)`, `Median ${metric} (gf)`, `Max ${metric} (gf)`]
			: ['Statistic', `${metric} (gf)`],
	);
	let unitExportHeaders = $derived([
		...(isSplit ? [splitNoun] : []),
		'Pen Model ID',
		'Inventory ID',
		`${metric}, min ← median → max (gf)`,
		'Source',
		'Samples',
		'Defect',
	]);
	let unitExportRows = $derived<(string | number)[][]>(
		groups.flatMap((g) =>
			g.allUnits.map((r) => [
				...(isSplit ? [g.label] : []),
				penModelId(r.penEntityId),
				r.inventoryId,
				unitRangeText(r),
				r.source,
				r.count,
				hasOutlierDefect(r.inventoryId) ? OUTLIER_KIND : '',
			]),
		),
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
		groups
			.flatMap((g) => g.allSamples)
			.map((s) => [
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

{#snippet groupRow(g: Group, cols: number, n: number, what: string)}
	<tr class="group-row">
		<td colspan={cols}>
			{#if g.tabletEntityId}
				<EntityLink entityId={g.tabletEntityId}>{g.label}</EntityLink>
			{:else}{g.label}{/if}
			<span class="group-count">· {n} {n === 1 ? what : `${what}s`}</span>
		</td>
	</tr>
{/snippet}

{#if stats || controls}
	<div class="view-toggle">
		{@render controls?.()}
		{#if stats}
			<label class="split-label">
				Style
				<select bind:value={view}>
					{#each VIEW_OPTIONS as o (o.value)}
						<option value={o.value} title={o.title}>{o.label}</option>
					{/each}
				</select>
			</label>
			<label class="split-label">
				Split
				<select bind:value={split}>
					<option value="none">None</option>
					<option value="tablet">By tablet</option>
					<option value="date">By measurement date</option>
				</select>
			</label>
		{/if}
	</div>
{/if}

{#if view === 'range' && stats}
	<PressureBandsChart
		{bands}
		axisMax={laneAxisMax}
		{axisStep}
		unit="gf"
		showUnitInAxis={false}
		axisTitle="{metric} (gf)"
		heading={currentHeading}
		subtitle={chartSubtitle}
		title={currentTitle}
		shadedRanges={rangeChart.shadedRanges}
		markers={rangeChart.markers}
		rowHeight={44}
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
	{#if (view === 'range' || view === 'raw') && outlierUnits.length > 0}
		<p class="outlier-note">
			⚠ Excluded from the chart and summary — {outlierUnits.length}
			unit{outlierUnits.length === 1 ? '' : 's'} marked
			<code>{OUTLIER_KIND}</code>: {outlierNote}.
		</p>
	{/if}
	{#if view === 'raw'}
		<div class="table-block">
			<div class="table-toolbar">
				<span class="table-label">{metric} — min ← median → max</span>
				<ExportTableButton
					entityType="pressure-range"
					title={`${displayName} — ${metric} summary`}
					filename={`${metricLower}-summary-${nameSlug}`}
					headers={summaryExportHeaders}
					rows={summaryExportRows}
				/>
			</div>
			<p class="range-summary"><RangeStatsInline {stats} counts /></p>
			{#if isSplit}
				<table class="range-table split-summary">
					<tbody>
						{#each chartGroups as g (g.key)}
							<tr>
								<td>
									{#if g.tabletEntityId}
										<EntityLink entityId={g.tabletEntityId}>{g.label}</EntityLink>
									{:else}{g.label}{/if}
								</td>
								<td><RangeStatsInline stats={rangeStats(g.resolved)} counts /></td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
	{/if}
	{#if view === 'raw'}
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
						<th
							class="range-col"
							title="Min ← median → max over this unit's readings; the median is the unit's {metric}"
							>{metric}<br /><span class="unit">min ← median → max (gf)</span></th
						>
						<th>Source</th>
						<th class="num" title="Number of datapoints">n</th>
					</tr>
				</thead>
				{#each groups as g (g.key)}
					<tbody>
						{#if isSplit}
							{@render groupRow(g, 5, g.allUnits.length, 'unit')}
						{/if}
						{#each g.allUnits as r (r.inventoryId)}
							<tr class:outlier={hasOutlierDefect(r.inventoryId)}>
								<td class="mono">
									<EntityLink entityId={r.penEntityId}>{penModelId(r.penEntityId)}</EntityLink>
								</td>
								<td class="mono">{r.inventoryId}</td>
								<td class="range-col"><RangeStatsInline stats={unitRangeStats(r)} /></td>
								<td>
									{#if r.source === 'measured'}
										<span class="tag measured" title="Direct measurement ({r.count})">measured</span
										>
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
				{/each}
			</table>
		</div>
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
				{#each groups as g (g.key)}
					<tbody>
						{#if isSplit}
							{@render groupRow(g, 7, g.allSamples.length, 'sample')}
						{/if}
						{#each g.allSamples as s, i (s.inventoryId + '|' + s.date + '|' + i)}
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
										<EntityLink entityId={s.tabletEntityId}
											>{tabletName(s.tabletEntityId)}</EntityLink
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
				{/each}
			</table>
		</div>
	{/if}
{:else}
	<EmptyState>No {metric} data available for {entityLabel}.</EmptyState>
{/if}

<style>
	.view-toggle {
		margin: 0 0 8px;
		display: flex;
		align-items: center;
		gap: 16px;
		flex-wrap: wrap;
	}
	.split-label {
		font-size: 12px;
		color: var(--text-muted);
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.split-label select {
		font-size: 12px;
		padding: 3px 6px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-input);
		color: var(--text);
	}
	.split-summary {
		margin-top: 8px;
	}
	.range-table tr.group-row td {
		padding-top: 14px;
		font-weight: 600;
		color: var(--text);
		border-bottom: 2px solid var(--border);
	}
	.range-table tr.group-row:hover td {
		background: none;
	}
	.group-count {
		font-weight: 400;
		color: var(--text-muted);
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

	.range-summary {
		margin: 0;
		font-size: var(--type-body);
		font-variant-numeric: tabular-nums;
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
	.range-table td.range-col {
		white-space: nowrap;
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
