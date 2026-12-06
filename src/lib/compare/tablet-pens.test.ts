import { describe, expect, it } from 'vitest';
import { columnIncludedPens } from './tablet-pens';

const t = (id: string, pens?: string[]) => ({ id, pens });
const pensOf = (x: { pens?: string[] }) => x.pens;

describe('columnIncludedPens', () => {
	it('pools pens across tablets, each once, first-reached order, with their tablets', () => {
		const a = t('a', ['wacom.pen.kp504e', 'wacom.pen.kp503e']);
		const b = t('b', ['WACOM.PEN.KP504E']);
		const c = t('c', ['wacom.pen.lp190']);
		expect(columnIncludedPens([a, b, c], pensOf)).toEqual([
			{ penId: 'wacom.pen.kp504e', tablets: [a, b] },
			{ penId: 'wacom.pen.kp503e', tablets: [a] },
			{ penId: 'wacom.pen.lp190', tablets: [c] },
		]);
	});

	it('a tablet listing a pen twice counts once; no pens means no rows', () => {
		const a = t('a', ['wacom.pen.kp504e', 'wacom.pen.kp504e', ' ']);
		expect(columnIncludedPens([a], pensOf)).toEqual([{ penId: 'wacom.pen.kp504e', tablets: [a] }]);
		expect(columnIncludedPens([t('x'), t('y', [])], pensOf)).toEqual([]);
	});
});
