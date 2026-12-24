// Moved to /software/driver-releases.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/software/driver-releases', url);
}
