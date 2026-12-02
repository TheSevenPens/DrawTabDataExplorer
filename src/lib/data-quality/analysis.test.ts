import { describe, it, expect } from 'vitest';
import { analyzeData, type AnalysisInput } from './analysis.js';
import type { Pen, Tablet, PressureRange } from '$data/lib/drawtab-loader.js';
import type { InventoryPen } from '$data/lib/entities/inventory-pen-fields.js';

// Minimal builders — only the fields the analyzer reads. Cast through unknown
// since the full entity shapes carry many unrelated required fields.
function emptyInput(): AnalysisInput {
	return {
		brands: [],
		tablets: [],
		pens: [],
		penCompat: [],
		penFamilies: [],
		tabletFamilies: [],
		drivers: [],
		pressureResponse: [],
		pressureRange: [],
		invPens: [],
		invTablets: [],
	};
}

const pen = (over: Partial<Pen>): Pen =>
	({
		EntityId: 'wacom.pen.x',
		Brand: 'WACOM',
		PenId: 'X',
		PenName: 'Pen X',
		PenFamily: '',
		ReleaseYear: '',
		_id: 'p',
		...over,
	}) as unknown as Pen;

const tablet = (id: string): Tablet =>
	({
		Meta: { EntityId: id },
		Model: { Brand: 'WACOM', Id: 'T', Name: 'T', Type: 'PENTABLET' },
	}) as unknown as Tablet;

const meas = (over: Partial<PressureRange>): PressureRange =>
	({
		Brand: 'WACOM',
		PenEntityId: 'wacom.pen.x',
		PenInventoryId: 'WAP.A',
		Metric: 'IAF',
		Value: '3.0',
		Date: '2025-01-01',
		TabletEntityId: 'wacom.tablet.t',
		Driver: 'WACOM',
		OS: 'WINDOWS',
		Method: '',
		_id: 'm',
		...over,
	}) as unknown as PressureRange;

const invPen = (over: Partial<InventoryPen>): InventoryPen =>
	({
		InventoryId: 'WAP.A',
		PenEntityId: 'wacom.pen.x',
		Brand: 'WACOM',
		Defects: [],
		_id: 'i',
		...over,
	}) as unknown as InventoryPen;

describe('analyzeData — iafNotMeasured / maxNotMeasured', () => {
	it('lists non-defective pen units with no measurement of that metric', () => {
		const input: AnalysisInput = {
			...emptyInput(),
			pens: [pen({})],
			invPens: [
				invPen({ InventoryId: 'WAP.A', _id: 'i1' }), // IAF only
				invPen({ InventoryId: 'WAP.B', _id: 'i2' }), // MAX only
				invPen({ InventoryId: 'WAP.C', _id: 'i3' }), // nothing
				invPen({ InventoryId: 'WAP.D', _id: 'i4', Defects: [{ Kind: 'broken', Notes: '' }] }),
				invPen({ InventoryId: 'UNASSIGNED', _id: 'i5' }), // placeholder → skipped
				invPen({ InventoryId: 'UNASSIGNED', _id: 'i6' }),
			],
			pressureRange: [
				meas({ PenInventoryId: 'WAP.A', Metric: 'IAF', Value: '3.0', _id: 'm1' }),
				meas({ PenInventoryId: 'WAP.B', Metric: 'MAX', Value: '300', _id: 'm2' }),
			],
		};
		const r = analyzeData(input);
		expect(r.iafNotMeasured.map((x) => x.inventoryId)).toEqual(['WAP.B', 'WAP.C']);
		expect(r.maxNotMeasured.map((x) => x.inventoryId)).toEqual(['WAP.A', 'WAP.C']);
		expect(r.iafNotMeasured[0].penName).toBe('Pen X (X)');
	});
});

describe('analyzeData — iafStale / maxStale', () => {
	it('lists units whose latest measurement of that metric is over a year old', () => {
		const input: AnalysisInput = {
			...emptyInput(),
			now: new Date('2026-12-01'),
			pens: [pen({})],
			invPens: [
				invPen({ InventoryId: 'WAP.A', _id: 'i1' }), // old IAF, newer re-measure
				invPen({ InventoryId: 'WAP.B', _id: 'i2' }), // old IAF and old MAX
				invPen({ InventoryId: 'WAP.C', _id: 'i3' }), // never measured → not stale
				invPen({ InventoryId: 'WAP.D', _id: 'i4', Defects: [{ Kind: 'broken', Notes: '' }] }),
			],
			pressureRange: [
				meas({ PenInventoryId: 'WAP.A', Metric: 'IAF', Date: '2024-01-01', _id: 'm1' }),
				meas({ PenInventoryId: 'WAP.A', Metric: 'IAF', Date: '2026-06-01', _id: 'm2' }),
				meas({ PenInventoryId: 'WAP.B', Metric: 'IAF', Date: '2025-01-01', _id: 'm3' }),
				meas({ PenInventoryId: 'WAP.B', Metric: 'MAX', Date: '2024-12-01', _id: 'm4' }),
				meas({ PenInventoryId: 'WAP.D', Metric: 'IAF', Date: '2020-01-01', _id: 'm5' }),
			],
		};
		const r = analyzeData(input);
		expect(r.iafStale.map((x) => [x.inventoryId, x.lastDate, x.daysAgo])).toEqual([
			['WAP.B', '2025-01-01', 699],
		]);
		expect(r.maxStale.map((x) => [x.inventoryId, x.daysAgo])).toEqual([['WAP.B', 730]]);
	});
});

describe('analyzeData — iafTooFew', () => {
	it('lists units with 1–2 IAF measurements; ignores MAX, unmeasured and defective units', () => {
		const iaf = (id: string, n: number) =>
			Array.from({ length: n }, (_, i) =>
				meas({ PenInventoryId: id, Metric: 'IAF', _id: `${id}-${i}` }),
			);
		const input: AnalysisInput = {
			...emptyInput(),
			pens: [pen({})],
			invPens: [
				invPen({ InventoryId: 'WAP.A', _id: 'i1' }), // 1 IAF
				invPen({ InventoryId: 'WAP.B', _id: 'i2' }), // 2 IAF
				invPen({ InventoryId: 'WAP.C', _id: 'i3' }), // 3 IAF → ok
				invPen({ InventoryId: 'WAP.D', _id: 'i4' }), // MAX only → not listed
				invPen({ InventoryId: 'WAP.E', _id: 'i5', Defects: [{ Kind: 'broken', Notes: '' }] }),
			],
			pressureRange: [
				...iaf('WAP.A', 1),
				...iaf('WAP.B', 2),
				...iaf('WAP.C', 3),
				...iaf('WAP.E', 1),
				meas({ PenInventoryId: 'WAP.D', Metric: 'MAX', _id: 'd' }),
			],
		};
		const r = analyzeData(input);
		expect(r.iafTooFew.map((x) => [x.inventoryId, x.count])).toEqual([
			['WAP.A', 1],
			['WAP.B', 2],
		]);
	});
});

const tabletWithDate = (id: string, releaseDate: string): Tablet =>
	({
		Meta: { EntityId: `wacom.tablet.${id.toLowerCase()}` },
		Model: {
			Brand: 'WACOM',
			Id: id,
			Name: id,
			Type: 'PENTABLET',
			ReleaseYear: '2020',
			ReleaseDate: releaseDate,
		},
	}) as unknown as Tablet;

describe('analyzeData — tabletsMissingExactReleaseDate', () => {
	it('flags non-exact dates by precision and excludes exact YYYY-MM-DD', () => {
		const input: AnalysisInput = {
			...emptyInput(),
			tablets: [
				tabletWithDate('EXACT', '2023-08-10'),
				tabletWithDate('MONTH', '2007-11'),
				tabletWithDate('YEAR', '1984'),
				tabletWithDate('NONE', ''),
			],
		};
		const r = analyzeData(input);
		const byId = new Map(r.tabletsMissingExactReleaseDate.map((t) => [t.id, t]));
		expect(byId.has('EXACT')).toBe(false);
		expect(byId.get('MONTH')?.precision).toBe('month');
		expect(byId.get('YEAR')?.precision).toBe('year');
		expect(byId.get('NONE')?.precision).toBe('none');
		expect(byId.get('NONE')?.missing).toBe('missing');
		expect(r.tabletsMissingExactReleaseDate).toHaveLength(3);
	});
});

const tabletWithYears = (id: string, releaseYear: string, releaseDate: string): Tablet =>
	({
		Meta: { EntityId: `wacom.tablet.${id.toLowerCase()}` },
		Model: {
			Brand: 'WACOM',
			Id: id,
			Name: id,
			Type: 'PENTABLET',
			ReleaseYear: releaseYear,
			ReleaseDate: releaseDate,
		},
	}) as unknown as Tablet;

describe('analyzeData — tabletsWithReleaseYearDrift', () => {
	it('flags year mismatches widest-gap first, ignoring agreeing or unusable pairs', () => {
		const input: AnalysisInput = {
			...emptyInput(),
			tablets: [
				tabletWithYears('AGREE', '2023', '2023-08-10'), // same year → excluded
				tabletWithYears('AGREEYEAR', '1984', '1984'), // year-only, same → excluded
				tabletWithYears('OFFBYONE', '2012', '2011-09-13'),
				tabletWithYears('WIDE', '2004', '1997-11-01'),
				tabletWithYears('NODATE', '2020', ''), // no ReleaseDate → excluded
				tabletWithYears('NOYEAR', '', '2020-01-01'), // no ReleaseYear → excluded
			],
		};
		const r = analyzeData(input);
		expect(r.tabletsWithReleaseYearDrift.map((t) => t.id)).toEqual(['WIDE', 'OFFBYONE']);
		expect(r.tabletsWithReleaseYearDrift[0].gap).toBe(7);
		expect(r.tabletsWithReleaseYearDrift[1].gap).toBe(1);
	});
});

const tabletWithDensity = (id: string, density?: string): Tablet =>
	({
		Meta: { EntityId: `wacom.tablet.${id.toLowerCase()}` },
		Model: { Brand: 'WACOM', Id: id, Name: id, Type: 'PENTABLET' },
		Digitizer: density === undefined ? undefined : { Density: density },
	}) as unknown as Tablet;

describe('analyzeData — lowDensityTablets', () => {
	it('flags density < 20 LPmm ascending; ignores ≥ 20 and missing', () => {
		const input: AnalysisInput = {
			...emptyInput(),
			tablets: [
				tabletWithDensity('LOW1', '5.08'),
				tabletWithDensity('LOW2', '0.508'),
				tabletWithDensity('EDGE', '20'), // not < 20 → excluded
				tabletWithDensity('OK', '200'), // excluded
				tabletWithDensity('NONE'), // no density → excluded
			],
		};
		const r = analyzeData(input);
		expect(r.lowDensityTablets.map((t) => t.id)).toEqual(['LOW2', 'LOW1']);
		expect(r.lowDensityTablets[0].density).toBe('0.508');
	});
});

describe('analyzeData — duplicate inventory ids', () => {
	it('flags duplicate pen and tablet inventory ids independently, exempting UNASSIGNED', () => {
		const input: AnalysisInput = {
			...emptyInput(),
			invPens: [
				invPen({ InventoryId: 'WAP.A', _id: 'i1' }),
				invPen({ InventoryId: 'WAP.A', _id: 'i2' }), // duplicate → flagged
				invPen({ InventoryId: 'WAP.B', _id: 'i3' }), // unique
				invPen({ InventoryId: 'UNASSIGNED', _id: 'i4' }),
				invPen({ InventoryId: 'UNASSIGNED', _id: 'i5' }), // placeholder → exempt
			],
			invTablets: [
				{ InventoryId: 'WAT.A', TabletEntityId: 'wacom.tablet.a', _id: 't1' },
				{ InventoryId: 'WAT.A', TabletEntityId: 'wacom.tablet.a', _id: 't2' }, // duplicate
			] as unknown as AnalysisInput['invTablets'],
		};
		const dups = analyzeData(input).issues.filter((i) => i.issue === 'duplicate InventoryId');
		expect(dups).toHaveLength(2);
		expect(dups.some((i) => i.entity === 'InventoryPen' && i.entityId === 'WAP.A')).toBe(true);
		expect(dups.some((i) => i.entity === 'InventoryTablet' && i.entityId === 'WAT.A')).toBe(true);
	});

	it('reports no duplicates when all inventory ids are unique', () => {
		const input: AnalysisInput = {
			...emptyInput(),
			invPens: [
				invPen({ InventoryId: 'WAP.A', _id: 'i1' }),
				invPen({ InventoryId: 'WAP.B', _id: 'i2' }),
			],
		};
		const dups = analyzeData(input).issues.filter((i) => i.issue === 'duplicate InventoryId');
		expect(dups).toHaveLength(0);
	});
});

describe('analyzeData — pressure-range integrity', () => {
	const base: AnalysisInput = {
		...emptyInput(),
		pens: [pen({})],
		tablets: [tablet('wacom.tablet.t')],
		invPens: [invPen({ InventoryId: 'WAP.A' })],
	};
	const issuesFor = (range: PressureRange[]) =>
		analyzeData({ ...base, pressureRange: range }).issues;

	it('flags a PenInventoryId not in the inventory', () => {
		const issues = issuesFor([meas({ PenInventoryId: 'WAP.Z', _id: 'm1' })]);
		expect(issues.some((i) => i.issue.includes('unknown inventory pen'))).toBe(true);
	});

	it('flags a TabletEntityId not in the tablet set', () => {
		const issues = issuesFor([meas({ TabletEntityId: 'wacom.tablet.nope', _id: 'm1' })]);
		expect(issues.some((i) => i.issue.includes('unknown tablet'))).toBe(true);
	});

	it('flags an exact-duplicate row but allows a same-day repeat with a different value', () => {
		const issues = issuesFor([
			meas({ _id: 'm1', Value: '3.0' }),
			meas({ _id: 'm2', Value: '3.0' }), // identical → flagged
			meas({ _id: 'm3', Value: '3.5' }), // same day, different value → allowed
		]);
		const dups = issues.filter((i) => i.issue.includes('identical measurement'));
		expect(dups).toHaveLength(1);
	});
});
