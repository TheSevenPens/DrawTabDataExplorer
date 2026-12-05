import type { TabletFamily } from '$data/lib/entities/tablet-family-fields.js';
import { buildTabletFamilyRows } from '$lib/tablet-family-rows.js';

export const prerender = true;

export async function load({ parent }) {
	const { ds } = await parent();
	const [tablets, pens, families, invTablets] = await Promise.all([
		ds.Tablets.toArray(),
		ds.Pens.toArray(),
		ds.TabletFamilies.toArray() as Promise<TabletFamily[]>,
		ds.InventoryTablets.toArray(),
	]);
	return { tablets, pens, families: buildTabletFamilyRows(families, tablets, invTablets) };
}
