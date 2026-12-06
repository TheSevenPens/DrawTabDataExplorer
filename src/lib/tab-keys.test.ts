import { describe, expect, it } from 'vitest';
import { nextTabIndex, tabForHash } from './tab-keys.js';

describe('nextTabIndex', () => {
	it('moves right and left, wrapping at the ends', () => {
		expect(nextTabIndex(0, 3, 'ArrowRight')).toBe(1);
		expect(nextTabIndex(2, 3, 'ArrowRight')).toBe(0);
		expect(nextTabIndex(1, 3, 'ArrowLeft')).toBe(0);
		expect(nextTabIndex(0, 3, 'ArrowLeft')).toBe(2);
	});

	it('jumps with Home and End', () => {
		expect(nextTabIndex(1, 3, 'Home')).toBe(0);
		expect(nextTabIndex(1, 3, 'End')).toBe(2);
	});

	it('ignores other keys and empty lists', () => {
		expect(nextTabIndex(0, 3, 'Enter')).toBeNull();
		expect(nextTabIndex(0, 3, 'ArrowDown')).toBeNull();
		expect(nextTabIndex(0, 0, 'ArrowRight')).toBeNull();
	});
});

describe('tabForHash', () => {
	const ids = new Set(['basics', 'members']);

	it('maps a hash to its tab, and no hash to the default', () => {
		expect(tabForHash('members', ids, 'basics')).toBe('members');
		expect(tabForHash('', ids, 'basics')).toBe('basics');
		expect(tabForHash('nope', ids, 'basics')).toBeNull();
	});

	it('follows a renamed tab’s old id', () => {
		expect(tabForHash('specs', ids, 'basics', { specs: 'basics' })).toBe('basics');
		expect(tabForHash('specs', ids, 'basics')).toBeNull();
	});
});
