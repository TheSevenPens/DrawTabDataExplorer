import { describe, expect, it } from 'vitest';
import { movedHref } from './moved-route.js';

describe('movedHref', () => {
	it('returns the target alone when the old URL had no query or hash', () => {
		expect(movedHref('/tablets/models', '', '')).toBe('/tablets/models');
	});

	it('keeps the query and the hash, encoding untouched', () => {
		expect(movedHref('/tablets/models', '?filter=Brand%3Aeq%3AWACOM&show=flagged', '')).toBe(
			'/tablets/models?filter=Brand%3Aeq%3AWACOM&show=flagged',
		);
		expect(movedHref('/data/reference', '', '#brands')).toBe('/data/reference#brands');
		expect(movedHref('/pens/compare', '?a=1', '#iaf')).toBe('/pens/compare?a=1#iaf');
	});

	it("adds the old query after the target's own", () => {
		expect(movedHref('/tablets/models?show=flagged', '?filter=x', '#y')).toBe(
			'/tablets/models?show=flagged&filter=x#y',
		);
	});
});
