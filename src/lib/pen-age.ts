/**
 * A pen's age for its Basics tab. Pens only record a release year, so this
 * follows the tablet Age field's year-only rule (tablet-fields.ts): whole
 * calendar years since the release year — "8 years", "1 year", "this year"
 * — and "not yet released" for a year still ahead. No year, no age ("").
 */

import type { Pen } from '$data/lib/entities/pen-fields.js';

export function yearOnlyAge(releaseYear: string | undefined, now = new Date()): string {
	const year = parseInt(releaseYear ?? '', 10);
	if (isNaN(year)) return '';
	const years = now.getFullYear() - year;
	if (years < 0) return 'not yet released';
	if (years === 0) return 'this year';
	return `${years} year${years === 1 ? '' : 's'}`;
}

/** The computed "Age" row the pen Basics shows right after Year. */
export const penAgeField = {
	key: 'Age',
	label: 'Age',
	computed: true,
	type: 'string' as const,
	group: 'Model',
	getValue: (p: Pen) => yearOnlyAge(p.ReleaseYear),
};
