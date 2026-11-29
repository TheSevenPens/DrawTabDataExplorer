import type { Pen } from '$data/lib/drawtab-loader.js';
import { penFullName, penIdRedundantInName } from '$data/lib/entities/pen-fields.js';
import { yearNum } from '$lib/year.js';
export { penFullName, penBrandAndName, penNameAndId } from '$data/lib/entities/pen-fields.js';

export function buildPenNameMap(pens: Pen[]): Map<string, string> {
	return new Map(pens.map((p) => [p.EntityId, penFullName(p)]));
}

export function formatPenIds(ids: string[], penNameMap: Map<string, string>): string {
	return ids.map((id) => penNameMap.get(id) ?? id).join(', ');
}

export function comparePenByYearDesc(a: Pen, b: Pen): number {
	return yearNum(b.ReleaseYear) - yearNum(a.ReleaseYear);
}

/** "Pro Pen 2 KP-504E": a pen's name and model ID without parentheses (the
 * IAF/MAX chart subtitles put the unit count in parentheses after it). */
export function penModelLabel(pen: Pick<Pen, 'PenName' | 'PenId'>): string {
	return penIdRedundantInName(pen) ? pen.PenName : `${pen.PenName} ${pen.PenId}`;
}

/** "Pro Pen 2 KP-504E (8 units), Pro Pen 3D KP-505 (2 units)": which pen
 * models a set of resolved units comes from, with the units per model. */
export function modelsWithUnitCounts(
	units: readonly { penEntityId: string; inventoryId: string }[],
	labelOf: (penEntityId: string) => string,
): string {
	const byModel = new Map<string, Set<string>>();
	for (const u of units) {
		const set = byModel.get(u.penEntityId) ?? new Set<string>();
		set.add(u.inventoryId);
		byModel.set(u.penEntityId, set);
	}
	return [...byModel.entries()]
		.map(([id, set]) => ({ label: labelOf(id), n: set.size }))
		.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
		.map(({ label, n }) => `${label} (${n} ${n === 1 ? 'unit' : 'units'})`)
		.join(', ');
}
