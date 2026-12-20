import { APP_SOFTWARE_KINDS } from '$data/lib/schemas.js';

// The apps tab: drawing and note-taking apps plus tablet utilities.
export async function load({ parent }) {
	const { ds } = await parent();
	const all = await ds.Software.toArray();
	const apps = all.filter((s) => APP_SOFTWARE_KINDS.includes(s.Kind));
	return { apps };
}
