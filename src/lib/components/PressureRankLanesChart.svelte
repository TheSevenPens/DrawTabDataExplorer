<script lang="ts" module>
	export interface RankLanePoint {
		/** The reading in gf (IAF or MAX). */
		value: number;
		inventoryId: string;
		tablet?: string;
		date?: string;
		source?: 'measured' | 'estimated';
		/** Extra tooltip line, e.g. "median of 3 measurements". */
		note?: string;
	}
	export interface RankLane {
		/** Lane name (bold), e.g. the pen or comparison column. */
		label: string;
		/** Optional smaller line above the name (brand). */
		brand?: string;
		color: string;
		points: RankLanePoint[];
		/** Readings behind the dots, when a dot is not one reading (the
		 * one-dot-per-unit view). Defaults to the number of points. */
		measurementCount?: number;
		/** Optional muted line under the counts, e.g. the pen model IDs. */
		models?: string;
	}
</script>

<script lang="ts">
	// The "rank lanes" rendering of IAF / MAX readings, ported from the 7P Demos
	// ranking pages (SevenPensWebUtils src/js/pages/ranking.js, pages 1.21 IAF
	// ranking and 1.23 Max pressure ranking). The rank bands are full-height
	// shaded columns, each carrying its rank letter and rating; one lane per pen
	// (or comparison column) with its name and counts on the left; one dot per
	// reading, dots that would overlap spread above and below the lane's centre
	// line. Hover a dot for its value, unit, tablet, date and rank.
	//
	// It is an alternative to PressureBandsChart's marker lines, not a
	// replacement: the callers keep both behind a view toggle.
	import ChartExportButton from '$lib/components/ChartExportButton.svelte';
	import ChartFrame from '$lib/components/ChartFrame.svelte';
	import type { Band } from '$lib/bands.js';
	import { svgTextStyle, CHART_FONT_FAMILY } from '$lib/chart-type.js';
	import { fmtP } from '$data/lib/pressure/interpolate.js';

	let {
		bands,
		lanes,
		axisMax,
		axisStep,
		axisTitle,
		heading,
		subtitle,
		title,
	}: {
		bands: Band[];
		lanes: RankLane[];
		axisMax: number;
		axisStep: number;
		/** e.g. "Estimated IAF (gf)". */
		axisTitle: string;
		heading?: string;
		subtitle?: string;
		/** Export filename slug. */
		title?: string;
	} = $props();

	let svgEl: SVGElement | undefined = $state();
	let wrapEl: HTMLDivElement | undefined = $state();

	// Geometry (viewBox units), following ranking.js: W 1000, lanes' labels in
	// the left 150, bands' letters and ratings in the head above the lanes.
	const W = 1000;
	const L = 170;
	const R = 24;
	const PW = W - L - R;
	const DOT = 7;
	const GAP = DOT * 2 + 1;
	const MIN_LANE = 100;
	const HEADING_BAND = 30;
	const SUBTITLE_BAND = 18;

	const headOffset = $derived(
		(heading ? HEADING_BAND : 0) + (heading && subtitle ? SUBTITLE_BAND : 0),
	);
	const bandTop = $derived(headOffset + 12);
	const laneTop = $derived(bandTop + 82);

	const sx = (v: number) => L + (Math.min(Math.max(v, 0), axisMax) / axisMax) * PW;

	function rankOf(v: number): Band | null {
		for (const b of bands) if (v >= b.min && (b.max === null || v < b.max)) return b;
		return null;
	}
	const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

	type Placed = { x: number; off: number; p: RankLanePoint; clamped: boolean };

	// Spread dots that would overlap above and below the lane's centre line
	// (same search as ranking.js: 0, +1, -1, +2, -2 … steps of one dot).
	function place(points: RankLanePoint[]): Placed[] {
		const out: Placed[] = [];
		[...points]
			.sort((a, b) => a.value - b.value)
			.forEach((p) => {
				const x = sx(p.value);
				let off = 0;
				for (let k = 0; k < 40; k++) {
					const o = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * GAP;
					if (out.every((q) => Math.hypot(q.x - x, q.off - o) >= GAP)) {
						off = o;
						break;
					}
				}
				out.push({ x, off, p, clamped: p.value > axisMax });
			});
		return out;
	}

	let laid = $derived.by(() => {
		let y = laneTop;
		return lanes.map((lane) => {
			const dots = place(lane.points);
			// "Wacom Pro Pen 2 (KP-504E)" → a brand line above a bold model
			// line, as on the 7P pages, so a long name does not shrink to fit.
			const m = !lane.brand && /^(.*\S)\s*\(([^()]+)\)$/.exec(lane.label);
			let brand = m ? m[1] : lane.brand;
			let name = m ? m[2] : lane.label;
			// A long name with no "(model)" goes on two lines instead: the
			// first words regular, the last ones bold.
			if (!brand && name.length * 17 * 0.55 > L - 24) {
				const words = name.split(' ');
				const cut = Math.ceil(words.length / 2);
				brand = words.slice(0, cut).join(' ');
				name = words.slice(cut).join(' ');
			}
			const spread = dots.reduce((m, d) => Math.max(m, Math.abs(d.off)), 0);
			const h = Math.max(MIN_LANE, 2 * spread + 2 * DOT + 20);
			const top = y;
			y += h;
			const units = new Set(lane.points.map((p) => p.inventoryId)).size;
			const measurements = lane.measurementCount ?? lane.points.length;
			return { lane, brand, name, dots, top, h, cy: top + h / 2, units, measurements };
		});
	});
	const axisY = $derived(
		laid.length ? laid[laid.length - 1].top + laid[laid.length - 1].h + 10 : laneTop + MIN_LANE,
	);
	const H = $derived(axisY + 66);

	let ticks = $derived.by(() => {
		const out: number[] = [];
		for (let v = 0; v <= axisMax + 1e-9; v += axisStep) out.push(Math.round(v * 1e6) / 1e6);
		return out;
	});

	function bandRight(b: Band) {
		return b.max === null ? axisMax : Math.min(b.max, axisMax);
	}
	// Shrink the rating so it fits across a narrow band (ranking.js measures the
	// text; an estimate of the glyph width is close enough here).
	function ratingSize(b: Band) {
		const w = sx(bandRight(b)) - sx(b.min) - 8;
		const len = (b.name ?? '').length || 1;
		return Math.max(6, Math.min(17, w / (len * 0.6)));
	}
	function labelSize(s: string, base: number) {
		return Math.max(9, Math.min(base, (L - 24) / (s.length * 0.55)));
	}

	// Tooltip
	let tip = $state<{ x: number; y: number; d: Placed; flip: boolean } | null>(null);
	function showTip(ev: PointerEvent, d: Placed) {
		if (!wrapEl) return;
		const r = wrapEl.getBoundingClientRect();
		const x = ev.clientX - r.left;
		tip = { x, y: ev.clientY - r.top, d, flip: x > r.width * 0.6 };
	}

	let mixedSources = $derived.by(() => {
		const s = new Set(lanes.flatMap((l) => l.points.map((p) => p.source ?? 'estimated')));
		return s.size > 1;
	});
</script>

<div class="lanes-wrap" bind:this={wrapEl}>
	<ChartFrame>
		{#snippet actions()}
			<ChartExportButton getSvg={() => svgEl} title={title ?? 'readings-chart'} />
		{/snippet}
		<svg
			bind:this={svgEl}
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 {W} {H}"
			class="lanes-chart"
			role="img"
			aria-label="Rank bands with one dot per reading, one lane per pen"
			font-family={CHART_FONT_FAMILY}
		>
			<rect x="0" y="0" width={W} height={H} fill="var(--bands-bg, var(--bg-card))" />

			{#if heading}
				<text x={W / 2} y={22} text-anchor="middle" class="ink" style={svgTextStyle('title')}
					>{heading}</text
				>
				{#if subtitle}
					<text x={W / 2} y={42} text-anchor="middle" class="muted" style={svgTextStyle('subtitle')}
						>{subtitle}</text
					>
				{/if}
			{/if}

			<!-- bands: shaded columns, each with its rank letter and the rating's name -->
			{#each bands as b, i (i)}
				{@const x0 = sx(b.min)}
				{@const x1 = sx(bandRight(b))}
				{@const mid = (x0 + x1) / 2}
				<rect
					x={x0}
					y={bandTop}
					width={Math.max(0, x1 - x0)}
					height={axisY - bandTop}
					class={i % 2 ? 'band alt' : 'band'}
				/>
				{#if i > 0}
					<line x1={x0} x2={x0} y1={bandTop} y2={axisY} class="band-line" />
				{/if}
				<text
					x={mid}
					y={bandTop + 46}
					text-anchor="middle"
					class="ink"
					style="font-family:{CHART_FONT_FAMILY};font-size:30px;font-weight:700">{b.label}</text
				>
				{#if b.name}
					<text
						x={mid}
						y={bandTop + 68}
						text-anchor="middle"
						class="ink"
						style="font-family:{CHART_FONT_FAMILY};font-size:{ratingSize(b)}px;font-weight:600"
						>{titleCase(b.name)}</text
					>
				{/if}
			{/each}

			<!-- lanes: one per pen, its name and counts on the left, a dot per reading -->
			{#each laid as l, li (li)}
				<line x1="0" x2={W} y1={l.top} y2={l.top} class="lane-line" />
				{#if l.brand}
					<text
						x="16"
						y={l.cy - 34}
						class="ink"
						style="font-family:{CHART_FONT_FAMILY};font-size:{labelSize(l.brand, 15)}px"
						>{l.brand}</text
					>
				{/if}
				<text
					x="16"
					y={l.cy - 14}
					class="ink"
					style="font-family:{CHART_FONT_FAMILY};font-size:{labelSize(
						l.name,
						17,
					)}px;font-weight:600">{l.name}</text
				>
				<text
					x="16"
					y={l.cy + 8}
					class="muted"
					style="font-family:{CHART_FONT_FAMILY};font-size:13px"
					>{l.measurements}
					{l.measurements === 1 ? 'measurement' : 'measurements'}</text
				>
				<text
					x="16"
					y={l.cy + 25}
					class="muted"
					style="font-family:{CHART_FONT_FAMILY};font-size:13px"
					>{l.units} {l.units === 1 ? 'unique pen' : 'unique pens'}</text
				>
				{#if l.lane.models}
					<text
						x="16"
						y={l.cy + 42}
						class="muted"
						style="font-family:{CHART_FONT_FAMILY};font-size:{labelSize(l.lane.models, 12)}px"
						>{l.lane.models}</text
					>
				{/if}
				{#each l.dots as d, di (di)}
					<circle
						class="dot"
						class:est={d.p.source === 'estimated' && mixedSources}
						class:clamped={d.clamped}
						r={DOT}
						cx={d.x}
						cy={l.cy + d.off}
						fill={l.lane.color}
						stroke={l.lane.color}
						role="presentation"
						onpointerenter={(ev) => showTip(ev, d)}
						onpointermove={(ev) => showTip(ev, d)}
						onpointerleave={() => (tip = null)}
					/>
				{/each}
			{/each}
			{#if laid.length}
				<line x1="0" x2={W} y1={axisY - 10} y2={axisY - 10} class="lane-line" />
			{/if}

			<!-- axis -->
			<line x1={L} x2={L + PW} y1={axisY} y2={axisY} class="axis-line" />
			{#each ticks as t (t)}
				<line x1={sx(t)} x2={sx(t)} y1={axisY} y2={axisY + 6} class="axis-line thin" />
				<text
					x={sx(t)}
					y={axisY + 26}
					text-anchor="middle"
					class="ink"
					style={svgTextStyle('axisTick')}>{t}</text
				>
			{/each}
			<text
				x={L + PW / 2}
				y={axisY + 56}
				text-anchor="middle"
				class="ink"
				style={svgTextStyle('axisTitle')}>{axisTitle}</text
			>
		</svg>
	</ChartFrame>
	{#if mixedSources}
		<p class="legend">
			<span class="sw"></span> measured &nbsp;·&nbsp; <span class="sw est"></span> estimated (fallback)
		</p>
	{/if}
	{#if tip}
		{@const b = rankOf(tip.d.p.value)}
		<div
			class="tip"
			style:left="{tip.flip ? tip.x - 14 : tip.x + 14}px"
			style:transform={tip.flip ? 'translateX(-100%)' : undefined}
			style:top="{tip.y + 14}px"
		>
			<div class="tip-val">
				{fmtP(tip.d.p.value)} gf{tip.d.clamped ? ' (off the scale)' : ''}
			</div>
			<div>
				{[tip.d.p.inventoryId, tip.d.p.tablet, tip.d.p.date].filter(Boolean).join(' · ')}
			</div>
			<div>
				{b ? `Rank ${b.label}${b.name ? ` (${titleCase(b.name)})` : ''}` : 'Below the ranked bands'}
				{tip.d.p.source ? ` · ${tip.d.p.source}` : ''}
			</div>
			{#if tip.d.p.note}<div>{tip.d.p.note}</div>{/if}
		</div>
	{/if}
</div>

<style>
	.lanes-wrap {
		position: relative;
		max-width: 1000px;
	}
	.lanes-chart {
		width: 100%;
		height: auto;
		max-width: 1000px;
		display: block;
	}
	.ink {
		fill: var(--text);
	}
	.muted {
		fill: var(--text-muted);
	}
	.band {
		fill: transparent;
	}
	.band.alt {
		fill: var(--text);
		fill-opacity: 0.06;
	}
	.band-line {
		stroke: var(--text-dim);
		stroke-width: 1.5;
		stroke-dasharray: 6 5;
		opacity: 0.55;
	}
	.lane-line {
		stroke: var(--border);
		stroke-width: 2;
	}
	.axis-line {
		stroke: var(--text-dim);
		stroke-width: 2;
	}
	.axis-line.thin {
		stroke-width: 1.5;
	}
	.dot {
		stroke-width: 0;
		cursor: default;
	}
	.dot.est {
		fill-opacity: 0.35;
		stroke-width: 2;
	}
	.dot.clamped {
		fill-opacity: 0;
		stroke-width: 2.5;
	}
	.dot:hover {
		stroke: var(--text);
		stroke-width: 2.5;
	}
	.tip {
		position: absolute;
		pointer-events: none;
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-radius: 6px;
		padding: 6px 10px;
		font-size: 12px;
		color: var(--text-muted);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
		white-space: nowrap;
		z-index: 5;
	}
	.tip-val {
		color: var(--text);
		font-weight: 700;
		font-size: 14px;
	}
	.legend {
		font-size: 12px;
		color: var(--text-muted);
		margin: 6px 0 0;
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.sw {
		display: inline-block;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--accent);
	}
	.sw.est {
		background: transparent;
		border: 2px solid var(--accent);
		opacity: 0.6;
	}
</style>
