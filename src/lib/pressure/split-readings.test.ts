import { describe, expect, it } from 'vitest';
import { splitByDate, splitByTablet } from './split-readings';

describe('splitByTablet', () => {
	const names: Record<string, string> = {
		'wacom.tablet.pth660': 'Intuos Pro (PTH-660)',
		'wacom.tablet.ctl4100': 'Intuos S (CTL-4100)',
	};
	const label = (id: string) => names[id] ?? '';

	it('groups sessions and measurements by tablet, ordered by label, unknown last', () => {
		const groups = splitByTablet(
			[
				{ id: 's1', TabletEntityId: 'wacom.tablet.pth660' },
				{ id: 's2', TabletEntityId: 'wacom.tablet.ctl4100' },
			],
			[
				{ id: 'm1', TabletEntityId: 'wacom.tablet.pth660' },
				{ id: 'm2', TabletEntityId: '' },
			],
			label,
		);
		expect(groups.map((g) => g.label)).toEqual([
			'Intuos Pro (PTH-660)',
			'Intuos S (CTL-4100)',
			'Unknown tablet',
		]);
		expect(groups[0].sessions.map((s) => s.id)).toEqual(['s1']);
		expect(groups[0].measurements.map((m) => m.id)).toEqual(['m1']);
		expect(groups[2].measurements.map((m) => m.id)).toEqual(['m2']);
	});

	it('falls back to the EntityId when a tablet has no label', () => {
		const [g] = splitByTablet([{ TabletEntityId: 'x.tablet.y' }], [], label);
		expect(g.label).toBe('x.tablet.y');
	});
});

describe('splitByDate', () => {
	it('groups by date, oldest first, unknown last', () => {
		const groups = splitByDate(
			[
				{ id: 's1', Date: '2025-03-01' },
				{ id: 's2', Date: '2024-11-20' },
			],
			[
				{ id: 'm1', Date: '2025-03-01' },
				{ id: 'm2', Date: undefined },
			],
		);
		expect(groups.map((g) => g.label)).toEqual(['2024-11-20', '2025-03-01', 'Unknown date']);
		expect(groups[1].sessions.map((s) => s.id)).toEqual(['s1']);
		expect(groups[1].measurements.map((m) => m.id)).toEqual(['m1']);
	});
});
