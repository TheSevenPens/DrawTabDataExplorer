// Moved to /data/api-explorer.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/data/api-explorer', url);
}
