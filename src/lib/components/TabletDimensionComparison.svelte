<script lang="ts">
	import type { Dimensions, ISOPaperSize } from '$data/lib/drawtab-loader.js';
	import ChartExportButton from '$lib/components/ChartExportButton.svelte';
	import ChartFrame from '$lib/components/ChartFrame.svelte';
	import { estimateWidth, svgTextStyle } from '$lib/chart-type.js';
	import { columnLayout, galleryLayout, sideBySideLayout } from '$lib/dimension-layout.js';

	let {
		dims,
		items,
		isoSizes = [],
		showISO = true,
		stacked = false,
		split = 'horizontal',
		title = 'tablet-dimensions',
		scaleRefMm,
	}: {
		dims?: Dimensions;
		/** `color` is an identity colour (a `paletteColor` slot, e.g. a Compare
		 * column); items without one use the built-in stack palette. */
		items?: Array<{ dims: Dimensions; label: string; color?: string }>;
		isoSizes?: ISOPaperSize[];
		showISO?: boolean;
		stacked?: boolean;
		/** Unstacked only: rectangles in a row (the default), top to bottom in
		 * one left-aligned column, or packed into the available width as a
		 * gallery. */
		split?: 'horizontal' | 'vertical' | 'gallery';
		title?: string;
		/** Short side (mm) that fills the chart height. Pass the same value to
		 * several charts to draw them at one scale — Compare's per-column
		 * outlines (#380). Defaults to this chart's own largest item. */
		scaleRefMm?: number;
	} = $props();

	let svgEl: SVGSVGElement | undefined = $state();
	// Available width, for the gallery to pack into. Watched with a
	// ResizeObserver whose update waits a frame: re-packing changes the page
	// height (and so maybe its scrollbar) inside the observer's own callback
	// otherwise, which the browser reports as a ResizeObserver loop error.
	let scrollEl: HTMLDivElement | undefined = $state();
	let availW = $state(0);
	$effect(() => {
		if (!scrollEl || split !== 'gallery' || stacked) return;
		const el = scrollEl;
		let frame = 0;
		const ro = new ResizeObserver(() => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				if (Math.abs(el.clientWidth - availW) >= 1) availW = el.clientWidth;
			});
		});
		ro.observe(el);
		availW = el.clientWidth;
		return () => {
			cancelAnimationFrame(frame);
			ro.disconnect();
		};
	});

	const STACK_FILLS = ['#dbeafe', '#dcfce7', '#fef9c3', '#fce7f3', '#ede9fe'];
	const STACK_STROKES = ['#2563eb', '#16a34a', '#ca8a04', '#db2777', '#7c3aed'];

	const CHART_H = 200;
	const PAD_TOP = 26; // room for labels above rects
	const PAD_BOT = 32; // room for labels below rects
	const GAP = 10; // px gap between rects
	const DIMS_BELOW = 20; // room for a size label under a rect (split vertical)

	interface ChartItem {
		label: string;
		dimsLabel: string;
		wMm: number; // landscape orientation
		hMm: number;
		isTablet: boolean;
		color?: string;
	}

	interface ChartRect {
		x: number;
		/** Top edge, in the chart group's coordinates. */
		y: number;
		/** Where the name and size labels sit, and how they anchor. */
		textX: number;
		anchor: 'middle' | 'start';
		dimsY: number;
		sw: number;
		sh: number;
		isTablet: boolean;
		label: string;
		dimsLabel: string;
		colorIdx?: number;
		color?: string;
	}

	// Normalize to array — either explicit items or the single dims prop
	let tabletItems = $derived.by((): Array<{ dims: Dimensions; label: string; color?: string }> => {
		if (items && items.length > 0)
			return items.filter((i) => i.dims.Width != null && i.dims.Height != null);
		if (dims && dims.Width != null && dims.Height != null) return [{ dims, label: 'Active Area' }];
		return [];
	});

	let aSeries = $derived(
		isoSizes
			.filter((p) => p.Series === 'A')
			.sort((a, b) => b.Width_mm * b.Height_mm - a.Width_mm * a.Height_mm),
	);

	// Use the largest tablet as the reference for selecting the ISO range
	let referenceDims = $derived.by((): Dimensions | undefined => {
		if (tabletItems.length === 0) return undefined;
		return tabletItems.reduce((best, cur) => {
			const a = (cur.dims.Width ?? 0) * (cur.dims.Height ?? 0);
			const b = (best.dims.Width ?? 0) * (best.dims.Height ?? 0);
			return a > b ? cur : best;
		}, tabletItems[0]).dims;
	});

	// Find closest A size index by area
	let closestISOIdx = $derived.by(() => {
		if (
			!referenceDims ||
			referenceDims.Width == null ||
			referenceDims.Height == null ||
			aSeries.length === 0
		)
			return -1;
		const refArea = referenceDims.Width * referenceDims.Height;
		let best = 0,
			bestDist = Infinity;
		aSeries.forEach((p, i) => {
			const d = Math.abs(p.Width_mm * p.Height_mm - refArea);
			if (d < bestDist) {
				bestDist = d;
				best = i;
			}
		});
		return best;
	});

	// Show 2 sizes larger and 3 sizes smaller than closest
	let isoSlice = $derived.by(() => {
		if (closestISOIdx === -1) return [];
		const start = Math.max(0, closestISOIdx - 2);
		const end = Math.min(aSeries.length - 1, closestISOIdx + 3);
		return aSeries.slice(start, end + 1);
	});

	let chartItems = $derived.by((): ChartItem[] => {
		if (tabletItems.length === 0) return [];
		const isoItems: ChartItem[] = (showISO ? isoSlice : []).map((p) => ({
			label: p.Name,
			dimsLabel: `${p.Width_mm}×${p.Height_mm}`,
			wMm: Math.max(p.Width_mm, p.Height_mm),
			hMm: Math.min(p.Width_mm, p.Height_mm),
			isTablet: false,
		}));
		const tabItems: ChartItem[] = tabletItems.map(({ dims: d, label, color }) => {
			const dw = d.Width!;
			const dh = d.Height!;
			return {
				label,
				dimsLabel: `${dw}×${dh}`,
				wMm: Math.max(dw, dh),
				hMm: Math.min(dw, dh),
				isTablet: true,
				color,
			};
		});
		return [...isoItems, ...tabItems].sort((a, b) => b.wMm * b.hMm - a.wMm * a.hMm);
	});

	let layout = $derived.by(
		(): { rects: ChartRect[]; svgW: number; svgH: number; baseline: boolean } | null => {
			if (chartItems.length === 0) return null;
			const maxH = scaleRefMm ?? Math.max(...chartItems.map((it) => it.hMm));
			const scale = CHART_H / maxH;

			if (stacked) {
				// Sort largest-first so smallest renders on top
				const sorted = [...chartItems].sort((a, b) => b.wMm * b.hMm - a.wMm * a.hMm);
				const maxW = Math.max(...sorted.map((it) => it.wMm));
				// Labels are centred over the rectangles: keep the widest on-canvas.
				const maxLabel = Math.max(
					...sorted.map((it) => Math.ceil(estimateWidth(it.label, 'seriesLabel')) + 6),
				);
				const svgW = Math.max(Math.round(maxW * scale), maxLabel);
				const centerX = svgW / 2;
				const rects: ChartRect[] = sorted.map((it, i) => {
					const sw = Math.round(it.wMm * scale);
					const sh = Math.round(it.hMm * scale);
					const x = centerX - sw / 2;
					return {
						x,
						y: CHART_H - sh,
						textX: centerX,
						anchor: 'middle',
						dimsY: CHART_H + 14,
						sw,
						sh,
						isTablet: it.isTablet,
						label: it.label,
						dimsLabel: it.dimsLabel,
						colorIdx: i,
						color: it.color,
					};
				});
				return { rects, svgW, svgH: CHART_H + PAD_TOP + PAD_BOT, baseline: true };
			}

			const sized = chartItems.map((it) => ({
				it,
				sw: Math.round(it.wMm * scale),
				sh: Math.round(it.hMm * scale),
			}));

			if (split === 'gallery') {
				const { xs, ys, width, height } = galleryLayout(
					sized.map(({ it, sw, sh }) => ({ label: it.label, dimsLabel: it.dimsLabel, sw, sh })),
					{ above: PAD_TOP, below: DIMS_BELOW, gap: GAP, width: availW },
				);
				const rects: ChartRect[] = sized.map(({ it, sw, sh }, i) => ({
					x: xs[i],
					y: ys[i],
					textX: xs[i] + sw / 2,
					anchor: 'middle',
					dimsY: ys[i] + sh + 14,
					sw,
					sh,
					isTablet: it.isTablet,
					label: it.label,
					dimsLabel: it.dimsLabel,
					color: it.color,
				}));
				return {
					rects,
					svgW: Math.ceil(width),
					svgH: Math.ceil(height) + PAD_TOP + PAD_BOT,
					baseline: false,
				};
			}

			if (split === 'vertical') {
				// One left-aligned column, labels left-aligned with the rectangles.
				const { ys, width, height } = columnLayout(
					sized.map(({ it, sw, sh }) => ({ label: it.label, dimsLabel: it.dimsLabel, sw, sh })),
					{ above: PAD_TOP, below: DIMS_BELOW, gap: GAP },
				);
				const rects: ChartRect[] = sized.map(({ it, sw, sh }, i) => ({
					x: 0,
					y: ys[i],
					textX: 0,
					anchor: 'start',
					dimsY: ys[i] + sh + 14,
					sw,
					sh,
					isTablet: it.isTablet,
					label: it.label,
					dimsLabel: it.dimsLabel,
					color: it.color,
				}));
				return { rects, svgW: width, svgH: height + PAD_TOP + PAD_BOT, baseline: false };
			}

			// Each rectangle is centred in a slot wide enough for its labels.
			const { xs, width } = sideBySideLayout(
				sized.map(({ it, sw }) => ({ label: it.label, dimsLabel: it.dimsLabel, sw })),
				GAP,
			);
			const rects: ChartRect[] = sized.map(({ it, sw, sh }, i) => ({
				x: xs[i],
				y: CHART_H - sh,
				textX: xs[i] + sw / 2,
				anchor: 'middle',
				dimsY: CHART_H + 14,
				sw,
				sh,
				isTablet: it.isTablet,
				label: it.label,
				dimsLabel: it.dimsLabel,
				color: it.color,
			}));
			return {
				rects,
				svgW: Math.ceil(width),
				svgH: CHART_H + PAD_TOP + PAD_BOT,
				baseline: true,
			};
		},
	);
</script>

{#if layout}
	<ChartFrame>
		{#snippet actions()}
			<ChartExportButton getSvg={() => svgEl} {title} />
		{/snippet}
		<div class="iso-chart-scroll" bind:this={scrollEl}>
			<svg
				bind:this={svgEl}
				xmlns="http://www.w3.org/2000/svg"
				width={layout.svgW}
				height={layout.svgH}
				role="img"
				aria-label="Active area size comparison"
			>
				<g transform="translate(0,{PAD_TOP})">
					{#each layout.rects as r, i (i)}
						{#if r.color}
							<!-- Identity colour: the outline carries it; labels stay ink,
							     since some palette slots are under 3:1 as text. -->
							<rect
								x={r.x}
								y={r.y}
								width={r.sw}
								height={r.sh}
								fill={r.color}
								fill-opacity={stacked ? 0.08 : 0.15}
								stroke={r.color}
								stroke-width="2"
							/>
							<text
								x={r.textX}
								y={r.y - 6}
								text-anchor={r.anchor}
								style={svgTextStyle('seriesLabel')}
								fill="var(--text)">{r.label}</text
							>
							{#if !stacked}
								<text
									x={r.textX}
									y={r.dimsY}
									text-anchor={r.anchor}
									style={svgTextStyle('subtitle')}
									class="lbl-dims">{r.dimsLabel}</text
								>
							{/if}
						{:else if stacked && r.colorIdx != null}
							<rect
								x={r.x}
								y={r.y}
								width={r.sw}
								height={r.sh}
								fill={STACK_FILLS[r.colorIdx % STACK_FILLS.length]}
								stroke={STACK_STROKES[r.colorIdx % STACK_STROKES.length]}
								stroke-width="1.5"
								fill-opacity="0.75"
							/>
							<text
								x={r.textX}
								y={r.y - 6}
								text-anchor={r.anchor}
								style={svgTextStyle('seriesLabel')}
								fill={STACK_STROKES[r.colorIdx % STACK_STROKES.length]}>{r.label}</text
							>
						{:else}
							<rect
								x={r.x}
								y={r.y}
								width={r.sw}
								height={r.sh}
								class={r.isTablet ? 'rect-tablet' : 'rect-iso'}
							/>
							<text
								x={r.textX}
								y={r.y - 6}
								text-anchor={r.anchor}
								style={svgTextStyle('seriesLabel')}
								class={r.isTablet ? 'lbl-tablet' : 'lbl-iso'}>{r.label}</text
							>
							<text
								x={r.textX}
								y={r.dimsY}
								text-anchor={r.anchor}
								style={svgTextStyle('subtitle')}
								class="lbl-dims">{r.dimsLabel}</text
							>
						{/if}
					{/each}
					{#if layout.baseline}
						<line x1="0" y1={CHART_H} x2={layout.svgW} y2={CHART_H} class="baseline" />
					{/if}
				</g>
			</svg>
		</div>
		{#if stacked && layout.rects.length > 0}
			<div class="stack-legend">
				{#each layout.rects as r, i (i)}
					{#if r.colorIdx != null}
						<div class="legend-item">
							<span
								class="legend-swatch"
								style="background:{r.color ??
									STACK_FILLS[r.colorIdx % STACK_FILLS.length]};border-color:{r.color ??
									STACK_STROKES[r.colorIdx % STACK_STROKES.length]}"
							></span>
							<span class="legend-label">{r.label}</span>
							<span class="legend-dims">{r.dimsLabel} mm</span>
						</div>
					{/if}
				{/each}
			</div>
		{/if}
	</ChartFrame>
{/if}

<style>
	.iso-chart-scroll {
		overflow-x: auto;
		padding-bottom: 4px;
	}

	.rect-iso {
		fill: var(--bg-card);
		stroke: var(--border);
		stroke-width: 1;
	}

	.rect-tablet {
		fill: #dbeafe;
		stroke: #2563eb;
		stroke-width: 1.5;
	}

	:global([data-theme='dark']) .rect-tablet {
		fill: #1e3a5f;
		stroke: #60a5fa;
	}

	:global([data-theme='dark']) .rect-iso {
		fill: #1f2937;
		stroke: #374151;
	}

	/* Colour only — type comes from the svgTextStyle role on each element. */
	.lbl-iso {
		fill: var(--text-muted);
	}

	.lbl-tablet {
		fill: var(--accent);
	}

	.lbl-dims {
		fill: var(--text-dim);
	}

	.baseline {
		stroke: var(--border);
		stroke-width: 1;
	}

	.stack-legend {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 10px;
	}

	.legend-item {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: var(--type-caption);
	}

	.legend-swatch {
		width: 12px;
		height: 12px;
		border-radius: var(--radius);
		border: 1.5px solid;
		flex-shrink: 0;
	}

	.legend-label {
		font-weight: 600;
		color: var(--text);
	}

	.legend-dims {
		color: var(--text-muted);
	}
</style>
