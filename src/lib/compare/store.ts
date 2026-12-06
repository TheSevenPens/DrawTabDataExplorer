/**
 * The working comparisons behind /compare (#373): one per kind, kept in the
 * browser until cleared — like flags, no names, no links. Operations are the
 * pure functions in model.ts; this only wraps them in stores and persists.
 *
 * Pens also have a second working comparison of custom groups (named
 * columns of several refs), stored under its own key so switching between
 * the two modes loses nothing; the chosen mode is remembered too.
 */

import { writable, type Writable } from 'svelte/store';
import { getStorageJson, setStorageJson } from '$lib/storage.js';
import { parseComparison, type CompareKind, type CompareMode, type Comparison } from './model';

const KEYS: Record<CompareKind, string> = {
	tablets: 'drawtabdata-compare-tablets',
	pens: 'drawtabdata-compare-pens',
};
const GROUP_KEYS: Record<CompareKind, string> = {
	tablets: 'drawtabdata-compare-tablets-groups',
	pens: 'drawtabdata-compare-pens-groups',
};
const MODE_KEYS: Record<CompareKind, string> = {
	tablets: 'drawtabdata-compare-tablets-mode',
	pens: 'drawtabdata-compare-pens-mode',
};

function persisted(kind: CompareKind, mode: CompareMode): Writable<Comparison> {
	const key = mode === 'groups' ? GROUP_KEYS[kind] : KEYS[kind];
	const store = writable(parseComparison(getStorageJson<unknown>(key, null), kind, mode));
	store.subscribe((c) => setStorageJson(key, c));
	return store;
}

function persistedMode(kind: CompareKind): Writable<CompareMode> {
	const stored = getStorageJson<unknown>(MODE_KEYS[kind], null);
	const store = writable<CompareMode>(stored === 'groups' ? 'groups' : 'refs');
	store.subscribe((m) => setStorageJson(MODE_KEYS[kind], m));
	return store;
}

export const comparisons: Record<CompareKind, Writable<Comparison>> = {
	tablets: persisted('tablets', 'refs'),
	pens: persisted('pens', 'refs'),
};

/** The custom-groups comparison per kind (only pens offer the mode today). */
export const groupComparisons: Record<CompareKind, Writable<Comparison>> = {
	tablets: persisted('tablets', 'groups'),
	pens: persisted('pens', 'groups'),
};

/** Which comparison the workspace shows, per kind. */
export const compareModes: Record<CompareKind, Writable<CompareMode>> = {
	tablets: persistedMode('tablets'),
	pens: persistedMode('pens'),
};

/** Apply a pure operation to one kind's working comparison (or its groups). */
export function updateComparison(
	kind: CompareKind,
	op: (c: Comparison) => Comparison,
	mode: CompareMode = 'refs',
): void {
	(mode === 'groups' ? groupComparisons : comparisons)[kind].update(op);
}
