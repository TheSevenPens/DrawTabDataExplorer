// The Pressure Response sub-tab became Data > Measurements, whose first
// section is the same session list. Old links land there.
import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';

export const prerender = true;

export function load() {
	throw redirect(307, `${base}/measurements`);
}
