// The site root opens the first page of the first menu.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/tablets/models', url);
}
