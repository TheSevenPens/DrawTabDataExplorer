import { buildPenNameMap } from '$lib/pen-helpers.js';

export async function load({ parent }) {
	const { ds } = await parent();
	const [pens, families, inventoryPens] = await Promise.all([
		ds.Pens.toArray(),
		ds.PenFamilies.toArray(),
		ds.InventoryPens.toArray(),
	]);
	const familyNames: Record<string, string> = {};
	for (const f of families) familyNames[f.EntityId] = f.FamilyName;
	return { pens, families, inventoryPens, familyNames, penNameMap: buildPenNameMap(pens) };
}
