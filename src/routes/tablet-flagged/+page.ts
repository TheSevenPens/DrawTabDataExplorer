// The Flagged page became the "Flagged" toggle on the tablet list.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/tablets/models?show=flagged', url);
}
