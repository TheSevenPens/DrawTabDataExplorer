// Moved to /tablets/inventory/[id].
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = false;

export function load({ params, url }: { params: { id: string }; url: URL }) {
	redirectMoved(`/tablets/inventory/${encodeURIComponent(params.id)}`, url);
}
