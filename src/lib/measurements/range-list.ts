// The IAF and MAX lists on /data/measurements: every PressureRange reading of
// one metric, shown as a normal toolbar + table. The metric is fixed per
// list, so its column is dropped and the value column is named after it.
import { base } from '$app/paths';
import { brandName } from '$data/lib/drawtab-loader.js';
import {
	PRESSURE_RANGE_FIELDS,
	type PressureRange,
} from '$data/lib/entities/pressure-range-fields.js';
import type { FieldDisplayDef, Step } from '@thesevenpens/queriton';

export type RangeMetric = 'IAF' | 'MAX';

/** Labels that read better in a list than the field-def defaults. */
const LABELS: Record<string, string> = {
	PenInventoryId: 'Pen Unit',
	TabletEntityId: 'Tablet',
	TabletInventoryId: 'Tablet Unit',
};

export function rangeFields(metric: RangeMetric): FieldDisplayDef<PressureRange>[] {
	return PRESSURE_RANGE_FIELDS.filter((f) => f.key !== 'Metric').map((f) => {
		if (f.key === 'Value') return { ...f, label: `${metric} (gf)` };
		// Stored as the brand code; drawn (and searched) as the brand name.
		if (f.key === 'Brand')
			return { ...f, getDisplayValue: (m: PressureRange) => brandName(m.Brand) };
		const label = LABELS[f.key];
		return label ? { ...f, label } : f;
	});
}

export const RANGE_DEFAULT_COLUMNS = [
	'Brand',
	'PenEntityId',
	'PenInventoryId',
	'Value',
	'Date',
	'TabletEntityId',
	'OS',
];

export const RANGE_DEFAULT_VIEW: Step[] = [
	{ kind: 'select', fields: RANGE_DEFAULT_COLUMNS },
	{ kind: 'sort', field: 'Date', direction: 'desc' },
];

export function rowsForMetric<T extends PressureRange>(rows: T[], metric: RangeMetric): T[] {
	return rows.filter((r) => r.Metric === metric);
}

type CellLink = { label: string; href: string };

/** Pen and tablet columns link to the model; unit columns link to the
 *  inventory unit (looked up by InventoryId → the unit's `_id`). */
export function rangeCellLinks(maps: {
	penNames: ReadonlyMap<string, string>;
	tabletNames: ReadonlyMap<string, string>;
	penUnitIds: ReadonlyMap<string, string>;
	tabletUnitIds: ReadonlyMap<string, string>;
}): Record<string, (item: PressureRange) => CellLink[]> {
	const unit = (kind: string, ids: ReadonlyMap<string, string>, inv: string | undefined) => {
		if (!inv) return [];
		// Every reading names a real unit (data-quality checks it); an
		// unknown one still shows its id, linking to the unit list.
		const id = ids.get(inv);
		const href = id ? `${base}/${kind}/${encodeURIComponent(id)}` : `${base}/${kind}`;
		return [{ label: inv, href }];
	};
	return {
		PenEntityId: (m) => [
			{
				label: maps.penNames.get(m.PenEntityId) ?? m.PenEntityId,
				href: `${base}/entity/${encodeURIComponent(m.PenEntityId)}`,
			},
		],
		TabletEntityId: (m) =>
			m.TabletEntityId
				? [
						{
							label: maps.tabletNames.get(m.TabletEntityId) ?? m.TabletEntityId,
							href: `${base}/entity/${encodeURIComponent(m.TabletEntityId)}`,
						},
					]
				: [],
		PenInventoryId: (m) => unit('pens/inventory', maps.penUnitIds, m.PenInventoryId),
		TabletInventoryId: (m) => unit('tablets/inventory', maps.tabletUnitIds, m.TabletInventoryId),
	};
}
