import { describe, expect, it } from 'vitest';
import { estimateWidth } from '$lib/chart-type.js';
import { columnLayout, galleryLayout, sideBySideLayout, slotWidth } from './dimension-layout';

describe('sideBySideLayout', () => {
	it('rectangles wider than their labels sit gap apart, as before', () => {
		const { xs, width } = sideBySideLayout(
			[
				{ label: 'A', dimsLabel: '1×1', sw: 200 },
				{ label: 'B', dimsLabel: '1×1', sw: 100 },
			],
			10,
		);
		expect(xs).toEqual([0, 210]);
		expect(width).toBe(310);
	});

	it('a long name widens its slot, so neighbouring names cannot overlap', () => {
		const long = 'Wacom Intuos Pro 2017 Small';
		const { xs, width } = sideBySideLayout(
			[
				{ label: long, dimsLabel: '159.6×99.75', sw: 40 },
				{ label: 'Wacom Intuos Small', dimsLabel: '152×95', sw: 38 },
			],
			10,
		);
		const w0 = estimateWidth(long, 'seriesLabel');
		const w1 = estimateWidth('Wacom Intuos Small', 'seriesLabel');
		const c0 = xs[0] + 20;
		const c1 = xs[1] + 19;
		// Label extents (centred on each rectangle) don't overlap.
		expect(c0 + w0 / 2).toBeLessThan(c1 - w1 / 2);
		// Neither the first nor the last label is clipped by the chart edges.
		expect(c0 - w0 / 2).toBeGreaterThanOrEqual(0);
		expect(c1 + w1 / 2).toBeLessThanOrEqual(width);
	});

	it('empty input has zero width', () => {
		expect(sideBySideLayout([], 10)).toEqual({ xs: [], width: 0 });
	});
});

describe('columnLayout', () => {
	const gaps = { above: 26, below: 20, gap: 10 };

	it('stacks rectangles top to bottom with room for both labels between them', () => {
		const { ys, height } = columnLayout(
			[
				{ label: 'A', dimsLabel: '1×1', sw: 200, sh: 100 },
				{ label: 'B', dimsLabel: '1×1', sw: 100, sh: 50 },
			],
			gaps,
		);
		expect(ys).toEqual([0, 100 + 20 + 10 + 26]);
		expect(height).toBe(156 + 50);
	});

	it('is as wide as the widest rectangle or label', () => {
		const long = 'Wacom Intuos Pro 2017 Small';
		const { width } = columnLayout(
			[
				{ label: 'A', dimsLabel: '1×1', sw: 120, sh: 10 },
				{ label: long, dimsLabel: '1×1', sw: 20, sh: 10 },
			],
			gaps,
		);
		expect(width).toBeGreaterThanOrEqual(Math.max(120, estimateWidth(long, 'seriesLabel')));
	});

	it('empty input is empty', () => {
		expect(columnLayout([], gaps)).toEqual({ ys: [], width: 0, height: 0 });
	});
});

describe('galleryLayout', () => {
	const opts = { above: 26, below: 20, gap: 10 };
	const item = (label: string, sw: number, sh: number) => ({ label, dimsLabel: '1×1', sw, sh });
	// Largest first, as the chart passes them.
	const items = [
		item('XL', 300, 190),
		item('Large', 190, 130),
		item('Medium', 140, 90),
		item('Small', 100, 62),
		item('Tiny', 95, 60),
	];

	/** Each item's whole box (labels included) — what must not overlap. */
	function boxes(
		list: typeof items,
		{ xs, ys }: { xs: number[]; ys: number[] },
	): { x0: number; x1: number; y0: number; y1: number }[] {
		return list.map((it, i) => {
			const w = slotWidth(it);
			const x0 = xs[i] - (w - it.sw) / 2;
			return { x0, x1: x0 + w, y0: ys[i] - opts.above, y1: ys[i] + it.sh + opts.below };
		});
	}

	for (const width of [400, 700, 1200]) {
		it(`no two boxes overlap and all fit in ${width}px`, () => {
			const g = galleryLayout(items, { ...opts, width });
			const b = boxes(items, g);
			for (const box of b) {
				expect(box.x0).toBeGreaterThanOrEqual(0);
				expect(box.x1).toBeLessThanOrEqual(width);
			}
			for (let i = 0; i < b.length; i++)
				for (let j = i + 1; j < b.length; j++) {
					const apart =
						b[i].x1 <= b[j].x0 || b[j].x1 <= b[i].x0 || b[i].y1 <= b[j].y0 || b[j].y1 <= b[i].y0;
					expect(apart, `${items[i].label} vs ${items[j].label}`).toBe(true);
				}
			expect(g.width).toBeLessThanOrEqual(width);
		});
	}

	it('small tablets fill the space beside big ones: shorter than one column', () => {
		const g = galleryLayout(items, { ...opts, width: 700 });
		const col = columnLayout(items, opts);
		expect(g.height).toBeLessThan(col.height);
		expect(g.ys[0]).toBe(0);
		expect(g.ys[1]).toBe(0); // Large goes beside XL
	});

	it('is deterministic', () => {
		const a = galleryLayout(items, { ...opts, width: 650 });
		expect(galleryLayout(items, { ...opts, width: 650 })).toEqual(a);
	});

	it('a box wider than the space starts at the left edge', () => {
		const g = galleryLayout([item('Huge', 500, 100)], { ...opts, width: 200 });
		expect(g.xs[0]).toBe(0);
		expect(g.ys[0]).toBe(0);
	});

	it('empty input is empty', () => {
		expect(galleryLayout([], { ...opts, width: 500 })).toEqual({
			xs: [],
			ys: [],
			width: 0,
			height: 0,
		});
	});
});
