// Agent note: canonical /entity/[entityId] loader — prerendered via +page.server.ts entries(). No onMount data fetch.
// Universal entity detail loader.
// Parses the EntityId, determines the entity type from the second dot-segment,
// and fetches the appropriate data via DrawTabDataSet. The page component
// renders the right detail view based on `entityType` — no redirect, URL
// stays at /entity/[entityId].
// prerender = true and the entries() list live in +page.server.ts — see the
// comment there for why the path list can't be built from this module.

import { error } from '@sveltejs/kit';
import { sessionEntityId } from '$data/lib/pressure/session-id.js';
import {
	buildDriverIndex,
	LAST_SUPPORTED_DRIVER_FIELDS,
	resolveDriver,
} from '$data/lib/driver-lookup.js';
import { buildInventoryDefects } from '$data/lib/pressure/defects.js';
import { buildTabletNameAndIdMap } from '$lib/tablet-helpers.js';
import { recsFor, type DeviceRecs } from '$lib/recommendation-view.js';
import { penRangeSummary } from '$lib/pressure/range-summary.js';
import { penFullName } from '$lib/pen-helpers.js';
import { softwareBuiltOn, softwareForTablet } from '$data/lib/software/software-helpers.js';

/** Count assigned (non-UNASSIGNED) inventory records per entity id, so the
 * compat tables can show "how many of this model you own". */
function countByEntity<T extends { InventoryId?: string }>(
	records: readonly T[],
	getId: (r: T) => string | undefined,
): Map<string, number> {
	const counts = new Map<string, number>();
	for (const r of records) {
		if (r.InventoryId === 'UNASSIGNED') continue;
		const id = getId(r);
		if (!id) continue;
		counts.set(id, (counts.get(id) ?? 0) + 1);
	}
	return counts;
}

/** Ratings, notes, lists and prices for one tablet or pen. */
async function loadRecs(
	ds: {
		Ratings: { toArray(): Promise<DeviceRecs['ratings']> };
		RecommendationNotes: { toArray(): Promise<DeviceRecs['notes']> };
		RecommendationLists: { toArray(): Promise<DeviceRecs['lists']> };
		Prices: { toArray(): Promise<DeviceRecs['prices']> };
	},
	entityId: string,
): Promise<DeviceRecs> {
	const [ratings, notes, lists, prices] = await Promise.all([
		ds.Ratings.toArray(),
		ds.RecommendationNotes.toArray(),
		ds.RecommendationLists.toArray(),
		ds.Prices.toArray(),
	]);
	return recsFor(entityId, { ratings, notes, lists, prices });
}

export async function load({ params, parent }) {
	const entityId = decodeURIComponent(params.entityId);
	const parts = entityId.split('.');
	const entityType = parts.length === 1 ? 'brand' : parts[1];

	const { ds } = await parent();

	switch (entityType) {
		case 'tablet': {
			const tablet = await ds.Tablets.find((t) => t.Meta.EntityId === entityId);
			if (!tablet) error(404, 'Tablet not found');
			const [
				allTablets,
				allPens,
				compatiblePens,
				family,
				isoSizes,
				allInventoryTablets,
				allInventoryPens,
			] = await Promise.all([
				ds.Tablets.toArray(),
				ds.Pens.toArray(),
				tablet.getCompatiblePens(),
				tablet.getFamily(),
				ds.getISOPaperSizes(),
				ds.InventoryTablets.toArray(),
				ds.InventoryPens.toArray(),
			]);
			// Last-supported-driver strings link to their Driver when one matches
			// (#307). Drivers load only for tablets that name one.
			const namesDriver = LAST_SUPPORTED_DRIVER_FIELDS.some(({ field }) => tablet.Model[field]);
			const driverIndex = namesDriver ? buildDriverIndex(await ds.Drivers.toArray()) : undefined;
			const lastDriverIds: Record<string, string> = {};
			for (const { field, platform } of LAST_SUPPORTED_DRIVER_FIELDS) {
				const version = tablet.Model[field];
				const id =
					driverIndex &&
					version &&
					resolveDriver(driverIndex, tablet.Model.Brand, platform, version);
				if (id) lastDriverIds[field] = id;
			}
			const inventoryUnits = allInventoryTablets.filter((u) => u.TabletEntityId === entityId);
			// How many of each compatible pen model are in the inventory.
			const inventoryPenCounts = countByEntity(allInventoryPens, (p) => p.PenEntityId);
			// Basics "Included Pen" section: each included pen that resolves, with
			// its IAF / MAX summary (same numbers as the pen's own Basics).
			const includedIds = (tablet.Model.IncludedPen ?? []).map((id) => id.toLowerCase());
			const includedPensFound = allPens.filter((p) =>
				includedIds.includes(p.EntityId.toLowerCase()),
			);
			// IAF / MAX per pen (the pen page's own numbers), for the Included Pen
			// section and the Pens tab. Pressure data loads only if there are pens.
			const rangePens = [...includedPensFound, ...compatiblePens];
			const penRanges: Record<string, ReturnType<typeof penRangeSummary>> = {};
			if (rangePens.length > 0) {
				const [allPressure, allRange] = await Promise.all([
					ds.PressureResponse.toArray(),
					ds.PressureRange.toArray(),
				]);
				const defects = buildInventoryDefects(allInventoryPens);
				for (const p of rangePens) {
					penRanges[p.EntityId] ??= penRangeSummary(p.EntityId, allPressure, allRange, defects);
				}
			}
			const includedPens = includedIds
				.map((id) => includedPensFound.find((p) => p.EntityId.toLowerCase() === id))
				.filter((p) => p !== undefined)
				.map((p) => ({
					entityId: p.EntityId,
					label: penFullName(p),
					...penRanges[p.EntityId],
				}));
			return {
				entityType,
				tablet,
				includedPens,
				penRanges,
				allTablets,
				allPens,
				compatiblePens,
				isoSizes,
				family,
				inventoryUnits,
				inventoryPenCounts,
				lastDriverIds,
				software: softwareForTablet(await ds.Software.toArray(), entityId),
				recs: await loadRecs(ds, entityId),
			};
		}

		case 'pen': {
			const pen = await ds.Pens.find((p) => p.EntityId === entityId);
			if (!pen) error(404, 'Pen not found');
			const [
				compatibleTablets,
				allTablets,
				allPressure,
				allInventory,
				allRange,
				allInventoryTablets,
			] = await Promise.all([
				pen.getCompatibleTablets(),
				ds.Tablets.toArray(),
				ds.PressureResponse.toArray(),
				ds.InventoryPens.toArray(),
				ds.PressureRange.toArray(),
				ds.InventoryTablets.toArray(),
			]);
			const includedWithTablets = allTablets.filter((t) =>
				(t.Model.IncludedPen ?? []).some((p) => p === entityId),
			);
			const pressureSessions = allPressure.filter((s) => s.PenEntityId === entityId);
			const defectsByInventoryId = buildInventoryDefects(allInventory);
			const inventoryUnits = allInventory.filter((u) => u.PenEntityId === entityId);
			const iafMeasurements = allRange.filter(
				(m) => m.Metric === 'IAF' && m.PenEntityId === entityId,
			);
			const maxMeasurements = allRange.filter(
				(m) => m.Metric === 'MAX' && m.PenEntityId === entityId,
			);
			// How many of each compatible tablet model are in the inventory.
			const inventoryTabletCounts = countByEntity(allInventoryTablets, (t) => t.TabletEntityId);
			return {
				entityType,
				pen,
				compatibleTablets,
				includedWithTablets,
				allTablets,
				pressureSessions,
				defectsByInventoryId,
				inventoryUnits,
				iafMeasurements,
				maxMeasurements,
				inventoryTabletCounts,
				recs: await loadRecs(ds, entityId),
			};
		}

		case 'software': {
			const all = await ds.Software.toArray();
			const software = all.find((s) => s.EntityId === entityId);
			if (!software) error(404, 'Software not found');
			const builtOnThis = softwareBuiltOn(all, entityId).sort((a, b) =>
				a.Name.localeCompare(b.Name),
			);
			const nameById = Object.fromEntries(all.map((s) => [s.EntityId, s.Name]));
			return { entityType, software, builtOnThis, nameById };
		}

		case 'driver': {
			const driver = await ds.Drivers.find((d) => d.EntityId === entityId);
			if (!driver) error(404, 'Driver not found');
			return { entityType, driver };
		}

		case 'penfamily': {
			const family = await ds.PenFamilies.find((f) => f.EntityId === entityId);
			if (!family) error(404, 'Pen family not found');
			const [memberPensUnsorted, allTablets, allPressure, allInventory, allRange] =
				await Promise.all([
					family.getPens(),
					ds.Tablets.toArray(),
					ds.PressureResponse.toArray(),
					ds.InventoryPens.toArray(),
					ds.PressureRange.toArray(),
				]);
			const memberPens = [...memberPensUnsorted].sort((a, b) => a.PenId.localeCompare(b.PenId));
			const memberPenIds = new Set(memberPens.map((p) => p.EntityId));
			const pressureSessions = allPressure.filter((s) => memberPenIds.has(s.PenEntityId));
			const defectsByInventoryId = buildInventoryDefects(allInventory);
			const iafMeasurements = allRange.filter(
				(m) => m.Metric === 'IAF' && memberPenIds.has(m.PenEntityId),
			);
			const maxMeasurements = allRange.filter(
				(m) => m.Metric === 'MAX' && memberPenIds.has(m.PenEntityId),
			);
			// How many of each member pen model are in the inventory.
			const inventoryPenCounts = countByEntity(allInventory, (p) => p.PenEntityId);
			// The family's own units, for its Inventory tab.
			const inventoryUnits = allInventory
				.filter((u) => memberPenIds.has(u.PenEntityId))
				.sort((a, b) => a.InventoryId.localeCompare(b.InventoryId, undefined, { numeric: true }));
			return {
				entityType,
				family,
				inventoryUnits,
				memberPens,
				pressureSessions,
				defectsByInventoryId,
				iafMeasurements,
				maxMeasurements,
				inventoryPenCounts,
				tabletNameById: buildTabletNameAndIdMap(allTablets),
			};
		}

		case 'tabletfamily': {
			const family = await ds.TabletFamilies.find((f) => f.EntityId === entityId);
			if (!family) error(404, 'Tablet family not found');
			const [familyTablets, allTablets, isoSizes] = await Promise.all([
				family.getTablets(),
				ds.Tablets.toArray(),
				ds.getISOPaperSizes(),
			]);
			return { entityType, family, familyTablets, allTablets, isoSizes };
		}

		case 'session': {
			const session = await ds.PressureResponse.find((s) => sessionEntityId(s) === entityId);
			if (!session) error(404, 'Pressure-response session not found');
			const [pen, tablet, allInventory] = await Promise.all([
				session.getPen(),
				session.getTablet(),
				ds.InventoryPens.toArray(),
			]);
			const defectsByInventoryId = buildInventoryDefects(allInventory);
			const defectInfo = defectsByInventoryId.get(session.InventoryId) ?? null;
			return { entityType, session, pen, tablet, defectInfo };
		}

		case 'brand': {
			const brand = await ds.Brands.find((b) => b.EntityId === entityId);
			if (!brand) error(404, 'Brand not found');
			const [tablets, pens] = await Promise.all([brand.getTablets(), brand.getPens()]);
			return { entityType, brand, tablets, pens };
		}

		default:
			error(404, `Unknown entity type: ${entityType}`);
	}
}
