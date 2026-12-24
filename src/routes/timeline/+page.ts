// The Timeline page was removed. Old links land on the Data section.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/data/reference', url);
}
