import { describe, expect, it } from 'vitest';
import { TABLET_FIELDS } from '$data/lib/entities/tablet-fields.js';
import { PEN_FIELDS } from '$data/lib/entities/pen-fields.js';
import { INVENTORY_TABLET_FIELDS } from '$data/lib/entities/inventory-tablet-fields.js';
import { TABLET_FAMILY_FIELDS } from '$data/lib/entities/tablet-family-fields.js';
import { PEN_FAMILY_FIELDS } from '$data/lib/entities/pen-family-fields.js';
import { getFieldDef, getOperatorsForField } from '@thesevenpens/queriton';
import {
	applyFilterPreset,
	INVENTORY_TABLET_FILTER_PRESETS,
	isPresetApplied,
	PEN_FAMILY_FILTER_PRESETS,
	PEN_FILTER_PRESETS,
	TABLET_FAMILY_FILTER_PRESETS,
	TABLET_FILTER_PRESETS,
	type FilterPreset,
} from './filter-presets.js';

const inInventory = TABLET_FILTER_PRESETS.find((p) => p.id === 'in-inventory')!;
const last6 = TABLET_FILTER_PRESETS.find((p) => p.id === 'released-6-months')!;

describe('applyFilterPreset', () => {
	it('appends the preset filters after the existing ones', () => {
		const current = [{ field: 'Brand', operator: '==', value: 'WACOM' }];
		expect(applyFilterPreset(current, inInventory)).toEqual([
			{ field: 'Brand', operator: '==', value: 'WACOM' },
			{ field: 'UnitsInInventory', operator: '>', value: '0' },
		]);
	});

	it('is a no-op when the preset is already applied', () => {
		const once = applyFilterPreset([], last6);
		expect(applyFilterPreset(once, last6)).toEqual(once);
	});

	it('re-enables a disabled copy instead of adding a duplicate', () => {
		const current = [{ field: 'UnitsInInventory', operator: '>', value: '0', disabled: true }];
		expect(applyFilterPreset(current, inInventory)).toEqual([
			{ field: 'UnitsInInventory', operator: '>', value: '0', disabled: false },
		]);
	});

	it('does not mutate the input', () => {
		const current = [{ field: 'UnitsInInventory', operator: '>', value: '0', disabled: true }];
		applyFilterPreset(current, inInventory);
		expect(current[0]!.disabled).toBe(true);
	});

	it('adds every filter of a multi-filter preset', () => {
		const both: FilterPreset = {
			id: 'x',
			label: 'x',
			filters: [...inInventory.filters, ...last6.filters],
		};
		expect(applyFilterPreset([], both)).toHaveLength(2);
	});
});

describe('isPresetApplied', () => {
	it('is true only when every preset filter is present and enabled', () => {
		expect(isPresetApplied([], inInventory)).toBe(false);
		expect(isPresetApplied(applyFilterPreset([], inInventory), inInventory)).toBe(true);
		expect(
			isPresetApplied(
				[{ field: 'UnitsInInventory', operator: '>', value: '0', disabled: true }],
				inInventory,
			),
		).toBe(false);
	});
});

// A preset naming a field or operator the page doesn't offer would add a pill
// that silently matches nothing.
describe.each([
	['tablet', TABLET_FILTER_PRESETS, TABLET_FIELDS],
	['pen', PEN_FILTER_PRESETS, PEN_FIELDS],
	['tablet inventory', INVENTORY_TABLET_FILTER_PRESETS, INVENTORY_TABLET_FIELDS],
	['tablet family', TABLET_FAMILY_FILTER_PRESETS, TABLET_FAMILY_FIELDS],
	['pen family', PEN_FAMILY_FILTER_PRESETS, PEN_FAMILY_FIELDS],
] as const)('%s presets', (_kind, presets, fields) => {
	it('use real fields with operators those fields support', () => {
		for (const preset of presets) {
			for (const f of preset.filters) {
				const def = getFieldDef(f.field, fields as never);
				expect(def, `${preset.id}: ${f.field}`).toBeDefined();
				const ops = getOperatorsForField(def!).map((o) => o.value);
				expect(ops, `${preset.id}: ${f.operator}`).toContain(f.operator);
			}
		}
	});

	it('have unique ids', () => {
		const ids = presets.map((p) => p.id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});
