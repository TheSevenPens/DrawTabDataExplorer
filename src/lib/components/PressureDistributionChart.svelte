<script lang="ts" module>
	export interface DistributionSeries {
		label: string;
		color: string;
		/** One value per pen unit (gf). */
		values: number[];
	}

	/** Kernel bandwidth: Silverman's rule of thumb scaled by `factor` (under 1
	 * hugs the data more tightly), floored at `minBw` so one unit, or several
	 * that read the same, still make a visible hill. */
	export function kdeBandwidth(values: readonly number[], minBw: number, factor = 1): number {
		const n = values.length;
		if (n < 2) return minBw;
		const mean = values.reduce((a, b) => a + b, 0) / n;
		const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1));
		const s = [...values].sort((a, b) => a - b);
		const q = (p: number) => {
			const i = p * (n - 1);
			const lo = Math.floor(i);
			const hi = Math.ceil(i);
			return s[lo] + (s[hi] - s[lo]) * (i - lo);
		};
		const iqr = q(0.75) - q(0.25);
		const spread = Math.min(sd, iqr > 0 ? iqr / 1.34 : sd);
		return Math.max(minBw, factor * 0.9 * spread * Math.pow(n, -0.2));
	}

	/** Gaussian kernel density estimate of `values` at `xs` with bandwidth `h`. */
	export function kde(values: readonly number[], xs: readonly number[], h: number): number[] {
		const n = values.length;
		if (n === 0) return xs.map(() => 0);
		const k = 1 / (n * h * Math.sqrt(2 * Math.PI));
		return xs.map((x) => k * values.reduce((a, v) => a + Math.exp(-0.5 * ((x - v) / h) ** 2), 0));
	}
</script>

<script lang="ts">
	// "Distribution" view of IAF / MAX readings: a smoothed probability density
	// (kernel density estimate) of the per-unit values, drawn as a filled
	// "mountain" over the shaded rank bands, with the median called out and a
	// tick per unit along the base. A variation on the Summary (min / median /
	// max) view; several series overlay for Compare.
	import ChartExportButton from '$lib/components/ChartExportButton.svelte';
	import ChartFrame from '$lib/components/ChartFrame.svelte';
	import type { Band } from '$lib/bands.js';
	import { svgTextStyle, CHART_FONT_FAMILY } from '$lib/chart-type.js';
	import { fmtP } from '$data/lib/pressure/interpolate.js';

	let {
		bands,
		series,
		axisMax,
		axisStep,
		axisTitle,
		heading,
		subtitle,
		title,
		margin,
	}: {
		bands: Band[];
		series: DistributionSeries[];
		axisMax: number;
		axisStep: number;
		axisTitle: string;
		heading?: string;
		subtitle?: string;
		title?: string;
		/** How far (gf) the curve may run past the lowest and highest unit:
		 * Defaults to 0: the curve stops exactly at the measured extremes
		 * (a margin past them was tried and read as misleading). */
		margin?: number;
	} = $props();

	let svgEl: SVGElement | undefined = $state();

	const W = 1000;
	const L = 40;
	const R = 40;
	const PW = W - L - R;
	const PLOT_H = 260;
	const RUG = 14;

	// Key for several series: entries flow left to right and wrap, each sized
	// to its label (labels carry the pen model IDs, so they vary a lot).
	let keys = $derived.by(() => {
		let x = L;
		let row = 0;
		return series.map((s) => {
			const w = 20 + s.label.length * 6.4 + 24;
			if (x > L && x + w > W - R) {
				x = L;
				row++;
			}
			const k = { x, row };
			x += w;
			return k;
		});
	});
	const keyRows = $derived(series.length > 1 ? Math.max(...keys.map((k) => k.row)) + 1 : 0);
	const headOffset = $derived(
		(heading ? 30 : 0) + (heading && subtitle ? 18 : 0) + (keyRows ? 6 + keyRows * 18 : 0),
	);
	const bandTop = $derived(headOffset + 12);
	const plotTop = $derived(bandTop + 82);
	const baseY = $derived(plotTop + PLOT_H);
	const rugH = $derived(series.length * RUG);
	const axisY = $derived(baseY + rugH + 8);
	const H = $derived(axisY + 66);

	const sx = (v: number) => L + (Math.min(Math.max(v, 0), axisMax) / axisMax) * PW;

	function median(v: readonly number[]): number | null {
		if (!v.length) return null;
		const s = [...v].sort((a, b) => a - b);
		const m = Math.floor(s.length / 2);
		return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
	}

	// The curve is kept to what was actually measured: a tight bandwidth (0.75 ×
	// Silverman) and no tails past the lowest and highest unit: the density is
	// cut exactly at the observed min and max and renormalised so the clipped hill
	// still has area 1. Only when every unit reads the same (or there is one
	// unit) is there no range to cut to; that draws a narrow hill around it.
	const FACTOR = 0.75;
	const SAMPLES = 200;
	let curves = $derived.by(() => {
		const minBw = axisMax * 0.01;
		const shaped = series.map((s) => {
			const vals = s.values.map((v) => Math.min(v, axisMax));
			if (!vals.length) return { s, gx: [] as number[], d: [] as number[] };
			const h = kdeBandwidth(vals, minBw, FACTOR);
			const pad = margin ?? 0;
			let lo = Math.max(0, Math.min(...vals) - pad);
			let hi = Math.min(axisMax, Math.max(...vals) + pad);
			if (hi - lo < h) {
				const mid = (lo + hi) / 2;
				lo = Math.max(0, mid - 2 * h);
				hi = Math.min(axisMax, mid + 2 * h);
			}
			const gx = Array.from({ length: SAMPLES + 1 }, (_, i) => lo + ((hi - lo) * i) / SAMPLES);
			let d = kde(vals, gx, h);
			let mass = 0;
			for (let i = 1; i < gx.length; i++) mass += ((d[i] + d[i - 1]) / 2) * (gx[i] - gx[i - 1]);
			if (mass > 0) d = d.map((v) => v / mass);
			return { s, gx, d };
		});
		const peak = Math.max(1e-12, ...shaped.flatMap((c) => c.d));
		const sy = (d: number) => baseY - (d / peak) * (PLOT_H - 34 - series.length * 18);
		return shaped.map(({ s, gx, d }) => {
			const med = median(s.values);
			if (!gx.length) return { s, line: '', area: '', med, medY: baseY, topY: baseY };
			const pts = gx.map((x, j) => `${sx(x).toFixed(1)},${sy(d[j]).toFixed(1)}`);
			let medY = baseY;
			if (med !== null) {
				const m = Math.min(med, axisMax);
				let j = 0;
				while (j < gx.length - 1 && gx[j + 1] <= m) j++;
				medY = sy(d[j]);
			}
			const x0 = sx(gx[0]).toFixed(1);
			const x1 = sx(gx[gx.length - 1]).toFixed(1);
			return {
				s,
				line: `M${x0},${baseY} L${pts.join(' L')} L${x1},${baseY}`,
				area: `M${x0},${baseY} L${pts.join(' L')} L${x1},${baseY} Z`,
				med,
				medY,
				topY: sy(Math.max(...d)),
			};
		});
	});

	let ticks = $derived.by(() => {
		const out: number[] = [];
		for (let v = 0; v <= axisMax + 1e-9; v += axisStep) out.push(Math.round(v * 1e6) / 1e6);
		return out;
	});
	const bandRight = (b: Band) => (b.max === null ? axisMax : Math.min(b.max, axisMax));
	const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
	function ratingSize(b: Band) {
		const w = sx(bandRight(b)) - sx(b.min) - 8;
		return Math.max(6, Math.min(17, w / ((b.name ?? '').length * 0.6 || 1)));
	}
</script>

<div class="dist-wrap">
	<ChartFrame>
		{#snippet actions()}
			<ChartExportButton getSvg={() => svgEl} title={title ?? 'distribution-chart'} />
		{/snippet}
		<svg
			bind:this={svgEl}
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 {W} {H}"
			class="dist-chart"
			role="img"
			aria-label="Distribution of readings with the median marked"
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
			{#if series.length > 1}
				{@const y0 = (heading ? 30 : 0) + (heading && subtitle ? 18 : 0) + 18}
				{#each series as s, i (i)}
					{@const ky = y0 + keys[i].row * 18}
					<rect x={keys[i].x} y={ky - 10} width="14" height="10" fill={s.color} rx="2" />
					<text x={keys[i].x + 20} y={ky} class="ink" style={svgTextStyle('seriesLabel')}
						>{s.label}</text
					>
				{/each}
			{/if}

			{#each bands as b, i (i)}
				{@const x0 = sx(b.min)}
				{@const x1 = sx(bandRight(b))}
				<rect
					x={x0}
					y={bandTop}
					width={Math.max(0, x1 - x0)}
					height={axisY - bandTop}
					class={i % 2 ? 'band alt' : 'band'}
				/>
				{#if i > 0}<line x1={x0} x2={x0} y1={bandTop} y2={axisY} class="band-line" />{/if}
				<text
					x={(x0 + x1) / 2}
					y={bandTop + 46}
					text-anchor="middle"
					class="ink"
					style="font-family:{CHART_FONT_FAMILY};font-size:30px;font-weight:700">{b.label}</text
				>
				{#if b.name}
					<text
						x={(x0 + x1) / 2}
						y={bandTop + 68}
						text-anchor="middle"
						class="ink"
						style="font-family:{CHART_FONT_FAMILY};font-size:{ratingSize(b)}px;font-weight:600"
						>{titleCase(b.name)}</text
					>
				{/if}
			{/each}

			<!-- the mountains -->
			{#each curves as c, i (i)}
				<path d={c.area} fill={c.s.color} fill-opacity={series.length > 1 ? 0.18 : 0.28} />
				<path d={c.line} fill="none" stroke={c.s.color} stroke-width="2.5" />
			{/each}

			<!-- median callouts -->
			{#each curves as c, i (i)}
				{#if c.med !== null}
					{@const x = sx(c.med)}
					{@const ly = series.length > 1 ? plotTop + 14 + i * 18 : Math.min(c.medY, c.topY) - 12}
					{#if series.length > 1}<line
							x1={x}
							x2={x}
							y1={ly + 5}
							y2={c.medY}
							stroke={c.s.color}
							stroke-width="1.5"
							stroke-dasharray="3 3"
						/>{/if}
					<line x1={x} x2={x} y1={c.medY} y2={baseY} stroke={c.s.color} stroke-width="3" />
					<circle cx={x} cy={c.medY} r="5" fill={c.s.color} />
					<text
						{x}
						y={ly}
						text-anchor={x > W - 160 ? 'end' : x < 160 ? 'start' : 'middle'}
						class="ink callout"
						style={svgTextStyle('annotation')}
						>Median {fmtP(c.med)} gf{c.med > axisMax ? ' (off the scale)' : ''}</text
					>
				{/if}
			{/each}

			<!-- base line and a tick per unit -->
			<line x1={L} x2={L + PW} y1={baseY} y2={baseY} class="lane-line" />
			{#each curves as c, i (i)}
				{#each c.s.values as v, j (j)}
					<line
						x1={sx(v)}
						x2={sx(v)}
						y1={baseY + 3 + i * RUG}
						y2={baseY + RUG - 1 + i * RUG}
						stroke={c.s.color}
						stroke-width="2"
						stroke-opacity="0.8"
					/>
				{/each}
			{/each}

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
</div>

<style>
	.dist-wrap {
		max-width: 1000px;
	}
	.dist-chart {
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
	.callout {
		paint-order: stroke;
		stroke: var(--bg-card);
		stroke-width: 4px;
		stroke-linejoin: round;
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
</style>
