import { describe, expect, it } from 'vitest';
import { filterCandidates, presenceOf, sortCandidates, type Candidate } from './candidates';
import { refKey } from './model';

const cands: Candidate[] = [
	{
		ref: { type: 'model', id: 'wacom.tablet.pth660' },
		kindLabel: 'tablet',
		label: 'Wacom Intuos Pro 2017 Medium',
		detail: 'PTH-660',
		modelId: 'wacom.tablet.pth660',
		searchTexts: ['PTH-660'],
	},
	{
		ref: { type: 'family', id: 'wacom.tabletfamily.wacom_intuospro_2017' },
		kindLabel: 'family · 3 tablets',
		label: 'Wacom Intuos Pro 2017 tablet series',
		searchTexts: [],
	},
	{
		ref: { type: 'model', id: 'wacom.tablet.ctl4100' },
		kindLabel: 'tablet',
		label: 'Wacom Intuos S',
		detail: 'CTL-4100',
		modelId: 'wacom.tablet.ctl4100',
		searchTexts: ['CTL-4100'],
	},
];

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
		expect(names(filterCandidates(sorted, '', only))).toEqual(['family', 'PTH-660']);
		expect(names(filterCandidates(sorted, 'pth', only))).toEqual(['PTH-660']);
		expect(filterCandidates(sorted, 'ctl', only)).toEqual([]);
		expect(filterCandidates(sorted, '', new Set())).toEqual([]);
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
