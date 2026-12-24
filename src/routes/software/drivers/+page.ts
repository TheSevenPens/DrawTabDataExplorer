import { DRIVER_SOFTWARE_KINDS } from '$data/lib/schemas.js';

// The drivers tab: driver kinds only. Every record still feeds the BasedOn
// names, since a driver can build on a record of another kind.
export async function load({ parent }) {
	const { ds } = await parent();
	const all = await ds.Software.toArray();
	const software = all.filter((s) => DRIVER_SOFTWARE_KINDS.includes(s.Kind));
	return { software, all };
}
