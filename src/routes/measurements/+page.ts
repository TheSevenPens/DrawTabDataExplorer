import { buildPenNameMap } from '$lib/pen-helpers.js';
import { buildTabletNameMap } from '$lib/tablet-helpers.js';

export async function load({ parent }) {
	const { ds } = await parent();
	const [sessions, ranges, pens, tablets, inventoryPens, inventoryTablets] = await Promise.all([
		ds.PressureResponse.toArray(),
		ds.PressureRange.toArray(),
		ds.Pens.toArray(),
		ds.Tablets.toArray(),
		ds.InventoryPens.toArray(),
		ds.InventoryTablets.toArray(),
	]);
	return {
		sessions,
		ranges,
		pens,
		inventoryPens,
		penNames: buildPenNameMap(pens),
		tabletNames: buildTabletNameMap(tablets),
		penUnitIds: new Map(inventoryPens.map((u) => [u.InventoryId, u._id])),
		tabletUnitIds: new Map(inventoryTablets.map((u) => [u.InventoryId, u._id])),
	};
}
