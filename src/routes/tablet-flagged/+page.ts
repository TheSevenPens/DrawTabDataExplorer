// The Flagged page is gone: flagged tablets are the "Flagged" toggle on the
// tablet list now. Old links and bookmarks land there with it switched on.
import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';

export const prerender = true;

export function load() {
	throw redirect(307, `${base}/tablets?show=flagged`);
}
