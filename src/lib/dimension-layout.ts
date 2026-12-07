/**
 * Split layouts for TabletDimensionComparison: rectangles in a row, a
 * column or a packed gallery at one mm-to-pixel scale. In a row, each rectangle sits centred in
 * a slot wide enough for its name above and its size below, so a long name
 * on a small tablet no longer runs into its neighbour or off the chart's
 * right edge.
 */

import { estimateWidth } from '$lib/chart-type.js';

/** Breathing room added to an estimated label width (the estimate is rough). */
const LABEL_PAD = 6;

export interface SideBySideInput {
	label: string;
	dimsLabel: string;
	/** Rectangle width in px, already scaled. */
	sw: number;
}

/**
 * The x of each rectangle and the total width. A slot is the widest of the
 * rectangle, its name (`seriesLabel`) and its size (`subtitle`); slots are
 * `gap` apart and the rectangle is centred in its slot.
 */
export function sideBySideLayout(
	items: readonly SideBySideInput[],
	gap: number,
): { xs: number[]; width: number } {
	let slotX = 0;
	const xs = items.map((it) => {
		const slotW = slotWidth(it);
		const x = slotX + (slotW - it.sw) / 2;
		slotX += slotW + gap;
		return x;
	});
	return { xs, width: items.length ? slotX - gap : 0 };
}

export interface ColumnInput extends SideBySideInput {
	/** Rectangle height in px, already scaled. */
	sh: number;
}

/**
 * Split-vertical layout: rectangles top to bottom, left-aligned, each with
 * its name above (`above` px of room) and its size below (`below` px), and
 * `gap` px between one size line and the next name. Returns each rectangle's
 * top (the first at 0 — the caller leaves `above` of room over it), and the
 * content's width (widest rectangle or label) and height (to the last
 * rectangle's bottom edge).
 */
export function columnLayout(
	items: readonly ColumnInput[],
	{ above, below, gap }: { above: number; below: number; gap: number },
): { ys: number[]; width: number; height: number } {
	let y = 0;
	const ys = items.map((it, i) => {
		if (i > 0) y += items[i - 1].sh + below + gap + above;
		return y;
	});
	const width = Math.max(0, ...items.map(slotWidth));
	const height = items.length ? ys[ys.length - 1] + items[items.length - 1].sh : 0;
	return { ys, width, height };
}

/** The width a split layout gives one item: its rectangle or its widest label. */
export function slotWidth(it: SideBySideInput): number {
	return Math.max(
		it.sw,
		Math.ceil(estimateWidth(it.label, 'seriesLabel')) + LABEL_PAD,
		Math.ceil(estimateWidth(it.dimsLabel, 'subtitle')) + LABEL_PAD,
	);
}

interface SkylineSegment {
	x: number;
	w: number;
	/** The lowest free y over this stretch. */
	y: number;
}

/**
 * Split-gallery layout: every item packed into `width` px with a bottom-left
 * skyline, so small tablets fill the gaps beside big ones. An item's box is
 * its slot (`slotWidth`) by its name room (`above`), rectangle and size room
 * (`below`), plus `gap` on the right and bottom. Items are placed in the
 * order given (callers pass largest first); each goes where its box sits
 * highest, leftmost on a tie. A box wider than `width` starts at x = 0.
 *
 * Returns each rectangle's x (centred in its slot) and top y — the first
 * row's rectangles at 0, the caller leaving `above` of room over them, as in
 * `columnLayout` — and the content's width and height.
 */
export function galleryLayout(
	items: readonly ColumnInput[],
	{ above, below, gap, width }: { above: number; below: number; gap: number; width: number },
): { xs: number[]; ys: number[]; width: number; height: number } {
	let skyline: SkylineSegment[] = [{ x: 0, w: Math.max(width, 0) + gap, y: 0 }];
	const xs: number[] = [];
	const ys: number[] = [];
	let usedW = 0;
	let usedH = 0;

	for (const it of items) {
		const slotW = slotWidth(it);
		const boxW = slotW + gap;
		const boxH = above + it.sh + below + gap;
		const limit = Math.max(width + gap, boxW);

		let best: { x: number; y: number } | null = null;
		for (const seg of skyline) {
			const x = seg.x;
			if (x + boxW > limit) continue;
			// The box rests on the highest segment it spans.
			let y = 0;
			for (const s of skyline) if (s.x < x + boxW && s.x + s.w > x) y = Math.max(y, s.y);
			if (!best || y < best.y || (y === best.y && x < best.x)) best = { x, y };
		}
		// Only a box wider than the whole skyline lands here.
		if (!best) best = { x: 0, y: Math.max(...skyline.map((s) => s.y)) };

		xs.push(best.x + (slotW - it.sw) / 2);
		ys.push(best.y);
		usedW = Math.max(usedW, best.x + slotW);
		usedH = Math.max(usedH, best.y + above + it.sh + below);
		skyline = raise(skyline, best.x, boxW, best.y + boxH);
	}
	return { xs, ys, width: usedW, height: Math.max(0, usedH - above) };
}

/** The skyline with [x, x + w) raised to y, neighbours merged. */
function raise(skyline: SkylineSegment[], x: number, w: number, y: number): SkylineSegment[] {
	const out: SkylineSegment[] = [];
	const end = x + w;
	for (const s of skyline) {
		const sEnd = s.x + s.w;
		if (sEnd <= x || s.x >= end) {
			out.push(s);
			continue;
		}
		if (s.x < x) out.push({ x: s.x, w: x - s.x, y: s.y });
		if (sEnd > end) out.push({ x: end, w: sEnd - end, y: s.y });
	}
	out.push({ x, w, y });
	out.sort((a, b) => a.x - b.x);
	const merged: SkylineSegment[] = [];
	for (const s of out) {
		const last = merged[merged.length - 1];
		if (last && last.y === s.y && last.x + last.w === s.x) last.w += s.w;
		else merged.push({ ...s });
	}
	return merged;
}
