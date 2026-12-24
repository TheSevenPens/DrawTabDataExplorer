// Shared helper for the routes that used to be pages. Page URLs follow
// /menu/submenu (/tablets/families); the older addresses, and the bare menu
// words (/tablets), are thin redirects so old links and bookmarks keep
// working. Filters (?…) and the open section or tab (#…) survive the move.

import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';

/**
 * `target` with the old address's query and hash added. A query on the target
 * itself (`/tablets/models?show=flagged`) comes first and is kept.
 */
export function movedHref(target: string, search: string, hash: string): string {
	const query = search.replace(/^\?/, '');
	const joined = query ? `${target}${target.includes('?') ? '&' : '?'}${query}` : target;
	return `${joined}${hash}`;
}

/** Redirect a route's `load` to `target`, a path without the base prefix. */
export function redirectMoved(target: string, url: URL): never {
	// SvelteKit refuses `url.hash` inside load. The address bar has it when the
	// old URL is what the browser opened, which is how old links arrive; during
	// an in-app navigation it still shows the page being left.
	const hash = window.location.pathname === url.pathname ? window.location.hash : '';
	throw redirect(307, `${base}${movedHref(target, url.search, hash)}`);
}
