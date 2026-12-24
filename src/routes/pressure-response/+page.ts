// The Pressure Response page became the first section of Measurements.
import { redirectMoved } from '$lib/moved-route.js';

export const prerender = true;

export function load({ url }: { url: URL }) {
	redirectMoved('/data/measurements', url);
}
