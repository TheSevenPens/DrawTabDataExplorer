<script lang="ts">
	import ChartExportButton from '$lib/components/ChartExportButton.svelte';
	import ChartFrame from '$lib/components/ChartFrame.svelte';
	import type { Snippet } from 'svelte';
	import { svgTextStyle, CHART_FONT_FAMILY } from '$lib/chart-type.js';

	export interface HistogramRange {
		label: string;
		min: number;
		max: number;
	}

	export interface HistogramMarker {
		value: number;
		label: string;
		/** Identity colour for the marker line (a `paletteColor` slot). Omit
		 * for the default ink reference mark. Every marker is labelled on the
		 * chart; a caller whose colours mean more than the labels say (a
		 * series) supplies a legend for them. */
		color?: string;
	}

	let {
		title = '',
		values,
		currentValue,
		currentLabel = '',
		ranges,
		unit = '"',
		binSize = 0.5,
		chartHeight = 280,
		bandwidthMultiplier = 1.0,
		compareYears = $bindable<number | null | undefined>(undefined),
		compareYearOptions = [10, 15, 20, null] as (number | null)[],
		markers = [] as HistogramMarker[],
		tickStep: tickStepProp = undefined,
		showUnitInTitle = false,
		showUnitInBands = true,
		showUnitInAxis = true,
		subtitle = '',
		distribution = true,
		extraControls,
	}: {
		title?: string;
		/** Optional sub-line rendered under the title, e.g. "313 tablets · 2018–2025". */
		subtitle?: string;
		values: number[];
		currentValue: number | null;
		currentLabel?: string;
		ranges: HistogramRange[];
		unit?: string;
		binSize?: number;
		chartHeight?: number;
		bandwidthMultiplier?: number;
		compareYears?: number | null | undefined;
		compareYearOptions?: (number | null)[];
		markers?: HistogramMarker[];
		/** Override the auto-picked x-axis tick step. Defaults to the
		 * range-based heuristic (5 for wide ranges, 2 for narrow). Useful
		 * when label widths would collide on a dense scale (e.g. cd/m²
		 * stepping by 25 produces tick labels every 5 cd/m² by default). */
		tickStep?: number;
		/** Append `(${unit})` to the rendered title. Default false. */
		showUnitInTitle?: boolean;
		/** Show units on the band range labels under each band header
		 * (e.g. "100 cd/m²–250 cd/m²"). Default true. */
		showUnitInBands?: boolean;
		/** Show units on the x-axis tick labels (e.g. "100 cd/m²"). Default true. */
		showUnitInAxis?: boolean;
		/** Draw the population — bars, KDE curve and the year filter that
		 * scopes them. False leaves the markers alone on the banded scale
		 * (Compare's sizes view with its context layer turned off, #380). */
		distribution?: boolean;
		/** Extra controls rendered before the year filter in the chart frame. */
		extraControls?: Snippet;
	} = $props();

	let titleText = $derived(showUnitInTitle && unit ? `${title} (${unit.trim()})` : title);

	const MARKER_TIERS = 6;
	const width = 900;
	const padLeft = 30;
	const padRight = 20;
	let titleHeight = $derived(title ? (subtitle ? 44 : 28) : 0);
	let padTop = $derived(40 + titleHeight);
	const padBottom = 65;
	let markerExtraHeight = $derived(
		markers.length > 0 ? (Math.min(MARKER_TIERS, markers.length) - 1) * 14 + 10 : 0,
	);
	let totalHeight = $derived(chartHeight + titleHeight + markerExtraHeight);
	let chartW = $derived(width - padLeft - padRight);
	let chartH = $derived(chartHeight - 40 - padBottom);

	// Pad each end by 2% of the band-defined span so a value sitting at the
	// extreme edge isn't drawn flush against the chart wall, but small-unit
	// scales (mm, ms) don't lose visible chart area to a fixed ±1 unit pad.
	let scalePad = $derived(
		(Math.max(...ranges.map((r) => r.max)) - Math.min(...ranges.map((r) => r.min))) * 0.02,
	);
	let scaleMin = $derived(Math.min(...ranges.map((r) => r.min)) - scalePad);
	let scaleMax = $derived(Math.max(...ranges.map((r) => r.max)) + scalePad);

	function xScale(val: number): number {
		return padLeft + ((val - scaleMin) / (scaleMax - scaleMin)) * chartW;
	}

	let bins = $derived.by(() => {
		const binCount = Math.ceil((scaleMax - scaleMin) / binSize);
		const counts: number[] = new Array(binCount).fill(0);
		for (const d of distribution ? values : []) {
			const idx = Math.floor((d - scaleMin) / binSize);
			if (idx >= 0 && idx < binCount) counts[idx]++;
		}
		return counts;
	});

	let maxCount = $derived(Math.max(...bins, 1));

	// Bars are magnitude, so they take the accent — unless the markers carry
	// identity colours. Then the markers are the subject and the population
	// is context behind them: neutral ink, so palette slot 1 (which tracks
	// the accent) doesn't vanish into the bars (#380 follow-up).
	let contextOnly = $derived(markers.some((m) => m.color));
	let distFill = $derived(contextOnly ? 'var(--text-dim)' : 'var(--accent)');
	let distOpacity = $derived(contextOnly ? 0.35 : 0.75);

	// KDE (Kernel Density Estimation)
	let kdePath = $derived.by(() => {
		if (values.length < 2) return '';
		// Silverman's rule of thumb for bandwidth
		const mean = values.reduce((a, b) => a + b, 0) / values.length;
		const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
		const std = Math.sqrt(variance) || 1;
		const bandwidth = 1.06 * std * Math.pow(values.length, -0.2) * bandwidthMultiplier;

		const steps = 200;
		const stepSize = (scaleMax - scaleMin) / steps;
		const densities: number[] = [];

		for (let i = 0; i <= steps; i++) {
			const x = scaleMin + i * stepSize;
			let density = 0;
			for (const v of values) {
				const z = (x - v) / bandwidth;
				density += Math.exp(-0.5 * z * z);
			}
			density /= values.length * bandwidth * Math.sqrt(2 * Math.PI);
			densities.push(density);
		}

		const maxDensity = Math.max(...densities);
		if (maxDensity === 0) return '';

		// Scale density to chart height (use 85% like bars)
		const points = densities.map((d, i) => {
			const x = xScale(scaleMin + i * stepSize);
			const y = padTop + chartH - (d / maxDensity) * chartH * 0.85;
			return `${x},${y}`;
		});

		// Close the path along the bottom
		const firstX = xScale(scaleMin);
		const lastX = xScale(scaleMax);
		const bottom = padTop + chartH;
		return `M${firstX},${bottom} L${points.join(' L')} L${lastX},${bottom} Z`;
	});

	let tickStep = $derived(tickStepProp ?? (scaleMax - scaleMin > 40 ? 5 : 2));
	let tickStart = $derived(Math.ceil(scaleMin / tickStep) * tickStep);
	let tickCount = $derived(Math.floor((scaleMax - tickStart) / tickStep) + 1);
	let tx = $derived(currentValue !== null ? xScale(currentValue) : 0);

	// Alternating zebra so neighbouring zones separate; these are
	// annotation behind the data, not marks, so they stay neutral and faint.
	const rangeOpacities = [0.08, 0.16, 0.08, 0.16];

	// Stagger marker labels to avoid overlap
	const CHAR_WIDTH_FALLBACK = 5.5; // used before getComputedTextLength measurements are ready
	const LABEL_PAD = 8; // extra gap between labels

	// Measure actual rendered label widths via SVG getComputedTextLength()
	let uniqueLabels = $derived([...new Set(markers.map((m) => m.label))]);
	let labelMeasureEls: SVGTextElement[] = [];
	let measuredLabelWidths = $state(new Map<string, number>());
	$effect(() => {
		const next = new Map<string, number>();
		uniqueLabels.forEach((label, i) => {
			const el = labelMeasureEls[i];
			if (el) next.set(label, el.getComputedTextLength());
		});
		measuredLabelWidths = next;
	});

	let positionedMarkers = $derived.by(() => {
		const visible = markers
			.filter((m) => m.value >= scaleMin && m.value <= scaleMax)
			.map((m) => ({
				...m,
				x: xScale(m.value),
				labelW: measuredLabelWidths.get(m.label) ?? m.label.length * CHAR_WIDTH_FALLBACK,
			}))
			.sort((a, b) => a.x - b.x);

		if (visible.length === 0) return [];

		// Build alternating-from-both-ends processing order.
		// Picking from the left end → label sits LEFT of the line (text-anchor="end").
		// Picking from the right end → label sits RIGHT of the line (text-anchor="start").
		// This lets markers from each side share tiers, halving tower height.
		const order: Array<{ m: (typeof visible)[0]; side: 'left' | 'right' }> = [];
		for (let lo = 0, hi = visible.length - 1; lo <= hi; lo++, hi--) {
			order.push({ m: visible[lo], side: 'left' });
			if (lo !== hi) order.push({ m: visible[hi], side: 'right' });
		}

		// Per-tier occupation:
		// leftEdge[i]  — rightmost x of any left-side label on tier i
		// rightEdge[i] — leftmost  x of any right-side label on tier i
		const leftEdge = new Array<number>(MARKER_TIERS).fill(-Infinity);
		const rightEdge = new Array<number>(MARKER_TIERS).fill(Infinity);

		const placed: Array<{ x: number; tier: number; lL: number; lR: number }> = [];
		const results = new Map<(typeof visible)[0], { tier: number; side: 'left' | 'right' }>();

		const tryTier = (
			m: (typeof visible)[0],
			side: 'left' | 'right',
			lL: number,
			lR: number,
			strict: boolean,
		): number => {
			for (let i = 0; i < MARKER_TIERS; i++) {
				// No text overlap with labels already on this tier
				if (lL < leftEdge[i] + LABEL_PAD) continue;
				if (lR > rightEdge[i] - LABEL_PAD) continue;

				if (strict) {
					// Concern 1 — a placed marker's dashed line (at p.x, extending
					// down to tier p.tier) must not pass through my label span.
					// Only deeper-tier markers (p.tier > i) reach tier i.
					const ok1 = placed
						.filter((p) => p.tier > i)
						.every((p) => p.x < lL - LABEL_PAD || p.x > lR + LABEL_PAD);
					if (!ok1) continue;

					// Concern 2 — my own dashed line (at m.x, reaching down to
					// tier i) must not pass through any already-placed label at a
					// shallower tier (p.tier < i), whose label row my line crosses.
					const ok2 = placed
						.filter((p) => p.tier < i)
						.every((p) => m.x < p.lL - LABEL_PAD || m.x > p.lR + LABEL_PAD);
					if (!ok2) continue;
				}

				return i;
			}
			return -1;
		};

		for (const { m, side } of order) {
			const lL = side === 'left' ? m.x - m.labelW : m.x;
			const lR = side === 'left' ? m.x : m.x + m.labelW;

			let tier = tryTier(m, side, lL, lR, true); // Pass 1 — strict
			if (tier === -1) tier = tryTier(m, side, lL, lR, false); // Pass 2 — lenient
			if (tier === -1) tier = MARKER_TIERS - 1; // Pass 3 — fallback

			if (side === 'left') leftEdge[tier] = Math.max(leftEdge[tier], m.x);
			else rightEdge[tier] = Math.min(rightEdge[tier], m.x);
			placed.push({ x: m.x, tier, lL, lR });
			results.set(m, { tier, side });
		}

		return visible.map((m) => ({ ...m, ...results.get(m)! }));
	});

	let svgEl: SVGSVGElement | undefined = $state();
</script>

{#if values.length > 0 || (!distribution && markers.length > 0)}
	<div class="histogram-container">
		<div class="histogram-frame">
			<ChartFrame>
				{#snippet controls()}
					{@render extraControls?.()}
					{#if distribution && compareYears !== undefined}
						<label class="compare-label">
							Compare to tablets released in last:
							<select class="compare-select" bind:value={compareYears}>
								{#each compareYearOptions as opt, i (i)}
									<option value={opt}>{opt !== null ? `${opt} years` : 'all time'}</option>
								{/each}
							</select>
						</label>
					{/if}
				{/snippet}
				{#snippet actions()}
					<ChartExportButton getSvg={() => svgEl} title={title || 'histogram'} />
				{/snippet}
				<svg
					bind:this={svgEl}
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 {width} {totalHeight}"
					class="histogram"
					style="font-family: {CHART_FONT_FAMILY};"
				>
					<!-- Hidden texts for measuring actual label widths -->
					{#each uniqueLabels as label, i (i)}
						<text
							bind:this={labelMeasureEls[i]}
							x="0"
							y="-1000"
							style={svgTextStyle('annotation')}
							visibility="hidden">{label}</text
						>
					{/each}

					{#if title}
						<text
							x={width / 2}
							y={20}
							text-anchor="middle"
							style={svgTextStyle('title')}
							fill="var(--text)">{titleText}</text
						>
						{#if subtitle}
							<text
								x={width / 2}
								y={38}
								text-anchor="middle"
								style={svgTextStyle('subtitle')}
								fill="var(--text-muted)">{subtitle}</text
							>
						{/if}
					{/if}
					<!-- Range backgrounds -->
					{#each ranges as range, i (i)}
						<rect
							x={xScale(range.min)}
							y={padTop}
							width={xScale(range.max) - xScale(range.min)}
							height={chartH}
							fill="var(--text-dim)"
							opacity={rangeOpacities[i % rangeOpacities.length]}
						/>
						<text
							x={(xScale(range.min) + xScale(range.max)) / 2}
							y={padTop - 24}
							text-anchor="middle"
							style={svgTextStyle('zoneLabel')}
							fill="var(--text-muted)">{range.label}</text
						>
						<text
							x={(xScale(range.min) + xScale(range.max)) / 2}
							y={padTop - 10}
							text-anchor="middle"
							style={svgTextStyle('subtitle')}
							fill="var(--text-dim)"
							>{range.min}{showUnitInBands ? unit : ''}–{range.max}{showUnitInBands
								? unit
								: ''}</text
						>
					{/each}

					<!-- X axis -->
					<line
						x1={padLeft}
						y1={padTop + chartH}
						x2={padLeft + chartW}
						y2={padTop + chartH}
						stroke="var(--text-dim)"
						stroke-width="1"
					/>
					{#each Array(tickCount) as _, i (i)}
						{@const val = tickStart + i * tickStep}
						{#if val >= scaleMin && val <= scaleMax}
							<line
								x1={xScale(val)}
								y1={padTop + chartH}
								x2={xScale(val)}
								y2={padTop + chartH + 4}
								stroke="var(--text-dim)"
								stroke-width="1"
							/>
							<text
								x={xScale(val)}
								y={padTop + chartH + 15}
								text-anchor="middle"
								style={svgTextStyle('axisTick')}
								fill="var(--text-dim)">{val}{showUnitInAxis ? unit : ''}</text
							>
						{/if}
					{/each}

					<!-- Histogram bars -->
					{#each bins as count, i (i)}
						{#if count > 0}
							{@const barX = xScale(scaleMin + i * binSize)}
							{@const barW = xScale(scaleMin + (i + 1) * binSize) - barX - 1}
							{@const barH = (count / maxCount) * chartH * 0.85}
							<rect
								x={barX}
								y={padTop + chartH - barH}
								width={barW}
								height={barH}
								fill={distFill}
								opacity={distOpacity}
								rx="0"
							/>
						{/if}
					{/each}

					<!-- KDE curve (in front of bars) -->
					{#if distribution && kdePath}
						<path d={kdePath} fill={distFill} opacity="0.1" />
						<path
							d={kdePath}
							fill="none"
							stroke={distFill}
							stroke-width="2"
							opacity={contextOnly ? 0.6 : 0.9}
						/>
					{/if}

					<!-- Markers -->
					{#each positionedMarkers as marker, i (i)}
						{@const labelY = padTop + chartH + 42 + marker.tier * 14}
						<line
							x1={marker.x}
							y1={padTop - 8}
							x2={marker.x}
							y2={labelY - 4}
							stroke={marker.color ?? 'var(--text)'}
							stroke-width={marker.color ? 2 : 1.5}
							stroke-dasharray="4 3"
							opacity={marker.color ? 1 : 0.7}
						/>
						<text
							x={marker.side === 'left' ? marker.x - 4 : marker.x + 4}
							y={labelY}
							text-anchor={marker.side === 'left' ? 'end' : 'start'}
							style={svgTextStyle('annotation')}
							fill="var(--text)">{marker.label}</text
						>
					{/each}

					<!-- Current value indicator -->
					{#if currentValue !== null}
						<line
							x1={tx}
							y1={padTop - 8}
							x2={tx}
							y2={padTop + chartH + 30}
							stroke="var(--text)"
							stroke-width="2"
						/>
						<text
							x={tx}
							y={padTop + chartH + 42}
							text-anchor="middle"
							style={svgTextStyle('annotation')}
							fill="var(--text)">{currentValue.toFixed(1)}{unit}</text
						>
						{#if currentLabel}
							<text
								x={tx}
								y={padTop + chartH + 56}
								text-anchor="middle"
								style={svgTextStyle('seriesLabel')}
								fill="var(--text)">{currentLabel}</text
							>
						{/if}
					{/if}
				</svg>
			</ChartFrame>
		</div>
	</div>
{/if}

<style>
	.histogram-frame {
		width: 900px;
	}

	.histogram-container {
		margin: 16px 0;
		overflow-x: auto;
	}

	.histogram {
		width: 900px;
		height: auto;
	}

	.compare-label {
		font-size: var(--type-caption);
		color: var(--text);
		display: flex;
		align-items: center;
		gap: 4px;
		margin-right: auto;
	}

	.compare-select {
		font-size: var(--type-caption);
		padding: 2px 6px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-input);
		color: var(--text);
	}
</style>
