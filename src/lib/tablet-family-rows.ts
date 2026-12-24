// Tablet-family list rows: each family plus the per-family columns the list
// shows (tablet count, shared type, units in inventory, earliest year).
// Shared by /tablets/families and the compare picker so a family reads the same
// in both tables.
import type { Tablet } from '$data/lib/drawtab-loader.js';
import type { TabletFamily } from '$data/lib/entities/tablet-family-fields.js';
import { sharedValue } from '$lib/shared-value.js';

export type TabletFamilyRow = TabletFamily & {
	_tabletCount: number;
	_tabletType: string;
	_inventoryCount: number;
	_earliestYear: string;
};

type TabletLike = Pick<Tablet, 'Meta' | 'Model'>;

export function buildTabletFamilyRows(
	families: TabletFamily[],
	tablets: TabletLike[],
	inventoryTablets: { TabletEntityId: string }[],
): TabletFamilyRow[] {
	// Lookup: EntityId → { count, earliestYear } and tablet EntityId → Family.
	const familyStats = new Map<string, { count: number; earliestYear: number }>();
	const familyByTabletEntityId = new Map<string, string>();
	const typesByFamily = new Map<string, string[]>();
	for (const t of tablets) {
		if (t.Model.Family) familyByTabletEntityId.set(t.Meta.EntityId, t.Model.Family);
		const fid = t.Model.Family;
		if (!fid) continue;
		typesByFamily.set(fid, [...(typesByFamily.get(fid) ?? []), t.Model.Type]);
		const year = parseInt(t.Model.ReleaseYear ?? '');
		const existing = familyStats.get(fid);
		if (!existing) {
			familyStats.set(fid, { count: 1, earliestYear: isNaN(year) ? Infinity : year });
		} else {
			existing.count++;
			if (!isNaN(year) && year < existing.earliestYear) existing.earliestYear = year;
		}
	}

	// Count physical inventory tablet units per family (unit → its tablet's Family).
	const inventoryCounts = new Map<string, number>();
	for (const inv of inventoryTablets) {
		const fid = familyByTabletEntityId.get(inv.TabletEntityId);
		if (!fid) continue;
		inventoryCounts.set(fid, (inventoryCounts.get(fid) ?? 0) + 1);
	}

	return families.map((f) => {
		const stats = familyStats.get(f.EntityId);
		return {
			...f,
			_tabletCount: stats?.count ?? 0,
			_tabletType: sharedValue(typesByFamily.get(f.EntityId) ?? []),
			_inventoryCount: inventoryCounts.get(f.EntityId) ?? 0,
			_earliestYear: stats && stats.earliestYear !== Infinity ? String(stats.earliestYear) : '',
		};
	});
}
