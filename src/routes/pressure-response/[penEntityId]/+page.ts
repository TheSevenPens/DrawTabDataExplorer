// Old per-pen pressure-response URL. It used to point people at the
// PenPressureData site, which has been retired; the pen's detail page has a
// Pressure Response tab, so send old links there.
import { redirectToCanonicalEntity } from '$lib/entity-redirect.js';

export const prerender = false;

export function load({ params }: { params: { penEntityId: string } }) {
	redirectToCanonicalEntity({ entityId: params.penEntityId });
}
