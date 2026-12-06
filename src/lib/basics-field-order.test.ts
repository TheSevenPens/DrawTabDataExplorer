import { describe, expect, it } from 'vitest';
import { TABLET_FIELDS } from '$data/lib/entities/tablet-fields.js';
import { PEN_FIELDS } from '$data/lib/entities/pen-fields.js';
import { PEN_FAMILY_FIELDS } from '$data/lib/entities/pen-family-fields.js';
import {
	orderFields,
	PEN_FAMILY_ORDER,
	PEN_MODEL_ORDER,
	TABLET_MODEL_ORDER,
} from './basics-field-order';

const keys = (fs: { key: string }[]) => fs.map((f) => f.key);

describe('orderFields', () => {
	it('puts named keys first in order and keeps the rest after, as they were', () => {
		const fs = ['a', 'b', 'c', 'd'].map((key) => ({ key }));
		expect(keys(orderFields(fs, ['c', 'a']))).toEqual(['c', 'a', 'b', 'd']);
	});

	it('names only real Model fields, and every one of them', () => {
		for (const [fields, order] of [
			[TABLET_FIELDS, TABLET_MODEL_ORDER],
			[PEN_FIELDS, PEN_MODEL_ORDER],
			[PEN_FAMILY_FIELDS, PEN_FAMILY_ORDER],
		] as const) {
			const model = keys(
				(fields as readonly { key: string; group: string }[]).filter(
					(f) => f.group === 'Model' || f.group === 'Pen Family',
				),
			);
			expect([...order].sort()).toEqual([...model].sort());
		}
	});

	it('gives the two pages the same order for the fields they share', () => {
		const shared = [
			'EntityId',
			'FullName',
			'Brand',
			'UnitsInInventory',
			'Rating',
			'PriceUSD',
			'LinkCount',
		];
		const at = (order: readonly string[]) => shared.map((k) => order.indexOf(k));
		const sorted = (xs: number[]) => xs.every((x, i) => i === 0 || xs[i - 1] < x);
		expect(sorted(at(TABLET_MODEL_ORDER))).toBe(true);
		expect(sorted(at(PEN_MODEL_ORDER))).toBe(true);
	});
});
