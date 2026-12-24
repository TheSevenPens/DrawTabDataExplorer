// Moved to /data/query-builder.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/data/query-builder', url);
}
