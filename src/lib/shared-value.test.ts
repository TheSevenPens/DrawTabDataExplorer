import { describe, expect, it } from 'vitest';
import { sharedValue } from './shared-value.js';

describe('sharedValue', () => {
	it('returns the value every item shares', () => {
		expect(sharedValue(['PENDISPLAY', 'PENDISPLAY'])).toBe('PENDISPLAY');
	});
	it('is empty when the items disagree', () => {
		expect(sharedValue(['PENDISPLAY', 'PENTABLET'])).toBe('');
	});
	it('is empty for an empty list', () => {
		expect(sharedValue([])).toBe('');
	});
});
