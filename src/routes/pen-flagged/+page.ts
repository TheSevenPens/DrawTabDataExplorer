// The Flagged page is gone: flagged pens are the "Flagged" toggle on the
// pen list now. Old links and bookmarks land there with it switched on.
import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';

export const prerender = true;

export function load() {
	throw redirect(307, `${base}/pens?show=flagged`);
}
