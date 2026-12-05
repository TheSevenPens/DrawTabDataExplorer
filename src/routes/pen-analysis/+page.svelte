<script lang="ts">
	import { MIN_VARIATION_SAMPLES, rankBy } from '$lib/pen-analysis/ranking.js';
	import { createExportDialogHost } from '$lib/export-dialog-host.svelte.js';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { resolve } from '$app/paths';
	import ChromeLayout from '$lib/components/ChromeLayout.svelte';
	import ExportDialog from '$lib/components/ExportDialog.svelte';
	import ExportTableButton from '$lib/components/ExportTableButton.svelte';
	import SectionedPage, { type Section } from '$lib/components/SectionedPage.svelte';
	import { flaggedPenTotalCount } from '$lib/flagged-store.js';
	import { penSubNavTabs } from '$lib/nav/subnav-tabs.js';
	import {
		PIAF_BANDS,
		PMAX_BANDS,
		PEN_DIAMETER_BANDS,
		PEN_WEIGHT_BANDS,
		PEN_LENGTH_BANDS,
		type Band,
	} from '$lib/bands.js';
	import PressureRankLanesChart, {
		type RankLane,
	} from '$lib/components/PressureRankLanesChart.svelte';
	import SegmentedControl from '$lib/components/SegmentedControl.svelte';
	import type { Pen, PressureResponse } from '$data/lib/drawtab-loader.js';
	import { brandName } from '$data/lib/drawtab-loader.js';
	import type { InventoryPen } from '$data/lib/entities/inventory-pen-fields.js';
	import { estimatePmax, fmtP } from '$data/lib/pressure/interpolate.js';
	import { resolveRangeByUnit, type ResolvedRangeUnit } from '$data/lib/pressure/range-resolve.js';
	import { buildInventoryDefects } from '$data/lib/pressure/defects.js';
	import { penFullName, penBrandAndName } from '$lib/pen-helpers.js';
	import PressureMetricSection, {
		type MetricRow,
	} from '$lib/pen-analysis/PressureMetricSection.svelte';

	let { data } = $props();
	let pressureSessions: PressureResponse[] = $derived(data.pressureSessions ?? []);
	let inventoryPens: InventoryPen[] = $derived(data.inventoryPens ?? []);
	let pens: Pen[] = $derived(data.pens ?? []);

	let penTabs = $derived(penSubNavTabs({ flaggedPenCount: $flaggedPenTotalCount }));

	let defectsByInventoryId = $derived(buildInventoryDefects(inventoryPens));

	let nonDefectiveSessions = $derived(
		pressureSessions.filter((s) => !defectsByInventoryId.has(s.InventoryId)),
	);

	function buildMetricRows(
		getValue: (records: PressureResponse['Records']) => number | null,
	): MetricRow[] {
		return nonDefectiveSessions
			.map((s) => {
				const value = getValue(s.Records);
				if (value === null || !Number.isFinite(value)) return null;
				return { value, penEntityId: s.PenEntityId, inventoryId: s.InventoryId };
			})
			.filter((r): r is MetricRow => r !== null);
	}

	// Both metrics resolve per pen unit — a direct measurement wins over the
	// estimate derived from that unit's sessions (measured wins per unit).
	let iafMeasurements = $derived(data.iafMeasurements ?? []);
	let maxMeasurements = $derived(data.maxMeasurements ?? []);
	let iafResolved = $derived(resolveRangeByUnit('IAF', nonDefectiveSessions, iafMeasurements));
	let maxResolved = $derived(resolveRangeByUnit('MAX', nonDefectiveSessions, maxMeasurements));
	let iafMeasuredCount = $derived(iafResolved.filter((r) => r.source === 'measured').length);

	// Distribution sections: one resolved value per unit (the median of that
	// unit's measured-or-estimated datapoints).
	let piafRows = $derived(
		iafResolved.map((u) => ({
			value: u.value,
			penEntityId: u.penEntityId,
			inventoryId: u.inventoryId,
		})),
	);
	let maxRows = $derived(buildMetricRows(estimatePmax));

	// Physical dimensions — one row per pen model that records the value.
	// inventoryId is unused here (these are model-level specs, not per-unit),
	// so the section passes its own subtitle instead of the pressure breakdown.
	function dimensionRows(getValue: (p: Pen) => string | undefined): MetricRow[] {
		return pens
			.map((p) => {
				const raw = getValue(p);
				const value = Number(raw);
				if (raw == null || raw === '' || !Number.isFinite(value)) return null;
				return { value, penEntityId: p.EntityId, inventoryId: '' };
			})
			.filter((r): r is MetricRow => r !== null);
	}
	let diameterRows = $derived(dimensionRows((p) => p.Diameter));
	let weightRows = $derived(dimensionRows((p) => p.Weight));
	let lengthRows = $derived(dimensionRows((p) => p.Length));

	// Tag-based pen groups. "UD EMR" lists every pen tagged "UDEMR".
	let udemrPens = $derived(
		pens
			.filter((p) => p.Tags?.includes('UDEMR'))
			.sort((a, b) => penBrandAndName(a).localeCompare(penBrandAndName(b))),
	);

	const penCountLabel = (n: number) => `${n} pen${n === 1 ? '' : 's'}`;
	function dimensionExportRows(rows: MetricRow[]): (string | number)[][] {
		return rows.map((r) => {
			const pen = penById.get(r.penEntityId);
			return [pen ? penFullName(pen) : r.penEntityId, fmtP(r.value)];
		});
	}

	// Per-datapoint samples (measured-wins applied per unit), feeding the
	// ranking tables so each row can report how many direct measurements vs
	// estimates went into its min/median/max.
	type RankSample = {
		value: number;
		penEntityId: string;
		inventoryId: string;
		source: 'measured' | 'estimated';
		date?: string;
	};
	function flattenSamples(units: ResolvedRangeUnit[]): RankSample[] {
		return units.flatMap((u) =>
			u.samples.map((s) => ({
				value: s.value,
				penEntityId: u.penEntityId,
				inventoryId: u.inventoryId,
				source: s.source,
				date: s.date,
			})),
		);
	}
	let iafRankRows = $derived(flattenSamples(iafResolved));
	let maxRankRows = $derived(flattenSamples(maxResolved));

	function median(xs: number[]): number {
		const s = [...xs].sort((a, b) => a - b);
		const mid = Math.floor(s.length / 2);
		return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
	}

	// Aggregate sessions into ranked rows — either per pen model (default) or
	// per physical pen unit (InventoryId). Each section's "View" dropdown
	// picks which. Aggregated across non-defective sessions so a single noisy
	// session doesn't tip the ranking.
	let penById = $derived(new Map(pens.map((p) => [p.EntityId, p])));
	let invPenByInventoryId = $derived(new Map(inventoryPens.map((u) => [u.InventoryId, u])));

	type RankMode = 'models' | 'units';

	type RankRow = {
		key: string; // penEntityId (models) or inventoryId (units)
		label: string; // display name
		href: string; // detail-page link
		min: number;
		median: number;
		max: number;
		/** Mean (average) of the datapoints behind this row, in gf. */
		mean: number;
		/** Sample standard deviation (n−1) of the datapoints behind this row, in gf. */
		stdDev: number;
		/** Datapoints behind min/median/max, split by source. */
		measuredCount: number;
		estimatedCount: number;
		/** The datapoints themselves, for the readings chart. */
		samples: RankSample[];
	};

	function stdDev(xs: number[]): number {
		// Sample standard deviation (n−1). A single datapoint has no spread → 0.
		if (xs.length < 2) return 0;
		const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
		const v = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1);
		return Math.sqrt(v);
	}

	function statsOf(
		samples: RankSample[],
	): Pick<
		RankRow,
		'min' | 'median' | 'max' | 'mean' | 'stdDev' | 'measuredCount' | 'estimatedCount' | 'samples'
	> {
		const values = samples.map((s) => s.value);
		return {
			min: Math.min(...values),
			median: median(values),
			max: Math.max(...values),
			mean: values.reduce((a, b) => a + b, 0) / values.length,
			stdDev: stdDev(values),
			measuredCount: samples.filter((s) => s.source === 'measured').length,
			estimatedCount: samples.filter((s) => s.source === 'estimated').length,
			samples,
		};
	}

	function aggregateByPenModel(rows: RankSample[]): RankRow[] {
		const byPen = new Map<string, RankSample[]>();
		for (const r of rows) {
			const arr = byPen.get(r.penEntityId);
			if (arr) arr.push(r);
			else byPen.set(r.penEntityId, [r]);
		}
		return [...byPen.entries()].map(([penEntityId, samples]) => {
			const pen = penById.get(penEntityId);
			return {
				key: penEntityId,
				label: pen ? penFullName(pen) : penEntityId,
				href: resolve('/entity/[entityId]', { entityId: penEntityId }),
				...statsOf(samples),
			};
		});
	}

	function aggregateByPenUnit(rows: RankSample[]): RankRow[] {
		const byUnit = new Map<string, RankSample[]>();
		for (const r of rows) {
			const g = byUnit.get(r.inventoryId);
			if (g) g.push(r);
			else byUnit.set(r.inventoryId, [r]);
		}
		return [...byUnit.entries()].map(([inventoryId, samples]) => {
			const penEntityId = samples[0].penEntityId;
			const pen = penById.get(penEntityId);
			const unit = invPenByInventoryId.get(inventoryId);
			const name = pen ? penBrandAndName(pen) : penEntityId;
			return {
				key: inventoryId,
				label: `${name} (${inventoryId})`,
				href: unit
					? resolve('/pen-inventory/[id]', { id: unit._id })
					: resolve('/entity/[entityId]', { entityId: penEntityId }),
				...statsOf(samples),
			};
		});
	}

	// Full per-section pipeline: optional brand filter → aggregate by the
	// chosen mode → sort by median → take the top `count`. Brand is filtered
	// before aggregating so the ranking reflects only the selected brand.
	function sectionRows(
		metricRows: RankSample[],
		brand: string,
		mode: RankMode,
		dir: 'asc' | 'desc',
		count: number,
		sortKey: 'median' | 'stdDev' = 'median',
	): RankRow[] {
		const filtered = brand
			? metricRows.filter((r) => penById.get(r.penEntityId)?.Brand === brand)
			: metricRows;
		const agg = mode === 'units' ? aggregateByPenUnit(filtered) : aggregateByPenModel(filtered);
		return rankBy(agg, sortKey, dir, count);
	}

	// Props bundle for the rankTable snippet — one object per section keeps the
	// (now several) per-section controls readable instead of a long positional
	// argument list.
	type RankTableProps = {
		rows: RankRow[];
		title: string;
		filename: string;
		count: number;
		onCountChange: (n: number) => void;
		mode: RankMode;
		onModeChange: (m: RankMode) => void;
		brand: string;
		onBrandChange: (b: string) => void;
		brands: string[];
		/** Show Mean (gf) and Std Dev (gf) columns. */
		showStdDev?: boolean;
		/** When set, render the readings chart below the table: one lane per
		 * row, a dot per pen unit or per sample. */
		chart?: { bands: Band[]; axisMax: number; axisStep: number };
	};

	// Brands present in the measured (non-defective) sessions, sorted by
	// display name. Drives every section's brand-filter dropdown.
	let availableBrands = $derived.by(() => {
		const set = new Set<string>();
		for (const s of nonDefectiveSessions) {
			const b = penById.get(s.PenEntityId)?.Brand;
			if (b) set.add(b);
		}
		return [...set].sort((a, b) => brandName(a).localeCompare(brandName(b)));
	});

	// Per-section display state — each section's dropdowns control only itself.
	const ROW_COUNT_OPTIONS = [10, 20, 30];
	let lowestPiafCount = $state(10);
	let highestPiafCount = $state(10);
	let highestPiafVarCount = $state(10);
	let lowestPiafVarCount = $state(10);
	let lowestMaxCount = $state(10);
	let highestMaxCount = $state(10);
	let lowestPiafMode = $state<RankMode>('models');
	let highestPiafMode = $state<RankMode>('models');
	let highestPiafVarMode = $state<RankMode>('models');
	let lowestPiafVarMode = $state<RankMode>('models');
	let lowestMaxMode = $state<RankMode>('models');
	let highestMaxMode = $state<RankMode>('models');
	let lowestPiafBrand = $state('');
	let highestPiafBrand = $state('');
	let highestPiafVarBrand = $state('');
	let lowestPiafVarBrand = $state('');
	let lowestMaxBrand = $state('');
	let highestMaxBrand = $state('');

	let lowestPiafRows = $derived(
		sectionRows(iafRankRows, lowestPiafBrand, lowestPiafMode, 'asc', lowestPiafCount),
	);
	let highestPiafRows = $derived(
		sectionRows(iafRankRows, highestPiafBrand, highestPiafMode, 'desc', highestPiafCount),
	);
	let highestPiafVarRows = $derived(
		sectionRows(
			iafRankRows,
			highestPiafVarBrand,
			highestPiafVarMode,
			'desc',
			highestPiafVarCount,
			'stdDev',
		),
	);
	let lowestPiafVarRows = $derived(
		sectionRows(
			iafRankRows,
			lowestPiafVarBrand,
			lowestPiafVarMode,
			'asc',
			lowestPiafVarCount,
			'stdDev',
		),
	);
	let lowestMaxRows = $derived(
		sectionRows(maxRankRows, lowestMaxBrand, lowestMaxMode, 'asc', lowestMaxCount),
	);
	let highestMaxRows = $derived(
		sectionRows(maxRankRows, highestMaxBrand, highestMaxMode, 'desc', highestMaxCount),
	);

	const sectionDefs: Section[] = [
		{ id: 'iaf', category: 'Pressure', label: 'IAF' },
		{ id: 'lowest-iaf', category: 'Pressure', label: 'Lowest IAF' },
		{ id: 'highest-iaf', category: 'Pressure', label: 'Highest IAF' },
		{ id: 'lowest-iaf-variation', category: 'Pressure', label: 'Lowest IAF Variation' },
		{ id: 'highest-iaf-variation', category: 'Pressure', label: 'Highest IAF Variation' },
		{ id: 'max', category: 'Pressure', label: 'MAX' },
		{ id: 'lowest-max', category: 'Pressure', label: 'Lowest MAX' },
		{ id: 'highest-max', category: 'Pressure', label: 'Highest MAX' },
		{ id: 'diameter', category: 'Dimensions', label: 'Diameter' },
		{ id: 'weight', category: 'Dimensions', label: 'Weight' },
		{ id: 'length', category: 'Dimensions', label: 'Length' },
		{ id: 'ud-emr', category: 'Tags', label: 'UD EMR' },
	];

	// The ranking charts use the Compare page's IAF / MAX "Readings" chart:
	// one lane per ranked row, a dot per pen unit (the median of its
	// readings) or a dot per sample. One toggle shared by every ranking.
	type ReadingsView = 'unit' | 'sample';
	let readingsView = $state<ReadingsView>('unit');

	function rankLanes(rows: RankRow[], view: ReadingsView): RankLane[] {
		return rows.map((r) => {
			if (view === 'sample') {
				return {
					label: r.label,
					color: 'var(--accent)',
					points: r.samples.map((s) => ({
						value: s.value,
						inventoryId: s.inventoryId,
						date: s.date,
						source: s.source,
					})),
				};
			}
			const byUnit = new Map<string, RankSample[]>();
			for (const s of r.samples) {
				const g = byUnit.get(s.inventoryId);
				if (g) g.push(s);
				else byUnit.set(s.inventoryId, [s]);
			}
			return {
				label: r.label,
				color: 'var(--accent)',
				measurementCount: r.samples.length,
				points: [...byUnit.entries()].map(([inventoryId, g]) => {
					const source = g[0].source;
					const kind = source === 'measured' ? 'measurement' : 'session';
					return {
						value: median(g.map((s) => s.value)),
						inventoryId,
						source,
						note: g.length > 1 ? `median of ${g.length} ${kind}s` : `1 ${kind}`,
					};
				}),
			};
		});
	}

	const exportHost = createExportDialogHost();
	const openExport = exportHost.open;
</script>

{#snippet rankTable(p: RankTableProps)}
	{#if p.rows.length === 0}
		<EmptyState>No measurements available.</EmptyState>
	{:else}
		<div class="rank-controls">
			<div class="controls-left">
				<label class="show-count">
					Brand
					<select onchange={(e) => p.onBrandChange(e.currentTarget.value)}>
						<option value="" selected={p.brand === ''}>Any brand</option>
						{#each p.brands as b (b)}
							<option value={b} selected={p.brand === b}>{brandName(b)}</option>
						{/each}
					</select>
				</label>
				<label class="show-count">
					View
					<select onchange={(e) => p.onModeChange(e.currentTarget.value as RankMode)}>
						<option value="models" selected={p.mode === 'models'}>Pen models</option>
						<option value="units" selected={p.mode === 'units'}>Pen units</option>
					</select>
				</label>
				<label class="show-count">
					Show
					<select onchange={(e) => p.onCountChange(Number(e.currentTarget.value))}>
						{#each ROW_COUNT_OPTIONS as n (n)}
							<option value={n} selected={p.count === n}>{n}</option>
						{/each}
					</select>
				</label>
			</div>
			<ExportTableButton
				entityType="pen-analysis"
				title={p.title}
				filename={p.filename}
				headers={[
					'Rank',
					p.mode === 'units' ? 'Pen unit' : 'Pen',
					'Min (gf)',
					'Median (gf)',
					'Max (gf)',
					...(p.showStdDev ? ['Mean (gf)', 'Std Dev (gf)'] : []),
					'Measured',
					'Estimated',
				]}
				rows={p.rows.map((r, i) => [
					i + 1,
					r.label,
					fmtP(r.min),
					fmtP(r.median),
					fmtP(r.max),
					...(p.showStdDev ? [fmtP(r.mean), fmtP(r.stdDev)] : []),
					r.measuredCount,
					r.estimatedCount,
				])}
			/>
		</div>
		<table class="rank-table">
			<thead>
				<tr>
					<th class="num">#</th>
					<th>{p.mode === 'units' ? 'Pen unit' : 'Pen'}</th>
					<th class="num">Min <span class="unit">(gf)</span></th>
					<th class="num">Median <span class="unit">(gf)</span></th>
					<th class="num">Max <span class="unit">(gf)</span></th>
					{#if p.showStdDev}<th class="num">Mean <span class="unit">(gf)</span></th><th class="num"
							>Std Dev <span class="unit">(gf)</span></th
						>{/if}
					<th class="num" title="Direct measurements behind these numbers">Measured</th>
					<th class="num" title="Estimates behind these numbers">Estimated</th>
				</tr>
			</thead>
			<tbody>
				{#each p.rows as r, i (r.key)}
					<tr>
						<td class="num mono">{i + 1}</td>
						<td><a href={r.href}>{r.label}</a></td>
						<td class="num mono">{fmtP(r.min)}</td>
						<td class="num mono">{fmtP(r.median)}</td>
						<td class="num mono">{fmtP(r.max)}</td>
						{#if p.showStdDev}<td class="num mono">{fmtP(r.mean)}</td><td class="num mono"
								>{fmtP(r.stdDev)}</td
							>{/if}
						<td class="num mono">{r.measuredCount}</td>
						<td class="num mono">{r.estimatedCount}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if p.chart}
			{@const chart = p.chart}
			{@const lanes = rankLanes(p.rows, readingsView)}
			{@const dots = lanes.reduce((n, l) => n + l.points.length, 0)}
			<div class="rank-chart">
				<div class="readings-toggle">
					<SegmentedControl
						ariaLabel="Chart style"
						bind:value={readingsView}
						options={[
							{ value: 'unit', label: 'Readings by unit' },
							{ value: 'sample', label: 'Readings by sample' },
						]}
					/>
				</div>
				<PressureRankLanesChart
					bands={chart.bands}
					{lanes}
					axisMax={chart.axisMax}
					axisStep={chart.axisStep}
					axisTitle={chart.bands === PIAF_BANDS ? 'IAF (gf)' : 'MAX (gf)'}
					heading={p.title}
					subtitle={readingsView === 'unit'
						? `one lane per row · a dot per pen unit (median of its readings) · ${dots} units`
						: `one lane per row · a dot per sample · ${dots} samples`}
					title="{p.filename}-readings-by-{readingsView}"
				/>
			</div>
		{/if}
	{/if}
{/snippet}

<ChromeLayout subNavTabs={penTabs}>
	<h1 class="sr-only">Pen Analysis</h1>

	<SectionedPage sections={sectionDefs} defaultSection="iaf">
		{#snippet content(activeSection: string)}
			{#if activeSection === 'iaf'}
				<section class="section">
					<PressureMetricSection
						title="IAF Distribution"
						description={`Initial Activation Force per pen unit — direct measurement where available, otherwise estimated from pressure sessions. Lower is better — a lighter touch means more natural shading and less hand fatigue. ${iafMeasuredCount} of ${iafResolved.length} units measured directly.`}
						bands={PIAF_BANDS}
						axisMax={22}
						binSize={0.5}
						tickStep={1}
						rows={piafRows}
						onExport={() =>
							openExport(
								'IAF per session',
								'pen-analysis-iaf',
								['Inventory ID', 'Pen', 'IAF (gf)'],
								piafRows.map((r) => [r.inventoryId, r.penEntityId, fmtP(r.value)]),
							)}
					/>
				</section>
			{/if}

			{#if activeSection === 'lowest-iaf'}
				<section class="section">
					<h2>Lowest IAF</h2>
					{@render rankTable({
						rows: lowestPiafRows,
						title: 'Lowest IAF',
						filename: 'pen-analysis-lowest-iaf',
						count: lowestPiafCount,
						onCountChange: (n) => (lowestPiafCount = n),
						mode: lowestPiafMode,
						onModeChange: (m) => (lowestPiafMode = m),
						brand: lowestPiafBrand,
						onBrandChange: (b) => (lowestPiafBrand = b),
						brands: availableBrands,
						showStdDev: true,
						chart: { bands: PIAF_BANDS, axisMax: 15, axisStep: 1 },
					})}
				</section>
			{/if}

			{#if activeSection === 'highest-iaf'}
				<section class="section">
					<h2>Highest IAF</h2>
					{@render rankTable({
						rows: highestPiafRows,
						title: 'Highest IAF',
						filename: 'pen-analysis-highest-iaf',
						count: highestPiafCount,
						onCountChange: (n) => (highestPiafCount = n),
						mode: highestPiafMode,
						onModeChange: (m) => (highestPiafMode = m),
						brand: highestPiafBrand,
						onBrandChange: (b) => (highestPiafBrand = b),
						brands: availableBrands,
						showStdDev: true,
						chart: { bands: PIAF_BANDS, axisMax: 15, axisStep: 1 },
					})}
				</section>
			{/if}

			{#if activeSection === 'lowest-iaf-variation'}
				<section class="section">
					<h2>Lowest IAF Variation</h2>
					<p class="description">
						Pen models whose IAF datapoints agree most closely (sample standard deviation, gf) — low
						variation means consistent activation force across a model's units and sessions. Only
						rows with at least {MIN_VARIATION_SAMPLES} datapoints are ranked: one or two readings agree
						by default, which says nothing about consistency.
					</p>
					{@render rankTable({
						rows: lowestPiafVarRows,
						title: 'Lowest IAF Variation',
						filename: 'pen-analysis-lowest-iaf-variation',
						count: lowestPiafVarCount,
						onCountChange: (n) => (lowestPiafVarCount = n),
						mode: lowestPiafVarMode,
						onModeChange: (m) => (lowestPiafVarMode = m),
						brand: lowestPiafVarBrand,
						onBrandChange: (b) => (lowestPiafVarBrand = b),
						brands: availableBrands,
						showStdDev: true,
						chart: { bands: PIAF_BANDS, axisMax: 15, axisStep: 1 },
					})}
				</section>
			{/if}

			{#if activeSection === 'highest-iaf-variation'}
				<section class="section">
					<h2>Highest IAF Variation</h2>
					<p class="description">
						Pen models whose IAF datapoints are the most spread out (sample standard deviation, gf)
						— high variation flags inconsistent activation force across a model's units and
						sessions.
					</p>
					{@render rankTable({
						rows: highestPiafVarRows,
						title: 'Highest IAF Variation',
						filename: 'pen-analysis-highest-iaf-variation',
						count: highestPiafVarCount,
						onCountChange: (n) => (highestPiafVarCount = n),
						mode: highestPiafVarMode,
						onModeChange: (m) => (highestPiafVarMode = m),
						brand: highestPiafVarBrand,
						onBrandChange: (b) => (highestPiafVarBrand = b),
						brands: availableBrands,
						showStdDev: true,
						chart: { bands: PIAF_BANDS, axisMax: 15, axisStep: 1 },
					})}
				</section>
			{/if}

			{#if activeSection === 'max'}
				<section class="section">
					<PressureMetricSection
						title="MAX Distribution"
						description="Force needed to reach 100% logical pressure across all non-defective measurement sessions. Too low forces the user to push uncomfortably hard; too high reduces dynamic range."
						bands={PMAX_BANDS}
						axisMax={1000}
						binSize={25}
						tickStep={100}
						rows={maxRows}
						onExport={() =>
							openExport(
								'MAX per session',
								'pen-analysis-max',
								['Inventory ID', 'Pen', 'MAX (gf)'],
								maxRows.map((r) => [r.inventoryId, r.penEntityId, fmtP(r.value)]),
							)}
					/>
				</section>
			{/if}

			{#if activeSection === 'lowest-max'}
				<section class="section">
					<h2>Lowest MAX</h2>
					{@render rankTable({
						rows: lowestMaxRows,
						title: 'Lowest MAX',
						filename: 'pen-analysis-lowest-max',
						count: lowestMaxCount,
						onCountChange: (n) => (lowestMaxCount = n),
						mode: lowestMaxMode,
						onModeChange: (m) => (lowestMaxMode = m),
						brand: lowestMaxBrand,
						onBrandChange: (b) => (lowestMaxBrand = b),
						brands: availableBrands,
						showStdDev: true,
						chart: { bands: PMAX_BANDS, axisMax: 1000, axisStep: 100 },
					})}
				</section>
			{/if}

			{#if activeSection === 'highest-max'}
				<section class="section">
					<h2>Highest MAX</h2>
					{@render rankTable({
						rows: highestMaxRows,
						title: 'Highest MAX',
						filename: 'pen-analysis-highest-max',
						count: highestMaxCount,
						onCountChange: (n) => (highestMaxCount = n),
						mode: highestMaxMode,
						onModeChange: (m) => (highestMaxMode = m),
						brand: highestMaxBrand,
						onBrandChange: (b) => (highestMaxBrand = b),
						brands: availableBrands,
						showStdDev: true,
						chart: { bands: PMAX_BANDS, axisMax: 1000, axisStep: 100 },
					})}
				</section>
			{/if}

			{#if activeSection === 'diameter'}
				<section class="section">
					<PressureMetricSection
						title="Diameter Distribution"
						description="Barrel diameter across every pen model with a recorded value. Thicker barrels suit a relaxed grip; thinner ones a precise, pencil-like hold."
						bands={PEN_DIAMETER_BANDS}
						axisMax={34}
						binSize={1}
						tickStep={5}
						unit="mm"
						rows={diameterRows}
						subtitleOverride={penCountLabel(diameterRows.length)}
						onExport={() =>
							openExport(
								'Diameter',
								'pen-analysis-diameter',
								['Pen', 'Diameter (mm)'],
								dimensionExportRows(diameterRows),
							)}
					/>
				</section>
			{/if}

			{#if activeSection === 'weight'}
				<section class="section">
					<PressureMetricSection
						title="Weight Distribution"
						description="Pen weight across every pen model with a recorded value. Heavier pens feel substantial but can fatigue over long sessions; lighter ones reduce strain."
						bands={PEN_WEIGHT_BANDS}
						axisMax={32}
						binSize={1}
						tickStep={5}
						unit="g"
						rows={weightRows}
						subtitleOverride={penCountLabel(weightRows.length)}
						onExport={() =>
							openExport(
								'Weight',
								'pen-analysis-weight',
								['Pen', 'Weight (g)'],
								dimensionExportRows(weightRows),
							)}
					/>
				</section>
			{/if}

			{#if activeSection === 'length'}
				<section class="section">
					<PressureMetricSection
						title="Length Distribution"
						description="Overall length across every pen model with a recorded value. Longer pens balance differently in the hand than shorter, stubbier ones."
						bands={PEN_LENGTH_BANDS}
						axisMax={180}
						binSize={2}
						tickStep={10}
						unit="mm"
						rows={lengthRows}
						subtitleOverride={penCountLabel(lengthRows.length)}
						onExport={() =>
							openExport(
								'Length',
								'pen-analysis-length',
								['Pen', 'Length (mm)'],
								dimensionExportRows(lengthRows),
							)}
					/>
				</section>
			{/if}

			{#if activeSection === 'ud-emr'}
				<section class="section">
					<h2>UD EMR</h2>
					<p class="description">
						Pens tagged <code>UDEMR</code> — universal-display EMR styli usable across compatible EMR
						tablets.
					</p>
					{#if udemrPens.length === 0}
						<EmptyState>No pens tagged UDEMR.</EmptyState>
					{:else}
						<div class="rank-controls">
							<span class="ud-count">{penCountLabel(udemrPens.length)}</span>
							<ExportTableButton
								entityType="pen-analysis"
								title="UD EMR pens"
								filename="pen-analysis-ud-emr"
								headers={['Pen', 'Diameter (mm)', 'Weight (g)', 'Length (mm)']}
								rows={udemrPens.map((p) => [
									penFullName(p),
									p.Diameter ?? '',
									p.Weight ?? '',
									p.Length ?? '',
								])}
							/>
						</div>
						<table class="rank-table">
							<thead>
								<tr>
									<th>Pen</th>
									<th class="num">Diameter <span class="unit">(mm)</span></th>
									<th class="num">Weight <span class="unit">(g)</span></th>
									<th class="num">Length <span class="unit">(mm)</span></th>
								</tr>
							</thead>
							<tbody>
								{#each udemrPens as p (p.EntityId)}
									<tr>
										<td>
											<a href={resolve('/entity/[entityId]', { entityId: p.EntityId })}>
												{penFullName(p)}
											</a>
										</td>
										<td class="num mono">{p.Diameter || '—'}</td>
										<td class="num mono">{p.Weight || '—'}</td>
										<td class="num mono">{p.Length || '—'}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</section>
			{/if}
		{/snippet}
	</SectionedPage>

	{#if exportHost.config}
		<ExportDialog
			entityType="pen-analysis"
			title={exportHost.config.title}
			filename={exportHost.config.filename}
			headers={exportHost.config.headers}
			rows={exportHost.config.rows}
			onclose={exportHost.close}
		/>
	{/if}
</ChromeLayout>

<style>
	.section {
		margin-bottom: 32px;
	}
	:global(.section h2) {
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
		margin-bottom: 8px;
		padding-bottom: 4px;
		border-bottom: 2px solid var(--border);
	}
	:global(.section .description) {
		font-size: 13px;
		color: var(--text-dim);
		margin-bottom: 8px;
	}
	.rank-controls {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 4px;
	}
	.ud-count {
		font-size: 12px;
		color: var(--text-muted);
	}
	.rank-controls :global(.table-export) {
		margin-bottom: 0;
	}
	.controls-left {
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.rank-chart {
		margin-top: 20px;
	}
	.readings-toggle {
		margin-bottom: 8px;
	}
	.show-count {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		color: var(--text-muted);
	}
	.show-count select {
		font-size: 12px;
		padding: 3px 6px;
		border: 1px solid var(--border);
		border-radius: 4px;
		background: var(--bg-input);
		color: var(--text);
	}
	.rank-table {
		border-collapse: collapse;
		font-size: 13px;
		margin: 8px 0 16px;
		width: fit-content;
	}
	.rank-table th {
		text-align: left;
		padding: 6px 14px;
		font-weight: 600;
		color: var(--text-muted);
		border-bottom: 2px solid var(--border);
	}
	.rank-table th.num {
		text-align: right;
	}
	.rank-table th .unit {
		font-size: 11px;
		font-weight: 400;
	}
	.rank-table td {
		padding: 5px 14px;
		border-bottom: 1px solid var(--border);
		font-variant-numeric: tabular-nums;
	}
	.rank-table td.num {
		text-align: right;
	}
	.rank-table tr:last-child td {
		border-bottom: none;
	}
	.rank-table tr:hover td {
		background: var(--hover-bg);
	}
	.mono {
		font-family: ui-monospace, 'Cascadia Mono', Menlo, monospace;
	}
</style>
