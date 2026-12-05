// The Data > Timeline page was removed. Old links land on the Data section.
import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';

export const prerender = true;

export function load() {
	throw redirect(307, `${base}/reference`);
}
