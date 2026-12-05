import { describe, expect, it } from 'vitest';
import {
	MAX_COLUMNS,
	addRef,
	addRefs,
	emptyComparison,
	moveColumn,
	parseComparison,
	removeColumn,
	toggleExcluded,
	type MemberRef,
} from './model';

const model = (id: string): MemberRef => ({ type: 'model', id });
const family = (id: string): MemberRef => ({ type: 'family', id });

describe('comparison operations', () => {
	it('adds each ref as its own column, lowercased, up to MAX_COLUMNS', () => {
		const refs = Array.from({ length: MAX_COLUMNS + 2 }, (_, i) => model(`WACOM.TABLET.T${i}`));
		const c = addRefs(emptyComparison('tablets'), refs);
		expect(c.columns).toHaveLength(MAX_COLUMNS);
		expect(c.columns[0].refs).toEqual([model('wacom.tablet.t0')]);
		expect(new Set(c.columns.map((col) => col.id)).size).toBe(MAX_COLUMNS);
	});

	it('removes a column', () => {
		let c = addRefs(emptyComparison('pens'), [model('a'), model('b')]);
		c = removeColumn(c, c.columns[0].id);
		expect(c.columns.map((col) => col.refs[0].id)).toEqual(['b']);
	});

	it('excludes and restores a family member', () => {
		let c = addRef(emptyComparison('pens'), family('wacom.penfamily.wacom_acp'));
		const id = c.columns[0].id;
		c = toggleExcluded(c, id, 'WACOM.PEN.ACP700');
		expect(c.columns[0].excluded).toEqual(['wacom.pen.acp700']);
		c = toggleExcluded(c, id, 'wacom.pen.acp700');
		expect(c.columns[0].excluded).toEqual([]);
	});
});

describe('parseComparison', () => {
	it('keeps a valid stored comparison and normalises ids', () => {
		const stored = {
			kind: 'pens',
			seq: 3,
			columns: [{ id: 'c1', refs: [{ type: 'unit', id: 'WAP.0030' }], excluded: [] }],
		};
		expect(parseComparison(stored, 'pens').columns[0].refs).toEqual([
			{ type: 'unit', id: 'wap.0030' },
		]);
	});

	it('falls back to empty on the wrong kind, junk, or malformed columns', () => {
		expect(parseComparison(null, 'pens').columns).toEqual([]);
		expect(parseComparison({ kind: 'tablets', columns: [] }, 'pens').kind).toBe('pens');
		const bad = {
			kind: 'pens',
			columns: [{ id: 'c1', refs: [{ type: 'laser', id: 'x' }] }, { nope: 1 }],
		};
		expect(parseComparison(bad, 'pens').columns).toEqual([]);
	});

	it('splits a saved group into one column per ref, dropping its name', () => {
		const saved = {
			kind: 'pens',
			seq: 4,
			columns: [
				{ id: 'c1', refs: [model('x')], excluded: [] },
				{
					id: 'c2',
					name: 'Mediums',
					refs: [family('f'), model('y')],
					excluded: ['f.member'],
				},
				{ id: 'c3', name: 'Empty group', refs: [], excluded: [] },
			],
		};
		const c = parseComparison(saved, 'pens');
		expect(c.columns).toEqual([
			{ id: 'c1', refs: [model('x')], excluded: [] },
			{ id: 'c2', refs: [family('f')], excluded: ['f.member'] },
			{ id: 'c2-1', refs: [model('y')], excluded: [] },
		]);
	});

	it('stops splitting at MAX_COLUMNS', () => {
		const saved = {
			kind: 'tablets',
			columns: [
				{
					id: 'g',
					refs: Array.from({ length: MAX_COLUMNS + 3 }, (_, i) => model(`t${i}`)),
					excluded: [],
				},
			],
		};
		expect(parseComparison(saved, 'tablets').columns).toHaveLength(MAX_COLUMNS);
	});
});

describe('a ref appears at most once', () => {
	const ids = (c: ReturnType<typeof emptyComparison>) =>
		c.columns.map((col) => col.refs.map((r) => r.id));

	it('adding something already present does nothing', () => {
		const c = addRef(emptyComparison('pens'), model('kp504e'));
		expect(addRef(c, model('KP504E'))).toBe(c);
		expect(addRefs(c, [model('kp504e'), model('kp504e')]).columns).toHaveLength(1);
	});

	it('different refs may overlap on purpose: a pen beside its own family', () => {
		const c = addRefs(emptyComparison('pens'), [model('kp504e'), family('kpgen2')]);
		expect(c.columns).toHaveLength(2);
	});

	it('loading a comparison saved with duplicates keeps the first of each', () => {
		const saved = {
			kind: 'pens',
			seq: 3,
			columns: [
				{ id: 'c1', refs: [model('a')], excluded: [] },
				{ id: 'c2', refs: [model('A'), model('b')], excluded: [] },
				{ id: 'c3', refs: [model('b')], excluded: [] },
			],
		};
		expect(ids(parseComparison(saved, 'pens'))).toEqual([['a'], ['b']]);
	});
});

describe('moveColumn', () => {
	const three = addRefs(emptyComparison('tablets'), [model('a'), model('b'), model('c')]);
	const order = (c: typeof three) => c.columns.map((col) => col.refs[0].id).join('');

	it('moves a column to a new position, shifting the rest', () => {
		expect(order(moveColumn(three, three.columns[0].id, 2))).toBe('bca');
		expect(order(moveColumn(three, three.columns[2].id, 0))).toBe('cab');
		expect(order(moveColumn(three, three.columns[1].id, 0))).toBe('bac');
	});

	it('clamps the target and ignores unknown ids', () => {
		expect(order(moveColumn(three, three.columns[0].id, 99))).toBe('bca');
		expect(order(moveColumn(three, three.columns[2].id, -5))).toBe('cab');
		expect(moveColumn(three, 'nope', 0)).toBe(three);
		expect(moveColumn(three, three.columns[1].id, 1)).toBe(three);
	});
});
