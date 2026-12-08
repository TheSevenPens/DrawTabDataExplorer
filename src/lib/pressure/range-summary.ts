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

/**
 * The pieces of "3.1 ← **3.6** → 4.1 gf": min, then the median (the page
 * sets it in bold), then max — arrows point out from the median. When every
 * unit agrees, `min` / `max` are empty and only "3.6 gf" shows.
 */
export interface RangeStatsText {
	min: string;
	median: string;
	max: string;
	/** "9 units, 23 readings". */
	counts: string;
}

export function rangeStatsText(s: RangeStats): RangeStatsText {
	const same = s.min === s.max;
	return {
		min: same ? '' : fmtP(s.min),
		median: fmtP(s.median),
		max: same ? '' : fmtP(s.max),
		counts: `${plural(s.units, 'unit')}, ${plural(s.readings, 'reading')}`,
	};
}

/** "3.1 ← 3.6 → 4.1 gf · 9 units, 23 readings" as plain text, or "—" with no data. */
export function formatRangeStats(s: RangeStats | null): string {
	if (!s) return '—';
	const t = rangeStatsText(s);
	const range = t.min ? `${t.min} ← ${t.median} → ${t.max} gf` : `${t.median} gf`;
	return `${range} · ${t.counts}`;
}

/**
 * A computed detail-page row ("IAF", "MAX") holding the plain-text summary;
 * pages draw it with `RangeStatsInline` through DetailView's `cells`, keyed
 * `RangeIAF` / `RangeMAX`.
 */
export const rangeStatsField = (metric: RangeMetric, group: string, s: RangeStats | null) => ({
	key: `Range${metric}`,
	label: metric,
	computed: true,
	type: 'string' as const,
	group,
	getValue: () => formatRangeStats(s),
});

/**
 * Per pen unit: min / median / max over that unit's own readings (its direct
 * measurements, else its session estimates — the same per-unit source rule),
 * keyed by InventoryId. For a unit's own row, so nothing is left out for
 * being defective: the unit's values are shown as recorded.
 */
export function rangeStatsByUnit(
	metric: RangeMetric,
	sessions: readonly PressureResponse[],
	measurements: readonly PressureRange[],
): Map<string, RangeStats> {
	return new Map(
		resolveRangeByUnit(metric, sessions, measurements).map((u) => [
			u.inventoryId,
			unitRangeStats(u),
		]),
	);
}

/**
 * min / median / max over one resolved unit's own samples (the readings its
 * resolved value is the median of). Used for a unit's row in the pen / family
 * unit tables and the IAF / MAX "by unit" table.
 */
export function unitRangeStats(u: ResolvedRangeUnit): RangeStats {
	const xs = u.samples.map((s) => s.value);
	const s = rangeStats(xs.map((value) => ({ ...u, value, count: 1 })))!;
	return { ...s, units: 1, readings: u.count };
}

/**
 * One pen model's IAF and MAX summaries from the whole dataset — the same
 * numbers its own Basics Pressure section shows (its sessions and
 * measurements only, defective units left out). Used where another page
 * talks about the pen, e.g. a tablet's included pen.
 */
export function penRangeSummary(
	penEntityId: string,
	allSessions: readonly PressureResponse[],
	allMeasurements: readonly PressureRange[],
	defectsByInventoryId: ReadonlyMap<string, DefectInfo>,
): { iaf: RangeStats | null; max: RangeStats | null } {
	const sessions = allSessions.filter((s) => s.PenEntityId === penEntityId);
	const of = (metric: RangeMetric) =>
		rangeStats(
			cleanRangeUnits(
				metric,
				sessions,
				allMeasurements.filter((m) => m.Metric === metric && m.PenEntityId === penEntityId),
				defectsByInventoryId,
			),
		);
	return { iaf: of('IAF'), max: of('MAX') };
}
