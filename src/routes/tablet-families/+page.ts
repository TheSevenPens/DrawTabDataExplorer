import type { TabletFamily } from '$data/lib/entities/tablet-family-fields.js';
import { buildTabletFamilyRows } from '$lib/tablet-family-rows.js';

export async function load({ parent }) {
	const { ds } = await parent();
	const [families, tablets, invTablets] = await Promise.all([
		ds.TabletFamilies.toArray() as Promise<TabletFamily[]>,
		ds.Tablets.toArray(),
		ds.InventoryTablets.toArray(),
	]);
	return { data: buildTabletFamilyRows(families, tablets, invTablets) };
}
