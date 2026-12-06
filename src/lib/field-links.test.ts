import { describe, expect, it } from 'vitest';
import { entityHref, withFieldHref } from './field-links';

describe('withFieldHref', () => {
	const fields = [
		{ key: 'PenFamily', label: 'Family' },
		{ key: 'Brand', label: 'Brand' },
	];

	it('adds a link to one field and leaves the rest (and the input) alone', () => {
		const out = withFieldHref(fields, 'PenFamily', (p) => entityHref(p.PenFamily));
		expect((out[0] as { getHref?: unknown }).getHref).toBeTypeOf('function');
		expect(out[1]).toBe(fields[1]);
		expect('getHref' in fields[0]).toBe(false);
	});
});

describe('entityHref', () => {
	it('links an EntityId, lowercased, and nothing for a blank one', () => {
		expect(entityHref('WACOM.penfamily.wacom_kpgen2')).toBe('/entity/wacom.penfamily.wacom_kpgen2');
		expect(entityHref('')).toBeNull();
		expect(entityHref(undefined)).toBeNull();
	});
});
