import type {
	Brand,
	Tablet,
	Pen,
	PenCompat,
	PenFamily,
	TabletFamily,
	Driver,
	PressureResponse,
	PressureRange,
} from '$data/lib/drawtab-loader.js';
import type { InventoryPen } from '$data/lib/entities/inventory-pen-fields.js';
import type { InventoryTablet } from '$data/lib/entities/inventory-tablet-fields.js';
import { buildTabletToPenCompatMap, buildPenToTabletCompatMap } from '$data/lib/compat-helpers.js';
import {
	findNonMonotonicSessions,
	findMissingLowEnd,
	findSingleSessionPens,
	findStaleMeasurements,
	findRecommendedForRemeasurement,
} from '$data/lib/pressure/data-quality.js';
import type { RangeMetric } from '$data/lib/pressure/range-resolve.js';
import {
	checkRequired,
	checkWhitespace,
	checkDuplicateInventoryIds,
	computeFieldCompletion,
	findOrphanedCompat,
	type DataBundle,
	type IncludedPenMissing,
	type Issue,
} from '$lib/data-quality/helpers.js';
import { TABLET_FIELDS } from '$data/lib/entities/tablet-fields.js';
import { PEN_FIELDS } from '$data/lib/entities/pen-fields.js';
import { DRIVER_FIELDS } from '$data/lib/entities/driver-fields.js';
import { PRESSURE_RESPONSE_FIELDS } from '$data/lib/entities/pressure-response-fields.js';
import { INVENTORY_PEN_FIELDS } from '$data/lib/entities/inventory-pen-fields.js';
import { INVENTORY_TABLET_FIELDS } from '$data/lib/entities/inventory-tablet-fields.js';

// Display and Standalone each get their own section, scoped to the tablets the
// group actually applies to. Mixed into the main table their denominator would
// be all 375 tablets, so the number would measure how many tablets are pen-only
// rather than how complete the data is: ComputeOS is filled on 43 of the 47
// standalones (91.5%) but reads 11.5% against the full set, and emptiest-first
// sorting then parks every Standalone row above the digitizer gaps this page
// exists to surface. Connectivity applies to every tablet type, so its fields
// stay in the main table against all tablets.
const DISPLAY_FIELDS = TABLET_FIELDS.filter((f) => f.group === 'Display');
const STANDALONE_FIELDS = TABLET_FIELDS.filter((f) => f.group === 'Standalone');
const CORE_TABLET_FIELDS = TABLET_FIELDS.filter(
	(f) => f.group !== 'Display' && f.group !== 'Standalone',
);

// Mirror of the bundle passed into `analyzeData`. Each field is the
// raw collection straight from the loader.
export interface AnalysisInput {
	brands: Brand[];
	tablets: Tablet[];
	pens: Pen[];
	penCompat: PenCompat[];
	penFamilies: PenFamily[];
	tabletFamilies: TabletFamily[];
	drivers: Driver[];
	pressureResponse: PressureResponse[];
	pressureRange: PressureRange[];
	invPens: InventoryPen[];
	invTablets: InventoryTablet[];
	/** "Today" for age-based checks; defaults to the current time (tests pin it). */
	now?: Date;
}

export function analyzeData(data: AnalysisInput) {
	const {
		brands,
		tablets,
		pens,
		penCompat,
		penFamilies,
		tabletFamilies,
		drivers,
		pressureResponse,
		pressureRange,
		invPens,
		invTablets,
		now = new Date(),
	} = data;

	const ds: DataBundle = {
		brands,
		tablets,
		pens,
		penCompat,
		penFamilies,
		tabletFamilies,
		drivers,
		pressureResponse,
		tabletToPens: buildTabletToPenCompatMap(penCompat, pens),
		penToTablets: buildPenToTabletCompatMap(penCompat, tablets),
	};

	const allIssues: Issue[] = [];

	// Required field checks
	allIssues.push(
		...checkRequired(ds.tablets, 'Tablet', [
			'Meta.EntityId',
			'Model.Brand',
			'Model.Id',
			'Model.Name',
			'Model.Type',
		]),
	);
	allIssues.push(...checkRequired(ds.pens, 'Pen', ['EntityId', 'Brand', 'PenId', 'PenName']));
	allIssues.push(
		...checkRequired(ds.drivers, 'Driver', [
			'EntityId',
			'Brand',
			'DriverVersion',
			'DriverName',
			'OSFamily',
			'ReleaseDate',
		]),
	);
	allIssues.push(
		...checkRequired(ds.penFamilies, 'PenFamily', ['EntityId', 'Brand', 'FamilyName']),
	);
	allIssues.push(
		...checkRequired(ds.tabletFamilies, 'TabletFamily', ['EntityId', 'Brand', 'FamilyName']),
	);
	allIssues.push(...checkRequired(ds.penCompat, 'PenCompat', ['Brand', 'TabletId', 'PenId']));
	allIssues.push(
		...checkRequired(ds.pressureResponse, 'PressureResponse', [
			'Brand',
			'PenEntityId',
			'InventoryId',
			'Date',
			'TabletEntityId',
		]),
	);

	allIssues.push(
		...checkRequired(pressureRange, 'PressureRange', [
			'Brand',
			'PenEntityId',
			'PenInventoryId',
			'Metric',
			'Value',
			'Date',
		]),
	);

	// Whitespace checks
	allIssues.push(...checkWhitespace(ds.tablets, 'Tablet'));
	allIssues.push(...checkWhitespace(ds.pens, 'Pen'));
	allIssues.push(...checkWhitespace(ds.drivers, 'Driver'));
	allIssues.push(...checkWhitespace(ds.pressureResponse, 'PressureResponse'));
	allIssues.push(...checkWhitespace(pressureRange, 'PressureRange'));

	// Inventory id uniqueness — pen and tablet collections checked independently
	// (a pen and a tablet may legitimately share an id string).
	allIssues.push(...checkDuplicateInventoryIds(invPens, 'InventoryPen'));
	allIssues.push(...checkDuplicateInventoryIds(invTablets, 'InventoryTablet'));

	// Direct pressure-range measurement integrity: the PenInventoryId must
	// resolve to an owned inventory pen, the (optional) TabletEntityId to a
	// known tablet, and exact-identical rows (same unit / metric / date /
	// tablet / driver / OS / value) are flagged as likely accidental
	// re-imports. Same-day repeat trials with different values are allowed.
	const rangeInvIds = new Set(invPens.map((p) => p.InventoryId));
	const rangeTabletIds = new Set(tablets.map((t) => t.Meta.EntityId));
	const seenRange = new Set<string>();
	for (const m of pressureRange) {
		if (m.PenInventoryId && !rangeInvIds.has(m.PenInventoryId)) {
			allIssues.push({
				entity: 'PressureRange',
				entityId: m._id,
				field: 'PenInventoryId',
				issue: 'references an unknown inventory pen',
				value: m.PenInventoryId,
			});
		}
		if (m.TabletEntityId && !rangeTabletIds.has(m.TabletEntityId)) {
			allIssues.push({
				entity: 'PressureRange',
				entityId: m._id,
				field: 'TabletEntityId',
				issue: 'references an unknown tablet',
				value: m.TabletEntityId,
			});
		}
		// Value is part of the key: two same-context readings with *different*
		// values are an intentional same-day repeat trial (allowed), not a
		// duplicate — only an exact-identical row (likely an accidental
		// re-import) is flagged.
		const dupKey = [
			m.PenInventoryId,
			m.Metric,
			m.Date,
			m.TabletEntityId,
			m.Driver,
			m.OS,
			m.Value,
		].join('|');
		if (seenRange.has(dupKey)) {
			allIssues.push({
				entity: 'PressureRange',
				entityId: m._id,
				field: 'Metric',
				issue: 'identical measurement (same unit / metric / date / tablet / driver / OS / value)',
				value: dupKey,
			});
		}
		seenRange.add(dupKey);
	}

	const displayTablets = ds.tablets.filter(
		(t) => t.Model.Type === 'PENDISPLAY' || t.Model.Type === 'STANDALONE',
	);
	const standaloneTablets = ds.tablets.filter((t) => t.Model.Type === 'STANDALONE');

	// Orphaned family references
	const penFamilyIds = new Set(ds.penFamilies.map((f) => f.EntityId));
	const tabletFamilyIds = new Set(ds.tabletFamilies.map((f) => f.EntityId));
	const orphFamilies: { type: string; id: string; referencedBy: string }[] = [];
	for (const pen of ds.pens) {
		if (pen.PenFamily && !penFamilyIds.has(pen.PenFamily)) {
			orphFamilies.push({ type: 'PenFamily', id: pen.PenFamily, referencedBy: pen.PenId });
		}
	}
	for (const tab of ds.tablets) {
		if (tab.Model.Family && !tabletFamilyIds.has(tab.Model.Family)) {
			orphFamilies.push({
				type: 'TabletFamily',
				id: tab.Model.Family,
				referencedBy: tab.Model.Id,
			});
		}
	}

	// Compat coverage
	const wacomTablets = ds.tablets.filter((t) => t.Model.Brand === 'WACOM');

	// Included pens missing compatibility info.
	const penByEntityId = new Map(ds.pens.map((p) => [p.EntityId, p]));
	const compatPairs = new Set<string>();
	for (const row of ds.penCompat) {
		compatPairs.add(`${row.TabletId}::${row.PenId}`);
	}
	const missing: IncludedPenMissing[] = [];
	for (const tablet of ds.tablets) {
		const included = tablet.Model.IncludedPen ?? [];
		for (const penEntityId of included) {
			const pen = penByEntityId.get(penEntityId);
			const penIdForCompat = pen?.PenId;
			const penName = pen?.PenName ?? '(missing pen record)';
			const linked = penIdForCompat
				? compatPairs.has(`${tablet.Model.Id}::${penIdForCompat}`)
				: false;
			if (!linked) {
				missing.push({
					tabletId: tablet.Model.Id,
					tabletName: tablet.Model.Name,
					penEntityId,
					penName,
				});
			}
		}
	}

	// Pen units with no IAF / MAX measurement (Pressure Extrema). Defective
	// units are left out: they aren't going to be measured. So are
	// "UNASSIGNED" placeholders: a measurement is keyed by inventory id, so
	// a unit without a real id could never be listed as measured.
	const notMeasured = (metric: RangeMetric) => {
		const measured = new Set(
			pressureRange.filter((m) => m.Metric === metric).map((m) => m.PenInventoryId),
		);
		return invPens
			.filter(
				(u) =>
					u.InventoryId !== 'UNASSIGNED' &&
					!(u.Defects?.length ?? 0) &&
					!measured.has(u.InventoryId),
			)
			.map((u) => {
				const pen = penByEntityId.get(u.PenEntityId);
				return {
					brand: pen?.Brand ?? '',
					penEntityId: u.PenEntityId,
					penName: pen ? `${pen.PenName} (${pen.PenId})` : u.PenEntityId,
					inventoryId: u.InventoryId,
				};
			})
			.sort(
				(a, b) => a.penName.localeCompare(b.penName) || a.inventoryId.localeCompare(b.inventoryId),
			);
	};
	const iafNotMeasured = notMeasured('IAF');
	const maxNotMeasured = notMeasured('MAX');

	// Pen units whose latest IAF / MAX measurement is more than a year old
	// (Pressure Extrema). Same unit rules as the not-measured lists.
	const STALE_DAYS = 365;
	const DAY_MS = 1000 * 60 * 60 * 24;
	const staleMeasured = (metric: RangeMetric) => {
		const lastByUnit = new Map<string, string>();
		for (const m of pressureRange) {
			if (m.Metric !== metric || !m.Date) continue;
			const prev = lastByUnit.get(m.PenInventoryId);
			if (!prev || m.Date > prev) lastByUnit.set(m.PenInventoryId, m.Date);
		}
		const out = [];
		for (const u of invPens) {
			if (u.InventoryId === 'UNASSIGNED' || (u.Defects?.length ?? 0) > 0) continue;
			const lastDate = lastByUnit.get(u.InventoryId);
			if (!lastDate) continue;
			const last = new Date(lastDate);
			if (isNaN(last.getTime())) continue;
			const daysAgo = Math.floor((now.getTime() - last.getTime()) / DAY_MS);
			if (daysAgo <= STALE_DAYS) continue;
			const pen = penByEntityId.get(u.PenEntityId);
			out.push({
				brand: pen?.Brand ?? '',
				penEntityId: u.PenEntityId,
				penName: pen ? `${pen.PenName} (${pen.PenId})` : u.PenEntityId,
				inventoryId: u.InventoryId,
				lastDate,
				daysAgo,
			});
		}
		// Oldest first.
		return out.sort((a, b) => b.daysAgo - a.daysAgo || a.inventoryId.localeCompare(b.inventoryId));
	};
	const iafStale = staleMeasured('IAF');

	// Pen units with some IAF measurements but fewer than the policy minimum
	// (Pressure Extrema). IAF only: MAX doesn't need repeat measurements.
	const MIN_IAF_MEASUREMENTS = 3;
	const iafCountByUnit = new Map<string, number>();
	for (const m of pressureRange) {
		if (m.Metric !== 'IAF') continue;
		iafCountByUnit.set(m.PenInventoryId, (iafCountByUnit.get(m.PenInventoryId) ?? 0) + 1);
	}
	const iafTooFew = invPens
		.filter((u) => u.InventoryId !== 'UNASSIGNED' && !(u.Defects?.length ?? 0))
		.flatMap((u) => {
			const count = iafCountByUnit.get(u.InventoryId) ?? 0;
			if (count === 0 || count >= MIN_IAF_MEASUREMENTS) return [];
			const pen = penByEntityId.get(u.PenEntityId);
			return [
				{
					brand: pen?.Brand ?? '',
					penEntityId: u.PenEntityId,
					penName: pen ? `${pen.PenName} (${pen.PenId})` : u.PenEntityId,
					inventoryId: u.InventoryId,
					count,
				},
			];
		})
		.sort(
			(a, b) =>
				a.count - b.count ||
				a.penName.localeCompare(b.penName) ||
				a.inventoryId.localeCompare(b.inventoryId),
		);
	const maxStale = staleMeasured('MAX');

	// Tablets whose Model.ReleaseDate isn't an exact YYYY-MM-DD, broken out by
	// how much precision is missing: none (no date), year-only (YYYY), or
	// month-only (YYYY-MM). Exact dates pass.
	const releaseDatePrecisionLabel = {
		none: 'missing',
		year: 'year only (no month/day)',
		month: 'month only (no day)',
	} as const;
	const tabletsMissingExactReleaseDate = ds.tablets
		.map((t) => {
			const rd = t.Model.ReleaseDate ?? '';
			let precision: 'none' | 'year' | 'month' | 'exact';
			if (/^\d{4}-\d{2}-\d{2}$/.test(rd)) precision = 'exact';
			else if (/^\d{4}-\d{2}$/.test(rd)) precision = 'month';
			else if (/^\d{4}$/.test(rd)) precision = 'year';
			else precision = 'none';
			return {
				brand: t.Model.Brand,
				id: t.Model.Id,
				name: t.Model.Name,
				entityId: t.Meta.EntityId,
				releaseDate: rd,
				precision,
				missing: precision === 'exact' ? '' : releaseDatePrecisionLabel[precision],
			};
		})
		.filter((t) => t.precision !== 'exact')
		// year-only (most incomplete) first, then month-only, then by brand/id
		.sort(
			(a, b) =>
				a.precision.localeCompare(b.precision) ||
				a.brand.localeCompare(b.brand) ||
				a.id.localeCompare(b.id),
		);

	// Tablets whose Digitizer.Density is implausibly low (< 20 LPmm) — almost
	// always a unit-entry error (lines-per-mm confused with another unit).
	const lowDensityTablets = ds.tablets
		.map((t) => ({
			brand: t.Model.Brand,
			id: t.Model.Id,
			name: t.Model.Name,
			entityId: t.Meta.EntityId,
			density: t.Digitizer?.Density ?? '',
		}))
		.filter((t) => t.density !== '' && Number.isFinite(Number(t.density)) && Number(t.density) < 20)
		.sort((a, b) => Number(a.density) - Number(b.density) || a.brand.localeCompare(b.brand));

	// Tablets whose Model.ReleaseYear disagrees with the year in
	// Model.ReleaseDate. ReleaseYear is the canonical year and ReleaseDate
	// refines it, so a mismatch means one of them is wrong — and both are on
	// screen at once (the Model tab prints ReleaseYear as "Year" while Age is
	// measured from ReleaseDate), so the record contradicts itself.
	const tabletsWithReleaseYearDrift = ds.tablets
		.map((t) => ({
			brand: t.Model.Brand,
			id: t.Model.Id,
			name: t.Model.Name,
			entityId: t.Meta.EntityId,
			releaseYear: t.Model.ReleaseYear ?? '',
			releaseDate: t.Model.ReleaseDate ?? '',
			gap: 0,
		}))
		.filter((t) => {
			if (!t.releaseYear || !/^\d{4}/.test(t.releaseDate)) return false;
			const yearFromDate = Number(t.releaseDate.slice(0, 4));
			const yearField = Number(t.releaseYear);
			if (!Number.isFinite(yearFromDate) || !Number.isFinite(yearField)) return false;
			t.gap = Math.abs(yearFromDate - yearField);
			return t.gap > 0;
		})
		// widest disagreement first — those are the likeliest to be a wrong field
		// rather than an announce-vs-ship straddle of a year boundary
		.sort((a, b) => b.gap - a.gap || a.brand.localeCompare(b.brand) || a.id.localeCompare(b.id));

	return {
		ds,
		inventoryPenCount: invPens.length,
		tabletsMissingExactReleaseDate,
		tabletsWithReleaseYearDrift,
		lowDensityTablets,
		inventoryTabletCount: invTablets.length,
		issues: allIssues,
		nonMonotonicSessions: findNonMonotonicSessions(ds.pressureResponse),
		missingLowEndPens: findMissingLowEnd(ds.pressureResponse),
		singleSessionPens: findSingleSessionPens(ds.pressureResponse),
		staleMeasurements: findStaleMeasurements(ds.pressureResponse),
		remeasureRecommendations: findRecommendedForRemeasurement(ds.pressureResponse),
		iafNotMeasured,
		maxNotMeasured,
		iafStale,
		iafTooFew,
		maxStale,
		tabletCompletion: computeFieldCompletion(ds.tablets, CORE_TABLET_FIELDS),
		displayCompletion: computeFieldCompletion(displayTablets, DISPLAY_FIELDS),
		displayTabletCount: displayTablets.length,
		standaloneCompletion: computeFieldCompletion(standaloneTablets, STANDALONE_FIELDS),
		standaloneTabletCount: standaloneTablets.length,
		penCompletion: computeFieldCompletion(ds.pens, PEN_FIELDS),
		driverCompletion: computeFieldCompletion(ds.drivers, DRIVER_FIELDS),
		pressureResponseCompletion: computeFieldCompletion(
			ds.pressureResponse,
			PRESSURE_RESPONSE_FIELDS,
		),
		inventoryPenCompletion: computeFieldCompletion(invPens, INVENTORY_PEN_FIELDS),
		inventoryTabletCompletion: computeFieldCompletion(invTablets, INVENTORY_TABLET_FIELDS),
		orphanedCompat: findOrphanedCompat(ds),
		orphanedFamilies: orphFamilies,
		entityCounts: [
			{ entity: 'Tablets', count: ds.tablets.length },
			{ entity: 'Pens', count: ds.pens.length },
			{ entity: 'Pen Compat Rows', count: ds.penCompat.length },
			{ entity: 'Pen Families', count: ds.penFamilies.length },
			{ entity: 'Tablet Families', count: ds.tabletFamilies.length },
			{ entity: 'Drivers', count: ds.drivers.length },
			{ entity: 'Pressure Response Sessions', count: ds.pressureResponse.length },
			{ entity: 'Pressure Range Measurements', count: pressureRange.length },
			{ entity: 'Inventory Pens', count: invPens.length },
			{ entity: 'Inventory Tablets', count: invTablets.length },
		],
		tabletsNoCompat: wacomTablets
			.filter((t) => !ds.tabletToPens.has(t.Model.Id))
			.map((t) => ({ id: t.Model.Id, name: t.Model.Name })),
		pensNoCompat: ds.pens
			.filter((p) => !ds.penToTablets.has(p.PenId))
			.map((p) => ({ id: p.PenId, name: p.PenName })),
		includedPenMissingCompat: missing,
	};
}

export type AnalysisResult = ReturnType<typeof analyzeData>;
