import { buildInventoryDefects } from '$data/lib/pressure/defects.js';
import { penRangeSummary } from '$lib/pressure/range-summary.js';

export const prerender = true;

export async function load({ parent }) {
	const { ds } = await parent();
	const [allTablets, allPens, tabletFamilies, allPressure, allRange, allInventoryPens] =
		await Promise.all([
			ds.Tablets.toArray(),
			ds.Pens.toArray(),
			ds.TabletFamilies.toArray(),
			ds.PressureResponse.toArray(),
			ds.PressureRange.toArray(),
			ds.InventoryPens.toArray(),
		]);
	// IAF / MAX per included pen, for the Pens tab — the same numbers as the
	// tablet page's Included Pen section and the pen's own Basics.
	const included = new Set(
		allTablets.flatMap((t) => (t.Model.IncludedPen ?? []).map((id) => id.toLowerCase())),
	);
	const defects = buildInventoryDefects(allInventoryPens);
	const penRanges: Record<string, ReturnType<typeof penRangeSummary>> = {};
	for (const p of allPens) {
		if (included.has(p.EntityId.toLowerCase()))
			penRanges[p.EntityId.toLowerCase()] = penRangeSummary(
				p.EntityId,
				allPressure,
				allRange,
				defects,
			);
	}
	return { allTablets, allPens, tabletFamilies, penRanges };
}
