import { describe, it, expect } from 'vitest';
import type { AnyFieldDisplayDef } from '@thesevenpens/queriton';
import { applyChoiceFilter, applyQuickFilters, applyTextSearch } from './search.js';

const field = (key: string): AnyFieldDisplayDef =>
	({
		key,
		label: key,
		type: 'string',
		group: '',
		getValue: (r: unknown) => String((r as Record<string, unknown>)[key] ?? ''),
	}) as unknown as AnyFieldDisplayDef;

const rows = [
	{ Brand: 'WACOM', Name: 'Pro Pen', Units: '2' },
	{ Brand: 'HUION', Name: 'PW100', Units: '0' },
	{ Brand: 'WACOM', Name: 'Grip Pen', Units: '' },
];

describe('applyQuickFilters', () => {
	it('keeps rows matching every active filter', () => {
		expect(
			applyQuickFilters(rows, { Brand: 'WACOM' }, [field('Brand')]).map((r) => r.Name),
		).toEqual(['Pro Pen', 'Grip Pen']);
	});
	it('ignores blank-valued filters (returns all)', () => {
		expect(applyQuickFilters(rows, { Brand: '' }, [field('Brand')])).toHaveLength(3);
	});
	it('matches a list-valued field by membership, not the joined string', () => {
		const apps = [
			{ Name: 'CSP', Pricing: ['ONE_TIME', 'SUBSCRIPTION'] },
			{ Name: 'Krita', Pricing: ['FREE'] },
		];
		const pricing = { key: 'Pricing', getValue: () => 'unused' } as unknown as AnyFieldDisplayDef;
		const listValues = { Pricing: (r: (typeof apps)[number]) => r.Pricing };
		expect(
			applyQuickFilters(apps, { Pricing: 'SUBSCRIPTION' }, [pricing], listValues).map(
				(r) => r.Name,
			),
		).toEqual(['CSP']);
	});
});

describe('applyChoiceFilter', () => {
	const apps = [
		{ Name: 'Procreate', choices: ['IPAD'] },
		{ Name: 'Krita', choices: ['WINDOWS', 'LINUX'] },
	];
	it('keeps rows whose choices include the value', () => {
		expect(applyChoiceFilter(apps, 'IPAD', (r) => r.choices).map((r) => r.Name)).toEqual([
			'Procreate',
		]);
	});
	it('keeps every row when nothing is chosen', () => {
		expect(applyChoiceFilter(apps, '', (r) => r.choices)).toHaveLength(2);
	});
});

describe('applyTextSearch', () => {
	it('matches case-insensitively across the given defs', () => {
		expect(applyTextSearch(rows, 'PEN', [field('Name')]).map((r) => r.Name)).toEqual([
			'Pro Pen',
			'Grip Pen',
		]);
	});
	it('is a no-op for a blank query', () => {
		expect(applyTextSearch(rows, '   ', [field('Name')])).toHaveLength(3);
	});

	// "What you see is what you search" (#324). Without the resolver, search
	// reads only the stored value, so a column that draws something else is
	// unreachable by the text on screen.
	describe('rendered text', () => {
		// Brand stores the enum and draws the marketing spelling.
		const drawn = (row: (typeof rows)[number], f: AnyFieldDisplayDef) =>
			f.key === 'Brand' && row.Brand === 'WACOM' ? 'Wacom Co. Ltd.' : f.getValue(row);

		it('matches text the column draws but does not store', () => {
			expect(applyTextSearch(rows, 'co. ltd', [field('Brand')], drawn)).toHaveLength(2);
		});

		it('still matches the stored value the reader never sees', () => {
			expect(applyTextSearch(rows, 'WACOM', [field('Brand')], drawn)).toHaveLength(2);
		});

		it('finds nothing for that drawn text without the resolver', () => {
			expect(applyTextSearch(rows, 'co. ltd', [field('Brand')])).toHaveLength(0);
		});

		it('does not match rows whose drawn text differs', () => {
			expect(
				applyTextSearch(rows, 'co. ltd', [field('Brand')], drawn).every((r) => r.Brand === 'WACOM'),
			).toBe(true);
		});

		it('searches only the fields it is given', () => {
			expect(applyTextSearch(rows, 'PW100', [field('Brand')], drawn)).toHaveLength(0);
		});
	});
});
