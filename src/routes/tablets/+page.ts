// The Tablets menu word: opens its first submenu entry.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/tablets/models', url);
}
