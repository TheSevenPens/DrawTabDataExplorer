import { describe, expect, it } from 'vitest';
import {
	candidateBrands,
	filterCandidates,
	presenceOf,
	selectAll,
	sortCandidates,
	toggleSelected,
	type Candidate,
} from './candidates';
import { refKey } from './model';

const cands: Candidate[] = [
	{
		ref: { type: 'model', id: 'wacom.tablet.pth660' },
		brand: 'WACOM',
		releases: ['2017'],
		kindLabel: 'tablet',
		label: 'Wacom Intuos Pro 2017 Medium',
		detail: 'PTH-660',
		modelId: 'wacom.tablet.pth660',
		searchTexts: ['PTH-660'],
	},
	{
		ref: { type: 'family', id: 'wacom.tabletfamily.wacom_intuospro_2017' },
		brand: 'WACOM',
		releases: ['2017', '2017-03'],
		kindLabel: 'family · 3 tablets',
		label: 'Wacom Intuos Pro 2017 tablet series',
		searchTexts: [],
	},
	{
		ref: { type: 'model', id: 'wacom.tablet.ctl4100' },
		brand: 'WACOM',
		releases: ['2018-10'],
		kindLabel: 'tablet',
		label: 'Wacom Intuos S',
		detail: 'CTL-4100',
		modelId: 'wacom.tablet.ctl4100',
		searchTexts: ['CTL-4100'],
	},
];

const huion: Candidate = {
	ref: { type: 'model', id: 'huion.tablet.h610pro' },
	brand: 'HUION',
	releases: [],
	kindLabel: 'pen tablet',
	label: 'Huion H610 Pro',
	modelId: 'huion.tablet.h610pro',
	searchTexts: ['H610PRO'],
};

describe('filterCandidates', () => {
	const sorted = sortCandidates(cands);
	const names = (cs: Candidate[]) => cs.map((c) => c.detail ?? c.ref.type);

	it('sorts families first, then models alphabetically', () => {
		expect(names(sorted)).toEqual(['family', 'PTH-660', 'CTL-4100']);
		expect(sorted.map((c) => c.label)).toEqual([
			'Wacom Intuos Pro 2017 tablet series',
			'Wacom Intuos Pro 2017 Medium',
			'Wacom Intuos S',
		]);
	});

	it('an empty query lists everything', () => {
		expect(filterCandidates(sorted, '   ')).toHaveLength(3);
	});

	it('matches labels and ids, separator-insensitively, keeping the order', () => {
		expect(names(filterCandidates(sorted, 'intuos pro 2017'))).toEqual(['family', 'PTH-660']);
		expect(names(filterCandidates(sorted, 'pth660'))).toEqual(['PTH-660']);
		expect(names(filterCandidates(sorted, 'ctl4100'))).toEqual(['CTL-4100']);
	});

	it('narrows to the given keys (the flagged view), with or without a query', () => {
		const only = new Set([refKey(cands[0].ref), refKey(cands[1].ref)]);
		expect(names(filterCandidates(sorted, '', { only }))).toEqual(['family', 'PTH-660']);
		expect(names(filterCandidates(sorted, 'pth', { only }))).toEqual(['PTH-660']);
		expect(filterCandidates(sorted, 'ctl', { only })).toEqual([]);
		expect(filterCandidates(sorted, '', { only: new Set() })).toEqual([]);
	});
});

describe('picker filters and selection', () => {
	const all = sortCandidates([...cands, huion]);

	it('filters by brand and by kind, combined with the search', () => {
		expect(filterCandidates(all, '', { brand: 'HUION' }).map((c) => c.label)).toEqual([
			'Huion H610 Pro',
		]);
		expect(filterCandidates(all, '', { types: new Set(['family']) })).toHaveLength(1);
		expect(
			filterCandidates(all, 'intuos', { brand: 'WACOM', types: new Set(['model']) }).map(
				(c) => c.detail,
			),
		).toEqual(['PTH-660', 'CTL-4100']);
		expect(filterCandidates(all, 'intuos', { brand: 'HUION' })).toEqual([]);
	});

	it('filters by release, leaving out items with no date', () => {
		expect(filterCandidates(all, '', { since: '2018-01-01' }).map((c) => c.detail)).toEqual([
			'CTL-4100',
		]);
		expect(filterCandidates(all, '', { since: '2017-06-01' })).toHaveLength(3);
		expect(filterCandidates(all, '', { since: '2019-01-01' })).toEqual([]);
	});

	it('lists each brand present once, by display name', () => {
		const names: Record<string, string> = { WACOM: 'Wacom', HUION: 'Huion' };
		expect(candidateBrands(all, (b) => names[b])).toEqual(['HUION', 'WACOM']);
	});

	it('toggles a selection, keeping order and refusing past the limit', () => {
		let sel = toggleSelected([], 'a', 2);
		sel = toggleSelected(sel, 'b', 2);
		expect(sel).toEqual(['a', 'b']);
		expect(toggleSelected(sel, 'c', 2)).toEqual(['a', 'b']);
		expect(toggleSelected(sel, 'a', 2)).toEqual(['b']);
	});

	it('selects all shown up to the limit, skipping ones already chosen', () => {
		expect(selectAll(['b'], ['a', 'b', 'c', 'd'], 3)).toEqual(['b', 'a', 'c']);
		expect(selectAll([], ['a'], 0)).toEqual([]);
	});
});

describe('presenceOf', () => {
	const cols = [
		{
			id: 'a',
			name: 'Mediums',
			refs: [{ ref: { type: 'model' as const, id: 'wacom.tablet.pth660' } }],
			models: [{ id: 'wacom.tablet.pth660' }],
		},
		{
			id: 'b',
			name: 'Intuos Pro 2017',
			refs: [{ ref: { type: 'family' as const, id: 'wacom.tabletfamily.wacom_intuospro_2017' } }],
			models: [{ id: 'wacom.tablet.pth660' }],
		},
	];
	const id = (m: { id: string }) => m.id;

	it('names direct columns and columns that reach the model another way', () => {
		expect(presenceOf(cands[0], cols as never, id)).toBe(
			'in Mediums, and in Intuos Pro 2017 via another member',
		);
		expect(presenceOf(cands[1], cols as never, id)).toBe('in Intuos Pro 2017');
		expect(presenceOf(cands[2], cols as never, id)).toBe('');
	});
});
