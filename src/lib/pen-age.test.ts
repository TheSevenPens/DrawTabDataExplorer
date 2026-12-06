import { describe, expect, it } from 'vitest';
import { yearOnlyAge } from './pen-age';

const now = new Date('2026-12-06T12:00:00Z');

describe('yearOnlyAge', () => {
	it('counts whole calendar years since the release year', () => {
		expect(yearOnlyAge('2016', now)).toBe('10 years');
		expect(yearOnlyAge('2025', now)).toBe('1 year');
	});

	it('says "this year" for this year and "not yet released" for a later one', () => {
		expect(yearOnlyAge('2026', now)).toBe('this year');
		expect(yearOnlyAge('2027', now)).toBe('not yet released');
	});

	it('is empty with no usable year', () => {
		expect(yearOnlyAge(undefined, now)).toBe('');
		expect(yearOnlyAge('', now)).toBe('');
		expect(yearOnlyAge('-', now)).toBe('');
	});
});
