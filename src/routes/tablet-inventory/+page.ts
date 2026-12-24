// Moved to /tablets/inventory.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/tablets/inventory', url);
}
