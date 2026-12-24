// The Flagged page became the "Flagged" toggle on the pen list.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/pens/models?show=flagged', url);
}
