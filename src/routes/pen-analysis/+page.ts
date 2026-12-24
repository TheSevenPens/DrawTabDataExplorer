// Moved to /pens/analysis.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/pens/analysis', url);
}
