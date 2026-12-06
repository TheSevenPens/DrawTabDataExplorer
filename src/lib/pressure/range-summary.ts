/**
 * The IAF / MAX summary a pen, family or unit shows: one value per pen unit
 * (resolveRangeByUnit — a unit's direct measurements win, else the median of
 * its session estimates), then min / median / max across those units.
 *
 * `PressureRangeTab` draws its chart and stats from `cleanRangeUnits`, and the
 * pen family Basics rows summarise the same set with `rangeStats`, so the two
 * can't disagree.
 */

import type { PressureRange, PressureResponse } from '$data/lib/drawtab-loader.js';
import type { DefectInfo } from '$data/lib/pressure/defects.js';
import {
	resolveRangeByUnit,
	type RangeMetric,
	type ResolvedRangeUnit,
} from '$data/lib/pressure/range-resolve.js';
import { fmtP } from '$data/lib/pressure/interpolate.js';

/** The defect that marks a unit's value for this metric as known-bad. */
export const outlierDefectKind = (metric: RangeMetric) =>
	metric === 'IAF' ? 'pressure-outlier-iaf' : 'pressure-outlier-max';

/**
 * One resolved value per unit, sorted by value, over the clean data: sessions
 * of any defective unit and measurements of units with this metric's outlier
 * defect are left out (they are listed separately, never summarised).
 */
export function cleanRangeUnits(
	metric: RangeMetric,
	sessions: readonly PressureResponse[],
	measurements: readonly PressureRange[],
	defectsByInventoryId: ReadonlyMap<string, DefectInfo>,
): ResolvedRangeUnit[] {
	const kind = outlierDefectKind(metric);
	const isOutlier = (id: string) =>
		!!defectsByInventoryId.get(id)?.defects.some((d) => d.Kind === kind);
	return resolveRangeByUnit(
		metric,
		sessions.filter((s) => !defectsByInventoryId.has(s.InventoryId)),
		measurements.filter((m) => !isOutlier(m.PenInventoryId)),
	).sort((a, b) => a.value - b.value);
}

export interface RangeStats {
	min: number;
	median: number;
	max: number;
	/** Pen units summarised (one value each). */
	units: number;
	/** Readings behind those values: measurements, or sessions where a unit has none. */
	readings: number;
}

/** min / median / max across units' values, or null when there are none. */
export function rangeStats(units: readonly ResolvedRangeUnit[]): RangeStats | null {
	const xs = units.map((u) => u.value).sort((a, b) => a - b);
	if (xs.length === 0) return null;
	const mid = Math.floor(xs.length / 2);
	return {
		min: xs[0],
		median: xs.length % 2 === 0 ? (xs[mid - 1] + xs[mid]) / 2 : xs[mid],
		max: xs[xs.length - 1],
		units: xs.length,
		readings: units.reduce((n, u) => n + u.count, 0),
	};
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface RangeStatsText {
	/** "4.2 – 6.8 gf", or "4.2 gf" when every unit agrees. */
	range: string;
	/** "5.1" — the page sets it in bold. */
	median: string;
	/** "9 units, 23 readings". */
	counts: string;
}

/** The pieces of a summary line, so a page can style the median. */
export function rangeStatsText(s: RangeStats): RangeStatsText {
	return {
		range: s.min === s.max ? `${fmtP(s.min)} gf` : `${fmtP(s.min)} – ${fmtP(s.max)} gf`,
		median: fmtP(s.median),
		counts: `${plural(s.units, 'unit')}, ${plural(s.readings, 'reading')}`,
	};
}

/** "4.2 – 6.8 gf · median 5.1 · 9 units, 23 readings", or "—" with no data. */
export function formatRangeStats(s: RangeStats | null): string {
	if (!s) return '—';
	const t = rangeStatsText(s);
	return `${t.range} · median ${t.median} · ${t.counts}`;
}
