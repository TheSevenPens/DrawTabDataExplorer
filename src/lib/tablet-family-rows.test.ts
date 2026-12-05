import { describe, expect, it } from 'vitest';
import type { TabletFamily } from '$data/lib/entities/tablet-family-fields.js';
import { buildTabletFamilyRows } from './tablet-family-rows.js';

const fam = (EntityId: string) =>
	({ EntityId, Brand: 'WACOM', FamilyName: EntityId }) as TabletFamily;
const tab = (EntityId: string, Family: string, Type: string, ReleaseYear?: string) =>
	({ Meta: { EntityId }, Model: { Family, Type, ReleaseYear } }) as never;

describe('buildTabletFamilyRows', () => {
	const families = [fam('f1'), fam('f2'), fam('f3')];
	const tablets = [
		tab('t1', 'f1', 'PENTABLET', '2019'),
		tab('t2', 'f1', 'PENTABLET', '2017'),
		tab('t3', 'f2', 'PENTABLET', '2020'),
		tab('t4', 'f2', 'PENDISPLAY'),
	];
	const rows = buildTabletFamilyRows(families, tablets, [
		{ TabletEntityId: 't1' },
		{ TabletEntityId: 't1' },
		{ TabletEntityId: 't3' },
		{ TabletEntityId: 'unknown' },
	]);
	const byId = new Map(rows.map((r) => [r.EntityId, r]));

	it('counts tablets and takes the earliest known year', () => {
		expect(byId.get('f1')).toMatchObject({ _tabletCount: 2, _earliestYear: '2017' });
		expect(byId.get('f2')).toMatchObject({ _tabletCount: 2, _earliestYear: '2020' });
	});

	it('shows a type only when every tablet agrees', () => {
		expect(byId.get('f1')!._tabletType).toBe('PENTABLET');
		expect(byId.get('f2')!._tabletType).toBe('');
	});

	it('counts inventory units through their tablet', () => {
		expect(byId.get('f1')!._inventoryCount).toBe(2);
		expect(byId.get('f2')!._inventoryCount).toBe(1);
	});

	it('gives an empty family zeros and blanks, in input order', () => {
		expect(rows.map((r) => r.EntityId)).toEqual(['f1', 'f2', 'f3']);
		expect(byId.get('f3')).toMatchObject({
			_tabletCount: 0,
			_tabletType: '',
			_inventoryCount: 0,
			_earliestYear: '',
		});
	});
});
