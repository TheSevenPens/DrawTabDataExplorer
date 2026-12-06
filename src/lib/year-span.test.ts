import { describe, expect, it } from 'vitest';
import { yearSpan } from './year-span';

describe('yearSpan', () => {
	it('spans the earliest to the latest year', () => {
		expect(yearSpan(['2017', '2016', '2021'])).toBe('2016 – 2021');
	});
	it('gives one year when all agree, and "" with none', () => {
		expect(yearSpan(['2016', 2016])).toBe('2016');
		expect(yearSpan([])).toBe('');
		expect(yearSpan(['', '-', undefined, null])).toBe('');
	});
});
