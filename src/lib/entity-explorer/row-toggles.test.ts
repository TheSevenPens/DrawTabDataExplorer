import { describe, expect, it } from 'vitest';
import { applyRowToggles, parseShowParams, type RowToggle } from './row-toggles.js';

type Row = { id: string; units: number; flagged: boolean };
const rows: Row[] = [
	{ id: 'a', units: 0, flagged: false },
	{ id: 'b', units: 2, flagged: false },
	{ id: 'c', units: 1, flagged: true },
	{ id: 'd', units: 0, flagged: true },
];
const toggles: RowToggle<Row>[] = [
	{ id: 'inventory', label: 'In inventory', matches: (r) => r.units > 0 },
	{ id: 'flagged', label: 'Flagged', matches: (r) => r.flagged },
];
const ids = (rs: Row[]) => rs.map((r) => r.id);

describe('applyRowToggles', () => {
	it('returns the rows unchanged when nothing is on', () => {
		expect(applyRowToggles(rows, toggles, new Set())).toBe(rows);
	});

	it('narrows to rows matching one active toggle', () => {
		expect(ids(applyRowToggles(rows, toggles, new Set(['inventory'])))).toEqual(['b', 'c']);
		expect(ids(applyRowToggles(rows, toggles, new Set(['flagged'])))).toEqual(['c', 'd']);
	});

	it('requires every active toggle (AND)', () => {
		expect(ids(applyRowToggles(rows, toggles, new Set(['inventory', 'flagged'])))).toEqual(['c']);
	});

	it('ignores active ids with no matching toggle', () => {
		expect(applyRowToggles(rows, toggles, new Set(['gone']))).toBe(rows);
	});
});

describe('parseShowParams', () => {
	const p = (q: string) => parseShowParams(new URLSearchParams(q), toggles);

	it('reads one, comma-separated or repeated show params', () => {
		expect([...p('show=flagged')]).toEqual(['flagged']);
		expect([...p('show=inventory,flagged')]).toEqual(['inventory', 'flagged']);
		expect([...p('show=inventory&show=flagged')]).toEqual(['inventory', 'flagged']);
	});

	it('drops ids the page has no toggle for', () => {
		expect([...p('show=gone,flagged')]).toEqual(['flagged']);
		expect(p('').size).toBe(0);
	});
});
